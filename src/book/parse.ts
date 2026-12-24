// Parses the Book's Markdown chapters into blocks (see markdown.tsx for the
// syntax and the renderer).
export type Block =
  | { t: "h"; level: 1 | 2 | 3; text: string; id: string }
  | { t: "p"; text: string }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "quote"; text: string }
  | { t: "code"; lang: string; code: string; tryIt: boolean }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "callout"; kind: "new" | "note" | "limit"; title: string; blocks: Block[] }
  | { t: "try"; href: string; label: string }
  | { t: "shot"; alt: string; path: string }
  | { t: "api" };

export interface Parsed {
  meta: Record<string, string>;
  blocks: Block[];
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function parse(src: string): Parsed {
  const meta: Record<string, string> = {};
  let text = src.replace(/\r\n/g, "\n");
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (fm) {
    for (const line of fm[1].split("\n")) {
      const m = /^([a-z_]+):\s*(.*)$/.exec(line);
      if (m) meta[m[1]] = m[2].trim().replace(/^"(.*)"$/, "$1");
    }
    text = text.slice(fm[0].length);
  }
  return { meta, blocks: parseBlocks(text.split("\n")) };
}

function parseBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let i = 0;
  const isSpecial = (l: string) =>
    /^(#{1,3} |```|:::|> |- |\d+\. |\|)/.test(l) || /^!\[[^\]]*\]\(screenshot:/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,3}) (.+)$/.exec(line))) {
      const level = m[1].length as 1 | 2 | 3;
      out.push({ t: "h", level, text: m[2], id: slugify(m[2]) });
      i++;
    } else if ((m = /^```(\w*)(.*)$/.exec(line))) {
      const lang = m[1];
      const tryIt = /\btry\b/.test(m[2]);
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      i++;
      out.push({ t: "code", lang, code: code.join("\n"), tryIt });
    } else if ((m = /^:::try (\/\S*) (.+)$/.exec(line))) {
      out.push({ t: "try", href: m[1], label: m[2] });
      i++;
    } else if (/^:::api-reference\s*$/.test(line)) {
      out.push({ t: "api" });
      i++;
    } else if ((m = /^:::(new|note|limit)\s*(.*)$/.exec(line))) {
      const inner: string[] = [];
      i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i])) inner.push(lines[i++]);
      i++;
      out.push({ t: "callout", kind: m[1] as "new" | "note" | "limit", title: m[2], blocks: parseBlocks(inner) });
    } else if ((m = /^!\[([^\]]*)\]\(screenshot:([^)]+)\)\s*$/.exec(line))) {
      out.push({ t: "shot", alt: m[1], path: m[2] });
      i++;
    } else if (line.startsWith("> ")) {
      const q: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) q.push(lines[i++].replace(/^> ?/, ""));
      out.push({ t: "quote", text: q.join(" ") });
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items: string[] = [];
      while (i < lines.length && (/^(- |\d+\. )/.test(lines[i]) || /^ {2,}\S/.test(lines[i]))) {
        if (/^ {2,}\S/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`;
        else items.push(lines[i].replace(/^(- |\d+\. )/, ""));
        i++;
      }
      out.push({ t: ordered ? "ol" : "ul", items });
    } else if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        const cells = lines[i].replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i++;
      }
      out.push({ t: "table", head: rows[0] || [], rows: rows.slice(1) });
    } else {
      const p: string[] = [];
      while (i < lines.length && lines[i].trim() && !isSpecial(lines[i])) p.push(lines[i++]);
      out.push({ t: "p", text: p.join(" ") });
    }
  }
  return out;
}

/** Plain text of a chapter, for search and reading time. */
export function plainText(blocks: Block[]): string {
  const strip = (s: string) => s.replace(/[`*]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  return blocks
    .map((b) => {
      switch (b.t) {
        case "h":
        case "p":
        case "quote":
          return strip(b.text);
        case "ul":
        case "ol":
          return b.items.map(strip).join(" ");
        case "code":
          return b.code;
        case "table":
          return [b.head, ...b.rows].flat().map(strip).join(" ");
        case "callout":
          return `${b.title} ${plainText(b.blocks)}`;
        case "try":
          return b.label;
        default:
          return "";
      }
    })
    .join("\n");
}

export function tryHref(sql: string): string {
  return `/app/query?sql=${encodeURIComponent(sql)}`;
}
