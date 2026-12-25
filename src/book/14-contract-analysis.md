---
title: Contract Analysis
slug: contract-analysis
part: Use
summary: Who uses a smart contract and how, from its functions and events to its token flows and top callers.
---

# Contract Analysis

[Contract Analysis](/app/contracts) answers one question for any Soroban contract: who uses it, and how?

## Running an analysis

1. Pick one of the most active contracts, or paste a contract id (`C…`). You can also paste one into the Ctrl K search from anywhere.
2. Optionally name it, or add more contracts to compare them side by side.
3. Press **Analyze**.

BlocRA reads the contract's interface, its calls and its events, and builds the panels below.

![Contract Analysis for a busy contract](screenshot:audit/screenshots/app-contracts-dark-1440.jpg)

## The panels

| Panel | What it shows |
|---|---|
| Activity | Calls over time, from the latest calls loaded |
| Functions | Each function's share of the latest calls |
| Top callers | Accounts with the most calls |
| Outcomes | Successful and failed calls in the last 24 hours |
| Accounts | New and returning accounts among the loaded calls |
| Value moved | Token units in transfer events |
| By day | Loaded calls per UTC day |
| Unusual activity | Outliers in the loaded events, compared with their own median |

The panels work from the latest calls and events BlocRA loads for the contract; each panel's caption says how many.

## Direct users and reach

A contract has **direct** users, who called it, and **reached** users, whose transactions touched it through another contract: a pool called by a router, or a token moved by an exchange. Both come from `contract_reach_daily` (chapter 16), where `direct_txs` counts the direct ones.

You can list a contract's users and how they reached it in SQL:

```sql try
SELECT day, account, txs, direct_txs
FROM contract_reach_daily
WHERE contract = 'CDL74RF5BLYR2YBLCCI7F5FB6TPSCLKEJUBSD2RSVWZ4YHF3VMFAIGWA'
ORDER BY txs DESC
LIMIT 20;
```

## Exporting

Export the events as CSV or JSON, export the dashboard as an image, or open the results in the [Dashboard Builder](/app/builder) to keep them. For a signed version, use the report link under the results or the [Reports](/app/reports) page.

## Using your own RPC

Some panels read the contract's latest events from Stellar RPC directly. If public endpoints are slow or rate-limited, add your own under Settings → Network & RPC; Contract Analysis tries it first.

:::limit Range and retention
Raw events are kept for 72 hours and calls for 24, so the detailed panels cover recent activity, while daily panels and reports reach back to when collection started.
:::
