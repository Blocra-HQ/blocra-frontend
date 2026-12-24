---
title: Connecting a contract or asset, and proving you own it
slug: connect-and-prove-ownership
part: Use
summary: How BlocRA checks that a contract, asset or repository is really yours, by signature rather than by trust.
---

# Connecting a contract or asset, and proving you own it

:::new New in this release
Ownership verification is new, with projects.
:::

Anyone can analyze any contract: the data is public. A report that says "our contract" is different. It claims a relationship, and that claim should be checked. BlocRA checks it with a signature from the account that controls the contract or asset.

## Why ownership matters

Without a check, a project could attach a busy contract it doesn't run to its report and borrow someone else's traction. A source marked **verified** means BlocRA saw a signature from the account that controls it. Until then it shows **Ownership not verified**.

## How the check works

1. On the source in [Projects](/app/projects), press **Verify ownership**. BlocRA works out which account must sign and creates a one-time **challenge**: a message naming the source, with an expiry.
   - For a **contract**, the account stored as the contract's admin. BlocRA reads it from the contract's own storage: an entry keyed `Admin` (the Soroban SDK's usual `DataKey::Admin`) that holds an account address.
   - For an **asset**, its issuing account.
2. Sign the message with that account. The app asks your Varial wallet to sign it; any wallet that signs messages the standard Stellar way (SEP-53) works. Signing a message is free, sends nothing to the network and can't move funds.
3. BlocRA checks that the signature is a valid Ed25519 signature over the exact message by the expected account, then marks the source verified with the time and method.

Each challenge works once and expires. A signature for one source can't be reused for another.

:::limit What is and isn't checked
Verification proves that whoever added the source controls the contract's admin, or the asset's issuer, at the time of signing. A contract with no readable admin in its storage can't be verified this way; BlocRA says so rather than guessing. Verification says nothing about who wrote the code.
:::

## GitHub repositories

A `github` source needs no signature. BlocRA checks, through GitHub's public API, that your linked GitHub account is the repository's owner or a **public** member of the organisation that owns it. Private memberships and collaborator lists can't be seen without a GitHub token, which BlocRA doesn't hold, so they don't count: make your organisation membership public on GitHub if verification fails.

## Asset and contract ids

- Contracts are `C…` strkeys, 56 characters. Paste the id, not a link.
- Assets are a code and an issuer `G…`. `USDC` alone is not enough: anyone can issue an asset called USDC.
- XLM, the native asset, has no issuer and can't be "owned".
