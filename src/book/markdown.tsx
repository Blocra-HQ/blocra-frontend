// A small Markdown renderer for the Book's chapters. It builds React
// elements only (never raw HTML), so chapter text can't inject markup.
//
// Supported: front matter, # ## ### headings, paragraphs, - and 1. lists,
// > quotes, ``` code blocks (```sql try adds a "Try it" button that opens
// the Query Editor with the query loaded), | tables |, `code`, **bold**,
// *italic*, [links](/path), ![alt](screenshot:path) screenshots, and
// directive blocks:
//   :::new Title / :::note Title / :::limit Title  ...  :::
//   :::try /app/network Open the Network Dashboard
//   :::api-reference
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, ArrowUpRight, Info, Play, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { tryHref, type Block } from "./parse";

// ---------------------------------------------------------------- inline

export function Inline({ text }: { text: string }): ReactNode {
  const parts: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (m[1]) {
      parts.push(
        <code key={k++} className="rounded bg-foreground/[0.06] px-1 py-0.5 font-mono text-[0.86em] text-foreground break-words">
          {tok.slice(1, -1)}
        </code>,
      );
    } else if (m[2]) {
      parts.push(<strong key={k++} className="font-semibold text-foreground"><Inline text={tok.slice(2, -2)} /></strong>);
    } else if (m[3]) {
      parts.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    } else {
      const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!;
      parts.push(<SmartLink key={k++} href={lm[2]}><Inline text={lm[1]} /></SmartLink>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function SmartLink({ href, children }: { href: string; children: ReactNode }) {
  const cls = "text-sys-blue underline-offset-2 hover:underline";
  if (href.startsWith("/") && !href.startsWith("/api/")) {
    return <Link to={href} className={cls}>{children}</Link>;
  }
  if (href.startsWith("#")) return <a href={href} className={cls}>{children}</a>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {children}
    </a>
  );
}

// ---------------------------------------------------------------- blocks

const CALLOUT = {
  new: { icon: Sparkles, label: "New", cls: "border-sys-blue/30 bg-sys-blue/[0.06]", chip: "bg-sys-blue/15 text-sys-blue" },
  note: { icon: Info, label: "Note", cls: "border-foreground/10 bg-foreground/[0.03]", chip: "bg-foreground/[0.08] text-muted-foreground" },
  limit: { icon: AlertTriangle, label: "Limit", cls: "border-sys-orange/30 bg-sys-orange/[0.06]", chip: "bg-sys-orange/15 text-sys-orange" },
} as const;

/** A list item that starts with a bold term: "**Term.** text". */
const TERM = /^\*\*([^*]+)\*\*\s*(.*)$/;
/** A table cell that is just a link to a page: "[Name](/path)". */
const PAGE_LINK = /^\[([^\]]+)\]\((\/[^)\s]*)\)$/;

const isTermList = (b: Block) => (b.t === "ul" || b.t === "ol") && b.items.length >= 2 && b.items.every((it) => TERM.test(it));
const isLinkTable = (b: Block) =>
  b.t === "table" && b.head.length === 2 && b.rows.length >= 2 && b.rows.every((r) => r.length === 2 && PAGE_LINK.test(r[1].trim()));

/**
 * Blocks that use the full width in a chapter; prose keeps a ~68ch measure.
 * `chapter` lays blocks out for a chapter page (lead paragraph, card grids,
 * wide tables); without it everything renders as plain flowing blocks.
 */
export function Blocks({ blocks, api, chapter = false }: { blocks: Block[]; api?: ReactNode; chapter?: boolean }) {
  const lead = chapter ? blocks.findIndex((b) => b.t === "p") : -1;
  const beforeH2 = lead >= 0 && !blocks.slice(0, lead).some((b) => b.t === "h" && b.level === 2);
  return (
    <>
      {blocks.map((b, i) => {
        const el = renderBlock(b, api, { chapter, lead: beforeH2 && i === lead });
        if (!chapter || el === null) return <Fragment key={i}>{el}</Fragment>;
        const wide = b.t === "table" || b.t === "code" || b.t === "callout" || b.t === "shot" || b.t === "api" || isTermList(b);
        return (
          <div key={i} className={wide ? "min-w-0" : "min-w-0 max-w-[68ch]"}>
            {el}
          </div>
        );
      })}
    </>
  );
}

