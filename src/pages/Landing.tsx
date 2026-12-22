// The public landing page (DESIGN.md §9): a four-chapter scroll story, then
// who it's for, what's included and one call to action.
//
// Honesty: chapters 1 and 2 use real Stellar mainnet ledgers from the
// backend when it is reachable (and say so). Without a backend they show
// abstract rows with no figures. Chapters 3 and 4 depict the reconciliation
// and seal and are labelled "Illustration".
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, BookOpen, Bot, Code2, Database, FileBarChart, Github, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildApiUrl, BACKEND_CONFIGURED } from "@/config/api";
import { REGISTRY_EXPLORER_URL } from "@/config/registry";
import { cn } from "@/lib/utils";

interface Ledger {
  n: number;
  txs: number;
  ops: number;
  at: number;
}

function useRecentLedgers() {
  const [rows, setRows] = useState<Ledger[] | null>(null);
  useEffect(() => {
    if (!BACKEND_CONFIGURED) return;
    let stop = false;
    fetch(buildApiUrl("dashboards/history?chain=stellar&limit=60"), { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((body) => {
        if (stop) return;
        const pts = (body?.points ?? []) as Array<{ block_number: number; block_info?: { timestamp?: number }; stats?: { total_transactions?: number; operations?: number } }>;
        const out = pts
          .map((p) => ({ n: Number(p.block_number), txs: Number(p.stats?.total_transactions ?? NaN), ops: Number(p.stats?.operations ?? NaN), at: Number(p.block_info?.timestamp ?? 0) }))
          .filter((l) => Number.isFinite(l.n) && Number.isFinite(l.txs));
        setRows(out.length >= 8 ? out : null);
      })
      .catch(() => !stop && setRows(null));
    return () => {
      stop = true;
    };
  }, []);
  return rows;
}

const CHAPTERS = [
  { title: "Every ledger, as it closes.", lead: "Every ledger,", accent: "as it closes.", grad: "from-sys-blue to-sys-cyan", body: "BlocRA reads each ledger as the network closes it: transactions, operations, fees and smart contract calls, credited to the account that authorised them." },
  { title: "Turned into charts you can read.", lead: "Turned into", accent: "charts you can read.", grad: "from-sys-purple to-sys-pink", body: "Ask in SQL, pick a template, or open a contract. Figures carry their unit, their source and how much of the period BlocRA actually holds." },
  { title: "Laid beside what your backend says.", lead: "Laid beside", accent: "what your backend says.", grad: "from-sys-orange to-sys-red", body: "Connect your own API or database. BlocRA lines the two up day by day and shows every mismatch, so nobody has to take a number on trust." },
  { title: "Sealed with an on-chain fingerprint.", lead: "Sealed with an", accent: "on-chain fingerprint.", grad: "from-sys-green to-sys-mint", body: "Export a Proof Report. BlocRA signs it, and you can record its fingerprint in an on-chain registry, where anyone can verify it." },
];

/* ---------- The visual: one SVG, four states ---------- */

function StoryVisual({ stage, ledgers }: { stage: number; ledgers: Ledger[] | null }) {
  const live = !!ledgers;
  const W = 520;
  const H = 340;
  const series = useMemo(() => {
    const vals = ledgers ? ledgers.map((l) => l.txs) : Array.from({ length: 40 }, (_, i) => 50 + 20 * Math.sin(i / 4) + 10 * Math.sin(i / 1.7));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const x = (i: number) => 24 + (i / (vals.length - 1)) * (W - 48);
    const y = (v: number) => 260 - ((v - min) / Math.max(1, max - min)) * 170;
    const d = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    // Illustration only: a second series that tracks the first, with two days off.
    const off = new Set([Math.floor(vals.length * 0.35), Math.floor(vals.length * 0.72)]);
    const d2 = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${(y(v) + (off.has(i) ? 34 : 6)).toFixed(1)}`).join(" ");
    const marks = [...off].map((i) => ({ x: x(i), y1: y(vals[i]), y2: y(vals[i]) + 34 }));
    return { d, d2, marks };
  }, [ledgers]);

  const rows = (ledgers ?? []).slice(-6).reverse();
  const caption =
    stage <= 1
      ? live
        ? "Live · the last ledgers BlocRA stored"
        : "Illustration · connect a backend to see live ledgers"
      : "Illustration · how a reconciliation and seal look";

  return (
    <figure className="w-full">
      <div className="relative overflow-hidden rounded-[var(--radius)] border bg-card">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${CHAPTERS[stage].title} ${caption}`}>
          {/* gridlines */}
          {[110, 170, 230].map((y) => (
            <line key={y} x1="24" x2={W - 24} y1={y} y2={y} stroke="hsl(var(--chart-grid))" strokeOpacity="0.6" />
          ))}

          {/* Chapter 1: ledger rows */}
          <g className="story-layer" style={{ opacity: stage === 0 ? 1 : 0, transform: stage === 0 ? "none" : "translateY(-12px)" }}>
            <rect x="0" y="0" width={W} height={H} fill="hsl(var(--card))" />
            <g className="fill-muted-foreground" fontSize="11" fontFamily="SF Mono, ui-monospace, JetBrains Mono, monospace">
              <text x="28" y="40">LEDGER</text>
              <text x="220" y="40">TXS</text>
              <text x="300" y="40">OPS</text>
            </g>
            {(rows.length ? rows : Array.from({ length: 6 }, () => null)).map((r, i) => (
              <g key={i} style={{ transitionDelay: `${i * 60}ms` }} className="story-layer">
                <rect x="16" y={56 + i * 44} width={W - 32} height="36" rx="6" fill="hsl(var(--muted))" fillOpacity={i === 0 ? 0.9 : 0.45} />
                {r ? (
                  <text x="28" y={79 + i * 44} fontSize="14" fontFamily="SF Mono, ui-monospace, JetBrains Mono, monospace" className="fill-foreground">
                    {r.n.toLocaleString().padEnd(16, " ")}
                    <tspan x="220">{String(r.txs).padStart(5, " ")}</tspan>
                    <tspan x="300">{Number.isFinite(r.ops) ? String(r.ops).padStart(5, " ") : "    —"}</tspan>
                  </text>
                ) : (
                  <>
                    <rect x="28" y={68 + i * 44} width="120" height="12" rx="3" fill="hsl(var(--border))" />
                    <rect x="220" y={68 + i * 44} width="40" height="12" rx="3" fill="hsl(var(--border))" />
                    <rect x="300" y={68 + i * 44} width="40" height="12" rx="3" fill="hsl(var(--border))" />
                  </>
                )}
                {i === 0 && <circle cx={W - 36} cy={74} r="4" fill="hsl(var(--chart-1))" />}
              </g>
            ))}
          </g>

          {/* Chapter 2+: the chart */}
          <path
            d={series.d}
            fill="none"
            stroke="hsl(var(--chart-1))"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            pathLength={1}
            className="story-draw"
            style={{ strokeDasharray: 1, strokeDashoffset: stage >= 1 ? 0 : 1, opacity: stage >= 1 ? 1 : 0 }}
          />

          {/* Chapter 3: a second series and the mismatches */}
          <path
            d={series.d2}
            fill="none"
            stroke="hsl(var(--chart-2))"
            strokeWidth="2"
            strokeDasharray="4 4"
            className="story-layer"
            style={{ opacity: stage >= 2 ? 1 : 0, transform: stage >= 2 ? "none" : "translateY(16px)" }}
          />
          {series.marks.map((m, i) => (
            <g key={i} className="story-layer" style={{ opacity: stage >= 2 ? 1 : 0, transitionDelay: `${300 + i * 120}ms` }}>
              <line x1={m.x} x2={m.x} y1={m.y1} y2={m.y2} stroke="hsl(var(--danger))" strokeWidth="2" />
              <circle cx={m.x} cy={m.y2} r="5" fill="hsl(var(--danger))" />
            </g>
          ))}
          <g className="story-layer" style={{ opacity: stage === 2 ? 1 : 0 }}>
            <rect x={W - 172} y="24" width="148" height="30" rx="6" fill="hsl(var(--danger) / 0.12)" stroke="hsl(var(--danger) / 0.5)" />
            <text x={W - 160} y="44" fontSize="12" className="fill-danger" fontFamily="-apple-system, Inter, sans-serif">
              2 days don't match
            </text>
          </g>

          {/* Chapter 4: the seal */}
          <g className="story-layer" style={{ opacity: stage === 3 ? 1 : 0, transform: stage === 3 ? "scale(1)" : "scale(1.08)", transformOrigin: `${W - 92}px 92px` }}>
            <circle cx={W - 92} cy="92" r="56" fill="hsl(var(--card))" stroke="hsl(var(--verified))" strokeWidth="2" />
            <circle cx={W - 92} cy="92" r="46" fill="none" stroke="hsl(var(--verified) / 0.4)" strokeDasharray="3 4" />
            <path d={`M${W - 112},92 l13,13 l27,-28`} fill="none" stroke="hsl(var(--verified))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <text x={W - 92} y="168" textAnchor="middle" fontSize="12" className="fill-verified" fontFamily="-apple-system, Inter, sans-serif" fontWeight="600">
              Verified on-chain
            </text>
          </g>
        </svg>
      </div>
      <figcaption className="mt-2 flex items-center gap-2 text-small text-muted-foreground">
        <span className={cn("h-1.5 w-1.5 rounded-full", stage <= 1 && live ? "bg-chart-1" : "bg-muted-foreground/50")} />
        {caption}
      </figcaption>
    </figure>
  );
}

/* ---------- Page ---------- */

const FOR = [
  { color: "blue", title: "Projects and teams", body: "Show grant reviewers and investors what your contract actually did this quarter, beside what your backend reports." },
  { color: "green", title: "Reviewers and investors", body: "Open a shared report, check its signature and its on-chain fingerprint, and see exactly how much of the period it covers." },
  { color: "purple", title: "Developers", body: "Query on-chain data in SQL, build dashboards, and pull the same figures into your app with the SDK and REST API." },
];

const INCLUDED = [
  { icon: FileBarChart, title: "Proof Reports", body: "Quarterly or custom periods, reconciled with your own data, signed, exportable as PDF." , color: "indigo" },
  { icon: BadgeCheck, title: "Verified Reports", body: "A public list of reports whose fingerprints are recorded on-chain." , color: "green" },
  { icon: Bot, title: "Agent Payments", body: "Payments made by AI agents, from signed daily snapshots." , color: "purple" },
  { icon: Database, title: "Query and build", body: "SQL over stored ledgers, a dashboard builder and a shared library." , color: "pink" },
  { icon: Code2, title: "SDK and API", body: "Typed TypeScript client, scoped API keys and an OpenAPI description." , color: "orange" },
  { icon: BookOpen, title: "The Book", body: "Twenty short chapters, from the first query to publishing a report." , color: "blue" },
];

export default function Landing() {
  const ledgers = useRecentLedgers();
  const [stage, setStage] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setStage(Number((e.target as HTMLElement).dataset.stage));
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document.title = "BlocRA · Data you can verify";
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="BlocRA home">
            <img src="/logo.svg" alt="" className="h-7 w-7" />
            <span className="font-semibold tracking-tight">BlocRA</span>
          </Link>
          <nav className="flex items-center gap-1 text-body" aria-label="Site">
            <Link to="/verified" className="hidden rounded-md px-3 py-2 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Verified Reports
            </Link>
            <Link to="/book" className="hidden rounded-md px-3 py-2 text-muted-foreground transition-colors hover:text-foreground sm:block">
              The Book
            </Link>
            <Link to="/app/network" className="rounded-md px-3 py-2 text-muted-foreground transition-colors hover:text-foreground">
              Open app
            </Link>
            <Button asChild size="sm" className="ml-1">
              <Link to="/auth?next=/app">Sign in</Link>
            </Button>
          </nav>
        </div>
      </header>

      {/* The story */}
      <section aria-label="How BlocRA works" className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16">
          <div>
            {CHAPTERS.map((c, i) => (
              <article
                key={c.title}
                ref={(el) => (refs.current[i] = el)}
                data-stage={i}
                className={cn("flex flex-col justify-center py-16 lg:min-h-[88vh] lg:py-0", i === 0 && "pt-14 lg:pt-0")}
              >
                <p className="num mb-4 text-small text-muted-foreground">0{i + 1} / 04</p>
                {i === 0 ? (
                  <h1 className="font-display text-balance text-[2.75rem] font-bold leading-[1.04] tracking-[-0.035em] sm:text-display">
                    {c.lead} <span className={cn("bg-gradient-to-r bg-clip-text text-transparent", c.grad)}>{c.accent}</span>
                  </h1>
                ) : (
                  <h2 className="font-display text-balance text-[2.25rem] font-bold leading-[1.06] tracking-[-0.03em] sm:text-[3.25rem]">
                    {c.lead} <span className={cn("bg-gradient-to-r bg-clip-text text-transparent", c.grad)}>{c.accent}</span>
                  </h2>
                )}
                <p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-muted-foreground">{c.body}</p>
                {i === 0 && (
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Button asChild size="lg">
                      <Link to="/auth?next=/app">
                        Sign in with Google or GitHub <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                    <Button asChild size="lg" variant="outline">
                      <Link to="/app/network">Explore without an account</Link>
                    </Button>
                  </div>
                )}
                {/* Phones and tablets: each chapter carries its own visual. */}
                <div className="mt-8 lg:hidden">
                  <StoryVisual stage={i} ledgers={ledgers} />
                </div>
              </article>
            ))}
          </div>
          {/* Desktop: one sticky visual that changes with the chapter. */}
          <div className="hidden lg:block">
            <div className="sticky top-[calc(50vh-200px)] py-6">
              <StoryVisual stage={stage} ledgers={ledgers} />
            </div>
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="border-t" aria-labelledby="for">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="for" className="text-h1">Who it's for</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {FOR.map((f) => (
              <div key={f.title} className="rounded-[var(--radius)] border border-border/60 bg-card p-6 transition-transform duration-300 hover:-translate-y-1">
                <h3 className="text-h3" style={{ color: `hsl(var(--${f.color}))` }}>{f.title}</h3>
                <p className="mt-2 text-body text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What's included */}
      <section className="border-t" aria-labelledby="included">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="included" className="text-h1">What's included</h2>
          <ul className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {INCLUDED.map((f) => (
              <li key={f.title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] shadow-sm" style={{ background: `hsl(var(--${f.color}))` }}>
                  <f.icon className="h-5 w-5 text-white" strokeWidth={2.25} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-h3">{f.title}</h3>
                  <p className="mt-1 text-body text-muted-foreground">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Call to action */}
      <section className="border-t" aria-labelledby="cta">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-20 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="cta" className="text-h1">Start with your own contract.</h2>
            <p className="mt-2 max-w-lg text-body text-muted-foreground">Free while in beta. Browsing and querying never need an account; projects and reports do.</p>
          </div>
          <Button asChild size="lg">
            <Link to="/auth?next=/app">
              Sign in with Google or GitHub <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-small text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>BlocRA · Data you can verify</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href={REGISTRY_EXPLORER_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
              <ShieldCheck className="h-3.5 w-3.5" /> Report registry
            </a>
            <a href="https://github.com/Blocra-HQ" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
              <Github className="h-3.5 w-3.5" /> GitHub
            </a>
            <Link to="/book" className="hover:text-foreground">
              The Book
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
