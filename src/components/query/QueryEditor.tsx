import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
  Play, Save, Download, Wand2, BarChart3, Lightbulb, RefreshCw, Search, ChevronLeft, ChevronRight,
  Plus, Clock, Eye, Sparkles, Database, AlertCircle, ChevronDown,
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

function SchemaPanel({ schema, error, onInsert }: { schema: QuerySchema | null; error: string | null; onInsert: (text: string) => void }) {
  const [open, setOpen] = useState<string | null>('blocks');
  if (error) {
    return <p className="text-xs text-destructive">Schema unavailable: {error}</p>;
  }
  if (!schema) {
    return <div className="h-16 animate-pulse bg-foreground/[0.05] rounded" />;
  }
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="text-xs font-medium">Data stored</p>
        {schema.coverage.length === 0 ? (
          <p className="text-xs text-muted-foreground">No blocks stored yet.</p>
        ) : (
          schema.coverage.map((c) => (
            <p key={c.chain} className="text-xs text-muted-foreground font-mono">{formatCoverage(c)}</p>
          ))
        )}
      </div>
      <div className="space-y-1">
        {schema.tables.map((t) => (
          <div key={t.name} className="border border-border rounded-md">
            <button
              type="button"
              className="w-full flex items-center justify-between px-2 py-1.5 text-left"
              onClick={() => setOpen(open === t.name ? null : t.name)}
            >
              <span className="font-mono text-sm font-medium">{t.name}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open === t.name ? 'rotate-180' : ''}`} />
            </button>
            {open === t.name && (
              <div className="px-2 pb-2 space-y-1">
                {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                {t.columns.map((c) => (
                  <div key={c.name} className="text-xs">
                    <button
                      type="button"
                      className="font-mono text-link hover:underline"
                      title="Insert into the editor"
                      onClick={() => onInsert(c.name)}
                    >
                      {c.name}
                    </button>
                    <span className="text-muted-foreground"> {c.type}</span>
                    {c.description && <p className="text-muted-foreground pl-2">{c.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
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
      <div className="text-center py-4">
        <Save className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
        <p className="text-xs text-muted-foreground">No saved queries yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {saved.map((q, index) => (
        <div
          key={q.id || index}
          className="p-3 border border-border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group"
          onClick={() => onLoad(q)}
        >
          <div className="flex items-start justify-between mb-2">
            <h4 className="text-sm font-medium truncate flex-1 pr-2">{q.name}</h4>
            <Badge variant={q.isPublic ? 'default' : 'secondary'} className="text-xs">
              {q.isPublic ? 'Public' : 'Private'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mb-2 line-clamp-2 font-mono">{q.query.slice(0, 80)}</p>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(q.createdAt).toLocaleDateString()}
            </div>
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Eye className="w-3 h-3" />
              Load
            </div>
          </div>
        </div>
      ))}
      {saved.length >= 5 && (
        <Button variant="outline" size="sm" className="w-full mt-2" onClick={onViewAll}>
          View All Saved Queries
        </Button>
      )}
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

  const loadSchema = useCallback(() => {
    setSchemaError(null);
    fetchQuerySchema({ apiUrl: API_CONFIG.apiUrl })
      .then(setSchema)
      .catch((e: Error) => setSchemaError(e.message));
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

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-[17rem_minmax(0,1fr)]">
        {/* Explorer rail: tables, samples, saved */}
        <Card className="order-2 xl:order-1 xl:sticky xl:top-20 xl:self-start xl:max-h-[calc(100vh-6.5rem)] xl:overflow-hidden flex flex-col">
          <Tabs defaultValue="tables" className="flex min-h-0 flex-1 flex-col">
            <div className="border-b p-2">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="tables" className="text-xs">Tables</TabsTrigger>
                <TabsTrigger value="samples" className="text-xs">Samples</TabsTrigger>
                <TabsTrigger value="saved" className="text-xs">Saved{savedCount ? ` (${savedCount})` : ''}</TabsTrigger>
              </TabsList>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 max-h-[28rem] xl:max-h-none">
              <TabsContent value="tables" className="mt-0">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">Click a name to insert it.</p>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={loadSchema} title="Refresh schema and coverage">
                    <RefreshCw className="h-3 w-3" />
                  </Button>
                </div>
                <SchemaPanel schema={schema} error={schemaError} onInsert={insertAtCursor} />
              </TabsContent>
              <TabsContent value="samples" className="mt-0 space-y-2">
                {SAMPLE_QUERIES.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    className="w-full rounded-lg border p-2.5 text-left transition-colors hover:bg-muted/50"
                    onClick={() => {
                      setQuery(s.sql);
                      setError(null);
                      setActiveTab('editor');
                    }}
                  >
                    <span className="block text-sm font-medium">{s.title}</span>
                    <span className="block text-xs text-muted-foreground">{s.description}</span>
                  </button>
                ))}
              </TabsContent>
              <TabsContent value="saved" className="mt-0">
                <SavedQueriesList onLoad={loadSaved} onViewAll={() => navigate('/app/library')} />
              </TabsContent>
            </div>
          </Tabs>
        </Card>

        {/* Workspace */}
        <div className="order-1 min-w-0 space-y-4 sm:space-y-6 xl:order-2">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-4">
              <div className="inline-flex rounded-lg border bg-muted/50 p-0.5" role="tablist" aria-label="Editor mode">
                {[
                  { id: 'editor', label: 'SQL', icon: Database },
                  { id: 'ai-prompt', label: 'Ask AI', icon: Wand2 },
                ].map((m) => (
                  <button
                    key={m.id}
                    role="tab"
                    aria-selected={activeTab === m.id}
                    onClick={() => setActiveTab(m.id)}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-all ${activeTab === m.id ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    <m.icon className="h-4 w-4" /> {m.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button onClick={saveQuery} variant="ghost" size="sm" disabled={!query.trim()}>
                  <Save className="mr-1.5 h-4 w-4" /> Save
                </Button>
                <Button onClick={addToDashboard} variant="ghost" size="sm" disabled={!query.trim()}>
                  <Plus className="mr-1.5 h-4 w-4" /> <span className="hidden sm:inline">Add to dashboard</span><span className="sm:hidden">Dashboard</span>
                </Button>
                {loading ? (
                  <Button onClick={cancelQuery} variant="destructive" size="sm">
                    <RefreshCw className="mr-1.5 h-4 w-4 animate-spin" /> Cancel
                  </Button>
                ) : (
                  <Button onClick={executeQuery} size="sm" disabled={!query.trim()} title="Ctrl+Enter">
                    <Play className="mr-1.5 h-4 w-4" /> Run
                    <kbd className="ml-2 hidden rounded bg-black/25 px-1.5 text-[10px] text-white sm:inline">Ctrl ↵</kbd>
                  </Button>
                )}
              </div>
            </div>

            {activeTab === 'editor' ? (
              <div className="animate-fade-in">
                {sqlJustGenerated && (
                  <div className="flex items-center gap-2 border-b bg-primary/5 px-4 py-2 text-sm">
                    <Sparkles className="h-4 w-4" /> AI-written SQL. Review it, then run it.
                  </div>
                )}
                <div className={`relative flex bg-muted/30 font-mono text-sm leading-6 ${sqlJustGenerated ? 'ring-2 ring-inset ring-primary/40' : ''}`}>
                  <div
                    aria-hidden="true"
                    className="select-none overflow-hidden border-r bg-muted/40 py-3 pl-3 pr-2 text-right text-xs leading-6 text-muted-foreground/70"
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
                    placeholder="SELECT ... FROM blocks WHERE chain = 'stellar' ..."
                    spellCheck={false}
                    aria-label="SQL query"
                    className="h-72 w-full resize-y overflow-auto bg-transparent px-3 py-3 leading-6 outline-none sm:h-80"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 text-[11px] text-muted-foreground">
                  <span>SQLite · read-only (SELECT / WITH) · up to 1,000 rows</span>
                  <span className="hidden sm:inline">Times are unix seconds: <code>strftime('%H:%M', timestamp, 'unixepoch')</code></span>
                  <span className="hidden md:inline">Ctrl ↑ / ↓: history</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4 p-4 animate-fade-in">
                {aiEnabled === false && (
                  <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
                    The AI analyst isn't switched on for this server. Write SQL in the editor; the tables are listed on the left.
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  Describe the data in plain English. The AI analyst writes SQL for the tables on the left and puts it in the editor for you to check and run.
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
                    <button key={p} type="button" onClick={() => setPrompt(p)} className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                      {p}
                    </button>
                  ))}
                </div>
                <Button onClick={generateSQLFromPrompt} disabled={aiEnabled === false || aiLoading || !prompt.trim()}>
                  <Wand2 className="mr-2 h-4 w-4" />
                  {aiLoading ? 'Writing SQL…' : 'Write the SQL'}
                </Button>
              </div>
            )}
            {error && <div className="border-t p-4">{errorBox}</div>}
          </Card>

          {/* Results */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-4">
              <div className="flex items-center gap-3">
                <div className="inline-flex rounded-lg border bg-muted/50 p-0.5" role="tablist" aria-label="Results view">
                  {[
                    { id: 'table', label: 'Table' },
                    { id: 'chart', label: 'Chart' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      role="tab"
                      aria-selected={resultsTab === m.id}
                      disabled={!results.length}
                      onClick={() => setResultsTab(m.id)}
                      className={`rounded-md px-3 py-1 text-sm transition-all disabled:opacity-50 ${resultsTab === m.id ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-muted-foreground">
                  {results.length
                    ? `${totalResults.toLocaleString()} rows${runInfo ? `${runInfo.elapsedMs !== null ? ` · ${runInfo.elapsedMs} ms` : ''} · ${runInfo.at.toLocaleTimeString()}` : ' · saved results'}`
                    : 'Results'}
                </span>
              </div>
              <Button onClick={exportCSV} size="sm" variant="ghost" disabled={!results.length}>
                <Download className="mr-1.5 h-4 w-4" /> CSV
              </Button>
            </div>
            {runInfo?.truncated && (
              <p className="border-b bg-sys-orange/10 px-4 py-2 text-xs text-sys-orange ">
                More rows matched; only the first 1,000 are shown. Add a LIMIT or aggregate to narrow it down.
              </p>
            )}

            {loading && !results.length ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-8 animate-pulse rounded bg-foreground/[0.05]" style={{ animationDelay: `${i * 70}ms` }} />)}
              </div>
            ) : !results.length ? (
              <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
                  <BarChart3 className="h-5 w-5 text-muted-foreground" />
                </span>
                <p className="font-medium">Run a query to see results</p>
                <p className="max-w-md text-sm text-muted-foreground">Press Run (or Ctrl+Enter), pick a sample on the left, or ask the AI in plain English.</p>
              </div>
            ) : resultsTab === 'chart' ? (
              <div className="p-3 sm:p-4 animate-fade-in">
                <ChartBuilder data={results} />
              </div>
            ) : (
              <div className="animate-fade-in">
                <div className="max-h-[560px] overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
                      <tr>
                        {columns.map((key) => (
                          <th key={key} className="whitespace-nowrap border-b px-3 py-2 text-left font-mono text-xs font-semibold">
                            {key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((row, i) => (
                        <tr key={i} className="border-b border-border/50 transition-colors hover:bg-muted/40">
                          {columns.map((key) => (
                            <td key={key} className="px-3 py-2">
                              <CellValue column={key} value={row[key] ?? null} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalResults > pageSize && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-sm">
                    <span className="text-muted-foreground">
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
