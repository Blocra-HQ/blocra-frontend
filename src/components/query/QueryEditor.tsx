import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Segmented, type SegmentedOption } from '@/components/ui/segmented';
import {
  Play, Save, Download, Wand2, BarChart3, Lightbulb, RefreshCw, Search, ChevronLeft, ChevronRight,
  Plus, Clock, Sparkles, Database, AlertCircle, Table as TableIcon,
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNavigate } from 'react-router-dom';
import { ChartBuilder } from './ChartBuilder';
import { API_CONFIG } from '@/config/api';
import { logger } from '@/utils/logger';
import { AIService } from '@/services/AIService';
import {
  runQueryDetailed,
  fetchQuerySchema,
  formatCoverage,
  extractSQL,
  SAMPLE_QUERIES,
  type QueryRow,
  type QuerySchema,
} from '@/lib/queryEngine';
import { toCSV, downloadText } from '@/lib/csv';

interface QueryEditorProps {
  onQueryComplete?: (results: QueryRow[], query: string) => void;
}

type RailTab = 'tables' | 'samples' | 'saved';

interface RunInfo {
  columns: string[];
  at: Date;
  truncated: boolean;
  elapsedMs: number | null;
}

interface SavedQueryEntry {
  id: string;
  name: string;
  query: string;
  results?: QueryRow[];
  isPublic?: boolean;
  createdAt: string;
  description?: string;
}

const examplePrompts = [
  'Transactions per minute over the stored ledgers',
  'The 10 accounts that sent the most transactions, with their total fees',
  'Share of failed transactions per minute',
  'Most common operation types',
];

const DEFAULT_QUERY = SAMPLE_QUERIES[0].sql;

function readSavedQueries(): SavedQueryEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem('saved_queries') || '[]');
    return Array.isArray(list) ? list.filter((q) => q && typeof q.query === 'string') : [];
  } catch {
    return [];
  }
}

