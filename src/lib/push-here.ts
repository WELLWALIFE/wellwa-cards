// Notifications belong to a login, the phone to whoever holds it (28 Dec 2026). The server knows a phone by its token (the Android app) or by
// its browser subscription, and nothing took it off at "Log out": an enquiry with the customer's name went on appearing on the lock screen of a
// phone on which the account was logged out, also when somebody else used the app there from then on.
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { loginNow } from "@/lib/local-reset";
import { endPartnerSession } from "@/lib/logout";

/** Kept by the Android app's bridge once the server has the phone (components/poster/native-bridge.tsx). */
export const APP_TOKEN = "akp-push-token";
/** Whose this browser's subscription is on the server: a login's id, or "-<id>" once that login has logged out here. */
const PUSH_FOR = "shubhora.push-for";
const JSON_BODY = { "content-type": "application/json" };
const get = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const drop = (k: string) => { try { localStorage.removeItem(k); } catch { /* storage off */ } };
const markFor = (who: string) => { try { localStorage.setItem(PUSH_FOR, who); } catch { /* storage off */ } };

/** Tells the server that this browser's notifications are the present login's; throws in the server's words when it could not. */
export async function savePush(sub: PushSubscription): Promise<void> {
  const r = await fetch("/api/push/subscribe", { method: "POST", headers: JSON_BODY, body: JSON.stringify({ subscription: sub.toJSON() }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not turn on notifications.");
  markFor(loginNow());
}
/** The switch was turned off in this browser. */
export const forgetPush = () => drop(PUSH_FOR);

/** Are this browser's notifications the present login's? After its own log out it gets them back without asking; another login's are not its own. */
export async function pushIsMine(sub: PushSubscription): Promise<boolean> {
  const whose = get(PUSH_FOR), me = loginNow();
  if (!whose || !me || whose === me) return true;         // no mark: turned on before this was kept
  if (whose !== `-${me}`) return false;
  try { await savePush(sub); return true; } catch { return false; }
}

/** Takes this phone off the account's notifications. Before the login ends: the server asks who it is. */
async function stopNotificationsHere(): Promise<void> {
  const app = async () => {
    const token = get(APP_TOKEN); if (!token) return;
    const { data } = (await getBrowserSupabase()?.auth.getSession()) ?? { data: { session: null } };
    if (!data.session) return;
    const r = await fetch("/api/poster/devices", { method: "DELETE", headers: { ...JSON_BODY, authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ token }) });
    if (r.ok) drop(APP_TOKEN);
  };
  const web = async () => {
    if (!("serviceWorker" in navigator)) return;
    const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager?.getSubscription();
    const whose = get(PUSH_FOR), me = loginNow();
    if (!sub || (whose && whose !== me)) return;          // none, or another login's
    const r = await fetch("/api/push/subscribe", { method: "DELETE", headers: JSON_BODY, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
    if (!r?.ok) { await sub.unsubscribe(); drop(PUSH_FOR); return; }     // the server could not be told: the browser itself stops taking them
    if (((await r.json().catch(() => ({}))) as { removed?: number }).removed) markFor(`-${me}`);
  };
  await Promise.allSettled([app(), web()]);
}

/** The one way to log out of the app: its notifications on this phone, the Business section's session, then the login itself. The caller opens
 *  /login afterwards. A slow or missing network holds it up for three seconds at most. */
export async function logOutHere(scope: "global" | "local" = "global"): Promise<void> {
  await Promise.all([Promise.race([stopNotificationsHere(), new Promise((r) => setTimeout(r, 3000))]), endPartnerSession()]);
  try { await getBrowserSupabase()?.auth.signOut({ scope }); } catch { /* already out */ }
}
