// The "No internet" bar of the app shell (components/poster/offline-bar.tsx): its rules, pure, tested in net-status.test.mjs.
// lib/poster-client.ts api() sends OFFLINE_EVENT when a request never reached the server.

export const OFFLINE_EVENT = "shubhora:offline";

/** A request the caller itself stopped (init.signal: a search typed over, a screen left) is not a network failure. */
export function isCallerAbort(e: unknown, signal?: AbortSignal | null): boolean {
  const name = (e as { name?: unknown } | null)?.name;
  return !!signal?.aborted || name === "AbortError" || name === "TimeoutError";
}

/** ok = nothing shown · down = "No internet" · back = "Back online" with Reload, for a few seconds. */
export type NetState = "ok" | "down" | "back";
/** unreachable: the browser says it is offline, or a request failed and the check after it failed too.
 *  reached: the server answered again. shown: "Back online" has been on screen long enough. */
export type NetEvent = "unreachable" | "reached" | "shown";

export function nextNet(state: NetState, ev: NetEvent): NetState {
  if (ev === "unreachable") return "down";
  if (ev === "reached") return state === "down" ? "back" : state;   // never "Back online" to someone who was never told they were off
  return state === "back" ? "ok" : state;
}

/** How long to wait before asking the server again while the bar shows: quick at first, then every 15 seconds. */
export function probeDelay(tries: number): number {
  return tries < 3 ? 4_000 : tries < 8 ? 8_000 : 15_000;
}

/** Screens with their own "no internet" strip that keeps working without a network (Bills home and New bill,
 *  components/mobile/offline-bar.tsx): the shell's bar stays away there, so two notices never say different things. */
export function ownOfflineStrip(path: string): boolean {
  return /^\/poster\/mobile(\/bill)?\/?$/.test(path || "");
}

export const BACK_ONLINE_MS = 4_000;
