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
import { AlertTriangle, ArrowUpRight, Info, Play, Sparkles } from "lucide-react";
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
  new: { icon: Sparkles, label: "New", cls: "border-sys-blue/30 bg-sys-blue/[0.06]" },
  note: { icon: Info, label: "Note", cls: "border-foreground/10 bg-foreground/[0.03]" },
  limit: { icon: AlertTriangle, label: "Limit", cls: "border-sys-orange/30 bg-sys-orange/[0.06]" },
} as const;

export function Blocks({ blocks, api }: { blocks: Block[]; api?: ReactNode }) {
  return (
    <>
      {blocks.map((b, i) => (
        <Fragment key={i}>{renderBlock(b, api)}</Fragment>
      ))}
    </>
  );
}

function renderBlock(b: Block, api?: ReactNode): ReactNode {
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
      return <p><Inline text={b.text} /></p>;
    case "ul":
    case "ol": {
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
      return (
        <div className="overflow-x-auto rounded-xl border border-foreground/[0.08]">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/[0.03] text-foreground">
              <tr>
                {b.head.map((h, i) => (
                  <th key={i} className="px-3 py-2 font-semibold"><Inline text={h} /></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className="border-t border-foreground/[0.06] align-top">
                  {r.map((c, j) => (
                    <td key={j} className="px-3 py-2"><Inline text={c} /></td>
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
        <aside className={cn("space-y-2 rounded-xl border p-4", c.cls)}>
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Icon className="h-4 w-4" aria-hidden="true" />
            {b.title || c.label}
          </p>
          <div className="space-y-3 text-[15px]">
            <Blocks blocks={b.blocks} api={api} />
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
