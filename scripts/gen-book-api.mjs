// Writes src/book/generated/api.json from the backend's OpenAPI spec, so the
// Book's API chapter and `npm run check:book` follow the real API.
//   OPENAPI=../blocra-backend/openapi.json node scripts/gen-book-api.mjs
import { readFileSync, writeFileSync } from "node:fs";

const src = process.env.OPENAPI || "../blocra-backend/openapi.json";
const spec = JSON.parse(readFileSync(src, "utf8"));
const tags = Object.fromEntries((spec.tags || []).map((t) => [t.name, t.description || ""]));
const endpoints = [];
for (const [path, item] of Object.entries(spec.paths || {})) {
  for (const [method, op] of Object.entries(item)) {
    if (!["get", "post", "put", "patch", "delete"].includes(method)) continue;
    endpoints.push({
      method: method.toUpperCase(),
      path,
      tag: (op.tags || [])[0] || "other",
      summary: (op.summary || "").replace(/^(GET|POST|PUT|PATCH|DELETE) \/api\S*\s*/, "").trim(),
      auth: Array.isArray(op.security) && op.security.length > 0,
      params: (op.parameters || []).map((p) => ({ name: p.name, in: p.in, required: !!p.required, description: p.description || "" })),
    });
  }
}
endpoints.sort((a, b) => a.tag.localeCompare(b.tag) || a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
const out = { version: spec.info?.version || "", title: spec.info?.title || "", tags, endpoints };
writeFileSync("src/book/generated/api.json", JSON.stringify(out, null, 2) + "\n");
console.log(`api.json: ${endpoints.length} endpoints from ${src}`);
