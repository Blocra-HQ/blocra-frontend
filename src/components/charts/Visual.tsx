// Report visuals in the style of Power BI: a plain panel with a short title,
// an optional one-line description, and the chart filling the rest. No icons,
// no colour in the frame; colour belongs to the data.
import { createContext, useContext, type ReactNode } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { cn } from "@/lib/utils";

/** The panel's title and description, so the chart inside can name itself for screen readers. */
const VisualLabel = createContext<string | null>(null);

export function Visual({
  title,
  description,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("glass flex min-w-0 flex-col rounded-lg p-4", className)} aria-label={title}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[13px] font-semibold text-foreground">{title}</h3>
          {description && <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      <VisualLabel.Provider value={description ? `${title}: ${description}` : title}>
        <div className="min-h-0 flex-1">{children}</div>
      </VisualLabel.Provider>
    </section>
  );
}

/** Fixed-height plot area, or a quiet message while there is nothing to draw. */
export function Plot({ height, ready, empty = "Collecting data…", label, children }: { height: number; ready: boolean; empty?: string; /** Text alternative; defaults to the panel's title. */ label?: string; children: ReactNode }) {
  const panel = useContext(VisualLabel);
  if (!ready) {
    return (
      <div className="flex items-center justify-center px-4 text-center text-[12px] text-muted-foreground" style={{ height }}>
        {empty}
      </div>
    );
  }
  // The drawing is one image to assistive tech; exact values are in the
  // tooltip and, on report pages, in the tables beside the chart.
  return (
    <div role="img" aria-label={`Chart: ${label ?? panel ?? "data over time"}`}>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export interface DonutSlice {
  name: string;
  value: number;
  color: string;
}

/** A thin donut with the total in the middle and a legend table beside it. */
export function Donut({ data, height = 180, unit, empty = "No data", stacked = false }: { data: DonutSlice[]; height?: number; unit?: string; empty?: string; /** Legend under the ring (narrow panels). */ stacked?: boolean }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!data.length || total === 0) {
    return <div className="flex items-center justify-center text-[12px] text-muted-foreground" style={{ height }}>{empty}</div>;
  }
  return (
    <div className={cn("flex min-w-0 gap-4", stacked ? "flex-col items-center" : "items-center")} style={{ minHeight: height }}>
      <div
        className="relative shrink-0"
        style={{ width: height, height }}
        role="img"
        aria-label={`Donut chart, total ${total.toLocaleString()}${unit ? ` ${unit}` : ""}: ${data.map((d) => `${d.name} ${d.value.toLocaleString()}`).join(", ")}`}
      >
        <div aria-hidden="true" className="h-full w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie rootTabIndex={-1} data={data} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" paddingAngle={data.length > 1 ? 1.5 : 0} stroke="none" startAngle={90} endAngle={-270} animationDuration={500}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip formatter={(v: number, n: string) => [`${v.toLocaleString()}${unit ? ` ${unit}` : ""} (${((v / total) * 100).toFixed(1)}%)`, n]} />
          </PieChart>
        </ResponsiveContainer>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[18px] font-semibold tabular-nums">{total.toLocaleString()}</span>
          {unit && <span className="text-[11px] text-muted-foreground">{unit}</span>}
        </div>
      </div>
      <table className="w-full min-w-0 flex-1 table-fixed text-[12px]">
        <tbody>
          {data.map((d) => (
            <tr key={d.name}>
              <td className="py-1 pr-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: d.color }} />
                  <span className="truncate text-muted-foreground" title={d.name}>{d.name}</span>
                </span>
              </td>
              <td className="w-12 py-1 text-right tabular-nums">{d.value.toLocaleString()}</td>
              <td className="w-10 py-1 text-right tabular-nums text-muted-foreground">{((d.value / total) * 100).toFixed(0)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
