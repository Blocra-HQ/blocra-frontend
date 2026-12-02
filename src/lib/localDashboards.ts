// Dashboards saved in this browser, for people who aren't signed in (or
// don't want to save to their account). Same shape as the JSON export.
import { parseDashboardFile, type DashboardFile } from './dashboardFile';

const KEY = 'blocra_local_dashboards';

export interface LocalDashboard {
  id: string;
  updated_at: string;
  file: DashboardFile;
}

export function listLocalDashboards(): LocalDashboard[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((d) => d && typeof d.id === 'string' && d.file && Array.isArray(d.file.widgets))
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  } catch {
    return [];
  }
}

export function getLocalDashboard(id: string) {
  const found = listLocalDashboards().find((d) => d.id === id);
  return found ? { ...found, parsed: parseDashboardFile(JSON.stringify(found.file)) } : null;
}

/** Saves (or replaces) a dashboard and returns its id. */
export function saveLocalDashboard(file: DashboardFile, id?: string | null): string {
  const list = listLocalDashboards();
  const newId = id || `local-${Date.now().toString(36)}`;
  const entry: LocalDashboard = { id: newId, updated_at: new Date().toISOString(), file };
  localStorage.setItem(KEY, JSON.stringify([entry, ...list.filter((d) => d.id !== newId)]));
  return newId;
}

export function deleteLocalDashboard(id: string) {
  localStorage.setItem(KEY, JSON.stringify(listLocalDashboards().filter((d) => d.id !== id)));
}
