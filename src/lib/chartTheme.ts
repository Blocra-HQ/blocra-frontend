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

/** Category slices: four system colours, then "Other" in grey. */
export const SLICE_COLORS = [C.blue, C.purple, C.orange, C.pink];
export const OTHER_COLOR = C.muted;

export type SysColor = "red" | "orange" | "yellow" | "green" | "mint" | "teal" | "cyan" | "blue" | "indigo" | "purple" | "pink";

/** Id of the vertical fade defined by <AreaFade color=…/> inside a chart. */
export const fadeId = (c: SysColor) => `fade-${c}`;

const tick = { fill: C.muted, fontSize: 11, fontFamily: "JetBrains Mono, ui-monospace, monospace" };

/** Horizontal gridlines only, faint. */
export const GRID = { vertical: false, stroke: C.grid, strokeOpacity: 0.5 } as const;

/** Time axis: short labels, spaced out, no axis line. */
export const X_TIME = { tick, tickLine: false, axisLine: false, minTickGap: 32, tickMargin: 8, padding: { left: 4, right: 20 } } as const;

/** Category axis. */
export const X_CAT = { tick, tickLine: false, axisLine: false, tickMargin: 8, interval: "preserveStartEnd" as const };

/** Value axis. */
export const Y_AXIS = { tick, tickLine: false, axisLine: false, width: 48 } as const;

/** Lines: no dots; one appears on hover (Apple Stocks style). */
export const LINE = { type: "monotone" as const, strokeWidth: 2, dot: false, activeDot: { r: 4, strokeWidth: 0 } };

/** Areas: a faint fill. */
export const AREA = { type: "monotone" as const, strokeWidth: 2, fillOpacity: 1, dot: false, activeDot: { r: 4, strokeWidth: 0 } };

/** Bars: rounded tops, never wider than 48 px. */
export const BAR = { radius: [4, 4, 0, 0] as [number, number, number, number], maxBarSize: 48 };
