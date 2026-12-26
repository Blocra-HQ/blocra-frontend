// A Proof Report: what the backend generated, signed and (optionally)
// published, drawn as-is. /app/proof/:id for the owner, /r/:token for anyone
// with a share link. The page adds no figures of its own.
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, Download, FileJson, FileText, Image as ImageIcon, Link2, Loader2, Mail, ShieldCheck, Upload } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { ReportCover, EmptyState } from "@/components/brand";
import { Visual } from "@/components/charts/Visual";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChartSpecView } from "@/components/proof/ChartSpecView";
import { Reconciliation } from "@/components/proof/Reconciliation";
import { fmtValue, shortHash } from "@/components/proof/format";
import { apiClient, ApiError } from "@/lib/api";
import { exportElementAsPng, exportFileName } from "@/lib/exportImage";
import { EXPLORER_BASE } from "@/config/registry";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import type { ChartSpec, ProofReport as Report, ShareLink } from "@/types/proofReport";

type Load = { state: "loading" } | { state: "error"; message: string; status?: number } | { state: "ready"; report: Report };

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The JSON download: the signed envelope `{report_json, attestation}`, which
 * `blocra verify` and /verify check. Its sha256 is what gets published to the
 * registry, so the downloaded file and the on-chain hash always match.
 * Null for an unsigned report (nothing verifiable to download).
 */
