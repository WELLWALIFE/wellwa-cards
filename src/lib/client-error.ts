// A screen that crashed in someone's browser (app/error.tsx, app/global-error.tsx, app/poster/error.tsx) tells the server, so the fault
// can be seen in the server log (app/api/client-error). The rules of what is sent and what is kept are here, pure, and tested in
// client-error.test.mjs. Nothing of this is ever shown to the user.

export type ClientFault = { message: string; digest: string; path: string };

/** One line, no control characters (a made-up report must not be able to write its own lines into the log), cut to `max`. */
export function oneLine(v: unknown, max: number): string {
  return (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** The fault as the browser sends it: what went wrong, the server's own id of it (digest) and the screen's path. Never the
 *  address's query or hash (a link can carry a token). */
export function faultOf(error: unknown, path: string): ClientFault {
  const e = (error ?? {}) as { name?: unknown; message?: unknown; digest?: unknown; stack?: unknown };
  const name = oneLine(e.name, 60), text = oneLine(e.message ?? (typeof error === "string" ? error : ""), 400);
  // The first place of the stack says which file broke; the rest is noise in a built app.
  const at = typeof e.stack === "string" ? oneLine(e.stack.split("\n").find((l) => /^\s*at\s|@/.test(l)) ?? "", 160) : "";
  const message = oneLine([name && !text.startsWith(name) ? `${name}: ${text}` : text || name || "unknown error", at].filter(Boolean).join(" | "), 600);
  return { message, digest: oneLine(e.digest, 80), path: oneLine(String(path || "").split(/[?#]/)[0], 300) };
}

/** What the server keeps of a posted report (`raw` is the body, already cut to 2000 characters). Null when there is nothing to write. */
export function readFault(raw: string): ClientFault | null {
  const text = String(raw ?? "").slice(0, 2000);
  if (!text.trim()) return null;
  let b: Record<string, unknown> | null = null;
  try { const j: unknown = JSON.parse(text); if (j && typeof j === "object" && !Array.isArray(j)) b = j as Record<string, unknown>; } catch { /* not JSON, or cut short: kept as words */ }
  const f: ClientFault = b
    ? { message: oneLine(b.message, 600), digest: oneLine(b.digest, 80), path: oneLine(String(b.path ?? "").split(/[?#]/)[0], 300) }
    : { message: oneLine(text, 600), digest: "", path: "" };
  return f.message || f.digest ? f : null;
}

/** Where "Go to Home" leads from a screen that crashed or was not found: the app's Home from the app's own screens, the site's first
 *  page from a public page (a visitor of a business's website is not sent into the app). */
export function homeFor(path: string): "/poster" | "/" {
  return /^\/(poster|dashboard|cards|settings|leads|ads|analytics|whatsapp|studio|ai|pay)(\/|$)/.test(path || "") ? "/poster" : "/";
}

/** A tab left open across an update asks for files the server no longer has: only loading the page again helps. */
export function needsReload(error: unknown): boolean {
  const e = (error ?? {}) as { name?: unknown; message?: unknown };
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|error loading dynamically|Importing a module script failed/i.test(`${String(e.name ?? "")} ${String(e.message ?? "")}`);
}

const sent = new Set<string>();
/** Tell the server once about a fault (browser only). Never throws, never waits. */
export function reportFault(error: unknown): void {
  try {
    if (typeof window === "undefined") return;
    const f = faultOf(error, window.location.pathname);
    const key = `${f.path}|${f.digest}|${f.message}`;
    if (sent.has(key) || sent.size >= 20) return;
    sent.add(key);
    void fetch("/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f), keepalive: true, cache: "no-store" }).catch(() => undefined);
  } catch { /* reporting must never break the error screen */ }
}

let lastTry = { path: "", at: 0 };
/** "Try again": first the light way (the screen is drawn again); a second tap on the same screen within a minute, or a fault that
 *  only a fresh page cures, loads the page again. With no internet the page is never loaded again (it would show the browser's own
 *  "no internet" page and lose the app). */
export function tryAgain(error: unknown, again: (() => void) | undefined): void {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  const second = lastTry.path === path && Date.now() - lastTry.at < 60_000;
  lastTry = { path, at: Date.now() };
  if (online && (needsReload(error) || second || !again)) { window.location.reload(); return; }
  again?.();
}
