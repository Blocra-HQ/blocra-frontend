/**
 * Where the backend lives: always this site's own `/api` (and `/uploads`).
 *
 * The browser only ever talks to its own origin. In development Vite proxies
 * /api to the backend (BACKEND_PROXY_TARGET, see vite.config.ts); on Vercel a
 * rewrite in vercel.json does. Keeping the API same-site means the session
 * cookie is first-party, HttpOnly and SameSite=Lax, and no token ever sits in
 * localStorage where injected script could read it.
 */

/** Same-origin, so a build is always "configured". Kept for older imports. */
export const BACKEND_CONFIGURED = true;

const origin = typeof window !== "undefined" ? window.location.origin : "";

export const API_CONFIG = {
  /** Base for backend-served paths such as /uploads/... (same origin). */
  baseUrl: "",
  /** Base for API calls: `${apiUrl}/dashboards/stats`. */
  apiUrl: "/api",
  /** The absolute API URL, for display and for the CLI (`blocra init --api`). */
  publicApiUrl: `${origin}/api`,
  timeout: 30000,
  isProduction: import.meta.env.PROD,
  isDevelopment: import.meta.env.DEV,
};

/** `buildApiUrl('dashboards/stats')` → `/api/dashboards/stats`. */
export function buildApiUrl(endpoint: string): string {
  return `${API_CONFIG.apiUrl}/${endpoint.replace(/^\/+/, "")}`;
}

/** Always true: the API is same-origin. Kept for older imports. */
export function isBackendConfigured(): boolean {
  return true;
}

export default API_CONFIG;
