// The BlocRA Book: 20 chapters in four parts, written as Markdown in
// src/book/. /book is the contents; /book/<slug> a chapter, with the parts
// and chapters on the left (a menu on phones), search, reading progress,
// reading time, previous/next and a dark/light switch.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, Clock, Moon, Search, Sun, X } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { CHAPTERS, PARTS, TOTAL_MINUTES, search, type Chapter } from "@/book/chapters";
import { Blocks } from "@/book/markdown";
import { ApiReferenceList } from "@/book/ApiReferenceList";

const READ_KEY = "blocra.book.read";

// Sections of the old single-page docs, so old links land in the right chapter.
const OLD_ANCHORS: Record<string, string> = {
  start: "first-10-minutes",
  map: "what-is-blocra",
  dashboard: "network-and-agent-payments",
  contracts: "contract-analysis",
  reports: "reading-a-proof-report",
  verify: "publishing-and-verifying",
  build: "dashboards",
  account: "first-10-minutes",
  settings: "first-10-minutes",
  data: "how-data-is-collected",
  cli: "sdk-api-cli",
  api: "sdk-api-cli",
  shortcuts: "first-10-minutes",
  faq: "trust",
};

function useReadChapters() {
  const [read, setRead] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(READ_KEY) || "[]");
      return Array.isArray(v) ? v.filter((s) => typeof s === "string") : [];
    } catch {
      return [];
    }
  });
  const markRead = useCallback(
    (slug: string) =>
      setRead((r) => {
        if (r.includes(slug)) return r;
        const next = [...r, slug];
        localStorage.setItem(READ_KEY, JSON.stringify(next));
        return next;
      }),
    [],
  );
  return { read, markRead };
}

function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const dark =
    theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

