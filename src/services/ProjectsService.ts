// Projects, their data sources, API keys and metric recipes.
// Contract: blocra-full-orbit/WORKPLAN.md ("API contract (Step 4)").
// Every call goes to the same-origin API with the session cookie; the CSRF
// header is added by lib/csrf.ts.
import { apiClient, ApiError } from "@/lib/api";
import { API_CONFIG } from "@/config/api";

export type SourceKind = "stellar_contract" | "stellar_asset" | "rest" | "postgres" | "events" | "file" | "github";

export interface Project {
  id: number;
  name: string;
  description?: string | null;
  logo_url?: string | null;
  github_repo?: string | null;
  created_at: number;
  updated_at: number;
  source_count?: number;
}

export interface Source {
  id: number;
  project_id: number;
  kind: SourceKind;
  name: string;
  config: Record<string, unknown>;
  has_secret?: boolean;
  status?: "new" | "ok" | "error" | string;
  last_error?: string | null;
  last_checked_at?: number | null;
  verified_at?: number | null;
  verified_by?: string | null;
  verify_method?: string | null;
  created_at: number;
}

export type KeyKind = "secret" | "publishable";
export const SCOPES = ["events:write", "metrics:read", "reports:read", "reports:write"] as const;
export type Scope = (typeof SCOPES)[number];
export const READ_SCOPES: Scope[] = ["metrics:read", "reports:read"];

export interface ApiKey {
  id: number;
  name: string;
  kind: KeyKind;
  prefix: string;
  scopes: string[];
  created_at: number;
  expires_at?: number | null;
  revoked_at?: number | null;
  last_used_at?: number | null;
}

export interface Recipe {
  id: number;
  source_id?: number | null;
  name: string;
  category?: string | null;
  kind: "sql" | "jsonpath" | string;
  definition: Record<string, unknown>;
  origin?: "ai" | "user" | string;
  created_at?: number;
  updated_at?: number;
}

export interface ColumnStats {
  name: string;
  type?: string;
  stats?: Record<string, unknown>;
  [k: string]: unknown;
}

export interface RecipeRun {
  value?: unknown;
  series?: { x?: string | number; label?: string; y?: number; value?: number }[];
  sql_or_path?: string;
}

/**
 * True when the server answered "no such route" (feature not deployed yet).
 * An unknown route comes back as a bare 404 with no JSON message; a real
 * "this project or source doesn't exist" carries the backend's message, so
 * it is reported as not found rather than as a missing feature.
 */
export function isMissing(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  if (err.status === 405 || err.status === 501) return true;
  return err.status === 404 && err.message === "HTTP 404";
}

export function errorText(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof ApiError && err.status === 503) return err.message || "This server is not set up for this yet.";
  return err instanceof Error && err.message ? err.message : fallback;
}

const patch = <T>(path: string, body: unknown) =>
  apiClient.request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
const del = <T>(path: string) => apiClient.request<T>(path, { method: "DELETE" });

/** Keys may arrive as a space-separated string or a list. */
function normaliseKey(k: ApiKey & { scopes: string[] | string }): ApiKey {
  return { ...k, scopes: Array.isArray(k.scopes) ? k.scopes : String(k.scopes || "").split(/\s+/).filter(Boolean) };
}

function normaliseSource(s: Source & { config: unknown }): Source {
  let config = s.config;
  if (typeof config === "string") {
    try {
      config = JSON.parse(config);
    } catch {
      config = {};
    }
  }
  return { ...s, config: (config as Record<string, unknown>) ?? {} };
}

function normaliseRecipe(r: Recipe & { definition: unknown }): Recipe {
  let d = r.definition;
  if (typeof d === "string") {
    try {
      d = JSON.parse(d);
    } catch {
      d = { text: d };
    }
  }
  return { ...r, definition: (d as Record<string, unknown>) ?? {} };
}

