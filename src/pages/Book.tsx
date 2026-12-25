// The BlocRA Book: 20 chapters in four parts, written as Markdown in
// src/book/. /book is the cover (progress, start or continue, the parts as
// compact lists); /book/<slug> a chapter: a hero with progress and
// previous/next, the chapter list on the left from xl up (a Chapters menu in
// the hero below that), the body with prose at ~68ch and structured blocks
// at full width, and an "On this page" rail that follows the reader.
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
  const unmarkRead = useCallback(
    (slug: string) =>
      setRead((r) => {
        const next = r.filter((s) => s !== slug);
        localStorage.setItem(READ_KEY, JSON.stringify(next));
        return next;
      }),
    [],
  );
  return { read, markRead, unmarkRead };
}

function ThemeSwitch() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <button
      type="button"
      onClick={toggleTheme}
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

const partOf = (c: Chapter) => PARTS.indexOf(c.part as (typeof PARTS)[number]);

/**
 * The chapter list: one line per chapter, only the current part open (the
 * others fold to a header with a count), the current chapter's sections
 * nested under it with the one being read highlighted.
 */
function Contents({
  current,
  read,
  onPick,
  sections = [],
  activeSection,
  allOpen = false,
}: {
  current?: Chapter;
  read: string[];
  onPick: () => void;
  sections?: Chapter["sections"];
  activeSection?: string;
  allOpen?: boolean;
}) {
  const [open, setOpen] = useState<number[]>(() => (current ? [partOf(current)] : []));
  useEffect(() => {
    if (current) setOpen((o) => (o.includes(partOf(current)) ? o : [...o, partOf(current)]));
  }, [current]);
  return (
    <nav aria-label="Chapters" className="space-y-1">
      {PARTS.map((part, pi) => {
        const chapters = CHAPTERS.filter((c) => c.part === part);
        const isOpen = allOpen || open.includes(pi);
        const partRead = chapters.filter((c) => read.includes(c.slug)).length;
        return (
          <div key={part}>
            <button
              type="button"
              onClick={() => setOpen((o) => (o.includes(pi) ? o.filter((x) => x !== pi) : [...o, pi]))}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] font-semibold uppercase tracking-wide text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
            >
              <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform", !isOpen && "-rotate-90")} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">
                {pi + 1} · {part}
              </span>
              <span className="shrink-0 font-normal normal-case tabular-nums">
                {partRead ? `${partRead}/` : ""}
                {chapters.length}
              </span>
            </button>
            {isOpen && (
              <ol className="mb-2 mt-0.5 space-y-px">
                {chapters.map((c) => {
                  const here = c.slug === current?.slug;
                  return (
                    <li key={c.slug}>
                      <Link
                        to={`/book/${c.slug}`}
                        onClick={onPick}
                        title={c.title}
                        aria-current={here ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2 rounded-lg px-2 py-[5px] text-[13px]",
                          here ? "bg-sys-blue/10 font-medium text-foreground" : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground",
                        )}
                      >
                        <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{c.n}</span>
                        <span className="min-w-0 flex-1 truncate">{c.title}</span>
                        {read.includes(c.slug) && <Check className="h-3.5 w-3.5 shrink-0 text-sys-green" aria-label="Read" />}
                      </Link>
                      {here && sections.length > 1 && (
                        <ul className="mb-1 ml-[1.9rem] mt-1 space-y-px border-l border-foreground/[0.08]">
                          {sections.map((sec) => (
                            <li key={sec.id}>
                              <a
                                href={`#${sec.id}`}
                                onClick={onPick}
                                title={sec.title}
                                className={cn(
                                  "-ml-px block truncate border-l py-1 pl-3 text-[12.5px]",
                                  activeSection === sec.id
                                    ? "border-sys-blue font-medium text-foreground"
                                    : "border-transparent text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {sec.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/** Which second-level section is being read, for the contents and the rail. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    setActive(ids[0]);
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const onScroll = () => {
      // The last heading above the top quarter of the window.
      const line = window.innerHeight * 0.25;
      let cur = els[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) cur = el.id;
      setActive(cur);
    };
    const io = new IntersectionObserver(onScroll, { rootMargin: "0px 0px -60% 0px", threshold: [0, 1] });
    els.forEach((el) => io.observe(el));
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [ids]);
  return active;
}

function ChapterView({
  chapter,
  read,
  markRead,
  unmarkRead,
}: {
  chapter: Chapter;
  read: string[];
  markRead: (s: string) => void;
  unmarkRead: (s: string) => void;
}) {
  const [scrolled, setScrolled] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const prev = CHAPTERS[chapter.n - 2];
  const next = CHAPTERS[chapter.n];
  const isRead = read.includes(chapter.slug);
  const sections = useMemo(() => chapter.sections.filter((s) => s.id), [chapter]);
  const ids = useMemo(() => sections.map((s) => s.id), [sections]);
  const active = useActiveSection(ids);
  const done = read.filter((s) => CHAPTERS.some((c) => c.slug === s)).length;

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

  // Reading progress through this chapter's body.
  useEffect(() => {
    const onScroll = () => {
      const el = bodyRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.5;
      setScrolled(total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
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

  const pct = Math.round(scrolled * 100);

  return (
    <div className="grid gap-6 xl:grid-cols-[232px_minmax(0,1fr)] xl:gap-8">
      <div className="fixed inset-x-0 top-0 z-50 h-0.5" aria-hidden="true">
        <div className="h-full bg-sys-blue" style={{ width: `${pct}%` }} />
      </div>

      {/* Chapter list: a sticky column from xl up */}
      <aside className="hidden xl:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] space-y-3 overflow-y-auto pb-6 pr-1">
          <Link to="/book" className="flex items-center gap-2 px-2 text-[13px] font-semibold text-foreground hover:text-sys-blue">
            <BookOpen className="h-4 w-4" aria-hidden="true" /> The BlocRA Book
          </Link>
          <div className="px-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>
                {done} of {CHAPTERS.length} read
              </span>
              <span>{TOTAL_MINUTES} min in all</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-foreground/[0.08]">
              <div className="h-full rounded-full bg-sys-blue" style={{ width: `${(done / CHAPTERS.length) * 100}%` }} />
            </div>
          </div>
          <SearchBox onPick={() => undefined} />
          <Contents current={chapter} read={read} onPick={() => undefined} sections={sections} activeSection={active} />
        </div>
      </aside>

      <div className="min-w-0 space-y-6">
        {/* Hero across the content area */}
        <header className="glass rounded-[18px] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-sys-blue">
              Part {partOf(chapter) + 1} · {chapter.part} · Chapter {chapter.n} of {CHAPTERS.length}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawer((d) => !d)}
                aria-expanded={drawer}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-foreground/10 px-3 text-[13px] text-foreground hover:bg-foreground/[0.05] xl:hidden"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Chapters
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", drawer && "rotate-180")} aria-hidden="true" />
              </button>
              {prev && (
                <Link
                  to={`/book/${prev.slug}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                  aria-label={`Previous: ${prev.title}`}
                  title={`Previous: ${prev.title}`}
                >
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              )}
              {next && (
                <Link
                  to={`/book/${next.slug}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                  aria-label={`Next: ${next.title}`}
                  title={`Next: ${next.title}`}
                >
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <ThemeSwitch />
            </div>
          </div>
          <h1 className="mt-3 max-w-[30ch] text-[28px] font-bold leading-[1.12] tracking-tight text-foreground sm:text-[38px]">{chapter.title}</h1>
          {chapter.summary && <p className="mt-3 max-w-[64ch] text-[17px] leading-relaxed text-muted-foreground">{chapter.summary}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {chapter.minutes} min read
            </span>
            {sections.length > 0 && <span>{sections.length} sections</span>}
            {isRead ? (
              <span className="flex items-center gap-1.5 text-sys-green">
                <Check className="h-3.5 w-3.5" aria-hidden="true" /> Read
              </span>
            ) : (
              <span className="flex min-w-[10rem] flex-1 items-center gap-2 sm:max-w-xs">
                <span
                  className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/[0.08]"
                  role="progressbar"
                  aria-label="Progress through this chapter"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span className="block h-full rounded-full bg-sys-blue" style={{ width: `${pct}%` }} />
                </span>
                <span className="tabular-nums">{pct}%</span>
              </span>
            )}
          </div>
          {drawer && (
            <div className="mt-5 space-y-3 border-t border-border/60 pt-4 xl:hidden">
              <SearchBox onPick={() => setDrawer(false)} />
              <Contents current={chapter} read={read} onPick={() => setDrawer(false)} />
            </div>
          )}
        </header>

        <div className="min-w-0 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_200px] 2xl:gap-10">
          <article className="min-w-0">
            {sections.length > 1 && (
              <nav aria-label="In this chapter" className="mb-6 rounded-xl bg-foreground/[0.03] p-4 text-[14px] xl:hidden">
                <p className="font-semibold text-foreground">In this chapter</p>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {sections.map((sec) => (
                    <li key={sec.id} className="min-w-0">
                      <a href={`#${sec.id}`} className="block truncate text-muted-foreground hover:text-foreground">
                        {sec.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <div ref={bodyRef} className="book-prose space-y-5 break-words text-[16.5px] leading-[1.75] text-foreground/[0.88]">
              <Blocks blocks={chapter.blocks} api={<ApiReferenceList />} chapter />
            </div>
            <div ref={endRef} />

            <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-foreground/[0.08] pt-6">
              <p className="text-[14px] text-muted-foreground">
                {isRead ? "You've read this chapter." : `Finished? ${done} of ${CHAPTERS.length} chapters read so far.`}
              </p>
              <button
                type="button"
                onClick={() => (isRead ? unmarkRead(chapter.slug) : markRead(chapter.slug))}
                aria-pressed={isRead}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-transform active:scale-[0.97]",
                  isRead ? "bg-sys-green/15 text-sys-green" : "border border-foreground/10 text-foreground hover:bg-foreground/[0.05]",
                )}
              >
                <Check className="h-4 w-4" aria-hidden="true" /> {isRead ? "Read" : "Mark as read"}
              </button>
            </div>

            <nav aria-label="Previous and next chapter" className="mt-6 grid gap-3 sm:grid-cols-2">
              {prev ? (
                <Link to={`/book/${prev.slug}`} className="glass glass-hover group rounded-[18px] p-5">
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" /> Previous · Chapter {prev.n}
                  </span>
                  <span className="mt-1.5 block text-[17px] font-semibold leading-snug text-foreground">{prev.title}</span>
                </Link>
              ) : (
                <Link to="/book" className="glass glass-hover group rounded-[18px] p-5">
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <ArrowLeft className="h-3.5 w-3.5" /> Contents
                  </span>
                  <span className="mt-1.5 block text-[17px] font-semibold leading-snug text-foreground">The BlocRA Book</span>
                </Link>
              )}
              {next ? (
                <Link
                  to={`/book/${next.slug}`}
                  onClick={() => markRead(chapter.slug)}
                  className="glass glass-hover group rounded-[18px] p-5 text-right ring-1 ring-inset ring-sys-blue/30 sm:col-start-2"
                >
                  <span className="flex items-center justify-end gap-1.5 text-[12px] text-sys-blue">
                    Next · Chapter {next.n} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="mt-1.5 block text-[17px] font-semibold leading-snug text-foreground">{next.title}</span>
                </Link>
              ) : (
                <Link to="/book" className="glass glass-hover group rounded-[18px] p-5 text-right sm:col-start-2">
                  <span className="flex items-center justify-end gap-1.5 text-[12px] text-muted-foreground">
                    The end <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <span className="mt-1.5 block text-[17px] font-semibold leading-snug text-foreground">Back to the contents</span>
                </Link>
              )}
            </nav>
          </article>

          {sections.length > 1 && (
            <aside aria-label="On this page" className="hidden 2xl:block">
              <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto text-[13px]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
                <ul className="mt-3 space-y-1 border-l border-foreground/[0.08]">
                  {sections.map((sec) => (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        aria-current={active === sec.id ? "location" : undefined}
                        className={cn(
                          "-ml-px block border-l py-1 pl-3 leading-snug",
                          active === sec.id ? "border-sys-blue font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {sec.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

function Cover({ read }: { read: string[] }) {
  const nextUp = CHAPTERS.find((c) => !read.includes(c.slug)) ?? CHAPTERS[0];
  const done = read.filter((s) => CHAPTERS.some((c) => c.slug === s)).length;
  const progress = Math.round((done / CHAPTERS.length) * 100);
  const finished = done === CHAPTERS.length;
  return (
    <div className="min-w-0 space-y-6">
      <header className="glass grid gap-6 rounded-[18px] p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
        <div className="min-w-0 space-y-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sys-blue/15 text-sys-blue">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <h1 className="text-[30px] font-bold leading-tight tracking-tight text-foreground sm:text-[36px]">The BlocRA Book</h1>
            <p className="max-w-[62ch] text-[16px] leading-relaxed text-muted-foreground">
              Twenty short chapters to read in an afternoon, with every example to try: how the network works, how BlocRA turns its ledgers into evidence
              you can check, and how to use it in your own work, from a first query to a signed report.
            </p>
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
            <span>{CHAPTERS.length} chapters</span>
            <span>{PARTS.length} parts</span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> About {TOTAL_MINUTES} min
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/book/${nextUp.slug}`}
              className="inline-flex h-10 max-w-full items-center gap-2 rounded-full bg-primary px-5 text-[14px] font-medium text-primary-foreground transition-transform hover:opacity-90 active:scale-[0.97]"
            >
              <span className="truncate">{finished ? "Read again" : done ? "Continue reading" : "Start reading"}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <span className="min-w-0 text-[13px] text-muted-foreground">
              {finished ? "You've read every chapter." : `Next: ${nextUp.n}. ${nextUp.title}`}
            </span>
          </div>
        </div>
        <div className="min-w-0 space-y-4 lg:border-l lg:border-border/60 lg:pl-8">
          <div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-foreground">Your progress</span>
              <span className="tabular-nums text-muted-foreground">
                {done} of {CHAPTERS.length} read
              </span>
            </div>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]"
              role="progressbar"
              aria-label="Chapters read"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full rounded-full bg-sys-blue transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-1.5 text-[12px] text-muted-foreground">Saved in this browser. A chapter counts once you reach its end.</p>
          </div>
          <SearchBox onPick={() => undefined} />
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <Link to="/book/api" className="text-link hover:underline">
              Looking for the REST API?
            </Link>
            <ThemeSwitch />
          </div>
        </div>
      </header>

      <div className="space-y-4">
        {PARTS.map((part, pi) => {
          const chapters = CHAPTERS.filter((c) => c.part === part);
          const minutes = chapters.reduce((s, c) => s + c.minutes, 0);
          const partRead = chapters.filter((c) => read.includes(c.slug)).length;
          return (
            <section key={part} aria-labelledby={`part-${pi}`} className="glass min-w-0 overflow-hidden rounded-[18px]">
              <div className="flex items-baseline justify-between gap-3 border-b border-border/60 px-5 py-3.5">
                <h2 id={`part-${pi}`} className="text-[15px] font-semibold text-foreground">
                  <span className="mr-1.5 text-muted-foreground">Part {pi + 1}</span>
                  {part}
                </h2>
                <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                  {partRead ? `${partRead}/${chapters.length} read · ` : `${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"} · `}
                  {minutes} min
                </span>
              </div>
              <ol className="grid gap-x-2 p-1.5 lg:grid-cols-2">
                {chapters.map((c) => (
                  <li key={c.slug}>
                    <Link
                      to={`/book/${c.slug}`}
                      title={c.summary}
                      className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-foreground/[0.05]"
                    >
                      <span className="w-5 shrink-0 text-right text-[13px] tabular-nums text-muted-foreground">{c.n}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium leading-snug text-foreground">{c.title}</span>
                        <span className="mt-0.5 line-clamp-1 text-[12px] text-muted-foreground">{c.summary}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[12px] tabular-nums text-muted-foreground">
                        {read.includes(c.slug) && <Check className="h-3.5 w-3.5 text-sys-green" aria-label="Read" />}
                        {c.minutes} min
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function Book() {
  const { "*": rest = "" } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { read, markRead, unmarkRead } = useReadChapters();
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
    <Page title="The Book" subtitle="Guides and chapters, from a first look to a signed report">
      {chapter ? (
        <ChapterView key={chapter.slug} chapter={chapter} read={read} markRead={markRead} unmarkRead={unmarkRead} />
      ) : (
        <Cover read={read} />
      )}
    </Page>
  );
}
