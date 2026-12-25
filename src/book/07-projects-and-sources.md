---
title: Projects and sources
slug: projects-and-sources
part: Use
summary: A project groups everything about one product (its contracts, assets and your own data) so reports can tell the whole story.
---

# Projects and sources

:::new New in this release
Projects are new. Projects, sources, ownership verification and API keys are live on the [Projects](/app/projects) page. Testing connections to your own API or database, file uploads and proposed metrics depend on the connector service, which is being finished: until it is deployed, the page says these aren't available on the server yet.
:::

A traction report about one contract tells part of a story. A real product usually has several contracts, an asset or two, and its own backend: a database of sign-ups, an API with orders, a log of events. A **project** puts them together so BlocRA can report on the product as a whole and compare what your systems say with what the chain shows.

## What a project holds

A project has a name, an optional description, logo and GitHub repository, and a list of **sources**. Each source is one place data comes from:

| Kind | What it is | What you give |
|---|---|---|
| `stellar_contract` | A Soroban contract | Its contract id (`C…`) |
| `stellar_asset` | A classic asset | Code and issuer |
| `rest` | Your HTTP API | An `https` URL, optional OpenAPI URL, and an auth method |
| `postgres` | Your database, read-only | Host, port, database, user, SSL mode, and a password |
| `events` | Events your app sends to BlocRA | Nothing: you send them with an API key (chapter 18) |
| `file` | A CSV or JSON export | The file, up to 5 MB and 50,000 rows |
| `github` | Your code repository | `owner/repo` |

On-chain sources are **verified** when you prove you control them (chapter 8). Off-chain sources are labelled as **self-reported** in every report, because BlocRA can read them but cannot prove they are true.

## Creating a project

1. Open [Projects](/app/projects) (you need to be signed in) and create a project with a name.
2. Add your contracts and assets. BlocRA can analyze them at once; verifying ownership is a separate step.
3. Add your own data if you want reconciliation: an API, a read-only database user, an uploaded file or an event stream.
4. Create an API key if your app will send events or read metrics (chapter 18).

![The project page with its sources](screenshot:audit/screenshots/app-projects-light-1440.jpg)

## Secrets

Passwords and tokens you give for a source are encrypted on the server with AES-256-GCM before they are stored, each bound to its own source so it can't be swapped into another. They are never sent back to the browser: the app only shows that a source *has* a secret. Deleting a source deletes its secret and all the data read from it. Chapter 9 covers connecting your systems safely.

## Metrics from your own data

For each source, BlocRA can propose **recipes**: named metrics like users, payments, revenue, retention, failures and funnels, written as SQL or a JSON path over your data. The proposals are made from your data's schema and statistics, never from raw rows. Without an AI model configured, a deterministic rule-based proposer is used and labelled as such. You accept, edit or delete each recipe; only accepted ones are used in reports.

## Who can see a project

Only you. Every project request checks that you own the project, and someone else's project returns "not found" rather than "forbidden", so project ids don't reveal that a project exists.
