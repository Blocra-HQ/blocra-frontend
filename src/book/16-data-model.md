---
title: The BlocRA data model, table by table
slug: data-model
part: Build
summary: Every table you can query, what one row means, how long it is kept, and the columns that trip people up.
---

# The BlocRA data model, table by table

BlocRA keeps two databases. The **analytics store** holds public chain data only, and it's what the [Query Editor](/app/query) reads, through a separate read-only connection. The **app database** holds accounts, saved queries, dashboards and projects; it is never exposed to SQL. This chapter covers the analytics store, then the project tables.

The editor's schema panel (served by `GET /api/query/schema`) lists the documented tables with a description of every column.

## Raw tables (recent hours)

### `blocks`: one row per ledger

Ledgers are collected as they close; chapter 5 lists what can be missing. Kept 90 days on the hosted service.

| Column | Meaning |
|---|---|
| `chain` | Network id, `'stellar'`. Filter on it in every query |
| `block_number` | Ledger sequence |
| `timestamp` | Close time, unix seconds |
| `transaction_count` | Transactions in the ledger, failed included |
| `successful_txs`, `failed_txs` | Split of the above |
| `unique_senders` | Distinct source accounts |
| `operation_count` | Operations applied, from successful transactions only |
| `total_fees`, `fee_unit` | Fees paid, in XLM |
| `gas_used` | Unused on Stellar (always null) |

### `transactions`: one row per transaction

Kept 24 hours. `hash`, `sender` (source account), `fee`, `fee_unit`, `operation_count`, `successful` (1 or 0), plus `chain`, `block_number`, `timestamp`.

### `operations`: one row per operation

Kept 24 hours, **including operations in failed transactions** (join `transactions` to tell them apart; chapter 15, section 9).

| Column | Meaning |
|---|---|
| `type` | `payment`, `invoke_host_function`, `manage_sell_offer`, `path_payment_strict_send`, … |
| `source` | Operation source account; for relayed contract calls, the relayer |
| `contract`, `function` | Contract calls: the contract (`C…`) and function |
| `user_account` | Contract calls: the account that authorized the call (`G…` or a smart wallet `C…`) |
| `relayed` | Contract calls: 1 if submitted by someone other than the user |
| `args` | Contract calls: arguments as a JSON array; use `json_extract(args, '$[0]')` |
| `asset`, `amount`, `destination` | Payments: `XLM` or `CODE:ISSUER`, amount in asset units, recipient |

### `events`: contract events

Kept 72 hours. Includes events from contracts called by other contracts; fee events are left out.

| Column | Meaning |
|---|---|
| `contract` | Contract that emitted it |
| `name` | First topic when it is text: `transfer`, `swap`, `mint`, … |
| `topics` | All topics as a JSON array (128-bit numbers as strings, addresses as strkeys) |
| `data` | Event data as JSON; use `json_extract(data, '$.amount')` |
| `tx_hash`, `op_index` | Transaction and operation that emitted it |
| `user_account` | The transaction's user: first authorizer of its contract call, else its source |

### `token_transfers`: token movements

Kept 72 hours. Read from `transfer`, `mint`, `burn` and `clawback` events.

| Column | Meaning |
|---|---|
| `token` | Token contract (`C…`) |
| `kind` | `transfer`, `mint`, `burn` or `clawback` |
| `from_address`, `to_address` | Null for mint (from) and for burn and clawback (to) |
| `amount` | **Exact** amount in the token's smallest unit, as text |
| `amount_raw` | The same as a number; may round past 15 digits. Divide by 10^7 for standard assets |
| `asset` | For asset contracts: `native` or `CODE:ISSUER` |

## Daily tables (kept)

| Table | One row per | Columns |
|---|---|---|
| `event_daily` | contract, UTC day, event name | `events` |
| `token_flow_daily` | token, day, holding contract or pool | `received`, `sent` (smallest units), `transfers_in`, `transfers_out` |
| `contract_reach_daily` | contract, day, account | `txs` that touched it, `direct_txs` that called it |

`received - sent` summed over time is the change in what a contract holds:

```sql try
SELECT address,
       SUM(received - sent) AS net_change,
       SUM(transfers_in + transfers_out) AS movements
FROM token_flow_daily
GROUP BY address
ORDER BY movements DESC
LIMIT 10;
```

### Tables behind reports

These are queryable too, though the editor's schema panel doesn't list them yet:

| Table | One row per | Used for |
|---|---|---|
| `activity_daily` | subject (contract or asset), day, account | Report figures: `calls`, `failed`, `volume`, `self_calls`, `relayed_calls`; `kind` is `contract` or `asset` |
| `function_daily` | contract, day, function | Calls and failures per function |
| `collected_days` | UTC day | Coverage: `ledgers` collected, first and last ledger, ledgers with events |

How complete is each day?

```sql try
SELECT day, ledgers, first_ledger, last_ledger, event_ledgers
FROM collected_days
ORDER BY day;
```

A full day has about 15,700 ledgers (one every 5.5 seconds). Fewer means BlocRA started that day, or fell behind.

## Project tables (app database)

:::new New in this release
These tables back projects (chapter 7). They live in the app database, are scoped to their project's owner, and can't be queried from the Query Editor.
:::

| Table | Holds |
|---|---|
| `projects` | Name, description, logo, GitHub repository, owner |
| `project_sources` | Each source's kind, name, config, encrypted secret, status, last error, and verification (time, by whom, method) |
| `source_challenges` | One-time ownership challenges |
| `api_keys` | Key kind, prefix, **hash** of the token (never the token), scopes, expiry, revocation, last use |
| `app_events` | Events your app sends: name, idempotency key, time, account, tx hash, amount, asset, properties. Unique per project and idempotency key |
| `source_rows` | Rows uploaded from files or read from sources |
| `metric_recipes` | Metrics over your data: category, `sql` or `jsonpath` definition, and whether proposed by AI or written by you |
