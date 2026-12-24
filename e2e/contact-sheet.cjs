// Before/after contact sheet: pairs screenshots with the same name from
// audit/before and audit/after into one HTML page (and a PNG of it).
//   node e2e/contact-sheet.cjs [beforeDir] [afterDir] [out.html]
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "../../blocra-full-orbit/audit");
const before = process.argv[2] || path.join(root, "before");
const after = process.argv[3] || path.join(root, "after");
const out = process.argv[4] || path.join(root, "contact-sheet.html");

const list = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /\.(png|jpe?g)$/.test(f) && !f.startsWith("sheet-")) : []);
const names = [...new Set([...list(before), ...list(after)])].sort();
const rel = (d, f) => path.relative(path.dirname(out), path.join(d, f));
const cell = (d, f) => (fs.existsSync(path.join(d, f)) ? `<img loading="lazy" src="${rel(d, f)}">` : `<div class="none">none</div>`);
const rows = names.map((f) => `<tr><th>${f.replace(/\.(png|jpe?g)$/, "").replace(/-/g, " ")}</th><td>${cell(before, f)}</td><td>${cell(after, f)}</td></tr>`).join("\n");
fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>BlocRA before / after</title>
<style>body{font:14px system-ui;margin:24px;background:#111;color:#eee}table{border-collapse:collapse;width:100%}
th{text-align:left;vertical-align:top;padding:8px;width:14em;font-weight:500}td{padding:8px;vertical-align:top;width:45%}
img{width:100%;max-height:900px;object-fit:contain;object-position:top;border:1px solid #333;border-radius:6px;background:#000}
.none{color:#777;padding:40px;border:1px dashed #333;border-radius:6px;text-align:center}</style>
<h1>BlocRA before / after (${names.length} screens)</h1><table><tr><th></th><th>Before</th><th>After</th></tr>${rows}</table>`);
console.log(`wrote ${out} (${names.length} pairs)`);
