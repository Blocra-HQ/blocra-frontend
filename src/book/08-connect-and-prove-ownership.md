---
title: Connecting a contract or asset, and proving you own it
slug: connect-and-prove-ownership
part: Use
summary: How BlocRA checks that a contract, asset or repository is really yours, by signature rather than by trust.
---

# Connecting a contract or asset, and proving you own it

:::new New in this release
Ownership verification is new, with projects. It is described here as designed.
:::

Anyone can analyze any contract: the data is public. A report that says "our contract" is different. It claims a relationship, and that claim should be checked. BlocRA checks it with a signature from the account that controls the contract or asset.

## Why ownership matters

Without a check, a project could attach a busy contract it doesn't run to its report and borrow someone else's traction. A **verified** badge on a source means BlocRA saw a signature from the account that administers it.

## How the check works

1. On the source, choose **Verify ownership**. BlocRA works out which account controls it: the contract's admin or deployer, or the asset's issuer. It then creates a one-time **challenge**: a short message naming the project, the source and a random value.
2. Sign the message with that account, in your wallet or with the `stellar` CLI. Signing a message is free, sends nothing to the network and can't move funds.
3. Submit the signature. BlocRA checks it is a valid Ed25519 signature over the exact message by the expected account, then marks the source verified with the time and method.

Each challenge works once and expires. A signature for one project can't be reused for another.

:::limit What is and isn't checked
Verification proves that whoever added the source controls the admin, deployer or issuer account *now*. It says nothing about who wrote the code, and a contract with no admin can only be checked through its deployer.
:::

## GitHub repositories

A `github` source is verified when your linked GitHub login can be shown, through GitHub's public API, to be the owner or a collaborator of the repository. BlocRA does not keep a GitHub token for this. The source records what was checked.

## Asset and contract ids

- Contracts are `C…` strkeys, 56 characters. Paste the id, not a link.
- Assets are a code and an issuer `G…`. `USDC` alone is not enough: anyone can issue an asset called USDC.
- XLM, the native asset, has no issuer and can't be "owned".
