"use client";
// The account's own plan dates in the app (GET /api/plan/status), asked once and shared by every screen until a payment changes them.
import { useEffect, useState } from "react";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import type { PlanStatus } from "@/lib/plan-status";

const KEEP = 10 * 60_000;
let kept: { at: number; uid: string; p: Promise<PlanStatus | null> } | null = null;
const CHANGED = "shubhora:plan-changed";
/** After a payment: ask again, on every screen that shows a plan. */
export function planChanged() { kept = null; if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED)); }

async function read(): Promise<PlanStatus | null> {
  const uid = (await getBrowserSupabase()?.auth.getSession())?.data.session?.user.id;
  if (!uid) return null;
  if (!kept || kept.uid !== uid || Date.now() - kept.at > KEEP) {
    const p = api<{ status?: PlanStatus }>("/api/plan/status").then((r) => (r.ok ? r.data.status ?? null : null)).catch(() => null);
    const mine = { at: Date.now(), uid, p }; kept = mine;
    void p.then((s) => { if (!s && kept === mine) kept = null; });   // a failed answer is not kept
  }
  return kept.p;
}
/** null while it loads, when nobody is logged in, and when it could not be read: nothing is claimed about the plan then. */
export function usePlanStatus(refreshOn?: string): PlanStatus | null {
  const [s, setS] = useState<PlanStatus | null>(null);
  useEffect(() => {
    let on = true;
    const go = () => { void read().then((x) => { if (on) setS(x); }); };
    go(); window.addEventListener(CHANGED, go);
    return () => { on = false; window.removeEventListener(CHANGED, go); };
  }, [refreshOn]);
  return s;
}