export const ProjectsService = {
  async list(): Promise<Project[]> {
    const r = await apiClient.get<{ projects: Project[] }>("/projects");
    return r.projects ?? [];
  },
  async get(id: number): Promise<Project> {
    const r = await apiClient.get<{ project: Project }>(`/projects/${id}`);
    return r.project;
  },
  async create(body: { name: string; description?: string; logo_url?: string; github_repo?: string }): Promise<Project> {
    const r = await apiClient.post<{ project: Project }>("/projects", body);
    return r.project;
  },
  async update(id: number, body: Partial<Pick<Project, "name" | "description" | "logo_url" | "github_repo">>): Promise<Project> {
    const r = await patch<{ project: Project }>(`/projects/${id}`, body);
    return r.project;
  },
  remove: (id: number) => del(`/projects/${id}`),

  // Sources
  async sources(id: number): Promise<Source[]> {
    const r = await apiClient.get<{ sources: Source[] }>(`/projects/${id}/sources`);
    return (r.sources ?? []).map(normaliseSource);
  },
  async addSource(id: number, body: { kind: SourceKind; name: string; config: Record<string, unknown>; secret?: Record<string, string> }): Promise<Source> {
    const r = await apiClient.post<{ source: Source }>(`/projects/${id}/sources`, body);
    return normaliseSource(r.source);
  },
  removeSource: (id: number, sid: number) => del(`/projects/${id}/sources/${sid}`),
  testSource: (id: number, sid: number) => apiClient.post<{ ok: boolean; detail?: unknown }>(`/projects/${id}/sources/${sid}/test`),
  async schema(id: number, sid: number): Promise<ColumnStats[]> {
    const r = await apiClient.get<{ columns?: ColumnStats[]; schema?: { columns?: ColumnStats[] } }>(`/projects/${id}/sources/${sid}/schema`);
    return r.columns ?? r.schema?.columns ?? [];
  },
  async upload(id: number, sid: number, file: File): Promise<{ rows?: number; filename?: string; message?: string }> {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_CONFIG.apiUrl}/projects/${id}/sources/${sid}/upload`, { method: "POST", body: form, credentials: "same-origin" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(body.message || `HTTP ${res.status}`, res.status);
    return body;
  },
  verifyChallenge: (id: number, sid: number) =>
    apiClient.post<{ account?: string; message?: string; challenge_id?: string; verified?: boolean; source?: Source }>(`/projects/${id}/sources/${sid}/verify/challenge`),
  async verify(id: number, sid: number, body: { challenge_id?: string; signature?: string }): Promise<Source | undefined> {
    const r = await apiClient.post<{ source?: Source }>(`/projects/${id}/sources/${sid}/verify`, body);
    return r.source ? normaliseSource(r.source) : undefined;
  },

  // API keys
  async keys(id: number): Promise<ApiKey[]> {
    const r = await apiClient.get<{ keys: (ApiKey & { scopes: string[] | string })[] }>(`/projects/${id}/keys`);
    return (r.keys ?? []).map(normaliseKey);
  },
  async createKey(id: number, body: { name: string; kind: KeyKind; scopes: Scope[]; expires_in_days?: number }): Promise<{ key: ApiKey; token: string }> {
    const r = await apiClient.post<{ key: ApiKey & { scopes: string[] | string }; token: string }>(`/projects/${id}/keys`, body);
    return { key: normaliseKey(r.key), token: r.token };
  },
  revokeKey: (id: number, kid: number) => del(`/projects/${id}/keys/${kid}`),

  // Recipes and profiling
  async recipes(id: number): Promise<Recipe[]> {
    const r = await apiClient.get<{ recipes: Recipe[] }>(`/projects/${id}/recipes`);
    return (r.recipes ?? []).map(normaliseRecipe);
  },
  async profile(id: number, sid: number): Promise<{ recipes: Recipe[]; method?: string; note?: string }> {
    const r = await apiClient.post<{ recipes?: Recipe[]; proposals?: Recipe[]; method?: string; note?: string }>(`/projects/${id}/sources/${sid}/profile`);
    return { recipes: (r.recipes ?? r.proposals ?? []).map(normaliseRecipe), method: r.method, note: r.note };
  },
  async saveRecipe(id: number, body: Omit<Recipe, "id">): Promise<Recipe> {
    const r = await apiClient.post<{ recipe: Recipe }>(`/projects/${id}/recipes`, body);
    return normaliseRecipe(r.recipe);
  },
  async updateRecipe(id: number, rid: number, body: Partial<Recipe>): Promise<Recipe> {
    const r = await patch<{ recipe: Recipe }>(`/projects/${id}/recipes/${rid}`, body);
    return normaliseRecipe(r.recipe);
  },
  removeRecipe: (id: number, rid: number) => del(`/projects/${id}/recipes/${rid}`),
  runRecipe: (id: number, rid: number) => apiClient.post<RecipeRun>(`/projects/${id}/recipes/${rid}/run`),
};

export const KIND_LABEL: Record<SourceKind, string> = {
  stellar_contract: "Smart contract",
  stellar_asset: "Asset",
  rest: "REST API",
  postgres: "Postgres database",
  events: "Events from your app",
  file: "File (CSV or JSON)",
  github: "GitHub repository",
};

export function fmtTime(ts?: number | null): string {
  if (!ts) return "–";
  return new Date(ts * 1000).toLocaleString([], { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
