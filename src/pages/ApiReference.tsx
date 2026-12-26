// /book/api: the REST API reference, its own page (the Book is separate).
// Every endpoint listed here exists in blocra-backend; public GET endpoints
// can be tried live against this site's backend.
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Loader2, Lock, Play, Terminal } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildApiUrl, BACKEND_CONFIGURED } from "@/config/api";
import { REPORT_REGISTRY_ID } from "@/config/registry";
import { cn } from "@/lib/utils";

type Method = "GET" | "POST" | "PUT" | "DELETE";

interface Param {
  name: string;
  where: "path" | "query" | "body";
  desc: string;
  example?: string;
}

interface Endpoint {
  id: string;
  method: Method;
  path: string;
  title: string;
  desc: string;
  auth?: boolean;
  params?: Param[];
  body?: string;
  /** Public GET that can be run from this page. */
  tryable?: boolean;
}

const PERIOD: Param[] = [
  { name: "range", where: "query", desc: "today, yesterday, all, or a span like 24h, 7d, 4w, 3m, 1y", example: "7d" },
  { name: "from / to", where: "query", desc: "A custom window: ISO dates or unix seconds (instead of range)" },
];

const GROUPS: { name: string; blurb: string; endpoints: Endpoint[] }[] = [
  {
    name: "Network",
    blurb: "Per-ledger figures BlocRA collects as the network closes ledgers.",
    endpoints: [
      { id: "health", method: "GET", path: "/api/health", title: "Health", desc: "Whether the API is up.", tryable: true },
      {
        id: "stats",
        method: "GET",
        path: "/api/dashboards/stats",
        title: "Latest ledger",
        desc: "Transactions, operations, fees, success rate and capacity for the most recent ledger.",
        tryable: true,
      },
      {
        id: "history",
        method: "GET",
        path: "/api/dashboards/history",
        title: "Recent ledgers",
        desc: "The same figures for the most recent stored ledgers, oldest first.",
        params: [
          { name: "limit", where: "query", desc: "How many ledgers (default 60)", example: "5" },
        ],
        tryable: true,
      },
    ],
  },
  {
    name: "Contracts",
    blurb: "What a smart contract exposes and how it is used, from stored ledgers.",
    endpoints: [
      {
        id: "interface",
        method: "GET",
        path: "/api/contracts/{id}/interface",
        title: "Interface",
        desc: "The contract's functions and events, read from its on-chain spec.",
        params: [{ name: "id", where: "path", desc: "Contract id (C…, 56 characters)" }],
        tryable: true,
      },
      {
        id: "calls",
        method: "GET",
        path: "/api/contracts/{id}/calls",
        title: "Calls",
        desc: "Recent invocations: function, caller, result and fee.",
        params: [{ name: "id", where: "path", desc: "Contract id" }, { name: "limit", where: "query", desc: "At most this many", example: "10" }, { name: "name", where: "query", desc: "Only this function" }, ...PERIOD],
        tryable: true,
      },
      {
        id: "events",
        method: "GET",
        path: "/api/contracts/{id}/events",
        title: "Events",
        desc: "Decoded contract events, newest first.",
        params: [{ name: "id", where: "path", desc: "Contract id" }, { name: "limit", where: "query", desc: "At most this many", example: "10" }, { name: "name", where: "query", desc: "Only this event" }, ...PERIOD],
        tryable: true,
      },
      {
        id: "activity",
        method: "GET",
        path: "/api/contracts/{id}/activity",
        title: "Activity over time",
        desc: "Calls, callers and failures per hour or per day.",
        params: [{ name: "id", where: "path", desc: "Contract id" }, ...PERIOD, { name: "interval", where: "query", desc: "hour or day", example: "day" }],
        tryable: true,
      },
    ],
  },
  {
    name: "Reports",
    blurb: "Traction reports, optionally signed so anyone can verify them.",
    endpoints: [
      {
        id: "subjects",
        method: "GET",
        path: "/api/reports/subjects",
        title: "Report subjects",
        desc: "The most active contracts or assets in a period, to pick a report subject from.",
        params: [{ name: "kind", where: "query", desc: "contract or asset", example: "contract" }, { name: "limit", where: "query", desc: "Default 20", example: "5" }, ...PERIOD],
        tryable: true,
      },
      {
        id: "traction",
        method: "GET",
        path: "/api/reports/traction",
        title: "Traction report",
        desc: "Active and returning accounts, calls, failures and volume for one contract or asset. With signed=true the report comes in an Ed25519-signed envelope.",
        params: [
          { name: "subject", where: "query", desc: "Contract id, or an asset as CODE:ISSUER" },
          ...PERIOD,
          { name: "signed", where: "query", desc: "true for a signed envelope", example: "true" },
          { name: "relayers", where: "query", desc: "Comma-separated accounts your project relays through (credited to users)" },
        ],
        tryable: true,
      },
      { id: "key", method: "GET", path: "/api/attestation/key", title: "Signing key", desc: "The public key BlocRA signs reports with.", tryable: true },
    ],
  },
  {
    name: "SQL",
    blurb: "Read-only SQL over stored ledgers. At most 1,000 rows and 10 seconds per query.",
    endpoints: [
      { id: "schema", method: "GET", path: "/api/query/schema", title: "Schema", desc: "Tables and columns you can query.", tryable: true },
      { id: "run", method: "POST", path: "/api/query/run", title: "Run a query", desc: "Runs one SELECT. Writes are refused by the database itself.", body: '{ "sql": "SELECT count(*) AS ledgers FROM blocks" }' },
    ],
  },
  {
    name: "Your account",
    blurb: "These use your signed-in browser session, so they work from the BlocRA app rather than a terminal. Scoped API keys for scripts arrive with projects.",
    endpoints: [
      { id: "profile", method: "GET", path: "/api/auth/profile", title: "Profile", desc: "The signed-in account.", auth: true },
      { id: "dash-list", method: "GET", path: "/api/dashboard-builder", title: "List dashboards", desc: "Dashboards you saved.", auth: true },
      { id: "dash-create", method: "POST", path: "/api/dashboard-builder", title: "Save a dashboard", desc: "Creates a dashboard from widgets.", auth: true },
      { id: "dash-replace", method: "PUT", path: "/api/dashboard-builder/{id}", title: "Update a dashboard", desc: "Replaces a dashboard's name and widgets.", auth: true },
      { id: "dash-delete", method: "DELETE", path: "/api/dashboard-builder/{id}", title: "Delete a dashboard", desc: "Removes it for good.", auth: true },
    ],
  },
];