function SchemaPanel({
  schema, error, loading, onRetry, onInsert,
}: {
  schema: QuerySchema | null;
  error: string | null;
  loading: boolean;
  onRetry: () => void;
  onInsert: (text: string) => void;
}) {
  const [open, setOpen] = useState<string[]>(['blocks']);
  const [filter, setFilter] = useState('');
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 px-2 py-8 text-center" role="alert">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sys-orange/15 text-sys-orange">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium">Couldn't load the tables</p>
          <p className="break-words text-xs text-muted-foreground">{error}</p>
        </div>
        <Button size="sm" variant="outline" onClick={onRetry} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Try again
        </Button>
      </div>
    );
  }
  if (!schema) {
    return (
      <div className="space-y-1.5" aria-busy="true" aria-label="Loading tables">
        <div className="mb-3 h-3 w-2/3 animate-pulse rounded bg-foreground/[0.06]" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex h-8 items-center gap-2 px-2" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="h-3.5 w-3.5 animate-pulse rounded bg-foreground/[0.06]" />
            <span className="h-3 animate-pulse rounded bg-foreground/[0.06]" style={{ width: `${40 + ((i * 17) % 35)}%` }} />
          </div>
        ))}
      </div>
    );
  }
  const q = filter.trim().toLowerCase();
  const tables = schema.tables
    .map((t) => {
      if (!q || t.name.toLowerCase().includes(q)) return { table: t, columns: t.columns };
      return { table: t, columns: t.columns.filter((c) => c.name.toLowerCase().includes(q)) };
    })
    .filter((t) => !q || t.columns.length > 0 || t.table.name.toLowerCase().includes(q));
  const toggle = (name: string) => setOpen((o) => (o.includes(name) ? o.filter((n) => n !== name) : [...o, name]));
  return (
    <div className="space-y-3">
      <div className="space-y-0.5 px-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Data stored</p>
        {schema.coverage.length === 0 ? (
          <p className="text-xs text-muted-foreground">No ledgers stored yet.</p>
        ) : (
          schema.coverage.map((c) => (
            <p key={c.chain} className="text-xs tabular-nums text-foreground/80">{formatCoverage(c)}</p>
          ))
        )}
      </div>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter tables and columns"
          aria-label="Filter tables and columns"
          className="h-8 rounded-full pl-8 text-xs"
        />
      </div>
      {schema.tables.length === 0 ? (
        <p className="px-1 py-4 text-center text-xs text-muted-foreground">No tables are available yet.</p>
      ) : tables.length === 0 ? (
        <p className="px-1 py-4 text-center text-xs text-muted-foreground">Nothing matches “{filter}”.</p>
      ) : (
        <ul className="space-y-0.5" role="tree" aria-label="Tables">
          {tables.map(({ table: t, columns }) => {
            const expanded = Boolean(q) || open.includes(t.name);
            return (
              <li key={t.name} role="treeitem" aria-expanded={expanded}>
                <div className="group flex items-center rounded-lg hover:bg-foreground/[0.05]">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5 py-1.5 text-left"
                    onClick={() => toggle(t.name)}
                    title={t.description || t.name}
                  >
                    <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-90' : ''}`} />
                    <TableIcon className="h-3.5 w-3.5 shrink-0 text-sys-blue" aria-hidden="true" />
                    <span className="truncate font-mono text-[13px] font-medium">{t.name}</span>
                    <span className="ml-auto pl-1 text-[11px] tabular-nums text-muted-foreground">{t.columns.length}</span>
                  </button>
                  <button
                    type="button"
                    className="mr-1 rounded-md px-1.5 py-0.5 text-[11px] text-link opacity-0 transition-opacity hover:bg-foreground/[0.06] focus-visible:opacity-100 group-hover:opacity-100"
                    onClick={() => onInsert(t.name)}
                    aria-label={`Insert ${t.name} into the editor`}
                  >
                    Insert
                  </button>
                </div>
                {expanded && (
                  <div className="mb-1 ml-[1.15rem] border-l border-border/60 pl-2">
                    {t.description && !q && <p className="px-1.5 pb-1 pt-0.5 text-[11px] leading-snug text-muted-foreground">{t.description}</p>}
                    {columns.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        className="flex w-full items-baseline gap-2 rounded-md px-1.5 py-1 text-left hover:bg-foreground/[0.05]"
                        title={c.description ? `${c.description} (click to insert)` : 'Click to insert'}
                        onClick={() => onInsert(c.name)}
                      >
                        <span className="min-w-0 truncate font-mono text-xs text-foreground/90">{c.name}</span>
                        <span className="ml-auto shrink-0 font-mono text-[10px] uppercase text-muted-foreground">{c.type}</span>
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SavedQueriesList({ onLoad, onViewAll }: { onLoad: (q: SavedQueryEntry) => void; onViewAll: () => void }) {
  const [saved, setSaved] = useState<SavedQueryEntry[]>([]);

  useEffect(() => {
    const load = () => setSaved(readSavedQueries().slice(0, 5));
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, []);

  if (saved.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-2 py-8 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/[0.06] text-muted-foreground">
          <Save className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium">No saved queries yet</p>
        <p className="text-xs text-muted-foreground">Press Save above the editor to keep a query here and in the Library.</p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {saved.map((q, index) => (
        <button
          type="button"
          key={q.id || index}
          className="group w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.05]"
          onClick={() => onLoad(q)}
          title="Load into the editor"
        >
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{q.name}</span>
            <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {new Date(q.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            </span>
          </span>
          <span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground">{q.query.replace(/\s+/g, ' ').slice(0, 80)}</span>
        </button>
      ))}
      <Button variant="ghost" size="sm" className="mt-1 w-full text-link" onClick={onViewAll}>
        Open the Library
      </Button>
    </div>
  );
}

function CellValue({ column, value }: { column: string; value: QueryRow[string] }) {
  if (value === null) return <span className="text-muted-foreground" title="NULL">—</span>;
  const key = column.toLowerCase();
  if (typeof value === 'number') {
    if (key === 'timestamp' || key.endsWith('_time')) {
      return <span className="whitespace-nowrap text-muted-foreground" title={String(value)}>{new Date(value * 1000).toLocaleString()}</span>;
    }
    return <span className="font-mono tabular-nums">{value.toLocaleString(undefined, { maximumFractionDigits: 7 })}</span>;
  }
  const text = String(value);
  if (text.length > 24 && /(hash|address|sender|source|account|contract)/.test(key)) {
    return (
      <span className="font-mono text-xs" title={text}>
        {text.slice(0, 8)}…{text.slice(-6)}
      </span>
    );
  }
  return <span className="whitespace-pre-wrap">{text}</span>;
}

export function QueryEditor({ onQueryComplete }: QueryEditorProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [prompt, setPrompt] = useState('');
  const [results, setResults] = useState<QueryRow[]>([]);
  const [runInfo, setRunInfo] = useState<RunInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  // null while checking; false when this server has no AI analyst configured.
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  const [error, setError] = useState<string | null>(null);
  const [queryHistory, setQueryHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [activeTab, setActiveTab] = useState<string>('editor');
  const [resultsTab, setResultsTab] = useState<string>('table');
  const [sqlJustGenerated, setSqlJustGenerated] = useState(false);
  const [schema, setSchema] = useState<QuerySchema | null>(null);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [railTab, setRailTab] = useState<RailTab>('tables');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load a query handed over from the library, and the run history.
  useEffect(() => {
    const loadQuery = localStorage.getItem('loadQuery');
    // ?sql= preloads a query (the Book's "Try it" links). Only loaded into
    // the editor; it runs when the user presses Run.
    const fromLink = new URLSearchParams(window.location.search).get('sql');
    if (fromLink && fromLink.length <= 10000) {
      setQuery(fromLink);
    } else if (loadQuery) {
      setQuery(loadQuery);
      localStorage.removeItem('loadQuery');
    }
    try {
      const saved = JSON.parse(localStorage.getItem('queryHistory') || '[]');
      if (Array.isArray(saved)) setQueryHistory(saved.filter((q) => typeof q === 'string'));
    } catch {
      logger.warn('Failed to load query history');
    }
  }, []);

  // A request that hangs would leave the browser on a skeleton forever, so
  // it gives up after 20 s and offers a retry.
  const loadSchema = useCallback(() => {
    setSchemaError(null);
    setSchemaLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    fetchQuerySchema({ apiUrl: API_CONFIG.apiUrl, signal: controller.signal })
      .then((s) => setSchema(s))
      .catch((e: Error) => {
        setSchema(null);
        setSchemaError(e?.name === 'AbortError' ? 'The server took too long to answer.' : e.message || 'Request failed');
      })
      .finally(() => {
        window.clearTimeout(timer);
        setSchemaLoading(false);
      });
  }, []);

  useEffect(() => { loadSchema(); }, [loadSchema]);
  useEffect(() => {
    let live = true;
    AIService.status().then((s) => live && setAiEnabled(s.enabled)).catch(() => live && setAiEnabled(false));
    return () => { live = false; };
  }, []);

  const insertAtCursor = (text: string) => {
    const el = textareaRef.current;
    setActiveTab('editor');
    if (!el) {
      setQuery((q) => `${q}${text}`);
      return;
    }
    const start = el.selectionStart ?? query.length;
    const end = el.selectionEnd ?? query.length;
    setQuery(query.slice(0, start) + text + query.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + text.length, start + text.length);
    });
  };

  const showGenerated = (sql: string) => {
    setQuery(sql);
    setError(null);
    setActiveTab('editor');
    setSqlJustGenerated(true);
    setTimeout(() => setSqlJustGenerated(false), 3000);
  };

  const generateSQLFromPrompt = async () => {
    if (!prompt.trim()) return;
    setAiLoading(true);
    try {
      const sql = extractSQL(await AIService.sql(prompt.trim()));
      if (!sql) throw new Error('The AI analyst returned no SQL');
      showGenerated(sql);
      toast({ title: 'SQL generated', description: 'The query is in the editor. Review it, then run it.' });
    } catch (e: any) {
      toast({
        title: 'AI generation failed',
        description: e?.message || 'Please try again or write SQL manually',
        variant: 'destructive',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const fixQueryError = async (errorMessage: string) => {
    setAiLoading(true);
    try {
      const sql = extractSQL(await AIService.sql(
        `Fix this SQLite query so it runs on the BlocRA analytics tables. It failed with: ${errorMessage}\n\nQuery:\n${query}`,
      ));
      if (!sql) throw new Error('The AI analyst returned no SQL');
      showGenerated(sql);
      toast({ title: 'Suggested fix', description: 'The AI analyst rewrote the query. Review it, then run it.' });
    } catch (e: any) {
      toast({ title: 'Fix failed', description: e?.message || 'Unable to fix the query', variant: 'destructive' });
    } finally {
      setAiLoading(false);
    }
  };

  const executeQuery = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const result = await runQueryDetailed(query, { apiUrl: API_CONFIG.apiUrl, signal: controller.signal });
      setResults(result.rows);
      setRunInfo({ columns: result.columns, at: new Date(), truncated: result.truncated, elapsedMs: result.elapsed_ms });
      setCurrentPage(1);

      // For the visualization page; large results are trimmed.
      const resultsString = JSON.stringify(result.rows);
      localStorage.setItem('queryResults', resultsString.length > 1024 * 1024 ? JSON.stringify(result.rows.slice(0, 100)) : resultsString);
      localStorage.setItem('lastQuery', query);

      onQueryComplete?.(result.rows, query);

      const newHistory = [query, ...queryHistory.filter((q) => q !== query)].slice(0, 20);
      setQueryHistory(newHistory);
      setHistoryIndex(-1);
      localStorage.setItem('queryHistory', JSON.stringify(newHistory));

      toast({
        title: 'Query executed',
        description: `${result.rows.length.toLocaleString()} rows${result.truncated ? ' (truncated at the 1000-row limit)' : ''}${result.elapsed_ms !== null ? ` in ${result.elapsed_ms} ms` : ''}`,
      });
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError(e?.message || 'Please check your query syntax');
      setResults([]);
      setRunInfo(null);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  };

  const cancelQuery = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  // Ctrl/Cmd + Up/Down steps through the run history.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'ArrowUp' && queryHistory.length > 0) {
        e.preventDefault();
        const i = Math.min(historyIndex + 1, queryHistory.length - 1);
        setHistoryIndex(i);
        setQuery(queryHistory[i]);
      } else if (e.key === 'ArrowDown' && historyIndex > -1) {
        e.preventDefault();
        const i = historyIndex - 1;
        setHistoryIndex(i);
        setQuery(i >= 0 ? queryHistory[i] : '');
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [queryHistory, historyIndex]);

  const saveQuery = () => {
    setSaveName(`Query ${new Date().toLocaleDateString()}`);
    setSaveOpen(true);
  };

  const confirmSave = () => {
    const name = saveName;
    if (!name.trim()) return;
    setSaveOpen(false);

    const entry: SavedQueryEntry & Record<string, unknown> = {
      id: `query-${Date.now()}`,
      name: name.trim(),
      query,
      results: results.slice(0, 100),
      isPublic: false,
      createdAt: new Date().toISOString(),
      lastRun: runInfo ? runInfo.at.toISOString() : undefined,
      tags: ['sql'],
      description: `Query: ${query.slice(0, 100)}${query.length > 100 ? '...' : ''}`,
    };
    localStorage.setItem('saved_queries', JSON.stringify([entry, ...readSavedQueries()]));
    window.dispatchEvent(new Event('storage'));

    toast({
      title: 'Query saved',
      description: (
        <div className="space-y-2">
          <p>“{entry.name}” saved to the Query Library</p>
          <Button size="sm" variant="outline" onClick={() => navigate('/app/library')} className="h-6 text-xs">
            View Library
          </Button>
        </div>
      ),
    });
  };

  const loadSaved = (q: SavedQueryEntry) => {
    setQuery(q.query);
    setError(null);
    // Saved results are shown until the query is re-run.
    if (q.results && q.results.length > 0) {
      setResults(q.results);
      setRunInfo(null);
      setCurrentPage(1);
    }
    toast({ title: 'Query loaded', description: `Loaded "${q.name}"${q.results?.length ? ' with its saved results; run it for fresh data' : ''}` });
  };

  const columns = runInfo?.columns.length ? runInfo.columns : results.length ? Object.keys(results[0]) : [];
  const totalResults = results.length;
  const pageCount = Math.max(1, Math.ceil(totalResults / pageSize));
  const pageRows = results.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const exportCSV = () => {
    if (!results.length) return;
    // BOM so spreadsheet apps read the file as UTF-8.
    downloadText(`\uFEFF${toCSV(results, columns)}`, `blocra_query_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`, 'text/csv;charset=utf-8');
    toast({ title: 'Export complete', description: `${results.length.toLocaleString()} rows exported to CSV` });
  };

  // Opens the Dashboard Builder with this query in its Add Widget dialog.
  const addToDashboard = () => {
    if (!query.trim()) return;
    navigate(`/app/builder?sql=${encodeURIComponent(query.trim())}`);
  };

  const errorBox = error && (
    <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 animate-fade-in">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-medium text-destructive mb-1 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" /> Query error
          </h4>
          <p className="text-sm text-destructive/80 mb-3 break-words font-mono">{error}</p>
          {aiEnabled !== false && <Button
            size="sm"
            variant="outline"
            disabled={aiLoading}
            onClick={() => fixQueryError(error)}
            className="border-destructive/30 text-destructive hover:bg-destructive/10"
          >
            <Wand2 className="w-4 h-4 mr-2" />
            {aiLoading ? 'Asking the AI analyst…' : 'Fix with AI'}
          </Button>}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setError(null)} className="text-destructive hover:bg-destructive/10">
          ×
        </Button>
      </div>
    </div>
  );

  const lineCount = Math.max(query.split('\n').length, 12);
  const savedCount = readSavedQueries().length;

  const railOptions: SegmentedOption<RailTab>[] = [
    { id: 'tables', label: 'Tables', count: schema?.tables.length },
    { id: 'samples', label: 'Samples', count: SAMPLE_QUERIES.length },
    { id: 'saved', label: 'Saved', count: savedCount || undefined },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        {/* Schema browser: tables, samples, saved */}
        <Card className="order-2 flex flex-col overflow-hidden xl:order-1 xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)] xl:min-h-[28rem] xl:self-start">
          <div className="flex items-center gap-2 border-b border-border/60 p-2">
            <Segmented label="Browse" value={railTab} onChange={setRailTab} options={railOptions} stretch />
          </div>
          <div className="min-h-0 max-h-[26rem] flex-1 overflow-y-auto p-2.5 xl:max-h-none">
            {railTab === 'tables' && (
              <div className="animate-fade-in">
                <div className="mb-2 flex items-center justify-between gap-2 px-1">
                  <p className="text-[11px] text-muted-foreground">Click a column to insert it.</p>
                  <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={loadSchema} disabled={schemaLoading} title="Reload tables and coverage" aria-label="Reload tables and coverage">
                    <RefreshCw className={`h-3.5 w-3.5 ${schemaLoading ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
                <SchemaPanel schema={schema} error={schemaError} loading={schemaLoading} onRetry={loadSchema} onInsert={insertAtCursor} />
              </div>
            )}
            {railTab === 'samples' && (
              <div className="space-y-1 animate-fade-in">
                {SAMPLE_QUERIES.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.05] ${query === s.sql ? 'bg-sys-blue/10' : ''}`}
                    onClick={() => {
                      setQuery(s.sql);
                      setError(null);
                      setActiveTab('editor');
                    }}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Lightbulb className={`h-3.5 w-3.5 shrink-0 ${query === s.sql ? 'text-sys-blue' : 'text-muted-foreground'}`} aria-hidden="true" />
                      <span className="truncate">{s.title}</span>
                    </span>
                    <span className="mt-0.5 block pl-[1.35rem] text-xs leading-snug text-muted-foreground">{s.description}</span>
                  </button>
                ))}
              </div>
            )}
            {railTab === 'saved' && (
              <div className="animate-fade-in">
                <SavedQueriesList onLoad={loadSaved} onViewAll={() => navigate('/app/library')} />
              </div>
            )}
          </div>
        </Card>

        {/* Workspace: editor, then results */}
        <div className="order-1 flex min-w-0 flex-col gap-4 xl:order-2">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-2.5 py-2 sm:px-3">
              <Segmented
                label="Editor mode"
                value={activeTab as 'editor' | 'ai-prompt'}
                onChange={setActiveTab}
                options={[
                  { id: 'editor', label: 'SQL', icon: Database },
                  { id: 'ai-prompt', label: 'Ask AI', icon: Wand2 },
                ]}
              />
              <div className="flex flex-wrap items-center gap-1">
                <Button onClick={saveQuery} variant="ghost" size="sm" disabled={!query.trim()}>
                  <Save className="h-4 w-4" /> Save
                </Button>
                <Button onClick={addToDashboard} variant="ghost" size="sm" disabled={!query.trim()}>
                  <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Add to dashboard</span><span className="sm:hidden">Dashboard</span>
                </Button>
                {loading ? (
                  <Button onClick={cancelQuery} variant="destructive" size="sm" className="rounded-full">
                    <RefreshCw className="h-4 w-4 animate-spin" /> Cancel
                  </Button>
                ) : (
                  <Button onClick={executeQuery} size="sm" className="rounded-full pl-3.5" disabled={!query.trim()} title="Ctrl+Enter">
                    <Play className="h-4 w-4" /> Run
                    <kbd className="hidden rounded bg-black/20 px-1.5 font-sans text-[10px] font-normal text-white/90 sm:inline">Ctrl ↵</kbd>
                  </Button>
                )}
              </div>
            </div>

            {activeTab === 'editor' ? (
              <div className="animate-fade-in">
                {sqlJustGenerated && (
                  <div className="flex items-center gap-2 border-b border-border/60 bg-sys-blue/10 px-4 py-2 text-sm">
                    <Sparkles className="h-4 w-4 text-sys-blue" /> AI-written SQL. Review it, then run it.
                  </div>
                )}
                <div className={`relative flex bg-foreground/[0.025] font-mono text-sm leading-6 ${sqlJustGenerated ? 'ring-2 ring-inset ring-primary/40' : ''}`}>
                  <div
                    aria-hidden="true"
                    className="select-none overflow-hidden border-r border-border/60 py-3 pl-3 pr-2.5 text-right text-xs leading-6 tabular-nums text-muted-foreground/70"
                    id="sql-gutter"
                  >
                    {Array.from({ length: lineCount }, (_, i) => (
                      <div key={i}>{i + 1}</div>
                    ))}
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSqlJustGenerated(false);
                    }}
                    onScroll={(e) => {
                      const g = document.getElementById('sql-gutter');
                      if (g) g.scrollTop = e.currentTarget.scrollTop;
                    }}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        if (!loading) void executeQuery();
                      }
                      if (e.key === 'Tab' && !e.shiftKey) {
                        e.preventDefault();
                        insertAtCursor('  ');
                      }
                    }}
                    placeholder="SELECT ... FROM blocks ..."
                    spellCheck={false}
                    aria-label="SQL query"
                    className="h-56 w-full resize-y overflow-auto bg-transparent px-3 py-3 leading-6 outline-none sm:h-64"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 px-4 py-2 text-[11px] text-muted-foreground">
                  <span>SQLite · read-only (SELECT / WITH) · up to 1,000 rows</span>
                  <span className="hidden lg:inline">Times are unix seconds: <code className="font-mono">strftime('%H:%M', timestamp, 'unixepoch')</code></span>
                  <span className="hidden md:inline">Ctrl ↑ / ↓: history</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4 p-4 animate-fade-in">
                {aiEnabled === false && (
                  <p role="status" className="rounded-xl bg-foreground/[0.05] p-3 text-sm">
                    The AI analyst isn't switched on for this server. Write SQL in the editor; the tables are listed in the browser.
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  Describe the data in plain English. The AI analyst writes SQL for the available tables and puts it in the editor for you to check and run.
                </p>
                <Textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void generateSQLFromPrompt();
                    }
                  }}
                  placeholder="e.g. failed transactions per minute"
                  className="min-h-[110px]"
                />
                <div className="flex flex-wrap gap-2">
                  {examplePrompts.map((p) => (
                    <button key={p} type="button" onClick={() => setPrompt(p)} className="rounded-full bg-foreground/[0.05] px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground">
                      {p}
                    </button>
                  ))}
                </div>
                <Button onClick={generateSQLFromPrompt} className="rounded-full" disabled={aiEnabled === false || aiLoading || !prompt.trim()}>
                  <Wand2 className="h-4 w-4" />
                  {aiLoading ? 'Writing SQL…' : 'Write the SQL'}
                </Button>
              </div>
            )}
            {error && <div className="border-t border-border/60 p-4">{errorBox}</div>}
          </Card>

          {/* Results */}
          <Card className="flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border/60 px-2.5 py-2 sm:px-3">
              <Segmented
                label="Results view"
                value={resultsTab as 'table' | 'chart'}
                onChange={setResultsTab}
                options={[
                  { id: 'table', label: 'Table', icon: TableIcon, disabled: !results.length, title: results.length ? undefined : 'Run a query first' },
                  { id: 'chart', label: 'Chart', icon: BarChart3, disabled: !results.length, title: results.length ? 'Chart these results' : 'Run a query first' },
                ]}
              />
              <span className="order-3 basis-full px-1 text-xs tabular-nums text-muted-foreground sm:order-none sm:basis-auto">
                {results.length
                  ? `${totalResults.toLocaleString()} ${totalResults === 1 ? 'row' : 'rows'}${runInfo ? `${runInfo.elapsedMs !== null ? ` · ${runInfo.elapsedMs} ms` : ''} · ${runInfo.at.toLocaleTimeString()}` : ' · saved results'}`
                  : loading ? 'Running…' : 'No results yet'}
              </span>
              <Button onClick={exportCSV} size="sm" variant="ghost" className="ml-auto" disabled={!results.length}>
                <Download className="h-4 w-4" /> CSV
              </Button>
            </div>
            {runInfo?.truncated && (
              <p className="border-b border-border/60 bg-sys-orange/10 px-4 py-2 text-xs text-sys-orange">
                More rows matched; only the first 1,000 are shown. Add a LIMIT or aggregate to narrow it down.
              </p>
            )}

            {loading && !results.length ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-7 animate-pulse rounded-md bg-foreground/[0.05]" style={{ animationDelay: `${i * 70}ms` }} />)}
              </div>
            ) : !results.length ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/[0.06]">
                  <TableIcon className="h-5 w-5 text-muted-foreground" />
                </span>
                <p className="text-sm font-medium">Run a query to see results</p>
                <p className="max-w-sm text-xs text-muted-foreground">Press Run or Ctrl+Enter. Results show as a table; switch to Chart to plot them.</p>
              </div>
            ) : resultsTab === 'chart' ? (
              <div className="p-3 sm:p-4 animate-fade-in">
                <ChartBuilder data={results} />
              </div>
            ) : (
              <div className="animate-fade-in">
                <div className="max-h-[min(560px,60vh)] overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-card/95 backdrop-blur">
                      <tr>
                        {columns.map((key) => (
                          <th key={key} className="whitespace-nowrap border-b border-border/60 px-3 py-2 text-left font-mono text-xs font-semibold text-muted-foreground">
                            {key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((row, i) => (
                        <tr key={i} className="border-b border-border/40 transition-colors hover:bg-foreground/[0.03]">
                          {columns.map((key) => (
                            <td key={key} className="px-3 py-1.5">
                              <CellValue column={key} value={row[key] ?? null} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalResults > pageSize && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-4 py-2 text-sm">
                    <span className="text-muted-foreground tabular-nums">
                      {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalResults)} of {totalResults.toLocaleString()}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setCurrentPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1} aria-label="Previous page">
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="px-2 tabular-nums">{currentPage} / {pageCount}</span>
                      <Button variant="ghost" size="sm" onClick={() => setCurrentPage(Math.min(pageCount, currentPage + 1))} disabled={currentPage === pageCount} aria-label="Next page">
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save query</DialogTitle>
            <DialogDescription>Saved in this browser; saved queries appear in the Library and in the Dashboard Builder.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="save-query-name">Name</Label>
              <Input
                id="save-query-name"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmSave(); }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>Cancel</Button>
            <Button onClick={confirmSave} disabled={!saveName.trim()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
