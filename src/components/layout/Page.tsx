// The frame every app page uses: the header, then the content with the same
// padding and entrance animation everywhere. Content always fills the width
// beside the sidebar: pages must not centre themselves in a narrower box
// (enforced by scripts/check-layout.mjs in CI).
import type { ReactNode } from "react";
import { Info, X } from "lucide-react";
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
    <div className="min-h-screen text-foreground print:bg-white">
      <Header title={title} subtitle={subtitle} />
      <main
        className={cn(
          "page-content w-full flex flex-col animate-fade-up print:p-0",
          compact ? "gap-3 px-3 py-3 sm:px-4 sm:py-4" : "gap-4 px-4 py-4 sm:gap-6 sm:px-5 sm:py-5",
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
    <div role="note" className="print:hidden flex items-start gap-2.5 text-sm text-muted-foreground">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 leading-relaxed">
        <span className="font-medium text-foreground">{/[.?!]$/.test(title) ? title : `${title}.`}</span> {children}
      </p>
      <button
        type="button"
        onClick={() => dismissTip(id)}
        className="-mr-1 rounded-md p-1 hover:bg-foreground/[0.06] hover:text-foreground"
        aria-label="Dismiss tip"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** A card-like section heading used inside pages. */
export function SectionTitle({ icon: Icon, children, action }: { icon?: React.ElementType; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-h2">
        {Icon && <Icon className="h-5 w-5 text-muted-foreground" />}
        {children}
      </h2>
      {action}
    </div>
  );
}
