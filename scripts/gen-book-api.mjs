// Writes src/book/generated/api.json from the backend's OpenAPI spec, so the
// Book's API chapter and `npm run check:book` follow the real API.
//   OPENAPI=../blocra-backend/openapi.json node scripts/gen-book-api.mjs
import { readFileSync, writeFileSync } from "node:fs";

const src = process.env.OPENAPI || "../blocra-backend/openapi.json";
const spec = JSON.parse(readFileSync(src, "utf8"));
const tags = Object.fromEntries((spec.tags || []).map((t) => [t.name, t.description || ""]));
// The backend's summaries often start with "GET /api/path?query {body}:";
// keep the plain-language part, drop repeated sentences, and fall back to
// the description when nothing is left.
function clean(text) {
  return (text || "")
    .split("\n")
    .map((l) => l.trim())
    .join(" ")
    .replace(/^(GET|POST|PUT|PATCH|DELETE)\s+\/api\S*\s*(\{[^}]*\}\s*)?:?\s*/, "")
    .replace(/^\(or [^)]*\)\s*/, "")
    .trim();
}
function describe(op) {
  const parts = [clean(op.summary), clean(op.description)].filter(Boolean).join(" ");
  const seen = new Set();
  const sentences = (parts.match(/[^.!?]+[.!?]*/g) || []).map((s) => s.trim()).filter((s) => {
    const k = s.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const out = sentences.slice(0, 2).join(" ");
  return out ? out[0].toUpperCase() + out.slice(1) : "";
}

const endpoints = [];
for (const [path, item] of Object.entries(spec.paths || {})) {
  for (const [method, op] of Object.entries(item)) {
    if (!["get", "post", "put", "patch", "delete"].includes(method)) continue;
    endpoints.push({
      method: method.toUpperCase(),
      path,
      tag: (op.tags || [])[0] || "other",
      summary: describe(op),
      auth: Array.isArray(op.security) && op.security.length > 0,
      params: (op.parameters || []).map((p) => ({ name: p.name, in: p.in, required: !!p.required, description: p.description || "" })),
    });
  }
}
endpoints.sort((a, b) => a.tag.localeCompare(b.tag) || a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
const out = { version: spec.info?.version || "", title: spec.info?.title || "", tags, endpoints };
writeFileSync("src/book/generated/api.json", JSON.stringify(out, null, 2) + "\n");
console.log(`api.json: ${endpoints.length} endpoints from ${src}`);
