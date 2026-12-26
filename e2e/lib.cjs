// Shared helpers for the BlocRA browser checks (Playwright library, no test runner).
// Run any script with:  NODE_PATH=<dir containing playwright> node e2e/<script>.cjs
// Env: CHROME_PATH (optional), BASE (default http://localhost:8110), OUT (screenshot dir),
//      MOCK_OAUTH (default http://127.0.0.1:9110) for signed-in pages.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE || "http://localhost:8110";
const MOCK_OAUTH = process.env.MOCK_OAUTH || "http://127.0.0.1:9110";
const OUT = process.env.OUT || path.resolve(__dirname, "../../blocra-full-orbit/audit/after");

// Every route in App.tsx. Exploring needs no account; only personal pages
// (projects, settings, profile) need a session, and without one they show a
// "Sign in to use ..." panel instead of redirecting. Audits run signed in.
// /app/proof/:id and /app/admin need a real report id / an admin and are
// left out.
const PUBLIC_ROUTES = ["/", "/auth", "/book", "/book/api", "/verify", "/verified",
  "/app", "/app/reports", "/app/network", "/app/agent-payments", "/app/contracts",
  "/app/query", "/app/explorer", "/app/builder", "/app/library", "/no-such-page"];
const SIGNED_IN_ROUTES = ["/app/projects", "/app/settings", "/app/profile"];
const PERSONAL_ROUTES = SIGNED_IN_ROUTES;
// PUBLIC_ONLY=1 checks a deployed site: no sign-in (there is no mock
// provider there), public pages only.
const PUBLIC_ONLY = !!process.env.PUBLIC_ONLY;
const ROUTES = PUBLIC_ONLY ? PUBLIC_ROUTES : [...PUBLIC_ROUTES, ...SIGNED_IN_ROUTES];
const WIDTHS = [360, 390, 768, 1024, 1280, 1440, 1920];
const THEMES = ["light", "dark"];

// Errors that come from the outside world, not from the app.
const IGNORED_CONSOLE = [/favicon/i, /net::ERR_ABORTED/, /ResizeObserver loop/];

// CHROME_PATH lets the checks use an installed Chrome instead of Playwright's own build.
async function launch() {
  return chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
}

async function newContext(browser, { width = 1440, theme = "dark", touch, bypassCSP = false } = {}) {
  const ctx = await browser.newContext({
    bypassCSP,
    viewport: { width, height: width < 768 ? 844 : 900 },
    hasTouch: touch ?? width < 1024,
    isMobile: width < 768,
    colorScheme: theme,
  });
  await ctx.addInitScript((t) => localStorage.setItem("vite-ui-theme", t), theme);
  return ctx;
}

/** Collects console errors and failed same-origin requests for a page. */
function watch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() !== "error" || IGNORED_CONSOLE.some((r) => r.test(m.text()))) return;
    // A 400 from the SQL endpoint is the server rejecting the SQL in the
    // editor; the page shows it in its "Query error" box. Not an app fault.
    const at = (m.location() && m.location().url) || "";
    if (/status of 400/.test(m.text()) && at.includes("/api/query/run")) return;
    errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  return errors;
}

/** Signs a context in through the mock OAuth server as a chosen person. */
async function signIn(ctx, opts = {}) {
  if (PUBLIC_ONLY) {
    const page = await ctx.newPage();
    return { page };
  }
  return signInMock(ctx, opts);
}

async function signInMock(ctx, { provider = "google", sub, email, next = "/app", link = false, onboard = true } = {}) {
  sub = sub || `ui-${Date.now()}`;
  email = email || `${sub}@example.com`;
  // Playwright can't rewrite a redirected request, so take the first hop by
  // hand (it shares the context's cookies) and add who signs in to the
  // mock provider's authorize URL.
  const q = new URLSearchParams({ next });
  if (link) q.set("link", "1");
  const res = await ctx.request.get(`${BASE}/api/auth/${provider}/start?${q}`, { maxRedirects: 0 });
  if (res.status() !== 302) throw new Error(`sign-in start answered ${res.status()} (rate limit? set RATE_LIMIT_AUTH on the test backend)`);
  const auth = new URL(res.headers()["location"]);
  // GitHub account ids are numbers; turn any label into a stable one.
  const subject = provider === "github" && !/^\d+$/.test(sub)
    ? String([...sub].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7))
    : sub;
  auth.searchParams.set("as_sub", subject);
  auth.searchParams.set("as_email", email);
  auth.searchParams.set("as_verified", "1");
  const page = await ctx.newPage();
  await page.goto(auth.toString());
  await page.waitForLoadState("networkidle").catch(() => {});
  // Answer the sign-up question by API so its dialog (and the tour that
  // follows it) don't cover the pages being checked. auth.cjs opts out.
  if (onboard && !link) {
    await page.evaluate(async () => {
      const csrf = document.cookie.match(/blocra_csrf=([^;]+)/)?.[1];
      await fetch("/api/auth/onboarding", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ heard_about: "Other: automated check" }) });
    });
    await page.reload();
    await page.waitForLoadState("networkidle").catch(() => {});
  }
  return { page, sub, email };
}

async function settle(page, ms = 1500) {
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

// Screenshot names match audit/before (theme-width-name.jpg) so the
// contact sheet can pair them; pages that were renamed keep their old name.
const OLD_NAMES = { "/": "home", "/book": "docs", "/app/contracts": "contract-events-eda",
  "/app/explorer": "data-explorer", "/verify": "verify-report", "/no-such-page": "this-does-not-exist" };
function slug(route) {
  return OLD_NAMES[route] || route.replace(/^\/(app\/)?/, "").replace(/[^a-z0-9]+/gi, "-") || "overview";
}

function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); return d; }

/** Prints results and sets the exit code. */
function report(name, failures, extra = "") {
  if (failures.length) {
    console.log(`\n${name}: ${failures.length} problem(s)`);
    for (const f of failures) console.log("  FAIL " + f);
    process.exitCode = 1;
  } else {
    console.log(`\n${name}: all checks passed ${extra}`);
  }
}

module.exports = { BASE, OUT, PUBLIC_ONLY, ROUTES, PUBLIC_ROUTES, SIGNED_IN_ROUTES, PERSONAL_ROUTES, WIDTHS, THEMES,
  launch, newContext, watch, signIn, settle, slug, ensureDir, report };
