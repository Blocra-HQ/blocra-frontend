import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Compass, LogOut, Menu, Search, Settings, User, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { UserAvatar } from "@/components/UserAvatar";
import { openCommandPalette } from "@/components/CommandPalette";
import { cn } from "@/lib/utils";
import { useScrolled } from "@/hooks/useScrolled";
import { LiveLedger } from "@/components/brand";

interface HeaderProps {
  title: string;
  subtitle?: string;
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function Header({ title, subtitle }: HeaderProps) {
  const scrolled = useScrolled();
  const { user, identities, signOut, refreshProfile } = useAuth();
  const { address: walletAddress, isConnected, linkWallet, disconnectWallet } = useStellarWallet();
  const { toggleSidebar } = useSidebar();
  const { prefs, startTour } = usePreferences();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const signedIn = !!user;
  const linkedWallet = identities.find((i) => i.provider === "wallet")?.subject ?? null;
  const shownWallet = linkedWallet ?? walletAddress;
  const here = `${pathname}${search}`;

  // A wallet is connected to an account, never used to sign in: signed out,
  // this goes to sign-in first; signed in, it links Varial in one step.
  const handleWalletClick = async () => {
    if (!signedIn) return navigate(`/auth?next=${encodeURIComponent(here)}`);
    if (linkedWallet) return navigate("/app/settings?tab=accounts");
    try {
      await linkWallet();
      await refreshProfile();
      toast.success("Wallet connected to your account");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Connecting the wallet failed");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    disconnectWallet();
    toast.success("Signed out");
    navigate("/app");
  };


  return (
    <header data-scrolled={scrolled} className="glass-strong header-fade print:hidden sticky top-0 z-30 w-full h-14 border-b">
      <div className="flex h-full items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden shrink-0" onClick={toggleSidebar} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </Button>
          <Link to="/app" className="lg:hidden shrink-0" aria-label="BlocRA home">
            <img src="/mark.svg" alt="" className="h-7 w-7" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-foreground lg:text-[17px]">{title}</h1>
            {subtitle && <p className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</p>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={openCommandPalette}
            className="hidden md:inline-flex h-9 w-44 justify-between text-muted-foreground font-normal"
            data-tour="search"
          >
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4" /> Search…
            </span>
            <kbd className="rounded border bg-muted px-1.5 text-[10px] font-medium text-foreground">{isMac ? "⌘K" : "Ctrl K"}</kbd>
          </Button>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={openCommandPalette} aria-label="Search">
            <Search className="h-5 w-5" />
          </Button>

          <LiveLedger className="mx-1" />

          {signedIn && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleWalletClick}
                className={cn("gap-2 px-2", !linkedWallet && "text-muted-foreground hover:text-foreground")}
                data-tour="wallet"
                aria-label="Wallet"
              >
                <Wallet className={cn("h-5 w-5", linkedWallet && "text-primary")} />
                {linkedWallet && (
                  <span className="hidden lg:inline text-xs font-medium font-mono">
                    {linkedWallet.slice(0, 4)}…{linkedWallet.slice(-4)}
                  </span>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {linkedWallet ? "Wallet connected" : isConnected ? "Connect this Varial wallet to your account" : "Connect a Varial wallet"}
            </TooltipContent>
          </Tooltip>
          )}

          {!signedIn ? (
            <Button variant="default" size="sm" asChild className="ml-1">
              <Link to={`/auth?next=${encodeURIComponent(here)}`}>Sign in</Link>
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
                  <UserAvatar
                    seed={prefs.avatarSeed || user?.avatarSeed || shownWallet || "user"}
                    picture={user?.profile_picture}
                    size="sm"
                    className="transition-transform hover:scale-105"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="truncate text-sm font-medium">{user?.displayName}</p>
                  <p className="truncate text-xs text-muted-foreground">{user?.email ?? ""}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/app/profile")}>
                  <User className="mr-2 h-4 w-4" /> Profile
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/app/settings")}>
                  <Settings className="mr-2 h-4 w-4" /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={startTour}>
                  <Compass className="mr-2 h-4 w-4" /> Take the tour
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleSignOut} className="text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}
