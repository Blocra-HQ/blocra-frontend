// ⌘K / Ctrl+K (or the search buttons): jump to any page, analyze a contract
// or build a report from a pasted id, switch chain or theme, start the tour.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Book,
  BookOpen,
  Compass,
  Database,
  FileBarChart,
  Home,
  Layout,
  Link2,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { SUPPORTED_CHAINS } from "@/config/chains";
import { useChain } from "@/contexts/ChainContext";
import { useTheme } from "@/contexts/ThemeContext";
import { usePreferences } from "@/contexts/PreferencesContext";

const OPEN_EVENT = "blocra:open-command-palette";

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export const PAGES = [
  { name: "Dashboard", href: "/app", icon: Home, keywords: "home network stats live ledger" },
  { name: "Contract Analysis", href: "/app/contracts", icon: Activity, keywords: "contract events soroban eda analyze" },
  { name: "Reports", href: "/app/reports", icon: FileBarChart, keywords: "traction report signed verifiable" },
  { name: "Verify Report", href: "/verify", icon: ShieldCheck, keywords: "verify signature registry check" },
  { name: "Query Editor", href: "/app/query", icon: Database, keywords: "sql query data" },
  { name: "Dashboard Builder", href: "/app/builder", icon: Layout, keywords: "widgets charts build" },
  { name: "Library", href: "/app/library", icon: Book, keywords: "saved queries dashboards" },
  { name: "Profile", href: "/app/profile", icon: User, keywords: "account me" },
  { name: "Settings", href: "/app/settings", icon: Settings, keywords: "preferences account password wallet rpc" },
  { name: "Docs", href: "/book", icon: BookOpen, keywords: "help documentation faq" },
];

/** A Soroban contract id or a Stellar asset (XLM / CODE:ISSUER). */
function subjectOf(text: string): { kind: "contract" | "asset"; id: string } | null {
  const s = text.trim();
  if (/^C[A-Z2-7]{55}$/.test(s)) return { kind: "contract", id: s };
  if (/^(XLM|native)$/i.test(s) || /^[A-Za-z0-9]{1,12}:G[A-Z2-7]{55}$/.test(s)) return { kind: "asset", id: s };
  return null;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { currentChain, switchChain } = useChain();
  const { theme, setTheme } = useTheme();
  const { startTour } = usePreferences();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    navigate(href);
  };
  const subject = useMemo(() => subjectOf(query), [query]);
  const dark = theme === "dark" || (theme === "system" && document.documentElement.classList.contains("dark"));

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Search pages, paste a contract (C…) or asset, switch chain…" value={query} onValueChange={setQuery} />
      <CommandList>
        <CommandEmpty>Nothing found. Paste a contract id (C…) or an asset (XLM, CODE:ISSUER).</CommandEmpty>
        {subject && (
          <CommandGroup heading="This id">
            {subject.kind === "contract" && (
              <CommandItem value={`analyze ${subject.id}`} onSelect={() => { switchChain("stellar"); go(`/contract-events-eda?contract=${subject.id}`); }}>
                <Activity className="mr-2 h-4 w-4" /> Analyze this contract
              </CommandItem>
            )}
            <CommandItem value={`report ${subject.id}`} onSelect={() => go(`/app/reports?kind=${subject.kind}&subject=${encodeURIComponent(subject.id)}`)}>
              <FileBarChart className="mr-2 h-4 w-4" /> Traction report for this {subject.kind}
            </CommandItem>
          </CommandGroup>
        )}
        <CommandGroup heading="Pages">
          {PAGES.map((p) => (
            <CommandItem key={p.href} value={`${p.name} ${p.keywords}`} onSelect={() => go(p.href)}>
              <p.icon className="mr-2 h-4 w-4" /> {p.name}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem value="toggle theme dark light mode" onSelect={() => { setTheme(dark ? "light" : "dark"); setOpen(false); }}>
            {dark ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />} Switch to {dark ? "light" : "dark"} mode
          </CommandItem>
          <CommandItem value="tour getting started help hints" onSelect={() => { setOpen(false); startTour(); }}>
            <Compass className="mr-2 h-4 w-4" /> Take the getting-started tour
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Switch chain">
          {SUPPORTED_CHAINS.map((c) => (
            <CommandItem key={c.id} value={`chain ${c.name} ${c.id} ${c.nativeCurrency}`} onSelect={() => { switchChain(c.id); setOpen(false); }}>
              <Link2 className="mr-2 h-4 w-4" /> {c.name}
              {c.id === currentChain.id && <CommandShortcut>current</CommandShortcut>}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
