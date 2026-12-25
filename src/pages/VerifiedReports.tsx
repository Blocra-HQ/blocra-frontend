// Every report published to the BlocRA report registry, read straight from
// the contract (newest first). Nothing here comes from the BlocRA backend.
//
// The registry client (and the contract SDK it needs) loads on demand, and
// every read has a time limit, so a slow or failing RPC ends in a clear
// error with a retry instead of an endless skeleton.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { DataTable, EmptyState, StatTile, type Column } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EXPLORER_BASE, REGISTRY_EXPLORER_URL, REGISTRY_NETWORK, REPORT_REGISTRY_ID } from "@/config/registry";
import type { PublishedReport } from "@/integrations/report-registry";
import { shortHash } from "@/components/proof/format";

const PAGE = 50;
const TIMEOUT_MS = 30_000;

type State =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; count: number; reports: PublishedReport[]; nextBefore: number };

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function withTimeout<T>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`no answer after ${ms / 1000} s`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/** Reports with ids below `before`, newest first. */
async function page(before: number) {
  const { listReports } = await import("@/integrations/report-registry");
  const start = Math.max(1, before - PAGE);
  const rows = before > 1 ? await withTimeout(listReports(start, before - start)) : [];
  return { rows: rows.reverse(), nextBefore: start };
}

