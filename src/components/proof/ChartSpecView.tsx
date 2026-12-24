// Draws one chart from the report's chart grammar (types/proofReport.ts),
// with the app's chart rules (lib/chartTheme.ts). Unknown kinds fall back to
// a plain table of the spec's data rather than guessing a picture.
import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { AREA, BAR, C, GRID, LINE, MARGIN, SERIES, X_CAT, X_TIME, Y_AXIS, compactNumber } from "@/lib/chartTheme";
import { Donut, Plot } from "@/components/charts/Visual";
import type {
  ChartSpec,
  ComparisonChart,
  FunnelChart,
  HeatmapChart,
  RankChart,
  SeriesChart,
  SmallMultiplesChart,
  TableChart,
  WaterfallChart,
} from "@/types/proofReport";
import { DASH, fmtPct, fmtValue, pctChange } from "./format";
import { cn } from "@/lib/utils";

const tipFmt = (format?: ChartSpec["format"], unit?: string) => (v: number | string) => fmtValue(v as number, format, unit);

function SeriesView({ spec, height }: { spec: SeriesChart; height: number }) {
  const xProps = spec.x.type === "time" ? X_TIME : X_CAT;
  const multi = spec.series.length > 1;
  const legend = multi ? (
    <div className="mb-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
      {spec.series.map((s, i) => (
        <span key={s.field} className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded" style={{ background: SERIES[i % SERIES.length] }} />
          {s.label}
        </span>
      ))}
    </div>
  ) : null;
  const ready = spec.data.length > 0;
  const color = (i: number) => (multi ? SERIES[i % SERIES.length] : C.blue);
  const fmt = tipFmt(spec.format, spec.unit);
  return (
    <>
      {legend}
      <Plot height={height} ready={ready} empty="No data in this period">
        {spec.kind === "line" ? (
          <LineChart data={spec.data} margin={MARGIN}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey={spec.x.field} {...xProps} />
            <YAxis {...Y_AXIS} />
            <Tooltip formatter={fmt} />
            {spec.series.map((s, i) => <Line key={s.field} {...LINE} dataKey={s.field} name={s.label} stroke={color(i)} />)}
          </LineChart>
        ) : spec.kind === "area" ? (
          <AreaChart data={spec.data} margin={MARGIN}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey={spec.x.field} {...xProps} />
            <YAxis {...Y_AXIS} />
            <Tooltip formatter={fmt} />
            {spec.series.map((s, i) => <Area key={s.field} {...AREA} dataKey={s.field} name={s.label} stroke={color(i)} fill={color(i)} />)}
          </AreaChart>
        ) : (
          <BarChart data={spec.data} margin={MARGIN}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey={spec.x.field} {...xProps} />
            <YAxis {...Y_AXIS} />
            <Tooltip formatter={fmt} />
            {spec.series.map((s, i) => (
              <Bar key={s.field} {...BAR} dataKey={s.field} name={s.label} fill={color(i)} stackId={spec.kind === "stacked_bar" ? "s" : undefined} />
            ))}
          </BarChart>
        )}
      </Plot>
    </>
  );
}

