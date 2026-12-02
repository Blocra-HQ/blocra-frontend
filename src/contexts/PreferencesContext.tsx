// Preferences kept in this browser (no account needed): how the app looks,
// what it opens with, and how figures and times are shown. Theme and the
// selected chain keep their own contexts; everything else lives here.
import { setDisplaySettings } from "@/lib/displaySettings";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type TimeZonePref = "local" | "utc";
export type MotionPref = "system" | "reduced" | "full";
export type DensityPref = "comfortable" | "compact";

export interface Preferences {
  /** Report period the Reports page opens with: a preset range such as "7d". */
  defaultReportRange: string;
  /** Show times in the browser's zone or in UTC (what reports use). */
  timeZone: TimeZonePref;
  /** Dashboard refresh interval in seconds; 0 turns it off, -1 is automatic (per chain). */
  refreshSeconds: number;
  /** Large numbers as 1.2M or as 1,234,567. */
  compactNumbers: boolean;
  motion: MotionPref;
  density: DensityPref;
  /** Tips on each page and the getting-started tour. */
  showHints: boolean;
  /** Your own RPC per chain id, tried before the built-in list. */
  customRpcs: Record<string, string>;
  /** Seed of the generated avatar; changing it gives a new one. */
  avatarSeed: string;
  /** Getting-started tour: not started, finished, or skipped. */
  tour: "pending" | "done" | "skipped";
  /** Tip ids already dismissed. */
  dismissedTips: string[];
}

export const DEFAULT_PREFERENCES: Preferences = {
  defaultReportRange: "7d",
  timeZone: "local",
  refreshSeconds: -1,
  compactNumbers: false,
  motion: "system",
  density: "comfortable",
  showHints: true,
  customRpcs: {},
  avatarSeed: "",
  tour: "done",
  dismissedTips: [],
};

const STORAGE_KEY = "blocra_preferences";

function load(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) } : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

interface PreferencesContextType {
  prefs: Preferences;
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  resetPrefs: () => void;
  dismissTip: (id: string) => void;
  /** Starts the getting-started tour (after sign-up, or from Settings). */
  startTour: () => void;
}

const PreferencesContext = createContext<PreferencesContextType | undefined>(undefined);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(load);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

  // Read synchronously by the formatting helpers, so set it during render.
  setDisplaySettings({ utc: prefs.timeZone === "utc", compact: prefs.compactNumbers });

  // Motion and density are applied as classes on <html>, so plain CSS can
  // honour them everywhere.
  useEffect(() => {
    const root = document.documentElement;
    const systemReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const reduced = prefs.motion === "reduced" || (prefs.motion === "system" && systemReduced);
    root.classList.toggle("reduce-motion", !!reduced);
    root.classList.toggle("density-compact", prefs.density === "compact");
  }, [prefs.motion, prefs.density]);

  const setPref = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
  }, []);
  const resetPrefs = useCallback(() => setPrefs({ ...DEFAULT_PREFERENCES, tour: "done" }), []);
  const dismissTip = useCallback(
    (id: string) => setPrefs((p) => (p.dismissedTips.includes(id) ? p : { ...p, dismissedTips: [...p.dismissedTips, id] })),
    [],
  );
  const startTour = useCallback(() => setPrefs((p) => ({ ...p, tour: "pending", showHints: true, dismissedTips: [] })), []);

  return (
    <PreferencesContext.Provider value={{ prefs, setPref, resetPrefs, dismissTip, startTour }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used within a PreferencesProvider");
  return ctx;
}

/** Reads preferences outside React (e.g. in services). */
export function readPreferences(): Preferences {
  return load();
}
