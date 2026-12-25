// A project's data sources: list, add, test, prove ownership, upload, delete.
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  KIND_LABEL,
  ProjectsService,
  errorText,
  fmtTime,
  isMissing,
  type Project,
  type Source,
  type SourceKind,
} from "@/services/ProjectsService";
import { signOwnership } from "./walletSign";
import { cn } from "@/lib/utils";

const KINDS: { kind: SourceKind; hint: string }[] = [
  { kind: "events", hint: "Recommended. Your backend sends events with an API key; BlocRA never holds your database password." },
  { kind: "stellar_contract", hint: "A smart contract id (C…). Prove you own it by signing with its admin or deployer account." },
  { kind: "stellar_asset", hint: "An asset code and issuer. Prove you own it by signing with the issuer account." },
  { kind: "rest", hint: "An https endpoint of your backend, with an optional API key or bearer token." },
  { kind: "postgres", hint: "A read-only Postgres user (Supabase, Neon, RDS). Users that can write are refused." },
  { kind: "file", hint: "A CSV or JSON file, up to 5 MB." },
  { kind: "github", hint: "A repository you own or collaborate on." },
];

function summary(s: Source): string {
  const c = s.config ?? {};
  const v = (k: string) => (typeof c[k] === "string" || typeof c[k] === "number" ? String(c[k]) : "");
  switch (s.kind) {
    case "stellar_contract":
      return v("contract_id");
    case "stellar_asset":
      return v("issuer") ? `${v("code")}:${v("issuer").slice(0, 6)}…${v("issuer").slice(-4)}` : v("code");
    case "rest":
      return v("url");
    case "postgres":
      return `${v("user")}@${v("host")}${v("port") ? `:${v("port")}` : ""}/${v("database")}`;
    case "file":
      return v("filename");
    case "github":
      return v("repo");
    default:
      return "";
  }
}

function StatusText({ s }: { s: Source }) {
  if (s.status === "error") return <span className="text-sys-red">Error</span>;
  if (s.status === "ok") return <span className="text-sys-green">Connected</span>;
  return <span className="text-muted-foreground">Not tested</span>;
}

const verifiable = (k: SourceKind) => k === "stellar_contract" || k === "stellar_asset" || k === "github";

export default function SourcesTab({ project }: { project: Project }) {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    ProjectsService.sources(project.id)
      .then((s) => {
        setSources(s);
        setError(null);
      })
      .catch((e) => {
        setSources([]);
        setError(isMissing(e) ? "This server doesn't offer data sources yet." : errorText(e, "Couldn't load the sources"));
      });
  }, [project.id]);
  useEffect(load, [load]);

  const replace = (s: Source) => setSources((prev) => (prev ?? []).map((x) => (x.id === s.id ? s : x)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted-foreground">Where this project's figures come from.</p>
        {!adding && <Button size="sm" onClick={() => setAdding(true)} disabled={!!error && sources?.length === 0}>Add a source</Button>}
      </div>

      {adding && (
        <AddSource
          project={project}
          onCancel={() => setAdding(false)}
          onAdded={(s) => {
            setSources((prev) => [...(prev ?? []), s]);
            setAdding(false);
          }}
        />
      )}

      {error ? (
        <div role="alert" className="glass rounded-lg p-4 text-[13px]">
          <p className="font-medium">Sources unavailable</p>
          <p className="text-[12px] text-muted-foreground">{error}</p>
        </div>
      ) : sources === null ? (
        <div className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" aria-busy="true" />
      ) : sources.length === 0 ? (
        !adding && (
          <div className="glass rounded-lg p-6 text-center">
            <p className="text-[13px] font-medium">No sources yet</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Start with events from your app, or the contract or asset you want reports on.</p>
          </div>
        )
      ) : (
        <ul className="glass divide-y divide-border/60 rounded-lg">
          {sources.map((s) => (
            <SourceRow key={s.id} project={project} source={s} onChange={replace} onDeleted={() => setSources((prev) => (prev ?? []).filter((x) => x.id !== s.id))} />
          ))}
        </ul>
      )}
    </div>
  );
}

