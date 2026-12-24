---
title: "Claims versus proof: why verifiable data matters"
slug: claims-vs-proof
part: Understand
summary: Why a screenshot is a claim, why a signed report computed from public data is evidence, and what a signature does and doesn't prove.
---

# Claims versus proof

Every number in a pitch deck is a claim. "10,000 monthly users" might be true, rounded up, counted generously, or made up, and the reader cannot tell which. On a public ledger the underlying facts are open to anyone, so the claim can be replaced with something better: a figure that anyone can recompute, or that a trusted party computed and signed.

## Three levels of trust

| Level | Example | What the reader must trust |
|---|---|---|
| Claim | "We have 10k users" in a deck | The team's honesty and counting |
| Reproducible | A SQL query over public ledger data | Only the data and the query, which they can rerun |
| Signed | A BlocRA report with an Ed25519 signature | That the signing key is BlocRA's, and BlocRA's published method |

BlocRA offers the second and the third. The [Query Editor](/app/query) lets anyone rerun a question over the same collected ledgers. Traction reports are computed by BlocRA, never by the project, and signed with BlocRA's key, so a project cannot nudge a figure before it reaches a reviewer.

## What a signature proves

A digital signature ties a piece of data to a key. BlocRA signs the exact bytes of each report with its Ed25519 key, whose public half is published at `GET /api/attestation/key`. When you verify a report:

- **Authenticity**: the report was signed by the key you trust as BlocRA's.
- **Integrity**: not a character has changed since. Editing one digit breaks the signature.

## What a signature doesn't prove

A signature says *who* produced a report and that it is *unchanged*. It does not make the numbers mean more than they do.

- **It doesn't prove the users are people.** BlocRA flags accounts that behave like bots (1,000 or more calls in a single day) and shows how concentrated activity is, but one person can still run many accounts.
- **It doesn't prove completeness beyond coverage.** BlocRA only knows the ledgers it collected. Every report states its coverage. Read it.
- **It doesn't prove off-chain facts.** Revenue in your bank, sign-ups in your database and support tickets live outside the ledger. Chapter 11 explains how BlocRA compares your own records with the chain, and labels which side each number comes from.

## Publishing makes it public

A signed file can be kept private and shared with one reviewer. **Publishing** goes further: it writes the file's fingerprint (its sha256 hash) to BlocRA's report registry contract, with your wallet's signature and a timestamp. Anyone can then check that the exact file was published, by whom and when, and whether it was later revoked. Chapter 12 walks through it.

:::note The idea in one line
Don't ask people to believe your numbers: give them a file they can check in a minute.
:::
