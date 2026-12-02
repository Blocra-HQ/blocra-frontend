// Getting-started tour: shown after sign-up (and on a first wallet sign-in
// in this browser), or from Settings / the account menu. Each step
// spotlights a part of the app (elements marked data-tour="...") with a short
// explanation. On small screens the sidebar is opened for sidebar steps.
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { useAuth } from "@/contexts/AuthContext";

interface Step {
  target?: string;
  /** The target lives in the sidebar (opened on small screens). */
  sidebar?: boolean;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    title: "Welcome to BlocRA",
    body: "Analytics for Stellar first, with 36 other chains for comparison. This one-minute tour shows where everything is. You can replay it any time from Settings.",
  },
  {
    target: "chain",
    sidebar: true,
    title: "Pick a chain",
    body: "Stellar is the default. Switch here to compare other networks; the dashboard and Contract Analysis follow your choice.",
  },
  {
    target: "nav-/",
    sidebar: true,
    title: "Live network dashboard",
    body: "The latest ledger's transactions, users, fees, success rate and ledger utilization, updating as new ledgers close.",
  },
  {
    target: "nav-/contract-events-eda",
    sidebar: true,
    title: "Analyze any contract",
    body: "Paste a Soroban contract id (it starts with C) to see its events, users, volume and activity over time.",
  },
  {
    target: "nav-/reports",
    sidebar: true,
    title: "Signed traction reports",
    body: "Pick a contract or asset and a time frame (today, 7 days, all time or custom dates) for a report signed by BlocRA that anyone can verify.",
  },
  {
    target: "nav-/verify-report",
    sidebar: true,
    title: "Verify a report",
    body: "Drop a report file to check its signature and its record on Stellar. The file stays in your browser.",
  },
  {
    target: "nav-/query",
    sidebar: true,
    title: "Query and build",
    body: "Write SQL over collected ledger data, save queries to your Library and turn them into dashboards in the Dashboard Builder.",
  },
  {
    target: "search",
    title: "Search everything",
    body: "Press Ctrl K (⌘K on Mac) to jump to any page, switch chain, or paste a contract id to analyze it straight away.",
  },
  {
    target: "wallet",
    title: "Your Stellar wallet",
    body: "Connect Freighter to sign in with your wallet and to publish reports on Stellar.",
  },
  {
    target: "nav-/settings",
    sidebar: true,
    title: "Make it yours",
    body: "Your avatar, password, wallet, theme, time zone, refresh rate and your own RPC are all in Settings.",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;
const CARD_W = 340;

function visibleRect(target?: string): Rect | null {
  if (!target) return null;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`));
  const el = nodes.find((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
  });
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

export function OnboardingTour() {
  const { prefs, setPref } = usePreferences();
  const { openSidebar, closeSidebar } = useSidebar();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const active = prefs.tour === "pending";
  const current = STEPS[step];
  const small = typeof window !== "undefined" && window.innerWidth < 1024;

  useEffect(() => {
    if (active) setStep(0);
  }, [active]);

  const finish = useCallback(
    (how: "done" | "skipped") => {
      setPref("tour", how);
      closeSidebar();
    },
    [setPref, closeSidebar],
  );

  // Open the sidebar for sidebar steps on small screens, then measure the
  // target once it has slid in.
  useLayoutEffect(() => {
    if (!active) return;
    if (small) {
      if (current.sidebar) openSidebar();
      else closeSidebar();
    }
    const measure = () => setRect(visibleRect(current.target));
    measure();
    const t = setTimeout(measure, small ? 320 : 50);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, step]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish("skipped");
      if (e.key === "ArrowRight") setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, finish]);

  if (!active) return null;

  const last = step === STEPS.length - 1;
  const name = user?.displayName;

  // Card placement: beside the target when there is room, else below or
  // above it; centred for the welcome step; docked at the bottom on phones.
  let cardStyle: React.CSSProperties;
  if (small) {
    cardStyle = { left: 12, right: 12, bottom: 12 };
  } else if (!rect) {
    cardStyle = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: CARD_W + 60 };
  } else if (rect.left + rect.width + 16 + CARD_W < window.innerWidth) {
    cardStyle = { left: rect.left + rect.width + 16, top: Math.max(12, Math.min(rect.top, window.innerHeight - 260)), width: CARD_W };
  } else if (rect.top + rect.height + 220 < window.innerHeight) {
    cardStyle = { left: Math.max(12, Math.min(rect.left + rect.width - CARD_W, window.innerWidth - CARD_W - 12)), top: rect.top + rect.height + 12, width: CARD_W };
  } else {
    cardStyle = { left: Math.max(12, rect.left), top: Math.max(12, rect.top - 230), width: CARD_W };
  }

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-xl ring-2 ring-sky-400 transition-all duration-300 ease-out"
          style={{ ...rect, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)" }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/55 animate-fade-in" />
      )}
      <div
        key={step}
        className="fixed rounded-2xl border bg-popover p-5 text-popover-foreground shadow-2xl animate-pop-in"
        style={cardStyle}
      >
        <button
          className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => finish("skipped")}
          aria-label="Close the tour"
        >
          <X className="h-4 w-4" />
        </button>
        {step === 0 && <img src="/logo.svg" alt="" className="mb-3 h-11 w-11" />}
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {step === 0 ? "Getting started" : `Step ${step} of ${STEPS.length - 1}`}
        </p>
        <h2 id="tour-title" className="mt-1 text-lg font-semibold">
          {step === 0 && name ? `Welcome, ${name}` : current.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{current.body}</p>
        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/30"}`} />
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          {step === 0 ? (
            <Button variant="ghost" size="sm" onClick={() => finish("skipped")}>
              Skip
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Back
            </Button>
          )}
          {last ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => { finish("done"); navigate("/settings"); }}>
                Open Settings
              </Button>
              <Button size="sm" onClick={() => { finish("done"); navigate("/contract-events-eda"); }}>
                Analyze a contract
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => setStep(step + 1)}>
              {step === 0 ? "Show me around" : "Next"} <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
