<div align="center">

<img src="public/blocra-logo.png" width="88" alt="BlocRA logo" />

# blocra-frontend

The web app for **BlocRA**, a blockchain analytics platform built for Stellar.

React · TypeScript · Vite · Tailwind CSS · Stellar SDK · Varial wallet

</div>

---

## Overview

BlocRA is Stellar analytics: explore network activity, analyze Soroban contracts, query collected
ledger data with SQL, build dashboards, and produce traction reports that can be verified on Stellar.
The backend collects Stellar ledgers as they close, and reports say how many ledgers they cover.

Live: https://blocra-app.vercel.app (the API runs on a free plan, so the first load can take about a minute).
The live site shows Stellar only. Code for 35 other chains (Solana, 31 EVM networks and three Cosmos SDK
chains) is loaded only when `VITE_ENABLED_CHAINS` lists them and the backend is a multichain build.

This repository is the browser app. It works with:

| Repo | Role |
|------|------|
| [blocra-backend](https://github.com/Blocra-HQ/blocra-backend) | Rust API: ledger collector, SQL, reports, sign-in, projects |
| [blocra-contracts](https://github.com/Blocra-HQ/blocra-contracts) | Soroban report registry contract |
| [blocra-cli](https://github.com/Blocra-HQ/blocra-cli), [blocra-sdk](https://github.com/Blocra-HQ/blocra-sdk) | The same report checks in a terminal and in your own code |
| [blocra-research](https://github.com/Blocra-HQ/blocra-research) | Verified chain and RPC registry the app's chain lists come from |

## Features

| Page | Route | What it does |
|------|-------|--------------|
| Overview | `/app` | The network now, your projects and where to go next. `/` is the landing page. |
| Network | `/app/network` | Live figures for the latest ledger from the backend: transactions, active users, operations, fees, success rate and operation types. Charts start from the last 60 stored ledgers. Figures the backend cannot read exactly show as a dash with a note. |
| Agent payments | `/app/agent-payments` | x402 and MPP payments found in the collected ledgers, with the range they were read from. |
| Contract analysis | `/app/contracts` | A Soroban contract's events and activity: event mix, users, transfer volume, top callers and timelines, with CSV, JSON and image export, and a written summary as PDF or DOCX (by the AI analyst, or a statistical one labelled as such when no AI is set up). |
| Reports | `/app/reports` | Verifiable traction report for a Soroban contract or an asset (see [Reports](#reports)). |
| Projects | `/app/projects` | Your contracts, assets, APIs, databases, files and app events; ownership checks, API keys and Proof Reports. Needs an account. |
| Shared Proof Report | `/r/:token` | A Proof Report opened from a share link. |
| Verified reports | `/verified` | Reports published to the on-chain registry. |
| Verify | `/verify` | Checks a report file in the browser (it is never uploaded) against BlocRA's signature and the on-chain registry. See [Verify](#verify). |
| Query editor | `/app/query` | SQL over the stored ledgers, transactions, operations, events and daily tables, with schema, data coverage, sample queries, CSV export and SQL from a question by the AI analyst. |
| Data explorer | `/app/explorer` | Page through stored ledgers, transactions and operations. |
| Dashboard builder | `/app/builder` | Charts, tables and numbers from SQL queries, exported as PNG or JSON. Saved to your account, or in the browser when signed out. |
| Library | `/app/library` | Saved queries and dashboards. |
| Book | `/book` | The documentation, with an API reference at `/book/api`. |
| Settings, profile, admin | `/app/settings`, `/app/profile`, `/app/admin` | Your account, linked wallet, and the admin pages. |

Old addresses such as `/reports`, `/query` and `/verify-report` redirect to these.

Sign-in is through Google or GitHub. The Varial wallet can be linked to an account and signs report
publications; it is not a way to sign in. The AI analyst needs a signed-in user and an AI provider on the
backend.

## How data flows

```
   browser ── same origin: /api ──► blocra-backend ──► Horizon and Stellar RPC (ledgers, events)
      │                             (collector, SQL,   └─► AI provider (optional)
      │                              reports, accounts)
      ├── JSON-RPC ──► Stellar RPC (contract events, report registry)
      └── sign ──────► Varial wallet
```

- **Backend:** collects Stellar ledgers into its analytics store and serves the network dashboard and its
  history, SQL, reports, the AI analyst, sign-in, projects, saved queries and dashboards. `/api` is proxied
  to it (by `vercel.json` in production, by Vite in development), so the session cookie stays first-party.
- **Directly from the browser:** contract events and the report registry are read from public RPCs.
  The endpoints in `src/config/` were checked for a live, current head block and a browser CORS preflight
  in [blocra-research](https://github.com/Blocra-HQ/blocra-research).
- **Varial:** signs the message that links a wallet and the report-registry transactions. Keys never leave the wallet.

## Reports

`/app/reports` produces a **Stellar traction report**: independent usage figures for a Soroban contract
or a Stellar asset, for teams proving traction to grant reviewers and investors, issuers tracking
holders and flows, and investors comparing projects. The backend computes every figure from the
mainnet ledgers it has collected and **signs** the report with BlocRA's Ed25519 key
(`GET /api/reports/traction?subject=<C… | XLM | CODE:ISSUER>&range=<period>&chain=stellar&signed=true[&relayers=G…,G…]`).
The page renders the signed `report_json` as-is; anything missing shows as "—".

The website and the [blocra CLI](https://github.com/Blocra-HQ/blocra-cli) produce **the same files**:
a report exported here passes `blocra verify`, and one written by `blocra report` verifies here.

- **Pick a subject:** contract or asset, from the most active ones (`GET /api/reports/subjects`) or by
  pasting an id.
- **Pick a period:** Today, 7 days, 30 days, 90 days, 1 year, All time, or Custom UTC dates (both
  days included). Reports cover whole UTC days. Links of the form
  `/app/reports?subject=<id>&range=30d` (or `&from=2026-11-01&to=2026-11-16`, or the older `&days=7`;
  optionally `&relayers=G…`) open a report directly.
- **Declared relayers (contracts, optional):** comma-separated `G…` accounts your project uses to
  submit transactions for users, sent as `relayers=` (the CLI's `--relayer`). Users who sign their own
  authorization are found automatically; list only relayers that sign everything themselves, so their
  calls are reported separately instead of counting as one very active user.
- **Document:** header (subject, network, UTC period, method version, signature status), a
  partial-data notice when BlocRA's coverage is shorter than the period, scorecard with change vs the
  previous period, key findings, daily activity, retention and user quality (top-10 share, bot-like
  accounts, calls submitted by relayers or sponsors, smart-wallet accounts, declared relayers, top
  accounts), contract functions or asset snapshot, ecosystem rank, coverage and methodology, and a
  verification section with the attestation (signer, method version, report sha256, signed at) and
  the last export's file sha256 and registry status.
- **Exports:**
  - **Verifiable report (.md)**: exactly `blocra report`'s Markdown, with the signed envelope embedded
    at the end. `blocra verify file.md` checks the signature and that the text was not edited.
  - **Signed data (.json)**: the signed envelope `{report_json, attestation}`, as the CLI writes it.
  - **PDF (rendering)**: for reading and printing. Not itself verifiable; it says so on every page and
    names the report sha256 and signer in the footer. **Print / Save as PDF** prints the page.

  Each file is built once, and the same bytes are downloaded, hashed and published.
- **Unsigned servers:** if the backend has no signing key (`503` on `signed=true`) the unsigned report
  is shown with a visible notice that this server does not sign reports, and its exports cannot
  be verified.
- **Publish:** records the last exported file's sha256 in the report registry with Varial
  (title `Traction report: <subject> <from>–<to>`, chain `stellar`), an extra check on top of the
  signature; anyone with that exact file can look it up at `/verify`.
- **AI summary (optional):** "Add AI summary" asks the backend AI analyst to summarise the figures; it
  is shown in a labelled box and included in the PDF only. The signed .md/.json never contain it.

### One report format for the website and the CLI

The [blocra CLI](https://github.com/Blocra-HQ/blocra-cli) is written in Rust; the website renders the
same files in the browser with `src/lib/blocra/markdown.js`. The two renderers are kept byte-identical
by golden files in blocra-cli's `test/fixtures`, which both must reproduce. `src/lib/blocra/defaults.js`
(official API and signing keys) is generated from blocra-cli's `defaults.json`;
`src/lib/blocra/verify.ts` is the browser verifier (WebCrypto Ed25519) and `src/lib/blocra/files.ts`
names and writes the exports like the CLI.

```bash
npm run check:blocra                 # renderer vs golden files, keys vs defaults.json (skipped without ../blocra-cli)
node scripts/sync-blocra.mjs --write # regenerate defaults.js after the CLI's keys change (BLOCRA_CLI_DIR to override the path)
npm run test:reports                 # that check + report tests + web/CLI cross-check
```

`scripts/blocra-sync.test.ts` takes real signed envelopes (from a backend at `BLOCRA_API`,
`localhost:10000` or `localhost:3001`, else the CLI's signed fixtures), exports them with the website
code, and asserts that the `blocra` binary (`BLOCRA_BIN`, or built from `../blocra-cli` with cargo)
and the browser verifier both say VALID for the genuine files and FAIL for a tampered figure, a
tampered signed number or another key.

## Verify

`/verify` checks a file in the browser, the way `blocra verify` does:

1. **BlocRA signature** (`.md` or `.json`): reads the signed envelope (embedded in the Markdown, or the
   JSON itself), checks the Ed25519 signature over `report_json` with WebCrypto
   (`crypto.subtle.verify('Ed25519', …)`; the `G…` signer is decoded with the CLI's strkey code,
   checksum included), checks the signer is the trusted key and, for Markdown, re-renders the body
   from the signed report and requires the file text to match exactly. The trusted key is BlocRA's
   official keys built into the site (`OFFICIAL_KEYS`, mirrored from the CLI; empty for now), else the
   key served at `GET /api/attestation/key`; the page shows which key it trusted. Browsers without
   WebCrypto Ed25519 get a clear "cannot check" result, never a pass.
2. **On-chain registry** (any file, including PDF/DOCX): the file's sha256 is looked up in the report
   registry on Stellar, showing who published it and when, or that it was revoked.

## Query editor and dashboards

The backend keeps an analytics database of the Stellar ledgers it has collected, with their transactions,
operations and contract events. The Query Editor and the
Dashboard Builder query it through the backend (`POST /api/query/run`); nothing runs against chain
RPCs from the browser.

| Table | One row per | Main columns |
|-------|-------------|--------------|
| `blocks` | stored block or ledger | `chain`, `block_number`, `timestamp` (unix s), `transaction_count`, `successful_txs`, `failed_txs`, `unique_senders`, `operation_count`, `total_fees`, `fee_unit`, `gas_used` |
| `transactions` | transaction (Stellar) | `chain`, `block_number`, `timestamp`, `hash`, `sender`, `fee`, `operation_count`, `successful` (0/1) |
| `operations` | operation (Stellar) | `chain`, `block_number`, `timestamp`, `id`, `tx_hash`, `type`, `source`, `contract`, `function`, `user_account`, `asset`, `amount` |
| `events`, `token_transfers` | contract event, token movement | see the editor's sidebar or [the Book](https://blocra-app.vercel.app/book) |
| `event_daily`, `token_flow_daily`, `contract_reach_daily` | contract and UTC day | daily totals, kept longer than the raw rows |

- **SQL:** SQLite, read-only (`SELECT` or `WITH`), up to 1000 rows per query; results say when they
  were truncated. Group by time with `strftime('%H:%M', timestamp, 'unixepoch')` (UTC).
  `blocks.operation_count` counts operations of successful transactions only; the `operations` table
  holds every operation, including those of failed transactions.
- **Editor:** the sidebar lists tables, columns and how much data is stored per chain, plus sample
  queries. Results export to CSV (RFC 4180 quoting, UTF-8). "Generate SQL" asks the backend AI
  analyst (`POST /api/ai/sql`) and places the query in the editor for review.
- **Dashboard Builder:** each widget is a query and a chart type (bar, line, pie, table, number).
  The first text column labels the chart and the first numeric column is plotted, in the order the
  query returns rows. Saved dashboards re-run their queries when opened. **Export** downloads the
  canvas as a PNG or the definition (name, widgets with SQL, type, position and size) as JSON;
  **Import JSON** loads such a file.

```sql
SELECT strftime('%H:%M', timestamp, 'unixepoch') AS minute, SUM(transaction_count) AS txs
FROM blocks WHERE chain = 'stellar'
GROUP BY minute ORDER BY minute;
```

## Getting started

### Prerequisites

- Node.js 22 and npm
- A running [blocra-backend](https://github.com/Blocra-HQ/blocra-backend) (defaults to `http://localhost:5000`)
- The [Varial](https://varialwallet.com/) browser extension, only for linking a wallet and publishing reports

### Install and run

```bash
git clone https://github.com/Blocra-HQ/blocra-frontend.git
cd blocra-frontend
npm ci
BACKEND_PROXY_TARGET=http://127.0.0.1:5000 npm run dev   # http://localhost:8080
```

### Environment variables

Vite reads these at build time (`.env`, `.env.production`, or your host's settings).

| Variable | Default | Used for |
|----------|---------|----------|
| `BACKEND_PROXY_TARGET` | `http://127.0.0.1:5000` | Development and preview only: where Vite sends `/api` and `/uploads`. The build itself needs no backend address. |
| `VITE_ENABLED_CHAINS` | `stellar` | Chains shown, comma-separated. Others need a multichain backend. |
| `VITE_STELLAR_NETWORK` | `testnet` | Network passphrase for wallet signing and the explorer links (`mainnet` or `testnet`). Match it to where the report registry is deployed. |
| `VITE_STELLAR_RPC_URL` | `soroban-testnet.stellar.org` (testnet) | Soroban RPC for report-registry reads and writes. |
| `VITE_REPORT_REGISTRY_CONTRACT_ID` | testnet registry `CD7UABTK…5CPW` | Report registry contract to publish to and verify against. |

Contract events and dashboards use the RPC lists in `src/config/`; Stellar's are mainnet endpoints.

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Dev server on port 8080 |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |
| `npx tsc -p tsconfig.app.json --noEmit` | Type-check |
| `npm run check:book` | Book links and API paths exist |
| `npm run check:layout` | Pages fill the width |
| `npm run test:book-sql` | Runs the Book's SQL examples against a backend |
| `npm run test:e2e` | Browser checks, see [e2e/README.md](e2e/README.md) |
| `npm run check:blocra` | Check the website renderer and keys against `../blocra-cli` |
| `npm run test:reports` | Report tests and the web/CLI verification cross-check |

## Deployment

### Vercel

`vercel.json` sets everything else: Vite preset, `npm ci`, `npm run build`, output `dist/`, a
fallback to `index.html` so links such as `/reports` load directly, long-lived caching for the
hashed `assets/`, and basic security headers. Node 22 (`engines` in `package.json`).

1. Deploy the backend first (blocra-backend, Render). The production API is
   `https://blocra-backend.onrender.com`.
2. In Vercel: **Add New → Project**, import `Blocra-HQ/blocra-frontend`, production branch `main`.
   Vercel picks up the settings from `vercel.json`.
3. **No backend URL is needed at build time.** `vercel.json` rewrites `/api/*` and `/uploads/*` to the
   backend, so the browser only ever talks to the site's own origin (session cookies stay first-party
   and no CORS is involved). If the backend moves, change the two rewrite destinations.
   Leave the Stellar variables unset to use the testnet report registry; set all three
   (`VITE_STELLAR_NETWORK`, `VITE_STELLAR_RPC_URL`, `VITE_REPORT_REGISTRY_CONTRACT_ID`) together if
   you deploy the registry on mainnet.
4. **Deploy**, then set the backend's `PUBLIC_URL` on Render to the Vercel address (OAuth callbacks
   are built from it).

Vercel preview deployments get their own URLs; add one to `CORS_ORIGIN` to test it against the
backend.

### Elsewhere

Any static host works: serve `dist/` with a fallback to `index.html` for client-side routes.

## Project layout

```
src/
├── App.tsx                 routes, and redirects from old addresses
├── pages/                  Landing, Overview, Index (network), ContractEventsEDA, Reports, VerifyReport,
│                           AgentPayments, QueryEditor, DashboardBuilder, projects/, proof/, Book, ...
├── book/                   the documentation (Markdown) and generated API reference
├── components/             layout, brand, charts, proof, reports, query, ai, ui (shadcn/ui)
├── lib/tractionReport*.ts  traction report formatting for the page, PDF rendering
├── lib/blocra/             report renderer (kept identical to blocra-cli), browser verifier, export files
├── config/
│   ├── chains.ts           Stellar and the chain settings
│   ├── chains-multichain.ts  the other chains (generated from blocra-research)
│   └── api.ts              backend URL handling
├── contexts/               chain selection, wallet (Varial), auth, theme, preferences
├── integrations/           network settings, wallet-signed contract calls, report registry
├── services/               API clients, UniversalEventFetcher (contract events), PDFReportService, ...
└── hooks/
```

## Maintaining chains and RPCs

The chain lists come from `chains.json` in [blocra-research](https://github.com/Blocra-HQ/blocra-research).
To add a chain or change an RPC, edit `chains.json` there and run `scripts/check_rpcs.py` to confirm every
endpoint is alive, current and browser-callable. Then regenerate `src/config/chains-multichain.ts` with
`scripts/gen_chains_ts.py`, or edit the Stellar entry in `src/config/chains.ts` by hand, and run the script
with `--check`. blocra-research runs that check every week.

## Notes and known limitations

- **AI quality depends on the model.** Reports, chat and SQL come from whatever model the backend is
  configured with; small local models can misdescribe a contract. Always review generated SQL.
- **Event data has limits.** Some figures (success rate, gas price) show `n/a` in Contract Analysis because
  they can't be measured from events alone; nothing is estimated.
- **Coverage.** Ledgers the backend skipped while it was behind are missing until they are fetched again, and
  some never are. Reports and activity pages show how many ledgers they cover.
- **Soroban event window.** Public Stellar RPCs keep about 7 days of events, so Soroban contract analysis
  covers that window.
- **Traction report history.** Reports cover only the time since BlocRA's ledger collector started, and
  on the free plan it starts again after every restart;
  until a full period (and the one before it) is collected, reports say so and changes vs the previous
  period show as "—".

## History

The app began as Starklytics (Starknet analytics), was renamed BloDI and then BlocRA, and moved from
Starknet to Stellar. The Stellar wallet context and Freighter transaction helpers were imported from
[stellar-insights](https://github.com/Ndifreke000/stellar-insights) with their commit history. The
bounty feature was removed; the on-chain piece is now the report registry.

## License

[MIT](LICENSE)
