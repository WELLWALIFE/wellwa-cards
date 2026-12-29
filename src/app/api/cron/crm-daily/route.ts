// CRM Pro automations that run on the clock (docs/crm-pro.md 3.13). deploy.sh writes two cron lines → scripts/crm-daily.sh:
//   ?job=morning  (09:00 IST)  birthday / anniversary wishes to customers (owner_prefs.crm.birthday_wish), and the
//                              "going cold" nudge to the owner (stale_days with no activity, open stages)
//   ?job=evening  (20:00 IST)  the owner's daily summary (owner_prefs.crm.daily_summary): calls made / connected,
//                              leads added, won, and tomorrow's due list
//   curl -H "x-cron-key: $CRON_KEY" "http://127.0.0.1:3001/api/cron/crm-daily?job=evening"
// Everything goes once per owner per day (notification_log ref) and only from the owner's own linked WhatsApp.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { serviceConfigured } from "@/lib/admin-guard";
import { notify } from "@/lib/notify";
import { businessOf, cardOf, hindiCard, sendCustomer, stopAllOn } from "@/lib/customer-send";
import { istToday } from "@/lib/bookings";
import { DEFAULT_PREFS, type CrmPrefs } from "@/lib/crm-pro";
import { watched } from "@/lib/job-runs";
import { speedCheck, waitingWords } from "@/lib/crm-ahead";

export const maxDuration = 285;

/** ?job=speed, every 10 minutes: new leads of the last day that nobody has answered after the owner's minutes (owner_prefs.crm.speed_minutes,
 *  0 = off) → one push to the person they are assigned to, else the owner, once per lead; and first_response_at is written for the answered
 *  ones (migration 0154; without the column the write fails quietly and the nudge still goes). */
