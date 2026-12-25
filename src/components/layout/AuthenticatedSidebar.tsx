import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { UserAvatar } from "@/components/UserAvatar";
import { Activity, BadgeCheck, Book, BookOpen, Bot, Code2, Database, FileBarChart, FolderKanban, Gauge, Home, Layout, LogIn, Settings, ShieldCheck, X } from "lucide-react";

// DESIGN.md §8. Every item is a real page; nothing is decorative.
// Four groups and compact rows so the whole list fits without scrolling;
// Settings sits beside the account at the bottom.
const SECTIONS = [
  {
    label: "Workspace",
    items: [
      { name: "Overview", href: "/app", icon: Home, exact: true },
      { name: "Projects", href: "/app/projects", icon: FolderKanban },
      { name: "Reports", href: "/app/reports", icon: FileBarChart },
    ],
  },
  {
    label: "Explore",
    items: [
      { name: "Network", href: "/app/network", icon: Gauge },
      { name: "Contracts", href: "/app/contracts", icon: Activity },
      { name: "Agent Payments", href: "/app/agent-payments", icon: Bot },
    ],
  },
  {
    label: "Build",
    items: [
      { name: "Query Editor", href: "/app/query", icon: Database },
      { name: "Dashboard Builder", href: "/app/builder", icon: Layout },
      { name: "Library", href: "/app/library", icon: Book },
    ],
  },
  {
    label: "Verify and learn",
    items: [
      { name: "Verified Reports", href: "/verified", icon: BadgeCheck },
      { name: "Verify a file", href: "/verify", icon: ShieldCheck },
      { name: "The Book", href: "/book", icon: BookOpen },
      { name: "API", href: "/book/api", icon: Code2 },
    ],
  },
] as const;

export function AuthenticatedSidebar({ className }: { className?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const sections = SECTIONS;
  const { address } = useStellarWallet();
  const { prefs } = usePreferences();
  const { isOpen, closeSidebar } = useSidebar();
  const signedIn = !!user;

  const isActive = (href: string, exact?: boolean) => {
    const p = location.pathname;
    if (exact) return p === href || p === `${href}/`;
    // "/book" must not light up for "/book/api".
    const others = SECTIONS.flatMap((s) => s.items.map((i) => i.href)).filter((h) => h !== href && h.startsWith(href));
    return (p === href || p.startsWith(`${href}/`)) && !others.some((h) => p === h || p.startsWith(`${h}/`));
  };

  // A highlight that slides to the active page.
  const navRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    // offsetTop is layout-based, so transforms and scrolling don't skew it.
    const place = () => {
      const el = navRef.current?.querySelector<HTMLElement>('a[aria-current="page"]');
      setPill(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [location.pathname]);

  return (
    <>
      {/* Backdrop on small screens */}
      <div
        className={cn(
          "fixed inset-0 z-30 bg-background/70 backdrop-blur-sm transition-opacity duration-300 lg:hidden print:hidden",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={closeSidebar}
        aria-hidden="true"
      />

      <aside
        className={cn(
          "fixed left-0 top-0 z-40 h-[100dvh] w-64 glass-strong border-r text-sidebar-foreground transition-transform duration-300 ease-out print:hidden",
          isOpen ? "translate-x-0 shadow-2xl lg:shadow-none" : "-translate-x-full lg:translate-x-0",
          className,
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-14 items-center justify-between gap-3 border-b border-foreground/[0.06] px-4">
            <Link to="/app" onClick={closeSidebar} className="flex items-center gap-3">
              <img src="/mark.svg" alt="" className="h-7 w-7" />
              <span className="text-base font-semibold tracking-tight text-foreground">BlocRA</span>
            </Link>
            <Button variant="ghost" size="icon" onClick={closeSidebar} className="lg:hidden" aria-label="Close menu">
              <X className="h-5 w-5" />
            </Button>
          </div>

          <nav ref={navRef} className="no-scrollbar relative flex-1 space-y-3.5 overflow-y-auto px-3 py-2">
            {pill && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 right-3 rounded-lg bg-foreground/[0.08] ring-1 ring-inset ring-foreground/[0.06] transition-all duration-300 ease-out"
                style={{ top: pill.top, height: pill.height }}
              />
            )}
            {sections.map((section) => (
              <div key={section.label}>
                {(
                  <p className="mb-0.5 px-2.5 text-[11px] font-semibold text-muted-foreground/80">{section.label}</p>
                )}
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const active = isActive(item.href, "exact" in item && item.exact);
                    return (
                      <Link
                        key={item.href}
                        to={item.href}
                        onClick={closeSidebar}
                        data-tour={`nav-${item.href}`}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors duration-200",
                          active ? "text-foreground" : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                        )}
                      >
                        <item.icon
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className={cn("h-[17px] w-[17px] shrink-0 transition-colors", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")}
                        />
                        {item.name}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className={cn("flex items-center gap-1 border-t border-foreground/[0.06] p-2", !signedIn && "lg:hidden")}>
            {signedIn ? (
              <>
              <button
                type="button"
                onClick={() => {
                  navigate("/app/profile");
                  closeSidebar();
                }}
                className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-muted"
              >
                <UserAvatar seed={prefs.avatarSeed || user?.avatarSeed || address || "user"} picture={user?.profile_picture} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{user?.displayName ?? "Wallet account"}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {user?.email ?? (address ? `${address.slice(0, 6)}…${address.slice(-6)}` : "")}
                  </span>
                </span>
              </button>
              <Link
                to="/app/settings"
                onClick={closeSidebar}
                data-tour="nav-/app/settings"
                aria-label="Settings"
                title="Settings"
                aria-current={location.pathname.startsWith("/app/settings") ? "page" : undefined}
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-muted",
                  location.pathname.startsWith("/app/settings") ? "bg-foreground/[0.08] text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </Link>
              </>
            ) : (
              <Button asChild variant="outline" className="w-full lg:hidden">
                <Link to={`/auth?next=${encodeURIComponent(location.pathname)}`} onClick={closeSidebar}>
                  <LogIn className="mr-2 h-4 w-4" /> Sign in or create an account
                </Link>
              </Button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
