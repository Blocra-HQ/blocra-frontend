#!/usr/bin/env node
// Layout guard (runs in CI). Pages must fill the space beside the sidebar:
//  1. every app page renders inside the shared <Page> frame, which owns the
//     padding and width, so new pages get the same spacing automatically;
//  2. no page or component centres itself in a wide-but-capped box
//     (mx-auto + max-w-4xl…7xl/screen/[≥1000px]), which leaves empty bands
//     on wide screens. Centred empty states (text-center) are fine.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) ? [p] : [];
});

// Pages that are deliberately not app pages, or only route to ones that are.
const NOT_APP_PAGES = new Set([
  "src/pages/Landing.tsx", "src/pages/Auth.tsx", "src/pages/NotFound.tsx",
  "src/pages/projects/ProjectsPage.tsx",
]);
// Pieces of a page (tabs, panels) rendered inside one that uses <Page>.
const isPiece = (rel) => /(Tab|Panel|Section|Card|Dialog|Form|Row|Table|Chart)\.tsx$/.test(rel) || rel.includes("/components/");

const problems = [];
for (const file of walk(join(root, "src/pages"))) {
  const rel = relative(root, file);
  if (NOT_APP_PAGES.has(rel) || isPiece(rel)) continue;
  const src = readFileSync(file, "utf8");
  if (!/export default|export function [A-Z]/.test(src)) continue;
  if (!src.includes("<Page")) problems.push(`${rel}: renders outside the shared <Page> frame (src/components/layout/Page.tsx)`);
}

const WIDE = String.raw`max-w-(?:4xl|5xl|6xl|7xl|screen-\w+|\[(?:\d{4,}px|\d{3,}ch)\])`;
const cls = /className=(?:"([^"]*)"|\{`([^`]*)`\}|\{cn\(([^)]*)\)\})/g;
for (const file of [...walk(join(root, "src/pages")), ...walk(join(root, "src/components"))]) {
  const rel = relative(root, file);
  // Marketing/sign-in pages have no sidebar; a centred column is right there.
  if (rel.startsWith("src/components/ui/") || NOT_APP_PAGES.has(rel)) continue;
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(cls)) {
    const c = m[1] ?? m[2] ?? m[3] ?? "";
    if (/\bmx-auto\b/.test(c) && new RegExp(WIDE).test(c) && !/\btext-center\b/.test(c)) {
      const line = src.slice(0, m.index).split("\n").length;
      problems.push(`${rel}:${line}: centred, capped box ("${c.trim()}") leaves empty space on wide screens`);
    }
  }
}

if (problems.length) {
  console.error(`Layout check failed (${problems.length}):\n  ` + problems.join("\n  "));
  process.exit(1);
}
console.log("Layout check: every page uses <Page> and fills the width.");
