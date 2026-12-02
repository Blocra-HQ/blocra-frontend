import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { BookOpen, Compass, LogOut, Menu, Moon, Search, Settings, Sun, User, Wallet } from "lucide-react";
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
import { useWallet } from "@/hooks/use-wallet";
import { useStellarWallet } from "@/contexts/StellarWalletContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { useChain } from "@/contexts/ChainContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useRpcEndpoint } from "@/hooks/useRpcEndpoint";
import { UserAvatar } from "@/components/UserAvatar";
import { openCommandPalette } from "@/components/CommandPalette";
import { cn } from "@/lib/utils";

interface HeaderProps {
  title: string;
  subtitle?: string;
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function Header({ title, subtitle }: HeaderProps) {
  const { user, signOut, refreshProfile } = useAuth();
  const { logout: walletLogout } = useStellarWallet();
  const { isConnected, isAuthenticated, walletAddress, signIn, disconnectWallet } = useWallet();
  const { theme, setTheme } = useTheme();
  const { toggleSidebar } = useSidebar();
  const { currentChain } = useChain();
  const { prefs, startTour } = usePreferences();
  const { status: rpcStatus, activeEndpoint } = useRpcEndpoint();
  const navigate = useNavigate();

  const signedIn = !!user || isAuthenticated;
  const dark = theme === "dark" || (theme === "system" && document.documentElement.classList.contains("dark"));

  // One click: connect Freighter (if needed) and sign in with it.
  const handleWalletClick = async () => {
    if (isAuthenticated) return;
    try {
      await signIn();
      await refreshProfile();
      toast.success("Signed in with your Stellar wallet");
      // First sign-in from this browser: show the getting-started tour.
      if (!localStorage.getItem("blocra_has_signed_in")) {
        localStorage.setItem("blocra_has_signed_in", "1");
        startTour();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Wallet sign-in failed");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    walletLogout();
    disconnectWallet();
    toast.success("Signed out");
    navigate("/");
  };

  const rpcText =
    rpcStatus === "connected"
      ? `${currentChain.name} RPC connected${activeEndpoint ? ` · ${new URL(activeEndpoint).hostname}` : ""}`
      : rpcStatus === "connecting"
        ? `Connecting to ${currentChain.name}…`
        : `${currentChain.name} RPC unreachable. Try another chain or your own RPC in Settings.`;

  return (
    <header className="print:hidden sticky top-0 z-30 w-full h-16 border-b border-border bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-full items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden shrink-0" onClick={toggleSidebar} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </Button>
          <Link to="/" className="lg:hidden shrink-0" aria-label="BlocRA home">
            <img src="/logo.svg" alt="" className="h-8 w-8" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-foreground sm:text-lg lg:text-2xl">{title}</h1>
            {subtitle && <p className="hidden truncate text-xs text-muted-foreground sm:block lg:text-sm">{subtitle}</p>}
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
            <kbd className="rounded border bg-muted px-1.5 text-[10px] font-medium">{isMac ? "⌘K" : "Ctrl K"}</kbd>
          </Button>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={openCommandPalette} aria-label="Search">
            <Search className="h-5 w-5" />
          </Button>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" asChild className="hidden sm:inline-flex">
                <Link to="/docs" aria-label="Docs">
                  <BookOpen className="h-5 w-5" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Docs</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={() => setTheme(dark ? "light" : "dark")} aria-label="Toggle theme">
                {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{dark ? "Light mode" : "Dark mode"}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <span className="hidden sm:flex h-9 w-9 items-center justify-center" aria-label={rpcText} role="status">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full transition-colors",
                    rpcStatus === "connected" && "bg-green-500 animate-pulse-ring",
                    rpcStatus === "connecting" && "bg-yellow-500 animate-pulse",
                    rpcStatus === "error" && "bg-red-500",
                  )}
                />
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{rpcText}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleWalletClick}
                className={cn("gap-2 px-2", !isConnected && "text-muted-foreground hover:text-foreground")}
                data-tour="wallet"
                aria-label="Stellar wallet"
              >
                <Wallet className={cn("h-5 w-5", isConnected && "text-primary")} />
                {isConnected && walletAddress && (
                  <span className="hidden lg:inline text-xs font-medium font-mono">
                    {walletAddress.slice(0, 4)}…{walletAddress.slice(-4)}
                  </span>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isAuthenticated ? "Signed in with your Stellar wallet" : isConnected ? "Sign in with Freighter" : "Connect the Freighter wallet"}
            </TooltipContent>
          </Tooltip>

          {!signedIn ? (
            <Button variant="default" size="sm" asChild className="ml-1">
              <Link to="/auth">Sign in</Link>
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
                  <UserAvatar
                    seed={prefs.avatarSeed || user?.avatarSeed || walletAddress || "user"}
                    picture={user?.profile_picture}
                    size="sm"
                    className="transition-transform hover:scale-105"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="truncate text-sm font-medium">{user?.displayName ?? "Wallet account"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user?.email ?? (walletAddress ? `${walletAddress.slice(0, 6)}…${walletAddress.slice(-6)}` : "")}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/profile")}>
                  <User className="mr-2 h-4 w-4" /> Profile
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/settings")}>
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
