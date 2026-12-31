"use client";
// Where the account's set-up stands, read one way for every screen that shows it (owner, 27 Dec 2026: "Set-up on Home too"): the
// Set-up page, the small line in Home's set-up box and the one on Settings. It only reads: the records from /api/setup/state and what this
// phone can tell by itself. The thinking is lib/setup-all.ts, so "12 of 40" is the same number everywhere. Two things are kept from here,
// both on the owner's own tap (30 Dec 2026): a detail typed on the page (fill) and "Not now" (putAside), through /api/setup/fill.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { usePlan } from "@/lib/plan";
import { useIsStaff } from "@/lib/staff-client";
import { usePush } from "@/components/push-toggle";
import { NO_FACTS, NO_SERVER_FACTS, setupView, withSkip, type GroupKey, type ServerFacts, type SetupFacts, type SetupKey, type Who } from "@/lib/setup-all";
import { websiteFollows } from "@/lib/setup-fill-client";
import type { BizField } from "@/lib/gm-tell-calc";

type Phone = Pick<SetupFacts, "business" | "logo" | "mobile" | "wa" | "aiOn" | "who">;
const NO_PHONE: Phone = { business: null, logo: null, mobile: null, wa: null, aiOn: null, who: null };

/** What this phone can tell by itself, each part on its own: a part that fails stays "could not check". */
async function readPhone(owner: boolean, fresh: boolean): Promise<Phone> {
  const sb = getBrowserSupabase();
  const [user, profiles, wa, who] = await Promise.all([
    sb ? sb.auth.getUser().then((r) => r.data.user, () => null) : Promise.resolve(null),
    owner ? api<{ profiles?: { phone?: string; logo_url?: string | null; is_default?: boolean }[] }>("/api/poster/profiles").catch(() => null) : Promise.resolve(null),
    owner ? (async (): Promise<{ wa: Phone["wa"]; aiOn: boolean | null }> => {
      const s = await api<{ state?: string; linkBroken?: boolean }>("/api/wa/status", { fresh }).catch(() => null);
      if (!s) return { wa: null, aiOn: null };
      if (s.status === 402) return { wa: { linked: false, broken: false }, aiOn: null };
      if (!s.ok) return { wa: null, aiOn: null };
      const linked = s.data?.state === "connected";
      const cfg = linked ? await api<{ enabled?: boolean }>("/api/wa/config", { fresh }).catch(() => null) : null;
      return { wa: { linked, broken: linked && s.data?.linkBroken === true }, aiOn: cfg?.ok ? cfg.data?.enabled === true : null };
    })() : Promise.resolve({ wa: null, aiOn: null }),
    // "Who answers customers" has its own record; where it does not answer yet, the AI's own switch above tells.
    owner ? api<{ mode?: string }>("/api/wa/who-answers", { fresh }).then((r) => (r.ok && (r.data?.mode === "ai" || r.data?.mode === "me" || r.data?.mode === "ai_then_me") ? (r.data.mode as Who) : null), () => null) : Promise.resolve(null),
  ]);
  const meta = (user?.user_metadata ?? {}) as { business?: { name?: string; category?: string; trade?: string } };
  const list = profiles?.ok ? profiles.data?.profiles ?? [] : null;
  const prof = list?.find((p) => p.is_default) ?? list?.[0];
  const loginMobile = !!user?.phone || !!user?.email?.includes("@phone.");
  return {
    business: user ? { name: !!meta.business?.name?.trim(), kind: !!(meta.business?.category || meta.business?.trade) } : null,
    logo: list ? !!prof?.logo_url : null,
    mobile: user && (loginMobile || list) ? loginMobile || !!prof?.phone : null,
    wa: wa.wa, aiOn: wa.aiOn, who,
  };
}

/** skip: do not read yet. fresh: ask the server again even when the answer is a few seconds old (the Set-up page itself).
 *  later: wait this long first, so a screen's own work (Home's poster) is not held up by it. */
