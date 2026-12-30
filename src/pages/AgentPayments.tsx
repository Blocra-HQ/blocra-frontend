// Payments made by AI agents (x402 and MPP), by facilitator, from the
// backend's daily snapshots. Every figure comes from /api/agent-payments/*.
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bot, ExternalLink } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { Page } from "@/components/layout/Page";
import { DataTable, EmptyState, StatTile, type Column } from "@/components/brand";
import { Donut, Plot, Visual } from "@/components/charts/Visual";
import { AREA, BAR, C, GRID, MARGIN, SERIES, X_TIME, Y_AXIS, compactNumber } from "@/lib/chartTheme";
import { apiClient, ApiError } from "@/lib/api";
import { EXPLORER_BASE } from "@/config/registry";
import { DASH, fmtValue, shortHash } from "@/components/proof/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface AgentSummary {
  window_days: number;
  payments: number;
  volume: number;
  /** e.g. "USDC". */
  volume_asset?: string;
  payers: number;
  payees: number;
  facilitators: number;
  payments_change_pct?: number | null;
  volume_change_pct?: number | null;
  last_snapshot?: string | null;
  network?: string;
  from_day?: string;
  to_day?: string;
  /** What the figures do and don't include. */
  notes?: string[];
  /** Payments that match an agent-payment pattern but can't be confirmed. */
  figures?: { mpp_channel_possible?: number; mpp_charge_possible?: number };
  coverage?: { ledgers_scanned: number; ledgers_in_range: number; first_ledger?: number | null; last_ledger?: number | null; first_day?: string | null };
}

export interface AgentDay {
  date: string;
  payments: number;
  volume: number;
  x402?: number;
  mpp?: number;
}

export interface Facilitator {
  name: string;
  address?: string | null;
  protocol: string;
  payments: number;
  volume: number;
  payers?: number;
}

export interface Snapshot {
  date: string;
  payments: number;
  volume: number;
  sha256: string;
  signature?: string | null;
  signer?: string | null;
  url?: string | null;
}

type Data = { summary: AgentSummary; daily: AgentDay[]; facilitators: Facilitator[]; snapshots: Snapshot[] };
type Load = { state: "loading" } | { state: "unavailable" } | { state: "error"; message: string } | { state: "ready"; data: Data };

const WINDOWS = [7, 30, 90] as const;
const day = (d: string) => d.slice(5, 10);

/** One sentence on possible (unconfirmed) MPP payments, or null when there are none. */
function possibleLine(s: AgentSummary): string | null {
  const ch = s.figures?.mpp_channel_possible ?? 0;
  const cg = s.figures?.mpp_charge_possible ?? 0;
  if (ch + cg === 0) return null;
  const parts = [
    ch ? `${ch.toLocaleString()} through payment-channel contracts that aren't a verified build` : "",
    cg ? `${cg.toLocaleString()} relayed transfers whose submitter isn't a listed facilitator` : "",
  ].filter(Boolean);
  return `Possible MPP payments, not confirmed: ${(ch + cg).toLocaleString()} (${parts.join("; ")}). They are left out of the figures above.`;
}

export default function AgentPayments() {
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(30);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoad((l) => (l.state === "ready" ? l : { state: "loading" }));
    // One automatic retry: on the free plan a busy or waking server can
    // answer 502/504 once and then succeed.
    const get = <T,>(path: string) =>
      apiClient.get<T>(path).catch(async (e) => {
        if (e instanceof ApiError && e.status < 500) throw e;
        await new Promise((r) => setTimeout(r, 2000));
        return apiClient.get<T>(path);
      });
    Promise.all([
      get<AgentSummary>(`/agent-payments/summary?days=${days}`),
      get<AgentDay[]>(`/agent-payments/daily?days=${days}`),
      get<Facilitator[]>(`/agent-payments/facilitators?days=${days}`),
      get<Snapshot[]>(`/agent-payments/snapshots?limit=30`),
    ])
      .then(([summary, daily, facilitators, snapshots]) => live && setLoad({ state: "ready", data: { summary, daily, facilitators, snapshots } }))
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 501 || e.status === 503)) setLoad({ state: "unavailable" });
        else setLoad({ state: "error", message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      live = false;
    };
  }, [days, attempt]);

  const windowPicker = (
    <div className="inline-flex rounded-md border border-border p-0.5" role="group" aria-label="Time window">
      {WINDOWS.map((w) => (
        <button
          key={w}
          type="button"
          onClick={() => setDays(w)}
          aria-pressed={days === w}
          className={cn("rounded px-2.5 py-1 text-[12px]", days === w ? "bg-foreground/[0.08] text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {w} days
        </button>
      ))}
    </div>
  );

  return (
    <Page title="Agent Payments" subtitle="Payments made by AI agents over x402 and MPP">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13px] text-muted-foreground">
          Payments settled through known agent-payment facilitators, counted from the ledger and frozen into a signed snapshot each day (UTC).
        </p>
        {windowPicker}
      </div>

      {load.state === "loading" && (
        <div className="space-y-4" aria-busy="true">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" />)}
          </div>
          <div className="h-72 animate-pulse rounded-lg bg-foreground/[0.05]" />
        </div>
      )}
      {load.state === "unavailable" && (
        <EmptyState icon={Bot} title="Agent payment tracking isn't running on this server" body="The backend has no agent-payments service enabled, so there is nothing to show yet." />
      )}
      {load.state === "error" && (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load agent payments"
          body={load.message}
          action={
            <Button variant="outline" size="sm" onClick={() => { setLoad({ state: "loading" }); setAttempt((a) => a + 1); }}>
              Try again
            </Button>
          }
        />
      )}
      {load.state === "ready" && <Body data={load.data} />}
    </Page>
  );
}

