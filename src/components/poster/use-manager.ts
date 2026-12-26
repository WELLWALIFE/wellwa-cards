"use client";
// The AI Manager's records and the saving of a change, for its two pages: the work and the team (/poster/manager/desk) and the set-up
// (/poster/manager/setup). Server: /api/manager (src/lib/ai-manager.ts).
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import type { MgrCheckin, MgrDept, MgrDue, MgrDuty, MgrLeave, MgrMetric, MgrMoney, MgrPerson, MgrRole, MgrSelf, MgrSettings, MgrStock, MgrStockMove, MgrTask, MgrUnit } from "@/lib/ai-manager";
import type { AttRow, CrmRow, NumRow, PayRow } from "@/lib/ai-manager-calc";

export type Data = { round9: boolean; missing: boolean; settings: MgrSettings; units: MgrUnit[]; people: MgrPerson[]; tasks: MgrTask[]; checkins: MgrCheckin[]; reports: { day: string; text: string; sent: boolean }[]; alerts: { id: string; text: string; created_at: string }[]; money: MgrMoney[]; dues: MgrDue[]; round2: boolean; depts: MgrDept[]; roles: MgrRole[]; duties: MgrDuty[]; round3: boolean; att: AttRow[]; pay: PayRow[]; weekCheckins: { person_id: string; day: string; answered_at: string | null }[]; round4: boolean; metrics: MgrMetric[]; numbers: NumRow[]; round5: boolean; stock: MgrStock[]; moves: MgrStockMove[]; leaves: MgrLeave[]; round6: boolean; self: MgrSelf[]; round7: boolean; round8?: boolean; crm: CrmRow[]; crmFree: number };

export function useManager(here: string) {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Data | null>(null);
  const [st, setSt] = useState<MgrSettings | null>(null);
  const [now, setNow] = useState(0);   // the time of the last load: "late" is worked out from it (render stays pure)
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await api<Data>("/api/manager", { fresh: true });
    if (r.ok) { setD(r.data); setSt(r.data.settings); setNow(Date.now()); }
  }, []);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${here}`); return; } await load(); })(); }, [router, load, here]);

  async function act(action: string, json: Record<string, unknown>, done?: string) {
    setBusy(action); setErr(""); setMsg("");
    const r = await api<{ ok?: boolean; error?: string; sent?: boolean; made?: number; sentCount?: number; teams?: number; duties?: number; metrics?: number; tech?: string; waiting?: number; empty?: string[]; stats?: Record<string, number | boolean> }>("/api/manager", { method: "POST", json: { action, ...json } });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || T("Could not save. Try again.", "Save नहीं हुआ, फिर से करें।")); return false; }
    if (action === "task_add" && (r.data.made ?? 0) > 1) setMsg(T(`${r.data.made} pieces of work given, ${r.data.sentCount ?? 0} sent on WhatsApp.`, `${r.data.made} काम दिए, ${r.data.sentCount ?? 0} WhatsApp पर भेजे।`) + (r.data.empty?.length ? T(` No one in: ${r.data.empty.join(", ")}.`, ` इनमें कोई आदमी नहीं: ${r.data.empty.join(", ")}।`) : ""));
    else if (action === "task_add") setMsg(r.data.sent ? T("Sent to them on WhatsApp.", "WhatsApp पर भेज दिया।") : T("Saved. It goes on WhatsApp as soon as your WhatsApp is linked.", "Save हो गया। WhatsApp जुड़ते ही भेज दिया जाएगा।"));
    else if (action === "checkin_now") setMsg(T(`Asked ${r.data.stats?.asked ?? 0} people.`, `${r.data.stats?.asked ?? 0} लोगों से पूछ लिया।`));
    else if (action === "complaint_add") setMsg(r.data.sent ? T("Complaint given on WhatsApp.", "शिकायत WhatsApp पर दे दी।") : T("Saved. It goes on WhatsApp as soon as your WhatsApp is linked.", "Save हो गई। WhatsApp जुड़ते ही भेज दी जाएगी।"));
    else if (action === "job_add" && !r.data.tech) setMsg(T("Saved. No technician in this city yet: the job waits, and goes out as soon as you add one.", "Save हो गया। इस शहर में अभी technician नहीं है: जोड़ते ही काम उसे चला जाएगा।"));
    else if (action === "job_add") setMsg(r.data.sent ? T(`Sent to ${r.data.tech} on WhatsApp.`, `${r.data.tech} को WhatsApp पर भेज दिया।`) : T(`Given to ${r.data.tech}. It goes on WhatsApp as soon as your WhatsApp is linked.`, `${r.data.tech} को दे दिया। WhatsApp जुड़ते ही भेज दिया जाएगा।`));
    else if (action === "job_give") setMsg(T(`Given to ${r.data.tech}.`, `${r.data.tech} को दे दिया।`));
    else if ((action === "person_add" || action === "person_edit") && r.data.waiting) setMsg(T(`Saved. ${r.data.waiting} waiting jobs given.`, `Save हो गया। रुके हुए ${r.data.waiting} काम दे दिए।`));
    else if (action === "kit_apply") setMsg(T(`Ready: ${r.data.teams} teams, ${r.data.duties} fixed works, ${r.data.metrics} numbers. Now add your people below and tick their team.`, `तैयार: ${r.data.teams} टीम, ${r.data.duties} तय काम, ${r.data.metrics} अंक। अब नीचे अपने लोग जोड़ें और उनकी टीम चुनें।`));
    else if (action === "report_now") setMsg(T("Report sent to you.", "Report आपको भेज दी।"));
    else if (done) setMsg(done);
    await load();
    return true;
  }

  return { d, st, setSt, now, busy, msg, setMsg, err, setErr, load, act };
}
