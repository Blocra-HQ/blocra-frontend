// Metrics for a project: the schema of each source (column stats, never raw
// rows), "Suggest metrics" (profiling), and recipes with editable SQL or JSON
// path whose runs are drawn as a Visual.
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plot, Visual } from "@/components/charts/Visual";
import { BAR, C, GRID, LINE, MARGIN, X_CAT, Y_AXIS, compactNumber } from "@/lib/chartTheme";
import {
  KIND_LABEL,
  ProjectsService,
  errorText,
  isMissing,
  type ColumnStats,
  type Project,
  type Recipe,
  type RecipeRun,
  type Source,
} from "@/services/ProjectsService";

const definitionText = (r: Recipe): string => {
  const d = r.definition ?? {};
  for (const k of ["sql", "path", "jsonpath", "text"]) if (typeof d[k] === "string") return d[k] as string;
  return JSON.stringify(d, null, 2);
};
const definitionKey = (r: Recipe) => (r.kind === "sql" ? "sql" : "path");

function statCell(v: unknown): string {
  if (v === null || v === undefined) return "–";
  if (typeof v === "number") return Number.isInteger(v) ? v.toLocaleString() : compactNumber(v);
  if (typeof v === "string") return v.length > 28 ? `${v.slice(0, 27)}…` : v;
  return JSON.stringify(v).slice(0, 28);
}

