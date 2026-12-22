// Admin: sign-ups and where they come from, usage, users and feedback.
// Only people whose verified email is in the server's ADMIN_EMAILS reach
// this page (ProtectedRoute admin) or its data (the server checks again).
import { useEffect, useState } from "react";
import { Activity, FileText, Loader2, MessageSquare, Search, UserPlus, Users } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { StatTile, EmptyState } from "@/components/brand";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ActivityLog {
  id: number;
  activity_type: string;
  description: string;
  created_at: string;
}

interface UserActivity {
  user_id: number;
  email: string | null;
  username: string | null;
  total_logins: number;
  total_queries: number;
  total_reports: number;
  last_activity: string | null;
  recent_activities: ActivityLog[];
}

interface AdminStats {
  total_users: number;
  active_users_today: number;
  total_queries_today: number;
  total_reports_today: number;
  most_queried_contracts: { contract_address: string; query_count: number; unique_users: number }[];
}

interface SourceCount {
  value: string;
  users: number;
}

interface SignupSources {
  total_users: number;
  last_30_days: number;
  answered: number;
  heard_about: SourceCount[];
  utm_source: SourceCount[];
  utm_campaign: SourceCount[];
  referrer: SourceCount[];
  landing_path: SourceCount[];
  daily: SourceCount[];
}

interface Feedback {
  id: number;
  name: string;
  email: string | null;
  message: string;
  page: string | null;
  created_at: string;
}

const when = (s: string | null) => (s ? new Date(s.replace(" ", "T") + (s.endsWith("Z") ? "" : "Z")).toLocaleString() : "Never");

/** A ranked list with proportional bars. */
function Breakdown({ title, rows, empty, color }: { title: string; rows: SourceCount[]; empty: string; color: string }) {
  const max = Math.max(1, ...rows.map((r) => r.users));
  return (
    <section className="glass rounded-[var(--radius)] p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.value} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate" title={r.value}>{r.value}</span>
                <span className="num shrink-0 text-muted-foreground">{r.users.toLocaleString()}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-foreground/[0.06]">
                <div className="h-full rounded-full" style={{ width: `${(r.users / max) * 100}%`, background: `hsl(var(--${color}))` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [signups, setSignups] = useState<SignupSources | null>(null);
  const [users, setUsers] = useState<UserActivity[] | null>(null);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<UserActivity | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient.get<{ data: { stats: AdminStats } }>("/admin/dashboard"),
      apiClient.get<{ data: SignupSources }>("/admin/signups"),
      apiClient.get<{ data: UserActivity[] }>("/admin/users"),
      apiClient.get<{ data: Feedback[] }>("/admin/feedback?limit=50"),
    ])
      .then(([d, s, u, f]) => {
        setStats(d.data.stats);
        setSignups(s.data);
        setUsers(u.data);
        setFeedback(f.data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load admin data"));
  }, []);

  const shown = (users ?? []).filter((u) =>
    `${u.email ?? ""} ${u.username ?? ""} ${u.user_id}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  return (
    <Page title="Admin" subtitle="Sign-ups, usage and feedback">
      {error && <p role="alert" className="mb-6 rounded-2xl bg-sys-red/10 px-4 py-3 text-sm text-sys-red">{error}</p>}
      {!stats && !error && (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      )}

      {stats && signups && (
        <div className="space-y-8">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile color="blue" icon={Users} label="Accounts" value={signups.total_users.toLocaleString()} />
            <StatTile color="green" icon={UserPlus} label="New in the last 30 days" value={signups.last_30_days.toLocaleString()} spark={signups.daily.map((d) => d.users)} />
            <StatTile color="purple" icon={Activity} label="Active today" value={stats.active_users_today.toLocaleString()} />
            <StatTile color="orange" icon={FileText} label="Reports today" value={stats.total_reports_today.toLocaleString()} />
          </div>

          <div>
            <h2 className="text-lg font-semibold tracking-tight">Where sign-ups come from</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {signups.answered.toLocaleString()} of {signups.total_users.toLocaleString()} accounts answered “How did you hear about BlocRA?”.
              Referrers and utm values are from each person's first visit.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Breakdown title="How did you hear about BlocRA?" rows={signups.heard_about} empty="No answers yet." color="blue" />
              <Breakdown title="Referring sites" rows={signups.referrer} empty="No referrers recorded yet." color="green" />
              <Breakdown title="utm_source" rows={signups.utm_source} empty="No utm_source values yet." color="purple" />
              <Breakdown title="utm_campaign" rows={signups.utm_campaign} empty="No campaigns yet." color="orange" />
              <Breakdown title="First page visited" rows={signups.landing_path} empty="No landing pages recorded yet." color="pink" />
              <Breakdown title="Most queried contracts" rows={stats.most_queried_contracts.map((c) => ({ value: c.contract_address, users: c.query_count }))} empty="No contract queries yet." color="teal" />
            </div>
          </div>

          <section>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <h2 className="text-lg font-semibold tracking-tight">Users</h2>
              <label className="glass flex h-9 items-center gap-2 rounded-full px-3 text-sm sm:w-72">
                <Search className="h-4 w-4 text-muted-foreground" />
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by email or name" className="w-full bg-transparent outline-none" aria-label="Filter users" />
              </label>
            </div>
            <div className="glass mt-4 overflow-hidden rounded-[var(--radius)]">
              {shown.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No users match.</p>
              ) : (
                <ul className="divide-y divide-border/60">
                  {shown.map((u) => (
                    <li key={u.user_id}>
                      <button type="button" onClick={() => setSelected(u)} className="flex w-full flex-col gap-1 px-5 py-3 text-left transition hover:bg-foreground/[0.04] sm:flex-row sm:items-center sm:justify-between">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{u.username || u.email || `User ${u.user_id}`}</span>
                          <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                        </span>
                        <span className="num flex shrink-0 gap-4 text-xs text-muted-foreground">
                          <span>{u.total_queries} queries</span>
                          <span>{u.total_reports} reports</span>
                          <span>Last active {when(u.last_activity)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold tracking-tight">Feedback</h2>
            {feedback.length === 0 ? (
              <EmptyState icon={MessageSquare} title="No feedback yet" body="Messages sent from the feedback button appear here." className="mt-4" />
            ) : (
              <ul className="mt-4 space-y-3">
                {feedback.map((f) => (
                  <li key={f.id} className="glass rounded-[var(--radius)] p-4 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{f.name}{f.email && <span className="font-normal text-muted-foreground"> · {f.email}</span>}</span>
                      <span className="text-xs text-muted-foreground">{when(f.created_at)}{f.page && ` · ${f.page}`}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{f.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.username || selected.email || `User ${selected.user_id}`}</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-3">
                {[["Sign-ins", selected.total_logins], ["Queries", selected.total_queries], ["Reports", selected.total_reports]].map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-foreground/[0.04] p-3">
                    <p className="text-xs text-muted-foreground">{k}</p>
                    <p className="num text-xl font-semibold">{v}</p>
                  </div>
                ))}
              </div>
              <h3 className="mt-2 text-sm font-semibold">Recent activity</h3>
              {selected.recent_activities.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {selected.recent_activities.map((a) => (
                    <li key={a.id} className={cn("rounded-xl bg-foreground/[0.04] p-3 text-sm")}>
                      <div className="flex justify-between gap-3">
                        <span className="font-medium">{a.activity_type}</span>
                        <span className="text-xs text-muted-foreground">{when(a.created_at)}</span>
                      </div>
                      <p className="mt-1 text-muted-foreground">{a.description}</p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
