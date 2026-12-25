// Stellar traction reports: pick a contract or asset, fetch the report BlocRA
// signs, render it as a printable document, export it and publish the
// exported file's hash to the BlocRA report registry on Stellar.
//
// Exports match the CLI byte for byte (renderer vendored from blocra-cli in
// src/lib/blocra): the .md is `blocra report`'s Markdown with the signed
// envelope embedded, the .json is the envelope; both pass `blocra verify`.
// The PDF is a rendering for people and says so.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Bot, Download, FileBarChart, Loader2, Mail, Printer, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Page, PageTip } from "@/components/layout/Page";
import { usePreferences } from "@/contexts/PreferencesContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TractionReportDocument } from "@/components/reports/TractionReportDocument";
import { ReportFlow, type FlowStep } from "@/components/reports/ReportFlow";
import {
  type ReportPeriod,
  PRESETS,
  isCustom,
  periodError,
  periodFromSearch,
  periodLabel,
  periodParams,
  samePeriod,
} from "@/lib/reportPeriod";
import { TractionReportService, type FetchedReport } from "@/services/TractionReportService";
import { AIService } from "@/services/AIService";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { findReport, publishReport, sha256, toHex, type PublishedReport } from "@/integrations/report-registry";
import { EXPLORER_URL, STELLAR_NETWORK } from "@/integrations/stellar-network";
import { type ReportSubject, fmtInt, reportTitle } from "@/lib/tractionReport";
import { contractUse } from "@/lib/contractKind";
import { loadLogo, reportToPdf } from "@/lib/tractionReportPdf";
import { cliFileBase, envelopeJson, unsignedMarkdown, verifiableMarkdown } from "@/lib/blocra/files";

type Kind = "contract" | "asset";
type Format = "md" | "pdf" | "json";

interface ExportedFile {
  format: Format;
  name: string;
  blob: Blob;
  hash: string;
  registry: { state: "checking" } | { state: "found"; report: PublishedReport } | { state: "missing" } | { state: "error"; message: string };
}

