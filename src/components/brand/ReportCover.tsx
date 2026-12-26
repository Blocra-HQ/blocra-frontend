// Page one of a Proof Report: project, period, three headline figures,
// verification and ownership status, and coverage.
import type { ReactNode } from "react";
import { BadgeCheck, FileSignature, ShieldCheck } from "lucide-react";
import { StatTile, type StatChange } from "./StatTile";
import { CoverageBar } from "./CoverageBar";
import type { ProofSource } from "./ProofChip";

export interface Headline {
  label: string;
  value: string | number | null;
  unit?: string;
  change?: StatChange | null;
  source?: ProofSource;
  sourceHref?: string;
}

export function ReportCover({
  project,
  subject,
  period,
  headlines,
  published,
  signed = true,
  ownerVerified,
  coveragePct,
  coverageCaption,
  coverageShowPct = true,
  logo,
  extra,
}: {
  project: string;
  /** e.g. "Contract CDL74R…IGWA" or "USDC". */
  subject: string;
  /** e.g. "Q4 2026 · 1 Oct – 31 Dec (UTC)". */
  period: string;
  headlines: Headline[];
  /** Registry transaction when the report is published on Stellar. */
  published?: { txHash: string; href: string } | null;
  /** False when the server had no signing key: the badge then says so. Default true. */
  signed?: boolean;
  ownerVerified?: boolean;
  coveragePct?: number | null;
  coverageCaption?: string;
  /** False when the caption already says how much is covered. */
  coverageShowPct?: boolean;
  logo?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <section className="space-y-6 glass rounded-[var(--radius)] p-5 sm:p-8" aria-label="Report cover">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-small uppercase tracking-wider text-muted-foreground">Proof Report</p>
          <h1 className="text-h1">{project}</h1>
          <p className="text-body text-muted-foreground">
            {subject} · <span className="num">{period}</span>
          </p>
        </div>
        {logo ?? <img src="/logo.svg" alt="BlocRA" className="h-10 w-10 shrink-0" />}
      </header>

      <div className="flex flex-wrap gap-2">
        {published ? (
          <a href={published.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-verified/40 px-2 py-1 text-small text-verified hover:border-verified">
            <ShieldCheck className="h-3.5 w-3.5" /> Verified on-chain · <span className="num">{published.txHash.slice(0, 8)}…</span>
          </a>
        ) : signed ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-small text-muted-foreground">
            <FileSignature className="h-3.5 w-3.5" /> Signed by BlocRA · not yet published
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-small text-muted-foreground">
            <FileSignature className="h-3.5 w-3.5" /> Not signed · this server has no signing key
          </span>
        )}
        {ownerVerified && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-verified/40 px-2 py-1 text-small text-verified">
            <BadgeCheck className="h-3.5 w-3.5" /> Owner verified
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {headlines.slice(0, 3).map((h) => (
          <StatTile key={h.label} label={h.label} value={h.value} unit={h.unit} change={h.change} source={h.source} sourceHref={h.sourceHref} />
        ))}
      </div>

      <CoverageBar pct={coveragePct} caption={coverageCaption} showPct={coverageShowPct} />
      {extra}
    </section>
  );
}
