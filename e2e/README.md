# Browser checks

Playwright scripts (library only, no test runner) that run against a running app.

| Script | Checks |
|---|---|
| `auth.cjs` | Sign up and in with Google and GitHub, the sign-up question (answer and skip), the product tour, link and unlink (the last method can't be removed), protected routes redirect to `/auth` and come back, and sign-out ends the server session. |
| `crawl.cjs` | Visits every internal link it can reach. Fails on 404 pages, console errors, server errors, and buttons that do nothing. Delete, revoke, sign-out and send buttons are never clicked. |
| `ui-audit.cjs` | Every route × 360–1920 px × light/dark. Fails on horizontal scroll, clipped or overlapping text, tap targets under 44 px on touch widths, wide tables without a scroll container, charts wider than their box, and console errors. Screenshots go to `OUT`. |
| `a11y.cjs` | axe-core with 0 serious or critical violations allowed, in both themes, plus a keyboard check that every focused element shows a focus ring. |
| `contact-sheet.cjs` | Builds `audit/contact-sheet.html`, which pairs `audit/before/*.png` with `audit/after/*.png`. |
| `run-all.sh` | All of the above. |

## Setup

1. Start the backend with the mock OAuth server, as in blocra-backend's CI step "Sign-in end to end". Set `PUBLIC_URL` and `CORS_ORIGIN` to the app's URL, and set `RATE_LIMIT_AUTH=100000`, because the checks sign in many times.
2. Serve the app with `/api` proxied to that backend, for example `npx vite build && BACKEND_PROXY_TARGET=http://127.0.0.1:5110 npx vite preview --port 8110`. Use a build rather than `vite dev`: dev servers that share `node_modules/.vite` can load two copies of React.
3. Run, for example:

```sh
BASE=http://localhost:8110 MOCK_OAUTH=http://127.0.0.1:9110 \
CHROME_PATH=/usr/bin/google-chrome \
OUT=../blocra-full-orbit/audit/after \
node e2e/ui-audit.cjs
```

Narrow a run with `ROUTES=/,/book WIDTHS=390,1440 THEMES=dark`.

Against a deployed site, set `PUBLIC_ONLY=1`: it skips sign-in (there is no mock provider) and checks public pages only. `crawl.cjs` and `a11y.cjs` run this way on every push in the Live site checks workflow:

```sh
export BASE=https://blocra-app.vercel.app PUBLIC_ONLY=1
node e2e/crawl.cjs && node e2e/a11y.cjs
```

Needs the dev dependencies `playwright` and `axe-core` (or `AXE_PATH=/path/to/axe.min.js`). `CHROME_PATH` uses an installed Chrome instead of downloading Playwright's browser.
