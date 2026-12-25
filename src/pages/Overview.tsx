// /app: where a signed-in person starts. The network right now (real, from
// stored ledgers), their projects, and the next useful actions.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, Box, CheckCircle2, Coins, Database, FileBarChart, FolderKanban, ShieldCheck } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { EmptyState, StatTile } from "@/components/brand";
import { useAuth } from "@/contexts/AuthContext";
import { buildApiUrl, BACKEND_CONFIGURED } from "@/config/api";

interface Point {
  block_number: number;
  stats?: { total_transactions?: number; successful_txs?: number; failed_txs?: number; operations?: number; avg_fee?: string };
}

function useNetwork() {
  const [points, setPoints] = useState<Point[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!BACKEND_CONFIGURED) return setError(true);
    let stop = false;
    fetch(buildApiUrl("dashboards/history?chain=stellar&limit=60"), { signal: AbortSignal.timeout(10000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((b) => !stop && setPoints(b?.points ?? []))
      .catch(() => !stop && setError(true));
    return () => {
      stop = true;
    };
  }, []);
  return { points, error };
}

const ACTIONS = [
  { to: "/app/reports", icon: FileBarChart, title: "Make a Proof Report", body: "A contract or asset, for a quarter or any period, signed by BlocRA." },
  { to: "/app/query", icon: Database, title: "Query in SQL", body: "Stored ledgers, transactions, operations and contract events." },
  { to: "/verify", icon: ShieldCheck, title: "Verify a report", body: "Check a file's signature and its on-chain fingerprint." },
];

export default function Overview() {
  const { user } = useAuth();
  const { points, error } = useNetwork();
  const n = points?.length ?? 0;
  const last = n ? points![n - 1] : null;
  const txs = points?.map((p) => p.stats?.total_transactions ?? null) ?? [];
  const sum = (k: "total_transactions" | "successful_txs" | "operations") => points?.reduce((a, p) => a + (p.stats?.[k] ?? 0), 0) ?? 0;
  const total = sum("total_transactions");
  const ok = sum("successful_txs");
  // Mean fee per transaction over the same ledgers as the other tiles
  // (each ledger's average weighted by its transaction count).
  const feeTotal = points?.reduce((a, p) => a + (Number(p.stats?.avg_fee) || 0) * (p.stats?.total_transactions ?? 0), 0) ?? 0;
  const fee = total ? feeTotal / total : null;

  return (
    <Page title={user?.displayName ? `Welcome back, ${user.displayName.split(" ")[0]}` : "Overview"} subtitle={user ? "Your projects and the network right now" : "The network right now, and where to start"}>
      <section aria-labelledby="net" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="net" className="text-h2">
            Network
          </h2>
          <Link to="/app/network" className="text-small text-link hover:underline">
            Network dashboard →
          </Link>
        </div>
        {error && !points ? (
          <EmptyState title="Network data isn't available" body="BlocRA's backend couldn't be reached. Stored ledgers appear here when it is back." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile color="blue" icon={Box} label="Latest ledger" value={last ? last.block_number.toLocaleString() : null} source="onchain" />
            <StatTile color="purple" icon={ArrowLeftRight} label={`Transactions · last ${n || "—"} ledgers`} value={points ? total.toLocaleString() : null} spark={txs} source="onchain" />
            <StatTile color="green" icon={CheckCircle2} label="Succeeded" value={points && total ? ((ok / total) * 100).toFixed(1) : null} unit="%" hint={`of ${total.toLocaleString()} transactions`} source="computed" />
            <StatTile color="orange" icon={Coins} label={`Average fee · last ${n || "—"} ledgers`} value={fee !== null && Number.isFinite(fee) ? fee.toFixed(5) : null} unit="XLM" source="onchain" />
          </div>
        )}
      </section>

      <section aria-labelledby="projects" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="projects" className="text-h2">
            Projects
          </h2>
          <Link to="/app/projects" className="text-small text-link hover:underline">
            All projects →
          </Link>
        </div>
        <EmptyState
          icon={FolderKanban}
          title={user ? "No projects yet" : "Projects are saved to an account"}
          body={
            user
              ? "A project groups a contract or asset with your own data sources, so its reports can line on-chain figures up with yours."
              : "Everything else here works without one. When you want reports that line your own data up with on-chain figures, sign in and create a project."
          }
          action={
            <Button asChild variant={user ? "default" : "outline"}>
              <Link to={user ? "/app/projects" : "/auth?next=%2Fapp%2Fprojects"}>
                {user ? "Create a project" : "Sign in to create a project"} <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          }
        />
      </section>

      <section aria-labelledby="next" className="space-y-3">
        <h2 id="next" className="text-h2">
          Next steps
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {ACTIONS.map((a) => (
            <Link key={a.to} to={a.to} className="glass glass-hover group rounded-[var(--radius)] p-4">
              <a.icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 text-h3">{a.title}</p>
              <p className="mt-1 text-body text-muted-foreground">{a.body}</p>
            </Link>
          ))}
        </div>
      </section>
    </Page>
  );
}
