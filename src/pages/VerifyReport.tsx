// Verify a report in the browser, like `blocra verify <file>`:
//
// 1. BlocRA's signature (.md with the embedded envelope, or the .json
//    envelope): Ed25519 via WebCrypto against a trusted BlocRA key, and for
//    Markdown the text must be exactly what the signed report renders to
//    (same renderer as the CLI, vendored in src/lib/blocra).
// 2. The on-chain report registry: the file's sha256 looked up in the
//    registry contract (works for any exported format, including PDF), or a
//    pasted sha256 looked up directly.
//
// The file never leaves the browser. The registry client (and the SDK it
// needs) is loaded on demand, so the page shows at once on slow connections.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Fingerprint,
  Hash,
  KeyRound,
  Link2,
  Loader2,
  MinusCircle,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  Terminal,
  Upload,
  XCircle,
} from "lucide-react";
import { Page, PageTip } from "@/components/layout/Page";
import { ReportFlow } from "@/components/reports/ReportFlow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PublishedReport } from "@/integrations/report-registry";
import { EXPLORER_BASE, REGISTRY_EXPLORER_URL, REGISTRY_NETWORK } from "@/config/registry";
import { API_CONFIG } from "@/config/api";
import { TractionReportService } from "@/services/TractionReportService";
import { OFFICIAL_KEYS, sha256Hex, verifyReportFile, type VerifyResult } from "@/lib/blocra/verify";
import { cn } from "@/lib/utils";

type Registry =
  | { state: "checking" }
  | { state: "found"; report: PublishedReport }
  | { state: "missing" }
  | { state: "error"; message: string };

interface Checked {
  /** A dropped file, or a pasted sha256. */
  source: "file" | "hash";
  name: string;
  fileHash: string | null;
  /** null when there is no BlocRA signature to check (PDF, DOCX, a hash). */
  signature: VerifyResult | null;
  registry: Registry;
}

/** Where the trusted keys come from: built into the site, or the API's key. */
type Trust =
  | { state: "loading" }
  | { state: "ready"; keys: string[]; source: "built-in" | "server" }
  | { state: "error"; message: string };

type Mode = "file" | "hash";
type Tone = "valid" | "fail" | "warn" | "pending";

const short = (s: string) => (s.length > 16 ? `${s.slice(0, 8)}…${s.slice(-6)}` : s);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const SIGNED_EXT = /\.(md|json)$/i;
const HEX64 = /^[0-9a-f]{64}$/i;
const KEY_TIMEOUT_MS = 15_000;
const REGISTRY_TIMEOUT_MS = 30_000;

