// The frame every app page uses: the header, then the content with the same
// padding, width and entrance animation everywhere, so pages fill the space
// consistently on desktop and mobile.
import type { ReactNode } from "react";
import { Lightbulb, X } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { usePreferences } from "@/contexts/PreferencesContext";
import { cn } from "@/lib/utils";

export function Page({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  const { prefs } = usePreferences();
  const compact = prefs.density === "compact";
  return (
    <div className="min-h-screen bg-background text-foreground print:bg-white">
      <Header title={title} subtitle={subtitle} />
      <main
        className={cn(
          "page-content mx-auto w-full max-w-[1600px] flex flex-col animate-fade-up print:p-0 print:max-w-none",
          compact ? "gap-3 px-3 py-3 sm:px-4 sm:py-4" : "gap-4 px-4 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:px-8",
          className,
        )}
      >
        {children}
      </main>
    </div>
  );
}

/** A short how-to for the page; hidden once dismissed or when tips are off. */
export function PageTip({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const { prefs, dismissTip } = usePreferences();
  if (!prefs.showHints || prefs.dismissedTips.includes(id)) return null;
  return (
    <div
      role="note"
      className="print:hidden flex items-start gap-3 rounded-xl border border-primary/15 bg-gradient-to-r from-sky-500/10 via-indigo-500/10 to-teal-500/10 p-3 sm:p-4 animate-pop-in"
    >
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background/80 ring-1 ring-border">
        <Lightbulb className="h-4 w-4 text-amber-500" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{title}</p>
        <div className="text-muted-foreground mt-0.5 leading-relaxed">{children}</div>
      </div>
      <button
        type="button"
        onClick={() => dismissTip(id)}
        className="rounded-md p-1 text-muted-foreground hover:bg-background/70 hover:text-foreground"
        aria-label="Dismiss tip"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** A card-like section heading used inside pages. */
export function SectionTitle({ icon: Icon, children, action }: { icon?: React.ElementType; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
        {Icon && <Icon className="h-5 w-5 text-muted-foreground" />}
        {children}
      </h2>
      {action}
    </div>
  );
}
