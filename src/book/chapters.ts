// The Book's chapters: Markdown files in this folder, bundled at build time.
// File names sort the chapters (01-…md to 20-…md); front matter gives the
// title, part, slug and summary.
import { parse, plainText, type Block } from "./parse";

const files = import.meta.glob("./*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export const PARTS = ["Understand", "Use", "Build", "Trust"] as const;

export interface Chapter {
  n: number;
  slug: string;
  title: string;
  part: string;
  summary: string;
  blocks: Block[];
  text: string;
  minutes: number;
  /** Second-level headings, for the in-chapter contents and search. */
  sections: { id: string; title: string; text: string }[];
}

const WORDS_PER_MINUTE = 220;

export const CHAPTERS: Chapter[] = Object.keys(files)
  .sort()
  .map((file, i) => {
    const { meta, blocks } = parse(files[file]);
    const text = plainText(blocks);
    const words = text.split(/\s+/).filter(Boolean).length;
    const sections: Chapter["sections"] = [];
    let cur: { id: string; title: string; body: Block[] } = { id: "", title: meta.title, body: [] };
    const flush = () => sections.push({ id: cur.id, title: cur.title, text: plainText(cur.body) });
    for (const b of blocks) {
      if (b.t === "h" && b.level === 2) {
        flush();
        cur = { id: b.id, title: b.text.replace(/`/g, ""), body: [] };
      } else cur.body.push(b);
    }
    flush();
    return {
      n: i + 1,
      slug: meta.slug || file.replace(/^\.\/\d+-|\.md$/g, ""),
      title: meta.title || file,
      part: meta.part || "",
      summary: meta.summary || "",
      blocks,
      text,
      minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
      sections,
    };
  });

export const TOTAL_MINUTES = CHAPTERS.reduce((s, c) => s + c.minutes, 0);

export interface Hit {
  chapter: Chapter;
  section: Chapter["sections"][number];
  snippet: string;
  score: number;
}

/** Every term must appear in the section; titles weigh more than text. */
export function search(query: string, limit = 12): Hit[] {
  const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  if (terms.length === 0) return [];
  const hits: Hit[] = [];
  for (const chapter of CHAPTERS) {
    for (const section of chapter.sections) {
      const title = `${chapter.title} ${section.title}`.toLowerCase();
      const body = section.text.toLowerCase();
      let score = 0;
      let ok = true;
      for (const t of terms) {
        const inTitle = title.includes(t);
        const count = body.split(t).length - 1;
        if (!inTitle && count === 0) {
          ok = false;
          break;
        }
        score += (inTitle ? 10 : 0) + Math.min(count, 5);
      }
      if (!ok) continue;
      const at = body.indexOf(terms[0]);
      const start = Math.max(0, at - 60);
      const raw = section.text.slice(start, start + 160).replace(/\s+/g, " ").trim();
      hits.push({ chapter, section, snippet: (start > 0 ? "…" : "") + raw + "…", score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