const registryModule = () => import("@/integrations/report-registry");

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} took longer than ${ms / 1000} s`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

function loadTrust(): Promise<Trust> {
  // Built-in official keys (mirrors blocra-cli src/defaults.js) win over the
  // key the API serves, exactly as in the CLI.
  if (OFFICIAL_KEYS.length) return Promise.resolve({ state: "ready", keys: [...OFFICIAL_KEYS], source: "built-in" });
  return withTimeout(TractionReportService.signingKey(), KEY_TIMEOUT_MS, "Loading the signing key")
    .then((k): Trust => ({ state: "ready", keys: [k.signer], source: "server" }))
    .catch((e): Trust => ({ state: "error", message: errText(e) }));
}

function registryMessage(message: string) {
  return /MissingValue|non-existent contract|contract not found/i.test(message)
    ? `No report registry was found at this site's registry address on ${REGISTRY_NETWORK}. The site's network and registry settings (VITE_STELLAR_NETWORK, VITE_REPORT_REGISTRY_CONTRACT_ID) need to match where the registry is deployed.`
    : `Lookup failed: ${message}`;
}

/** The one-line answer shown at the top of a result. */
function verdict(r: Checked): { tone: Tone; title: string; detail: string } {
  const sig = r.signature;
  const reg = r.registry;
  if (sig) {
    if (sig.ok) {
      if (reg.state === "found" && reg.report.revoked)
        return { tone: "warn", title: "VALID signature, record revoked", detail: "BlocRA signed this report and it is unchanged, but its author revoked the on-chain record." };
      return { tone: "valid", title: "VALID", detail: "Signed by BlocRA and not a character changed since." };
    }
    if (sig.unsupported)
      return { tone: "warn", title: "Can't check the signature here", detail: "This browser cannot check Ed25519 signatures. Use a current browser or blocra verify." };
    return { tone: "fail", title: "FAIL", detail: "The signature check failed: this file is not what BlocRA signed." };
  }
  switch (reg.state) {
    case "checking":
      return { tone: "pending", title: "Checking…", detail: "Looking the fingerprint up in the on-chain registry." };
    case "found":
      return reg.report.revoked
        ? { tone: "fail", title: "FAIL", detail: "This report was published on-chain, then revoked by its author." }
        : {
            tone: "valid",
            title: "VALID",
            detail: r.source === "hash" ? "A report with this fingerprint is recorded in the on-chain registry." : "This exact file is recorded in the on-chain report registry.",
          };
    case "missing":
      return {
        tone: "fail",
        title: "FAIL",
        detail:
          r.source === "hash"
            ? "No report with this fingerprint is recorded on-chain."
            : "This file is not recorded on-chain, and it carries no BlocRA signature to check.",
      };
    case "error":
      return { tone: "warn", title: "Couldn't check", detail: "The on-chain registry did not answer. Try again in a moment." };
  }
}

const TONE: Record<Tone, { ring: string; icon: ReactNode; text: string; chip: string }> = {
  valid: { ring: "ring-sys-green/40", text: "text-sys-green", chip: "bg-sys-green/10 text-verified", icon: <ShieldCheck className="h-6 w-6" /> },
  fail: { ring: "ring-sys-red/40", text: "text-sys-red", chip: "bg-sys-red/15 text-sys-red", icon: <ShieldX className="h-6 w-6" /> },
  warn: { ring: "ring-sys-orange/40", text: "text-sys-orange", chip: "bg-sys-orange/15 text-sys-orange", icon: <AlertTriangle className="h-6 w-6" /> },
  pending: { ring: "ring-border", text: "text-foreground", chip: "bg-foreground/[0.06] text-muted-foreground", icon: <Loader2 className="h-6 w-6 animate-spin" /> },
};

type CheckState = "pass" | "fail" | "warn" | "pending" | "skip";

function CheckRow({ state, title, children, testId }: { state: CheckState; title: string; children?: ReactNode; testId?: string }) {
  const icon = {
    pass: <CheckCircle2 className="h-5 w-5 text-sys-green" aria-label="Passed" />,
    fail: <XCircle className="h-5 w-5 text-sys-red" aria-label="Failed" />,
    warn: <AlertTriangle className="h-5 w-5 text-sys-orange" aria-label="Warning" />,
    pending: <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Checking" />,
    skip: <MinusCircle className="h-5 w-5 text-muted-foreground" aria-label="Not checked" />,
  }[state];
  return (
    <li className="flex gap-3 px-4 py-3.5 sm:px-5" data-testid={testId} data-state={state}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-[14px] font-medium text-foreground">{title}</p>
        {children && <div className="space-y-2 text-[13px] text-muted-foreground">{children}</div>}
      </div>
    </li>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1 rounded-xl bg-foreground/[0.03] p-3 sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-y-1.5">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-[12px] text-muted-foreground">{k}</dt>
          <dd className="mb-1.5 min-w-0 break-all text-[12px] text-foreground sm:mb-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ResultView({ result, onReset }: { result: Checked; onReset: () => void }) {
  const sig = result.signature;
  const r = sig?.report;
  const att = sig?.envelope?.attestation;
  const v = verdict(result);
  const tone = TONE[v.tone];
  const reg = result.registry;

  const sigState: CheckState = !sig ? "skip" : sig.ok ? "pass" : sig.unsupported ? "warn" : "fail";
  const regState: CheckState =
    reg.state === "checking" ? "pending" : reg.state === "error" ? "warn" : reg.state === "missing" ? (sig?.ok ? "skip" : "fail") : reg.report.revoked ? "warn" : "pass";

  return (
    <section aria-live="polite" className="animate-pop-in space-y-4" data-testid="verify-result" data-verdict={v.tone}>
      <div className={cn("glass flex flex-col gap-4 rounded-[18px] p-5 ring-1 ring-inset sm:flex-row sm:items-center", tone.ring)}>
        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", tone.chip)}>{tone.icon}</span>
        <div className="min-w-0 flex-1">
          <p className={cn("text-[22px] font-bold tracking-tight", tone.text)} data-testid="verdict">
            {v.title}
          </p>
          <p className="text-[14px] text-foreground/90">{v.detail}</p>
          <p className="mt-1 truncate text-[12px] text-muted-foreground" title={result.name}>
            {result.source === "file" ? result.name : "Pasted fingerprint"}
            {r ? ` · ${r.subject?.label ?? r.subject?.id} · ${r.period?.from} – ${r.period?.to}` : ""}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onReset} className="shrink-0 self-start sm:self-center">
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Check another
        </Button>
      </div>

      <div className="glass overflow-hidden rounded-[18px]">
        <p className="border-b border-border/60 px-4 py-2.5 text-[12px] font-medium uppercase tracking-wide text-muted-foreground sm:px-5">What was checked</p>
        <ul className="divide-y divide-border/60">
          <CheckRow
            state={sigState}
            title={
              !sig
                ? "Signature: not checked"
                : sig.ok
                  ? "Signature: signed by BlocRA, unchanged"
                  : sig.unsupported
                    ? "Signature: can't be checked in this browser"
                    : "Signature: check failed"
            }
            testId="signature-result"
          >
            {!sig && result.source === "file" && (
              <p>
                {result.name} is not a signed report file. Ask for the <span className="font-mono">.md</span> or{" "}
                <span className="font-mono">.json</span> export, which carries BlocRA's signature.
              </p>
            )}
            {!sig && result.source === "hash" && <p>A fingerprint alone has no signature. Drop the report file to check it too.</p>}
            {sig && !sig.ok && sig.reasons.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-foreground/85">
                {sig.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            {att && (
              <Facts
                rows={[
                  ["Signed by", <span className="font-mono">{att.signer}</span>],
                  ["Method", <span className="font-mono">{att.method_version}</span>],
                  ["Signed at", att.signed_at],
                  ["Report sha256", <span className="font-mono">{sig?.sha256 ?? att.payload_sha256}</span>],
                ]}
              />
            )}
          </CheckRow>

          <CheckRow
            state={regState}
            title={
              reg.state === "checking"
                ? "On-chain registry: looking up…"
                : reg.state === "found"
                  ? reg.report.revoked
                    ? "On-chain registry: published, then revoked"
                    : "On-chain registry: record found"
                  : reg.state === "missing"
                    ? "On-chain registry: no record"
                    : "On-chain registry: couldn't check"
            }
            testId="registry-result"
          >
            {reg.state === "missing" && (
              <p>
                {result.source === "hash"
                  ? "This fingerprint was never published to BlocRA's report registry."
                  : sig?.ok
                    ? "Not published on-chain (optional: a signed report is valid without it), or this copy differs from the published file."
                    : "Not published, or this copy differs from the published file."}
              </p>
            )}
            {reg.state === "error" && <p className="text-sys-red">{registryMessage(reg.message)}</p>}
            {reg.state === "found" && (
              <Facts
                rows={[
                  ["Report", `#${reg.report.id} · ${reg.report.title}`],
                  ["Published", reg.report.publishedAt.toLocaleString()],
                  [
                    "Author",
                    <a className="font-mono text-link hover:underline" href={`${EXPLORER_BASE}/account/${reg.report.author}`} target="_blank" rel="noreferrer">
                      {short(reg.report.author)}
                    </a>,
                  ],
                  ["Chain", reg.report.chain],
                  ["Subject", <span className="font-mono">{reg.report.subject}</span>],
                ]}
              />
            )}
          </CheckRow>

          {result.fileHash && (
            <CheckRow state="skip" title={result.source === "hash" ? "Fingerprint looked up" : "File fingerprint (sha256)"}>
              <p className="break-all font-mono text-[12px] text-foreground/85" data-testid="file-hash">
                {result.fileHash}
              </p>
            </CheckRow>
          )}
        </ul>
      </div>

      {r?.subject?.id && (
        <Button asChild>
          <Link to={`/app/reports?subject=${encodeURIComponent(r.subject.id)}&kind=${r.subject.id.startsWith("C") ? "contract" : "asset"}`}>
            Build a fresh report for {r.subject.label ?? "this project"}
          </Link>
        </Button>
      )}
    </section>
  );
}

