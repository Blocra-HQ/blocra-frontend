import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Page } from '@/components/layout/Page';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { deleteLocalDashboard, listLocalDashboards } from '@/lib/localDashboards';
import { 
  Database, 
  Layout, 
  Search, 
  FileText, 
  Folder, 
  Star, 
  Trash2,
  Plus,
  Calendar,
  Clock,
  Play,
  Save,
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
  const signedIn = Boolean(user && localStorage.getItem('auth_token'));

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
    const queries = JSON.parse(localStorage.getItem('saved_queries') || '[]')
      .filter((q: any) => q.name && !q.name.startsWith('Query '));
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

  return (
    <Page title="Library" subtitle="Your saved queries and dashboards">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="inline-flex rounded-lg border bg-muted/50 p-0.5" role="tablist" aria-label="Show">
            {([
              ['all', 'All', savedQueries.length + savedDashboards.length + localDashboards.length],
              ['queries', 'Queries', savedQueries.length],
              ['dashboards', 'Dashboards', savedDashboards.length + localDashboards.length],
            ] as const).map(([id, label, n]) => (
              <button
                key={id}
                role="tab"
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
                className={`rounded-md px-3 py-1.5 text-sm transition-all ${filter === id ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {label} <span className="text-xs text-muted-foreground">{n}</span>
              </button>
            ))}
          </div>
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Filter by name" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" aria-label="Filter by name" />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate('/app/query')}>
            <Plus className="mr-1.5 h-4 w-4" /> Query
          </Button>
          <Button onClick={() => navigate('/app/builder')}>
            <Plus className="mr-1.5 h-4 w-4" /> Dashboard
          </Button>
        </div>
      </div>

      {nothingSaved ? (
        <Card className="animate-fade-up">
          <CardContent className="py-12">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-xl font-semibold">Your library is empty</h2>
              <p className="mt-1 text-muted-foreground">Saved queries and dashboards appear here. This is how they come together:</p>
            </div>
            <div className="mx-auto mt-8 grid max-w-3xl gap-4 sm:grid-cols-3 stagger">
              {[
                { icon: Database, title: '1. Write a query', body: 'Start from a sample in the Query Editor and run it.', to: '/app/query' },
                { icon: Save, title: '2. Save it', body: 'Saved queries live in this browser and show up here.', to: '/app/query' },
                { icon: Layout, title: '3. Build a dashboard', body: 'Turn queries into charts and KPIs, and save it.', to: '/app/builder' },
              ].map((s) => (
                <button key={s.title} onClick={() => navigate(s.to)} className="lift rounded-xl border p-4 text-left">
                  <s.icon className="h-5 w-5 text-muted-foreground" />
                  <p className="mt-3 font-medium">{s.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
                </button>
              ))}
            </div>
            {!signedIn && (
              <p className="mt-6 text-center text-sm text-muted-foreground">
                Signed out, everything is kept in this browser. <button className="underline underline-offset-4" onClick={() => navigate('/auth')}>Sign in</button> to keep dashboards in your account.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {showQueries && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                <Database className="h-4 w-4" /> Queries <span className="font-normal">{filteredQueries.length}</span>
              </h2>
              {filteredQueries.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {searchQuery ? 'No query matches that name.' : <>No saved queries. <button className="underline" onClick={() => navigate('/app/query')}>Write one</button>.</>}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 stagger">
                  {filteredQueries.map((query) => (
                    <Card key={query.id} className="group flex flex-col transition-colors hover:border-foreground/20">
                      <CardContent className="flex flex-1 flex-col gap-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <button className="min-w-0 text-left" onClick={() => openQuery(query)}>
                            <p className="truncate font-medium">{query.name}</p>
                            <p className="text-xs text-muted-foreground">
                              Saved {when(query.createdAt)}{query.results?.length ? ` · ${query.results.length} ${query.results.length === 1 ? "row" : "rows"} kept` : ''}
                            </p>
                          </button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100" onClick={() => setPendingDelete({ kind: 'query', id: query.id, name: query.name })} aria-label={`Delete ${query.name}`}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <pre className="line-clamp-3 flex-1 whitespace-pre-wrap rounded-md bg-muted/60 p-2.5 font-mono text-xs text-muted-foreground">{query.query}</pre>
                        <div className="flex gap-2">
                          <Button size="sm" className="flex-1" onClick={() => openQuery(query)}>
                            <Play className="mr-1.5 h-3.5 w-3.5" /> Open
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => navigate(`/app/builder?sql=${encodeURIComponent(query.query)}&title=${encodeURIComponent(query.name)}`)}>
                            <Layout className="mr-1.5 h-3.5 w-3.5" /> To dashboard
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}

          {showDashboards && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                <Layout className="h-4 w-4" /> Dashboards <span className="font-normal">{filteredDashboards.length + filteredLocal.length}</span>
              </h2>
              {dashboardsError && <p className="text-sm text-destructive">Could not load dashboards: {dashboardsError}</p>}
              {filteredDashboards.length === 0 && filteredLocal.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {searchQuery ? 'No dashboard matches that name.' : <>No saved dashboards. <button className="underline" onClick={() => navigate('/app/builder')}>Build one</button>.</>}
                  {!signedIn && !searchQuery && <> Signed-out dashboards are kept in this browser; <button className="underline" onClick={() => navigate('/auth')}>sign in</button> to keep them in your account.</>}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 stagger">
                  {[
                    ...filteredDashboards.map((d) => ({ key: `a${d.id}`, to: `/app/builder?id=${d.id}`, name: d.name as string, sub: d.description || `Updated ${when(d.updated_at)}`, where: 'Account', del: { kind: 'dashboard' as const, id: d.id, name: d.name } })),
                    ...filteredLocal.map((d) => ({ key: d.id, to: `/app/builder?local=${d.id}`, name: d.file.name, sub: `${d.file.widgets.length} widgets · updated ${when(d.updated_at)}`, where: 'This browser', del: { kind: 'local' as const, id: d.id, name: d.file.name } })),
                  ].map((d) => (
                    <Card key={d.key} className="group overflow-hidden transition-colors hover:border-foreground/20">
                      <button className="block w-full text-left" onClick={() => navigate(d.to)}>
                        <div className="grid h-20 grid-cols-4 gap-1.5 bg-gradient-to-br from-sky-500/10 via-indigo-500/10 to-teal-500/10 p-3" aria-hidden="true">
                          <span className="col-span-2 rounded bg-background/70" />
                          <span className="rounded bg-background/70" />
                          <span className="rounded bg-background/70" />
                          <span className="col-span-3 rounded bg-background/70" />
                          <span className="rounded bg-background/70" />
                        </div>
                      </button>
                      <CardContent className="flex items-start justify-between gap-2 p-4">
                        <button className="min-w-0 text-left" onClick={() => navigate(d.to)}>
                          <p className="truncate font-medium">{d.name}</p>
                          <p className="line-clamp-1 text-xs text-muted-foreground">{d.sub}</p>
                          <Badge variant="secondary" className="mt-1.5 text-[10px]">{d.where}</Badge>
                        </button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100" onClick={() => setPendingDelete(d.del)} aria-label={`Delete ${d.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </CardContent>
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
