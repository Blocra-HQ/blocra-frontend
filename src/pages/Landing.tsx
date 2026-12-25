// The public landing page. Restraint over decoration: one accent colour for
// actions, grey line icons, no coloured tiles, no card grids. The hero shows
// the product itself: a live panel of real ledgers.
//
// Honesty: the only figures are real ledgers from the backend, labelled
// Live; without a backend the table is simply not shown.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, BookOpen, Bot, Code2, Database, FileBarChart, Github, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildApiUrl, BACKEND_CONFIGURED } from "@/config/api";
import { REGISTRY_EXPLORER_URL } from "@/config/registry";
import { useScrolled } from "@/hooks/useScrolled";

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

const STEPS = [
  { title: "Read every ledger", body: "Transactions, operations, fees and contract calls are stored as each ledger closes." },
  { title: "Ask questions", body: "Write SQL, start from a template, or open any contract to see who uses it and how." },
  { title: "Match your own data", body: "Connect your API or database. Days that don't line up are flagged, not hidden." },
  { title: "Publish proof", body: "Export a signed report and record its fingerprint where anyone can check it." },
];

const FOR = [
  { title: "Teams", body: "Show reviewers and investors what your contract actually did this quarter, beside what your backend reports." },
  { title: "Reviewers", body: "Open a shared report, check its signature and fingerprint, and see how much of the period it covers." },
  { title: "Developers", body: "Query on-chain data in SQL, build dashboards, and pull the same figures into your app with the API." },
];

const INCLUDED = [
  { icon: FileBarChart, title: "Proof Reports", body: "Quarterly or custom periods, reconciled with your own data, signed, exportable as PDF." },
  { icon: BadgeCheck, title: "Verified Reports", body: "A public list of reports whose fingerprints are recorded on-chain." },
  { icon: Bot, title: "Agent Payments", body: "Payments made by AI agents, from signed daily snapshots." },
  { icon: Database, title: "Query and build", body: "SQL over stored ledgers, a dashboard builder and a shared library." },
  { icon: Code2, title: "SDK and API", body: "Typed client, scoped API keys and an OpenAPI description." },
  { icon: BookOpen, title: "The Book", body: "Short chapters, from the first query to publishing a report." },
];

