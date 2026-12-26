import { useState, useEffect, type ReactNode } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Page } from '@/components/layout/Page';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { deleteLocalDashboard, listLocalDashboards } from '@/lib/localDashboards';
import { 
  Database, 
  Layout, 
  Search, 
  Star, 
  Trash2,
  Plus,
  Calendar,
  Clock,
  Play,
  Save,
  ArrowRight,
} from 'lucide-react';

export default function LibraryPage() {
  const { type } = useParams();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [savedQueries, setSavedQueries] = useState<any[]>([]);
  const [savedDashboards, setSavedDashboards] = useState<any[]>([]);
  const [localDashboards, setLocalDashboards] = useState(listLocalDashboards);
  const [dashboardsError, setDashboardsError] = useState<string | null>(null);
  const { user } = useAuth();
  const signedIn = Boolean(user);

  useEffect(() => {
    loadLibraryItems();
  }, []);

  // Dashboards are stored with the account (Dashboard Builder > Save).
  const loadDashboards = () => {
    if (!signedIn) {
      setSavedDashboards([]);
      return;
    }
    api.get('/dashboard-builder')
      .then((res: any) => { setSavedDashboards(res?.dashboards ?? []); setDashboardsError(null); })
      .catch((e: Error) => setDashboardsError(e.message));
  };

  useEffect(loadDashboards, [signedIn]);

  const loadLibraryItems = () => {
    // Load saved queries
    // Every named save is listed, including ones that kept the editor's
    // default name ("Query 25/12/2026"); those used to be hidden.
    let queries: any[] = [];
    try {
      const list = JSON.parse(localStorage.getItem('saved_queries') || '[]');
      queries = Array.isArray(list) ? list.filter((q: any) => q && typeof q.name === 'string' && q.name && typeof q.query === 'string') : [];
    } catch {
      queries = [];
    }
    setSavedQueries(queries);
  };

  const deleteQuery = (id: string) => {
    const queries = JSON.parse(localStorage.getItem('saved_queries') || '[]');
    const filtered = queries.filter((q: any) => q.id !== id);
    localStorage.setItem('saved_queries', JSON.stringify(filtered));
    loadLibraryItems();
  };

  const deleteDashboard = (id: number) => {
    api.delete(`/dashboard-builder/${id}`)
      .then(loadDashboards)
      .catch((e: Error) => setDashboardsError(e.message));
  };

  const filteredQueries = savedQueries.filter(q => 
    q.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredDashboards = savedDashboards.filter(d => 
    d.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const [filter, setFilter] = useState<'all' | 'queries' | 'dashboards'>(type === 'dashboards' ? 'dashboards' : type === 'queries' ? 'queries' : 'all');
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'query' | 'dashboard' | 'local'; id: string | number; name: string } | null>(null);
  const showQueries = filter !== 'dashboards';
  const showDashboards = filter !== 'queries';
  const nothingSaved = savedQueries.length === 0 && savedDashboards.length === 0 && localDashboards.length === 0;
  const filteredLocal = localDashboards.filter((d) => d.file.name.toLowerCase().includes(searchQuery.toLowerCase()));
  const openQuery = (q: { query: string }) => {
    localStorage.setItem('loadQuery', q.query);
    navigate('/app/query');
  };
  const when = (d?: string) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  const totalCount = savedQueries.length + savedDashboards.length + localDashboards.length;
  const dashboardCount = savedDashboards.length + localDashboards.length;

  const sectionEmpty = (text: ReactNode) => (
    <div className="glass flex items-start gap-3 rounded-[var(--radius)] px-4 py-4 text-sm text-muted-foreground">
      {text}
    </div>
  );

  return (
    <Page title="Library" subtitle="Your saved queries and dashboards">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <Segmented
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: 'All', count: totalCount },
              { id: 'queries', label: 'Queries', count: savedQueries.length },
              { id: 'dashboards', label: 'Dashboards', count: dashboardCount },
            ]}
          />
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Filter by name"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 rounded-full border-transparent bg-foreground/[0.05] pl-8 text-[13px] focus-visible:border-border"
              aria-label="Filter by name"
              disabled={nothingSaved}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => navigate('/app/query')}>
            <Plus className="h-4 w-4" /> Query
          </Button>
          <Button size="sm" className="rounded-full" onClick={() => navigate('/app/builder')}>
            <Plus className="h-4 w-4" /> Dashboard
          </Button>
        </div>
      </div>

      {nothingSaved ? (
        <section className="space-y-4 animate-fade-up" aria-labelledby="library-empty">
          <div>
            <h2 id="library-empty" className="text-h2">Your library is empty</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Saved queries and dashboards appear here. This is how they come together.
              {!signedIn && <> Signed out, everything is kept in this browser; <Link to="/auth" className="text-link underline underline-offset-2">sign in</Link> to keep dashboards in your account.</>}
            </p>
          </div>
          <div className="grid auto-rows-fr gap-3 sm:grid-cols-3 stagger">
            {[
              { icon: Database, step: 1, title: 'Write a query', body: 'Start from a sample in the Query Editor and run it.', cta: 'Open the Query Editor', to: '/app/query', primary: true },
              { icon: Save, step: 2, title: 'Save it', body: 'Press Save above the editor. Saved queries live in this browser and show up here.', cta: 'Save a query', to: '/app/query' },
              { icon: Layout, step: 3, title: 'Build a dashboard', body: 'Turn queries into charts and KPIs, then save the dashboard.', cta: 'Go to the Builder', to: '/app/builder' },
            ].map((s) => (
              <button
                key={s.title}
                type="button"
                onClick={() => navigate(s.to)}
                className={`glass lift group flex h-full flex-col items-start gap-3 rounded-[var(--radius)] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${s.primary ? 'ring-1 ring-primary/50' : ''}`}
              >
                <span className="flex w-full items-center justify-between">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-[7px] ${s.primary ? 'bg-sys-blue/10 text-link' : 'bg-foreground/[0.06] text-muted-foreground'}`}>
                    <s.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">Step {s.step}</span>
                </span>
                <span className="space-y-1">
                  <span className="block text-h3">{s.title}</span>
                  <span className="block text-sm leading-snug text-muted-foreground">{s.body}</span>
                </span>
                <span className={`mt-auto inline-flex items-center gap-1 pt-1 text-sm font-medium ${s.primary ? 'text-link' : 'text-foreground/80 group-hover:text-foreground'}`}>
                  {s.cta} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {showQueries && (
            <section className="space-y-3" aria-labelledby="library-queries">
              <h2 id="library-queries" className="flex items-center gap-2 text-h3">
                Queries
                <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{filteredQueries.length}</span>
              </h2>
              {filteredQueries.length === 0 ? (
                sectionEmpty(
                  <>
                    <Database className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {searchQuery ? <p>No query matches “{searchQuery}”.</p> : <p>No saved queries. <Link to="/app/query" className="text-link hover:underline">Write one</Link>.</p>}
                  </>,
                )
              ) : (
                <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3 stagger">
                  {filteredQueries.map((query) => (
                    <Card key={query.id} className="glass-hover group flex flex-col gap-3 p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] bg-sys-blue/10 text-link">
                          <Database className="h-[18px] w-[18px]" aria-hidden="true" />
                        </span>
                        <button className="min-w-0 flex-1 text-left" onClick={() => openQuery(query)}>
                          <p className="truncate text-h3">{query.name}</p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Calendar className="h-3 w-3" aria-hidden="true" />
                            Saved {when(query.createdAt)}{query.results?.length ? ` · ${query.results.length} ${query.results.length === 1 ? 'row' : 'rows'} kept` : ''}
                          </p>
                        </button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100" onClick={() => setPendingDelete({ kind: 'query', id: query.id, name: query.name })} aria-label={`Delete ${query.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex-1 rounded-xl bg-foreground/[0.04] p-2.5">
                        <pre className="line-clamp-3 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-muted-foreground">{query.query}</pre>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" className="flex-1 rounded-full" onClick={() => openQuery(query)}>
                          <Play className="h-3.5 w-3.5" /> Open
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1 rounded-full" onClick={() => navigate(`/app/builder?sql=${encodeURIComponent(query.query)}&title=${encodeURIComponent(query.name)}`)}>
                          <Layout className="h-3.5 w-3.5" /> To dashboard
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}

          {showDashboards && (
            <section className="space-y-3" aria-labelledby="library-dashboards">
              <h2 id="library-dashboards" className="flex items-center gap-2 text-h3">
                Dashboards
                <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{filteredDashboards.length + filteredLocal.length}</span>
              </h2>
              {dashboardsError && (
                <div className="flex items-center gap-2 text-sm text-destructive" role="alert">
                  <span>Could not load your account's dashboards: {dashboardsError}</span>
                  <Button variant="ghost" size="sm" onClick={loadDashboards}>Try again</Button>
                </div>
              )}
              {filteredDashboards.length === 0 && filteredLocal.length === 0 ? (
                sectionEmpty(
                  <>
                    <Layout className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      {searchQuery ? <>No dashboard matches “{searchQuery}”.</> : <>No saved dashboards. <Link to="/app/builder" className="text-link hover:underline">Build one</Link>.</>}
                      {!signedIn && !searchQuery && <> Signed-out dashboards are kept in this browser; <Link to="/auth" className="text-link underline underline-offset-2">sign in</Link> to keep them in your account.</>}
                    </p>
                  </>,
                )
              ) : (
                <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3 stagger">
                  {[
                    ...filteredDashboards.map((d) => ({ key: `a${d.id}`, to: `/app/builder?id=${d.id}`, name: d.name as string, sub: d.description || `Updated ${when(d.updated_at)}`, where: 'Account', del: { kind: 'dashboard' as const, id: d.id, name: d.name } })),
                    ...filteredLocal.map((d) => ({ key: d.id, to: `/app/builder?local=${d.id}`, name: d.file.name, sub: `${d.file.widgets.length} ${d.file.widgets.length === 1 ? 'widget' : 'widgets'} · updated ${when(d.updated_at)}`, where: 'This browser', del: { kind: 'local' as const, id: d.id, name: d.file.name } })),
                  ].map((d) => (
                    <Card key={d.key} className="glass-hover group flex flex-col overflow-hidden">
                      <button className="block w-full text-left" onClick={() => navigate(d.to)} aria-label={`Open ${d.name}`}>
                        <div className="grid h-20 grid-cols-4 gap-1.5 border-b border-border/60 bg-foreground/[0.03] p-3" aria-hidden="true">
                          <span className="col-span-2 rounded-md bg-sys-blue/15" />
                          <span className="rounded-md bg-foreground/[0.07]" />
                          <span className="rounded-md bg-foreground/[0.07]" />
                          <span className="col-span-3 rounded-md bg-foreground/[0.07]" />
                          <span className="rounded-md bg-foreground/[0.07]" />
                        </div>
                      </button>
                      <div className="flex flex-1 items-start justify-between gap-2 p-4">
                        <button className="min-w-0 text-left" onClick={() => navigate(d.to)}>
                          <p className="truncate text-h3">{d.name}</p>
                          <p className="line-clamp-1 text-xs text-muted-foreground">{d.sub}</p>
                          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[11px] text-muted-foreground">
                            {d.where === 'Account' ? <Star className="h-3 w-3" aria-hidden="true" /> : <Clock className="h-3 w-3" aria-hidden="true" />}
                            {d.where}
                          </span>
                        </button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100" onClick={() => setPendingDelete(d.del)} aria-label={`Delete ${d.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{pendingDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.kind === 'dashboard' ? 'The dashboard and its widgets are removed from your account.' : `The ${pendingDelete?.kind === 'local' ? 'dashboard' : 'query'} is removed from this browser.`} This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!pendingDelete) return;
                if (pendingDelete.kind === 'query') deleteQuery(String(pendingDelete.id));
                else if (pendingDelete.kind === 'local') {
                  deleteLocalDashboard(String(pendingDelete.id));
                  setLocalDashboards(listLocalDashboards());
                } else deleteDashboard(Number(pendingDelete.id));
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
