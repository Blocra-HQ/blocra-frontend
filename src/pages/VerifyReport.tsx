// Verify a report file in the browser, like `blocra verify <file>`:
//
// 1. BlocRA's signature (.md with the embedded envelope, or the .json
//    envelope): Ed25519 via WebCrypto against a trusted BlocRA key, and for
//    Markdown the text must be exactly what the signed report renders to
//    (same renderer as the CLI, vendored in src/lib/blocra).
// 2. The on-chain report registry: the file's sha256 looked up on Stellar
//    (an additional check; works for any exported format, including PDF).
//
// The file never leaves the browser.
import { useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, ShieldX, Upload, ExternalLink, KeyRound, Link2, Loader2, Terminal } from "lucide-react";
import { Link } from "react-router-dom";
import { Page, PageTip } from "@/components/layout/Page";
import { ReportFlow } from "@/components/reports/ReportFlow";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { findReport, REGISTRY_EXPLORER_URL, sha256, toHex, type PublishedReport } from "@/integrations/report-registry";
import { EXPLORER_URL, STELLAR_NETWORK } from "@/integrations/stellar-network";
import { API_CONFIG } from "@/config/api";
import { TractionReportService } from "@/services/TractionReportService";
import { OFFICIAL_KEYS, verifyReportFile, type VerifyResult } from "@/lib/blocra/verify";

type Registry =
  | { state: "checking" }
  | { state: "found"; report: PublishedReport }
  | { state: "missing" }
  | { state: "error"; message: string };

interface Checked {
  name: string;
  fileHash: string | null;
  /** null when the file carries no BlocRA signature to check (e.g. PDF). */
  signature: VerifyResult | null;
  registry: Registry;
}

/** Where the trusted keys come from: built into the site, or the API's key. */
type Trust =
  | { state: "loading" }
  | { state: "ready"; keys: string[]; source: "built-in" | "server" }
  | { state: "error"; message: string };

const short = (s: string) => (s.length > 16 ? `${s.slice(0, 8)}…${s.slice(-6)}` : s);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const SIGNED_EXT = /\.(md|json)$/i;

