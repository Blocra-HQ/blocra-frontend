import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Page } from '@/components/layout/Page';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { api } from '@/lib/api';
import { API_CONFIG } from '@/config/api';
import { runQueryDetailed, SAMPLE_QUERIES } from '@/lib/queryEngine';
import { parseDashboardFile, serializeDashboard } from '@/lib/dashboardFile';
import pulseTemplate from '@/lib/templates/stellar-network-pulse.json';
import { getLocalDashboard, listLocalDashboards, saveLocalDashboard } from '@/lib/localDashboards';
import { downloadText } from '@/lib/csv';
import { exportElementAsPng, exportFileName } from '@/lib/exportImage';
import { mapRowsToWidget, humanize, type Row, type WidgetType, WIDGET_TYPES } from '@/lib/widgetData';
import { HANDOFF_KEY, parseHandoff } from '@/lib/contractDashboard';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { C, GRID, OTHER_COLOR, PALETTE_10, X_CAT, Y_AXIS } from '@/lib/chartTheme';
import {
  Plus,
  Save,
  Play,
  Trash2,
  GripVertical,
  Maximize2,
  Minimize2,
  BarChart3,
  LineChart as LineIcon,
  PieChart as PieIcon,
  Table as TableIcon,
  Code,
  Eye,
  Loader2,
  AlertCircle,
  FolderOpen,
  Download,
  Upload,
  Image as ImageIcon,
  FileJson,
  RefreshCw,
  MoreHorizontal,
  Check,
  ArrowUp,
  ArrowDown,
  Hash,
  ArrowRight,
  LayoutGrid,
  Sparkles,
  Activity,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/** A query saved from the Query Editor (localStorage 'saved_queries'). */
interface LocalSavedQuery {
  id: string;
  name: string;
  query: string;
}

interface BuilderWidget {
  id: string;
  type: WidgetType;
  title: string;
  /** SQL re-run with the Query Editor's engine. */
  query?: string;
  /** Fixed rows (e.g. from Contract Analysis); not re-run. */
  snapshot?: boolean;
  rows?: Row[];
  /** Result columns in SELECT order (row objects lose it). */
  columns?: string[];
  status: 'idle' | 'running' | 'done' | 'error';
  error?: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  expanded: boolean;
}

interface BuilderDashboard {
  /** Backend id once saved. */
  id: number | null;
  name: string;
  description: string;
  widgets: BuilderWidget[];
}

interface SavedWidget {
  id: number;
  query_sql: string | null;
  data_json: string | null;
  title: string;
  visualization_type: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
}

interface SavedDashboardSummary {
  id: number;
  name: string;
  updated_at: string;
}

/** Grid layout: 12 columns; a widget's width in columns comes from its saved
 * pixel width (100 px per column), snapped to the sizes the menu offers. */
const SPANS = [3, 4, 6, 8, 12] as const;
const SPAN_LABEL: Record<number, string> = { 3: 'Small', 4: 'Third', 6: 'Half', 8: 'Two thirds', 12: 'Full width' };
const HEIGHTS = [{ px: 240, label: 'Short' }, { px: 320, label: 'Medium' }, { px: 440, label: 'Tall' }];
const COL_PX = 100;
/** Full class names so Tailwind generates them; one column on phones. */
const SPAN_CLASS: Record<number, string> = { 3: 'md:col-span-3', 4: 'md:col-span-4', 6: 'md:col-span-6', 8: 'md:col-span-8', 12: 'md:col-span-12' };

function spanOf(w: { size: { width: number } }): number {
  const cols = Math.round(w.size.width / COL_PX);
  return SPANS.reduce((best, s) => (Math.abs(s - cols) < Math.abs(best - cols) ? s : best), 6);
}

/** Widgets in reading order of their saved positions. */
function byPosition<T extends { position: { x: number; y: number } }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
}

/** Positions for saving that keep the grid's order and sizes. */
function flowPositions<T extends { size: { width: number; height: number } }>(list: T[]): { x: number; y: number }[] {
  let col = 0;
  let top = 0;
  let rowHeight = 0;
  return list.map((w) => {
    const span = spanOf(w);
    if (col + span > 12) {
      col = 0;
      top += rowHeight + 16;
      rowHeight = 0;
    }
    const pos = { x: col * COL_PX, y: top };
    col += span;
    rowHeight = Math.max(rowHeight, w.size.height);
    return pos;
  });
}

const newId = () => `widget-${Date.now()}-${Math.floor(performance.now() * 1000) % 100000}`;