/** Metrics as rows, periods as columns, with the change from the previous column. */
function ComparisonView({ spec }: { spec: ComparisonChart }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px] sm:text-[13px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-muted-foreground">
            <th className="py-1.5 pr-3 text-left font-medium">Metric</th>
            {spec.periods.map((p) => <th key={p} className="py-1.5 pl-3 text-right font-medium">{p}</th>)}
          </tr>
        </thead>
        <tbody>
          {spec.metrics.map((m) => {
            const max = Math.max(0, ...m.values.map((v) => v ?? 0));
            return (
              <tr key={m.label} className="border-b border-border/60 last:border-0 align-top">
                <td className="py-2 pr-3 text-muted-foreground">{m.label}</td>
                {m.values.map((v, i) => {
                  const ch = i > 0 ? pctChange(m.values[i - 1], v) : null;
                  const good = ch === null ? null : (ch >= 0) === (m.up_is_good ?? true);
                  return (
                    <td key={i} className="py-2 pl-3 text-right">
                      <div className="tabular-nums">{fmtValue(v, m.format ?? spec.format, m.unit ?? spec.unit)}</div>
                      <div className="ml-auto mt-1 h-1 w-full max-w-[6rem] rounded-[1px] bg-foreground/[0.06]" aria-hidden="true">
                        <div className="h-full rounded-[1px]" style={{ width: `${max ? ((v ?? 0) / max) * 100 : 0}%`, background: i === m.values.length - 1 ? C.blue : "hsl(var(--muted-foreground) / 0.45)" }} />
                      </div>
                      {i > 0 && (
                        <div className={cn("mt-0.5 text-[11px] tabular-nums", good === null ? "text-muted-foreground" : good ? "text-sys-green" : "text-sys-orange")}>
                          {fmtPct(ch)}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SmallMultiplesView({ spec }: { spec: SmallMultiplesChart }) {
  const xProps = spec.x.type === "time" ? X_TIME : X_CAT;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {spec.panels.map((p) => {
        const last = [...spec.data].reverse().find((d) => d[p.field] !== null && d[p.field] !== undefined);
        return (
          <div key={p.field} className="min-w-0">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="truncate text-[12px] text-muted-foreground">{p.title}</span>
              <span className="text-[13px] font-medium tabular-nums">{last ? fmtValue(last[p.field] as number, p.format, p.unit) : DASH}</span>
            </div>
            <Plot height={110} ready={spec.data.length > 0} empty="No data">
              <AreaChart data={spec.data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey={spec.x.field} {...xProps} minTickGap={60} />
                <YAxis {...Y_AXIS} tickCount={3} />
                <Tooltip formatter={tipFmt(p.format, p.unit)} />
                <Area {...AREA} dataKey={p.field} name={p.title} stroke={C.blue} fill={C.blue} />
              </AreaChart>
            </Plot>
          </div>
        );
      })}
    </div>
  );
}

/** Horizontal bars, each step as a share of the first, with step-to-step conversion. */
function FunnelView({ spec }: { spec: FunnelChart }) {
  const first = spec.steps[0]?.value || 0;
  if (!spec.steps.length) return <p className="py-8 text-center text-[12px] text-muted-foreground">No data in this period</p>;
  return (
    <ol className="space-y-2.5">
      {spec.steps.map((s, i) => {
        const conv = i > 0 && spec.steps[i - 1].value ? (s.value / spec.steps[i - 1].value) * 100 : null;
        return (
          <li key={s.label}>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate">{s.label}</span>
              <span className="shrink-0 tabular-nums">
                {s.value.toLocaleString()}
                {conv !== null && <span className="ml-2 text-[11px] text-muted-foreground">{conv.toFixed(0)}% of previous</span>}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-[1px] bg-foreground/[0.06]">
              <div className="h-full rounded-[1px]" style={{ width: `${first ? (s.value / first) * 100 : 0}%`, background: C.blue, opacity: 1 - i * 0.12 }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Cohort retention: blue cells, stronger for higher shares. */
function HeatmapView({ spec }: { spec: HeatmapChart }) {
  if (!spec.rows.length) return <p className="py-8 text-center text-[12px] text-muted-foreground">No cohorts in this period</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-[2px] text-[11px]">
        <thead>
          <tr className="text-muted-foreground">
            <th className="px-1.5 py-1 text-left font-medium">Cohort</th>
            {spec.row_totals && <th className="px-1.5 py-1 text-right font-medium">Size</th>}
            {spec.columns.map((c) => <th key={c} className="px-1.5 py-1 text-center font-medium">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {spec.rows.map((r, ri) => (
            <tr key={r}>
              <td className="whitespace-nowrap px-1.5 py-1 text-muted-foreground">{r}</td>
              {spec.row_totals && <td className="px-1.5 py-1 text-right tabular-nums text-muted-foreground">{spec.row_totals[ri]?.toLocaleString() ?? DASH}</td>}
              {spec.columns.map((c, ci) => {
                const v = spec.values[ri]?.[ci] ?? null;
                return (
                  <td
                    key={c}
                    className="min-w-[2.75rem] rounded-[2px] px-1.5 py-1.5 text-center tabular-nums"
                    style={v === null ? undefined : { background: `hsl(var(--blue) / ${0.08 + v * 0.8})`, color: v > 0.55 ? "white" : undefined }}
                    title={v === null ? "Not reached yet" : `${(v * 100).toFixed(1)}% of ${r}`}
                  >
                    {v === null ? "" : `${Math.round(v * 100)}%`}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RankView({ spec }: { spec: RankChart }) {
  const max = Math.max(1, ...spec.items.map((i) => i.value));
  return (
    <div>
      <p className="mb-3 text-[13px]">
        <span className="text-[22px] font-semibold tabular-nums">#{spec.position.toLocaleString()}</span>
        <span className="ml-1.5 text-muted-foreground">of {spec.of.toLocaleString()}</span>
      </p>
      <ul className="space-y-1.5">
        {spec.items.map((it) => (
          <li key={it.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-[12px]">
            <span className={cn("truncate", it.highlight ? "font-medium text-foreground" : "text-muted-foreground")}>{it.label}</span>
            <span className="h-1.5 rounded-[1px] bg-foreground/[0.06]">
              <span className="block h-full rounded-[1px]" style={{ width: `${(it.value / max) * 100}%`, background: it.highlight ? C.blue : "hsl(var(--muted-foreground) / 0.45)" }} />
            </span>
            <span className="tabular-nums">{fmtValue(it.value, spec.format, spec.unit)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Totals as solid blue columns, decreases orange, increases blue, floating between. */
function WaterfallView({ spec, height, onSelect, selected }: { spec: WaterfallChart; height: number; onSelect?: (key: string) => void; selected?: string | null }) {
  // Memoised so selecting a step does not hand Recharts new data (which
  // would replay the entry animation on every click).
  const data = useMemo(() => {
    let running = 0;
    return spec.steps.map((s) => {
      if (s.type === "total") {
        running = s.value;
        return { ...s, base: 0, bar: s.value };
      }
      const start = running;
      running += s.value;
      return { ...s, base: Math.min(start, running), bar: Math.abs(s.value) };
    });
  }, [spec.steps]);
  return (
    <Plot height={height} ready={data.length > 0} empty="Nothing to reconcile in this period">
      <BarChart data={data} margin={{ ...MARGIN, top: 18 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" {...X_CAT} interval={0} />
        <YAxis {...Y_AXIS} />
        <Tooltip
          formatter={(_v: unknown, _n: unknown, item: { payload?: { value: number; type: string } }) => [
            `${item.payload && item.payload.type === "delta" && item.payload.value > 0 ? "+" : ""}${fmtValue(item.payload?.value ?? 0, spec.format, spec.unit)}`,
            "Records",
          ]}
        />
        <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
        <Bar
          {...BAR}
          dataKey="bar"
          stackId="w"
          cursor={onSelect ? "pointer" : undefined}
          onClick={(d: { key?: string }) => d?.key && onSelect?.(d.key)}
        >
          <LabelList
            dataKey="value"
            position="top"
            className="fill-muted-foreground text-[11px] tabular-nums"
            formatter={(v: number) => compactNumber(v)}
          />
          {data.map((d) => (
            <Cell
              key={d.key}
              fill={d.type === "total" ? C.blue : d.value < 0 ? C.orange : C.teal}
              fillOpacity={selected && selected !== d.key ? 0.35 : 1}
            />
          ))}
        </Bar>
      </BarChart>
    </Plot>
  );
}

function TableView({ spec }: { spec: TableChart }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-muted-foreground">
            {spec.columns.map((c) => <th key={c.field} className={cn("py-1.5 font-medium", c.numeric ? "pl-3 text-right" : "pr-3 text-left")}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {spec.rows.map((r, i) => (
            <tr key={i} className="border-b border-border/60 last:border-0">
              {spec.columns.map((c) => (
                <td key={c.field} className={cn("py-2", c.numeric ? "pl-3 text-right tabular-nums" : "pr-3")}>
                  {c.numeric ? fmtValue(r[c.field] as number, c.format) : (r[c.field] ?? DASH)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ChartSpecView({
  spec,
  height = 220,
  onSelect,
  selected,
}: {
  spec: ChartSpec;
  height?: number;
  /** Waterfall: called with the clicked step's key (drill-down). */
  onSelect?: (key: string) => void;
  selected?: string | null;
}) {
  switch (spec.kind) {
    case "line":
    case "area":
    case "bar":
    case "stacked_bar":
      return <SeriesView spec={spec} height={height} />;
    case "comparison":
      return <ComparisonView spec={spec} />;
    case "small_multiples":
      return <SmallMultiplesView spec={spec} />;
    case "funnel":
      return <FunnelView spec={spec} />;
    case "heatmap":
      return <HeatmapView spec={spec} />;
    case "rank":
      return <RankView spec={spec} />;
    case "waterfall":
      return <WaterfallView spec={spec} height={height} onSelect={onSelect} selected={selected} />;
    case "donut":
      return <Donut stacked height={140} unit={spec.unit} data={spec.slices.map((s, i) => ({ name: s.label, value: s.value, color: SERIES[i % SERIES.length] }))} />;
    case "table":
      return <TableView spec={spec} />;
    default:
      return <p className="py-6 text-center text-[12px] text-muted-foreground">This chart type is not supported by this version of the page.</p>;
  }
}
