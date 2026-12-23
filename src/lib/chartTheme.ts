// Chart rules from DESIGN.md §7, in one place, for Recharts.
// Colours are CSS variables, so both themes follow automatically.

export const C = {
  red: "hsl(var(--red))",
  orange: "hsl(var(--orange))",
  yellow: "hsl(var(--yellow))",
  green: "hsl(var(--green))",
  mint: "hsl(var(--mint))",
  teal: "hsl(var(--teal))",
  cyan: "hsl(var(--cyan))",
  blue: "hsl(var(--blue))",
  indigo: "hsl(var(--indigo))",
  purple: "hsl(var(--purple))",
  pink: "hsl(var(--pink))",
  1: "hsl(var(--chart-1))",
  2: "hsl(var(--chart-2))",
  3: "hsl(var(--chart-3))",
  4: "hsl(var(--chart-4))",
  5: "hsl(var(--chart-5))",
  danger: "hsl(var(--danger))",
  warning: "hsl(var(--warning))",
  verified: "hsl(var(--verified))",
  grid: "hsl(var(--chart-grid))",
  muted: "hsl(var(--muted-foreground))",
} as const;

/** Category slices (donuts, stacked bars), in a fixed order, Power BI style:
 *  the accent first, then a contrasting warm, then cooler tones; "Other" grey. */
export const SLICE_COLORS = [C.blue, C.orange, C.indigo, C.teal, C.pink];
export const OTHER_COLOR = "hsl(var(--muted-foreground) / 0.45)";

/** Up to ten categories, still in a fixed order (then group the rest as Other). */
export const PALETTE_10 = [C.blue, C.orange, C.indigo, C.teal, C.pink, C.yellow, C.cyan, C.purple, C.green, C.red];

/** Series colours for multi-series charts, same order as the slices. */
export const SERIES = SLICE_COLORS;

export type SysColor = "red" | "orange" | "yellow" | "green" | "mint" | "teal" | "cyan" | "blue" | "indigo" | "purple" | "pink";

/** Id of the vertical fade defined by <AreaFade color=…/> inside a chart. */
export const fadeId = (c: SysColor) => `fade-${c}`;

/** 1.2K, 3.4M; small values keep up to 3 significant digits. */
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export function compactNumber(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (Math.abs(v) >= 1000) return compact.format(v);
  if (Math.abs(v) > 0 && Math.abs(v) < 1) return Number(v.toPrecision(2)).toString();
  return Number(v.toFixed(2)).toString();
}

// Axis text: small, grey, the UI's sans-serif with even-width digits.
const tick = { fill: "hsl(var(--muted-foreground))", fontSize: 11, fontFamily: "inherit", style: { fontVariantNumeric: "tabular-nums" } };

/** Horizontal gridlines only, hairline and faint. */
export const GRID = { vertical: false, stroke: C.grid, strokeOpacity: 0.6, strokeWidth: 1 } as const;

/** Time axis: a baseline, short labels spaced out. */
export const X_TIME = { tick, tickLine: false, axisLine: { stroke: C.grid }, minTickGap: 40, tickMargin: 8, padding: { left: 0, right: 8 } } as const;

/** Category axis. */
export const X_CAT = { tick, tickLine: false, axisLine: { stroke: C.grid }, tickMargin: 8, interval: "preserveStartEnd" as const };

/** Value axis: no line, four ticks, compact numbers. */
export const Y_AXIS = { tick, tickLine: false, axisLine: false, width: 40, tickCount: 4, tickFormatter: compactNumber } as const;

/** Lines: straight segments, thin, no dots; a small dot on hover. */
export const LINE = { type: "linear" as const, strokeWidth: 1.75, dot: false, activeDot: { r: 3.5, strokeWidth: 2, stroke: "hsl(var(--background))" }, animationDuration: 500 };

/** Areas: a flat, very light fill under a thin line. */
export const AREA = { type: "linear" as const, strokeWidth: 1.75, fillOpacity: 0.1, dot: false, activeDot: { r: 3.5, strokeWidth: 2, stroke: "hsl(var(--background))" }, animationDuration: 500 };

/** Columns: square-ish, slim, with gaps between them. */
export const BAR = { radius: [2, 2, 0, 0] as [number, number, number, number], maxBarSize: 28, animationDuration: 500 };

/** Chart margins: tight, so the plot uses the panel. */
export const MARGIN = { top: 8, right: 8, bottom: 0, left: -8 };
