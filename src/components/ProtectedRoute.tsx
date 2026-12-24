import { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";

interface ProtectedRouteProps {
  children: ReactNode;
  /** Also require the admin role (from ADMIN_EMAILS on the server). */
  admin?: boolean;
}

/** What each personal page is, for the in-app sign-in panel. */
const NEEDS_ACCOUNT: [prefix: string, title: string, why: string][] = [
  ["/app/projects", "Projects", "Projects hold your contracts, assets and data sources, so they belong to an account."],
  ["/app/proof", "Proof Report", "Proof Reports are built from a project's own data, so only its owner can open them here. Anyone can open a report through a share link."],
  ["/app/settings", "Settings", "Settings are saved to your account."],
  ["/app/profile", "Profile", "Your profile and linked sign-in methods live in your account."],
  ["/app/admin", "Admin", "The admin area needs an administrator account."],
];

/**
 * Personal pages only. Signed-out visitors stay in the app: they see what
 * the page is for and a way to sign in (which brings them straight back via
 * ?next=), instead of being bounced to the sign-in screen. Everything else
 * in the app is open without an account. The server checks every request on
 * its own; this only decides what to render.
 */
export function ProtectedRoute({ children, admin = false }: ProtectedRouteProps) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="sr-only">Checking your session…</span>
      </div>
    );
  }

  if (!user) {
    const next = `${location.pathname}${location.search}${location.hash}`;
    const [, title, why] =
      NEEDS_ACCOUNT.find(([p]) => location.pathname.startsWith(p)) ?? ["", "Your account", "This page belongs to an account."];
    return (
      <Page title={title}>
        <section className="glass max-w-2xl rounded-[var(--radius)] p-6" aria-labelledby="needs-account">
          <h2 id="needs-account" className="text-h2">Sign in to use {title.toLowerCase() === "your account" ? "this page" : title}</h2>
          <p className="mt-2 text-body text-muted-foreground">
            {why} The network dashboard, contract analysis, queries, dashboards, traction reports and the Book all work without an account.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild>
              <Link to={`/auth?next=${encodeURIComponent(next)}`}>Sign in or create an account</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/app">Keep exploring <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
          </div>
        </section>
      </Page>
    );
  }

  if (admin && !isAdmin) return <Navigate to="/app" replace />;

  return <>{children}</>;
}
