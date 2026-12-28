// "Please log in" from the server while this browser holds a login (28 Dec 2026). Either its key has just run out: a new one is fetched and the
// request goes once more. Or the login was ended on another phone ("Log out", a new password): the browser learns of that only when its key runs
// out, and for up to an hour every screen failed with a line of its own ("Could not save", an endless wheel). The app says it now, with the way
// back in (components/poster/offline-bar.tsx); what stands typed on the screen stays there. A staff login that asks for something it has no right
// to gets the same answer from the server: its login is fine, so nothing is said, and it is not asked about again for a while.
export const LOGGED_OUT_EVENT = "shubhora:logged-out";
const REST_MS = 10 * 60_000;

/** Is this 401 about the login itself? A wrong password and the panels' "unauthorized" are 401 too: those are never sent a second time. */
export const asksForLogin = (error: unknown) => typeof error === "string" && /^(please log in( first)?|sign in required|not signed in|login needed)\.?$/i.test(error.trim());

type Auth = {
  refreshSession(): Promise<{ data: { session: { access_token: string } | null }; error: { status?: number } | null }>;
  signOut(o: { scope: "local" }): Promise<unknown>;
};
let asked = -REST_MS, flying: Promise<string> | null = null;

/** The key to try once more with, "" = there is none. All requests that fail together share one question. */
export function newKey(auth: Auth | undefined, used: string, now: number = Date.now()): Promise<string> {
  if (flying) return flying;
  if (!auth || now - asked < REST_MS) return Promise.resolve("");
  asked = now;
  flying = auth.refreshSession().then(async ({ data, error }) => {
    const key = data.session?.access_token ?? "";
    if (key) return key === used ? "" : key;
    // Only a plain "no" of the auth server means that the login is over. No network, a limit (429) or a fault there (5xx) says nothing about it.
    if (![400, 401, 403].includes(error?.status ?? 0)) return "";
    // The browser would keep the dead key until its hour is over, and the login page would send the person straight back here with it.
    await auth.signOut({ scope: "local" }).catch(() => undefined);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(LOGGED_OUT_EVENT));
    return "";
  }).catch(() => "").finally(() => { flying = null; });
  return flying;
}
