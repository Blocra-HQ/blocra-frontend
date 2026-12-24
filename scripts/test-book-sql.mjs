// Runs every ```sql block in the Book against a BlocRA API and fails if one
// is refused, errors, or returns no rows.
//   BOOK_API=http://127.0.0.1:5000 npm run test:book-sql
//   BOOK_API=https://blocra-backend.onrender.com npm run test:book-sql
import { readFileSync, readdirSync } from "node:fs";

const api = (process.env.BOOK_API || "http://127.0.0.1:5000").replace(/\/$/, "");
let failed = 0;
let n = 0;
for (const f of readdirSync("src/book").filter((f) => f.endsWith(".md")).sort()) {
  const text = readFileSync(`src/book/${f}`, "utf8");
  for (const m of text.matchAll(/```sql[^\n]*\n([\s\S]*?)```/g)) {
    n++;
    const t0 = Date.now();
    try {
      const res = await fetch(`${api}/api/query/run`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sql: m[1] }),
        signal: AbortSignal.timeout(30_000),
      });
      const body = await res.json().catch(() => ({}));
      const ok = res.ok && body.success && body.row_count > 0;
      if (!ok) failed++;
      const detail = ok ? `${body.row_count} rows` : body.error || body.message || `HTTP ${res.status}, ${body.row_count ?? 0} rows`;
      console.log(`${ok ? "ok  " : "FAIL"} ${f} #${n} ${Date.now() - t0} ms ${detail}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${f} #${n} ${e.message}`);
    }
  }
}
console.log(`test:book-sql: ${n} queries, ${failed} failed (${api})`);
process.exit(failed ? 1 : 0);
