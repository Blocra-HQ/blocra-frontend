import type { ValueFormat } from "@/types/proofReport";
import { compactNumber } from "@/lib/chartTheme";

export const DASH = "–";

/** Formats a backend figure for display; null and NaN become a dash. */
export function fmtValue(v: number | string | null | undefined, format: ValueFormat = "number", unit?: string): string {
  if (v === null || v === undefined || v === "") return DASH;
  if (typeof v === "string" && format === "text") return v;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return String(v);
  let s: string;
  switch (format) {
    case "percent":
      s = `${(Math.abs(n) <= 1 && n !== 0 && !Number.isInteger(n) ? n * 100 : n).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
      break;
    case "compact":
      s = compactNumber(n);
      break;
    case "currency":
      s = n.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: Math.abs(n) < 1000 ? 2 : 0 });
      break;
    case "duration":
      s = n < 60 ? `${n.toFixed(0)} s` : n < 3600 ? `${(n / 60).toFixed(1)} min` : `${(n / 3600).toFixed(1)} h`;
      break;
    default:
      s = n.toLocaleString(undefined, { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 });
  }
  return unit && format !== "percent" ? `${s} ${unit}` : s;
}

/** Relative change between two values in percent, or null. */
export function pctChange(prev: number | null | undefined, cur: number | null | undefined): number | null {
  if (prev === null || prev === undefined || cur === null || cur === undefined || prev === 0) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

export function fmtPct(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return DASH;
  const sign = p > 0 ? "+" : "";
  return `${sign}${p.toLocaleString(undefined, { maximumFractionDigits: Math.abs(p) < 10 ? 1 : 0 })}%`;
}

export function shortHash(h: string, head = 6, tail = 4): string {
  return h.length > head + tail + 1 ? `${h.slice(0, head)}…${h.slice(-tail)}` : h;
}
