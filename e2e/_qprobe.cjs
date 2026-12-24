const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ headless: true, executablePath: "/usr/bin/google-chrome" });
  const p = await b.newPage();
  p.on("response", r => { if (r.status() >= 400) console.log("HTTP", r.status(), r.request().method(), r.url()); });
  await p.goto("http://localhost:8110/api/auth/github/start?next=/app", { waitUntil: "networkidle", timeout: 60000 }).catch(e=>console.log("signin",e.message));
  console.log("after signin:", p.url());
  const url = "http://localhost:8110/app/query?sql=" + encodeURIComponent("SELECT block_number, transaction_count, failed_txs\nFROM blocks\nWHERE chain = 'stellar'\nORDER BY block_number DESC\nLIMIT 10;");
  await p.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  const n = await p.locator("button:visible").count();
  for (let i = 0; i < n; i++) {
    const btn = p.locator("button:visible").nth(i);
    const label = ((await btn.getAttribute("aria-label").catch(() => "")) || (await btn.innerText().catch(() => ""))).trim().slice(0, 40);
    if (!label || await btn.isDisabled().catch(() => true)) continue;
    console.log("click:", label, "|", p.url().slice(-40));
    await btn.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(800);
    await p.keyboard.press("Escape").catch(() => {});
  }
  await b.close();
})();
