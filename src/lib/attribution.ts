/**
 * First-touch attribution: where a visitor first came from, kept in this
 * browser until they sign up, then sent once with the sign-in start so the
 * backend stores it on the new account (admin → "Where sign-ups come from").
 *
 * Only the referring site's origin is kept (no path or query, which can hold
 * personal data), plus utm_source/medium/campaign and the first page path.
 */
const KEY = "blocra_first_touch";

interface FirstTouch {
  ref?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  landing?: string;
}

const clip = (v: string | null | undefined) => (v ? v.slice(0, 200) : undefined);

/** Call once at start-up; keeps the first visit's values. */
export function captureAttribution(): void {
  try {
    if (localStorage.getItem(KEY)) return;
    const url = new URL(window.location.href);
    let ref: string | undefined;
    if (document.referrer) {
      const r = new URL(document.referrer);
      if (r.origin !== window.location.origin) ref = r.origin;
    }
    const touch: FirstTouch = {
      ref: clip(ref),
      utm_source: clip(url.searchParams.get("utm_source")),
      utm_medium: clip(url.searchParams.get("utm_medium")),
      utm_campaign: clip(url.searchParams.get("utm_campaign")),
      landing: clip(url.pathname),
    };
    localStorage.setItem(KEY, JSON.stringify(touch));
  } catch {
    // Storage blocked or a malformed referrer: no attribution, no harm.
  }
}

/** The stored first touch as query parameters for /api/auth/{p}/start. */
export function attributionParams(): Record<string, string> {
  try {
    const touch = JSON.parse(localStorage.getItem(KEY) || "{}") as FirstTouch;
    return Object.fromEntries(Object.entries(touch).filter(([, v]) => typeof v === "string" && v)) as Record<string, string>;
  } catch {
    return {};
  }
}
