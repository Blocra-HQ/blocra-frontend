// The report journey shown on the Reports and Verify pages, so it is clear
// where you are and what comes next: build → download → publish (optional)
// → verify. Steps link to the page that does them.
import { Link } from "react-router-dom";
import { Check, Download, FileBarChart, ShieldCheck, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

export type FlowStep = "build" | "download" | "publish" | "verify";

const STEPS: { id: FlowStep; label: string; hint: string; icon: React.ElementType; to: string }[] = [
  { id: "build", label: "Build", hint: "Pick a project and a time frame", icon: FileBarChart, to: "/app/reports" },
  { id: "download", label: "Download", hint: "Signed .md or .json file", icon: Download, to: "/app/reports" },
  { id: "publish", label: "Publish", hint: "Optional record on Stellar", icon: Upload, to: "/app/reports" },
  { id: "verify", label: "Verify", hint: "Anyone checks the file", icon: ShieldCheck, to: "/verify" },
];

/** `progress`: earlier steps show as done (on Reports); off on Verify, where
 * someone else usually built the report. */
export function ReportFlow({ current, done = [], progress = true }: { current: FlowStep; done?: FlowStep[]; progress?: boolean }) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Report steps" className="print:hidden">
      <ol className="grid grid-cols-4 gap-1 rounded-xl border bg-card p-1.5 sm:gap-2 sm:p-2">
        {STEPS.map((s, i) => {
          const isDone = done.includes(s.id) || (progress && i < currentIndex);
          const isCurrent = s.id === current;
          return (
            <li key={s.id} className="min-w-0">
              <Link
                to={s.to}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "group flex h-full flex-col items-center gap-1 rounded-lg px-1 py-2 transition-colors sm:flex-row sm:gap-3 sm:px-3",
                  isCurrent ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                    isCurrent ? "bg-primary-foreground/15" : isDone ? "bg-green-500/15 text-green-600" : "bg-muted text-muted-foreground",
                  )}
                >
                  {isDone && !isCurrent ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block text-sm font-medium leading-tight">
                    {i + 1}. {s.label}
                  </span>
                  <span className={cn("block truncate text-xs", isCurrent ? "text-primary-foreground/75" : "text-muted-foreground")}>{s.hint}</span>
                </span>
                <span className="text-[11px] font-medium leading-none sm:hidden">{s.label}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
