// One figure on a glass panel: a small coloured icon, the label, the value
// large, change vs the previous period and a sparkline in the figure's
// colour. Optional source chip.
import type { ReactNode } from "react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { ProofChip, type ProofSource } from "./ProofChip";
import { cn } from "@/lib/utils";
import type { SysColor } from "@/lib/chartTheme";

export interface StatChange {
  /** Relative change in percent, e.g. 12.5 or -3. */
  pct: number;
  /** Whether going up is good (calls) or bad (failures). */
  upIsGood?: boolean;
  /** e.g. "vs Q3". */
  label?: string;
}

function Sparkline({ values, color }: { values: (number | null)[]; color: string }) {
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
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-24 overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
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
  color = "blue",
  icon: Icon,
}: {
  label: string;
  /** Apple system colour for the icon, label, sparkline and glow. */
  color?: SysColor;
  icon?: React.ElementType;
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
  const hue = `hsl(var(--${color}))`;
  return (
    <div
      className={cn(
        "glass glass-hover relative flex flex-col justify-between gap-3 rounded-[var(--radius)] p-4",
        className,
      )}
    >
      <div className="relative flex items-start justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-small font-medium text-muted-foreground">
          {Icon && (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px]" style={{ background: hue }}>
              <Icon className="h-3 w-3 text-white" strokeWidth={2.5} aria-hidden="true" />
            </span>
          )}
          <span className="truncate">{label}</span>
        </p>
        {source && <ProofChip compact source={source} href={sourceHref} />}
      </div>
      <div className="relative flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-figure font-bold leading-none tracking-tight text-foreground tabular-nums">
            {missing ? <span className="text-muted-foreground">—</span> : <AnimatedNumber value={value as string | number} />}
            {!missing && unit && <span className="ml-1 text-body font-medium text-muted-foreground">{unit}</span>}
          </p>
          {change && Number.isFinite(change.pct) ? (
            <p className={cn("num mt-1.5 text-small", change.pct === 0 ? "text-muted-foreground" : good ? "text-sys-green" : "text-sys-red")}>
              {change.pct > 0 ? "▲" : change.pct < 0 ? "▼" : "■"} {Math.abs(change.pct).toFixed(1)}%
              <span className="ml-1 font-sans text-muted-foreground">{change.label ?? "vs previous period"}</span>
            </p>
          ) : hint ? (
            <p className="mt-1.5 text-small text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        {spark && <Sparkline values={spark} color={hue} />}
      </div>
      {children}
    </div>
  );
}
