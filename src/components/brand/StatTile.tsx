// One figure, Apple Health style: a coloured icon and label, the value
// large, change vs the previous period, a sparkline in the same colour and
// a soft glow of it in the corner. Optional source chip.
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
        "group relative flex flex-col justify-between gap-3 overflow-hidden rounded-[var(--radius)] border border-border/60 bg-card p-4 transition-transform duration-300 ease-out hover:-translate-y-0.5",
        className,
      )}
    >
      {/* A soft glow of the tile's colour; brighter on hover. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-[0.16] blur-2xl transition-opacity duration-300 group-hover:opacity-30"
        style={{ background: hue }}
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-small font-semibold" style={{ color: hue }}>
          {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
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