const METHOD_STYLE: Record<Method, string> = {
  // Coloured fill and ring, text in the foreground colour, so every badge
  // passes AA contrast in both themes.
  GET: "bg-sys-blue/15 text-foreground ring-1 ring-inset ring-sys-blue/50",
  POST: "bg-sys-green/15 text-foreground ring-1 ring-inset ring-sys-green/50",
  PUT: "bg-sys-orange/15 text-foreground ring-1 ring-inset ring-sys-orange/50",
  DELETE: "bg-sys-red/15 text-foreground ring-1 ring-inset ring-sys-red/50",
};

// Absolute, so the curl examples run as pasted (the app itself calls
// its own origin, so buildApiUrl is relative).
const apiBase = () => {
  const base = buildApiUrl("").replace(/\/$/, "");
  return /^https?:/.test(base) ? base : `${window.location.origin}${base}`;
};

function exampleUrl(e: Endpoint, id: string) {
  const path = e.path.replace("{id}", id || "{id}").replace(/^\/api/, "");
  const qs = (e.params ?? [])
    .filter((p) => p.where === "query" && p.example)
    .map((p) => `${p.name}=${encodeURIComponent(p.example!)}`);
  if (e.id === "traction") qs.unshift(`subject=${encodeURIComponent(id)}`);
  return `${apiBase()}${path}${qs.length ? `?${qs.join("&")}` : ""}`;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1500)))}
      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      aria-label="Copy"
    >
      {done ? <Check className="h-3.5 w-3.5 text-sys-green" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function EndpointCard({ e, contractId }: { e: Endpoint; contractId: string }) {
  const [out, setOut] = useState<{ status: number; body: string; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const url = exampleUrl(e, e.path.includes("{id}") || e.id === "traction" ? contractId : "");
  // Account endpoints use the browser's signed-in session (an HttpOnly
  // cookie), so there is no token to paste; scoped API keys come with projects.
  const note = e.auth ? "# Uses your signed-in session in the browser. API keys arrive with projects.\n" : "";
  const curl =
    e.method === "GET"
      ? `${note}curl "${url}"`
      : `${note}curl -X ${e.method} "${url}"${e.body ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${e.body}'` : ""}`;

  const run = async () => {
    setBusy(true);
    const t0 = performance.now();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      const text = await res.text();
      let body = text;
      try {
        body = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* not JSON */
      }
      setOut({ status: res.status, body: body.length > 6000 ? `${body.slice(0, 6000)}\n…` : body, ms: Math.round(performance.now() - t0) });
    } catch (err) {
      setOut({ status: 0, body: err instanceof Error ? err.message : String(err), ms: Math.round(performance.now() - t0) });
    } finally {
      setBusy(false);
    }
  };

  const ok = out && out.status >= 200 && out.status < 300;
  return (
    <article id={e.id} className="glass scroll-mt-24 overflow-hidden rounded-[18px]">
      <div className="space-y-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("w-14 rounded-md py-0.5 text-center font-mono text-[11px] font-semibold", METHOD_STYLE[e.method])}>{e.method}</span>
          <code className="min-w-0 break-all font-mono text-[14px] text-foreground">{e.path}</code>
          {e.auth && (
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[11px] text-muted-foreground">
              <Lock className="h-3 w-3" /> Signed in
            </span>
          )}
        </div>
        <div>
          <h3 className="text-h3">{e.title}</h3>
          <p className="mt-0.5 text-body text-muted-foreground">{e.desc}</p>
        </div>
      </div>

      {e.params && e.params.length > 0 && (
        <div className="border-t border-border/60 px-4 py-3 sm:px-5">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Parameters</p>
          <dl className="divide-y divide-border/50">
            {e.params.map((p) => (
              <div key={p.name} className="grid gap-0.5 py-1.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-3">
                <dt className="font-mono text-small text-foreground">
                  {p.name} <span className="font-sans text-[11px] text-muted-foreground">{p.where}</span>
                </dt>
                <dd className="text-small text-muted-foreground">
                  {p.desc}
                  {p.example && <span className="ml-1.5 font-mono text-[11px] text-foreground/70">e.g. {p.example}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="space-y-3 border-t border-border/60 bg-foreground/[0.02] px-4 py-3 sm:px-5">
        <div className="relative rounded-xl bg-foreground/[0.05]">
          <div className="flex items-center justify-between border-b border-border/50 py-1 pl-3 pr-1">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Terminal className="h-3 w-3" aria-hidden="true" /> curl
            </span>
            <CopyButton text={curl} />
          </div>
          <pre tabIndex={0} aria-label="Example request" className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{curl}</pre>
        </div>

        {e.tryable && BACKEND_CONFIGURED && (
          <div className="space-y-2">
            <Button size="sm" onClick={run} disabled={busy}>
              {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />} Try it
            </Button>
            {out && (
              <div className="overflow-hidden rounded-xl border border-border/60">
                <p className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-1.5 text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-sys-green" : "bg-sys-red")} aria-hidden="true" />
                    <span className={ok ? "text-sys-green" : "text-sys-red"}>{out.status || "Network error"}</span>
                    <span className="text-muted-foreground">Response</span>
                  </span>
                  <span className="tabular-nums text-muted-foreground">{out.ms} ms</span>
                </p>
                <pre className="max-h-80 overflow-auto p-3 font-mono text-[12px] leading-relaxed">{out.body}</pre>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default function ApiReference() {
  // Examples start with BlocRA's report registry contract (a real deployed
  // contract); the most active contract BlocRA has seen is offered too.
  const [contractId, setContractId] = useState(REPORT_REGISTRY_ID);
  const [mostActive, setMostActive] = useState<{ id: string; label?: string } | null>(null);
  useEffect(() => {
    if (!BACKEND_CONFIGURED) return;
    fetch(buildApiUrl("reports/subjects?kind=contract&limit=1"), { signal: AbortSignal.timeout(10000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b?.subjects?.[0]?.id && setMostActive({ id: b.subjects[0].id, label: b.subjects[0].label }))
      .catch(() => undefined);
  }, []);
  const picks = [
    { id: REPORT_REGISTRY_ID, label: "Report registry" },
    ...(mostActive && mostActive.id !== REPORT_REGISTRY_ID ? [{ id: mostActive.id, label: "Most active" }] : []),
  ];
  const toc = useMemo(() => GROUPS.map((g) => ({ name: g.name, items: g.endpoints.map((e) => ({ id: e.id, title: e.title, method: e.method })) })), []);

  return (
    <Page title="API" subtitle="REST endpoints for everything BlocRA shows">
      <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Endpoints" className="hidden lg:block">
          <div className="sticky top-24 space-y-5">
            {toc.map((g) => (
              <div key={g.name}>
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.name}</p>
                {g.items.map((i) => (
                  <a key={i.id} href={`#${i.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1 text-small text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                    <span className={cn("w-11 rounded px-1 text-center font-mono text-[10px] font-semibold", METHOD_STYLE[i.method])}>{i.method}</span>
                    {i.title}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-10">
          <section className="space-y-4">
            <p className="max-w-2xl text-body text-muted-foreground">
              Every figure in BlocRA comes from these endpoints. Responses are JSON. Public endpoints need no key, so plain <code className="font-mono">curl</code> works. Account
              endpoints use your signed-in browser session; scoped API keys for scripts arrive with projects. A machine-readable description is at{" "}
              <a href={buildApiUrl("openapi.json")} className="font-mono text-link hover:underline">
                /api/openapi.json
              </a>
              .
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="glass min-w-0 rounded-[18px] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Base URL</p>
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-foreground/[0.05] py-1 pl-3 pr-1">
                  <code className="min-w-0 truncate font-mono text-[13px] text-foreground">{apiBase()}</code>
                  <CopyButton text={apiBase()} />
                </div>
              </div>
              <div className="glass min-w-0 rounded-[18px] p-4">
                <label htmlFor="example-contract" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Contract id used in examples
                </label>
                <Input
                  id="example-contract"
                  value={contractId}
                  onChange={(ev) => setContractId(ev.target.value.trim())}
                  placeholder="C… (56 characters)"
                  spellCheck={false}
                  className="mt-2 h-8 font-mono text-[12px]"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {picks.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setContractId(p.id)}
                      aria-pressed={contractId === p.id}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] transition-colors",
                        contractId === p.id ? "bg-sys-blue/15 font-medium text-foreground" : "bg-foreground/[0.05] text-muted-foreground hover:text-foreground",
                      )}
                      title={p.id}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {GROUPS.map((g) => (
            <section key={g.name} aria-labelledby={`g-${g.name}`} className="space-y-4">
              <div>
                <h2 id={`g-${g.name}`} className="text-h2">
                  {g.name}
                </h2>
                <p className="mt-1 text-body text-muted-foreground">{g.blurb}</p>
              </div>
              {g.endpoints.map((e) => (
                <EndpointCard key={e.id} e={e} contractId={contractId} />
              ))}
            </section>
          ))}
        </div>
      </div>
    </Page>
  );
}
