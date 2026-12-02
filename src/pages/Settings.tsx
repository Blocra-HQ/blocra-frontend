// Settings: the account (signed in), and preferences kept in this browser
// (anyone). Sections are a side list on wide screens and a scrollable tab
// row on phones; ?tab=<id> opens one directly.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  Copy,
  Dices,
  ExternalLink,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  User,
  Wallet,
  LifeBuoy,
} from "lucide-react";
import { toast } from "sonner";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useChain } from "@/contexts/ChainContext";
import { usePreferences, DEFAULT_PREFERENCES } from "@/contexts/PreferencesContext";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { SUPPORTED_CHAINS } from "@/config/chains";
import { API_CONFIG, buildApiUrl } from "@/config/api";
import { EXPLORER_URL, STELLAR_NETWORK } from "@/integrations/stellar-network";
import { REGISTRY_EXPLORER_URL } from "@/integrations/report-registry";
import { TractionReportService } from "@/services/TractionReportService";
import { PRESETS } from "@/lib/reportPeriod";
import { GeneratedAvatar, UserAvatar } from "@/components/UserAvatar";
import { apiClient, api } from "@/lib/api";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "account", label: "Account", icon: User },
  { id: "security", label: "Security", icon: KeyRound },
  { id: "wallet", label: "Wallet", icon: Wallet },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "data", label: "Data & display", icon: SlidersHorizontal },
  { id: "network", label: "Network & RPC", icon: Server },
  { id: "help", label: "Help & feedback", icon: LifeBuoy },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const errText = (e: unknown) => (e instanceof Error ? e.message.replace(/^(Bad request|Unauthorized): /, "") : "Request failed");

/* ---------- small building blocks ---------- */

function Panel({ title, description, children, footer, danger }: { title: string; description?: string; children: ReactNode; footer?: ReactNode; danger?: boolean }) {
  return (
    <section className={cn("rounded-xl border bg-card", danger && "border-destructive/40")}>
      <div className="p-4 sm:p-6">
        <h3 className={cn("text-base font-semibold", danger && "text-destructive")}>{title}</h3>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        <div className="mt-4 space-y-4">{children}</div>
      </div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/30 px-4 py-3 sm:px-6">{footer}</div>}
    </section>
  );
}

/** A label and description on the left, the control on the right (stacked on phones). */
function Row({ label, description, children }: { label: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: React.ElementType }[] }) {
  return (
    <div className="inline-flex rounded-lg border bg-muted/50 p-0.5" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-all",
            value === o.value ? "bg-background shadow-sm font-medium" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.icon && <o.icon className="h-4 w-4" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check className="mr-1.5 h-4 w-4 text-green-600" /> : <Copy className="mr-1.5 h-4 w-4" />}
      {done ? "Copied" : label}
    </Button>
  );
}

function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center">
      <LogIn className="h-8 w-8 text-muted-foreground" />
      <p className="font-medium">Sign in to manage your {what}</p>
      <p className="max-w-sm text-sm text-muted-foreground">Use an email and password, or the wallet button at the top to sign in with Freighter.</p>
      <Button asChild>
        <Link to="/auth">Sign in or create an account</Link>
      </Button>
    </div>
  );
}

/* ---------- sections ---------- */