export default function MetricsTab({ project }: { project: Project }) {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [recipesError, setRecipesError] = useState<string | null>(null);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [sid, setSid] = useState<number | null>(null);

  const loadRecipes = useCallback(() => {
    ProjectsService.recipes(project.id)
      .then((r) => {
        setRecipes(r);
        setRecipesError(null);
      })
      .catch((e) => {
        setRecipes([]);
        setRecipesError(isMissing(e) ? "This server doesn't offer metric recipes yet." : errorText(e, "Couldn't load the recipes"));
      });
  }, [project.id]);

  useEffect(() => {
    ProjectsService.sources(project.id)
      .then((all) => {
        // Only these kinds have tables to profile; contracts, assets and GitHub don't.
        const s = all.filter((x) => ["file", "rest", "postgres", "events"].includes(x.kind));
        setSources(s);
        if (s.length) setSid(s[0].id);
      })
      .catch((e) => {
        setSources([]);
        setSourcesError(isMissing(e) ? "This server doesn't offer data sources yet." : errorText(e, "Couldn't load the sources"));
      });
    loadRecipes();
  }, [project.id, loadRecipes]);

  const source = sources?.find((s) => s.id === sid) ?? null;

  return (
    <div className="space-y-4">
      {sourcesError ? (
        <div role="alert" className="glass rounded-lg p-4 text-[13px]">
          <p className="font-medium">Sources unavailable</p>
          <p className="text-[12px] text-muted-foreground">{sourcesError}</p>
        </div>
      ) : sources === null ? (
        <div className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" aria-busy="true" />
      ) : sources.length === 0 ? (
        <div className="glass rounded-lg p-6 text-center">
          <p className="text-[13px] font-medium">No sources to measure yet</p>
          <p className="mt-1 text-[12px] text-muted-foreground">Add a file, REST API, Postgres or app-events source on the Sources tab, then come back to see its schema and suggested metrics.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[12px] text-muted-foreground" htmlFor="metrics-source">Source</label>
            <select
              id="metrics-source"
              value={sid ?? ""}
              onChange={(e) => setSid(Number(e.target.value))}
              className="h-9 min-w-0 max-w-full rounded-md border border-border bg-foreground/[0.03] px-3 text-sm"
            >
              {sources.map((s) => (
                <option key={s.id} value={s.id}>{s.name === KIND_LABEL[s.kind] ? s.name : `${s.name} · ${KIND_LABEL[s.kind] ?? s.kind}`}</option>
              ))}
            </select>
          </div>
          {source && <SchemaPanel key={source.id} project={project} source={source} onSuggested={(r) => setRecipes((prev) => [...r, ...(prev ?? [])])} />}
        </>
      )}

      <section aria-label="Recipes" className="space-y-3">
        <h2 className="text-[13px] font-semibold">Recipes</h2>
        {recipesError ? (
          <div role="alert" className="glass rounded-lg p-4 text-[13px]">
            <p className="font-medium">Recipes unavailable</p>
            <p className="text-[12px] text-muted-foreground">{recipesError}</p>
          </div>
        ) : recipes === null ? (
          <div className="h-24 animate-pulse rounded-lg bg-foreground/[0.05]" aria-busy="true" />
        ) : recipes.length === 0 ? (
          <p className="glass rounded-lg p-4 text-[12px] text-muted-foreground">No recipes yet. Use Suggest metrics on a source to get a first set you can edit.</p>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {recipes.map((r) => (
              <RecipeCard
                key={r.id}
                project={project}
                recipe={r}
                onChange={(n) => setRecipes((prev) => (prev ?? []).map((x) => (x.id === n.id ? n : x)))}
                onDeleted={() => setRecipes((prev) => (prev ?? []).filter((x) => x.id !== r.id))}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SchemaPanel({ project, source, onSuggested }: { project: Project; source: Source; onSuggested: (r: Recipe[]) => void }) {
  const [cols, setCols] = useState<ColumnStats[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    ProjectsService.schema(project.id, source.id)
      .then(setCols)
      .catch((e) => {
        setCols([]);
        setError(isMissing(e) ? "Schema isn't available for this source on this server yet." : errorText(e, "Couldn't read the schema"));
      });
  }, [project.id, source.id]);

  const suggest = async () => {
    setSuggesting(true);
    try {
      const r = await ProjectsService.profile(project.id, source.id);
      const by = r.method === "rules" || r.method === "rule-based" ? "Suggested by rules (no AI configured)" : r.method ? `Suggested by ${r.method}` : null;
      setNote([by, r.note].filter(Boolean).join(". ") || null);
      if (r.recipes.length) {
        // Save the proposals so each gets an id: Run, Edit and Delete need one.
        const saved = await Promise.all(
          r.recipes.map((x) =>
            ProjectsService.saveRecipe(project.id, {
              source_id: source.id,
              name: x.name,
              category: x.category ?? "other",
              kind: x.kind,
              definition: x.definition,
              origin: r.method === "rules" || r.method === "rule-based" ? "user" : "ai",
            }),
          ),
        );
        onSuggested(saved);
        toast.success(`${saved.length} recipe${saved.length === 1 ? "" : "s"} suggested and saved`);
      } else toast.message("No metrics to suggest from this source yet");
    } catch (e) {
      toast.error(isMissing(e) ? "Suggesting metrics isn't available on this server yet." : errorText(e, "Suggesting metrics failed"));
    } finally {
      setSuggesting(false);
    }
  };

  const statKeys = Array.from(new Set((cols ?? []).flatMap((c) => Object.keys(c.stats ?? {})))).slice(0, 5);

  return (
    <Visual
      title="Schema"
      description="Column types and summary stats. Raw rows are never shown."
      action={
        <Button size="sm" variant="outline" onClick={suggest} disabled={suggesting}>
          {suggesting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Suggest metrics
        </Button>
      }
    >
      {note && <p className="mb-2 text-[12px] text-muted-foreground">{note}</p>}
      {error ? (
        <p className="py-6 text-center text-[12px] text-muted-foreground">{error}</p>
      ) : cols === null ? (
        <div className="h-20 animate-pulse rounded bg-foreground/[0.05]" aria-busy="true" />
      ) : cols.length === 0 ? (
        <p className="py-6 text-center text-[12px] text-muted-foreground">No columns yet. Send events, upload a file or test the connection first.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-[12px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] text-muted-foreground">
                <th className="py-1.5 pr-3 font-medium">Column</th>
                <th className="py-1.5 pr-3 font-medium">Type</th>
                {statKeys.map((k) => <th key={k} className="py-1.5 pr-3 text-right font-medium">{k.replace(/_/g, " ")}</th>)}
              </tr>
            </thead>
            <tbody>
              {cols.map((c) => (
                <tr key={c.name} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 pr-3 font-mono">{c.name}</td>
                  <td className="py-1.5 pr-3 text-muted-foreground">{c.type ?? "–"}</td>
                  {statKeys.map((k) => <td key={k} className="py-1.5 pr-3 text-right tabular-nums">{statCell(c.stats?.[k])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Visual>
  );
}

const shortDate = (x: string) => {
  const d = new Date(x.length === 10 ? `${x}T00:00:00` : x);
  return Number.isNaN(d.getTime()) ? x : d.toLocaleDateString([], { month: "short", day: "numeric" });
};

function RunResult({ run }: { run: RecipeRun }) {
  const series = (run.series ?? [])
    .map((p) => ({ x: String(p.x ?? p.label ?? ""), y: Number(p.y ?? p.value ?? 0) }))
    .filter((p) => Number.isFinite(p.y));
  const timeLike = series.length > 1 && series.every((p) => /^\d{4}-\d{2}/.test(p.x));
  const value = typeof run.value === "number" ? run.value.toLocaleString() : run.value === undefined || run.value === null ? null : String(run.value);
  return (
    <div className="space-y-2">
      {value !== null && <p className="text-[22px] font-semibold tabular-nums">{value}</p>}
      {series.length > 0 && (
        <Plot height={160} ready>
          {timeLike ? (
            <LineChart data={series} margin={MARGIN}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="x" {...X_CAT} tickFormatter={shortDate} />
              <YAxis {...Y_AXIS} />
              <Tooltip labelFormatter={(l) => shortDate(String(l))} />
              <Line dataKey="y" name="Value" stroke={C.blue} {...LINE} />
            </LineChart>
          ) : (
            <BarChart data={series} margin={MARGIN}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="x" {...X_CAT} />
              <YAxis {...Y_AXIS} />
              <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.04)" }} />
              <Bar dataKey="y" name="Value" fill={C.blue} {...BAR} />
            </BarChart>
          )}
        </Plot>
      )}
      {value === null && series.length === 0 && <p className="text-[12px] text-muted-foreground">The run returned no value.</p>}
      {run.sql_or_path && <p className="break-all font-mono text-[11px] text-muted-foreground">{run.sql_or_path}</p>}
    </div>
  );
}

function RecipeCard({ project, recipe: r, onChange, onDeleted }: { project: Project; recipe: Recipe; onChange: (r: Recipe) => void; onDeleted: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(r.name);
  const [text, setText] = useState(definitionText(r));
  const [busy, setBusy] = useState<string | null>(null);
  const [run, setRun] = useState<RecipeRun | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const save = async () => {
    setBusy("save");
    try {
      const n = await ProjectsService.updateRecipe(project.id, r.id, { name: name.trim() || r.name, definition: { ...r.definition, [definitionKey(r)]: text } });
      onChange(n);
      setEditing(false);
      toast.success("Recipe saved");
    } catch (e) {
      toast.error(errorText(e, "Couldn't save the recipe"));
    } finally {
      setBusy(null);
    }
  };

  const doRun = async () => {
    setBusy("run");
    setRunError(null);
    try {
      setRun(await ProjectsService.runRecipe(project.id, r.id));
    } catch (e) {
      setRun(null);
      setRunError(isMissing(e) ? "Running recipes isn't available on this server yet." : errorText(e, "The run failed"));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("delete");
    try {
      await ProjectsService.removeRecipe(project.id, r.id);
      onDeleted();
    } catch (e) {
      toast.error(errorText(e, "Couldn't delete the recipe"));
      setBusy(null);
    }
  };

  return (
    <Visual
      title={r.name}
      description={[r.category, r.kind === "sql" ? "SQL" : "JSON path", r.origin === "ai" ? "suggested" : r.origin === "user" ? "yours" : null].filter(Boolean).join(" · ")}
      action={
        <span className="flex gap-1">
          <Button size="sm" variant="outline" onClick={doRun} disabled={!!busy}>
            {busy === "run" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Run
          </Button>
          {!editing && <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}
        </span>
      }
    >
      {editing ? (
        <div className="space-y-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Recipe name" maxLength={80} />
          <Textarea value={text} onChange={(e) => setText(e.target.value)} aria-label={r.kind === "sql" ? "SQL" : "JSON path"} className="min-h-[96px] font-mono text-[12px]" spellCheck={false} />
          {r.kind === "sql" && <p className="text-[11px] text-muted-foreground">Read-only SELECT over this project's data; it runs with a time limit.</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={!!busy}>{busy === "save" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Save</Button>
            <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setName(r.name); setText(definitionText(r)); }}>Cancel</Button>
            {confirm ? (
              <span className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep</Button>
                <Button size="sm" className="bg-sys-red text-white hover:bg-sys-red/90" onClick={remove} disabled={!!busy}>Delete recipe</Button>
              </span>
            ) : (
              <Button size="sm" variant="ghost" className="ml-auto text-sys-red hover:text-sys-red" onClick={() => setConfirm(true)}>Delete</Button>
            )}
          </div>
        </div>
      ) : (
        <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded bg-foreground/[0.04] p-2 font-mono text-[11px] text-muted-foreground">{definitionText(r)}</pre>
      )}
      {(run || runError) && (
        <div className="mt-3 border-t border-border/60 pt-3">
          {runError ? <p className="text-[12px] text-sys-red">{runError}</p> : run && <RunResult run={run} />}
        </div>
      )}
    </Visual>
  );
}
