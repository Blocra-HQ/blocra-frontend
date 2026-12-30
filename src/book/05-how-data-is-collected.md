---
title: How BlocRA collects data, and what it can miss
slug: how-data-is-collected
part: Understand
summary: Where every figure comes from, how long each kind of data is kept, and the gaps you should know about.
---

# How BlocRA collects data, and what it can miss

Every number in BlocRA comes from one pipeline. Knowing how it works tells you how far to trust a figure, and when not to.

## The collector

A background task on the BlocRA server, the **collector**, wakes every three seconds and reads the ledgers the network has closed since the last one it stored. For each ledger it saves:

- the ledger's summary (transaction count, failures, fees, operations) into `blocks`;
- every transaction into `transactions` and every operation into `operations`, failed ones included;
- the contract events of the ledger's Soroban transactions into `events`, with token movements also written to `token_transfers`.

Ledgers, transactions and operations come from **Horizon**, Stellar's history API. Contract events come from **Stellar RPC** (`getEvents`) at the same time. While catching up the collector fetches several ledgers in parallel.

Each day the raw rows are rolled up into **daily tables**: activity per account per contract or asset, events per contract and name, token flows per contract, and users per contract. Reports read the daily tables.

![The Network Dashboard showing the latest ledgers](screenshot:audit/screenshots/app-network-dark-1440.jpg)

## How long data is kept

The raw tables grow fast (hundreds of thousands of operations an hour), so they are trimmed. The live service keeps:

| Data | Kept for |
|---|---|
| Ledger summaries (`blocks`) | 90 days on the hosted service |
| Transactions and operations | 24 hours |
| Contract events and token transfers | 72 hours (default) |
| Daily tables (`event_daily`, `token_flow_daily`, `contract_reach_daily` and activity) | Kept |

So a SQL question about individual transactions only reaches back a day, while a 30-day report works from daily totals.

## What it can miss

:::limit Coverage starts when collection starts
BlocRA only knows ledgers it has collected. When the service first starts it backfills a short window (30 ledgers, about two and a half minutes) and goes forward from there. A 30-day report is complete once BlocRA has collected for 30 days; before that, the report says how much of the period it covers and marks "new account" figures as unreliable.
:::

:::limit Gaps when the server falls behind
If the collector falls more than 120 ledgers behind (a Horizon outage, or the hosted server sleeping), it skips ahead to stay current and logs the gap. Skipped ledgers are missing from every table until they are fetched again, and some never are. The `collected_days` table records how many ledgers each day actually has, and reports show coverage from it.
:::

:::limit Events can be missing for a ledger
If Stellar RPC fails for a ledger, the ledger is stored without its events, and the day's coverage records it. Transactions and operations are still there.
:::

Other things to keep in mind:

- **Restarts on the free hosting tier.** The hosted demo runs on a free plan that can restart, which resets stored data. Its reports state their coverage, and you should read it.
- **Inner contract calls.** Only the outermost call of a transaction is an operation. Inner calls are visible only through the events they emit. A contract that emits no events is invisible when called by another contract.
- **Amounts.** Token amounts are stored exactly as text (`amount`) and as a floating-point number (`amount_raw`) that may round past 15 digits. Use the text column when exactness matters.
- **Who counts as a user.** BlocRA counts the account that authorized a call. If your relayer signs everything itself, declare it (chapter 10), or its calls look like one very busy user.

## When a figure is missing

When BlocRA cannot read a figure exactly, for example because an RPC omits a field, it shows a dash (—) with a note instead of guessing. A dash means unknown, not zero.
