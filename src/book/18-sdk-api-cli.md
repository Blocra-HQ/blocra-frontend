---
title: The SDK, API and CLI: using BlocRA inside your own app
slug: sdk-api-cli
part: Build
summary: Send events, read metrics, fetch and verify signed reports from code, from a terminal or from CI. Includes the full API reference.
---

# The SDK, API and CLI

Everything the website shows comes from a public JSON API. Three tools sit on top of it: the API itself, a TypeScript SDK, and the `blocra` command-line tool.

## The API

The API lives at `/api` on the BlocRA backend (`https://blocra-backend.onrender.com/api` for the hosted service). Responses are JSON with a `success` field. The full specification is at `/api/openapi.json`, and the [API page](/book/api) lets you try every endpoint.

A few to start with:

| Endpoint | Returns |
|---|---|
| `GET /api/health` | Whether the service is up |
| `GET /api/dashboards/history` | Recent stored ledgers |
| `GET /api/reports/subjects` | The most active contracts or assets |
| `GET /api/reports/traction` | A traction report; add `signed=true` for the signed envelope |
| `GET /api/contracts/{id}/activity` | A contract's activity over time |
| `GET /api/contracts/{id}/interface` | A contract's functions and events |
| `POST /api/query/run` | Rows from a read-only SQL query |
| `GET /api/attestation/key` | BlocRA's report signing key |

**Time frames** work the same everywhere: `range` is `today`, `yesterday`, `all` or a number and unit (`24h`, `7d`, `2w`, `1m`, `1y`), or give `from` and `to` as dates.

```bash
curl "https://blocra-backend.onrender.com/api/reports/traction?subject=XLM&range=7d"
```

## API keys and the public API

:::new New in this release
Project API keys and the public v1 endpoints are new, with projects.
:::

Each project can have API keys, created on its page and shown **once**:

| Kind | Prefix | Use |
|---|---|---|
| Secret | `blc_sk_` | Servers only. Can send events and create reports |
| Publishable | `blc_pk_` | Safe in a browser. Read-only scopes only |

Scopes: `events:write`, `metrics:read`, `reports:read`, `reports:write`. BlocRA stores only a hash of each key, so a lost key can't be recovered, only revoked and replaced. Send the key as `Authorization: Bearer <key>`.

:::new The public endpoints
- `POST /api/v1/events` (scope `events:write`): up to 500 events per call. Each has a `name` and an `idempotency_key`, and optionally `occurred_at`, `account`, `tx_hash`, `amount`, `asset` and `properties`. Resending an event with the same key counts as a duplicate, not an error. The response lists accepted, duplicate and rejected events.
- `GET /api/v1/metrics` (scope `metrics:read`): event counts by name and by day, amounts by asset, and your saved metrics.
- `GET /api/v1/project` (any valid key): the key's project.
:::

## The SDK

:::new New in this release
The TypeScript SDK, [`@blocra/sdk`](https://www.npmjs.com/package/@blocra/sdk), and its React companion [`@blocra/react`](https://www.npmjs.com/package/@blocra/react) are on npm.
:::

```bash
npm install @blocra/sdk        # React components: npm install @blocra/react
```

The SDK has no dependencies and runs on Node 20+, Deno, Bun, edge runtimes and browsers.

It talks to BlocRA's API (`https://blocra-backend.onrender.com`) out of the box. You need one thing from the website: an API key. Open **Projects**, pick your project, then **API keys**, and create one. A `blc_sk_...` key can send events and stays on your server; a `blc_pk_...` key can only read and is safe in a browser. Events you send appear in the project's **Metrics** tab and in its Proof Report. To use your own BlocRA server, pass `baseUrl: "https://your-server"`.

```ts
import { BlocRA } from "@blocra/sdk";

const blocra = new BlocRA({ apiKey: process.env.BLOCRA_KEY! });
blocra.track("payment_settled", { account: "G...", txHash, amount: "25", asset: "USDC" });
await blocra.flush(); // before a short-lived process exits
```

- **Batching**: events are sent in batches (50 by default, at most 500) or every two seconds.
- **Idempotency**: every event gets a key. Pass your own (an order id, a transaction hash) and a resend is harmless.
- **Retries**: network errors, timeouts, rate limits and server errors are retried with backoff, reusing the same keys, so a retry never double counts. If BlocRA stays down, events wait in a queue for the next flush.
- **Matching**: `account`, `txHash`, `amount`, `asset` and `occurredAt` are what BlocRA uses to match your events with on-chain activity (chapter 11).

Reading, and verifying a signed report in your own code:

```ts
await blocra.metrics({ from: "2026-12-01", name: "payment_settled" });

import { verifyReport } from "@blocra/sdk/verify";
const result = await verifyReport(fileText, { trustedKeys: "G..." });
result.ok;      // true only if every check passed
result.reasons; // why not, in plain words
```

`verifyReport` runs the same checks as `blocra verify` and the Verify page. `@blocra/react` adds a `<VerifiedBadge>` that checks a report in the reader's browser, and `<LineChart>` and `<BarChart>` in BlocRA's chart style.

## The CLI

`blocra` fetches signed reports and verifies them, in a terminal or in CI. Nothing is computed on your machine, so numbers can't be adjusted before they reach a reviewer.

```bash
cargo install --git https://github.com/Blocra-HQ/blocra-cli --locked

# once per project: writes blocra.json and pins BlocRA's signing key
blocra init --subject <contract id or CODE:ISSUER>

# signed .md and .json reports
blocra report --range 30d

# anyone can check a report
blocra verify report.md

# the API's signing key and methodology version
blocra key
```

Prebuilt binaries for Linux, macOS and Windows are on the [releases page](https://github.com/Blocra-HQ/blocra-cli/releases). Report periods: `--days 7`, `--range` (`today`, `yesterday`, `all`, `7d`, `2w`, `1m`, `1y`) or `--from` and `--to` dates. Declare relayers that sign everything themselves with `--relayer`.

## API reference

Generated from the backend's OpenAPI specification. A lock marks endpoints that need you to be signed in.

:::api-reference