export default function VerifyReport() {
  const [params, setParams] = useSearchParams();
  const initialHash = params.get("hash") ?? "";
  const [mode, setMode] = useState<Mode>(initialHash ? "hash" : "file");
  const [trust, setTrust] = useState<Trust>({ state: "loading" });
  const trustPromise = useRef<Promise<Trust> | null>(null);
  const [result, setResult] = useState<Checked | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hash, setHash] = useState(initialHash);
  const [hashError, setHashError] = useState<string | null>(null);
  const run = useRef(0);

  useEffect(() => {
    const p = loadTrust();
    trustPromise.current = p;
    p.then(setTrust);
    // Warm the registry client so the lookup after a drop is quick.
    const t = setTimeout(() => void registryModule().catch(() => undefined), 800);
    return () => clearTimeout(t);
  }, []);

  const lookup = useCallback(async (id: number, base: Checked, find: (m: Awaited<ReturnType<typeof registryModule>>) => Promise<PublishedReport | null>) => {
    try {
      const report = await withTimeout(
        registryModule().then(find),
        REGISTRY_TIMEOUT_MS,
        "The registry lookup",
      );
      if (run.current === id) setResult({ ...base, registry: report ? { state: "found", report } : { state: "missing" } });
    } catch (e) {
      if (run.current === id) setResult({ ...base, registry: { state: "error", message: errText(e) } });
    }
  }, []);

  const checkFile = async (file: File | undefined) => {
    if (!file) return;
    const id = ++run.current;
    setChecking(file.name);
    setResult(null);
    const t = (await trustPromise.current) ?? trust;
    const keys = t.state === "ready" ? t.keys : [];
    let signature: VerifyResult | null = null;
    if (SIGNED_EXT.test(file.name)) {
      try {
        signature = await verifyReportFile(file.name, await file.text(), keys);
        if (!keys.length && t.state === "error") {
          signature.ok = false;
          signature.reasons = [...signature.reasons, `Could not load BlocRA's signing key (${t.message})`];
        }
      } catch (e) {
        signature = { ok: false, unsupported: false, format: null, envelope: null, report: null, sha256: null, reasons: [errText(e)] };
      }
    }
    const fileHash = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
    if (run.current !== id) return;
    const base: Checked = { source: "file", name: file.name, fileHash, signature, registry: { state: "checking" } };
    setResult(base);
    setChecking(null);
    await lookup(id, base, (m) => m.findReportByHash(fileHash));
  };

  const checkHash = useCallback(
    async (raw: string) => {
      const clean = raw.trim().toLowerCase().replace(/^0x/, "");
      if (!HEX64.test(clean)) {
        setHashError("A sha256 fingerprint is 64 characters, 0–9 and a–f.");
        return;
      }
      setHashError(null);
      const id = ++run.current;
      const base: Checked = { source: "hash", name: clean, fileHash: clean, signature: null, registry: { state: "checking" } };
      setResult(base);
      await lookup(id, base, (m) => m.findReportByHash(clean));
    },
    [lookup],
  );

  // /verify?hash=… (linked from Verified Reports) checks straight away.
  const autoChecked = useRef(false);
  useEffect(() => {
    if (initialHash && !autoChecked.current) {
      autoChecked.current = true;
      void checkHash(initialHash);
    }
  }, [initialHash, checkHash]);

  const reset = () => {
    run.current++;
    setResult(null);
    setChecking(null);
    if (params.has("hash")) setParams({}, { replace: true });
  };

  return (
    <Page title="Verify a file" subtitle="Check that a BlocRA report is authentic and unchanged">
      <PageTip id="verify" title="Got a report from a project?">
        Drop the <span className="font-mono">.md</span> or <span className="font-mono">.json</span> file below. If even one number was changed, the check fails.
      </PageTip>
      <ReportFlow current="verify" progress={false} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          {!result && !checking && (
            <section className="glass space-y-4 rounded-[18px] p-4 sm:p-5" aria-label="What to check">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-h3">What do you want to check?</h2>
                <div role="tablist" aria-label="Check a file or a fingerprint" className="inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.06] p-0.5">
                  {(
                    [
                      { id: "file", label: "Report file", icon: FileUp },
                      { id: "hash", label: "Fingerprint", icon: Hash },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      role="tab"
                      aria-selected={mode === o.id}
                      onClick={() => setMode(o.id)}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        mode === o.id ? "bg-background font-medium text-foreground shadow-sm dark:bg-foreground/[0.14]" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <o.icon className="h-3.5 w-3.5" aria-hidden="true" /> {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {mode === "file" ? (
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    void checkFile(e.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    "group flex min-h-[14rem] cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-5 py-8 text-center transition-all duration-200 focus-within:ring-2 focus-within:ring-ring",
                    dragging ? "scale-[1.01] border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-foreground/[0.03]",
                  )}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sys-blue/10 text-link transition-transform duration-200 group-hover:-translate-y-0.5">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[15px] font-medium text-foreground">{dragging ? "Drop it here" : "Drop a report file, or click to choose"}</span>
                  <span className="max-w-md text-[13px] text-muted-foreground">
                    <span className="font-mono">.md</span> and <span className="font-mono">.json</span> reports are checked against BlocRA's signature. Any
                    export, <span className="font-mono">.pdf</span> and <span className="font-mono">.docx</span> included, is looked up in the on-chain registry. The
                    file never leaves your browser.
                  </span>
                  <span className="inline-flex h-8 items-center rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground">Choose file</span>
                  <input
                    type="file"
                    accept=".md,.json,.pdf,.docx,text/markdown,application/json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    data-testid="verify-file"
                    onChange={(e) => {
                      void checkFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              ) : (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void checkHash(hash);
                  }}
                >
                  <label className="block space-y-1.5">
                    <span className="text-[13px] text-muted-foreground">
                      The report's sha256 fingerprint, from Verified Reports or <span className="font-mono">sha256sum report.pdf</span>
                    </span>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={hash}
                        onChange={(e) => {
                          setHash(e.target.value);
                          setHashError(null);
                        }}
                        placeholder="64 hex characters"
                        spellCheck={false}
                        autoComplete="off"
                        aria-invalid={!!hashError}
                        className="h-10 min-w-0 flex-1 font-mono text-[13px]"
                        data-testid="verify-hash"
                      />
                      <Button type="submit" className="h-10 shrink-0" disabled={!hash.trim()}>
                        <Fingerprint className="mr-1.5 h-4 w-4" /> Look up
                      </Button>
                    </div>
                  </label>
                  {hashError && <p className="text-[13px] text-sys-red">{hashError}</p>}
                  <p className="text-[12px] text-muted-foreground">A fingerprint shows whether a report was published on-chain. To check BlocRA's signature as well, drop the file instead.</p>
                </form>
              )}
            </section>
          )}

          {checking && (
            <div className="glass flex items-center gap-3 rounded-[18px] p-5 text-[14px] text-muted-foreground" role="status">
              <Loader2 className="h-5 w-5 animate-spin" /> Checking {checking}…
            </div>
          )}

          {result && <ResultView result={result} onReset={reset} />}

          {!result && !checking && (
            <p className="text-[13px] text-muted-foreground">
              No report yet?{" "}
              <Link to="/app/reports" className="font-medium text-link underline-offset-4 hover:underline">
                Build one on Reports
              </Link>
              , download it, then drop it here. Or browse the{" "}
              <Link to="/verified" className="font-medium text-link underline-offset-4 hover:underline">
                reports already published
              </Link>
              .
            </p>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          <section className="glass space-y-4 rounded-[18px] p-5">
            <h2 className="text-h3">Two checks</h2>
            <div className="flex gap-3 text-[13px]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-sys-green/10 text-verified">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <p>
                <span className="font-medium text-foreground">Signature.</span>{" "}
                <span className="text-muted-foreground">
                  The report was signed by BlocRA and not a character changed since. Same check as <span className="font-mono">blocra verify</span>.
                </span>
              </p>
            </div>
            <div className="flex gap-3 text-[13px]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-sys-blue/10 text-link">
                <Link2 className="h-4 w-4" />
              </span>
              <p>
                <span className="font-medium text-foreground">On-chain record.</span>{" "}
                <span className="text-muted-foreground">Whether this exact file was published to the registry, by whom and when. Optional: a signed report is valid without it.</span>
              </p>
            </div>
          </section>

          <section className="glass space-y-2 rounded-[18px] p-5" data-testid="trusted-key">
            <h2 className="flex items-center gap-2 text-h3">
              <KeyRound className="h-4 w-4 text-muted-foreground" /> Trusted key
            </h2>
            {trust.state === "loading" && (
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading BlocRA's signing key…
              </p>
            )}
            {trust.state === "error" && <p className="text-[13px] text-sys-red">Could not load BlocRA's signing key: {trust.message}</p>}
            {trust.state === "ready" && (
              <>
                <p className="break-all rounded-lg bg-foreground/[0.05] px-2.5 py-2 font-mono text-[11px] text-foreground">{trust.keys.join(", ")}</p>
                <p className="text-[12px] text-muted-foreground">
                  {trust.source === "built-in"
                    ? "BlocRA's official key, built into this site."
                    : `Served by ${new URL(API_CONFIG.apiUrl, window.location.href).host}. For an independent check, pin it with blocra verify --key.`}
                </p>
              </>
            )}
          </section>

          <section className="glass space-y-3 rounded-[18px] p-5">
            <h2 className="flex items-center gap-2 text-h3">
              <Terminal className="h-4 w-4 text-muted-foreground" /> From a terminal
            </h2>
            <pre tabIndex={0} className="overflow-x-auto rounded-lg bg-foreground/[0.05] px-3 py-2 font-mono text-[12px]">blocra verify report.md</pre>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              <Link to="/book/publishing-and-verifying" className="text-link hover:underline">
                How it works
              </Link>
              <a href={REGISTRY_EXPLORER_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-link hover:underline">
                Registry contract <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </section>
        </aside>
      </div>
    </Page>
  );
}