function TermCards({ items, ordered }: { items: string[]; ordered: boolean }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3" role="list">
      {items.map((it, i) => {
        const [, term, restRaw] = TERM.exec(it)!;
        const rest = restRaw.replace(/^[:—–-]\s*/, "");
        // "**A contract call** is one …": the term is part of the sentence.
        const inSentence = /^[a-z(]/.test(restRaw);
        return (
          <li key={i} className="glass flex gap-3 rounded-xl p-4 text-[14.5px] leading-relaxed">
            {ordered && (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-sys-blue/15 text-[12px] font-semibold tabular-nums text-sys-blue">
                {i + 1}
              </span>
            )}
            <div className="min-w-0 space-y-1">
              {inSentence ? (
                <p className="text-foreground/85"><Inline text={it} /></p>
              ) : (
                <>
                  <p className="font-semibold text-foreground"><Inline text={term.replace(/[.:]$/, "")} /></p>
                  {rest && <p className="text-muted-foreground"><Inline text={rest} /></p>}
                </>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function LinkCards({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="space-y-2">
      <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
        <Inline text={head[0]} /> <span aria-hidden="true">→</span> <Inline text={head[1]} />
      </p>
      <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {rows.map((r, i) => {
          const [, label, href] = PAGE_LINK.exec(r[1].trim())!;
          return (
            <li key={i} className="min-w-0">
              <Link to={href} className="glass glass-hover group flex h-full items-start gap-3 rounded-xl p-4">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold text-foreground">{label}</span>
                  <span className="mt-0.5 block text-[13.5px] leading-snug text-muted-foreground"><Inline text={r[0]} /></span>
                </span>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-sys-blue" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function renderBlock(b: Block, api?: ReactNode, opt: { chapter: boolean; lead: boolean } = { chapter: false, lead: false }): ReactNode {
  switch (b.t) {
    case "h":
      if (b.level === 1) return null; // the chapter title is rendered by the page
      return b.level === 2 ? (
        <h2 id={b.id} className="scroll-mt-24 pt-6 text-[22px] font-semibold leading-snug tracking-tight text-foreground">
          <Inline text={b.text} />
        </h2>
      ) : (
        <h3 id={b.id} className="scroll-mt-24 pt-3 text-[17px] font-semibold text-foreground">
          <Inline text={b.text} />
        </h3>
      );
    case "p":
      return opt.lead ? (
        <p className="text-[19px] leading-[1.65] text-foreground">
          <Inline text={b.text} />
        </p>
      ) : (
        <p>
          <Inline text={b.text} />
        </p>
      );
    case "ul":
    case "ol": {
      if (opt.chapter && isTermList(b)) return <TermCards items={b.items} ordered={b.t === "ol"} />;
      const L = b.t === "ul" ? "ul" : "ol";
      return (
        <L className={cn("space-y-1.5 pl-5", b.t === "ul" ? "list-disc" : "list-decimal")}>
          {b.items.map((it, i) => (
            <li key={i} className="pl-1"><Inline text={it} /></li>
          ))}
        </L>
      );
    }
    case "quote":
      return (
        <blockquote className="border-l-2 border-sys-blue/50 pl-4 italic">
          <Inline text={b.text} />
        </blockquote>
      );
    case "code":
      return (
        <div className="glass overflow-hidden rounded-xl">
          {(b.lang || b.tryIt) && (
            <div className="flex items-center justify-between border-b border-foreground/[0.06] px-3 py-1.5 text-xs text-muted-foreground">
              <span className="font-mono">{b.lang}</span>
              {b.tryIt && (
                <Link
                  to={tryHref(b.code)}
                  className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground hover:opacity-90"
                >
                  <Play className="h-3 w-3" aria-hidden="true" /> Try it
                </Link>
              )}
            </div>
          )}
          <pre className="overflow-x-auto p-3 text-[13px] leading-relaxed text-foreground">
            <code className="font-mono">{b.code}</code>
          </pre>
        </div>
      );
    case "table":
      if (opt.chapter && isLinkTable(b)) return <LinkCards head={b.head} rows={b.rows} />;
      return (
        <div className={cn("overflow-auto rounded-xl border border-foreground/[0.08]", b.rows.length > 12 && "max-h-[70vh]")}>
          <table className="w-full text-left text-[14px] leading-snug">
            <thead className="sticky top-0 z-[1] bg-muted text-foreground">
              <tr>
                {b.head.map((h, i) => (
                  <th key={i} scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-[13px] font-semibold"><Inline text={h} /></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className="border-t border-foreground/[0.06] align-top even:bg-foreground/[0.025]">
                  {r.map((c, j) => (
                    <td key={j} className={cn("px-3.5 py-2.5", j === 0 && "font-medium text-foreground")}><Inline text={c} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "callout": {
      const c = CALLOUT[b.kind];
      const Icon = c.icon;
      return (
        <aside className={cn("flex gap-3 rounded-xl border p-4 sm:p-5", c.cls)}>
          <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]", c.chip)}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[15px] font-semibold text-foreground">{b.title || c.label}</p>
            <div className="max-w-[72ch] space-y-3 text-[15px] leading-relaxed">
              <Blocks blocks={b.blocks} api={api} />
            </div>
          </div>
        </aside>
      );
    }
    case "try":
      return (
        <p>
          <Link
            to={b.href}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            {b.label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </p>
      );
    case "shot": {
      // Screenshots are copied from the UI audit into public/screenshots by
      // `npm run book:screenshots`; check:book fails if one is missing.
      const src = `/screenshots/${b.path.split("/").pop()}`;
      return (
        <figure className="space-y-2">
          <a href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-border/60 bg-muted/30">
            <img src={src} alt={b.alt} loading="lazy" decoding="async" className="block h-auto w-full" />
          </a>
          <figcaption className="text-center text-xs text-muted-foreground">{b.alt}</figcaption>
        </figure>
      );
    }
    case "api":
      return api ?? null;
  }
}
