// Copies the Book's screenshots from the UI audit's output (e2e/ui-audit.cjs
// writes <theme>-<width>-<route>.jpg), so the Book always shows the app as the
// last audit saw it. Run after `node e2e/ui-audit.cjs`:
//   node scripts/book-screenshots.mjs [audit-dir]   (default ../blocra-full-orbit/audit/after)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";

const src = process.argv[2] ?? "../blocra-full-orbit/audit/after";
const out = "public/screenshots";
// Audit file names for routes whose slug differs from the Book's name.
const ALIAS = { contracts: "contract-events-eda" };

const wanted = new Set();
for (const f of readdirSync("src/book").filter((f) => f.endsWith(".md"))) {
  for (const m of readFileSync(`src/book/${f}`, "utf8").matchAll(/\/screenshots\/(app-[a-z0-9-]+-(?:light|dark)-\d+\.jpg)/g)) wanted.add(m[1]);
}
mkdirSync(out, { recursive: true });
let missing = 0;
for (const name of wanted) {
  const [, route, theme, width] = name.match(/^app-([a-z0-9-]+)-(light|dark)-(\d+)\.jpg$/);
  const from = `${src}/${theme}-${width}-${ALIAS[route] ?? route}.jpg`;
  if (!existsSync(from)) {
    console.error(`missing ${from} (for ${name})`);
    missing++;
    continue;
  }
  copyFileSync(from, `${out}/${name}`);
  console.log(`${from} -> ${out}/${name}`);
}
process.exit(missing ? 1 : 0);