function readLocalQueries(): LocalSavedQuery[] {
  try {
    const list = JSON.parse(localStorage.getItem('saved_queries') || '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((q: any) => q && typeof q.query === 'string' && q.query.trim())
      .map((q: any) => ({ id: String(q.id), name: String(q.name || q.title || q.query.slice(0, 40)), query: q.query }));
  } catch {
    return [];
  }
}

function fromSaved(w: SavedWidget): BuilderWidget {
  let rows: Row[] | undefined;
  if (w.data_json) {
    try {
      const parsed = JSON.parse(w.data_json);
      if (Array.isArray(parsed)) rows = parsed;
    } catch {
      rows = undefined;
    }
  }
  const type = (WIDGET_TYPES as string[]).includes(w.visualization_type) ? (w.visualization_type as WidgetType) : 'table';
  return {
    id: `saved-${w.id}`,
    type,
    title: w.title,
    query: w.query_sql ?? undefined,
    snapshot: !w.query_sql && rows !== undefined,
    rows,
    status: rows ? 'done' : 'idle',
    error: !w.query_sql && !rows ? 'This widget has no query or data to show' : undefined,
    position: { x: w.position_x, y: w.position_y },
    size: { width: w.width, height: w.height },
    expanded: false,
  };
}

const EMPTY_DASHBOARD: BuilderDashboard = { id: null, name: 'Untitled Dashboard', description: '', widgets: [] };

const DashboardBuilder = (): JSX.Element => {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [dashboard, setDashboard] = useState<BuilderDashboard>(EMPTY_DASHBOARD);

  const [selectedWidget, setSelectedWidget] = useState<string | null>(null);
  const [isQueryDialogOpen, setIsQueryDialogOpen] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedDashboards, setSavedDashboards] = useState<SavedDashboardSummary[]>([]);
  /** Id of the dashboard saved in this browser, when it is one. */
  const [localId, setLocalId] = useState<string | null>(null);
  const localIdRef = useRef<string | null>(null);
  localIdRef.current = localId;

  const [savedQueries, setSavedQueries] = useState<LocalSavedQuery[]>([]);
  const [newWidget, setNewWidget] = useState({ type: 'bar' as WidgetType, title: '', query: '' });
  const [sourceTab, setSourceTab] = useState('samples');

  const gridRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  /** The ?query the hand-off/load effect last handled (StrictMode runs effects twice). */
  const handledSearch = useRef<string | null>(null);
  const dashboardIdRef = useRef<number | null>(null);
  dashboardIdRef.current = dashboard.id;
  const signedIn = Boolean(user);

  const updateWidget = useCallback((id: string, patch: Partial<BuilderWidget>) => {
    setDashboard((d) => ({ ...d, widgets: d.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
  }, []);

  const runWidget = useCallback(async (widget: BuilderWidget) => {
    if (!widget.query) return;
    updateWidget(widget.id, { status: 'running', error: undefined });
    try {
      const result = await runQueryDetailed(widget.query, { apiUrl: API_CONFIG.apiUrl });
      updateWidget(widget.id, { status: 'done', rows: result.rows, columns: result.columns });
    } catch (e: any) {
      updateWidget(widget.id, { status: 'error', rows: undefined, error: e?.message || 'Query failed' });
    }
  }, [updateWidget]);

  // Open ?id=<saved dashboard> or a hand-off from Contract Analysis.
  useEffect(() => {
    if (authLoading) return;
    const search = searchParams.toString();
    if (handledSearch.current === search) return;
    handledSearch.current = search;

    const id = searchParams.get('id');
    const local = searchParams.get('local');
    const contract = searchParams.get('contract');

    if (local) {
      if (localIdRef.current === local) return;
      const found = getLocalDashboard(local);
      if (!found) {
        setNotice('That dashboard is not saved in this browser.');
        return;
      }
      const widgets: BuilderWidget[] = byPosition(found.parsed.widgets).map((w, i) => ({
        id: `${newId()}-${i}`,
        type: w.type,
        title: w.title,
        query: w.query,
        snapshot: !w.query,
        rows: w.query ? undefined : w.rows,
        status: w.query ? 'idle' : 'done',
        position: w.position,
        size: w.size,
        expanded: false,
      }));
      setDashboard({ id: null, name: found.parsed.name, description: found.parsed.description, widgets });
      setLocalId(local);
      setNotice(signedIn ? 'Saved in this browser. Save again to also keep it in your account.' : null);
      widgets.filter((w) => w.query).forEach((w) => { void runWidget(w); });
      return;
    }
    const sql = searchParams.get('sql');

    if (sql) {
      // From the Query Editor's "Add to Dashboard".
      setNewWidget({ type: 'bar', title: searchParams.get('title') ?? '', query: sql });
      setSourceTab('sql');
      // Handled: a refresh shouldn't reopen the dialog.
      handledSearch.current = '';
      setSearchParams({}, { replace: true });
      setSavedQueries(readLocalQueries());
      setIsQueryDialogOpen(true);
      return;
    }

    if (contract) {
      const handoff = parseHandoff(localStorage.getItem(HANDOFF_KEY), contract);
      localStorage.removeItem(HANDOFF_KEY);
      if (handoff) {
        setDashboard({
          id: null,
          name: handoff.name,
          description: handoff.description,
          widgets: byPosition(handoff.widgets).map((w, i) => ({
            id: `snapshot-${i}`,
            type: w.type,
            title: w.title,
            snapshot: true,
            rows: w.rows,
            status: 'done',
            position: w.position,
            size: w.size,
            expanded: false,
          })),
        });
        setNotice('These widgets are a snapshot of the Contract Analysis figures and do not refresh. Save to keep them.');
      } else {
        setNotice('No Contract Analysis results were handed over for this contract. Run the analysis again and use "Open in Dashboard Builder".');
      }
      return;
    }

    // Just saved: the URL now names the dashboard already on screen.
    if (!id || String(dashboardIdRef.current) === id) return;
    if (!signedIn) {
      setNotice('Sign in to open saved dashboards.');
      return;
    }
    setLoadingDashboard(true);
    api.get(`/dashboard-builder/${encodeURIComponent(id)}`)
      .then((res: any) => {
        const d = res?.data?.dashboard;
        const widgets: BuilderWidget[] = byPosition((res?.data?.widgets ?? []).map(fromSaved));
        setDashboard({ id: d.id, name: d.name, description: d.description ?? '', widgets });
        setLocalId(null);
        setNotice(null);
        widgets.filter((w) => w.query).forEach((w) => { void runWidget(w); });
      })
      .catch((e: Error) => setNotice(`Could not open dashboard ${id}: ${e.message}`))
      .finally(() => setLoadingDashboard(false));
  }, [searchParams, signedIn, authLoading, runWidget]);

  // The signed-in user's dashboards, for the "Open" menu.
  useEffect(() => {
    if (!signedIn) {
      setSavedDashboards([]);
      return;
    }
    api.get('/dashboard-builder')
      .then((res: any) => setSavedDashboards(res?.dashboards ?? []))
      .catch(() => setSavedDashboards([]));
  }, [signedIn, dashboard.id]);

  const openAddDialog = (tab: 'samples' | 'saved' | 'sql' = 'samples') => {
    setSavedQueries(readLocalQueries());
    setSourceTab(tab);
    setIsQueryDialogOpen(true);
  };

  const handleAddWidget = () => {
    if (!newWidget.title.trim() || !newWidget.query.trim()) {
      toast({ title: 'Missing information', description: 'Give the widget a title and a query', variant: 'destructive' });
      return;
    }
    const widget: BuilderWidget = {
      id: newId(),
      type: newWidget.type,
      title: newWidget.title.trim(),
      query: newWidget.query.trim(),
      status: 'idle',
      position: { x: 0, y: (dashboard.widgets.length + 1) * 1000 },
      size: { width: 6 * COL_PX, height: 320 },
      expanded: false,
    };
    setDashboard((d) => ({ ...d, widgets: [...d.widgets, widget] }));
    setNewWidget({ type: 'bar', title: '', query: '' });
    setIsQueryDialogOpen(false);
    void runWidget(widget);
  };

  const handleDeleteWidget = (widgetId: string) => {
    setDashboard((d) => ({ ...d, widgets: d.widgets.filter((w) => w.id !== widgetId) }));
    setSelectedWidget(null);
  };

  const moveWidget = (id: string, to: number) => {
    setDashboard((d) => {
      const from = d.widgets.findIndex((w) => w.id === id);
      if (from < 0 || to < 0 || to >= d.widgets.length || from === to) return d;
      const widgets = [...d.widgets];
      const [w] = widgets.splice(from, 1);
      widgets.splice(to, 0, w);
      return { ...d, widgets };
    });
  };

  const handleSaveDashboard = async () => {
    if (!dashboard.name.trim()) {
      toast({ title: 'Name required', description: 'Give the dashboard a name before saving', variant: 'destructive' });
      return;
    }
    if (!signedIn) {
      // Signed out: keep it in this browser, in the export file format.
      const flow = flowPositions(dashboard.widgets);
      const file = serializeDashboard({
        ...dashboard,
        name: dashboard.name.trim(),
        widgets: dashboard.widgets.map((w, i) => ({ ...w, position: flow[i], size: { ...w.size, width: spanOf(w) * COL_PX } })),
      });
      const id = saveLocalDashboard(file, localId);
      setLocalId(id);
      localIdRef.current = id;
      if (searchParams.get('local') !== id) navigate(`/app/builder?local=${id}`, { replace: true });
      setNotice(null);
      toast({ title: 'Saved in this browser', description: `"${file.name}" is in your Library. Sign in to keep dashboards in your account.` });
      return;
    }
    if (!dashboard.name.trim()) {
      toast({ title: 'Name required', description: 'Give the dashboard a name before saving', variant: 'destructive' });
      return;
    }
    const body = {
      name: dashboard.name.trim(),
      description: dashboard.description || null,
      widgets: dashboard.widgets.map((w, i, all) => ({
        title: w.title,
        visualization_type: w.type,
        query_sql: w.query ?? null,
        data: w.query ? null : (w.rows ?? []),
        position_x: flowPositions(all)[i].x,
        position_y: flowPositions(all)[i].y,
        width: spanOf(w) * COL_PX,
        height: Math.round(w.size.height),
      })),
    };
    setSaving(true);
    try {
      const res: any = dashboard.id === null
        ? await api.post('/dashboard-builder', body)
        : await api.put(`/dashboard-builder/${dashboard.id}`, body);
      const id: number = res?.data?.dashboard?.id;
      setDashboard((d) => ({ ...d, id }));
      setNotice(null);
      if (searchParams.get('id') !== String(id)) {
        navigate(`/app/builder?id=${id}`, { replace: true });
      }
      toast({ title: 'Dashboard saved', description: `"${body.name}" was saved to your account` });
    } catch (e: any) {
      toast({ title: 'Save failed', description: e?.message || 'The backend did not accept the dashboard', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };


  const exportPng = async () => {
    const el = gridRef.current;
    if (!el || dashboard.widgets.length === 0) return;
    setExporting(true);
    setSelectedWidget(null);
    try {
      await exportElementAsPng(el, exportFileName(dashboard.name, 'png'), {
        width: el.scrollWidth,
        height: el.scrollHeight,
      });
    } catch (e: any) {
      toast({ title: 'Image export failed', description: e?.message || 'Could not render the dashboard', variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  const exportJson = () => {
    // Positions in the file follow the grid's order and sizes.
    const flow = flowPositions(dashboard.widgets);
    const file = serializeDashboard({
      ...dashboard,
      widgets: dashboard.widgets.map((w, i) => ({ ...w, position: flow[i], size: { ...w.size, width: spanOf(w) * COL_PX } })),
    });
    downloadText(JSON.stringify(file, null, 2), exportFileName(dashboard.name, 'json'), 'application/json');
  };

  const useTemplate = () => {
    const parsed = parseDashboardFile(JSON.stringify(pulseTemplate));
    const widgets: BuilderWidget[] = byPosition(parsed.widgets).map((w, i) => ({
      id: `${newId()}-${i}`,
      type: w.type,
      title: w.title,
      query: w.query,
      status: 'idle',
      position: w.position,
      size: w.size,
      expanded: false,
    }));
    setDashboard({ id: null, name: parsed.name, description: parsed.description, widgets });
    setLocalId(null);
    setNotice('Template loaded. Rename it, change any widget, then save.');
    widgets.forEach((w) => { void runWidget(w); });
  };

  const importJson = async (file: File) => {
    try {
      const parsed = parseDashboardFile(await file.text());
      const widgets: BuilderWidget[] = byPosition(parsed.widgets).map((w, i) => ({
        id: `${newId()}-${i}`,
        type: w.type,
        title: w.title,
        query: w.query,
        snapshot: !w.query,
        rows: w.query ? undefined : w.rows,
        status: w.query ? 'idle' : 'done',
        position: w.position,
        size: w.size,
        expanded: false,
      }));
      setDashboard({ id: null, name: parsed.name, description: parsed.description, widgets });
      setLocalId(null);
      setPreviewMode(false);
      setNotice(`Imported "${parsed.name}" from ${file.name}. It is not saved to your account until you save it.`);
      if (searchParams.toString()) navigate('/app/builder', { replace: true });
      widgets.filter((w) => w.query).forEach((w) => { void runWidget(w); });
    } catch (e: any) {
      toast({ title: 'Import failed', description: e?.message || 'Could not read the dashboard file', variant: 'destructive' });
    }
  };

  const renderVisualization = (widget: BuilderWidget) => {
    if (widget.status === 'running') {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground gap-2">
          <Loader2 className="w-5 h-5 animate-spin" /> Running query…
        </div>
      );
    }
    if (widget.status === 'error') {
      return (
        <div className="flex items-start gap-2 h-full p-4 text-sm text-destructive overflow-auto">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span className="break-words">{widget.error}</span>
        </div>
      );
    }
    if (!widget.rows) {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center">
            <Code className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p>{widget.query ? 'Run the query to see results' : widget.error || 'No data'}</p>
          </div>
        </div>
      );
    }
    if (widget.rows.length === 0) {
      return <div className="flex items-center justify-center h-full text-muted-foreground">The query returned no rows</div>;
    }

    const mapped = mapRowsToWidget(widget.rows, widget.type);
    // Keep the query's column order for tables.
    const view = widget.columns?.length ? { ...mapped, columns: widget.columns.filter((c) => mapped.columns.includes(c)) } : mapped;
    if (view.error) {
      return (
        <div className="flex items-start gap-2 h-full p-4 text-sm text-muted-foreground">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{view.error}. Try another visualization.</span>
        </div>
      );
    }
    const valueName = view.valueColumn ? humanize(view.valueColumn) : 'Value';

    switch (widget.type) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={view.points} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 10)}…` : v)} />
              <YAxis {...Y_AXIS} />
              <Tooltip />
              <Bar dataKey="value" name={valueName} fill={C.blue} radius={[2, 2, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        );
      case 'line':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={view.points} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
              <CartesianGrid {...GRID} />
              <XAxis {...X_CAT} dataKey="label" />
              <YAxis {...Y_AXIS} />
              <Tooltip />
              <Line type="linear" dataKey="value" name={valueName} stroke={C.blue} strokeWidth={1.75} dot={view.points.length <= 30} />
            </LineChart>
          </ResponsiveContainer>
        );
      case 'pie': {
        // Ten largest slices; the rest are summed as "Other" so totals stay right.
        const sorted = [...view.points].sort((a, b) => b.value - a.value);
        const slices = sorted.length > 10
          ? [...sorted.slice(0, 9), { label: 'Other', value: sorted.slice(9).reduce((t, p) => t + p.value, 0) }]
          : sorted;
        return (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="label"
                cx="35%"
                cy="50%"
                innerRadius="62%"
                outerRadius="85%"
                paddingAngle={1}
                stroke="none"
                strokeWidth={2}
              >
                {slices.map((_, i) => (
                  <Cell key={i} fill={slices[i].label === 'Other' ? OTHER_COLOR : PALETTE_10[i % PALETTE_10.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend
                layout="vertical"
                align="right"
                verticalAlign="middle"
                wrapperStyle={{ fontSize: 11, maxWidth: '50%', lineHeight: '18px' }}
                formatter={(value: string, entry: any) => {
                  const total = slices.reduce((t, p) => t + p.value, 0) || 1;
                  const name = String(value);
                  return `${name.length > 34 ? `${name.slice(0, 33)}…` : name} ${((entry?.payload?.value ?? 0) / total * 100).toFixed(0)}%`;
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        );
      }
      case 'table':
        return (
          <div className="overflow-auto h-full p-2">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-card">
                <tr className="border-b">
                  {view.columns.map((c) => <th key={c} className="text-left p-2 whitespace-nowrap">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {view.rows.map((row, i) => (
                  <tr key={i} className="border-b">
                    {view.columns.map((c) => {
                      const v = row[c];
                      return (
                        <td key={c} className="p-2 font-mono text-xs whitespace-nowrap">
                          {v === null || v === undefined ? '—' : typeof v === 'number' ? v.toLocaleString() : String(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'number':
        return (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="text-4xl font-bold text-primary"><AnimatedNumber value={view.points[0].value.toLocaleString()} /></div>
              <div className="text-sm text-muted-foreground mt-2">{view.points[0].label}</div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const getVisualizationIcon = (type: WidgetType) => {
    switch (type) {
      case 'bar': return <BarChart3 className="w-4 h-4" />;
      case 'line': return <LineIcon className="w-4 h-4" />;
      case 'pie': return <PieIcon className="w-4 h-4" />;
      case 'table': return <TableIcon className="w-4 h-4" />;
      case 'number': return <Hash className="w-4 h-4" />;
    }
  };

  const typeLabels: Record<WidgetType, string> = { bar: 'Bar Chart', line: 'Line Chart', pie: 'Pie Chart', table: 'Table', number: 'Number' };

  const savedQueryCount = readLocalQueries().length;
  const pulseWidgetCount = pulseTemplate.widgets.length;

  return (
    <Page
      title={previewMode ? dashboard.name || 'Dashboard' : 'Dashboard Builder'}
      subtitle={previewMode ? dashboard.description || 'Preview' : 'Turn queries into charts, KPIs and tables'}
    >
      {/* Toolbar: name and open on the left; view, export and save on the right */}
      <Card className="print:hidden">
        <div className="flex flex-col gap-2 p-2 sm:p-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Input
              value={dashboard.name}
              onChange={(e) => setDashboard({ ...dashboard, name: e.target.value })}
              className="h-9 w-full rounded-full border-transparent bg-foreground/[0.05] px-4 font-medium focus-visible:border-border sm:w-64"
              placeholder="Dashboard name"
              disabled={previewMode}
              aria-label="Dashboard name"
            />
            {(savedDashboards.length > 0 || listLocalDashboards().length > 0) && (
              <Select
                value={dashboard.id !== null ? String(dashboard.id) : localId ?? undefined}
                onValueChange={(v) => navigate(v.startsWith('local-') ? `/app/builder?local=${v}` : `/app/builder?id=${v}`)}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-transparent bg-foreground/[0.05] px-4 sm:w-52" aria-label="Open a saved dashboard">
                  <FolderOpen className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                  <SelectValue placeholder="Open saved…" />
                </SelectTrigger>
                <SelectContent>
                  {savedDashboards.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>
                  ))}
                  {listLocalDashboards().map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.file.name} (this browser)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {dashboard.widgets.length > 0 && (
              <span className="hidden px-1 text-xs tabular-nums text-muted-foreground sm:inline">
                {dashboard.widgets.length} {dashboard.widgets.length === 1 ? 'widget' : 'widgets'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void importJson(f);
              }}
            />
            {dashboard.widgets.some((w) => w.query) && (
              <Button variant="ghost" size="sm" onClick={() => dashboard.widgets.filter((w) => w.query).forEach((w) => { void runWidget(w); })}>
                <RefreshCw className="h-4 w-4" /> <span className="hidden sm:inline">Refresh all</span><span className="sm:hidden">Refresh</span>
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" disabled={exporting} aria-label="Export or import">
                  {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="hidden sm:inline">Export</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={dashboard.widgets.length === 0} onSelect={() => { void exportPng(); }}>
                  <ImageIcon className="mr-2 h-4 w-4" /> PNG image
                </DropdownMenuItem>
                <DropdownMenuItem disabled={dashboard.widgets.length === 0} onSelect={exportJson}>
                  <FileJson className="mr-2 h-4 w-4" /> Dashboard JSON
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => importRef.current?.click()}>
                  <Upload className="mr-2 h-4 w-4" /> Import JSON…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="sm" onClick={() => setPreviewMode(!previewMode)} disabled={dashboard.widgets.length === 0} aria-label={previewMode ? 'Edit' : 'Preview'}>
              {previewMode ? <Code className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span className="hidden sm:inline">{previewMode ? 'Edit' : 'Preview'}</span>
            </Button>
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            {!previewMode && (
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => openAddDialog()}>
                <Plus className="h-4 w-4" /> Add widget
              </Button>
            )}
            <Button size="sm" className="rounded-full" onClick={handleSaveDashboard} disabled={saving} title={signedIn ? 'Save to your account' : 'Save in this browser (sign in to save to your account)'}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {dashboard.id !== null || localId ? 'Save changes' : 'Save'}
            </Button>
          </div>
        </div>
        {notice && (
          <div className="flex items-center gap-2 border-t border-border/60 px-4 py-2.5 text-sm text-muted-foreground animate-fade-in">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
            {!signedIn && notice.startsWith('Sign in') && (
              <a href="/auth" className="font-medium text-link underline-offset-4 hover:underline">Sign in</a>
            )}
          </div>
        )}
      </Card>

      {/* Canvas */}
      <div ref={gridRef} className={`relative ${dashboard.widgets.length > 0 ? 'rounded-[var(--radius)] bg-foreground/[0.02] p-2 sm:p-3' : ''}`}>
        {loadingDashboard && (
          <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" /> Loading dashboard…
          </div>
        )}

        {!loadingDashboard && dashboard.widgets.length === 0 && (
          <section className="space-y-4 animate-fade-up" aria-labelledby="builder-start">
            <div>
              <h2 id="builder-start" className="text-h2">Start your dashboard</h2>
              <p className="mt-1 text-sm text-muted-foreground">Each widget is a query shown as a chart, a number or a table. It refreshes with new ledgers.</p>
            </div>
            <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-4 stagger">
              {[
                {
                  key: 'pulse',
                  icon: LayoutGrid,
                  title: 'Network Pulse',
                  body: `A ready ${pulseWidgetCount}-widget dashboard of live network activity: volume, success rate, accounts and fees.`,
                  cta: 'Use this template',
                  onClick: useTemplate,
                  primary: true,
                },
                {
                  key: 'sample',
                  icon: Sparkles,
                  title: 'From a sample',
                  body: `${SAMPLE_QUERIES.length} ready-made queries. Pick one and it becomes a widget.`,
                  cta: 'Browse samples',
                  onClick: () => openAddDialog('samples'),
                },
                {
                  key: 'saved',
                  icon: Save,
                  title: 'From your queries',
                  body: savedQueryCount ? `${savedQueryCount} saved in the Query Editor.` : 'Save a query in the Query Editor, then add it here.',
                  cta: savedQueryCount ? 'Choose a query' : 'Open the Query Editor',
                  onClick: savedQueryCount ? () => openAddDialog('saved') : () => navigate('/app/query'),
                },
                {
                  key: 'contract',
                  icon: Activity,
                  title: 'From a contract',
                  body: 'Analyze a smart contract, then choose “Open in Dashboard Builder”.',
                  cta: 'Go to Contracts',
                  onClick: () => navigate('/app/contracts'),
                },
              ].map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={c.onClick}
                  className={`glass lift group flex h-full flex-col items-start gap-3 rounded-[var(--radius)] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${c.primary ? 'ring-1 ring-primary/50' : ''}`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-[7px] ${c.primary ? 'bg-sys-blue/15 text-sys-blue' : 'bg-foreground/[0.06] text-muted-foreground'}`}>
                      <c.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    {c.primary && <span className="rounded-full bg-sys-blue/15 px-2 py-0.5 text-[11px] font-medium text-sys-blue">Recommended</span>}
                  </span>
                  <span className="space-y-1">
                    <span className="block text-h3">{c.title}</span>
                    <span className="block text-sm leading-snug text-muted-foreground">{c.body}</span>
                  </span>
                  <span className={`mt-auto inline-flex items-center gap-1 pt-1 text-sm font-medium ${c.primary ? 'text-link' : 'text-foreground/80 group-hover:text-foreground'}`}>
                    {c.cta} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 sm:gap-4">
          {dashboard.widgets.map((widget, index) => {
            const span = spanOf(widget);
            return (
              <Card
                key={widget.id}
                draggable={!previewMode && !widget.expanded}
                onDragStart={(e) => {
                  if (!(e.target as HTMLElement).closest('[data-drag-handle]')) { e.preventDefault(); return; }
                  setDraggedWidget(widget.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!draggedWidget || draggedWidget === widget.id) return;
                  e.preventDefault();
                  moveWidget(draggedWidget, index);
                }}
                onDragEnd={() => setDraggedWidget(null)}
                onClick={() => setSelectedWidget(widget.id)}
                className={`flex flex-col overflow-hidden transition-shadow animate-fade-up ${
                  widget.expanded ? 'fixed inset-3 z-50 shadow-2xl sm:inset-8' : ''
                } ${widget.expanded ? '' : SPAN_CLASS[span]} ${draggedWidget === widget.id ? 'opacity-50' : ''} ${selectedWidget === widget.id && !previewMode ? 'ring-2 ring-primary/40' : ''}`}
                style={widget.expanded ? undefined : { height: widget.size.height }}
              >
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b px-3 py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {!previewMode && (
                      <span data-drag-handle data-html2canvas-ignore className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing" title="Drag to reorder">
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}
                    {getVisualizationIcon(widget.type)}
                    <CardTitle className="truncate py-0.5 text-sm font-medium leading-normal" title={widget.query}>{widget.title}</CardTitle>
                    {widget.snapshot && (
                      <Badge variant="secondary" className={`shrink-0 text-[10px] ${span <= 4 ? 'md:hidden' : ''}`} title="Fixed figures from Contract Analysis; they do not refresh">Snapshot</Badge>
                    )}
                    {widget.status === 'running' && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />}
                  </div>
                  <div className="flex items-center gap-0.5" data-html2canvas-ignore>
                    {widget.query && (
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Refresh" disabled={widget.status === 'running'} onClick={(e) => { e.stopPropagation(); void runWidget(widget); }}>
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-7 w-7" title={widget.expanded ? 'Close' : 'Expand'} onClick={(e) => { e.stopPropagation(); updateWidget(widget.id, { expanded: !widget.expanded }); }}>
                      {widget.expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </Button>
                    {!previewMode && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Widget options">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuLabel className="text-xs text-muted-foreground">Show as</DropdownMenuLabel>
                          {WIDGET_TYPES.map((t) => (
                            <DropdownMenuItem key={t} onSelect={() => updateWidget(widget.id, { type: t })}>
                              <span className="mr-2">{getVisualizationIcon(t)}</span> {typeLabels[t]}
                              {widget.type === t && <Check className="ml-auto h-4 w-4" />}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuLabel className="text-xs text-muted-foreground">Width</DropdownMenuLabel>
                          {SPANS.map((s) => (
                            <DropdownMenuItem key={s} onSelect={() => updateWidget(widget.id, { size: { ...widget.size, width: s * COL_PX } })}>
                              {SPAN_LABEL[s]} {span === s && <Check className="ml-auto h-4 w-4" />}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuLabel className="text-xs text-muted-foreground">Height</DropdownMenuLabel>
                          {HEIGHTS.map((h) => (
                            <DropdownMenuItem key={h.px} onSelect={() => updateWidget(widget.id, { size: { ...widget.size, height: h.px } })}>
                              {h.label} {Math.abs(widget.size.height - h.px) < 40 && <Check className="ml-auto h-4 w-4" />}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem disabled={index === 0} onSelect={() => moveWidget(widget.id, index - 1)}>
                            <ArrowUp className="mr-2 h-4 w-4" /> Move earlier
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={index === dashboard.widgets.length - 1} onSelect={() => moveWidget(widget.id, index + 1)}>
                            <ArrowDown className="mr-2 h-4 w-4" /> Move later
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => handleDeleteWidget(widget.id)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Remove widget
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="min-h-0 flex-1 p-0">{renderVisualization(widget)}</CardContent>
              </Card>
            );
          })}
        </div>
        {dashboard.widgets.some((w) => w.expanded) && (
          <div className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm animate-fade-in" onClick={() => dashboard.widgets.filter((w) => w.expanded).forEach((w) => updateWidget(w.id, { expanded: false }))} />
        )}
      </div>

      {/* Add Widget Dialog */}
      <Dialog open={isQueryDialogOpen} onOpenChange={setIsQueryDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a widget</DialogTitle>
            <DialogDescription>Pick a query, name the widget and choose how to show it. It runs on BlocRA's collected network data, like the Query Editor.</DialogDescription>
          </DialogHeader>

          <Tabs value={sourceTab} onValueChange={setSourceTab} className="space-y-3">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="samples">Samples</TabsTrigger>
              <TabsTrigger value="saved">Saved{savedQueries.length ? ` (${savedQueries.length})` : ''}</TabsTrigger>
              <TabsTrigger value="sql">Write SQL</TabsTrigger>
            </TabsList>
            <TabsContent value="samples" className="mt-0">
              <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                {SAMPLE_QUERIES.map((q) => (
                  <button
                    key={q.title}
                    type="button"
                    onClick={() => setNewWidget((w) => ({ ...w, query: q.sql, title: q.title, type: q.chart }))}
                    className={`rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted/50 ${newWidget.query === q.sql ? 'border-primary bg-primary/5' : ''}`}
                  >
                    <span className="flex items-center gap-2 font-medium">{getVisualizationIcon(q.chart)} {q.title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{q.description}</span>
                  </button>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="saved" className="mt-0">
              {savedQueries.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No saved queries yet. Save one in the <a href="/app/query" className="underline">Query Editor</a>, or use a sample.
                </p>
              ) : (
                <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                  {savedQueries.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setNewWidget((w) => ({ ...w, query: q.query, title: w.title || q.name }))}
                      className={`rounded-lg border p-3 text-left transition-colors hover:bg-muted/50 ${newWidget.query === q.query ? 'border-primary bg-primary/5' : ''}`}
                    >
                      <span className="block truncate text-sm font-medium">{q.name}</span>
                      <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">{q.query}</span>
                    </button>
                  ))}
                </div>
              )}
            </TabsContent>
            <TabsContent value="sql" className="mt-0 space-y-1.5">
              <Textarea
                id="widget-sql"
                className="min-h-[120px] font-mono text-xs"
                placeholder="SELECT block_number, transaction_count FROM blocks WHERE chain = 'stellar' ORDER BY block_number DESC LIMIT 10"
                value={newWidget.query}
                onChange={(e) => setNewWidget({ ...newWidget, query: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">The first text column labels the chart; the first numeric column is plotted. Up to 1,000 rows.</p>
            </TabsContent>
          </Tabs>

          {newWidget.query && sourceTab !== 'sql' && (
            <pre className="max-h-24 overflow-auto rounded-md bg-muted/60 p-2.5 font-mono text-xs text-muted-foreground animate-fade-in">{newWidget.query}</pre>
          )}

          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="widget-title">Title</Label>
              <Input id="widget-title" placeholder="e.g. Transactions per ledger" value={newWidget.title} onChange={(e) => setNewWidget({ ...newWidget, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Show as</Label>
              <div className="flex gap-1 rounded-lg border bg-muted/50 p-0.5" role="radiogroup" aria-label="Visualization">
                {WIDGET_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={newWidget.type === t}
                    title={typeLabels[t]}
                    onClick={() => setNewWidget({ ...newWidget, type: t })}
                    className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs transition-all ${newWidget.type === t ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    {getVisualizationIcon(t)} <span className="hidden sm:inline">{typeLabels[t]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsQueryDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleAddWidget} disabled={!newWidget.query.trim() || !newWidget.title.trim()}>
              <Plus className="w-4 h-4 mr-2" />
              Add and run
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  );
};

export default DashboardBuilder;