function reportBlob(report: Report): Blob | null {
  if (!report.signed) return null;
  return new Blob([JSON.stringify(report.signed, null, 2)], { type: "application/json" });
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function chartsOf(s: Report["sections"][number]): ChartSpec[] {
  return [...(s.chart ? [s.chart] : []), ...(s.charts ?? [])];
}

/**
 * The cover bar: days BlocRA holds out of the days in the period (both from
 * the backend). coverage.pct is completeness inside the collected span, which
 * reads as "full" even when only one day is held, so it is not used here.
 */
function coverageOfPeriod(r: Report): number | null | undefined {
  const { days_collected: held, days_in_period: total } = r.coverage;
  if (typeof held === "number" && typeof total === "number" && total > 0) return (held / total) * 100;
  return r.coverage.pct;
}

/** Wide charts (series, tables, heatmaps) take the full row. */
const WIDE = new Set(["line", "area", "bar", "stacked_bar", "comparison", "small_multiples", "heatmap", "table", "waterfall"]);

export default function ProofReport() {
  const { id, token } = useParams();
  const shared = Boolean(token);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const docRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setLoad({ state: "loading" });
    const url = shared ? `/proof-reports/shared/${encodeURIComponent(token!)}` : `/proof-reports/${encodeURIComponent(id!)}`;
    apiClient
      .get<Report>(url)
      .then((report) => live && setLoad({ state: "ready", report }))
      .catch((e) => live && setLoad({ state: "error", message: errText(e), status: e instanceof ApiError ? e.status : undefined }));
    return () => {
      live = false;
    };
  }, [id, token, shared]);

  if (load.state === "loading") {
    return (
      <Page title="Proof Report">
        <div className="space-y-4" aria-busy="true">
          <div className="h-64 animate-pulse rounded-lg bg-foreground/[0.05]" />
          <div className="h-48 animate-pulse rounded-lg bg-foreground/[0.05]" />
        </div>
      </Page>
    );
  }
  if (load.state === "error") {
    const notFound = load.status === 404 || load.status === 410;
    return (
      <Page title="Proof Report">
        <EmptyState
          icon={AlertTriangle}
          title={notFound ? (shared ? "This link has expired or was revoked" : "Report not found") : load.status === 401 || load.status === 403 ? "You can't open this report" : "Couldn't load the report"}
          body={notFound ? "Ask the project owner for a new link." : load.message}
          action={
            <Button asChild variant="outline">
              <Link to={shared ? "/verified" : "/app/reports"}>{shared ? "Browse verified reports" : "Back to Reports"}</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  const r = load.report;
  const fileBase = `${r.project.name} ${r.period.label} Proof Report`;
  return (
    <Page title="Proof Report" subtitle={`${r.project.name} · ${r.period.label}`}>
      {!shared && <Actions report={r} docRef={docRef} fileBase={fileBase} />}

      <div ref={docRef} className="flex flex-col gap-4 sm:gap-6">
        {r.demo && (
          <p className="rounded-md border border-sys-orange/40 bg-sys-orange/[0.06] px-3 py-2 text-[12px] text-sys-orange">
            Demo report: built from testnet activity of the BlocRA demo merchant, not a real business.
          </p>
        )}
        <ReportCover
          project={r.project.name}
          subject={r.subject?.label ?? "Project"}
          period={`${r.period.label} · ${r.period.from} – ${r.period.to} (UTC)`}
          headlines={r.cover.headlines.map((h) => ({
            label: h.label,
            value: h.value === null ? null : fmtValue(h.value, h.format, h.unit),
            source: h.source,
            change: h.change_pct === null || h.change_pct === undefined ? null : { pct: h.change_pct, upIsGood: h.up_is_good, label: h.change_label },
          }))}
          published={r.publication ? { txHash: r.publication.tx_hash, href: `${EXPLORER_BASE}/tx/${r.publication.tx_hash}` } : null}
          signed={!!r.attestation}
          ownerVerified={r.cover.owner_verified}
          // Nothing on-chain connected: coverage of ledgers doesn't apply, so no amber bar.
          coveragePct={r.project.subjects?.length === 0 ? undefined : coverageOfPeriod(r)}
          coverageCaption={r.coverage.caption}
          coverageShowPct={!r.coverage.caption}
          logo={r.project.logo_url ? <img src={r.project.logo_url} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" /> : undefined}
        />

        {r.sections.filter((s) => !(s.id === "reconciliation" && r.reconciliation)).map((s) => {
          const charts = chartsOf(s);
          // Narrow charts pair up; one left without a partner takes the full row.
          let narrowRun = 0;
          const full = charts.map((c, i) => {
            if (WIDE.has(c.kind)) {
              narrowRun = 0;
              return true;
            }
            narrowRun += 1;
            const nextNarrow = i + 1 < charts.length && !WIDE.has(charts[i + 1].kind);
            return narrowRun % 2 === 1 && !nextNarrow;
          });
          return (
            <section key={s.id} className="space-y-3" aria-labelledby={`sec-${s.id}`}>
              <h2 id={`sec-${s.id}`} className="text-[15px] font-semibold">{s.title}</h2>
              {s.narrative && <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">{s.narrative}</p>}
              {charts.length > 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {charts.map((c, i) => (
                    <Visual key={`${s.id}-${i}`} title={c.title} description={c.description} className={full[i] ? "lg:col-span-2" : undefined}>
                      <ChartSpecView spec={c} />
                      {c.note && <p className="mt-2 text-[11px] text-muted-foreground">{c.note}</p>}
                    </Visual>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {r.reconciliation && (
          <section className="space-y-3" aria-labelledby="sec-recon">
            <h2 id="sec-recon" className="text-[15px] font-semibold">Reconciliation</h2>
            <Reconciliation recon={r.reconciliation} />
          </section>
        )}

        <section className="grid gap-4 lg:grid-cols-2" aria-label="Methodology and coverage">
          <Visual title="Methodology" description={r.methodology.method_version ? `Method ${r.methodology.method_version}` : undefined}>
            <dl className="space-y-3 text-[13px]">
              {([
                ["Counted", r.methodology.counted],
                ["Excluded", r.methodology.excluded],
                ["Unknown", r.methodology.unknown],
                ["Notes", r.methodology.notes ?? []],
              ] as const).map(([label, items]) =>
                items.length ? (
                  <div key={label}>
                    <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
                    <dd>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {items.map((t) => <li key={t}>{t}</li>)}
                      </ul>
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
          </Visual>
          <Visual title="Coverage and signature">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-muted-foreground">Ledgers</dt>
              <dd className="tabular-nums">
                {r.coverage.from_ledger && r.coverage.to_ledger ? `${r.coverage.from_ledger.toLocaleString()} – ${r.coverage.to_ledger.toLocaleString()}` : "–"}
                {r.coverage.pct !== null && r.coverage.pct !== undefined && ` (${r.coverage.pct.toFixed(r.coverage.pct === 100 ? 0 : 2)}%)`}
              </dd>
              {r.coverage.gaps && r.coverage.gaps.length > 0 && (
                <>
                  <dt className="text-muted-foreground">Gaps</dt>
                  <dd className="tabular-nums">{r.coverage.gaps.map((g) => `${g.from_ledger.toLocaleString()}–${g.to_ledger.toLocaleString()}`).join(", ")}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Generated</dt>
              <dd className="tabular-nums">{r.generated_at.replace("T", " ").slice(0, 19)} UTC</dd>
              {r.attestation ? (
                <>
                  <dt className="text-muted-foreground">Signed by</dt>
                  <dd className="break-all font-mono text-[12px]">{r.attestation.signer}</dd>
                  <dt className="text-muted-foreground">Payload sha256</dt>
                  <dd className="break-all font-mono text-[12px]">{r.attestation.payload_sha256}</dd>
                  <dt className="text-muted-foreground">Signature</dt>
                  <dd className="break-all font-mono text-[12px]">{shortHash(r.attestation.signature, 16, 8)}</dd>
                </>
              ) : (
                <>
                  <dt className="text-muted-foreground">Signature</dt>
                  <dd className="text-muted-foreground">Not signed (the server has no signing key set)</dd>
                </>
              )}
              {r.publication && (
                <>
                  <dt className="text-muted-foreground">Registry</dt>
                  <dd>
                    <a className="inline-flex items-center gap-1 text-link hover:underline" href={`${EXPLORER_BASE}/tx/${r.publication.tx_hash}`} target="_blank" rel="noreferrer">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {r.publication.registry_id ? `Report #${r.publication.registry_id} · ` : ""}
                      <span className="font-mono">{shortHash(r.publication.tx_hash)}</span>
                    </a>
                  </dd>
                </>
              )}
            </dl>
          </Visual>
        </section>
      </div>
    </Page>
  );
}

function Actions({ report, docRef, fileBase }: { report: Report; docRef: React.RefObject<HTMLDivElement | null>; fileBase: string }) {
  const { address, connectWallet } = useStellarWallet();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: React.ReactNode } | null>(null);
  const [share, setShare] = useState<ShareLink | null>(null);
  const [email, setEmail] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      const t = errText(e);
      setMsg({ kind: "err", text: /freighter|wallet|not installed|not connected/i.test(t) ? `${t} — install and unlock the Varial extension, then try again.` : t });
    } finally {
      setBusy(null);
    }
  };

  const png = () => run("png", async () => {
    if (docRef.current) await exportElementAsPng(docRef.current, exportFileName(fileBase, "png"));
  });
  const json = () => run("json", async () => {
    const blob = reportBlob(report);
    if (!blob) throw new Error("This report is unsigned, so there is no signed file to download.");
    download(blob, exportFileName(fileBase, "json"));
  });
  const pdf = () => run("pdf", async () => window.print());
  const makeShare = () => run("share", async () => {
    const link = await apiClient.post<ShareLink>(`/proof-reports/${encodeURIComponent(report.id)}/share`, { expires_in_days: 30 });
    setShare(link);
    await navigator.clipboard?.writeText(link.url).catch(() => undefined);
    setMsg({ kind: "ok", text: "Share link created and copied. It expires in 30 days." });
  });
  const revokeShare = () => run("revoke", async () => {
    await apiClient.request(`/proof-reports/${encodeURIComponent(report.id)}/share`, { method: "DELETE" });
    setShare(null);
    setMsg({ kind: "ok", text: "Share link revoked." });
  });
  const sendEmail = () => run("email", async () => {
    await apiClient.post(`/proof-reports/${encodeURIComponent(report.id)}/email`, { to: email.trim() });
    setMsg({ kind: "ok", text: `Sent to ${email.trim()}.` });
    setEmailOpen(false);
  });
  const publish = () => run("publish", async () => {
    const { publishReport } = await import("@/integrations/report-registry");
    const file = reportBlob(report);
    if (!file) throw new Error("Only a signed report can be published.");
    const author = address || (await connectWallet());
    const res = await publishReport({
      author,
      file,
      title: `${report.project.name} ${report.period.label}`.slice(0, 120),
      chain: "stellar",
      subject: (report.subject?.id ?? String(report.project.id)).slice(0, 128),
    });
    await apiClient
      .post(`/proof-reports/${encodeURIComponent(report.id)}/publication`, { tx_hash: res.txHash, registry_id: res.id, author, network: report.network ?? "testnet" })
      .catch(() => undefined);
    setMsg({
      kind: "ok",
      text: (
        <>
          Published as report #{res.id}.{" "}
          <a className="underline" href={`${EXPLORER_BASE}/tx/${res.txHash}`} target="_blank" rel="noreferrer">View transaction</a>. Anyone can check the JSON file at /verify.
        </>
      ),
    });
  });

  const btn = (key: string, label: string, Icon: React.ElementType, onClick: () => void, disabled = false) => (
    <Button size="sm" variant="outline" onClick={onClick} disabled={busy !== null || disabled}>
      {busy === key ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Icon className="mr-1.5 h-3.5 w-3.5" />}
      {label}
    </Button>
  );

  return (
    <div className="space-y-2 print:hidden">
      <div className="flex flex-wrap gap-2">
        {btn("pdf", "PDF", FileText, pdf)}
        {btn("png", "PNG", ImageIcon, png)}
        {btn("json", "Signed JSON", FileJson, json, !report.signed)}
        {share ? btn("revoke", "Revoke link", Link2, revokeShare) : btn("share", "Share link", Link2, makeShare)}
        {btn("email-open", "Email", Mail, () => setEmailOpen((o) => !o))}
        {!report.publication && btn("publish", "Publish on-chain", Upload, publish, !report.signed)}
      </div>
      {share && (
        <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          <Download className="h-3.5 w-3.5" />
          <a className="break-all text-link hover:underline" href={share.url} target="_blank" rel="noreferrer">{share.url}</a>
        </p>
      )}
      {emailOpen && (
        <form
          className="flex max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            sendEmail();
          }}
        >
          <Input type="email" required placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Recipient email" className="h-8" />
          <Button size="sm" type="submit" disabled={busy !== null || !email.trim()}>
            {busy === "email" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Send"}
          </Button>
        </form>
      )}
      {!report.publication && !report.signed && (
        <p className="text-[12px] text-muted-foreground">Publishing needs a signed report; this server has no signing key set.</p>
      )}
      {msg && <p className={msg.kind === "err" ? "text-[12px] text-destructive" : "text-[12px] text-sys-green"}>{msg.text}</p>}
    </div>
  );
}
