import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { UserAvatar } from "@/components/UserAvatar";
import { Activity, BadgeCheck, Book, BookOpen, Bot, ChevronRight, Code2, Database, FileBarChart, FolderKanban, Gauge, Home, Layout, LogIn, Settings, ShieldCheck, X } from "lucide-react";

// DESIGN.md §8. Every item is a real page; nothing is decorative.
const SECTIONS = [
  {
    label: "Overview",
    items: [{ name: "Overview", href: "/app", icon: Home, color: "blue", emoji: "🏠", exact: true }],
  },
  {
    label: "Projects",
    items: [
      { name: "Projects", href: "/app/projects", icon: FolderKanban, color: "orange", emoji: "📁" },
      { name: "Reports", href: "/app/reports", icon: FileBarChart, color: "indigo", emoji: "📊" },
    ],
  },
  {
    label: "Network",
    items: [
      { name: "Dashboard", href: "/app/network", icon: Gauge, color: "green", emoji: "🌐" },
      { name: "Agent Payments", href: "/app/agent-payments", icon: Bot, color: "purple", emoji: "🤖" },
    ],
  },
  {
    label: "Contracts",
    items: [{ name: "Contract Analysis", href: "/app/contracts", icon: Activity, color: "teal", emoji: "🔍" }],
  },
  {
    label: "Verify",
    items: [
      { name: "Verified Reports", href: "/verified", icon: BadgeCheck, color: "mint", emoji: "✅" },
      { name: "Verify a file", href: "/verify", icon: ShieldCheck, color: "cyan", emoji: "🛡️" },
    ],
  },
  {
    label: "Build",
    items: [
      { name: "Query Editor", href: "/app/query", icon: Database, color: "pink", emoji: "🗄️" },
      { name: "Dashboard Builder", href: "/app/builder", icon: Layout, color: "yellow", emoji: "🧩" },
      { name: "Library", href: "/app/library", icon: Book, color: "red", emoji: "📚" },
    ],
  },
  {
    label: "Learn",
    items: [
      { name: "The Book", href: "/book", icon: BookOpen, color: "orange", emoji: "📖" },
      { name: "API", href: "/book/api", icon: Code2, color: "indigo", emoji: "🔌" },
    ],
  },
  {
    label: "Settings",
    items: [{ name: "Settings", href: "/app/settings", icon: Settings, color: "gray", emoji: "⚙️" }],
  },
] as const;

/** Shown only to admins (role from the server's ADMIN_EMAILS). */
const ADMIN_SECTION = {
  label: "Admin",
  items: [{ name: "Admin", href: "/app/admin", icon: Gauge, color: "red", emoji: "🧭" }],
} as const;

export function AuthenticatedSidebar({ className }: { className?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const sections = isAdmin ? [...SECTIONS, ADMIN_SECTION] : SECTIONS;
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
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <Link to="/app" onClick={closeSidebar} className="flex items-center gap-3">
              <img src="/logo.svg" alt="" className="h-9 w-9" />
              <span className="text-lg font-semibold tracking-tight">BlocRA</span>
            </Link>
            <Button variant="ghost" size="icon" onClick={closeSidebar} className="lg:hidden" aria-label="Close menu">
              <X className="h-5 w-5" />
            </Button>
          </div>

          <nav ref={navRef} className="relative flex-1 space-y-4 overflow-y-auto px-3 py-4">
            {pill && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 right-3 rounded-lg bg-foreground/[0.08] ring-1 ring-inset ring-foreground/[0.06] transition-all duration-300 ease-out"
                style={{ top: pill.top, height: pill.height }}
              />
            )}
            {sections.map((section) => (
              <div key={section.label}>
                {!(section.items.length === 1 && section.items[0].name === section.label) && (
                  <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">{section.label}</p>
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
                          "group relative flex items-center gap-2.5 rounded-lg px-2 py-1 text-[13.5px] font-medium transition-colors duration-200",
                          active ? "text-foreground" : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.06] text-[17px] leading-none ring-1 ring-inset ring-foreground/[0.06] transition-transform duration-200 group-hover:scale-110 group-active:scale-95"
                          style={{ fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' }}
                        >
                          {item.emoji}
                        </span>
                        {item.name}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-foreground/[0.06] p-3">
            {signedIn ? (
              <button
                type="button"
                onClick={() => {
                  navigate("/app/profile");
                  closeSidebar();
                }}
                className="group flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted"
              >
                <UserAvatar seed={prefs.avatarSeed || user?.avatarSeed || address || "user"} picture={user?.profile_picture} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{user?.displayName ?? "Wallet account"}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {user?.email ?? (address ? `${address.slice(0, 6)}…${address.slice(-6)}` : "")}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </button>
            ) : (
              <Button asChild variant="outline" className="w-full">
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
