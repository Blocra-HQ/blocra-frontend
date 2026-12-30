---
title: What BlocRA is and who it's for
slug: what-is-blocra
part: Understand
summary: Analytics you can check: what BlocRA does, who uses it, and how this Book is laid out.
---

# What BlocRA is and who it's for

BlocRA is an analytics service for the Stellar network whose numbers you can check. It reads the ledgers the network closes, stores what happened in tables you can query with SQL, and turns that data into reports that BlocRA signs. Anyone who receives a report can confirm, without trusting the sender, that BlocRA produced it and that not a single figure was changed.

## The problem it solves

Projects are asked for numbers all the time. A grant program wants to know how many people use a contract. An investor wants monthly active users. A partner wants to see whether payments actually arrive. The usual answers are a screenshot of a dashboard, a spreadsheet, or a sentence in a pitch deck. All of them are claims: the reader has to trust whoever made them.

On a public blockchain the raw facts are already public, so the claim can be replaced by evidence. Doing that by hand is slow, though. You have to know which accounts and contracts to look at, how to decode contract events, how to tell real users from bots and relayers, and how to present the result so someone else can repeat it. BlocRA does that work and signs the output, so the evidence travels with the report.

## Who it's for

- **Project teams** building on Stellar who need to show traction: a grant milestone, an investor update, a public dashboard on their website.
- **Reviewers, investors and partners** who receive those numbers and want to check them in a minute, with no account.
- **Analysts and developers** who want to ask their own questions of Stellar data with SQL, save them, and chart them.
- **Builders of agent and payment apps** who want to see how AI agents pay each other on the network.

## What you can do with it

| You want to | Where |
|---|---|
| See what the network is doing right now | [Network Dashboard](/app/network) |
| Understand who uses one smart contract, and how | [Contract Analysis](/app/contracts) |
| Produce a signed usage report for a contract or asset | [Reports](/app/reports) |
| Check a report someone sent you | [Verify](/verify) |
| Ask your own question in SQL | [Query Editor](/app/query) |
| Keep charts together | [Dashboard Builder](/app/builder) |
| Group your contracts, assets and own data into one project | [Projects](/app/projects) |

:::new Projects, Proof Reports and Agent Payments
Projects, Proof Reports and the Agent Payments page are new in this release, and all three run on the live service. Chapters 7 to 13 describe them; where a part needs something the hosted service doesn't have, such as an email provider, the chapter says so.
:::

## What BlocRA is not

BlocRA is not a wallet, an exchange or a block explorer. It never holds your funds and never asks for a secret key. It does not give investment advice, and a report that shows high usage is not a statement that a project is good. It reports what happened on the ledger, how it was counted, and what it could not see.

## How to read this Book

The Book has four parts. Reading it takes about an hour; trying every example as you go takes an afternoon.

1. **Understand** (chapters 1 to 5): Stellar, Soroban contracts and why verifiable data matters, in plain language. No code.
2. **Use** (chapters 6 to 14): every page of BlocRA, from your first ten minutes to publishing a report on-chain.
3. **Build** (chapters 15 to 19): SQL from zero, the data model, dashboards, the SDK, API and CLI, and GitHub.
4. **Trust** (chapter 20): the methodology, the limits, security and privacy, a glossary and an FAQ.

Code blocks marked **Try it** open the page or query they describe, with the example already loaded. Search the whole Book with the box on the left (press `/`). Your progress is kept in this browser.

:::try /app/network Open the Network Dashboard
