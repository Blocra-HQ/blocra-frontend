// Recorded by your backend → settled on-chain, as a waterfall. Clicking a step
// (or a bucket below it) lists the records behind it, each with its transaction.
import { useMemo, useState } from "react";
import { Visual } from "@/components/charts/Visual";
import { EXPLORER_BASE } from "@/config/registry";
import type { Reconciliation as Recon } from "@/types/proofReport";
import { ChartSpecView } from "./ChartSpecView";
import { DASH, shortHash } from "./format";
import { cn } from "@/lib/utils";

const PAGE = 50;

/** "USDC:GBBD…" → "USDC"; "native" → "XLM". The issuer is on the transaction page. */
const assetCode = (a: string) => (a === "native" ? "XLM" : a.split(":")[0]);
/** "12.0000000" → "12". */
const trimAmount = (a: string) => (a.includes(".") ? a.replace(/\.?0+$/, "") : a);

export function Reconciliation({ recon }: { recon: Recon }) {
  const [bucket, setBucket] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const records = useMemo(() => (bucket ? recon.records.filter((r) => r.bucket === bucket) : recon.records), [recon.records, bucket]);
  const select = (key: string) => {
    setBucket((b) => (b === key ? null : key));
    setShown(PAGE);
  };

  return (
    <Visual title={recon.waterfall.title || "Reconciliation"} description={recon.waterfall.description ?? "Records from your backend matched against settled transactions"}>
      <ChartSpecView spec={recon.waterfall} height={240} onSelect={select} selected={bucket} />
      {recon.narrative && <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{recon.narrative}</p>}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {recon.buckets.map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => select(b.key)}
            aria-pressed={bucket === b.key}
            className={cn(
              "rounded-md border px-3 py-2 text-left transition-colors",
              bucket === b.key ? "border-primary/60 bg-primary/[0.06]" : "border-border hover:border-foreground/25",
            )}
          >
            <span className="block text-[11px] text-muted-foreground">{b.label}</span>
            <span className="block text-[18px] font-semibold tabular-nums">{b.count.toLocaleString()}</span>
            {b.amount && <span className="block text-[11px] tabular-nums text-muted-foreground">{b.amount}</span>}
          </button>
        ))}
      </div>

      {recon.before_reporting ? (
        <p className="mt-3 text-[12px] text-muted-foreground">
          {recon.before_reporting.toLocaleString()} {recon.before_reporting === 1 ? "payment" : "payments"} to these accounts settled before your backend
          started reporting{recon.reporting_started_at ? ` (${recon.reporting_started_at.replace("T", " ").slice(0, 16)} UTC)` : ""}. They are not counted as
          unrecorded, because there was nothing to record them against yet.
        </p>
      ) : null}

      <div className="mt-4">
        <div className="mb-2 flex items-baseline justify-between gap-2 text-[12px] text-muted-foreground">
          <span>{bucket ? `${recon.buckets.find((b) => b.key === bucket)?.label ?? bucket}: ${records.length.toLocaleString()} ${records.length === 1 ? "record" : "records"}` : `All records: ${records.length.toLocaleString()}`}</span>
          {bucket && (
            <button type="button" className="text-primary hover:underline" onClick={() => setBucket(null)}>
              Show all
            </button>
          )}
        </div>
        {records.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-muted-foreground">No records in this bucket.</p>
        ) : (
          <div className="max-h-[420px] overflow-auto rounded-md border border-border">
            <table className="w-full min-w-[36rem] text-[12px]">
              <thead className="sticky top-0 bg-background/95 backdrop-blur">
                <tr className="border-b border-border text-[11px] text-muted-foreground">
                  <th className="px-3 py-1.5 text-left font-medium">Status</th>
                  <th className="px-3 py-1.5 text-left font-medium">Order</th>
                  <th className="px-3 py-1.5 text-left font-medium">Transaction</th>
                  <th className="px-3 py-1.5 text-right font-medium">Amount</th>
                  <th className="px-3 py-1.5 text-right font-medium">Time (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {records.slice(0, shown).map((r, i) => (
                  <tr key={`${r.record_id ?? r.tx_hash ?? i}-${i}`} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-1.5">{recon.buckets.find((b) => b.key === r.bucket)?.label ?? r.bucket}</td>
                    <td className="px-3 py-1.5 font-mono" title={r.record_id ?? undefined}>{r.order_id ? shortHash(r.order_id, 14, 4) : r.record_id ? shortHash(r.record_id, 10, 4) : DASH}</td>
                    <td className="px-3 py-1.5 font-mono">
                      {r.tx_hash ? (
                        <a className="text-primary hover:underline" href={`${EXPLORER_BASE}/tx/${r.tx_hash}`} target="_blank" rel="noreferrer">
                          {shortHash(r.tx_hash)}
                        </a>
                      ) : (
                        DASH
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{r.amount ? (
                        <>
                          {r.settled_amount && trimAmount(r.settled_amount) !== trimAmount(r.amount) && (
                            <span className="text-sys-orange">{trimAmount(r.settled_amount)} of </span>
                          )}
                          {trimAmount(r.amount)}
                          {r.asset ? ` ${assetCode(r.asset)}` : ""}
                        </>
                      ) : (
                        DASH
                      )}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{r.occurred_at ? r.occurred_at.replace("T", " ").slice(0, 19) : DASH}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {records.length > shown && (
          <button type="button" className="mt-2 text-[12px] text-primary hover:underline" onClick={() => setShown((s) => s + PAGE * 4)}>
            Show more ({(records.length - shown).toLocaleString()} left)
          </button>
        )}
      </div>

      {recon.match_rules && recon.match_rules.length > 0 && (
        <details className="mt-3 text-[12px] text-muted-foreground">
          <summary className="cursor-pointer">How records were matched</summary>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {recon.match_rules.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </details>
      )}
    </Visual>
  );
}
