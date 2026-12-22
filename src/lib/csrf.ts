/**
 * CSRF protection for the session cookie.
 *
 * The backend refuses POST, PUT, PATCH and DELETE from a signed-in browser
 * unless the request carries `X-CSRF-Token` equal to the session's token,
 * which it hands out in the readable `blocra_csrf` cookie. A page on another
 * site can make the browser send cookies but can't read this one, so it
 * can't forge the header.
 *
 * `installCsrfFetch()` wraps `window.fetch` once at start-up so every
 * same-origin unsafe request gets the header, whichever component sends it.
 * Cross-origin requests are left untouched, so the token never leaves.
 */

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function csrfToken(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)blocra_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

function sameOrigin(url: string): boolean {
  try {
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

let installed = false;

export function installCsrfFetch(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const token = csrfToken();
    if (token && UNSAFE.has(method) && sameOrigin(url)) {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (!headers.has("X-CSRF-Token")) headers.set("X-CSRF-Token", token);
      return original(input, { ...init, headers, credentials: init?.credentials ?? "same-origin" });
    }
    return original(input, init);
  };
}
