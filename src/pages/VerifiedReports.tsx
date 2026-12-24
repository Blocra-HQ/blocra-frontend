// Every report published to the BlocRA report registry, read straight from
// the contract (newest first). Nothing here comes from the BlocRA backend.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ExternalLink, Loader2, Search, ShieldCheck } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { DataTable, EmptyState, StatTile, type Column } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EXPLORER_BASE, REGISTRY_EXPLORER_URL, REGISTRY_NETWORK, REPORT_REGISTRY_ID } from "@/config/registry";
import type { PublishedReport } from "@/integrations/report-registry";
import { shortHash } from "@/components/proof/format";

const PAGE = 50;

type State =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; count: number; reports: PublishedReport[]; nextBefore: number };

export default function VerifiedReports() {
  const [data, setData] = useState<State>({ state: "loading" });
  const [more, setMore] = useState(false);
  const [q, setQ] = useState("");

  /** Reports with ids below `before`, newest first. */
  const page = useCallback(async (before: number) => {
    const { listReports } = await import("@/integrations/report-registry");
    const start = Math.max(1, before - PAGE);
    const rows = before > 1 ? await listReports(start, before - start) : [];
    return { rows: rows.reverse(), nextBefore: start };
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { reportCount } = await import("@/integrations/report-registry");
        const count = await reportCount();
        const { rows, nextBefore } = await page(count + 1);
        if (live) setData({ state: "ready", count, reports: rows, nextBefore });
      } catch (e) {
        if (live) setData({ state: "error", message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      live = false;
    };
  }, [page]);

  const loadOlder = async () => {
    if (data.state !== "ready") return;
    setMore(true);
    try {
      const { rows, nextBefore } = await page(data.nextBefore);
      setData({ ...data, reports: [...data.reports, ...rows], nextBefore });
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
    { key: "id", header: "#", numeric: true, cell: (r) => r.id },
    {
      key: "title",
      header: "Report",
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className={r.revoked ? "text-muted-foreground line-through" : undefined}>{r.title}</span>
          <span className="truncate font-mono text-[11px] text-muted-foreground" title={r.subject}>{shortHash(r.subject, 10, 6)}</span>
        </span>
      ),
    },
    {
      key: "author",
      header: "Author",
      hideOnMobile: true,
      cell: (r) => (
        <a className="font-mono text-link hover:underline" href={`${EXPLORER_BASE}/account/${r.author}`} target="_blank" rel="noreferrer" title={r.author}>
          {shortHash(r.author)}
        </a>
      ),
    },
    { key: "hash", header: "File sha256", numeric: true, hideOnMobile: true, cell: (r) => <span title={r.reportHash}>{shortHash(r.reportHash, 8, 6)}</span> },
    { key: "date", header: "Published (UTC)", numeric: true, cell: (r) => r.publishedAt.toISOString().slice(0, 16).replace("T", " ") },
    {
      key: "status",
      header: "Status",
      cell: (r) =>
        r.revoked ? (
          <span className="text-sys-orange">Revoked</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-verified">
            <ShieldCheck className="h-3.5 w-3.5" /> Active
          </span>
        ),
    },
  ];

  return (
    <Page title="Verified Reports" subtitle="Reports whose fingerprints are recorded on-chain">
      <p className="max-w-3xl text-[13px] text-muted-foreground">
        Each row is a report file whose sha256 its author recorded in the BlocRA report registry. To check a copy you were sent,
        drop it on <Link to="/verify" className="text-link underline underline-offset-2">Verify a report</Link>: if its hash matches a row
        here, the file is unchanged since it was published.
      </p>

      {data.state === "loading" && (
        <div className="space-y-3" aria-busy="true">
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" />)}
          </div>
          <div className="h-72 animate-pulse rounded-lg bg-foreground/[0.05]" />
        </div>
      )}

      {data.state === "error" && (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't read the registry"
          body={`The ${REGISTRY_NETWORK} RPC did not answer: ${data.message}`}
          action={<Button variant="outline" onClick={() => window.location.reload()}>Try again</Button>}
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
              action={<Button asChild variant="outline"><Link to="/app/reports">Go to Reports</Link></Button>}
            />
          ) : (
            <section className="glass space-y-3 rounded-lg p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, contract, author or hash" className="h-8 pl-8" aria-label="Filter reports" />
                </div>
                <a href={REGISTRY_EXPLORER_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                  Registry <span className="font-mono">{shortHash(REPORT_REGISTRY_ID)}</span> on {REGISTRY_NETWORK} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <DataTable
                columns={columns}
                rows={rows}
                rowKey={(r) => String(r.id)}
                empty={q ? "No loaded report matches that filter." : "No reports."}
                caption="Published reports, newest first"
              />
              {data.nextBefore > 1 && (
                <Button size="sm" variant="outline" onClick={loadOlder} disabled={more}>
                  {more && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Load older ({(data.nextBefore - 1).toLocaleString()} more)
                </Button>
              )}
            </section>
          )}
        </>
      )}
    </Page>
  );
}
