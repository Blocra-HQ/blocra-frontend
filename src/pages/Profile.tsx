// Profile: who you are in BlocRA and what you've saved, with shortcuts to
// the places you use most. Editing lives in Settings.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Book, Compass, Database, ExternalLink, FileBarChart, Layout, LogIn, Settings as SettingsIcon, ShieldCheck, Wallet } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAvatar } from "@/components/UserAvatar";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { useAuth } from "@/contexts/AuthContext";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { EXPLORER_URL } from "@/integrations/stellar-network";
import { api } from "@/lib/api";

export default function Profile() {
  const { user, loading } = useAuth();
  const wallet = useStellarWallet();
  const { prefs, startTour } = usePreferences();
  const [dashboards, setDashboards] = useState<number | null>(null);
  const signedIn = !!user || wallet.isAuthenticated;
  const queries = (() => {
    try {
      return JSON.parse(localStorage.getItem("saved_queries") || "[]").filter((q: { name?: string }) => q.name && !q.name.startsWith("Query ")).length;
    } catch {
      return 0;
    }
  })();

  useEffect(() => {
    if (!signedIn) return;
    api
      .get("/dashboard-builder")
      .then((res: { dashboards?: unknown[] }) => setDashboards(res?.dashboards?.length ?? 0))
      .catch(() => setDashboards(null));
  }, [signedIn]);

  if (loading) {
    return (
      <Page title="Profile">
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      </Page>
    );
  }

  if (!signedIn) {
    return (
      <Page title="Profile">
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center animate-fade-up">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
            <LogIn className="h-7 w-7" />
          </span>
          <h2 className="text-xl font-semibold">You're not signed in</h2>
          <p className="text-muted-foreground">Sign in to save queries and dashboards and to set up your profile. Everything else works without an account.</p>
          <div className="flex gap-2">
            <Button asChild>
              <Link to="/auth">Sign in or create an account</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/app">Explore first</Link>
            </Button>
          </div>
        </div>
      </Page>
    );
  }

  const name = user?.displayName ?? "Wallet account";
  const seed = prefs.avatarSeed || user?.avatarSeed || wallet.address || "user";
  const address = user?.wallet_address || wallet.address;

  const stats = [
    { label: "Saved queries", value: queries, icon: Database, to: "/app/library" },
    { label: "Dashboards", value: dashboards ?? "—", icon: Layout, to: "/app/library" },
    { label: "Wallet", value: address ? "Linked" : "Not linked", icon: Wallet, to: "/app/settings?tab=wallet" },
  ];

  const shortcuts = [
    { to: "/app/contracts", icon: Activity, title: "Analyze a contract" },
    { to: "/app/reports", icon: FileBarChart, title: "Build a traction report" },
    { to: "/verify", icon: ShieldCheck, title: "Verify a report" },
    { to: "/app/query", icon: Database, title: "Write a query" },
    { to: "/app/library", icon: Book, title: "Open your library" },
  ];

  return (
    <Page title="Profile" subtitle="Your account at a glance">
      <Card className="overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-sky-500/30 via-indigo-500/30 to-teal-500/30 sm:h-32" />
        <CardContent className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5">
            <UserAvatar seed={seed} picture={user?.profile_picture} size="xl" className="ring-4 ring-background shadow-xl animate-pop-in" />
            <div className="pb-1">
              <h2 className="text-2xl font-bold tracking-tight">{name}</h2>
              <p className="text-sm text-muted-foreground">{user?.email ?? "Signed in with a Stellar wallet"}</p>
              {address && (
                <a href={`${EXPLORER_URL}/account/${address}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground">
                  {address.slice(0, 6)}…{address.slice(-6)} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
          <div className="flex gap-2 pb-1">
            <Button variant="outline" asChild>
              <Link to="/app/settings?tab=account">
                <SettingsIcon className="mr-1.5 h-4 w-4" /> Edit profile
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3 stagger">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="lift rounded-xl border bg-card p-5">
            <s.icon className="h-5 w-5 text-muted-foreground" />
            <p className="mt-3 text-2xl font-bold tabular-nums"><AnimatedNumber value={s.value} /></p>
            <p className="text-sm text-muted-foreground">{s.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Jump back in</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {shortcuts.map((s) => (
              <Link key={s.to} to={s.to} className="group flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-muted transition-transform group-hover:scale-105">
                  <s.icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium">{s.title}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New to BlocRA?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>The tour shows where everything is in about a minute.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={startTour}>
                <Compass className="mr-1.5 h-4 w-4" /> Take the tour
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/book">Read the docs</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Page>
  );
}
