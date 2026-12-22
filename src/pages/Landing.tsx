// The public landing page: a centred hero, how it works (four icon cards),
// who it's for, what's included and one call to action.
//
// Honesty: the only figures are real ledgers from the backend, labelled
// Live; without a backend the table is simply not shown.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, BadgeCheck, BarChart3, Eye, GitCompare, Terminal, Users, BookOpen, Bot, Code2, Database, FileBarChart, Github, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildApiUrl, BACKEND_CONFIGURED } from "@/config/api";
import { REGISTRY_EXPLORER_URL } from "@/config/registry";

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
  { icon: Activity, color: "blue", title: "Read every ledger", body: "Transactions, operations, fees and contract calls, stored as each ledger closes." },
  { icon: BarChart3, color: "purple", title: "Turn it into charts", body: "Ask in SQL, start from a template, or open any contract and see who uses it." },
  { icon: GitCompare, color: "orange", title: "Match your own data", body: "Connect your API or database. Every day that doesn't line up is flagged." },
  { icon: ShieldCheck, color: "green", title: "Publish proof", body: "Export a signed report and record its fingerprint where anyone can verify it." },
];

/** Real, recent ledgers from the backend. Hidden when there are none. */
function LiveLedgers({ ledgers }: { ledgers: Ledger[] }) {
  const rows = ledgers.slice(-5).reverse();
  return (
    <figure className="glass mx-auto mt-16 w-full max-w-xl rounded-[1.25rem] p-4 text-left">
      <figcaption className="mb-3 flex items-center gap-2 px-2 text-small text-muted-foreground">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(var(--green))] opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[hsl(var(--green))]" />
        </span>
        Live: the latest ledgers BlocRA stored
      </figcaption>
      <table className="num w-full text-small">
        <thead className="text-muted-foreground">
          <tr>
            <th className="px-2 pb-2 text-left font-medium">Ledger</th>
            <th className="px-2 pb-2 text-right font-medium">Transactions</th>
            <th className="px-2 pb-2 text-right font-medium">Operations</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.n} className="border-t border-border/60">
              <td className="px-2 py-2">{l.n.toLocaleString()}</td>
              <td className="px-2 py-2 text-right">{l.txs.toLocaleString()}</td>
              <td className="px-2 py-2 text-right">{Number.isFinite(l.ops) ? l.ops.toLocaleString() : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/* ---------- Page ---------- */

const FOR = [
  { icon: Users, color: "blue", title: "Projects and teams", body: "Show grant reviewers and investors what your contract actually did this quarter, beside what your backend reports." },
  { icon: Eye, color: "green", title: "Reviewers and investors", body: "Open a shared report, check its signature and its on-chain fingerprint, and see exactly how much of the period it covers." },
  { icon: Terminal, color: "purple", title: "Developers", body: "Query on-chain data in SQL, build dashboards, and pull the same figures into your app with the SDK and REST API." },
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
  useEffect(() => {
    document.title = "BlocRA · Data you can verify";
  }, []);

  return (
    <div className="min-h-screen text-foreground">
      <div className="ambient" aria-hidden="true" />
      {/* Top bar */}
      <header className="glass-strong sticky top-0 z-40 border-x-0 border-t-0 border-b">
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

      {/* Hero */}
      <section aria-labelledby="hero" className="mx-auto max-w-4xl px-4 pb-20 pt-20 text-center sm:px-6 sm:pt-28">
        <h1 id="hero" className="font-display text-balance text-[2.75rem] font-bold leading-[1.05] tracking-[-0.035em] sm:text-[4.5rem]">
          Blockchain analytics
          <br className="hidden sm:block" />{" "}
          <span className="bg-gradient-to-r from-[hsl(var(--blue))] via-[hsl(var(--purple))] to-[hsl(var(--pink))] bg-clip-text text-transparent">you can prove.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-balance text-[1.1875rem] leading-relaxed text-muted-foreground">
          Query live on-chain data, line it up with your own numbers, and share signed reports that anyone can check.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link to="/auth?next=/app">
              Get started free <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/app/network">Explore without an account</Link>
          </Button>
        </div>
        {ledgers && <LiveLedgers ledgers={ledgers} />}
      </section>

      {/* How it works */}
      <section className="border-t" aria-labelledby="how">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="how" className="text-h1">How it works</h2>
          <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.title} className="glass glass-hover rounded-[var(--radius)] p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-[12px] shadow-sm" style={{ background: `hsl(var(--${s.color}))` }}>
                  <s.icon className="h-5 w-5 text-white" strokeWidth={2.25} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-h3">{s.title}</h3>
                <p className="mt-2 text-body text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Who it's for */}
      <section className="border-t" aria-labelledby="for">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 id="for" className="text-h1">Who it's for</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {FOR.map((f) => (
              <div key={f.title} className="glass glass-hover rounded-[var(--radius)] p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-[12px] shadow-sm" style={{ background: `hsl(var(--${f.color}))` }}>
                  <f.icon className="h-5 w-5 text-white" strokeWidth={2.25} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-h3">{f.title}</h3>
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
