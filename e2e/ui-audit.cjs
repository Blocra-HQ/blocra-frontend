// UI audit: every route × widths 360..1920 × light/dark.
// Fails on horizontal scroll, overlapping/clipped text, tap targets under 44px
// on touch widths, wide tables that neither scroll nor turn into cards,
// charts that don't fit their box, and console errors. Saves a screenshot of
// each combination to OUT (audit/after by default).
//   ROUTES=/,/book WIDTHS=390,1440 THEMES=dark node e2e/ui-audit.cjs
const L = require("./lib.cjs");
const path = require("path");

const routes = process.env.ROUTES ? process.env.ROUTES.split(",") : L.ROUTES;
const widths = process.env.WIDTHS ? process.env.WIDTHS.split(",").map(Number) : L.WIDTHS;
const themes = process.env.THEMES ? process.env.THEMES.split(",") : L.THEMES;

// Runs inside the page. Returns a list of problems.
function inspect(touch) {
  const out = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) {
    const wide = [...document.querySelectorAll("body *")]
      .filter((e) => e.getBoundingClientRect().right > doc.clientWidth + 1 && getComputedStyle(e).position !== "fixed")
      .filter((e) => !e.closest("[data-scroll-x], .overflow-x-auto, .overflow-auto, .overflow-x-scroll"))
      .slice(0, 3).map(describe);
    out.push(`horizontal scroll (${doc.scrollWidth} > ${doc.clientWidth}) ${wide.join(" | ")}`);
  }
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    // Off-canvas panels (a closed mobile menu) sit outside the viewport.
    if (r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 && s.position === "fixed") return false;
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0;
  };
  function describe(e) {
    const t = (e.innerText || e.getAttribute("aria-label") || "").trim().slice(0, 30);
    return `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${t ? ` "${t}"` : ""}`;
  }
  // Tap targets on touch widths. Inline links inside running text are exempt (WCAG 2.5.8).
  if (touch) {
    const small = [...document.querySelectorAll("button, a[href], [role=button], input, select, [role=tab], [role=switch]")]
      .filter(visible)
      // Links inside running text are exempt (WCAG 2.5.8 inline exception).
      .filter((e) => !(e.tagName === "A" && e.closest("p")))
      .filter((e) => !e.closest("[aria-hidden=true]"))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; });
    if (small.length) out.push(`${small.length} tap target(s) under 44px: ${small.slice(0, 5).map(describe).join(", ")}`);
  }
  // Clipped text: element text overflows its own box without a scroll container or ellipsis.
  const clipped = [...document.querySelectorAll("h1, h2, h3, button, label, th, td, p, span")]
    .filter(visible)
    .filter((e) => e.children.length === 0 && e.innerText.trim().length > 0)
    // Screen-reader-only labels are clipped on purpose.
    .filter((e) => !e.closest(".sr-only") && e.getBoundingClientRect().width > 2)
    .filter((e) => {
      const s = getComputedStyle(e);
      if (s.textOverflow === "ellipsis" || s.overflowX === "auto" || s.overflowX === "scroll") return false;
      return e.scrollWidth > e.clientWidth + 2 && (s.overflowX === "hidden" || s.overflow === "hidden");
    });
  if (clipped.length) out.push(`${clipped.length} clipped text element(s): ${clipped.slice(0, 4).map(describe).join(", ")}`);
  // Overlap: sibling text blocks whose boxes intersect.
  const blocks = [...document.querySelectorAll("h1, h2, h3, p, button, a[href], label")].filter(visible)
    .filter((e) => getComputedStyle(e).position !== "absolute" && getComputedStyle(e).position !== "fixed")
    // Dialogs, menus and toasts float over the page on purpose.
    .filter((e) => !e.closest("[role=dialog], [role=menu], [role=tooltip], [data-sonner-toaster], .sr-only"));
  let overlaps = [];
  for (let i = 0; i < blocks.length && overlaps.length < 4; i++) {
    const a = blocks[i].getBoundingClientRect();
    for (let j = i + 1; j < blocks.length; j++) {
      const b = blocks[j];
      if (blocks[i].contains(b) || b.contains(blocks[i])) continue;
      const r = b.getBoundingClientRect();
      const ix = Math.min(a.right, r.right) - Math.max(a.left, r.left);
      const iy = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top);
      if (ix > 4 && iy > 4) { overlaps.push(`${describe(blocks[i])} ↔ ${describe(b)}`); break; }
    }
  }
  if (overlaps.length) out.push(`overlapping text: ${overlaps.join("; ")}`);
  // Wide tables must scroll inside a container (or be replaced by cards).
  for (const t of document.querySelectorAll("table")) {
    if (!visible(t)) continue;
    const r = t.getBoundingClientRect();
    if (r.right <= doc.clientWidth + 1) continue;
    let p = t.parentElement, scrolls = false;
    while (p && p !== document.body) {
      const s = getComputedStyle(p).overflowX;
      if (s === "auto" || s === "scroll") { scrolls = true; break; }
      p = p.parentElement;
    }
    if (!scrolls) out.push(`table wider than the screen without a scroll container: ${describe(t)}`);
  }
  // Charts: every Recharts surface fits its wrapper.
  for (const svg of document.querySelectorAll(".recharts-surface")) {
    const w = svg.closest(".recharts-responsive-container, .recharts-wrapper");
    if (!w) continue;
    const a = svg.getBoundingClientRect(), b = w.getBoundingClientRect();
    if (a.width > b.width + 2 || a.right > doc.clientWidth + 1) out.push(`chart wider than its box (${Math.round(a.width)} > ${Math.round(b.width)})`);
  }
  return out;
}

(async () => {
  const browser = await L.launch();
  const failures = [];
  let pages = 0;
  for (const theme of themes) {
    for (const width of widths) {
      const ctx = await L.newContext(browser, { width, theme });
      const signedIn = routes.some((r) => L.SIGNED_IN_ROUTES.includes(r));
      if (signedIn) (await L.signIn(ctx, { sub: `audit-${width}-${theme}` })).page.close();
      const page = await ctx.newPage();
      for (const route of routes) {
        const errors = L.watch(page);
        let problems = [];
        try {
        await page.goto(L.BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 });
        await L.settle(page);
        problems = await page.evaluate(inspect, width < 1024);
        const file = path.join(L.ensureDir(L.OUT), `${theme}-${width}-${L.slug(route)}.jpg`);
        await page.screenshot({ path: file, fullPage: true, type: "jpeg", quality: 70, timeout: 90000 });
        for (const p of problems) failures.push(`${route} @${width} ${theme}: ${p}`);
        } catch (e) {
          // A slow machine must not end the whole run; record it and go on.
          failures.push(`${route} @${width} ${theme}: did not finish (${e.message.split("\n")[0]})`);
        }
        for (const e of errors.splice(0)) failures.push(`${route} @${width} ${theme}: console: ${e.slice(0, 200)}`);
        page.removeAllListeners("console"); page.removeAllListeners("pageerror"); page.removeAllListeners("response");
        pages++;
        process.stdout.write(problems.length || errors.length ? "x" : ".");
      }
      await ctx.close();
    }
  }
  await browser.close();
  L.report("ui-audit", failures, `(${pages} pages, screenshots in ${L.OUT})`);
})();