function SourceRow({ project, source: s, onChange, onDeleted }: { project: Project; source: Source; onChange: (s: Source) => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [testDetail, setTestDetail] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      toast.error(errorText(e, `${what} failed`));
    } finally {
      setBusy(null);
    }
  };

  const test = () =>
    run("Test", async () => {
      const r = await ProjectsService.testSource(project.id, s.id);
      const detail = typeof r.detail === "string" ? r.detail : r.detail ? JSON.stringify(r.detail) : r.ok ? "Connected." : "Not reachable.";
      setTestDetail(detail);
      onChange({ ...s, status: r.ok ? "ok" : "error", last_error: r.ok ? null : detail, last_checked_at: Math.floor(Date.now() / 1000) });
    });

  const verify = () =>
    run("Verification", async () => {
      if (s.kind === "github") {
        // No signature: the server checks the linked GitHub account against the repo.
        const v = await ProjectsService.verify(project.id, s.id, {});
        if (v) onChange(v);
        toast.success("Ownership verified");
        return;
      }
      const ch = await ProjectsService.verifyChallenge(project.id, s.id);
      if (ch.source) {
        onChange({ ...s, ...ch.source });
        if (ch.source.verified_at) toast.success("Ownership verified");
        return;
      }
      if (!ch.message || !ch.account) throw new Error("The server sent no message to sign");
      toast.message(`Sign the message in Varial with ${ch.account.slice(0, 6)}…${ch.account.slice(-6)}`);
      const signature = await signOwnership(ch.message, ch.account);
      const v = await ProjectsService.verify(project.id, s.id, { challenge_id: ch.challenge_id, signature });
      if (v) onChange(v);
      toast.success("Ownership verified");
    });

  const upload = (file: File) =>
    run("Upload", async () => {
      const r = await ProjectsService.upload(project.id, s.id, file);
      toast.success(r.rows !== undefined ? `${r.rows.toLocaleString()} rows loaded` : "File loaded");
      onChange({ ...s, status: "ok", config: { ...s.config, filename: file.name } });
    });

  const remove = () =>
    run("Delete", async () => {
      await ProjectsService.removeSource(project.id, s.id);
      toast.success("Source and its data deleted");
      onDeleted();
    });

  return (
    <li className="p-4" data-testid={`source-${s.id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[13px] font-medium">{s.name}</p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {s.name !== KIND_LABEL[s.kind] && (KIND_LABEL[s.kind] ?? s.kind)}
            {summary(s) && <>{s.name !== KIND_LABEL[s.kind] && " · "}<span className="break-all font-mono text-[11px]">{summary(s)}</span></>}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-[12px]">
            <StatusText s={s} />
            {s.has_secret && <span className="text-muted-foreground">Credential saved (encrypted)</span>}
            {verifiable(s.kind) && (s.verified_at
              ? <span className="text-sys-green">Owner verified{s.verified_by ? ` by ${s.verified_by.length > 16 ? `${s.verified_by.slice(0, 6)}…${s.verified_by.slice(-4)}` : s.verified_by}` : ""}</span>
              : <span className="text-muted-foreground">Ownership not verified</span>)}
            {s.last_checked_at && <span className="text-muted-foreground">Checked {fmtTime(s.last_checked_at)}</span>}
          </p>
          {s.status === "error" && s.last_error && <p className="mt-1 text-[12px] text-sys-red">{s.last_error}</p>}
          {testDetail && s.status !== "error" && <p className="mt-1 break-words text-[12px] text-muted-foreground">{testDetail}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {s.kind === "file" && (
            <>
              <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => fileRef.current?.click()}>
                {busy === "Upload" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Upload file
              </Button>
            </>
          )}
          {verifiable(s.kind) && !s.verified_at && (
            <Button size="sm" variant="outline" disabled={!!busy} onClick={verify}>
              {busy === "Verification" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Verify ownership
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={!!busy} onClick={test}>
            {busy === "Test" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Test
          </Button>
          <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setConfirmDelete(true)} className="text-sys-red hover:text-sys-red">
            Delete
          </Button>
        </div>
      </div>
      {confirmDelete && (
        <div role="alertdialog" aria-label="Delete source" className="mt-3 flex flex-col gap-2 rounded-md border border-sys-red/40 bg-sys-red/[0.06] p-3 text-[12px] sm:flex-row sm:items-center sm:justify-between">
          <span>Delete this source and its data? Uploaded rows, events and metrics from it are removed. This can't be undone.</span>
          <span className="flex shrink-0 gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep it</Button>
            <Button size="sm" className="bg-sys-red text-white hover:bg-sys-red/90" disabled={busy === "Delete"} onClick={remove}>
              {busy === "Delete" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Delete source and data
            </Button>
          </span>
        </div>
      )}
    </li>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block text-[12px] text-muted-foreground">
      {label}
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground/80">{hint}</span>}
    </label>
  );
}

function AddSource({ project, onAdded, onCancel }: { project: Project; onAdded: (s: Source) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<SourceKind>("events");
  const [name, setName] = useState("");
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setCfg((c) => ({ ...c, [k]: e.target.value }));
  const val = (k: string) => cfg[k] ?? "";

  const config = (): Record<string, unknown> => {
    switch (kind) {
      case "stellar_contract":
        return { contract_id: val("contract_id").trim() };
      case "stellar_asset":
        return { code: val("code").trim(), ...(val("issuer").trim() ? { issuer: val("issuer").trim() } : {}) };
      case "rest":
        return {
          url: val("url").trim(),
          ...(val("openapi_url").trim() ? { openapi_url: val("openapi_url").trim() } : {}),
          auth: val("auth") || "none",
          ...(val("auth") === "api_key_header" ? { header_name: val("header_name").trim() || "X-API-Key" } : {}),
        };
      case "postgres":
        return { host: val("host").trim(), port: Number(val("port") || 5432), database: val("database").trim(), user: val("user").trim(), sslmode: val("sslmode") || "require" };
      case "file":
        return { filename: file?.name ?? "" };
      case "github":
        return { repo: val("repo").trim().replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "") };
      default:
        return {};
    }
  };

  const needsSecret = kind === "postgres" || (kind === "rest" && (val("auth") || "none") !== "none");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body: Parameters<typeof ProjectsService.addSource>[1] = { kind, name: name.trim() || KIND_LABEL[kind], config: config() };
      if (needsSecret && secret) body.secret = kind === "postgres" ? { password: secret } : { token: secret };
      let s = await ProjectsService.addSource(project.id, body);
      setSecret("");
      if (kind === "file" && file) {
        try {
          const r = await ProjectsService.upload(project.id, s.id, file);
          s = { ...s, status: "ok", config: { ...s.config, filename: r.filename ?? file.name } };
          toast.success(r.rows !== undefined ? `Source added, ${r.rows.toLocaleString()} rows loaded` : "Source added and file loaded");
        } catch (err) {
          toast.error(errorText(err, "Source added, but the file couldn't be loaded. Use Upload file on it to try again."));
        }
      } else {
        toast.success("Source added");
      }
      onAdded(s);
    } catch (err) {
      toast.error(errorText(err, "Couldn't add the source"));
    } finally {
      setSaving(false);
    }
  };

  const httpsOk = kind !== "rest" || /^https:\/\//i.test(val("url").trim());

  return (
    <form onSubmit={submit} className="glass space-y-4 rounded-lg p-4" aria-label="Add a source">
      <h2 className="text-[13px] font-semibold">Add a source</h2>
      <fieldset>
        <legend className="mb-2 text-[12px] text-muted-foreground">Kind</legend>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              onClick={() => setKind(k.kind)}
              aria-pressed={kind === k.kind}
              className={cn(
                "rounded-md border p-3 text-left transition-colors",
                kind === k.kind ? "border-primary bg-primary/[0.06]" : "border-border hover:bg-foreground/[0.04]",
              )}
            >
              <span className="block text-[13px] font-medium">{KIND_LABEL[k.kind]}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{k.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={KIND_LABEL[kind]} maxLength={80} />
        </Field>

        {kind === "stellar_contract" && (
          <Field label="Contract id">
            <Input className="font-mono text-xs" value={val("contract_id")} onChange={set("contract_id")} placeholder="C…" pattern="C[A-Z2-7]{55}" required />
          </Field>
        )}
        {kind === "stellar_asset" && (
          <>
            <Field label="Asset code">
              <Input value={val("code")} onChange={set("code")} placeholder="USDC" maxLength={12} required />
            </Field>
            <Field label="Issuer (empty for XLM)">
              <Input className="font-mono text-xs" value={val("issuer")} onChange={set("issuer")} placeholder="G…" pattern="G[A-Z2-7]{55}" />
            </Field>
          </>
        )}
        {kind === "rest" && (
          <>
            <Field label="Endpoint URL" hint={httpsOk ? "https only; private and internal addresses are refused." : "Must start with https://"}>
              <Input value={val("url")} onChange={set("url")} placeholder="https://api.example.com/v1/payments" type="url" required aria-invalid={!httpsOk} />
            </Field>
            <Field label="OpenAPI spec URL (optional)">
              <Input value={val("openapi_url")} onChange={set("openapi_url")} placeholder="https://api.example.com/openapi.json" type="url" />
            </Field>
            <Field label="Authentication">
              <select value={val("auth") || "none"} onChange={set("auth")} className="h-9 w-full rounded-md border border-border bg-foreground/[0.03] px-3 text-sm">
                <option value="none">None</option>
                <option value="bearer">Bearer token</option>
                <option value="api_key_header">API key in a header</option>
              </select>
            </Field>
            {val("auth") === "api_key_header" && (
              <Field label="Header name">
                <Input value={val("header_name")} onChange={set("header_name")} placeholder="X-API-Key" />
              </Field>
            )}
          </>
        )}
        {kind === "postgres" && (
          <>
            <Field label="Host">
              <Input value={val("host")} onChange={set("host")} placeholder="db.xxxx.supabase.co" required />
            </Field>
            <Field label="Port">
              <Input value={val("port")} onChange={set("port")} placeholder="5432" inputMode="numeric" />
            </Field>
            <Field label="Database">
              <Input value={val("database")} onChange={set("database")} placeholder="postgres" required />
            </Field>
            <Field label="Read-only user" hint="Create one with SELECT only. Users that can write are refused.">
              <Input value={val("user")} onChange={set("user")} placeholder="blocra_reader" required />
            </Field>
            <Field label="TLS">
              <select value={val("sslmode") || "require"} onChange={set("sslmode")} className="h-9 w-full rounded-md border border-border bg-foreground/[0.03] px-3 text-sm">
                <option value="require">Require</option>
                <option value="verify-full">Verify certificate</option>
              </select>
            </Field>
          </>
        )}
        {kind === "github" && (
          <Field label="Repository" hint="owner/name. Verified against your linked GitHub account.">
            <Input value={val("repo")} onChange={set("repo")} placeholder="acme/payments-api" required />
          </Field>
        )}
        {needsSecret && (
          <Field label={kind === "postgres" ? "Password" : "Token"} hint="Encrypted on the server and never shown again.">
            <Input type="password" autoComplete="new-password" value={secret} onChange={(e) => setSecret(e.target.value)} required />
          </Field>
        )}
      </div>

      {kind === "events" && (
        <p className="rounded-md bg-foreground/[0.04] p-3 text-[12px] text-muted-foreground">
          After adding it, create a secret API key with <span className="font-mono">events:write</span> on the API keys tab and send events from your backend with the SDK or <span className="font-mono">POST /api/v1/events</span>.
        </p>
      )}
      {kind === "file" && (
        <Field label="File" hint="CSV or JSON, up to 5 MB and 50,000 rows. Uploading again later replaces it.">
          <input
            type="file"
            accept=".csv,.json,text/csv,application/json"
            required
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-[12px] file:mr-3 file:rounded-md file:border-0 file:bg-foreground/[0.08] file:px-3 file:py-1.5 file:text-[12px] file:text-foreground"
          />
        </Field>
      )}

      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving || !httpsOk || (kind === "file" && !file)}>
          {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Add source
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
