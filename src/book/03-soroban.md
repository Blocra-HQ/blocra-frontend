---
title: Soroban smart contracts in plain language
slug: soroban
part: Understand
summary: What a Stellar smart contract is, how it is called, and the events it leaves behind for BlocRA to read.
---

# Soroban smart contracts in plain language

Soroban is Stellar's smart contract platform. A contract is a small program stored on the ledger, with its own `C…` address, that anyone can call. Lending pools, exchanges, games, token contracts and smart wallets are all contracts.

## Calling a contract

A contract call is an operation called `invoke_host_function`, sent inside an ordinary transaction. It names the contract, the **function** to run (for example `transfer`, `swap` or `deposit`) and the arguments. In BlocRA's `operations` table each call has the contract in `contract`, the function name in `function` and the arguments in `args`, as a JSON array.

Contracts can call other contracts. A swap on an exchange might call a router, which calls a pool, which calls two token contracts. Only the first call is an operation; the rest happen inside it. BlocRA follows these inner calls through the **events** they emit, which is why a contract can have users who never called it directly.

## Who is the user?

On most chains, "the user" is whoever sent the transaction. On Stellar that is often wrong. Contracts check permission with **authorization**: the account that has to approve an action signs an authorization entry, and someone else can submit the transaction and pay its fee. Wallet providers, fee sponsors and relayers do this all the time, so one relayer can submit calls for thousands of people.

BlocRA counts a contract call for the account that **authorized** it, not the one that submitted it. That account is stored as `user_account`, and `relayed` is 1 when it differs from the submitter. Without this, a popular app that uses a relayer would look like it had one very busy user.

## Events

While it runs, a contract can emit **events**: small records with a list of **topics** and a **data** value. By convention the first topic is a name like `transfer`, `mint`, `burn` or `swap`, and the rest identify who and what. Token contracts follow a shared standard, so their `transfer`, `mint`, `burn` and `clawback` events have a known shape. BlocRA reads them into a dedicated table, `token_transfers`.

Events are how BlocRA sees inside a transaction. They are also the main thing a contract designer controls: a contract that emits clear events is a contract whose activity can be measured.

## Storage and archival

Contracts keep data in ledger entries that have a time to live. Temporary data expires; persistent data is archived when its time to live runs out and must be restored before use. This is why some calls do more than they seem: they first extend or restore data. BlocRA does not read contract storage, only calls and events, so archival rarely matters for analytics, but it explains some failed calls.

## The contract's interface

Every contract carries a description of its functions and their argument types. BlocRA reads it (`GET /api/contracts/{id}/interface`) to show function names and decode arguments on [Contract Analysis](/app/contracts).

:::note What to remember
A contract is called with `invoke_host_function`. The real user is whoever authorized the call. Events, especially token events, are how BlocRA sees what a contract did.
:::
