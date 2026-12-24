---
title: Connecting your backend or database safely
slug: connect-your-backend
part: Use
summary: Exactly what BlocRA does and refuses to do when it reads your API, database or files.
---

# Connecting your backend or database safely

:::new New in this release
Off-chain sources are new, with projects. The rules below are the ones the connectors are built to.
:::

Comparing your own records with the chain is the most useful thing a report can do, and it means letting BlocRA read your systems. This chapter lists the rules that keep that safe, so you can decide what to connect.

## The principle: read-only, least access

Give BlocRA the least access that answers your question. A read-only database user with access to two tables is better than an admin login. An API key scoped to one endpoint is better than a master key. A CSV export is better than either, if a one-off comparison is all you need.

## Your API (`rest` sources)

- Only `https` URLs are accepted.
- Before each request BlocRA resolves the host name and refuses private, loopback, link-local, carrier-grade NAT, multicast and cloud metadata addresses, then connects to the address it checked. This stops a source from being pointed at BlocRA's own network.
- Redirects are not followed. Each request times out after 10 seconds and reads at most 2 MB.
- Authentication: none, an API key header (you name the header), or a bearer token. The token is stored encrypted and never shown again.

## Your database (`postgres` sources)

BlocRA refuses to use a role that could change anything:

- roles that are superusers or can create roles or databases are refused;
- if the user can insert, update, delete or truncate any table, or create objects in a schema, the connection is refused;
- every query runs inside a read-only transaction, with a statement timeout and a row limit;
- the host is checked with the same address rules as API sources.

Create a dedicated user, grant `SELECT` on the tables you want compared, and nothing else.

## Files (`file` sources)

Upload CSV or JSON, up to 5 MB and 50,000 rows. Rows are stored with the project and deleted with the source.

## What the AI sees

When BlocRA proposes metrics from your data, the model receives the **schema** (column names and types), **statistics** (counts, distinct values, ranges) and **aggregates**. It never receives raw rows. If no model is configured, a rule-based proposer runs instead and says so.

## Testing a connection

Every source has a **Test** button. It connects, runs the safety checks above, and reports what it found: tables for a database, a sample status for an API, row counts for files and events. A failed test shows the reason without echoing your secret.

:::limit Self-reported, always
BlocRA can read your data but can't prove it's true. Numbers from off-chain sources are labelled self-reported in every report, and only the comparison with the chain (chapter 11) adds evidence.
:::
