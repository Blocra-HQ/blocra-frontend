// How much of a period BlocRA actually holds. Amber below 90%.
import { cn } from "@/lib/utils";

export function CoverageBar({
  pct,
  caption,
  className,
  showPct = true,
}: {
  pct: number | null | undefined;
  caption?: string;
  className?: string;
  /** False when the caption is a full sentence that already states the coverage. */
  showPct?: boolean;
}) {
  const known = typeof pct === "number" && Number.isFinite(pct);
  const value = known ? Math.max(0, Math.min(100, pct as number)) : 0;
  const low = known && value < 90;
  return (
    <div className={cn("space-y-1", className)}>
      <div
        className="h-1 w-full overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label="Data coverage"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={known ? Math.round(value) : undefined}
        aria-valuetext={known ? `${value.toFixed(1)}% of the period` : "Coverage unknown"}
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500", low ? "bg-warning" : "bg-chart-1")} style={{ width: `${value}%` }} />
      </div>
      <p className={cn("text-small", low ? "text-warning" : "text-muted-foreground")}>
        {showPct && <span className="num">{known ? `${value < 10 ? value.toFixed(1) : Math.round(value)}%` : "—"} </span>}
        {caption ?? "of the period held by BlocRA"}
      </p>
    </div>
  );
}
