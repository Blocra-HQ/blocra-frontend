// API keys for a project: create (token shown once), list, revoke.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ProjectsService,
  READ_SCOPES,
  SCOPES,
  errorText,
  fmtTime,
  isMissing,
  type ApiKey,
  type KeyKind,
  type Project,
  type Scope,
} from "@/services/ProjectsService";
import { cn } from "@/lib/utils";

const SCOPE_HINT: Record<Scope, string> = {
  "events:write": "Send events from your backend",
  "metrics:read": "Read this project's metrics",
  "reports:read": "Read reports",
  "reports:write": "Create reports",
};

function keyState(k: ApiKey): { text: string; cls: string } {
  const now = Date.now() / 1000;
  if (k.revoked_at) return { text: "Revoked", cls: "text-muted-foreground" };
  if (k.expires_at && k.expires_at < now) return { text: "Expired", cls: "text-muted-foreground" };
  return { text: "Active", cls: "text-sys-green" };
}

export default function KeysTab({ project }: { project: Project }) {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [kind, setKind] = useState<KeyKind>("secret");
  const [scopes, setScopes] = useState<Scope[]>(["events:write"]);
  const [expires, setExpires] = useState("90");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    ProjectsService.keys(project.id)
      .then((k) => {
        setKeys(k);
        setError(null);
      })
      .catch((e) => {
        setKeys([]);
        setError(isMissing(e) ? "This server doesn't offer API keys yet." : errorText(e, "Couldn't load the keys"));
      });
  }, [project.id]);
  useEffect(load, [load]);

  const allowed = kind === "publishable" ? READ_SCOPES : [...SCOPES];
  const chooseKind = (k: KeyKind) => {
    setKind(k);
    setScopes((s) => (k === "publishable" ? s.filter((x) => READ_SCOPES.includes(x)).concat(s.some((x) => READ_SCOPES.includes(x)) ? [] : ["metrics:read"]) : s));
  };
  const toggle = (s: Scope) => setScopes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await ProjectsService.createKey(project.id, {
        name: name.trim() || (kind === "secret" ? "Server key" : "Embed key"),
        kind,
        scopes,
        ...(expires !== "never" ? { expires_in_days: Number(expires) } : {}),
      });
      setNewToken(r.token);
      setCopied(false);
      setKeys((prev) => [r.key, ...(prev ?? [])]);
      setCreating(false);
      setName("");
    } catch (err) {
      toast.error(errorText(err, "Couldn't create the key"));
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (k: ApiKey) => {
    try {
      await ProjectsService.revokeKey(project.id, k.id);
      setKeys((prev) => (prev ?? []).map((x) => (x.id === k.id ? { ...x, revoked_at: Math.floor(Date.now() / 1000) } : x)));
      toast.success("Key revoked. Requests with it now fail.");
    } catch (err) {
      toast.error(errorText(err, "Couldn't revoke the key"));
    } finally {
      setConfirmRevoke(null);
    }
  };

  const copy = async () => {
    if (!newToken) return;
    try {
      await navigator.clipboard.writeText(newToken);
      setCopied(true);
    } catch {
      toast.error("Copy failed; select the key and copy it by hand.");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted-foreground">Secret keys stay on your server. Publishable keys can only read, for embeds on your site.</p>
        {!creating && !error && <Button size="sm" onClick={() => setCreating(true)}>Create key</Button>}
      </div>

      {newToken && (
        <div role="status" className="glass space-y-2 rounded-lg border border-sys-orange/40 p-4">
          <p className="text-[13px] font-medium">Copy this key now. It won't be shown again.</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-foreground/[0.05] px-2 py-1.5 font-mono text-[12px]" data-testid="new-token">{newToken}</code>
            <Button size="sm" variant="outline" onClick={copy} aria-label="Copy key">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
          </div>
          <p className="text-[12px] text-muted-foreground">BlocRA stores only a hash of it. If you lose it, revoke it and create a new one.</p>
          <Button size="sm" variant="ghost" onClick={() => setNewToken(null)}>I've saved it</Button>
        </div>
      )}

      {creating && (
        <form onSubmit={create} className="glass space-y-4 rounded-lg p-4" aria-label="Create API key">
          <h2 className="text-[13px] font-semibold">New API key</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-[12px] text-muted-foreground">
              Name
              <Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Production backend" maxLength={60} />
            </label>
            <div className="text-[12px] text-muted-foreground">
              Kind
              <div className="mt-1 grid grid-cols-2 rounded-md border border-border p-0.5" role="group" aria-label="Key kind">
                {(["secret", "publishable"] as KeyKind[]).map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => chooseKind(k)}
                    className={cn("rounded px-2 py-1.5 text-[13px]", kind === k ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-foreground/[0.05]")}>
                    {k === "secret" ? "Secret" : "Publishable"}
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-[12px] text-muted-foreground">
              Expires
              <select value={expires} onChange={(e) => setExpires(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-border bg-foreground/[0.03] px-3 text-sm text-foreground">
                <option value="30">In 30 days</option>
                <option value="90">In 90 days</option>
                <option value="365">In a year</option>
                <option value="never">Never</option>
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="mb-2 text-[12px] text-muted-foreground">Scopes</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SCOPES.map((s) => {
                const disabled = !allowed.includes(s);
                return (
                  <label key={s} className={cn("flex items-start gap-2 rounded-md border border-border p-2.5 text-[12px]", disabled && "opacity-40")}>
                    <input type="checkbox" className="mt-0.5" checked={scopes.includes(s)} disabled={disabled} onChange={() => toggle(s)} />
                    <span><span className="font-mono">{s}</span><span className="block text-muted-foreground">{SCOPE_HINT[s]}</span></span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={saving || scopes.length === 0}>
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Create key
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {error ? (
        <div role="alert" className="glass rounded-lg p-4 text-[13px]">
          <p className="font-medium">API keys unavailable</p>
          <p className="text-[12px] text-muted-foreground">{error}</p>
        </div>
      ) : keys === null ? (
        <div className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" aria-busy="true" />
      ) : keys.length === 0 ? (
        !creating && (
          <div className="glass rounded-lg p-6 text-center">
            <p className="text-[13px] font-medium">No keys yet</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Create a secret key to send events from your backend.</p>
          </div>
        )
      ) : (
        <div className="glass overflow-x-auto rounded-lg">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] text-muted-foreground">
                <th className="px-4 py-2 font-medium">Key</th>
                <th className="px-4 py-2 font-medium">Scopes</th>
                <th className="px-4 py-2 font-medium">Last used</th>
                <th className="px-4 py-2 font-medium">Expires</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => {
                const st = keyState(k);
                return (
                  <tr key={k.id} className="border-b border-border/60 align-top last:border-0">
                    <td className="px-4 py-2.5">
                      <span className="font-medium">{k.name}</span>
                      <span className="block font-mono text-[11px] text-muted-foreground">{k.prefix}… · {k.kind}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">{k.scopes.join(" ")}</td>
                    <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{fmtTime(k.last_used_at)}</td>
                    <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{k.expires_at ? fmtTime(k.expires_at) : "Never"}</td>
                    <td className={cn("px-4 py-2.5", st.cls)}>{st.text}</td>
                    <td className="px-4 py-2.5 text-right">
                      {!k.revoked_at && (confirmRevoke === k.id ? (
                        <span className="inline-flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setConfirmRevoke(null)}>Keep</Button>
                          <Button size="sm" className="bg-sys-red text-white hover:bg-sys-red/90" onClick={() => revoke(k)}>Revoke now</Button>
                        </span>
                      ) : (
                        <Button size="sm" variant="ghost" className="text-sys-red hover:text-sys-red" onClick={() => setConfirmRevoke(k.id)}>Revoke</Button>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