async function speedJob(): Promise<Record<string, number>> {
  const owners = list(await restAsService<{ owner_id: string; crm: Partial<CrmPrefs> | null }[]>("owner_prefs?select=owner_id,crm&limit=5000")).map((o) => ({ id: o.owner_id, minutes: Math.max(0, Number(o.crm?.speed_minutes) || 0) })).filter((o) => o.minutes > 0);
  const out: Record<string, number> = { owners: owners.length, answered: 0, nudged: 0 };
  const since = new Date(Date.now() - 86400_000).toISOString();
  for (const o of owners) {
    try {
      const fresh = list(await restAsService<{ id: string; phone: string; name: string; created_at: string; assigned_to: string | null; first_response_at?: string | null; source: string }[]>(`leads?owner_id=eq.${o.id}&status=eq.new&created_at=gte.${enc(since)}&select=id,phone,name,created_at,assigned_to,first_response_at,source&limit=300`));
      if (!fresh.length) continue;
      const [outs, calls] = await Promise.all([
        restAsService<{ phone: string; sent_at: string }[]>(`wa_messages?owner_id=eq.${o.id}&direction=eq.out&sent_at=gte.${enc(since)}&select=phone,sent_at&limit=3000`),
        restAsService<{ lead_id: string; started_at: string }[]>(`crm_calls?owner_id=eq.${o.id}&started_at=gte.${enc(since)}&select=lead_id,started_at&limit=3000`),
      ]);
      const r = speedCheck(fresh, list(outs).map((x) => ({ phone: x.phone, at: x.sent_at })), list(calls).map((x) => ({ lead_id: x.lead_id, at: x.started_at })), o.minutes);
      for (const a of r.answered) { await restAsService(`leads?id=eq.${a.id}&owner_id=eq.${o.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ first_response_at: a.at }) }).catch(() => null); out.answered += 1; }
      for (const l of r.waiting) {
        const who = l.name || l.phone, wait = waitingWords(l.created_at, true);
        const ok = await notify(l.assigned_to || o.id, "new_lead", { title: `⏱️ ${who} — ${wait} से कोई जवाब नहीं`, body: `नया lead (${l.source}) अभी तक नहीं उठाया गया। एक call या message कर दें।`, path: `/poster/crm?lead=${l.id}`, ref: `speed:${l.id}`, channels: ["push"] }).catch(() => null);
        if (ok) out.nudged += 1;
      }
    } catch (e) { console.error("[crm-daily speed]", o.id.slice(0, 8), (e as Error).message); }
  }
  return out;
}
const list = <T,>(r: { data: T[] | null }): T[] => (Array.isArray(r.data) ? r.data : []);
const enc = encodeURIComponent;

const jobOf = (r: Request) => { const j = new URL(r.url).searchParams.get("job"); return j === "morning" || j === "speed" ? j : "evening"; };
export const GET = watched((r) => `crm-daily-${jobOf(r)}`, async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const u = new URL(request.url);
  const job = jobOf(request);
  if (job === "speed") return NextResponse.json(await speedJob());
  const dParam = u.searchParams.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dParam) && !Number.isNaN(Date.parse(`${dParam}T00:00:00+05:30`)) ? dParam : istToday();
  const owners = list(await restAsService<{ owner_id: string; crm: Partial<CrmPrefs> | null }[]>("owner_prefs?select=owner_id,crm&limit=5000")).map((o) => ({ id: o.owner_id, p: { ...DEFAULT_PREFS, ...(o.crm ?? {}) } }));
  const out: Record<string, number> = { owners: owners.length, wishes: 0, nudges: 0, summaries: 0 };
  const dayStart = new Date(`${date}T00:00:00+05:30`), dayEnd = new Date(dayStart.getTime() + 86400000), nextEnd = new Date(dayStart.getTime() + 2 * 86400000);
  const [, mm, dd] = date.split("-").map(Number);

  for (const { id: owner, p } of owners) {
    try {
      if (job === "morning") {
        // "Stop all automatic sending" (the owner's switch): no wishes. A customer's own stop is asked again inside sendCustomer.
        if (p.birthday_wish && !(await stopAllOn(owner))) {
          const card = await cardOf(owner); const biz = businessOf(card); const hi = hindiCard(card);
          const rows = list(await restAsService<{ id: string; name: string; phone: string; birthday: string | null; anniversary: string | null; opted_out: boolean }[]>(`leads?owner_id=eq.${owner}&opted_out=is.false&or=(and(birthday.not.is.null,birthday.gte.1900-01-01),and(anniversary.not.is.null,anniversary.gte.1900-01-01))&select=id,name,phone,birthday,anniversary,opted_out&limit=2000`))
            .filter((l) => [l.birthday, l.anniversary].some((d) => d && Number(d.slice(5, 7)) === mm && Number(d.slice(8, 10)) === dd));
          for (const l of rows) {
            const first = (l.name || "").split(/\s+/)[0] || "";
            const bday = l.birthday && Number(l.birthday.slice(5, 7)) === mm && Number(l.birthday.slice(8, 10)) === dd;
            const text = hi
              ? (bday ? `🎂 ${first ? `${first} जी, ` : ""}जन्मदिन की हार्दिक शुभकामनाएँ! आपका दिन खुशियों से भरा हो। — ${biz}` : `💐 ${first ? `${first} जी, ` : ""}सालगिरह की ढेर सारी शुभकामनाएँ! — ${biz}`)
              : (bday ? `🎂 Happy birthday${first ? `, ${first}` : ""}! Wishing you a wonderful day. — ${biz}` : `💐 Happy anniversary${first ? `, ${first}` : ""}! — ${biz}`);
            const ref = `wish:${l.id}:${date}`;
            const dup = list(await restAsService<{ id: string }[]>(`notification_log?user_id=eq.${owner}&type=eq.festival_wishes&ref=eq.${enc(ref)}&ok=is.true&select=id&limit=1`)).length > 0;
            if (dup) continue;
            const ok = await sendCustomer(owner, l.phone, text);
            await restAsService("notification_log", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: owner, type: "festival_wishes", channel: "whatsapp", ref, ok }) }).catch(() => null);
            if (ok) { out.wishes += 1; await restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: owner, lead_id: l.id, kind: "sent", text: `📤 ${bday ? "Birthday" : "Anniversary"} wish` }) }).catch(() => null); }
          }
        }
        if (p.stale_days > 0) {
          const since = new Date(Date.now() - p.stale_days * 86400000).toISOString();
          const cold = list(await restAsService<{ id: string; name: string; phone: string }[]>(`leads?owner_id=eq.${owner}&status=in.(interested,follow_up,contacted)&last_activity_at=lt.${enc(since)}&next_follow_up=is.null&select=id,name,phone&order=last_activity_at&limit=20`));
          if (cold.length) {
            const names = cold.slice(0, 5).map((l) => l.name || l.phone).join(", ");
            await notify(owner, "followup_due", { title: `🧊 ${cold.length} customer${cold.length > 1 ? "s" : ""} going cold`, body: `${p.stale_days}+ days without a word: ${names}${cold.length > 5 ? "…" : ""}`, path: "/poster/crm?s=today", ref: `cold:${date}`, whatsappText: `🧊 *${cold.length} customers going cold* (${p.stale_days}+ days, no follow-up set)\n${cold.slice(0, 10).map((l) => `• ${l.name || l.phone}`).join("\n")}\n\nOpen Shubhora → CRM → Today.` });
            out.nudges += 1;
          }
        }
      } else if (p.daily_summary) {
        const [calls, newLeads, won, due] = await Promise.all([
          restAsService<{ outcome: string }[]>(`crm_calls?owner_id=eq.${owner}&status=eq.done&started_at=gte.${enc(dayStart.toISOString())}&started_at=lt.${enc(dayEnd.toISOString())}&select=outcome&limit=2000`),
          restAsService<{ id: string }[]>(`leads?owner_id=eq.${owner}&created_at=gte.${enc(dayStart.toISOString())}&created_at=lt.${enc(dayEnd.toISOString())}&select=id&limit=2000`),
          restAsService<{ id: string; value_paise: number }[]>(`leads?owner_id=eq.${owner}&status=in.(converted,won)&updated_at=gte.${enc(dayStart.toISOString())}&updated_at=lt.${enc(dayEnd.toISOString())}&select=id,value_paise&limit=500`),
          restAsService<{ title: string; due_at: string; leads: { name: string; phone: string } | null }[]>(`crm_tasks?owner_id=eq.${owner}&done_at=is.null&due_at=lt.${enc(nextEnd.toISOString())}&select=title,due_at,leads(name,phone)&order=due_at&limit=30`),
        ]);
        const C = list(calls), conn = C.filter((c) => c.outcome === "connected").length, D = list(due);
        // Overdue = already past (a task at 9 pm today is not overdue at 8 pm); tomorrow = due on the next IST day.
        const overdue = D.filter((t) => new Date(t.due_at).getTime() < Math.min(Date.now(), dayEnd.getTime())).length, tomorrow = D.filter((t) => new Date(t.due_at) >= dayEnd).length;
        const value = list(won).reduce((n, w) => n + (w.value_paise || 0), 0);
        const body = `📞 ${C.length} calls (${conn} connected) · ✨ ${list(newLeads).length} new · 🏆 ${list(won).length} won${value ? ` ₹${(value / 100).toLocaleString("en-IN")}` : ""} · ⏰ ${tomorrow} due tomorrow${overdue ? `, ${overdue} overdue` : ""}`;
        const lines = D.slice(0, 10).map((t) => `• ${t.leads?.name || t.leads?.phone || ""} — ${t.title}`).join("\n");
        await notify(owner, "daily_summary", { title: "📊 Aaj ka CRM", body, path: "/poster/crm?s=today", ref: `crm-day:${date}`, channels: ["push", "whatsapp"], whatsappText: `📊 *Aaj ka CRM — ${date}*\n${body}\n\n*Kal / baaki:*\n${lines || "—"}\n\nShubhora → CRM → Today` });
        out.summaries += 1;
      }
      // The evening staff summary (owner_prefs.crm.staff_summary, off by default): who billed how much, who was in, who called (lib: 29 Dec 2026).
      if (job === "evening" && (p as { staff_summary?: boolean }).staff_summary) {
        const [bills, att, calls] = await Promise.all([
          restAsService<{ created_by_name: string; total_paise: number }[]>(`ms_bills?owner_id=eq.${owner}&kind=eq.sale&status=neq.cancelled&created_at=gte.${enc(dayStart.toISOString())}&created_at=lt.${enc(dayEnd.toISOString())}&select=created_by_name,total_paise&limit=2000`),
          restAsService<{ status: string; in_at?: string | null; mgr_people: { name: string } | null }[]>(`mgr_attendance?owner_id=eq.${owner}&day=eq.${date}&select=status,in_at,mgr_people(name)&limit=200`),
          restAsService<{ agent_id: string | null; outcome: string }[]>(`crm_calls?owner_id=eq.${owner}&status=eq.done&started_at=gte.${enc(dayStart.toISOString())}&started_at=lt.${enc(dayEnd.toISOString())}&select=agent_id,outcome&limit=2000`),
        ]);
        const byName = new Map<string, { n: number; paise: number }>();
        for (const b of list(bills)) { const k = b.created_by_name || "Owner"; const x = byName.get(k) ?? { n: 0, paise: 0 }; x.n += 1; x.paise += b.total_paise || 0; byName.set(k, x); }
        const billLines = [...byName.entries()].sort((a, b) => b[1].paise - a[1].paise).map(([k, v]) => `• ${k}: ${v.n} bill · ₹${Math.round(v.paise / 100).toLocaleString("en-IN")}`);
        const attRows = list(att), inToday = attRows.filter((a) => a.status === "present" || a.status === "half");
        const attLine = attRows.length ? `👋 हाज़िर: ${inToday.map((a) => a.mgr_people?.name || "?").join(", ") || "कोई नहीं"}${attRows.length > inToday.length ? ` · छुट्टी/गैरहाज़िर: ${attRows.length - inToday.length}` : ""}` : "";
        const C2 = list(calls), callLine = C2.length ? `📞 Staff calls: ${C2.length} (${C2.filter((c) => c.outcome === "connected").length} बात हुई)` : "";
        if (billLines.length || attLine || callLine) {
          const text = [billLines.length ? `🧾 *आज के बिल, किसने कितने*\n${billLines.join("\n")}` : "", attLine, callLine].filter(Boolean).join("\n");
          await notify(owner, "daily_summary", { title: "👥 Aaj staff", body: text.replace(/\*/g, "").slice(0, 200), path: "/poster/staff", ref: `staff-day:${date}`, channels: ["push", "whatsapp"], whatsappText: `👥 *Staff — ${date}*\n${text}\n\nShubhora → Staff` });
          out.staffSummaries = (out.staffSummaries ?? 0) + 1;
        }
      }
    } catch (e) { console.error("[crm-daily]", owner.slice(0, 8), (e as Error).message); }
  }
  return NextResponse.json({ ok: true, job, date, ...out });
});
