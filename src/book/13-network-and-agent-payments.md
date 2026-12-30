---
title: Network Dashboard and Agent Payments
slug: network-and-agent-payments
part: Use
summary: The live state of the network, figure by figure, and how BlocRA tracks payments made by AI agents.
---

# Network Dashboard and Agent Payments

## The Network Dashboard

The [Network Dashboard](/app/network) shows the latest ledger and charts of recent ones. It refreshes on its own; set the interval in Settings, or turn it off.

| Figure | Meaning |
|---|---|
| Total transactions | Transactions in the latest ledger, successful and failed |
| Active users | Different accounts that sent a transaction in it |
| Operations | Operations applied, from successful transactions |
| Fees | Fees paid in the ledger, in XLM |
| Success rate | Share of transactions that succeeded |
| Ledger utilization | Operations in the ledger out of its limit |
| Ledger time | Seconds between the last two ledgers, about 5 to 6 |

Charts start from the ledgers BlocRA has stored and grow as new ones arrive. A figure the backend couldn't read exactly shows as a dash with a note.

![The Network Dashboard in light mode on a phone](screenshot:audit/screenshots/app-network-light-390.jpg)

The same numbers are in the `blocks` table, so anything on this page can be recomputed in SQL. This query gives a ten-ledger moving average of transactions per ledger:

```sql try
SELECT block_number, transaction_count,
       ROUND(AVG(transaction_count) OVER (
         ORDER BY block_number ROWS BETWEEN 9 PRECEDING AND CURRENT ROW), 1) AS moving_avg_10
FROM blocks
WHERE chain = 'stellar'
ORDER BY block_number DESC
LIMIT 20;
```

### Reading it well

- **High failure rates** are normal on Stellar's built-in exchange, where trading bots submit offers that lose races. Look at which operation types fail before drawing conclusions.
- **Fees above the base fee** mean ledgers are full and transactions are bidding for space.
- **Active users** counts transaction senders. Contract users behind relayers appear on Contract Analysis, not here.

## Agent Payments

:::new New in this release
The [Agent Payments](/app/agent-payments) page is new. The server scans every ledger it collects for agent payments and signs a snapshot of each finished UTC day.
:::

AI agents increasingly pay for what they use (an API call, a dataset, a computation) with small on-chain payments. Two protocols carry most of them: **x402**, which revives the HTTP "402 Payment Required" status so a server can ask for payment and an agent can pay and retry, and **MPP**, a machine payments protocol. In both, a **facilitator** usually verifies and settles the payment on the agent's behalf.

The page shows:

- **Summary**: payments, payers, payees and volume for the period;
- **Daily**: the same per UTC day, as charts;
- **Facilitators**: activity per facilitator, from a registry of known facilitator accounts;
- **Snapshots**: a signed snapshot per day, verifiable like a report.

Only confirmed payments are counted. A relayed transfer whose submitter isn't a listed facilitator, or a payment through an MPP channel contract that isn't a verified build, is listed separately as **possible** and never added to the figures. If no confirmed payment is found, the page says how many ledgers it checked and how many possible payments it saw.

:::limit Attribution depends on the registry
A payment counts as an agent payment when it matches a known facilitator or protocol pattern. Agent payments made outside known facilitators are not counted, and the registry grows over time. Each snapshot records which registry version it used.
:::
