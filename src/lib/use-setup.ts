"use client";
// Where the account's set-up stands, read one way for every screen that shows it (owner, 27 Dec 2026: "Set-up on Home too"): the
// Set-up page, the small line in Home's set-up box and the one on Settings. It only reads: the records from /api/setup/state and what this
// phone can tell by itself. The thinking is lib/setup-all.ts, so "9 of 10" is the same number everywhere.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { usePlan } from "@/lib/plan";
import { useIsStaff } from "@/lib/staff-client";
import { usePush } from "@/components/push-toggle";
import { NO_FACTS, NO_SERVER_FACTS, setupView, type ServerFacts, type SetupFacts, type Who } from "@/lib/setup-all";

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
export function useSetup({ skip = false, fresh = false, later = 0 }: { skip?: boolean; fresh?: boolean; later?: number } = {}) {
  const staff = useIsStaff();
  const plan = usePlan();
  const push = usePush();
  const [server, setServer] = useState<ServerFacts | null>(null);
  const [phone, setPhone] = useState<Phone | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const [s, p] = await Promise.all([
      staff ? Promise.resolve(null) : api<{ facts?: ServerFacts }>("/api/setup/state", { fresh }).catch(() => null),
      readPhone(!staff, fresh).catch(() => NO_PHONE),
    ]);
    if (!staff && !s?.ok) setFailed(true);
    setServer(s?.ok && s.data?.facts ? s.data.facts : NO_SERVER_FACTS);
    setPhone(p);
  }, [staff, fresh]);
  useEffect(() => {
    if (skip) return;
    const t = setTimeout(() => void load(), later);
    return () => clearTimeout(t);
  }, [skip, later, load]);

  const facts: SetupFacts = useMemo(() => ({
    ...NO_FACTS, ...(server ?? {}), ...(phone ?? {}),
    aiPlan: plan.loading ? null : plan.plan !== "free" || !!plan.services.wa_ai,
    postsPlan: plan.loading ? null : plan.plan !== "free" || !!plan.services.posters,
    push: push.state === "on" ? "on" : push.state === "off" ? "off" : push.state === "blocked" ? "blocked" : push.state === "loading" ? null : "unsupported",
  }), [server, phone, plan.loading, plan.plan, plan.services, push.state]);
  const view = useMemo(() => setupView(facts, { staff }), [facts, staff]);
  return { staff, push, server, setServer, failed, ready: !!server && !!phone, view, load };
}
export type SetupData = ReturnType<typeof useSetup>;
