#!/bin/bash
# Runs every browser check. Needs: the backend with mock OAuth (see
# blocra-backend CI "Sign-in end to end"), Vite on $BASE proxying /api to it,
# and Playwright with Chromium. Exit code is non-zero if any check failed.
cd "$(dirname "$0")/.."
status=0
for s in auth crawl a11y ui-audit; do
  echo "== $s"; node e2e/$s.cjs || status=1
done
node e2e/contact-sheet.cjs
exit $status
