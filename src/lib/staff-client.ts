"use client";
// A staff login on this phone: a small cookie with the ticks says so before any screen is drawn (proxy.ts keeps the person on their own
// screens; it is only a sign for the screens, the server checks every call by itself), and /api/staff/me brings the rest.
import { useEffect, useState, useSyncExternalStore } from "react";
import { api, forgetApi } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import type { StaffTask } from "@/lib/staff";

export type StaffInfo = { userId: string; ownerId: string; name: string; designation: string; phone: string; tasks: StaffTask[]; mustChange: boolean; business: string; paid: boolean; credits: number };
const COOKIE = "sh_staff";
const subs = new Set<() => void>();
const read = () => { try { return document.cookie.match(/(?:^|; )sh_staff=([^;]*)/)?.[1] ?? ""; } catch { return ""; } };
export function markStaff(tasks: readonly string[] | null) {
  try { document.cookie = tasks ? `${COOKIE}=${tasks.length ? tasks.join(".") : "none"}; path=/; max-age=${400 * 86400}; samesite=lax` : `${COOKIE}=; path=/; max-age=0; samesite=lax`; if (tasks) document.documentElement.dataset.staff = "1"; else delete document.documentElement.dataset.staff; } catch { /* cookies off */ }
  subs.forEach((f) => f());
}
/** The same, read at this moment: for effects. While a page wakes up the hook below still answers what the server drew (false). */
export const isStaffHere = () => read() !== "";
/** Is a staff login open on this phone? (false on the server and for everybody else) */
export function useIsStaff(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => read() !== "", () => false);
}
/** The business a signed-in staff login belongs to; "" for every other account. */
export async function staffOwnerId(): Promise<string> {
  try { const { data } = (await getBrowserSupabase()?.auth.getSession()) ?? { data: { session: null } }; return String((data.session?.user?.app_metadata as { staff_owner?: string } | undefined)?.staff_owner ?? ""); } catch { return ""; }
}

let kept: StaffInfo | null = null, flying: Promise<StaffInfo | "off" | null> | null = null;
/** Who this staff login is. "off" = switched off by the business; null = could not ask (offline). */
export function staffInfo(fresh = false): Promise<StaffInfo | "off" | null> {
  if (kept && !fresh) return Promise.resolve(kept);
  if (!flying) flying = api<StaffInfo>("/api/staff/me", { fresh: true })
    .then((r) => { if (r.ok) { kept = r.data; markStaff(r.data.tasks); return r.data; } return r.status === 401 ? ("off" as const) : null; })
    .catch(() => null).finally(() => { flying = null; });
  return flying;
}
export function useStaffInfo(): StaffInfo | "off" | null {
  const [v, setV] = useState<StaffInfo | "off" | null>(kept);
  useEffect(() => { let on = true; void staffInfo().then((x) => { if (on) setV(x); }); return () => { on = false; }; }, []);
  return v;
}
/** Sign this phone out and leave nothing of the business behind. */
export async function staffLogout() {
  try { await getBrowserSupabase()?.auth.signOut({ scope: "local" }); } catch { /* already out */ }
  forgetStaffHere();
  window.location.replace("/login?staff=1");
}
export function forgetStaffHere() { kept = null; forgetApi(); markStaff(null); try { localStorage.removeItem("akp-crm-ws"); } catch { /* storage off */ } }
