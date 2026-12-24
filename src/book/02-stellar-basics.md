---
title: "Stellar in plain language: accounts, ledgers, assets, fees"
slug: stellar-basics
part: Understand
summary: The handful of Stellar ideas you need to read any BlocRA page with confidence.
---

# Stellar in plain language

Stellar is a public network for moving value. Anyone can hold an account, issue an asset, send a payment or call a smart contract, and every change is recorded in a shared history that anyone can read. This chapter covers the five ideas that every BlocRA page builds on.

## Accounts

An account is an entry on the ledger identified by a public key. Public keys are written as 56-character strings called *strkeys*, and the first letter tells you what kind of thing you are looking at:

| Starts with | What it is |
|---|---|
| `G` | An ordinary account, controlled by a key pair |
| `C` | A smart contract (including smart wallets, which are contracts) |
| `L` | A liquidity pool |
| `M` | A muxed account: a `G` account plus a number, used by exchanges to tell customers apart |
| `S` | A **secret** key. Never paste one anywhere, BlocRA included |

To exist, an account must hold a minimum balance of XLM, the network's native asset. The minimum grows with every trustline, offer or other entry the account owns. This "reserve" keeps the ledger from filling with empty accounts.

## Ledgers

The network does not process transactions one at a time. Every five to six seconds the validators agree on a new **ledger**: a batch of transactions applied together, with a sequence number one higher than the last. The ledger sequence is the network's clock. BlocRA's `blocks` table has one row per ledger, and its `block_number` column is the ledger sequence (the name is shared with other chains' "blocks").

A ledger is final once it closes. There are no forks to wait out and no "confirmations" to count, which is what makes it possible for BlocRA to report on a ledger seconds after it closes.

## Transactions and operations

A **transaction** is a signed request from one source account. It contains one or more **operations**, the actual actions: a payment, an offer on the built-in exchange, a trustline change, or a call to a smart contract (`invoke_host_function`). Operations in one transaction succeed or fail together.

A transaction can fail and still be recorded. It pays its fee, its operations have no effect, and it appears in the ledger as failed. BlocRA counts failed transactions separately, because a high failure rate is often the first sign of a bot or a broken integration.

## Assets

Besides XLM, any account can **issue** an asset. An asset is named by a short code and the issuing account, written `CODE:ISSUER`, for example `USDC:GA5Z…KZVN`. Two assets with the same code but different issuers are different assets; always check the issuer.

To hold an asset, an account first opens a **trustline** to it. Payments then move the asset between accounts that trust it. Any classic asset can also have a **Stellar Asset Contract**: a built-in smart contract, deployed once at a fixed `C…` address, that lets contracts move the asset with the same `transfer` calls they use for any token. That is why BlocRA sees some asset movements as payments and others as token transfer events: the same asset, moved two different ways.

## Fees

Every transaction pays a fee in XLM. The base fee is tiny (100 stroops per operation; a stroop is one ten-millionth of an XLM), and it only rises when the network is busy and transactions bid for space in a ledger. Smart contract calls also pay a **resource fee** for the computation, storage and data they use.

BlocRA reports fees in XLM: `total_fees` in the `blocks` table, and `fee` per transaction. Fees are a useful signal of demand. When they climb above the base fee, the network is full.

## Testnet and mainnet

Stellar runs a public test network, **testnet**, where XLM is free and the history is reset from time to time. BlocRA's analytics read **mainnet**, the real network. A few features that write to the chain, like publishing a report's fingerprint, use testnet in this release, and the app labels them as such.

:::note What to remember
Accounts start with `G`, contracts with `C`. A ledger closes every few seconds and is final. Transactions hold operations, and failed ones still pay a fee. Assets are `CODE:ISSUER`. Fees are in XLM.
:::