export function useSetup({ skip = false, fresh = false, later = 0, watch = false }: { skip?: boolean; fresh?: boolean; later?: number; /** read again when the owner comes back to this screen, or closes the AI Manager over it */ watch?: boolean } = {}) {
  const staff = useIsStaff();
  const plan = usePlan();
  const push = usePush();
  const [server, setServer] = useState<ServerFacts | null>(null);
  const [phone, setPhone] = useState<Phone | null>(null);
  const [failed, setFailed] = useState(false);
  /** The account is younger than thirty days: Home shows it the next step as a card, not only as a line. */
  const [isNew, setNew] = useState(false);
  const last = useRef(0);

  const load = useCallback(async () => {
    setFailed(false); last.current = Date.now();
    const [s, p] = await Promise.all([
      staff ? Promise.resolve(null) : api<{ facts?: ServerFacts }>("/api/setup/state", { fresh }).catch(() => null),
      readPhone(!staff, fresh).catch(() => NO_PHONE),
    ]);
    if (!staff && !s?.ok) setFailed(true);
    setServer(s?.ok && s.data?.facts ? s.data.facts : NO_SERVER_FACTS);
    setPhone(p);
    const made = Date.parse(s?.ok ? s.data?.facts?.since ?? "" : "");
    setNew(Number.isFinite(made) && Date.now() - made < 30 * 86400_000);
  }, [staff, fresh]);
  useEffect(() => {
    if (skip) return;
    const t = setTimeout(() => void load(), later);
    return () => clearTimeout(t);
  }, [skip, later, load]);

  useEffect(() => {
    if (skip || !watch) return;
    const wait = fresh ? 3000 : 60_000;     // the page itself soon, Home once a minute at most
    const again = () => { if (last.current && document.visibilityState === "visible" && Date.now() - last.current > wait) void load(); };
    const told = () => { if (last.current) void load(); };
    window.addEventListener("gm-tell-closed", told); window.addEventListener("focus", again); window.addEventListener("pageshow", again);
    return () => { window.removeEventListener("gm-tell-closed", told); window.removeEventListener("focus", again); window.removeEventListener("pageshow", again); };
  }, [skip, watch, fresh, load]);

  const facts: SetupFacts = useMemo(() => ({
    ...NO_FACTS, ...(server ?? {}), ...(phone ?? {}),
    aiPlan: plan.loading ? null : plan.plan !== "free" || !!plan.services.wa_ai,
    postsPlan: plan.loading ? null : plan.plan !== "free" || !!plan.services.posters,
    push: push.state === "on" ? "on" : push.state === "off" ? "off" : push.state === "blocked" ? "blocked" : push.state === "loading" ? null : "unsupported",
  }), [server, phone, plan.loading, plan.plan, plan.services, push.state]);
  const view = useMemo(() => setupView(facts, { staff }), [facts, staff]);

  /** Keeps one typed detail; the website follows. Answers with what went wrong ("" = kept), and whether the website could not follow. */
  const fill = useCallback(async (field: BizField, value: string): Promise<{ error: { en: string; hi: string } | null; site: boolean }> => {
    const r = await api<{ value?: string; was?: string; error?: string; hi?: string }>("/api/setup/fill", { method: "POST", json: { field, value } }).catch(() => null);
    if (!r?.ok || typeof r.data.value !== "string") return { error: { en: r?.data?.error || "No answer came. Check your internet and try again.", hi: r?.data?.hi || "जवाब नहीं आया। Internet देखकर फिर से कोशिश करें।" }, site: true };
    const now = r.data.value, was = r.data.was ?? "";
    let site = true;
    if (now !== was) try { await websiteFollows({ field, value: now, was }); } catch { site = false; }
    setServer((s) => (s ? { ...s, values: { ...(s.values ?? {}), [field]: now } } : s));
    return { error: null, site };
  }, []);
  /** "Not now", or take it up again. Shown at once; put back when it could not be kept. */
  const putAside = useCallback(async (keys: SetupKey[], on: boolean): Promise<boolean> => {
    let had: SetupKey[] | null = null;
    setServer((s) => { if (!s) return s; had = s.skip; return { ...s, skip: withSkip(s.skip ?? [], keys, on) }; });
    const r = await api<{ skip?: SetupKey[] }>("/api/setup/fill", { method: "POST", json: { skip: keys, on } }).catch(() => null);
    const ok = !!r?.ok && Array.isArray(r.data.skip);
    setServer((s) => (s ? { ...s, skip: ok ? r!.data.skip! : had } : s));
    return ok;
  }, []);
  /** "What do you need?": the picked parts stay, the others are put aside. false = not kept, nothing changed. */
  const pickNeed = useCallback(async (need: GroupKey[]): Promise<boolean> => {
    const r = await api<{ skip?: SetupKey[]; need?: GroupKey[] }>("/api/setup/fill", { method: "POST", json: { need } }).catch(() => null);
    const ok = !!r?.ok && Array.isArray(r.data.skip) && Array.isArray(r.data.need);
    if (ok) setServer((s) => (s ? { ...s, skip: r!.data.skip!, need: r!.data.need! } : s));
    return ok;
  }, []);
  return { staff, push, server, setServer, failed, isNew, ready: !!server && !!phone, view, load, fill, putAside, pickNeed };
}
export type SetupData = ReturnType<typeof useSetup>;
