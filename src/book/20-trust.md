---
title: Methodology, limits, security and privacy
slug: trust
part: Trust
summary: How every figure is counted, what BlocRA can't see, how your data is protected, plus a glossary and answers to common questions.
---

# Methodology, limits, security and privacy

This chapter collects the rules in one place. If a figure in BlocRA surprises you, the answer is probably here.

## Methodology

These are the rules traction reports state in their own methodology section.

- **Source.** Stellar ledgers, read from Horizon by BlocRA's collector as they close and stored with their transactions and operations. Each report says how many ledgers of its period it covers. Contract events come from Stellar RPC.
- **Days.** UTC calendar days. The latest day may be partial.
- **A contract call** is one `invoke_host_function` operation targeting the contract. Its account is the first account (`G…`) or smart wallet (`C…`) that signed an authorization entry for it, so calls sent through relayers, fee sponsors or fee bumps count for the user. Calls without authorization entries count for the operation's source. Failed calls are included in calls and counted in failed.
- **Declared relayers** are left out of account counts, concentration and retention; calls they sent without user authorization are reported separately.
- **Asset activity** is payments and path payments of the asset; the account is the sender. Volume sums successful payments to other accounts in the asset's units; payments to oneself are counted as self-payments and left out of volume.
- **Automated (bot-like) accounts** made at least 1,000 calls (or payments) on a single day.
- **New accounts** were first seen during the period in all the data BlocRA has collected. With less history than the period, they are marked unreliable.
- **Rank** compares active accounts with every contract (or asset) active in the same period. The failure-rate median uses peers with at least 10 active accounts.
- **Findings** are fixed rules over the figures, not model output. A finding never states a number that wasn't measured.

## Limits

:::limit What BlocRA can't tell you
- **People.** It counts accounts. One person can run many; many people can share a custodial account.
- **Before collection began.** Coverage starts when the collector started. Every report states it.
- **Gaps.** Ledgers skipped when the collector fell far behind, and ledgers whose events RPC couldn't return. Both are recorded in coverage.
- **Silent contracts.** Inner calls are seen only through events. A contract that emits none is invisible when another contract calls it.
- **Off-chain truth.** Your own data is self-reported. BlocRA can compare it with the chain, not prove it.
- **The hosted demo.** It runs on a free plan that may restart and lose stored history.
:::

## Security

- **Sign-in** is through GitHub or Google. Sessions are cookies the page's scripts can't read, and requests that change something need a CSRF token and are refused from other sites.
- **Read-only SQL.** Queries run on a separate read-only connection to a database that holds only public chain data, one statement at a time, with a 10-second limit and a 1,000-row cap.
- **Signing key.** Reports are signed with BlocRA's Ed25519 key. It never holds funds, and its public half is published at `GET /api/attestation/key`.
- **Secrets you give BlocRA** (database passwords, API tokens) are encrypted with AES-256-GCM, bound to their source, and never returned to the browser.
- **API keys** are stored as hashes. A key is shown once, can be scoped and given an expiry, and can be revoked.
- **Outbound requests** to your API go only to public `https` addresses, without redirects, with a timeout and a size cap.
- **Database sources** are refused if the role can write anything, and every query runs in a read-only transaction.
- **Your wallet.** BlocRA never asks for a secret key. Connecting a wallet and proving ownership sign a message, not a transaction. Only publishing a report sends a transaction, and your wallet shows it to you first.

## Privacy

- From your sign-in provider BlocRA reads your **name, email and picture**, nothing else.
- The analytics store holds **public chain data only**, never users or sessions.
- **Verifying a file** happens in your browser. The file is never uploaded; only its fingerprint is looked up on-chain.
- When AI proposes metrics from your data, the model sees **schema, statistics and aggregates**, never raw rows.
- Deleting a source deletes its data and its secret; deleting a project deletes everything in it.
- Preferences and signed-out dashboards stay in your browser.

## Glossary

| Term | Meaning |
|---|---|
| Account | A ledger entry controlled by a key pair; its address starts with `G` |
| Asset | A token issued by an account, named `CODE:ISSUER`; XLM is the native asset |
| Authorization | A signature approving a contract call, which someone else may submit |
| Coverage | How much of a report's period BlocRA actually collected |
| Envelope | The signed form of a report: the report JSON and its attestation |
| Event | A record emitted by a contract: topics plus data |
| Facilitator | A service that verifies and settles agent payments |
| Fingerprint | The sha256 hash of a file, what the registry stores |
| Horizon | Stellar's history API, BlocRA's source of ledgers and transactions |
| Ledger | A batch of transactions closed every 5 to 6 seconds; Stellar's block |
| Operation | One action inside a transaction |
| Publishable key | A read-only `blc_pk_` API key, safe in a browser |
| Registry | BlocRA's contract that records published report fingerprints |
| Relayer | An account that submits transactions on users' behalf |
| Soroban | Stellar's smart contract platform |
| Stellar RPC | The service that serves contract events and simulates calls |
| Stroop | One ten-millionth of an XLM |
| Strkey | The text form of a Stellar address or key |
| Trustline | An account's permission to hold an asset |

## FAQ

### Is BlocRA free?

Yes. Browsing, analysis, reports and verification are free.

### Can a project fake its numbers in a report?

Not without being caught. Reports are computed by BlocRA, not by the project, and signed. Changing any figure in the file makes verification fail. A project could still attach a contract it doesn't run, which is why ownership verification (chapter 8) exists.

### Why does a figure show a dash?

BlocRA couldn't read it exactly, for example because an RPC skipped a field. A dash means unknown, not zero.

### Why do my numbers differ from another explorer's?

Usually because of who counts as the user (BlocRA counts the authorizer, not the submitter), whether failed calls count (they do, separately), the period (BlocRA uses whole UTC days), or coverage. The methodology above lists each rule.

### Is my file uploaded when I verify it?

No. Verification runs in your browser; only the file's fingerprint is looked up on-chain.

### Which wallet works?

Varial, for linking a wallet to your account and for publishing. Connect it from Settings after signing in.

### Can I export data?

Contract Analysis exports CSV, JSON and images. Reports download as signed Markdown and JSON, and as PDF for reading. Query results can be charted, and dashboards exported as images.

### Still stuck?

Send a note from [Settings → Help & feedback](/app/settings?tab=help).
