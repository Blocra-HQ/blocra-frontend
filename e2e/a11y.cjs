// Accessibility: axe-core on every route (0 serious/critical violations,
// light and dark), plus a keyboard check: Tab through the page and every
// focused element must show a visible focus indicator.
// Needs axe-core (devDependency) or AXE_PATH=/path/to/axe.min.js.
const L = require("./lib.cjs");
const fs = require("fs");

function axeSource() {
  if (process.env.AXE_PATH) return fs.readFileSync(process.env.AXE_PATH, "utf8");
  return fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
}

// Runs in the page after a Tab press: does the focused element look focused?
function focusVisible() {
  const e = document.activeElement;
  if (!e || e === document.body) return { none: true };
  const s = getComputedStyle(e);
  const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
    (s.boxShadow && s.boxShadow !== "none") ||
    e.matches(":focus-visible") && (s.borderColor !== getComputedStyle(e.parentElement || e).borderColor);
  const t = (e.innerText || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30);
  return { ring: !!ring, label: `${e.tagName.toLowerCase()} "${t}"` };
}

(async () => {
  const axe = axeSource();
  const routes = process.env.ROUTES ? process.env.ROUTES.split(",") : L.ROUTES;
  const browser = await L.launch();
  const failures = [];
  for (const theme of L.THEMES) {
    // axe is injected inline; the deployed site's CSP rightly blocks that.
    const ctx = await L.newContext(browser, { width: 1440, theme, bypassCSP: L.PUBLIC_ONLY });
    (await L.signIn(ctx, { sub: `a11y-${theme}` })).page.close();
    const page = await ctx.newPage();
    for (const route of routes) {
      await page.goto(L.BASE + route, { waitUntil: "domcontentloaded" });
      await L.settle(page);
      await page.addScriptTag({ content: axe });
      const res = await page.evaluate(async () => {
        const r = await window.axe.run(document, { resultTypes: ["violations"] });
        return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(" ")}`);
      });
      for (const v of res) failures.push(`${route} ${theme}: axe ${v}`);
      if (theme === "dark") {
        const missing = new Set();
        let reached = 0;
        for (let i = 0; i < 25; i++) {
          await page.keyboard.press("Tab");
          const f = await page.evaluate(focusVisible);
          if (f.none) continue;
          reached++;
          if (!f.ring) missing.add(f.label);
        }
        if (!reached) failures.push(`${route}: nothing reachable with Tab`);
        for (const m of missing) failures.push(`${route}: no visible focus on ${m}`);
      }
      process.stdout.write(".");
    }
    await ctx.close();
  }
  await browser.close();
  L.report("a11y", failures);
})();
