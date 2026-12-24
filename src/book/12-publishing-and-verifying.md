---
title: Publishing and verifying on Stellar
slug: publishing-and-verifying
part: Use
summary: How to put a report's fingerprint on-chain, and how anyone checks a report in the browser or the terminal.
---

# Publishing and verifying on Stellar

A signed report is already verifiable. Publishing adds a public, timestamped record that you stand behind it, and lets you take that back later.

## The report journey

Reports and Verify show the same four steps, so you always know where you are:

1. **Build** on [Reports](/app/reports): choose a subject and a period.
2. **Download** the signed `.md` (readable and verifiable) or `.json` (the signed data). The PDF is for reading only.
3. **Publish** (optional): record the file's fingerprint on-chain.
4. **Verify**: whoever receives the file checks it on [Verify](/verify) or with `blocra verify`.

## Publishing

Publishing writes the downloaded file's **sha256 fingerprint** to BlocRA's report registry, a Soroban contract, in a transaction signed with your Varial wallet. The registry records the fingerprint, your account, the subject and the time. The file itself never goes on-chain.

:::limit Testnet in this release
The registry runs on Stellar **testnet** in this release (contract `CD7UABTKAOO2EZ2A543GIIHQED6PPMIPK2NU47W5GKCRDJ26UPZ45CPW`). Publishing costs only testnet XLM, and testnet is reset from time to time. Analytics read mainnet; only this record is on testnet.
:::

Every published report is listed on [Verified Reports](/verified), read straight from the registry contract: newest first, with author, subject and transaction.

You can **revoke** a published report from the same account, for example if you published the wrong period. Revocation is recorded too: verifiers see that the file was published and later revoked.

## Verifying in the browser

Open [Verify](/verify) and drop a file. Two checks run entirely in your browser; the file is never uploaded:

| Check | For | Passes when |
|---|---|---|
| Signature | `.md` and `.json` | BlocRA's key signed the report and not a character changed. For `.md`, the visible text is also re-rendered from the signed data and compared |
| Registry | Any file, PDF included | This exact file's fingerprint is in the registry: by whom, when, and whether it was revoked |

## Verifying in the terminal

The `blocra` CLI runs the signature check offline:

```bash
blocra verify report.md
```

It exits with code 0 only if every file is valid, so it works in scripts and CI. Chapter 18 covers the CLI.

## Which key to trust

The verifier needs to know which key is BlocRA's. The CLI pins it when you run `blocra init` and also ships BlocRA's official keys. The website checks against the key the server publishes at `GET /api/attestation/key`. If BlocRA ever rotates its key, past keys stay listed so old reports still verify.

## Sharing

:::new Share links and email
Proof Reports can also be shared with a link that expires, which you can revoke, or sent by email from BlocRA. Email needs an email provider configured on the server and is disabled with a clear message when it isn't.
:::
