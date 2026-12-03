import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { ChainSelector } from "@/components/ChainSelector";
import { UserAvatar } from "@/components/UserAvatar";
import { Activity, Book, BookOpen, ChevronRight, Database, FileBarChart, Home, Layout, LogIn, Settings, ShieldCheck, X } from "lucide-react";

const SECTIONS = [
  {
    label: "Explore",
    items: [
      { name: "Dashboard", href: "/", icon: Home },
      { name: "Contract Analysis", href: "/contract-events-eda", icon: Activity },
    ],
  },
  {
    label: "Reports",
    items: [
      { name: "Reports", href: "/reports", icon: FileBarChart },
      { name: "Verify Report", href: "/verify-report", icon: ShieldCheck },
    ],
  },
  {
    label: "Build",
    items: [
      { name: "Query Editor", href: "/query", icon: Database },
      { name: "Dashboard Builder", href: "/builder", icon: Layout },
      { name: "Library", href: "/library", icon: Book },
    ],
  },
  {
    label: "Help & you",
    items: [
      { name: "Docs", href: "/docs", icon: BookOpen },
      { name: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export function AuthenticatedSidebar({ className }: { className?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { address, isAuthenticated } = useStellarWallet();
  const { prefs } = usePreferences();
  const { isOpen, closeSidebar } = useSidebar();
  const signedIn = !!user || isAuthenticated;

  const isActive = (href: string) => (href === "/" ? location.pathname === "/" : location.pathname.startsWith(href));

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
          "fixed left-0 top-0 z-40 h-[100dvh] w-64 border-r border-border bg-card text-card-foreground transition-transform duration-300 ease-out print:hidden",
          isOpen ? "translate-x-0 shadow-2xl lg:shadow-none" : "-translate-x-full lg:translate-x-0",
          className,
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between gap-3 border-b border-border px-4">
            <Link to="/" onClick={closeSidebar} className="flex items-center gap-3">
              <img src="/logo.svg" alt="" className="h-9 w-9" />
              <span className="text-lg font-bold tracking-tight">BlocRA</span>
            </Link>
            <Button variant="ghost" size="icon" onClick={closeSidebar} className="lg:hidden" aria-label="Close menu">
              <X className="h-5 w-5" />
            </Button>
          </div>

          <div className="border-b border-border p-4">
            <div data-tour="chain">
              <ChainSelector />
            </div>
          </div>

          <nav ref={navRef} className="relative flex-1 space-y-5 overflow-y-auto px-3 py-4">
            {pill && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 right-3 rounded-lg bg-primary shadow-sm transition-all duration-300 ease-out"
                style={{ top: pill.top, height: pill.height }}
              />
            )}
            {SECTIONS.map((section) => (
              <div key={section.label}>
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">{section.label}</p>
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        to={item.href}
                        onClick={closeSidebar}
                        data-tour={`nav-${item.href}`}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200",
                          active ? "text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <item.icon
                          className={cn(
                            "h-[18px] w-[18px] transition-transform duration-200",
                            active ? "text-primary-foreground" : "group-hover:scale-110",
                          )}
                        />
                        {item.name}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-border p-3">
            {signedIn ? (
              <button
                type="button"
                onClick={() => {
                  navigate("/profile");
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
