---
title: "GitHub: importing a repo, build provenance, badges and CI"
slug: github
part: Build
summary: Connect your repository, link your deployed contract to its source, show a verified badge and refresh reports from CI.
---

# GitHub: importing a repo, build provenance, badges and CI

Your repository is where a reviewer goes to judge whether a project is real. BlocRA links the two ways: the repository can show live, verifiable numbers, and a report can point back to the code.

## Importing a repository

:::new New in this release
GitHub sources are new, with projects.
:::

Add a `github` source to a project with `owner/repo`. BlocRA verifies it when your linked GitHub account is the repository's owner or a public member of the organisation that owns it, checked through GitHub's public API. It holds no GitHub token, so private memberships and collaborators don't count (chapter 8). Sign in with GitHub (or link GitHub under Settings → Accounts) first.

## Build provenance

A contract on the ledger is compiled code, identified by the hash of its WASM. BlocRA records each analyzed contract's WASM hash with its interface. Provenance is the link from that hash back to a commit: proof that the code running on the network was built from the source you show.

:::limit Being built
Linking a contract's WASM hash to a build from your repository is planned and not part of this release. Until then, a GitHub source proves who controls the repository, not that the deployed contract was built from it.
:::

## Reports in your repository with CI

The `blocra` CLI ships as a GitHub Action. This workflow commits a fresh, signed report to your repository on the first of every month:

```yaml
# .github/workflows/traction.yml
name: Traction report
on:
  schedule:
    - cron: "0 6 1 * *"
  workflow_dispatch:
permissions:
  contents: write
jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: Blocra-HQ/blocra-cli@v0
        with:
          days: 30   # api, subjects and trusted key come from blocra.json
      - run: |
          git config user.name "blocra-bot"
          git config user.email "blocra-bot@users.noreply.github.com"
          git add reports && git commit -m "Monthly traction report" && git push || echo "No changes"
```

Run `blocra init` once locally and commit `blocra.json`, so the workflow knows your subjects and the key to trust. Anyone browsing the repository can then run `blocra verify reports/*.md`. Because the action verifies every report it fetches, a failing signature fails the job.

## Badges

:::new New in this release
`@blocra/react` has a `<VerifiedBadge>` component for your website. It checks a signed report in the reader's browser and shows "Verified by BlocRA" with the subject and period, or "Not verified" with the reasons.
:::

```tsx
import { VerifiedBadge } from "@blocra/react";

<VerifiedBadge report={signedReport} trustedKeys="G..." />
```

A badge image for README files is on the CLI's roadmap; until then, link to the report files in your repository and to [Verify](/verify).