function CopyHash({ hash }: { hash: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(hash).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })
      }
      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
      aria-label="Copy fingerprint"
      title="Copy fingerprint"
    >
      {done ? <Check className="h-3.5 w-3.5 text-sys-green" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** The report's subject: a contract or account links to the explorer. */
function Subject({ id }: { id: string }) {
  const kind = /^C[A-Z2-7]{55}$/.test(id) ? "contract" : /^G[A-Z2-7]{55}$/.test(id) ? "account" : null;
  const cls = "truncate font-mono text-[11px] text-muted-foreground";
  if (!kind) return <span className={cls} title={id}>{shortHash(id, 10, 6)}</span>;
  return (
    <a className={`${cls} hover:text-foreground hover:underline`} href={`${EXPLORER_BASE}/${kind}/${id}`} target="_blank" rel="noreferrer" title={id}>
      {shortHash(id, 10, 6)}
    </a>
  );
}

function Loading({ seconds }: { seconds: number }) {
  return (
    <div className="space-y-3" aria-busy="true" role="status">
      <div className="glass flex items-center gap-3 rounded-[18px] px-5 py-4 text-[14px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>
          Reading the report registry on {REGISTRY_NETWORK}
          {seconds >= 3 ? ` · ${seconds} s` : "…"}
        </span>
        {seconds >= 10 && <span className="hidden text-[12px] sm:inline">Slow connections take a little longer.</span>}
      </div>
      <div className="glass divide-y divide-border/60 rounded-[18px]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-4">
            <div className="h-3 w-6 animate-pulse rounded bg-foreground/[0.07]" />
            <div className="h-3 flex-1 animate-pulse rounded bg-foreground/[0.07]" />
            <div className="hidden h-3 w-32 animate-pulse rounded bg-foreground/[0.07] sm:block" />
            <div className="hidden h-3 w-24 animate-pulse rounded bg-foreground/[0.07] md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function VerifiedReports() {
  const [data, setData] = useState<State>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [more, setMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    let live = true;
    setData({ state: "loading" });
    setSeconds(0);
    const started = Date.now();
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    (async () => {
      try {
        const { reportCount } = await import("@/integrations/report-registry");
        const count = await withTimeout(reportCount());
        const { rows, nextBefore } = await page(count + 1);
        if (live) setData({ state: "ready", count, reports: rows, nextBefore });
      } catch (e) {
        if (live) setData({ state: "error", message: errText(e) });
      } finally {
        clearInterval(tick);
      }
    })();
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  const loadOlder = async () => {
    if (data.state !== "ready") return;
    setMore(true);
    setMoreError(null);
    try {
      const { rows, nextBefore } = await page(data.nextBefore);
      setData({ ...data, reports: [...data.reports, ...rows], nextBefore });
    } catch (e) {
      setMoreError(errText(e));
    } finally {
      setMore(false);
    }
  };

  const rows = useMemo(() => {
    if (data.state !== "ready") return [];
    const needle = q.trim().toLowerCase();
    return needle
      ? data.reports.filter((r) => [r.title, r.subject, r.author, r.reportHash, r.chain].some((f) => f.toLowerCase().includes(needle)))
      : data.reports;
  }, [data, q]);

  const columns: Column<PublishedReport>[] = [
    {
      key: "title",
      header: "Report",
      cell: (r) => (
        <span className="flex min-w-0 flex-col py-0.5">
          <span className={r.revoked ? "text-muted-foreground line-through" : "font-medium text-foreground"}>
            <span className="mr-1.5 tabular-nums text-muted-foreground">#{r.id}</span>
            {r.title}
          </span>
          {r.subject && <Subject id={r.subject} />}
        </span>
      ),
    },
    {
      key: "hash",
      header: "Fingerprint (sha256)",
      cell: (r) => (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Link to={`/verify?hash=${r.reportHash}`} className="font-mono text-[12px] text-link hover:underline" title={`Check ${r.reportHash}`}>
            {shortHash(r.reportHash, 8, 6)}
          </Link>
          <CopyHash hash={r.reportHash} />
        </span>
      ),
    },
    {
      key: "author",
      header: "Author",
      hideOnMobile: true,
      cell: (r) => (
        <a className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[12px] text-link hover:underline" href={`${EXPLORER_BASE}/account/${r.author}`} target="_blank" rel="noreferrer" title={r.author}>
          {shortHash(r.author)} <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      ),
    },
    { key: "date", header: "Published (UTC)", numeric: true, cell: (r) => <span className="whitespace-nowrap text-[13px]">{r.publishedAt.toISOString().slice(0, 16).replace("T", " ")}</span> },
    {
      key: "status",
      header: "Status",
      cell: (r) =>
        r.revoked ? (
          <span className="inline-flex items-center rounded-full bg-sys-orange/15 px-2 py-0.5 text-[12px] font-medium text-sys-orange">Revoked</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-sys-green/15 px-2 py-0.5 text-[12px] font-medium text-sys-green">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Active
          </span>
        ),
    },
  ];

  return (
    <Page title="Verified Reports" subtitle="Reports whose fingerprints are recorded on-chain">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-3xl text-[14px] text-muted-foreground">
          Each row is a report file whose sha256 fingerprint its author recorded in the BlocRA report registry. If a copy you were sent has the same
          fingerprint, it is unchanged since it was published.
        </p>
        <Button asChild size="sm" className="shrink-0 self-start sm:self-auto">
          <Link to="/verify">
            <ShieldCheck className="mr-1.5 h-4 w-4" /> Verify a file
          </Link>
        </Button>
      </div>

      {data.state === "loading" && <Loading seconds={seconds} />}

      {data.state === "error" && (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't read the registry"
          body={`The ${REGISTRY_NETWORK} RPC did not answer (${data.message}). The registry itself is unaffected; try again in a moment.`}
          action={
            <Button variant="outline" onClick={retry}>
              <RefreshCw className="mr-1.5 h-4 w-4" /> Try again
            </Button>
          }
        />
      )}

      {data.state === "ready" && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Reports published" value={data.count.toLocaleString()} source="onchain" sourceHref={REGISTRY_EXPLORER_URL} />
            <StatTile label="Authors (loaded)" value={new Set(data.reports.map((r) => r.author)).size.toLocaleString()} source="onchain" />
            <StatTile label="Revoked (loaded)" value={data.reports.filter((r) => r.revoked).length.toLocaleString()} source="onchain" />
          </div>

          {data.count === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No reports published yet"
              body="Generate a report, export it, and publish it from Reports or a Proof Report; it will appear here."
              action={
                <Button asChild variant="outline">
                  <Link to="/app/reports">Go to Reports</Link>
                </Button>
              }
            />
          ) : (
            <section className="glass overflow-hidden rounded-[18px]" aria-label="Published reports">
              <div className="flex flex-col gap-3 border-b border-border/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, contract, author or fingerprint" className="h-8 pl-8" aria-label="Filter reports" />
                </div>
                <div className="flex items-center gap-3">
                  <a
                    href={REGISTRY_EXPLORER_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"
                  >
                    Registry <span className="font-mono">{shortHash(REPORT_REGISTRY_ID)}</span> on {REGISTRY_NETWORK} <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={retry}
                    className="rounded-md p-1 text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                    aria-label="Reload from the registry"
                    title="Reload"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="px-2 sm:px-1">
                <DataTable
                  columns={columns}
                  rows={rows}
                  rowKey={(r) => String(r.id)}
                  empty={<p className="p-6 text-center text-body text-muted-foreground">{q ? "No loaded report matches that filter." : "No reports."}</p>}
                  caption="Published reports, newest first"
                />
              </div>
              {(data.nextBefore > 1 || moreError) && (
                <div className="flex flex-wrap items-center gap-3 border-t border-border/60 p-4">
                  {data.nextBefore > 1 && (
                    <Button size="sm" variant="outline" onClick={loadOlder} disabled={more}>
                      {more && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                      Load older ({(data.nextBefore - 1).toLocaleString()} more)
                    </Button>
                  )}
                  {moreError && <p className="text-[13px] text-sys-red">Couldn't load older reports: {moreError}</p>}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </Page>
  );
}
