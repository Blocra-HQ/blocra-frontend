// The Proof Report as the backend serves it (GET /api/proof-reports/{id}).
//
// Charts use a fixed grammar (`ChartSpec`): the backend validates every spec
// against it (no pies over 5 slices, no dual axes) before a report is signed,
// and the frontend only knows how to draw these kinds. Every figure comes from
// the backend; the page computes nothing it then presents as fact.

export type PeriodKind = "quarter" | "month" | "year" | "custom";

export interface ReportPeriod {
  kind: PeriodKind;
  /** e.g. "Q3 2026". */
  label: string;
  /** ISO dates, UTC, both included. */
  from: string;
  to: string;
}

export type ValueFormat = "number" | "compact" | "percent" | "currency" | "duration" | "text";

export interface Headline {
  label: string;
  value: number | string | null;
  unit?: string;
  format?: ValueFormat;
  /** Relative change vs the previous period, in percent. */
  change_pct?: number | null;
  /** e.g. "vs Q2 2026". */
  change_label?: string;
  up_is_good?: boolean;
  /** Where the figure comes from. */
  source?: "onchain" | "backend" | "computed";
}

/** A data point: field name to value. */
export type Datum = Record<string, string | number | null>;

interface ChartBase {
  title: string;
  description?: string;
  unit?: string;
  format?: ValueFormat;
  /** Shown under the chart: what was counted and from where. */
  note?: string;
}

/** Lines, areas and bars over time or categories. */
export interface SeriesChart extends ChartBase {
  kind: "line" | "area" | "bar" | "stacked_bar";
  x: { field: string; type: "time" | "category" };
  series: { field: string; label: string }[];
  data: Datum[];
}

/** Each metric across periods, side by side, with the change between them. */
export interface ComparisonChart extends ChartBase {
  kind: "comparison";
  periods: string[];
  metrics: { label: string; values: (number | null)[]; format?: ValueFormat; unit?: string; up_is_good?: boolean }[];
}

/** One small chart per metric, same x axis. */
export interface SmallMultiplesChart extends ChartBase {
  kind: "small_multiples";
  x: { field: string; type: "time" | "category" };
  panels: { title: string; field: string; format?: ValueFormat; unit?: string }[];
  data: Datum[];
}

/** Ordered steps, e.g. sign-ups → wallet connected → first transaction. */
export interface FunnelChart extends ChartBase {
  kind: "funnel";
  steps: { label: string; value: number; source?: "onchain" | "backend" | "computed" }[];
}

/** Cohorts (rows) by periods since start (columns); values are shares 0–1. */
export interface HeatmapChart extends ChartBase {
  kind: "heatmap";
  rows: string[];
  columns: string[];
  /** values[row][column]; null where the cohort has not reached that column. */
  values: (number | null)[][];
  /** Size of each cohort, shown next to the row label. */
  row_totals?: number[];
}

/** Where the subject stands among its peers. */
export interface RankChart extends ChartBase {
  kind: "rank";
  position: number;
  of: number;
  items: { label: string; value: number; highlight?: boolean }[];
}

/** From one total to another through additions and subtractions. */
export interface WaterfallChart extends ChartBase {
  kind: "waterfall";
  steps: { key: string; label: string; value: number; type: "total" | "delta" }[];
}

export interface DonutChart extends ChartBase {
  kind: "donut";
  /** At most five; the backend groups the rest into "Other". */
  slices: { label: string; value: number }[];
}

export interface TableChart extends ChartBase {
  kind: "table";
  columns: { field: string; label: string; numeric?: boolean; format?: ValueFormat }[];
  rows: Datum[];
}

export type ChartSpec =
  | SeriesChart
  | ComparisonChart
  | SmallMultiplesChart
  | FunnelChart
  | HeatmapChart
  | RankChart
  | WaterfallChart
  | DonutChart
  | TableChart;

export interface ReportSection {
  id: string;
  title: string;
  /** Written from computed figures only. */
  narrative?: string;
  chart?: ChartSpec;
  charts?: ChartSpec[];
}

export type ReconBucket = "matched" | "failed" | "missing" | "unrecorded" | string;

export interface ReconRecord {
  bucket: ReconBucket;
  /** The backend's record id (event idempotency key, row id). */
  record_id?: string | null;
  tx_hash?: string | null;
  account?: string | null;
  amount?: string | null;
  asset?: string | null;
  occurred_at?: string | null;
  note?: string | null;
}

export interface Reconciliation {
  /** "Recorded by your backend" → "Settled on Stellar". */
  waterfall: WaterfallChart;
  buckets: { key: ReconBucket; label: string; count: number; amount?: string | null; description?: string }[];
  records: ReconRecord[];
  /** How records were matched: tx hash, memo, account + amount + time. */
  match_rules?: string[];
  narrative?: string;
}

export interface Methodology {
  counted: string[];
  excluded: string[];
  unknown: string[];
  notes?: string[];
  method_version?: string;
}

export interface Coverage {
  /** Share of the period's ledgers BlocRA has, 0–100. */
  pct?: number | null;
  from_ledger?: number | null;
  to_ledger?: number | null;
  caption?: string;
  gaps?: { from_ledger: number; to_ledger: number }[];
}

export interface Attestation {
  signer: string;
  method_version: string;
  payload_sha256: string;
  signature: string;
  signed_at: string;
}

export interface Publication {
  registry_id?: number | null;
  tx_hash: string;
  author: string;
  network?: "testnet" | "mainnet";
}

export interface ProofReport {
  id: string;
  title?: string;
  project: { id: number | string; name: string; logo_url?: string | null };
  subject?: { kind: string; id: string; label: string } | null;
  period: ReportPeriod;
  /** The period the changes compare against. */
  previous_period?: ReportPeriod | null;
  generated_at: string;
  demo?: boolean;
  cover: {
    headlines: Headline[];
    owner_verified: boolean;
    owner_verified_by?: string | null;
  };
  sections: ReportSection[];
  reconciliation?: Reconciliation | null;
  methodology: Methodology;
  coverage: Coverage;
  attestation?: Attestation | null;
  publication?: Publication | null;
}

export interface ShareLink {
  url: string;
  token?: string;
  expires_at?: string | null;
}