export default function VerifyReport() {
  const [trust, setTrust] = useState<Trust>({ state: "loading" });
  const [result, setResult] = useState<Checked | null>(null);
  const [checking, setChecking] = useState<string | null>(null);

  // Built-in official keys (mirrors blocra-cli src/defaults.js) win over the
  // key the API serves, exactly as in the CLI.
  useEffect(() => {
    if (OFFICIAL_KEYS.length) {
      setTrust({ state: "ready", keys: [...OFFICIAL_KEYS], source: "built-in" });
      return;
    }
    TractionReportService.signingKey()
      .then((k) => setTrust({ state: "ready", keys: [k.signer], source: "server" }))
      .catch((e) => setTrust({ state: "error", message: errText(e) }));
  }, []);

  const check = async (file: File | undefined) => {
    if (!file) return;
    setChecking(file.name);
    setResult(null);
    const keys = trust.state === "ready" ? trust.keys : [];
    let signature: VerifyResult | null = null;
    if (SIGNED_EXT.test(file.name)) {
      try {
        signature = await verifyReportFile(file.name, await file.text(), keys);
        if (!keys.length && trust.state === "error") {
          signature.ok = false;
          signature.reasons = [...signature.reasons, `Could not load BlocRA's signing key (${trust.message})`];
        }
      } catch (e) {
        signature = { ok: false, unsupported: false, format: null, envelope: null, report: null, sha256: null, reasons: [errText(e)] };
      }
    }
    const base: Checked = { name: file.name, fileHash: toHex(await sha256(file)), signature, registry: { state: "checking" } };
    setResult(base);
    setChecking(null);
    try {
      const { report } = await findReport(file);
      setResult({ ...base, registry: report ? { state: "found", report } : { state: "missing" } });
    } catch (e) {
      setResult({ ...base, registry: { state: "error", message: errText(e) } });
    }
  };

  const sig = result?.signature;
  const r = sig?.report;
  const att = sig?.envelope?.attestation;

  const [dragging, setDragging] = useState(false);

  return (
    <Page title="Verify Report" subtitle="Check that a BlocRA report is authentic and unchanged">
      <PageTip id="verify" title="Got a report from a project?">
        Drop the <span className="font-mono">.md</span> or <span className="font-mono">.json</span> file below. If even one number was changed, the check fails.
      </PageTip>
      <ReportFlow current="verify" progress={false} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              check(e.dataTransfer.files?.[0]);
            }}
            className={`group flex min-h-[16rem] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-200 ${
              dragging ? "scale-[1.01] border-primary bg-primary/5" : "hover:border-primary/50 hover:bg-muted/40"
            }`}
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted transition-transform duration-200 group-hover:-translate-y-1">
              <Upload className="h-6 w-6" />
            </span>
            <span className="text-base font-medium">{dragging ? "Drop it here" : "Drop a report file, or click to choose"}</span>
            <span className="max-w-md text-sm text-muted-foreground">
              .md and .json reports are checked against BlocRA's signature. Any file, PDF and DOCX included, is looked up in the
              registry on Stellar {STELLAR_NETWORK}. The file never leaves your browser.
            </span>
            <input
              type="file"
              accept=".md,.json,.pdf,.docx,text/markdown,application/json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              disabled={trust.state === "loading"}
              data-testid="verify-file"
              onChange={(e) => {
                check(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {!result && !checking && (
            <p className="text-sm text-muted-foreground">
              No report yet? <Link to="/app/reports" className="font-medium text-foreground underline underline-offset-4">Build one on Reports</Link>, download it, then drop it here.
            </p>
          )}
          {checking && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking {checking}…
            </p>
          )}

      {result && sig && (
        <Card className={"animate-pop-in " + (sig.ok ? "border-green-600" : sig.unsupported ? "border-amber-500" : "border-destructive")} data-testid="signature-result">
          <CardHeader className="flex flex-row items-center gap-3">
            {sig.ok ? (
              <ShieldCheck className="h-6 w-6 text-green-600 shrink-0" />
            ) : sig.unsupported ? (
              <ShieldAlert className="h-6 w-6 text-amber-500 shrink-0" />
            ) : (
              <ShieldX className="h-6 w-6 text-destructive shrink-0" />
            )}
            <div>
              <CardTitle>
                {sig.ok ? "VALID: signed by BlocRA" : sig.unsupported ? "Cannot check the signature in this browser" : "FAIL: signature check failed"}
              </CardTitle>
              <CardDescription>
                {result.name}
                {r ? ` · ${r.subject?.label ?? r.subject?.id} · ${r.chain ?? "stellar"} · ${r.period?.from} – ${r.period?.to}` : ""}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {!sig.ok && (
              <ul className="list-disc pl-5 text-sm space-y-1">
                {sig.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            {att && (
              <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Signed by</dt>
                <dd className="font-mono text-xs break-all">{att.signer}</dd>
                <dt className="text-muted-foreground">Method</dt>
                <dd className="font-mono text-xs">{att.method_version}</dd>
                <dt className="text-muted-foreground">Signed at</dt>
                <dd>{att.signed_at}</dd>
                <dt className="text-muted-foreground">Report sha256</dt>
                <dd className="font-mono text-xs break-all">{sig.sha256 ?? att.payload_sha256}</dd>
              </dl>
            )}
          </CardContent>
        </Card>
      )}

      {result && !sig && (
        <Card className="border-amber-500">
          <CardContent className="pt-6 text-sm">
            {result.name} is not a signed report file, so BlocRA's signature cannot be checked. Ask for the{" "}
            <span className="font-mono">.md</span> or <span className="font-mono">.json</span> export, which{" "}
            <span className="font-mono">blocra verify</span> and this page can check. The registry lookup below still applies.
          </CardContent>
        </Card>
      )}

      {result && (
        <Card
          className={
            result.registry.state === "found"
              ? result.registry.report.revoked
                ? "border-destructive"
                : "border-green-600"
              : undefined
          }
          data-testid="registry-result"
        >
          <CardHeader>
            <CardTitle className="text-base">On-chain registry ({STELLAR_NETWORK})</CardTitle>
            <CardDescription>
              Whether this exact file's sha256 was published to BlocRA's report registry on Stellar. Optional: a signed report is valid
              without it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {result.registry.state === "checking" && <p className="text-muted-foreground">Looking up…</p>}
            {result.registry.state === "error" && (
              <p className="text-destructive">
                {/MissingValue|non-existent contract|contract not found/i.test(result.registry.message)
                  ? `No report registry was found at this site's registry address on Stellar ${STELLAR_NETWORK}. The site's network and registry settings (VITE_STELLAR_NETWORK, VITE_REPORT_REGISTRY_CONTRACT_ID) need to match where the registry is deployed. The signature check above does not depend on it.`
                  : `Lookup failed: ${result.registry.message}`}
              </p>
            )}
            {result.registry.state === "missing" && <p>Not published (or this copy differs from the published file).</p>}
            {result.registry.state === "found" && (
              <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">Status</dt>
                <dd>{result.registry.report.revoked ? "Published, then revoked by its author" : "Published"}</dd>
                <dt className="text-muted-foreground">Report</dt>
                <dd>
                  #{result.registry.report.id} · {result.registry.report.title}
                </dd>
                <dt className="text-muted-foreground">Published</dt>
                <dd>{result.registry.report.publishedAt.toLocaleString()}</dd>
                <dt className="text-muted-foreground">Author</dt>
                <dd>
                  <a className="underline" href={`${EXPLORER_URL}/account/${result.registry.report.author}`} target="_blank" rel="noreferrer">
                    {short(result.registry.report.author)}
                  </a>
                </dd>
                <dt className="text-muted-foreground">Chain</dt>
                <dd>{result.registry.report.chain}</dd>
                <dt className="text-muted-foreground">Subject</dt>
                <dd className="break-all">{result.registry.report.subject}</dd>
              </dl>
            )}
            {result.fileHash && <p className="text-xs text-muted-foreground break-all">file sha256 {result.fileHash}</p>}
          </CardContent>
        </Card>
      )}

          {result && (
            <div className="flex flex-wrap gap-2 animate-fade-in">
              {r?.subject?.id && (
                <Button asChild>
                  <Link to={`/app/reports?subject=${encodeURIComponent(r.subject.id)}&kind=${r.subject.id.startsWith("C") ? "contract" : "asset"}`}>
                    Build a fresh report for {r.subject.label ?? "this project"}
                  </Link>
                </Button>
              )}
              <Button variant="outline" onClick={() => setResult(null)}>
                Check another file
              </Button>
            </div>
          )}
        </div>

        <aside className="space-y-4 stagger">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Two checks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
                <p>
                  <span className="font-medium">Signature.</span> <span className="text-muted-foreground">The report was signed by BlocRA and not a character changed since. Same check as <span className="font-mono">blocra verify</span>.</span>
                </p>
              </div>
              <div className="flex gap-3">
                <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
                <p>
                  <span className="font-medium">Registry.</span> <span className="text-muted-foreground">Whether this exact file was published on Stellar, by whom and when. Optional: a signed report is valid without it.</span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4" /> Trusted key
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm" data-testid="trusted-key">
              {trust.state === "loading" && <p className="text-muted-foreground">Loading BlocRA's signing key…</p>}
              {trust.state === "error" && <p className="text-destructive">Could not load BlocRA's signing key: {trust.message}</p>}
              {trust.state === "ready" && (
                <>
                  <p className="break-all rounded-md bg-muted px-2 py-1.5 font-mono text-xs">{trust.keys.join(", ")}</p>
                  <p className="text-xs text-muted-foreground">
                    {trust.source === "built-in"
                      ? "BlocRA's official key, built into this site."
                      : `Served by ${new URL(API_CONFIG.apiUrl, window.location.href).host}. For an independent check, pin it with blocra verify --key.`}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Terminal className="h-4 w-4" /> From a terminal
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs">blocra verify report.md</pre>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Link to="/book" className="text-sm underline underline-offset-4">How it works</Link>
                <a href={REGISTRY_EXPLORER_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm underline underline-offset-4">
                  Registry contract <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
