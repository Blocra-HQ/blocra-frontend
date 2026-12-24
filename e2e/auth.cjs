// Sign-in end to end in a real browser against the mock OAuth server:
// sign up with Google and GitHub, the sign-up question (save and skip),
// link and unlink (the last method can't be removed), protected routes
// redirect to /auth and come back, and sign-out ends the server session.
const L = require("./lib.cjs");

const failures = [];
const ok = (name, cond, detail = "") => {
  if (cond) console.log("ok    " + name);
  else { console.log("FAIL  " + name + "  " + detail); failures.push(name); }
};
const me = (page) => page.evaluate(() => fetch("/api/auth/me", { credentials: "include" }).then((r) => r.json()));

(async () => {
  const browser = await L.launch();
  const run = Date.now().toString(36);

  // 1. Exploring needs no account; personal pages show a sign-in panel in
  //    place (no redirect), and its link signs you in and brings you back.
  let ctx = await L.newContext(browser, {});
  let page = await ctx.newPage();
  for (const r of ["/app", "/app/reports", "/app/builder", "/app/library", "/app/network"]) {
    await page.goto(L.BASE + r);
    await L.settle(page, 500);
    ok(`${r} opens without an account`, new URL(page.url()).pathname === r && !(await page.getByText(/^Sign in to use/).isVisible().catch(() => false)), page.url());
  }
  for (const r of L.PERSONAL_ROUTES) {
    await page.goto(L.BASE + r);
    await L.settle(page, 500);
    ok(`${r} stays put and shows the sign-in panel`, new URL(page.url()).pathname === r && await page.getByRole("heading", { name: /^Sign in to use/ }).isVisible().catch(() => false), page.url());
    ok(`${r} panel offers "Keep exploring"`, await page.getByRole("link", { name: /Keep exploring/ }).isVisible().catch(() => false));
  }
  await page.goto(L.BASE + "/app/settings");
  await L.settle(page, 500);
  await page.getByRole("link", { name: "Sign in or create an account" }).click();
  await page.waitForURL(/\/auth/, { timeout: 10000 }).catch(() => {});
  ok("panel link opens /auth with next", page.url().includes("/auth") && decodeURIComponent(page.url()).includes("next=/app/settings"), page.url());
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.waitForURL((u) => u.pathname === "/app/settings", { timeout: 20000 }).catch(() => {});
  await L.settle(page, 500);
  ok("signing in from the panel returns to the same page", new URL(page.url()).pathname === "/app/settings", page.url());
  let m0 = await me(page);
  ok("and you are signed in there", !!(m0.data && m0.data.user), JSON.stringify(m0));
  ok("the panel is gone once signed in", !(await page.getByRole("heading", { name: /^Sign in to use/ }).isVisible().catch(() => false)));
  await ctx.close();

  // 2. Google sign-up, answer the sign-up question.
  ctx = await L.newContext(browser, {});
  ({ page } = await L.signIn(ctx, { provider: "google", sub: `g-${run}`, next: "/app/settings", onboard: false }));
  await L.settle(page);
  let m = await me(page);
  ok("google sign-up creates a session", m.data && m.data.user && m.data.user.email === `g-${run}@example.com`, JSON.stringify(m));
  ok("returns to the page you asked for", page.url().includes("/app/settings"), page.url());
  const question = page.getByRole("dialog");
  ok("sign-up question shown to a new account", await question.isVisible().catch(() => false));
  await question.getByRole("button", { name: /Friend or colleague/ }).click({ timeout: 10000 });
  await page.waitForTimeout(800);
  m = await me(page);
  ok("sign-up answer saved", m.data && m.data.needs_onboarding === false, JSON.stringify(m.data));
  const tour = page.getByRole("button", { name: "Close the tour" });
  ok("product tour starts after the question", await tour.isVisible().catch(() => false));
  await tour.click().catch(() => {});

  // 3. Link GitHub from settings, then unlink it; Google can't be removed last.
  await page.close();
  ({ page } = await L.signIn(ctx, { provider: "github", sub: `gh-${run}`, next: "/app/settings", link: true }));
  await L.settle(page);
  m = await me(page);
  const providers = (m.data.identities || []).map((i) => i.provider).sort();
  ok("github linked", providers.join() === "github,google", providers.join());
  const unlinkGh = await page.evaluate(async () => {
    const csrf = document.cookie.match(/blocra_csrf=([^;]+)/)?.[1];
    const r = await fetch("/api/auth/identities/github", { method: "DELETE", headers: { "X-CSRF-Token": csrf } });
    return r.status;
  });
  ok("github unlinked", unlinkGh === 200, unlinkGh);
  const unlinkLast = await page.evaluate(async () => {
    const csrf = document.cookie.match(/blocra_csrf=([^;]+)/)?.[1];
    const r = await fetch("/api/auth/identities/google", { method: "DELETE", headers: { "X-CSRF-Token": csrf } });
    return r.status;
  });
  ok("last sign-in method can't be removed", unlinkLast === 400, unlinkLast);
  await page.goto(L.BASE + "/app/settings");
  await L.settle(page);
  ok("settings shows linked accounts", await page.getByText(/google/i).first().isVisible().catch(() => false));

  // 4. Sign out ends the server session (the old cookie stops working).
  const cookies = await ctx.cookies();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: /sign out/i }).click();
  await page.waitForTimeout(1500);
  m = await me(page);
  ok("signed out in the browser", m.data === null, JSON.stringify(m));
  const ctx2 = await browser.newContext();
  await ctx2.addCookies(cookies);
  const p2 = await ctx2.newPage();
  await p2.goto(L.BASE + "/auth");
  const replay = await me(p2);
  ok("the old session cookie no longer works", replay.data === null, JSON.stringify(replay));
  await ctx2.close();
  await ctx.close();

  // 5. GitHub sign-up, skip the question.
  ctx = await L.newContext(browser, {});
  ({ page } = await L.signIn(ctx, { provider: "github", sub: `h-${run}`, onboard: false }));
  await L.settle(page);
  m = await me(page);
  ok("github sign-up creates a session", m.data && m.data.user.email === `h-${run}@example.com`, JSON.stringify(m));
  const skip = page.getByRole("dialog").getByRole("button", { name: /skip|not now|later/i }).first();
  ok("sign-up question can be skipped", await skip.isVisible().catch(() => false));
  await skip.click().catch(() => {});
  await page.waitForTimeout(800);
  await page.reload();
  await L.settle(page);
  m = await me(page);
  ok("skip is recorded", m.data && m.data.needs_onboarding === false, JSON.stringify(m.data));
  ok("skipped question doesn't come back", !(await page.getByText(/how did you hear about us/i).isVisible().catch(() => false)));
  await ctx.close();

  await browser.close();
  L.report("auth", failures.map((f) => f));
})();