function Body({ data }: { data: Data }) {
  const { summary: s, daily, facilitators, snapshots } = data;
  const asset = s.volume_asset ?? "";
  const hasProtocols = daily.some((d) => d.x402 !== undefined || d.mpp !== undefined);
  const byProtocol = useMemo(() => {
    const m = new Map<string, number>();
    facilitators.forEach((f) => m.set(f.protocol, (m.get(f.protocol) ?? 0) + f.payments));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [facilitators]);
  const maxVol = Math.max(1, ...facilitators.map((f) => f.volume));
  const possible = possibleLine(s);

  if (s.payments === 0 && daily.length === 0) {
    return (
      <EmptyState
        icon={Bot}
        title="No agent payments in this window"
        body={
          <>
            {s.coverage && s.coverage.ledgers_scanned > 0
              ? `Checked ${s.coverage.ledgers_scanned.toLocaleString()} ledgers${s.coverage.first_ledger && s.coverage.last_ledger ? ` (${s.coverage.first_ledger.toLocaleString()} to ${s.coverage.last_ledger.toLocaleString()})` : ""}${s.coverage.first_day ? ` since ${s.coverage.first_day}` : ""}; none held a confirmed agent payment. The scanner reads new ledgers every minute.`
              : "The scanner hasn't read any ledgers in this window yet. It starts within a minute of the server starting; refresh shortly."}{" "}
            {s.last_snapshot
              ? `Last signed snapshot: ${s.last_snapshot}. Try a longer window.`
              : "Each finished UTC day gets a signed snapshot; the first is written after 00:00 UTC."}
            {possible && <span className="mt-3 block font-medium text-foreground">{possible}</span>}
            {s.notes?.length ? (
              <span className="mt-3 block space-y-1 text-left text-[12px]">
                {s.notes.map((n) => <span key={n} className="block">• {n}</span>)}
              </span>
            ) : null}
          </>
        }
      />
    );
  }

  const fcols: Column<Facilitator>[] = [
    {
      key: "name",
      header: "Facilitator",
      cell: (f) => (
        <span className="flex flex-col">
          <span>{f.name}</span>
          {f.address && (
            <a className="font-mono text-[11px] text-muted-foreground hover:text-primary" href={`${EXPLORER_BASE}/account/${f.address}`} target="_blank" rel="noreferrer">
              {shortHash(f.address)}
            </a>
          )}
        </span>
      ),
    },
    { key: "protocol", header: "Protocol", cell: (f) => f.protocol },
    { key: "payments", header: "Payments", numeric: true, cell: (f) => f.payments.toLocaleString() },
    {
      key: "volume",
      header: `Volume${asset ? ` (${asset})` : ""}`,
      numeric: true,
      cell: (f) => (
        <span className="flex items-center justify-end gap-2">
          <span className="hidden h-1.5 w-20 rounded-[1px] bg-foreground/[0.06] sm:block">
            <span className="block h-full rounded-[1px]" style={{ width: `${(f.volume / maxVol) * 100}%`, background: C.blue }} />
          </span>
          {fmtValue(f.volume, "currency")}
        </span>
      ),
    },
    { key: "payers", header: "Payers", numeric: true, hideOnMobile: true, cell: (f) => (f.payers ?? DASH).toLocaleString() },
  ];
  const scols: Column<Snapshot>[] = [
    { key: "date", header: "Day (UTC)", numeric: true, cell: (r) => r.date },
    { key: "payments", header: "Payments", numeric: true, cell: (r) => r.payments.toLocaleString() },
    { key: "volume", header: "Volume", numeric: true, cell: (r) => fmtValue(r.volume, "currency") },
    { key: "sha", header: "sha256", numeric: true, hideOnMobile: true, cell: (r) => <span title={r.sha256}>{shortHash(r.sha256, 8, 6)}</span> },
    { key: "sig", header: "Signed", cell: (r) => (r.signature ? <span className="text-verified">Yes</span> : <span className="text-muted-foreground">No</span>) },
    {
      key: "file",
      header: "",
      cell: (r) =>
        r.url ? (
          <a className="inline-flex items-center gap-1 text-link hover:underline" href={r.url} target="_blank" rel="noreferrer">
            JSON <ExternalLink className="h-3 w-3" />
          </a>
        ) : null,
    },
  ];

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Payments" value={s.payments.toLocaleString()} source="onchain" change={s.payments_change_pct == null ? null : { pct: s.payments_change_pct, label: `vs previous ${s.window_days} days` }} />
        <StatTile label="Volume" value={compactNumber(s.volume)} unit={asset || undefined} source="onchain" change={s.volume_change_pct == null ? null : { pct: s.volume_change_pct, label: `vs previous ${s.window_days} days` }} />
        <StatTile label="Paying agents" value={s.payers.toLocaleString()} hint={`${s.payees.toLocaleString()} services paid`} source="onchain" />
        <StatTile label="Facilitators" value={s.facilitators.toLocaleString()} hint={s.last_snapshot ? `Last snapshot ${s.last_snapshot}` : undefined} source="onchain" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Visual title="Payments per day" description={hasProtocols ? "By protocol, UTC days" : "UTC days"} className="lg:col-span-2">
          {hasProtocols && (
            <div className="mb-2 flex gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px]" style={{ background: SERIES[0] }} />x402</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px]" style={{ background: SERIES[1] }} />MPP</span>
            </div>
          )}
          <Plot height={240} ready={daily.length > 0} empty="No days in this window">
            <BarChart data={daily} margin={MARGIN}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="date" tickFormatter={day} {...X_TIME} />
              <YAxis {...Y_AXIS} />
              <Tooltip />
              {hasProtocols ? (
                <>
                  <Bar {...BAR} dataKey="x402" name="x402" stackId="p" fill={SERIES[0]} radius={[0, 0, 0, 0]} />
                  <Bar {...BAR} dataKey="mpp" name="MPP" stackId="p" fill={SERIES[1]} />
                </>
              ) : (
                <Bar {...BAR} dataKey="payments" name="Payments" fill={C.blue} />
              )}
            </BarChart>
          </Plot>
        </Visual>
        <Visual title="By protocol" description="Share of payments">
          <Donut stacked height={150} data={byProtocol.map(([name, value], i) => ({ name, value, color: SERIES[i % SERIES.length] }))} empty="No facilitator data" />
        </Visual>
      </div>

      <Visual title="Volume per day" description={asset ? `${asset}, UTC days` : "UTC days"}>
        <Plot height={200} ready={daily.length > 0} empty="No days in this window">
          <AreaChart data={daily} margin={MARGIN}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="date" tickFormatter={day} {...X_TIME} />
            <YAxis {...Y_AXIS} />
            <Tooltip formatter={(v: number) => fmtValue(v, "currency", asset || undefined)} />
            <Area {...AREA} dataKey="volume" name="Volume" stroke={C.blue} fill={C.blue} />
          </AreaChart>
        </Plot>
      </Visual>

      {(s.notes?.length || s.coverage || possible) && (
        <Visual title="What these figures count" description={s.from_day && s.to_day ? `${s.from_day} – ${s.to_day} (UTC)${s.network ? ` · ${s.network}` : ""}` : undefined}>
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted-foreground">
            {s.coverage && s.coverage.ledgers_in_range > 0 && (
              <li>
                Ledgers read: {s.coverage.ledgers_scanned.toLocaleString()} of {s.coverage.ledgers_in_range.toLocaleString()} in range
                {s.coverage.first_ledger && s.coverage.last_ledger ? ` (${s.coverage.first_ledger.toLocaleString()}–${s.coverage.last_ledger.toLocaleString()})` : ""}.
              </li>
            )}
            {possible && <li className="text-foreground">{possible}</li>}
            {s.notes?.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </Visual>
      )}

      <Visual title="Facilitators" description="Ranked by volume in this window">
        <DataTable columns={fcols} rows={facilitators} rowKey={(f) => `${f.name}-${f.address ?? f.protocol}`} empty="No facilitators seen in this window." caption="Facilitators" />
      </Visual>

      <Visual title="Daily snapshots" description="Each day's totals, hashed and signed by BlocRA">
        <DataTable columns={scols} rows={snapshots} rowKey={(r) => r.date} empty="No snapshots yet." caption="Daily snapshots" />
      </Visual>
    </>
  );
}
