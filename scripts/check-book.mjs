// Fails when the Book links to a page that the app doesn't route, or names
// an API path that the OpenAPI spec (src/book/generated/api.json) doesn't
// document. API paths inside `:::new` blocks describe work in progress and
// are reported as warnings until they reach the spec.
//   npm run check:book
import { existsSync, readFileSync, readdirSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");
const routes = new Set();
for (const m of app.matchAll(/<Route\s+path="([^"]+)"/g)) routes.add(m[1]);
for (const m of app.matchAll(/\["(\/[^"]*)",\s*"\/[^"]*"\]/g)) routes.add(m[1]); // LEGACY redirects
const routeRes = [...routes].filter((r) => r !== "*").map((r) => {
  const re = r.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*$|\/\*$/, "(/.*)?").replace(/:[A-Za-z]+/g, "[^/]+");
  return new RegExp(`^${re}$`);
});
const pageExists = (p) => routeRes.some((re) => re.test(p));

const api = JSON.parse(readFileSync("src/book/generated/api.json", "utf8"));
const apiRes = api.endpoints.map((e) => new RegExp(`^${e.path.replace(/\{[^}]+\}/g, "[^/]+")}$`));
const apiExists = (p) => apiRes.some((re) => re.test(p));

const errors = [];
const warnings = [];
const files = readdirSync("src/book").filter((f) => f.endsWith(".md")).sort();
if (files.length === 0) errors.push("no chapters in src/book");
for (const f of files) {
  const text = readFileSync(`src/book/${f}`, "utf8");
  let inNew = false;
  text.split("\n").forEach((line, i) => {
    const where = `${f}:${i + 1}`;
    if (/^:::new\b/.test(line)) inNew = true;
    else if (/^:::\s*$/.test(line)) inNew = false;
    // Screenshots must have been copied into public/screenshots.
    for (const m of line.matchAll(/\]\(screenshot:([^)]+)\)/g)) {
      const name = m[1].split("/").pop();
      if (!existsSync(`public/screenshots/${name}`)) errors.push(`${where}: screenshot ${name} is not in public/screenshots (run npm run book:screenshots after the UI audit)`);
    }
    // Page links: markdown links, and "try" targets
    const targets = [...line.matchAll(/\]\((\/[^)\s#?]*)[^)]*\)/g), ...line.matchAll(/^:::try (\/[^\s#?]*)/g)];
    for (const m of targets) {
      const p = m[1].replace(/\/$/, "") || "/";
      // Images and other static files must exist in public/ (screenshots come
      // from `npm run book:screenshots` after the UI audit).
      if (/\.(jpg|jpeg|png|webp|svg|gif)$/i.test(p)) {
        if (!existsSync(`public${p}`)) errors.push(`${where}: shows ${p}, which is not in public/ (run npm run book:screenshots)`);
        continue;
      }
      if (p.startsWith("/api/")) continue;
      if (!pageExists(p)) errors.push(`${where}: links to ${p}, which the app doesn't route`);
    }
    // API paths named anywhere (code spans, prose, code blocks)
    for (const m of line.matchAll(/\/api\/[A-Za-z0-9_\-/{}.]+/g)) {
      const p = m[0].replace(/[.,)]+$/, "").replace(/\/$/, "");
      if (p === "/api/openapi.json") continue;
      if (apiExists(p)) continue;
      (inNew ? warnings : errors).push(`${where}: ${p} is not in the OpenAPI spec${inNew ? " (in a :::new block)" : ""}`);
    }
  });
  if (!/^---\n(?:[^\n]*\n)*?title: .+\n(?:[^\n]*\n)*?---\n/.test(text)) errors.push(`${f}: missing front matter with a title`);
}
for (const w of warnings) console.warn(`warning  ${w}`);
for (const e of errors) console.error(`error    ${e}`);
console.log(`check:book: ${files.length} chapters, ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