function AccountSection() {
  const { user, updateProfile, refreshProfile } = useAuth();
  const { prefs, setPref } = usePreferences();
  const { address } = useStellarWallet();
  const [name, setName] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(user?.username ?? "");
    setEmail(user?.email ?? "");
  }, [user?.username, user?.email]);

  if (!user && !address) return <SignInPrompt what="account" />;

  const baseSeed = user?.avatarSeed || address || "user";
  const savedGenerated = user?.profile_picture?.startsWith("generated:") ? user.profile_picture.slice(10) : null;
  const uploaded = user?.profile_picture && !savedGenerated ? user.profile_picture : null;
  const seed = savedGenerated || prefs.avatarSeed || baseSeed;

  // Signed in: the choice is saved to the account (all devices); with a
  // wallet only, in this browser.
  const chooseAvatar = async (s: string) => {
    setPref("avatarSeed", s === baseSeed ? "" : s);
    if (!user) return;
    const { error } = await updateProfile({ profile_picture: s === baseSeed ? "" : `generated:${s}` });
    if (error) toast.error(`Could not save the avatar: ${errText(error)}`);
  };
  const dirty = (name.trim() || null) !== (user?.username ?? null) || (email.trim() || null) !== (user?.email ?? null);

  const save = async () => {
    setSaving(true);
    const { error } = await updateProfile({ username: name.trim(), ...(email.trim() ? { email: email.trim() } : {}) });
    setSaving(false);
    if (error) toast.error(`Could not save: ${errText(error)}`);
    else toast.success("Profile saved");
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast.error("Use a PNG, JPEG or WebP image");
    if (file.size > 5 * 1024 * 1024) return toast.error("The image must be under 5 MB");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const token = localStorage.getItem("auth_token");
      const res = await fetch(buildApiUrl("auth/upload-profile-image"), { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || `Upload failed (${res.status})`);
      await refreshProfile();
      toast.success("Photo updated");
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    const { error } = await updateProfile({ profile_picture: "" });
    if (error) toast.error(errText(error));
    else toast.success("Photo removed; your generated avatar is back");
  };

  const shuffles = [0, 1, 2, 3, 4, 5].map((i) => (i === 0 ? baseSeed : `${baseSeed}#${i}`));

  return (
    <div className="space-y-6">
      <Panel title="Avatar" description="Upload a photo, or pick a generated avatar. Generated ones are unique to your account.">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <UserAvatar seed={seed} picture={uploaded} size="xl" className="ring-4 ring-background shadow-lg animate-pop-in" key={uploaded ?? seed} />
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading || !user}>
                {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />} Upload photo
              </Button>
              {uploaded && (
                <Button variant="ghost" size="sm" onClick={removePhoto}>
                  Remove photo
                </Button>
              )}
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            {!uploaded && (
              <div>
                <p className="mb-2 text-xs text-muted-foreground">Or choose one:</p>
                <div className="flex flex-wrap items-center gap-2">
                  {shuffles.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => chooseAvatar(s)}
                      className={cn("h-10 w-10 overflow-hidden rounded-full ring-2 transition-transform hover:scale-110", seed === s ? "ring-primary" : "ring-transparent")}
                      aria-label="Use this avatar"
                    >
                      <GeneratedAvatar seed={s} className="h-full w-full" />
                    </button>
                  ))}
                  <Button variant="ghost" size="icon" onClick={() => chooseAvatar(`${baseSeed}~${Math.random().toString(36).slice(2, 8)}`)} aria-label="Another random avatar" title="Random">
                    <Dices className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </Panel>

      {user && (
        <Panel
          title="Profile"
          description="How you appear in BlocRA."
          footer={
            <Button onClick={save} disabled={!dirty || saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save changes
            </Button>
          }
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="display-name">Display name</Label>
              <Input id="display-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={user.displayName} maxLength={60} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              {!user.email && <p className="text-xs text-muted-foreground">Add an email to also sign in with a password.</p>}
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}

function SecuritySection() {
  const { user, signOut } = useAuth();
  const wallet = useStellarWallet();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteText, setDeleteText] = useState("");

  if (!user && !wallet.isAuthenticated) return <SignInPrompt what="security settings" />;

  const mismatch = confirm.length > 0 && next !== confirm;
  const canSave = next.length >= 8 && next === confirm;

  const changePassword = async () => {
    setBusy(true);
    try {
      await apiClient.request("/auth/password", { method: "PUT", body: JSON.stringify({ current_password: current || undefined, new_password: next }) });
      toast.success("Password updated");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (e) {
      toast.error(`Could not change the password: ${errText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      await apiClient.request("/auth/account", { method: "DELETE", body: JSON.stringify({ password: deletePassword || undefined }) });
      setDeleteOpen(false);
      await signOut();
      wallet.disconnectWallet();
      toast.success("Account deleted. Your saved queries and dashboards were removed.");
      navigate("/");
    } catch (e) {
      toast.error(`Could not delete the account: ${errText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    await signOut();
    wallet.logout();
    toast.success("Signed out");
    navigate("/auth");
  };

  return (
    <div className="space-y-6">
      <Panel
        title="Password"
        description="Change your password, or set one if you signed up with a wallet or Google. At least 8 characters."
        footer={
          <Button onClick={changePassword} disabled={!canSave || busy}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Update password
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Current password</Label>
            <Input id="current-password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Leave empty if you have none" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            {next.length > 0 && next.length < 8 && <p className="text-xs text-destructive">At least 8 characters</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            {mismatch && <p className="text-xs text-destructive">The passwords don't match</p>}
          </div>
        </div>
      </Panel>

      <Panel title="Session" description="Sign out of BlocRA in this browser. Your preferences stay here.">
        <Row label="Signed in" description={user?.email ?? (wallet.address ? `Wallet ${wallet.address.slice(0, 6)}…${wallet.address.slice(-6)}` : undefined)}>
          <Button variant="outline" onClick={signOutEverywhere}>
            <LogOut className="mr-1.5 h-4 w-4" /> Sign out
          </Button>
        </Row>
      </Panel>

      <Panel title="Delete account" description="Removes your account, saved queries and dashboards for good. Reports already published on Stellar stay on-chain." danger>
        <Row label="Delete this account" description="This can't be undone.">
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="mr-1.5 h-4 w-4" /> Delete account
          </Button>
        </Row>
      </Panel>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" /> Delete your account?
            </DialogTitle>
            <DialogDescription>Your account, saved queries and dashboards are deleted permanently. Type DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Your password (if you have one)" type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
            <Input placeholder="Type DELETE" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={deleteText !== "DELETE" || busy} onClick={deleteAccount}>
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WalletSection() {
  const wallet = useStellarWallet();
  const { refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel title="Freighter" description="BlocRA uses the Freighter browser wallet to sign you in and to publish reports on Stellar. It never asks for your secret key.">
        {wallet.address ? (
          <>
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center">
              <UserAvatar seed={wallet.address} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{wallet.isAuthenticated ? "Connected and signed in" : "Connected"}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">{wallet.address}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={wallet.address} />
                <Button variant="outline" size="sm" asChild>
                  <a href={`${EXPLORER_URL}/account/${wallet.address}`} target="_blank" rel="noreferrer">
                    Explorer <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!wallet.isAuthenticated && (
                <Button disabled={busy} onClick={() => run(async () => { await wallet.signIn(); await refreshProfile(); }, "Signed in with your wallet")}>
                  Sign in with this wallet
                </Button>
              )}
              <Button variant="outline" onClick={() => { wallet.disconnectWallet(); toast.success("Wallet disconnected"); }}>
                Disconnect
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">No wallet connected.</p>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => run(() => wallet.connectWallet(), "Wallet connected")}>
                {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Connect Freighter
              </Button>
              <Button variant="outline" asChild>
                <a href="https://www.freighter.app/" target="_blank" rel="noreferrer">
                  Get Freighter <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>
        )}
      </Panel>
      <Panel title="Report registry" description="Where “Publish on Stellar” records report files.">
        <Row label="Network" description="Freighter must be on the same network to publish.">
          <span className="rounded-md bg-muted px-2 py-1 text-sm font-medium capitalize">{STELLAR_NETWORK}</span>
        </Row>
        <Row label="Registry contract">
          <Button variant="outline" size="sm" asChild>
            <a href={REGISTRY_EXPLORER_URL} target="_blank" rel="noreferrer">
              View on explorer <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
          </Button>
        </Row>
      </Panel>
    </div>
  );
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const { prefs, setPref } = usePreferences();
  const themes = [
    { value: "light", label: "Light", icon: Sun, preview: "bg-white border-zinc-200", bar: "bg-zinc-900" },
    { value: "dark", label: "Dark", icon: Moon, preview: "bg-zinc-950 border-zinc-800", bar: "bg-zinc-100" },
    { value: "system", label: "System", icon: Monitor, preview: "bg-gradient-to-r from-white from-50% to-zinc-950 to-50% border-zinc-300", bar: "bg-zinc-500" },
  ] as const;
  return (
    <div className="space-y-6">
      <Panel title="Theme">
        <div className="grid grid-cols-3 gap-3">
          {themes.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTheme(t.value)}
              className={cn("lift rounded-xl border-2 p-2 text-left", theme === t.value ? "border-primary" : "border-transparent hover:border-border")}
              aria-pressed={theme === t.value}
            >
              <div className={cn("h-16 rounded-lg border p-2 sm:h-20", t.preview)}>
                <div className={cn("h-1.5 w-1/2 rounded-full", t.bar)} />
                <div className={cn("mt-1.5 h-1.5 w-1/3 rounded-full opacity-50", t.bar)} />
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium">
                <t.icon className="h-4 w-4" /> {t.label}
              </p>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Motion and layout">
        <Row label="Animations" description="Reduced keeps everything still; System follows your device's setting.">
          <Segmented value={prefs.motion} onChange={(v) => setPref("motion", v)} options={[{ value: "system", label: "System" }, { value: "full", label: "On" }, { value: "reduced", label: "Reduced" }]} />
        </Row>
        <Row label="Density" description="Compact fits more on the screen.">
          <Segmented value={prefs.density} onChange={(v) => setPref("density", v)} options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]} />
        </Row>
      </Panel>
    </div>
  );
}

function DataSection() {
  const { prefs, setPref } = usePreferences();
  const { currentChain, switchChain } = useChain();
  return (
    <div className="space-y-6">
      <Panel title="Defaults" description="What pages open with.">
        <Row label="Chain" description="Used by the dashboard and Contract Analysis.">
          <Select value={currentChain.id} onValueChange={switchChain}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {SUPPORTED_CHAINS.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Report time frame" description="The period the Reports page starts with.">
          <Select value={prefs.defaultReportRange} onValueChange={(v) => setPref("defaultReportRange", v)}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRESETS.map((p) => (
                <SelectItem key={p.range} value={p.range}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Panel>
      <Panel title="Display">
        <Row label="Times" description="Reports always use UTC dates.">
          <Segmented value={prefs.timeZone} onChange={(v) => setPref("timeZone", v)} options={[{ value: "local", label: "My time zone" }, { value: "utc", label: "UTC" }]} />
        </Row>
        <Row label="Large numbers" description="Shorten figures over 10,000 on the dashboard, e.g. 1.2M.">
          <Switch checked={prefs.compactNumbers} onCheckedChange={(v) => setPref("compactNumbers", v)} aria-label="Shorten large numbers" />
        </Row>
        <Row label="Dashboard refresh" description="Automatic: every 10 s on Stellar, 30 s on other chains.">
          <Select value={String(prefs.refreshSeconds)} onValueChange={(v) => setPref("refreshSeconds", Number(v))}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-1">Automatic</SelectItem>
              <SelectItem value="15">Every 15 seconds</SelectItem>
              <SelectItem value="30">Every 30 seconds</SelectItem>
              <SelectItem value="60">Every minute</SelectItem>
              <SelectItem value="0">Off</SelectItem>
            </SelectContent>
          </Select>
        </Row>
      </Panel>
    </div>
  );
}

function NetworkSection() {
  const { prefs, setPref } = usePreferences();
  const [chainId, setChainId] = useState("stellar");
  const [url, setUrl] = useState(prefs.customRpcs.stellar ?? "");
  const [testing, setTesting] = useState(false);
  const [backend, setBackend] = useState<{ state: "idle" | "checking" | "ok" | "error"; detail?: string }>({ state: "idle" });
  const [signer, setSigner] = useState<string | null>(null);
  const chain = SUPPORTED_CHAINS.find((c) => c.id === chainId)!;

  useEffect(() => setUrl(prefs.customRpcs[chainId] ?? ""), [chainId, prefs.customRpcs]);
  useEffect(() => {
    TractionReportService.signingKey().then((k) => setSigner(k.signer)).catch(() => setSigner(null));
  }, []);

  const probe = (type: string) =>
    type === "stellar" ? { method: "getLatestLedger" } : type === "starknet" ? { method: "starknet_chainId", params: [] } : type === "solana" ? { method: "getSlot", params: [] } : type === "cosmos" ? { method: "status", params: {} } : { method: "eth_chainId", params: [] };

  const test = async () => {
    setTesting(true);
    try {
      const res = await fetch(url.trim(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...probe(chain.type) }), signal: AbortSignal.timeout(8000) });
      const body = await res.json();
      if (!res.ok || body.error || body.result === undefined) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
      toast.success(`${chain.name} RPC answered`);
      return true;
    } catch (e) {
      toast.error(`No answer from that RPC: ${errText(e)}`);
      return false;
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    const value = url.trim();
    if (value && !/^https:\/\//.test(value)) return toast.error("Use an https:// URL");
    if (value && !(await test())) return;
    const next = { ...prefs.customRpcs };
    if (value) next[chainId] = value;
    else delete next[chainId];
    setPref("customRpcs", next);
    toast.success(value ? `Using your RPC for ${chain.name}` : `Back to the built-in RPCs for ${chain.name}`);
  };

  const checkBackend = async () => {
    setBackend({ state: "checking" });
    const started = performance.now();
    try {
      const res = await fetch(buildApiUrl("health"), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setBackend({ state: "ok", detail: `answered in ${Math.round(performance.now() - started)} ms` });
    } catch (e) {
      setBackend({ state: "error", detail: errText(e) });
    }
  };

  const custom = Object.entries(prefs.customRpcs);

  return (
    <div className="space-y-6">
      <Panel
        title="Your own RPC"
        description="Contract Analysis and the connection indicator in this browser try your RPC first, then the built-in ones. Dashboards and reports come from the BlocRA backend and are not affected."
        footer={
          <>
            <Button variant="outline" onClick={test} disabled={!url.trim() || testing}>
              {testing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Test
            </Button>
            <Button onClick={save} disabled={testing}>
              Save
            </Button>
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
          <div className="space-y-1.5">
            <Label>Chain</Label>
            <Select value={chainId} onValueChange={setChainId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {SUPPORTED_CHAINS.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rpc-url">RPC URL</Label>
            <Input id="rpc-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={chain.rpcs[0] ?? "https://…"} className="font-mono text-xs" />
            <p className="text-xs text-muted-foreground">Leave empty and save to use the built-in list ({chain.rpcs.length} endpoints).</p>
          </div>
        </div>
        {custom.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">In use</p>
            {custom.map(([id, u]) => (
              <div key={id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{SUPPORTED_CHAINS.find((c) => c.id === id)?.name ?? id}</span>
                  <span className="ml-2 truncate font-mono text-xs text-muted-foreground">{u}</span>
                </span>
                <Button variant="ghost" size="sm" onClick={() => { const n = { ...prefs.customRpcs }; delete n[id]; setPref("customRpcs", n); }}>
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="BlocRA backend">
        <Row label="API" description={<span className="font-mono">{API_CONFIG.apiUrl}</span>}>
          <div className="flex items-center gap-3">
            {backend.state === "ok" && <span className="text-xs text-green-600">Online, {backend.detail}</span>}
            {backend.state === "error" && <span className="text-xs text-destructive">Unreachable: {backend.detail}</span>}
            <Button variant="outline" size="sm" onClick={checkBackend} disabled={backend.state === "checking"}>
              {backend.state === "checking" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Check
            </Button>
          </div>
        </Row>
        <Row label="Report signing key" description={signer ? <span className="break-all font-mono">{signer}</span> : "Not available"}>
          {signer && <CopyButton text={signer} />}
        </Row>
      </Panel>
    </div>
  );
}

function HelpSection() {
  const { prefs, setPref, startTour, resetPrefs } = usePreferences();
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    try {
      await api.post("/feedback/submit", { name: user?.displayName ?? "Anonymous", feedback: message.trim(), user_email: user?.email ?? undefined, page: "/settings" });
      toast.success("Thanks! Your feedback was sent.");
      setMessage("");
    } catch (e) {
      toast.error(`Could not send: ${errText(e)}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel title="Getting started">
        <Row label="Tour" description="A one-minute walk through the app.">
          <Button variant="outline" onClick={startTour}>
            Start the tour
          </Button>
        </Row>
        <Row label="Page tips" description="Short how-tos at the top of pages.">
          <Switch checked={prefs.showHints} onCheckedChange={(v) => setPref("showHints", v)} aria-label="Show page tips" />
        </Row>
        {prefs.dismissedTips.length > 0 && (
          <Row label="Dismissed tips" description={`${prefs.dismissedTips.length} hidden`}>
            <Button variant="ghost" size="sm" onClick={() => setPref("dismissedTips", [])}>
              Show them again
            </Button>
          </Row>
        )}
        <Row label="Documentation">
          <Button variant="outline" asChild>
            <Link to="/docs">Open the docs</Link>
          </Button>
        </Row>
      </Panel>
      <Panel
        title="Send feedback"
        description="Found a bug or missing something? Tell us."
        footer={
          <Button onClick={send} disabled={message.trim().length < 5 || sending}>
            {sending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Send
          </Button>
        }
      >
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What happened, or what would help?" rows={4} maxLength={2000} />
      </Panel>
      <Panel title="Command line" description="Generate and verify reports from a terminal or CI with the blocra CLI.">
        <div className="space-y-2">
          {["cargo install --git https://github.com/Blocra-HQ/blocra-cli --locked", `blocra init --api ${API_CONFIG.baseUrl}`, "blocra verify report.md"].map((cmd) => (
            <div key={cmd} className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2">
              <code className="truncate text-xs">{cmd}</code>
              <CopyButton text={cmd} label="Copy" />
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Reset" description="Put every preference in this browser back to its default. Your account is not affected.">
        <Row label="Reset preferences">
          <Button
            variant="outline"
            onClick={() => {
              resetPrefs();
              toast.success("Preferences reset");
            }}
            disabled={JSON.stringify({ ...prefs, tour: "done" }) === JSON.stringify({ ...DEFAULT_PREFERENCES, tour: "done" })}
          >
            <RotateCcw className="mr-1.5 h-4 w-4" /> Reset
          </Button>
        </Row>
      </Panel>
    </div>
  );
}

/* ---------- page ---------- */

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  // Old links used ?tab=profile / ?tab=wallets.
  const alias: Record<string, SectionId> = { profile: "account", wallets: "wallet" };
  const tab: SectionId = (SECTIONS.find((s) => s.id === requested)?.id ?? alias[requested ?? ""] ?? "account") as SectionId;
  const setTab = (id: SectionId) => setParams({ tab: id }, { replace: true });
  const section = SECTIONS.find((s) => s.id === tab)!;

  return (
    <Page title="Settings" subtitle="Your account and how BlocRA works for you">
      <div className="grid gap-6 lg:grid-cols-[15rem_1fr]">
        <nav className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0" aria-label="Settings sections">
          <div className="flex gap-1 lg:sticky lg:top-20 lg:flex-col">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setTab(s.id)}
                aria-current={tab === s.id ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
                  tab === s.id ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <s.icon className="h-4 w-4" /> {s.label}
              </button>
            ))}
          </div>
        </nav>
        <div key={tab} className="min-w-0 animate-fade-up">
          <div className="mb-4 flex items-center gap-2">
            <section.icon className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-xl font-semibold">{section.label}</h2>
          </div>
          {tab === "account" && <AccountSection />}
          {tab === "security" && <SecuritySection />}
          {tab === "wallet" && <WalletSection />}
          {tab === "appearance" && <AppearanceSection />}
          {tab === "data" && <DataSection />}
          {tab === "network" && <NetworkSection />}
          {tab === "help" && <HelpSection />}
        </div>
      </div>
    </Page>
  );
}

