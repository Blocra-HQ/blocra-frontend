// How times and large numbers are shown, set from the user's preferences
// (PreferencesContext) and read by the formatting helpers.

let utc = false;
let compact = false;

export function setDisplaySettings(s: { utc: boolean; compact: boolean }) {
  utc = s.utc;
  compact = s.compact;
}

/** Options for toLocale*String: UTC when the user prefers it, else the browser's zone. */
export function timeZoneOptions(): { timeZone?: string } {
  return utc ? { timeZone: "UTC" } : {};
}

export function compactNumbers(): boolean {
  return compact;
}

/** "14:03:22" in the preferred zone, with " UTC" appended when that is UTC. */
export function clockTime(unix: number, seconds = true): string {
  const t = new Date(unix * 1000).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
    ...timeZoneOptions(),
  });
  return utc ? `${t} UTC` : t;
}
