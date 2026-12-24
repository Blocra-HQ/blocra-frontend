---
title: Your first 10 minutes
slug: first-10-minutes
part: Use
summary: A guided first visit, from the live network to a signed report and your first SQL query, with no account needed.
---

# Your first 10 minutes

You don't need an account for any of this. Signing in only matters when you want to keep dashboards and projects with your account.

## Minute 1: watch the network

Open the [Network Dashboard](/app/network). The top row shows the latest ledger: its transactions, active accounts, operations, fees and success rate. The charts below start from the ledgers BlocRA has stored and grow as new ones close, every five or six seconds.

:::try /app/network Open the Network Dashboard

## Minutes 2 to 4: look inside a contract

Open [Contract Analysis](/app/contracts). Pick one of the most active contracts, or paste a contract id (it starts with `C`), and press **Analyze**. You'll see which functions are called, how many accounts use it, its events and token movements, and its top callers. Chapter 14 explains every panel.

## Minutes 5 to 6: build a signed report

Open [Reports](/app/reports). Choose **Contract** or **Asset**, a time frame (7 days is a good start), pick a subject from the most active list and press **Generate report**. Download the `.md` file: it reads like a document and carries BlocRA's signature inside it.

## Minute 7: verify it

Open [Verify](/verify) and drop the file you downloaded. The check runs in your browser; the file is never uploaded. Now open the `.md` in a text editor, change one number, save it and drop it again. Verification fails. That is the whole idea of BlocRA in one experiment.

## Minutes 8 to 10: ask your own question

Open the [Query Editor](/app/query) and run this. It lists the ten most recent ledgers and how many of their transactions failed:

```sql try
SELECT block_number, transaction_count, failed_txs
FROM blocks
WHERE chain = 'stellar'
ORDER BY block_number DESC
LIMIT 10;
```

Press **Run** (or Ctrl+Enter), then switch the results to **Chart**. Chapter 15 takes you from here to window functions.

## Getting around

| Shortcut | What it does |
|---|---|
| Ctrl K / ⌘K | Search pages and actions; paste a contract id to analyze it |
| Esc | Close dialogs, search and the tour |
| / | Search this Book |

**Settings** keeps your preferences in this browser: theme, animations, density, default report period, time zone (yours or UTC), number format and dashboard refresh. Under **Network & RPC** you can add your own Stellar RPC endpoint, which Contract Analysis tries first.

## Signing in

Sign in with GitHub or Google from the [sign-in page](/auth). BlocRA reads only your name, email and picture. After signing in you can connect a **Varial** wallet from Settings; it signs a one-time message, never a transaction, to prove the account is yours. Signing in keeps dashboards and projects in your account and lets you publish reports.