// PDF first: it is what most people want to download or send.
const FORMATS: Format[] = ["pdf", "md", "json"];
const SIGNED_LABEL: Record<Format, string> = { md: "Verifiable report (.md)", json: "Signed data (.json)", pdf: "Download PDF" };
const UNSIGNED_LABEL: Record<Format, string> = { md: "Markdown (unsigned)", json: "JSON (unsigned)", pdf: "PDF (unsigned)" };
const ACCOUNT_RE = /^G[A-Z2-7]{55}$/;
/** Comma/space-separated G... accounts, like the CLI's repeated --relayer. */
const parseRelayers = (text: string) => text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
const kindOf = (id: string): Kind => (/^C[A-Z2-7]{55}$/.test(id.trim()) ? "contract" : "asset");
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const initialSubject = params.get("subject") ?? "";
  const [kind, setKind] = useState<Kind>(
    (params.get("kind") as Kind) || (initialSubject ? kindOf(initialSubject) : "contract"),
  );
  const { prefs } = usePreferences();
  const [period, setPeriod] = useState<ReportPeriod>(() =>
    params.has("range") || params.has("from") || params.has("days") ? periodFromSearch(params) : { range: prefs.defaultReportRange },
  );
  const periodKey = JSON.stringify(periodParams(period));
  // Custom dates being edited, applied with the "Apply" button.
  const [customOpen, setCustomOpen] = useState(isCustom(period));
  const [draft, setDraft] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return isCustom(period) ? { from: period.from, to: period.to } : { from: today, to: today };
  });
  const draftError = periodError(draft);
  const [subjectId, setSubjectId] = useState(initialSubject);
  const [relayersText, setRelayersText] = useState(params.get("relayers") ?? "");
  const [showRelayers, setShowRelayers] = useState(!!params.get("relayers"));

  const [subjects, setSubjects] = useState<ReportSubject[]>([]);
  const [subjectsState, setSubjectsState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  const [fetched, setFetched] = useState<FetchedReport | null>(null);
  const report = fetched?.report ?? null;
  const envelope = fetched?.envelope ?? null;
  const FORMAT_LABEL = envelope || !report ? SIGNED_LABEL : UNSIGNED_LABEL;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiState, setAiState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const { user } = useAuth();
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailState, setEmailState] = useState<{ sending: boolean; done: string | null; error: string | null }>({ sending: false, done: null, error: null });

  // Exported files are generated once per report state; the same Blob is
  // downloaded, hashed and published.
  const [files, setFiles] = useState<Partial<Record<Format, ExportedFile>>>({});
  const [lastFormat, setLastFormat] = useState<Format | null>(null);
  const [exporting, setExporting] = useState<Format | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{ id: number; hash: string; txHash: string; format: Format } | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const { address, connectWallet, isConnecting } = useStellarWallet();

  useEffect(() => {
    let cancelled = false;
    setSubjectsState({ loading: true, error: null });
    TractionReportService.subjects(kind, period, 20)
      .then((s) => !cancelled && (setSubjects(s), setSubjectsState({ loading: false, error: null })))
      .catch((e) => !cancelled && (setSubjects([]), setSubjectsState({ loading: false, error: errText(e) })));
    return () => {
      cancelled = true;
    };
    // periodKey stands for period.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, periodKey]);

  // The AI summary only appears on screen and in the PDF; the signed .md/.json
  // never change.
  const resetPdf = () => {
    setFiles(({ pdf: _pdf, ...rest }) => rest);
    if (lastFormat === "pdf") {
      setLastFormat(null);
      setPublishResult(null);
    }
  };

  const resetExports = () => {
    setFiles({});
    setLastFormat(null);
    setPublishResult(null);
    setPublishError(null);
  };

  const generate = useCallback(
    async (id: string, p: ReportPeriod, relayerText: string) => {
      const subject = id.trim();
      if (!subject) return;
      // Declared relayers apply to contract calls only (as with the CLI).
      const relayers = kindOf(subject) === "contract" ? parseRelayers(relayerText) : [];
      const badRelayer = relayers.find((a) => !ACCOUNT_RE.test(a));
      if (badRelayer) {
        setError(`"${badRelayer}" is not a valid account id (G…, 56 characters).`);
        return;
      }
      setLoading(true);
      setError(null);
      setFetched(null);
      setAiSummary(null);
      setAiState({ loading: false, error: null });
      resetExports();
      setParams(
        { subject, ...periodParams(p), kind: kindOf(subject), ...(relayers.length ? { relayers: relayers.join(",") } : {}) },
        { replace: true },
      );
      try {
        setFetched(await TractionReportService.traction(subject, p, { relayers }));
      } catch (e) {
        setError(errText(e));
      } finally {
        setLoading(false);
      }
    },
    [setParams],
  );

  // ?subject=&range= (or &from=&to=, or the older &days=) opens straight into a report.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || !initialSubject) return;
    autoRan.current = true;
    generate(initialSubject, period, relayersText);
  }, [initialSubject, period, relayersText, generate]);

  const choosePeriod = (p: ReportPeriod) => {
    setPeriod(p);
    // A report already on screen follows the new period.
    if (report && subjectId.trim()) generate(subjectId, p, relayersText);
  };

  const buildFile = async (format: Format): Promise<ExportedFile> => {
    if (!report) throw new Error("Generate a report first");
    const cached = files[format];
    if (cached) return cached;
    // .md and .json are exactly what `blocra report` writes for this envelope.
    const blob =
      format === "md"
        ? new Blob([envelope ? verifiableMarkdown(envelope) : unsignedMarkdown(report)], { type: "text/markdown;charset=utf-8" })
        : format === "json"
          ? new Blob([envelope ? envelopeJson(envelope) : JSON.stringify(report, null, 2) + "\n"], { type: "application/json" })
          : reportToPdf(report, { aiSummary }, await loadLogo(), envelope?.attestation ?? null);
    const hash = toHex(await sha256(blob));
    return { format, name: `${cliFileBase(report)}${envelope ? "" : "-unsigned"}.${format}`, blob, hash, registry: { state: "checking" } };
  };

  const exportFile = async (format: Format) => {
    setExporting(format);
    try {
      const file = await buildFile(format);
      setFiles((f) => ({ ...f, [format]: file }));
      setLastFormat(format);
      download(file.blob, file.name);
      if (file.registry.state === "checking") {
        findReport(file.blob)
          .then(({ report: found }) => (found ? ({ state: "found", report: found } as const) : ({ state: "missing" } as const)))
          .catch((e) => ({ state: "error", message: errText(e) }) as const)
          .then((registry) => setFiles((f) => (f[format]?.hash === file.hash ? { ...f, [format]: { ...f[format]!, registry } } : f)));
      }
    } catch (e) {
      setError(`Could not export ${FORMAT_LABEL[format]}: ${errText(e)}`);
    } finally {
      setExporting(null);
    }
  };

  const publish = async () => {
    const file = lastFormat ? files[lastFormat] : undefined;
    if (!report || !file) return;
    setPublishing(true);
    setPublishError(null);
    try {
      const author = address || (await connectWallet());
      const result = await publishReport({
        author,
        file: file.blob,
        title: reportTitle(report),
        chain: "stellar",
        subject: report.subject.id,
      });
      setPublishResult({ ...result, format: file.format });
      findReport(file.blob)
        .then(({ report: found }) =>
          setFiles((f) => (found && f[file.format] ? { ...f, [file.format]: { ...f[file.format]!, registry: { state: "found", report: found } } } : f)),
        )
        .catch(() => undefined);
    } catch (e) {
      const msg = errText(e);
      setPublishError(
        /freighter|wallet|not installed|not connected/i.test(msg)
          ? `${msg} — install and unlock the Varial extension, then try again.`
          : msg,
      );
    } finally {
      setPublishing(false);
    }
  };

  const addAiSummary = async () => {
    if (!report) return;
    setAiState({ loading: true, error: null });
    try {
      const { report: text } = await AIService.report({
        contractName: report.subject.label,
        contractAddress: report.subject.id,
        chain: `Stellar ${report.network}`,
        stats: report,
      });
      setAiSummary(text);
      resetPdf();
      setAiState({ loading: false, error: null });
    } catch (e) {
      setAiState({ loading: false, error: `AI summary unavailable: ${errText(e)}` });
    }
  };

  const removeAiSummary = () => {
    setAiSummary(null);
    resetPdf();
  };

  const sendEmail = async () => {
    if (!report) return;
    setEmailState({ sending: true, done: null, error: null });
    try {
      const file = await buildFile("pdf");
      setFiles((f) => ({ ...f, pdf: file }));
      const { sent_to } = await TractionReportService.emailPdf({ to: emailTo, pdf: file.blob, filename: file.name, title: report.subject.label });
      setEmailState({ sending: false, done: `Sent to ${sent_to.join(", ")}`, error: null });
    } catch (e) {
      setEmailState({ sending: false, done: null, error: errText(e) });
    }
  };

  const last = lastFormat ? files[lastFormat] : undefined;

  const att = envelope?.attestation ?? null;

  const verification = useMemo(() => {
    const reg = last?.registry;
    return (
      <div className="space-y-2">
        <p>
          <span className="font-semibold text-foreground">Verification.</span>{" "}
          {att ? (
            <>
              This report is signed by BlocRA (Ed25519 over the exact report data). Export the{" "}
              <span className="font-medium">verifiable report (.md)</span> or <span className="font-medium">signed data (.json)</span>{" "}
              and anyone can check it with <span className="font-mono">blocra verify &lt;file&gt;</span> or at{" "}
              <span className="font-mono">/verify-report</span>; editing any figure breaks verification. The PDF is a rendering for
              reading, not the verifiable artifact.
            </>
          ) : (
            <>Unsigned report: this server does not sign reports, so its exports cannot be verified.</>
          )}
        </p>
        {att && (
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-0.5" data-testid="attestation">
            <dt className="text-muted-foreground">Signed by</dt>
            <dd className="font-mono break-all">{att.signer} (BlocRA)</dd>
            <dt className="text-muted-foreground">Method</dt>
            <dd className="font-mono">{att.method_version}</dd>
            <dt className="text-muted-foreground">Report sha256</dt>
            <dd className="font-mono break-all" data-testid="payload-sha256">{att.payload_sha256}</dd>
            <dt className="text-muted-foreground">Signed at</dt>
            <dd>{att.signed_at}</dd>
          </dl>
        )}
        {last && reg && (
          <div className="space-y-0.5">
            <p>
              Last export: {FORMAT_LABEL[last.format]} <span className="font-mono">{last.name}</span>
            </p>
            <p className="font-mono break-all" data-testid="report-sha256">
              file sha256 {last.hash}
            </p>
            <p>
              Registry ({STELLAR_NETWORK}):{" "}
              {reg.state === "checking" && "checking…"}
              {reg.state === "missing" && "not published yet."}
              {reg.state === "error" && `lookup failed (${reg.message}).`}
              {reg.state === "found" && (
                <>
                  published as report #{reg.report.id} by <span className="font-mono">{reg.report.author.slice(0, 6)}…{reg.report.author.slice(-4)}</span> on{" "}
                  {reg.report.publishedAt.toISOString().slice(0, 10)}
                  {reg.report.revoked ? " (revoked)" : ""}.
                </>
              )}
            </p>
          </div>
        )}
      </div>
    );
  }, [last, att, FORMAT_LABEL]);

  const top = subjects[0];
  // Where the user is in build → download → publish → verify.
  const flowStep: FlowStep = !report ? "build" : !last ? "download" : publishResult ? "verify" : "publish";
  const maxAccounts = Math.max(1, ...subjects.map((s) => s.active_accounts));

  return (
    <Page title="Reports" subtitle="Verifiable traction reports">
      <PageTip id="reports" title="How to get a report">
        Pick Contract or Asset and a time frame, then click a project in the leaderboard or paste its id. The downloaded .md and .json are
        signed, so anyone can check them on the Verify page.
      </PageTip>
      <ReportFlow current={flowStep} />
      <div className="grid gap-6 lg:grid-cols-[24rem_minmax(0,1fr)] print:block">
        <Card className="print:hidden lg:sticky lg:top-20 lg:self-start">
          <CardHeader>
            <CardTitle className="text-[15px]">Build a report
            </CardTitle>
            <CardDescription>
              Usage of a smart contract or asset, computed and signed by BlocRA from mainnet ledgers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Subject</p>
              <div className="grid grid-cols-2 rounded-lg border p-0.5" role="group" aria-label="Subject kind">
                {(["contract", "asset"] as Kind[]).map((k) => (
                  <Button key={k} size="sm" variant={kind === k ? "default" : "ghost"} onClick={() => setKind(k)}>
                    {k === "contract" ? "Contract" : "Asset"}
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Time frame</p>
              <div className="grid grid-cols-4 gap-0.5 rounded-lg border p-0.5" role="group" aria-label="Period" data-testid="period-picker">
                {PRESETS.map((p) => (
                  <Button
                    key={p.range}
                    size="sm"
                    variant={!customOpen && samePeriod(period, { range: p.range }) ? "default" : "ghost"}
                    onClick={() => {
                      setCustomOpen(false);
                      choosePeriod({ range: p.range });
                    }}
                  >
                    {p.label}
                  </Button>
                ))}
                <Button size="sm" variant={customOpen ? "default" : "ghost"} onClick={() => setCustomOpen(true)}>
                  Custom
                </Button>
              </div>
            </div>
            {customOpen && (
              <div className="grid grid-cols-2 items-end gap-2 animate-fade-in" data-testid="custom-period">
                <label className="text-xs text-muted-foreground">
                  From
                  <Input
                    type="date"
                    className="mt-1 w-full"
                    value={draft.from}
                    max={draft.to || undefined}
                    onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  To
                  <Input
                    type="date"
                    className="mt-1 w-full"
                    value={draft.to}
                    min={draft.from || undefined}
                    onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
                  />
                </label>
                <Button size="sm" className="col-span-2" disabled={!!draftError} onClick={() => choosePeriod({ ...draft })}>
                  Apply dates
                </Button>
                {draftError && <span className="col-span-2 text-xs text-destructive">{draftError}</span>}
                <span className="col-span-2 text-xs text-muted-foreground">Dates are UTC; both days are included.</span>
              </div>
            )}

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                generate(subjectId, period, relayersText);
              }}
            >
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">{kind === "contract" ? "Contract id" : "Asset"}</p>
                <Input
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  placeholder={kind === "contract" ? "C… (or pick one from the list)" : "XLM or CODE:ISSUER"}
                  className="font-mono text-xs"
                  data-testid="subject-input"
                />
              </div>
              {kind === "contract" && (
                <details
                  className="group rounded-lg border px-3 py-2 text-sm"
                  open={showRelayers}
                  onToggle={(e) => setShowRelayers((e.currentTarget as HTMLDetailsElement).open)}
                >
                  <summary className="cursor-pointer select-none text-muted-foreground hover:text-foreground">Advanced: declared relayers</summary>
                  {/* Rendered only while open: a closed <details> still lays out its
                      children in some browsers, and the hidden text sat over the button. */}
                  {showRelayers && <div className="mt-2 space-y-1.5">
                    <Input
                      value={relayersText}
                      onChange={(e) => setRelayersText(e.target.value)}
                      placeholder="G…, G…"
                      className="font-mono text-xs"
                      data-testid="relayers-input"
                    />
                    <p className="text-xs text-muted-foreground">
                      Only relayers that sign everything themselves (like the CLI's <span className="font-mono">--relayer</span>); users who sign
                      their own authorization are found automatically.
                    </p>
                  </div>}
                </details>
              )}
              <Button type="submit" className="w-full" disabled={!subjectId.trim() || loading}>
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileBarChart className="mr-2 h-4 w-4" />}
                Generate report
              </Button>
            </form>
            {error && <p className="text-sm text-destructive animate-fade-in" data-testid="report-error">{error}</p>}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-6">
          {!report && !loading && (
            <Card className="print:hidden animate-fade-up">
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <CardTitle className="text-[15px]">Most active {kind === "contract" ? "contracts" : "assets"}</CardTitle>
                  <CardDescription>{periodLabel(period)} · by active accounts · click one to build its report</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {subjectsState.loading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-10 animate-pulse rounded bg-foreground/[0.05]" style={{ animationDelay: `${i * 80}ms` }} />
                    ))}
                  </div>
                ) : subjectsState.error ? (
                  <p className="text-sm text-destructive">{subjectsState.error}</p>
                ) : subjects.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No activity recorded for this time frame yet.</p>
                ) : (
                  <table className="w-full table-fixed text-[13px]" data-testid="subject-list">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] font-medium text-muted-foreground">
                        <th className="w-8 py-2 pr-2 text-right font-medium">#</th>
                        <th className="py-2 pl-3 font-medium">{kind === "contract" ? "Contract" : "Asset"}</th>
                        <th className="hidden w-24 py-2 text-right font-medium sm:table-cell">{kind === "contract" ? "Calls" : "Payments"}</th>
                        <th className="w-28 py-2 pl-4 text-right font-medium sm:w-44">Accounts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjects.map((s, i) => (
                        <tr
                          key={s.id}
                          tabIndex={0}
                          role="button"
                          title={s.id}
                          aria-label={`Build the report for ${s.label}`}
                          onClick={() => {
                            setSubjectId(s.id);
                            generate(s.id, period, relayersText);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSubjectId(s.id);
                              generate(s.id, period, relayersText);
                            }
                          }}
                          className={`cursor-pointer border-b border-border/60 outline-none transition-colors last:border-0 hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.06] ${
                            subjectId === s.id ? "bg-primary/[0.07]" : ""
                          }`}
                        >
                          <td className="py-2.5 pr-2 text-right align-top tabular-nums text-muted-foreground">{i + 1}</td>
                          <td className="min-w-0 py-2.5 pl-3">
                            <span className="flex min-w-0 items-baseline gap-2">
                              <span className="truncate font-medium">{s.label}</span>
                              {contractUse(s.functions) && (
                                <span className="hidden shrink-0 text-[11px] text-muted-foreground md:inline">{contractUse(s.functions)}</span>
                              )}
                            </span>
                            {!!s.functions?.length && (
                              <span className="block truncate text-[12px] text-muted-foreground">{s.functions.join(", ")}</span>
                            )}
                          </td>
                          <td className="hidden py-2.5 text-right align-top tabular-nums text-muted-foreground sm:table-cell">{fmtInt(s.calls)}</td>
                          <td className="py-2.5 pl-4 align-top">
                            <span className="flex items-center justify-end gap-2.5">
                              <span className="hidden h-1.5 flex-1 overflow-hidden rounded-[1px] bg-foreground/[0.06] sm:block" aria-hidden="true">
                                <span className="block h-full bg-[hsl(var(--blue))]" style={{ width: `${(s.active_accounts / maxAccounts) * 100}%` }} />
                              </span>
                              <span className="w-12 text-right tabular-nums">{fmtInt(s.active_accounts)}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {top && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Accounts: different accounts that used each {kind} in the period. Click a row to build its report.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

        {report && (
          <Card className="print:hidden animate-fade-up">
            <CardContent className="pt-6 space-y-3">
              {!envelope && (
                <p className="flex items-start gap-2 rounded-md border border-sys-orange/40 bg-sys-orange/10 p-2 text-xs text-sys-orange" data-testid="unsigned-notice">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Unsigned — this server doesn't sign reports{fetched?.unsignedReason ? ` (${fetched.unsignedReason})` : ""}. Exports
                    can't be checked with <span className="font-mono">blocra verify</span>.
                  </span>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {FORMATS.map((f) => (
                  <Button key={f} variant="outline" size="sm" onClick={() => exportFile(f)} disabled={exporting !== null} data-testid={`export-${f}`}>
                    {exporting === f ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                    {FORMAT_LABEL[f]}
                  </Button>
                ))}
                <Button variant="outline" size="sm" onClick={() => setEmailOpen((o) => !o)} aria-expanded={emailOpen} data-testid="email-open">
                  <Mail className="h-4 w-4 mr-2" /> Email PDF
                </Button>
                <Button variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="h-4 w-4 mr-2" /> Print / Save as PDF
                </Button>
                {aiSummary ? (
                  <Button variant="ghost" size="sm" onClick={removeAiSummary}>
                    <Bot className="h-4 w-4 mr-2" /> Remove AI summary
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={addAiSummary} disabled={aiState.loading}>
                    {aiState.loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Bot className="h-4 w-4 mr-2" />}
                    Add AI summary
                  </Button>
                )}
                <Button size="sm" onClick={publish} disabled={!last || publishing || isConnecting} data-testid="publish">
                  {publishing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                  {last ? `Publish ${FORMAT_LABEL[last.format]} on-chain` : "Publish on-chain"}
                </Button>
              </div>
              {emailOpen && (
                <div className="space-y-2 rounded-lg border bg-muted/30 p-3" data-testid="email-panel">
                  {user ? (
                    <form
                      className="flex flex-col gap-2 sm:flex-row sm:items-center"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendEmail();
                      }}
                    >
                      <label htmlFor="email-to" className="sr-only">
                        Email address
                      </label>
                      <Input
                        id="email-to"
                        type="text"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="name@example.com (up to 3, separated by commas)"
                        value={emailTo}
                        onChange={(e) => setEmailTo(e.target.value)}
                        className="sm:max-w-md"
                      />
                      <Button type="submit" size="sm" disabled={!emailTo.trim() || emailState.sending}>
                        {emailState.sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Mail className="h-4 w-4 mr-2" />}
                        Send PDF
                      </Button>
                    </form>
                  ) : (
                    <p className="text-sm">
                      <Link to={`/auth?next=${encodeURIComponent(location.pathname + location.search)}`} className="text-link underline underline-offset-2">
                        Sign in
                      </Link>{" "}
                      to email this report. Downloading the PDF works without an account.
                    </p>
                  )}
                  {emailState.done && (
                    <p role="status" className="text-sm text-verified">
                      {emailState.done}. Replies go to your address.
                    </p>
                  )}
                  {emailState.error && (
                    <p role="alert" className="text-sm text-destructive">
                      Couldn't send: {emailState.error}
                    </p>
                  )}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {last
                  ? `Publishing records the sha256 of the ${FORMAT_LABEL[last.format]} file you exported last; only that exact file matches the registry. Requires the Varial wallet${address ? "" : " (you will be asked to connect)"}.`
                  : "Export a file first; publishing records that exact file's hash on-chain (in addition to BlocRA's signature). Requires the Varial wallet."}
              </p>
              {aiState.error && <p className="text-xs text-destructive">{aiState.error}</p>}
              {publishError && <p className="text-xs text-destructive" data-testid="publish-error">Could not publish: {publishError}</p>}
              {publishResult && (
                <p className="text-xs break-all">
                  Published {FORMAT_LABEL[publishResult.format]} as report #{publishResult.id} · sha256 {publishResult.hash} ·{" "}
                  <a className="underline" href={`${EXPLORER_URL}/tx/${publishResult.txHash}`} target="_blank" rel="noreferrer">
                    view transaction
                  </a>{" "}
                  · <Link className="underline" to="/verify">verify a copy</Link>
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {report && last && (
          <Card className="print:hidden border-sys-green/30 bg-sys-green/5 animate-fade-up">
            <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-medium">Next: share the file you downloaded</p>
                <p className="text-muted-foreground">
                  Send the {FORMAT_LABEL[last.format]} to reviewers or investors. Anyone can check it on Verify Report, no account needed, or
                  with <span className="font-mono">blocra verify</span>.
                </p>
              </div>
              <Button variant="outline" asChild className="shrink-0">
                <Link to="/verify">
                  <ShieldCheck className="mr-2 h-4 w-4" /> Try Verify Report
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {loading && (
          <Card className="print:hidden animate-fade-in">
            <CardContent className="space-y-4 pt-6">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Building and signing the report…
              </p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-20 animate-pulse rounded-lg bg-foreground/[0.05]" style={{ animationDelay: `${i * 100}ms` }} />
                ))}
              </div>
              <div className="h-48 animate-pulse rounded-lg bg-foreground/[0.05]" />
            </CardContent>
          </Card>
        )}

        {report && <TractionReportDocument report={report} aiSummary={aiSummary} verification={verification} signed={!!envelope} />}
        </div>
      </div>
    </Page>
  );
}