/** A small area chart of transactions per ledger (real data). */
function TxChart({ ledgers }: { ledgers: Ledger[] }) {
  const W = 560;
  const H = 120;
  const vals = ledgers.map((l) => l.txs);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const x = (i: number) => (i / (vals.length - 1)) * W;
  const y = (v: number) => H - 6 - ((v - min) / (max - min || 1)) * (H - 16);
  const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-28 w-full" aria-hidden="true">
      <defs>
        <linearGradient id="lp-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="hsl(var(--blue))" stopOpacity="0.28" />
          <stop offset="1" stopColor="hsl(var(--blue))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#lp-fill)" />
      <path d={line} fill="none" stroke="hsl(var(--blue))" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** The product, live: real ledgers from the backend. Hidden when there are none. */
function LivePanel({ ledgers }: { ledgers: Ledger[] }) {
  const rows = ledgers.slice(-5).reverse();
  const total = ledgers.reduce((s, l) => s + l.txs, 0);
  return (
    <figure className="glass mx-auto mt-16 w-full max-w-3xl overflow-hidden rounded-xl text-left shadow-2xl shadow-black/40">
      <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
        <p className="text-small font-medium">Network, right now</p>
        <figcaption className="flex items-center gap-2 text-small text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-sys-green" /> Live from BlocRA's collector
        </figcaption>
      </div>
      <div className="grid gap-0 md:grid-cols-[1.3fr_1fr]">
        <div className="border-b border-border/70 p-5 md:border-b-0 md:border-r">
          <p className="text-small text-muted-foreground">Transactions, last {ledgers.length} ledgers</p>
          <p className="mt-1 text-[1.75rem] font-semibold tracking-tight tabular-nums">{total.toLocaleString()}</p>
          <TxChart ledgers={ledgers} />
        </div>
        <table className="num w-full self-start text-small">
          <thead className="text-muted-foreground">
            <tr>
              <th className="px-4 pb-2 pt-4 text-left font-normal">Ledger</th>
              <th className="px-4 pb-2 pt-4 text-right font-normal">Txs</th>
              <th className="px-4 pb-2 pt-4 text-right font-normal">Ops</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.n} className="border-t border-border/50">
                <td className="px-4 py-2">{l.n.toLocaleString()}</td>
                <td className="px-4 py-2 text-right">{l.txs.toLocaleString()}</td>
                <td className="px-4 py-2 text-right text-muted-foreground">{Number.isFinite(l.ops) ? l.ops.toLocaleString() : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export default function Landing() {
  const scrolled = useScrolled();
  const ledgers = useRecentLedgers();

  useEffect(() => {
    document.title = "BlocRA · Data you can verify";
  }, []);

  return (
    <div className="min-h-screen text-foreground">
      <div className="ambient ambient-vivid" aria-hidden="true"><div className="ambient-b" /></div>

      <header data-scrolled={scrolled} className="glass-strong header-fade sticky top-0 z-40 border-x-0 border-t-0 border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="BlocRA home">
            <img src="/mark.svg" alt="" className="h-6 w-6" />
            <span className="text-[17px] font-semibold tracking-tight text-foreground">BlocRA</span>
          </Link>
          <nav className="flex items-center gap-1 text-[14px]" aria-label="Site">
            <Link to="/verified" className="hidden rounded-md px-3 py-2 text-muted-foreground transition-colors hover:text-foreground sm:block">Verified Reports</Link>
            <Link to="/book" className="hidden rounded-md px-3 py-2 text-muted-foreground transition-colors hover:text-foreground sm:block">The Book</Link>
            <Link to="/auth?next=/app" className="rounded-md px-3 py-2 text-muted-foreground transition-colors hover:text-foreground">Sign in</Link>
            <Button asChild size="sm" className="ml-1">
              <Link to="/app">Open app</Link>
            </Button>
          </nav>
        </div>
      </header>

      <section aria-labelledby="hero" className="mx-auto max-w-5xl px-4 pb-24 pt-20 text-center sm:px-6 sm:pt-28">
        <h1 id="hero" className="font-display text-balance text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[4rem]">
          Blockchain analytics
          <br className="hidden sm:block" /> <span className="text-[hsl(var(--blue))]">you can prove.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-balance text-[1.125rem] leading-relaxed text-muted-foreground">
          Query live on-chain data, line it up with your own numbers, and share signed reports that anyone can check.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <Button asChild size="lg" className="w-full max-w-[16rem] sm:w-auto">
            <Link to="/app">
              Explore the app <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="w-full max-w-[16rem] sm:w-auto">
            <Link to="/book">Read the Book</Link>
          </Button>
        </div>
        <p className="mt-3 text-small text-muted-foreground">No account needed to explore.</p>
        {ledgers && <LivePanel ledgers={ledgers} />}
      </section>

      <section className="border-t border-border/60" aria-labelledby="how">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="how" className="text-[1.75rem] font-semibold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t border-border pt-5">
                <p className="num text-small text-muted-foreground">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="mt-2 text-[17px] font-semibold">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-border/60" aria-labelledby="for">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="for" className="text-[1.75rem] font-semibold tracking-tight">Built for</h2>
          <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-3">
            {FOR.map((f) => (
              <div key={f.title}>
                <h3 className="text-[17px] font-semibold">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border/60" aria-labelledby="included">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="included" className="text-[1.75rem] font-semibold tracking-tight">What's included</h2>
          <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {INCLUDED.map((f) => (
              <li key={f.title} className="flex gap-3.5">
                <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h3 className="text-[15px] font-semibold">{f.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-border/60" aria-labelledby="cta">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-20 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="cta" className="text-[1.75rem] font-semibold tracking-tight">Start with your own contract.</h2>
            <p className="mt-2 max-w-lg text-[15px] text-muted-foreground">Free while in beta. Exploring, analysing contracts, queries and traction reports never need an account; sign in when you want to save projects and Proof Reports.</p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
            <Button asChild size="lg">
              <Link to="/app/contracts">
                Analyse a contract <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Link to="/auth?next=/app" className="px-3 py-2 text-[15px] text-muted-foreground hover:text-foreground">or sign in</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-small text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>BlocRA · Data you can verify</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href={REGISTRY_EXPLORER_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
              <ShieldCheck className="h-3.5 w-3.5" /> Report registry
            </a>
            <a href="https://github.com/Blocra-HQ" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
              <Github className="h-3.5 w-3.5" /> GitHub
            </a>
            <Link to="/book" className="hover:text-foreground">The Book</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link to="/terms" className="hover:text-foreground">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
