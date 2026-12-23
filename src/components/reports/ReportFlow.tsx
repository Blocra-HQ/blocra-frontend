// The report journey shown on the Reports and Verify pages, so it is clear
// where you are and what comes next: build → download → publish (optional)
// → verify. Steps link to the page that does them.
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type FlowStep = "build" | "download" | "publish" | "verify";

const STEPS: { id: FlowStep; label: string; hint: string; to: string }[] = [
  { id: "build", label: "Build", hint: "Pick a project and a time frame", to: "/app/reports" },
  { id: "download", label: "Download", hint: "Signed .md or .json file", to: "/app/reports" },
  { id: "publish", label: "Publish", hint: "Optional on-chain record", to: "/app/reports" },
  { id: "verify", label: "Verify", hint: "Anyone checks the file", to: "/verify" },
];

/** `progress`: earlier steps show as done (on Reports); off on Verify, where
 * someone else usually built the report. */
export function ReportFlow({ current, done = [], progress = true }: { current: FlowStep; done?: FlowStep[]; progress?: boolean }) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Report steps" className="print:hidden">
      <ol className="grid grid-cols-4 border-b border-border">
        {STEPS.map((s, i) => {
          const isDone = done.includes(s.id) || (progress && i < currentIndex);
          const isCurrent = s.id === current;
          return (
            <li key={s.id} className="min-w-0">
              <Link
                to={s.to}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "group -mb-px flex h-full flex-col items-center gap-1 border-b-2 px-1 py-2.5 transition-colors sm:flex-row sm:gap-2.5 sm:px-1",
                  isCurrent ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                    isCurrent ? "bg-primary text-primary-foreground" : isDone ? "bg-sys-green/15 text-sys-green" : "bg-foreground/[0.07] text-muted-foreground",
                  )}
                >
                  {isDone && !isCurrent ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block text-sm font-medium leading-tight">
                    {s.label}
                  </span>
                  <span className={cn("block truncate text-xs", "text-muted-foreground")}>{s.hint}</span>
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
