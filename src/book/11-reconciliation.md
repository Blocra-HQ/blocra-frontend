---
title: "Reconciliation: when your numbers and the chain disagree"
slug: reconciliation
part: Use
summary: How BlocRA matches your own records with on-chain transactions, and how to read the differences.
---

# Reconciliation: when your numbers and the chain disagree

:::new New in this release
Reconciliation is part of Proof Reports and is new. This chapter explains the idea and how to read it.
:::

Your backend says you processed 1,240 payments last week. The chain shows 1,198. Which is right? Usually both: they count different things. Reconciliation lines the two up record by record so you can see exactly where they differ and why.

## How records are matched

BlocRA matches each record from your source with on-chain activity using the strongest link available:

1. **Transaction hash**: your record stores the hash of the Stellar transaction it caused. This is exact.
2. **Memo**: your app writes an order or invoice id into the transaction memo.
3. **Account, amount and time**: the same account paid the same amount within a short window. This is the weakest link and is labelled as such.

If you control your schema, store the transaction hash. It turns reconciliation from guesswork into a lookup.

## Reading the waterfall

Results are shown as a waterfall chart that starts from your total and steps to the chain's total, one bucket at a time. Typical buckets:

| Bucket | Usually means |
|---|---|
| Matched | The record and the transaction agree |
| Only in your records | Not on the chain: failed submission, pending, refunded off-chain, or test data |
| Only on the chain | Payments your system didn't record: direct deposits, another integration, or a bug |
| Amount differs | Fees, rounding, or a currency conversion counted on one side only |

Every bucket opens into its records, with links to the transactions, so a difference can be checked rather than argued about.

## What a difference doesn't mean

A gap is not proof of wrongdoing. Your system might count orders while the chain counts payments, include testnet transactions, or record a refund that never touches the chain. The point is to make the difference visible and explained, so a reviewer reads "1,198 on-chain payments, 42 orders paid by card" instead of a single unexplained number.

## Self-reported versus verified

Numbers from your own systems are always labelled **self-reported**: BlocRA read them but can't prove them. On-chain numbers from verified sources (chapter 8) are labelled **verified**. Reconciliation is the bridge between the two: every matched record is a self-reported fact the chain confirms.
