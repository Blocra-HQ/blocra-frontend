// The Proof Report as the backend serves it (GET /api/proof-reports/{id}).
// Backend source of truth: blocra-backend src/services/proof_report.rs and
// src/services/chart_grammar.rs (validator) — keep the three in step.
//
// Charts use a fixed grammar (`ChartSpec`): the backend validates every spec
// against it (no pies over 5 slices, no dual axes) before a report is signed,
// and the frontend only knows how to draw these kinds. Every figure comes from
// the backend; the page computes nothing it then presents as fact.

export type PeriodKind = "quarter" | "month" | "year" | "custom";

export interface ReportPeriod {
  kind: PeriodKind;
  /** "2026-Q3", "2026-07", "2026" or "2026-07-01..2026-08-15". */
  label: string;
  /** ISO dates, UTC, both included. */
  from: string;
  to: string;
  /** Days in the period (current period only). */
  days?: number;
  /** Labels of the periods compared, oldest first, this one last. */
  compared?: string[];
}

export type ValueFormat = "number" | "compact" | "percent" | "currency" | "duration" | "text";

export interface Headline {
  /** Stable key, e.g. "active_accounts", "transactions", "settled_pct", "new_accounts". */
  key?: string;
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
  /** The previous period's value. */
  previous?: number | null;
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
  /** "comparison" | "trends" | "funnel" | "retention" | "ecosystem" | "reconciliation". */
  id: string;
  title: string;
  /** Written from computed figures only. */
  narrative?: string;
  chart?: ChartSpec;
  charts?: ChartSpec[];
  /** True when the section has no data for this project and period (narrative says why). */
  empty?: boolean;
}

/** "underpaid": settled, but not the amount owed ("mismatch" in reports made before 25 Dec 2026). */
export type ReconBucket = "matched" | "failed" | "missing" | "underpaid" | "mismatch" | "unrecorded" | string;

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
  /** The app event's name, e.g. "payment". */
  event_name?: string | null;
  /** Explorer link for tx_hash. */
  tx_url?: string | null;
  /** For matched rows: "tx_hash" | "memo" | "account_amount". */
  matched_by?: string | null;
  /** The order the record belongs to (order_id, payment_id, invoice_id). */
  order_id?: string | null;
  /** What settled on-chain, when known (amount is what was owed). */
  settled_amount?: string | null;
}

export interface Reconciliation {
  /** "Recorded by your backend" → "Settled on Stellar". */
  waterfall: WaterfallChart;
  buckets: { key: ReconBucket; label: string; count: number; amount?: string | null; description?: string }[];
  records: ReconRecord[];
  /** How records were matched: tx hash, memo, account + amount + time. */
  match_rules?: string[];
  narrative?: string;
  recorded?: number;
  settled?: number;
  /** Share of recorded payments that settled, 0–100. */
  settled_pct?: number | null;
  matched_by?: Record<string, number>;
  /** Unrecorded payments count from here (RFC 3339). */
  reporting_started_at?: string | null;
  /** Payments received before reporting began; not counted as unrecorded. */
  before_reporting?: number;
}

export interface Methodology {
  counted: string[];
  excluded: string[];
  unknown: string[];
  notes?: string[];
  method_version?: string;
}

export interface Coverage {
  collection_started?: string | null;
  days_in_period?: number;
  days_collected?: number;
  ledgers_collected?: number;
  period_complete?: boolean;
  events_received?: number;
  payments_recorded?: number;
  reconciliation_truncated?: boolean;
  hash_lookups_skipped?: number;
  reporting_started_at?: string | null;
  settlements_before_reporting?: number;
  /** Share of the period's ledgers BlocRA has, 0–100. */
  pct?: number | null;
  from_ledger?: number | null;
  to_ledger?: number | null;
  caption?: string;
  gaps?: { from_ledger: number; to_ledger: number }[];
}

export interface Attestation {
  algorithm?: "ed25519";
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
  /** When the owner recorded it (RFC 3339). BlocRA stores it as reported. */
  recorded_at?: string;
}

export interface ProofReport {
  /** Report id (string). Not part of the signed bytes. */
  id: string;
  type?: "proof_report";
  version?: number;
  /** "proof/1"; equals attestation.method_version. */
  method_version?: string;
  chain?: "stellar";
  network?: "testnet" | "mainnet";
  title?: string;
  project: {
    id: number | string;
    name: string;
    logo_url?: string | null;
    description?: string | null;
    github_repo?: string | null;
    /** Contract ids (C...), "XLM" or "CODE:ISSUER". */
    subjects?: string[];
    /** Stellar accounts whose payments were reconciled. */
    accounts?: string[];
  };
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
    verified_sources?: { source_id: number; name: string; kind: string; verified_at: number; verified_by?: string | null; method?: string | null }[];
    verification?: { status: "signed" | "unsigned"; signer?: string | null; method_version: string };
  };
  sections: ReportSection[];
  reconciliation?: Reconciliation | null;
  methodology: Methodology;
  coverage: Coverage;
  attestation?: Attestation | null;
  publication?: Publication | null;
  project_id?: number;
  /** Unix seconds. */
  created_at?: number;
  /** The exact signed bytes and signature, for `blocra verify` (download this as .json). Null if unsigned. */
  signed?: { report_json: string; attestation: Attestation } | null;
  /** Owner only. */
  shares?: { id: number; expires_at: string; revoked_at: string | null; created_at: string; active: boolean }[];
  /** Share view only: when the link expires (RFC 3339). */
  shared_until?: string;
}

export interface ShareLink {
  /** `${PUBLIC_URL}/r/{token}`; shown once. */
  url: string;
  token?: string;
  /** RFC 3339. */
  expires_at?: string | null;
  share_id?: number;
}