function SearchBox({ onPick }: { onPick: () => void }) {
  const [q, setQ] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => search(q), [q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="space-y-2">
      <label className="relative block">
        <span className="sr-only">Search the Book</span>
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={ref}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQ("")}
          placeholder="Search the Book  /"
          className="h-9 w-full rounded-lg border border-foreground/10 bg-transparent pl-8 pr-8 text-sm outline-none focus:border-sys-blue"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </label>
      {q.trim().length > 1 && (
        <div role="list" aria-label="Search results" className="space-y-1">
          {hits.length === 0 && <p className="px-1 text-sm text-muted-foreground">Nothing found.</p>}
          {hits.map((h, i) => (
            <Link
              role="listitem"
              key={i}
              to={`/book/${h.chapter.slug}${h.section.id ? `#${h.section.id}` : ""}`}
              onClick={() => {
                setQ("");
                onPick();
              }}
              className="block rounded-lg px-2 py-1.5 hover:bg-foreground/[0.05]"
            >
              <span className="block text-sm font-medium text-foreground">
                {h.chapter.n}. {h.section.title}
              </span>
              <span className="line-clamp-2 block text-xs text-muted-foreground">{h.snippet}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Contents({ current, read, onPick }: { current?: string; read: string[]; onPick: () => void }) {
  return (
    <nav aria-label="Chapters" className="space-y-4">
      {PARTS.map((part, pi) => (
        <div key={part}>
          <p className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Part {pi + 1} · {part}
          </p>
          <ol className="mt-1 space-y-0.5">
            {CHAPTERS.filter((c) => c.part === part).map((c) => (
              <li key={c.slug}>
                <Link
                  to={`/book/${c.slug}`}
                  onClick={onPick}
                  aria-current={c.slug === current ? "page" : undefined}
                  className={cn(
                    "flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm",
                    c.slug === current
                      ? "bg-sys-blue/10 font-medium text-foreground"
                      : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground",
                  )}
                >
                  <span className="w-5 shrink-0 text-right tabular-nums opacity-70">{c.n}</span>
                  <span className="min-w-0 flex-1">{c.title}</span>
                  {read.includes(c.slug) && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sys-green" aria-label="Read" />}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </nav>
  );
}

function Sidebar({ current, read }: { current?: string; read: string[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const progress = Math.round((read.length / CHAPTERS.length) * 100);
  return (
    <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-2">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{read.length} of {CHAPTERS.length} read</span>
              <span>{TOTAL_MINUTES} min in all</span>
            </div>
            <div
              className="mt-1 h-1 overflow-hidden rounded-full bg-foreground/[0.08]"
              role="progressbar"
              aria-label="Chapters read"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full rounded-full bg-sys-blue transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <ThemeSwitch />
        </div>
        <SearchBox onPick={close} />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-lg border border-foreground/10 px-3 py-2 text-sm lg:hidden"
          aria-expanded={open}
        >
          <span className="flex items-center gap-2"><BookOpen className="h-4 w-4" /> Contents</span>
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
        <div className={cn(open ? "block" : "hidden", "lg:block")}>
          <Contents current={current} read={read} onPick={close} />
        </div>
      </div>
    </aside>
  );
}

function ChapterView({ chapter, read, markRead }: { chapter: Chapter; read: string[]; markRead: (s: string) => void }) {
  const [scrolled, setScrolled] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const prev = CHAPTERS[chapter.n - 2];
  const next = CHAPTERS[chapter.n];

  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) {
        el.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [chapter.slug, hash]);

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setScrolled(max > 0 ? Math.min(1, el.scrollTop / max) : 1);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [chapter.slug]);

  // A chapter counts as read once its end has been on screen.
  useEffect(() => {
    const el = endRef.current;
    if (!el || read.includes(chapter.slug)) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) markRead(chapter.slug);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [chapter.slug, read, markRead]);

  const sections = chapter.sections.filter((s) => s.id);
  return (
    <div className="min-w-0 xl:grid xl:grid-cols-[minmax(0,72ch)_220px] xl:gap-12">
    <article className="w-full max-w-[72ch] min-w-0">
      <div className="fixed inset-x-0 top-0 z-50 h-0.5" aria-hidden="true">
        <div className="h-full bg-sys-blue" style={{ width: `${scrolled * 100}%` }} />
      </div>
      <header className="space-y-2 border-b border-foreground/[0.08] pb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-sys-blue">
          Part {PARTS.indexOf(chapter.part as (typeof PARTS)[number]) + 1} · {chapter.part} · Chapter {chapter.n}
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{chapter.title}</h1>
        {chapter.summary && <p className="text-base text-muted-foreground">{chapter.summary}</p>}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {chapter.minutes} min read
        </p>
      </header>
      {chapter.sections.length > 3 && (
        <nav aria-label="In this chapter" className="mt-5 rounded-xl xl:hidden bg-foreground/[0.03] p-4 text-sm">
          <p className="font-semibold text-foreground">In this chapter</p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {chapter.sections.filter((s) => s.id).map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-muted-foreground hover:text-foreground">{s.title}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="book-prose mt-6 space-y-4 break-words text-[16px] leading-[1.7] text-foreground/85">
        <Blocks blocks={chapter.blocks} api={<ApiReferenceList />} />
      </div>
      <div ref={endRef} />
      <nav aria-label="Previous and next chapter" className="mt-10 grid gap-3 border-t border-foreground/[0.08] pt-6 sm:grid-cols-2">
        {prev ? (
          <Link to={`/book/${prev.slug}`} className="glass glass-hover rounded-xl p-4">
            <span className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Previous</span>
            <span className="mt-1 block font-medium text-foreground">{prev.n}. {prev.title}</span>
          </Link>
        ) : (
          <Link to="/book" className="glass glass-hover rounded-xl p-4">
            <span className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Contents</span>
            <span className="mt-1 block font-medium text-foreground">The BlocRA Book</span>
          </Link>
        )}
        {next && (
          <Link to={`/book/${next.slug}`} onClick={() => markRead(chapter.slug)} className="glass glass-hover rounded-xl p-4 text-right sm:col-start-2">
            <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">Next <ArrowRight className="h-3.5 w-3.5" /></span>
            <span className="mt-1 block font-medium text-foreground">{next.n}. {next.title}</span>
          </Link>
        )}
      </nav>
    </article>
    {sections.length > 1 && (
      <aside aria-label="On this page" className="hidden xl:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
          <ul className="mt-3 space-y-2 border-l border-foreground/[0.08]">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="-ml-px block border-l border-transparent pl-3 text-muted-foreground hover:border-foreground/40 hover:text-foreground">{s.title}</a>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    )}
    </div>
  );
}

function Cover({ read }: { read: string[] }) {
  const nextUp = CHAPTERS.find((c) => !read.includes(c.slug)) ?? CHAPTERS[0];
  return (
    <div className="w-full max-w-6xl min-w-0 space-y-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">The BlocRA Book</h1>
        <p className="max-w-[75ch] text-base leading-relaxed text-muted-foreground">
          Twenty chapters to read in an afternoon, with every example to try: what Stellar is, how BlocRA turns its ledgers into evidence you can check,
          and how to use it in your own work, from a first query to a signed report.
        </p>
        <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> About {TOTAL_MINUTES} min</span>
          <Link
            to={`/book/${nextUp.slug}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sys-blue px-3 py-1.5 font-medium text-white hover:opacity-90"
          >
            {read.length ? "Continue" : "Start reading"}: {nextUp.n}. {nextUp.title} <ArrowRight className="h-4 w-4" />
          </Link>
        </p>
      </header>
      {PARTS.map((part, pi) => (
        <section key={part} aria-labelledby={`part-${pi}`} className="space-y-3">
          <h2 id={`part-${pi}`} className="text-lg font-semibold text-foreground">Part {pi + 1}: {part}</h2>
          <ol className="grid gap-2 xl:grid-cols-2">
            {CHAPTERS.filter((c) => c.part === part).map((c) => (
              <li key={c.slug}>
                <Link to={`/book/${c.slug}`} className="glass glass-hover flex items-start gap-3 rounded-xl p-3">
                  <span className="w-6 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{c.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{c.title}</span>
                    <span className="block text-sm text-muted-foreground">{c.summary}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    {read.includes(c.slug) && <Check className="h-3.5 w-3.5 text-sys-green" aria-label="Read" />}
                    {c.minutes} min
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export default function Book() {
  const { "*": rest = "" } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { read, markRead } = useReadChapters();
  const slug = rest.replace(/\/$/, "");
  const chapter = slug ? CHAPTERS.find((c) => c.slug === slug) : undefined;

  // /book#cli and friends, from the old single-page docs.
  useEffect(() => {
    const old = hash.slice(1);
    if (!slug && OLD_ANCHORS[old]) navigate(`/book/${OLD_ANCHORS[old]}`, { replace: true });
  }, [slug, hash, navigate]);

  useEffect(() => {
    document.title = chapter ? `${chapter.title} · The BlocRA Book` : "The BlocRA Book";
  }, [chapter]);

  if (slug && !chapter) return <Navigate to="/book" replace />;

  return (
    <Page title="The Book" subtitle="Stellar, BlocRA and how to use them">
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
        <Sidebar current={chapter?.slug} read={read} />
        {chapter ? <ChapterView key={chapter.slug} chapter={chapter} read={read} markRead={markRead} /> : <Cover read={read} />}
      </div>
    </Page>
  );
}
