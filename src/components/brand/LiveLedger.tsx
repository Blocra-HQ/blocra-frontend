// The latest Stellar ledger BlocRA has stored, in the header. The dot
// pulses quietly when a new one arrives and turns amber when the data is
// more than 30 s old (collector behind or backend unreachable).
import { useEffect, useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { buildApiUrl, BACKEND_CONFIGURED } from "@/config/api";
import { cn } from "@/lib/utils";

interface Latest {
  ledger: number;
  closedAt: number;
}

export function LiveLedger({ className }: { className?: string }) {
  const [latest, setLatest] = useState<Latest | null>(null);
  const [error, setError] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!BACKEND_CONFIGURED) return;
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch(buildApiUrl("dashboards/history?chain=stellar&limit=1"), { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(String(res.status));
        const body = await res.json();
        const pts = body?.points ?? [];
        const p = pts[pts.length - 1];
        if (!p || stop) return;
        const next = { ledger: Number(p.block_number), closedAt: Number(p.timestamp) * 1000 };
        if (last.current !== null && next.ledger > last.current) setPulse((n) => n + 1);
        last.current = next.ledger;
        setLatest(next);
        setError(false);
      } catch {
        if (!stop) setError(true);
      }
    };
    tick();
    const poll = setInterval(tick, 5000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, []);

  const age = latest ? Math.max(0, Math.round((now - latest.closedAt) / 1000)) : null;
  const stale = error || age === null || age > 30;
  const label = !BACKEND_CONFIGURED
    ? "Not connected to a backend"
    : !latest
      ? error
        ? "Ledger data unavailable"
        : "Waiting for the first ledger…"
      : `Ledger ${latest.ledger.toLocaleString()} · closed ${age}s ago${stale ? " (data is behind)" : ""}`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="status" aria-label={label} className={cn("hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 sm:inline-flex", className)}>
          <span className="relative flex h-2 w-2">
            <span key={pulse} className={cn("absolute inline-flex h-full w-full rounded-full opacity-0", !stale && pulse > 0 && "animate-ledger-ping bg-chart-1")} />
            <span className={cn("relative inline-flex h-2 w-2 rounded-full", stale ? "bg-warning" : "bg-chart-1")} />
          </span>
          <span className="num text-small text-foreground">{latest ? latest.ledger.toLocaleString() : "—"}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}. From BlocRA's collector.</TooltipContent>
    </Tooltip>
  );
}
