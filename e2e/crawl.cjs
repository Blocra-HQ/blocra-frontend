// Link and button crawler. Visits every internal link it can reach from the
// start pages (signed in), fails on a 404 page, a console error, or a button
// that does nothing when clicked (no navigation, no DOM change, no request,
// no dialog). Buttons that delete, revoke, sign out or send are not clicked.
const L = require("./lib.cjs");

const DANGEROUS = /delete|remove|revoke|sign out|log ?out|unlink|send|submit|pay|disconnect|reset/i;
const MAX_PAGES = Number(process.env.MAX_PAGES || 60);
const MAX_BUTTONS = Number(process.env.MAX_BUTTONS || 25); // per page
const tried = new Set(); // a button label in the shared layout is tested once

(async () => {
  const browser = await L.launch();
  const ctx = await L.newContext(browser, { width: 1440, theme: "dark" });
  (await L.signIn(ctx, { sub: "crawler" })).page.close();
  const page = await ctx.newPage();
  const failures = [];
  const seen = new Set();
  const queue = [...L.ROUTES.filter((r) => r !== "/no-such-page")];
  let buttons = 0;
  while (queue.length && seen.size < MAX_PAGES) {
    const route = queue.shift();
    const key = route.split("#")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    const errors = L.watch(page);
    let res;
    try {
      res = await page.goto(L.BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 });
    } catch (e) {
      failures.push(`${route}: did not load (${e.message.split("\n")[0]})`);
      continue;
    }
    await L.settle(page, 1000);
    if (!res || res.status() >= 400) failures.push(`${route}: HTTP ${res && res.status()}`);
    // The not-found page's own heading; a bare "404" would also match ledger
    // numbers such as 66,154,404 on the landing page and in the explorer.
    if (await page.getByRole("heading", { name: /^page not found$/i }).first().isVisible().catch(() => false)) failures.push(`${route}: renders the not-found page`);
    // Internal links
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
    for (const h of hrefs) {
      if (!h || !h.startsWith("/") || h.startsWith("//") || h.startsWith("/api/") || h.startsWith("/uploads/")) continue;
      if (!seen.has(h.split("#")[0])) queue.push(h);
    }
    // Buttons
    const count = await page.locator("button:visible").count();
    let clicked = 0;
    for (let i = 0; i < count && clicked < MAX_BUTTONS; i++) {
      const b = page.locator("button:visible").nth(i);
      const label = ((await b.getAttribute("aria-label").catch(() => "")) || (await b.innerText().catch(() => ""))).trim().slice(0, 40);
      if (!label || DANGEROUS.test(label) || (await b.isDisabled().catch(() => true))) continue;
      if ((await b.getAttribute("type")) === "submit") continue;
      if (tried.has(label)) continue;
      tried.add(label);
      clicked++;
      const before = await page.evaluate(() => [location.href, document.body.innerHTML.length, document.activeElement && document.activeElement.outerHTML.length]).catch(() => null);
      if (!before) continue;
      let requests = 0;
      const onReq = () => requests++;
      page.on("request", onReq);
      await b.click({ timeout: 3000, trial: false }).catch(() => {});
      await page.waitForTimeout(250);
      page.off("request", onReq);
      // A click can start a navigation; reading the page mid-navigation throws,
      // so wait for the new page and count it as a change.
      const snap = () => page.evaluate(() => [location.href, document.body.innerHTML.length, document.activeElement && document.activeElement.outerHTML.length]);
      const after = await snap().catch(async () => {
        await page.waitForLoadState("domcontentloaded", { timeout: 30000 }).catch(() => {});
        return snap().catch(() => [page.url(), -1, -1]);
      });
      buttons++;
      const changed = before[0] !== after[0] || before[1] !== after[1] || before[2] !== after[2] || requests > 0;
      if (!changed) failures.push(`${route}: button "${label}" does nothing`);
      if (after[0] !== L.BASE + route && after[0] !== before[0]) {
        await page.goto(L.BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
        await L.settle(page, 600);
      } else {
        await page.keyboard.press("Escape").catch(() => {});
      }
    }
    for (const e of errors.splice(0)) failures.push(`${route}: console: ${e.slice(0, 200)}`);
    page.removeAllListeners("console"); page.removeAllListeners("pageerror"); page.removeAllListeners("response");
    process.stdout.write(".");
  }
  await browser.close();
  L.report("crawl", failures, `(${seen.size} pages, ${buttons} buttons clicked)`);
})();
