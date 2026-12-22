// One figure: label, value with unit (mono, tabular), change vs the
// previous period, optional sparkline and source. Neutral: no stripes.
import type { ReactNode } from "react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { ProofChip, type ProofSource } from "./ProofChip";
import { cn } from "@/lib/utils";

export interface StatChange {
  /** Relative change in percent, e.g. 12.5 or -3. */
  pct: number;
  /** Whether going up is good (calls) or bad (failures). */
  upIsGood?: boolean;
  /** e.g. "vs Q3". */
  label?: string;
}

function Sparkline({ values }: { values: (number | null)[] }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  if (pts.length < 2) return null;
  const ys = pts.map((p) => p[1]);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const w = 96;
  const h = 28;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => (max === min ? h / 2 : h - ((v - min) / (max - min)) * (h - 4) - 2);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-24 overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke="hsl(var(--chart-1))" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function StatTile({
  label,
  value,
  unit,
  hint,
  change,
  spark,
  source,
  sourceHref,
  className,
  children,
}: {
  label: string;
  /** Pre-formatted figure ("1,234", "0.31"); null shows a dash. */
  value: string | number | null | undefined;
  unit?: string;
  hint?: string;
  change?: StatChange | null;
  spark?: (number | null)[];
  source?: ProofSource;
  sourceHref?: string;
  className?: string;
  children?: ReactNode;
}) {
  const missing = value === null || value === undefined || value === "" || value === "—";
  const good = change ? (change.pct >= 0) === (change.upIsGood ?? true) : null;
  return (
    <div className={cn("flex flex-col justify-between gap-3 rounded-[var(--radius)] border bg-card p-4", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-small text-muted-foreground">{label}</p>
        {source && <ProofChip source={source} href={sourceHref} />}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="num text-figure leading-none text-foreground">
            {missing ? <span className="text-muted-foreground">—</span> : <AnimatedNumber value={value as string | number} />}
            {!missing && unit && <span className="ml-1 text-body font-medium text-muted-foreground">{unit}</span>}
          </p>
          {change && Number.isFinite(change.pct) ? (
            <p className={cn("num mt-1.5 text-small", change.pct === 0 ? "text-muted-foreground" : good ? "text-verified" : "text-danger")}>
              {change.pct > 0 ? "▲" : change.pct < 0 ? "▼" : "■"} {Math.abs(change.pct).toFixed(1)}%
              <span className="ml-1 font-sans text-muted-foreground">{change.label ?? "vs previous period"}</span>
            </p>
          ) : hint ? (
            <p className="mt-1.5 text-small text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        {spark && <Sparkline values={spark} />}
      </div>
      {children}
    </div>
  );
}
