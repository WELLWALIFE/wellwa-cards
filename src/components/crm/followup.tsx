"use client";
// Auto follow-up (Part 4, 18 Dec 2026; lib/crm-followup.ts): the settings card (owner only) and the one line on a lead's page
// ("step 2 of 4, next on … · Stop"). Off for every account until the owner switches it on.
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Check, Repeat } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useShell, inputCls } from "@/components/crm/shared";
import { Fold } from "@/components/crm/settings-parts";
import { AppHelp } from "@/components/poster/field-help";
import { HELP_CRM } from "@/lib/help-texts";
import { defaultSteps, FU_MAX_STEPS, FU_LIMITS, PLACEHOLDERS, type FollowupStep, type FollowupKind } from "@/lib/crm-followup";

type Meta = { ready: boolean; kind: FollowupKind };

export function FollowupCard({ onChanged }: { onChanged: () => void }) {
  const { L } = useShell();
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [on, setOn] = useState(false);
  const [steps, setSteps] = useState<FollowupStep[]>([]);
  const [busy, setBusy] = useState(false); const [ok, setOk] = useState(false); const [err, setErr] = useState("");
  const hi = L.hi;
  useEffect(() => {
    let dead = false;
    api<{ prefs: { followup?: { on: boolean; steps: FollowupStep[] } }; followupMeta?: Meta }>("/api/crm/automations").then((r) => {
      if (dead || !r.ok) return;
      const m: Meta = r.data.followupMeta ?? { ready: false, kind: "shop" };
      const f = r.data.prefs.followup;
      setMeta(m); setOn(!!f?.on); setSteps(f?.steps?.length ? f.steps : defaultSteps(m.kind, hi));
    }).catch(() => undefined);
    return () => { dead = true; };
  }, [hi]);
  const edit = (i: number, p: Partial<FollowupStep>) => { setOk(false); setSteps(steps.map((s, j) => (j === i ? { ...s, ...p } : s))); };
  async function save(nextOn = on) {
    setErr("");
    const clean = steps.map((s) => ({ day: Math.round(Number(s.day)), text: s.text.trim() })).filter((s) => s.text);
    if (nextOn && !clean.length) { setErr(T("Add at least one message.", "कम से कम एक message लिखें।")); return; }
    if (clean.some((s, i) => !(s.day >= 1 && s.day <= 60) || (i > 0 && s.day <= clean[i - 1].day))) { setErr(T("Days must be 1–60 and go up step by step.", "दिन 1 से 60 के बीच हों और हर step में बढ़ते जाएँ।")); return; }
    setBusy(true); setOk(false);
    const r = await api<{ prefs: { followup?: { on: boolean; steps: FollowupStep[] } }; error?: string }>("/api/crm/automations", { method: "PUT", json: { followup: { on: nextOn, steps: clean } } }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setErr(r?.data.error || L.failed); return; }
    const f = r.data.prefs.followup;
    setOn(!!f?.on); if (f?.steps?.length) setSteps(f.steps); setOk(true); onChanged();
  }
  if (!meta) return null;
  const rules = hi ? [
    "सिर्फ़ उसी lead को जाएगा जिसने पहले आपको WhatsApp पर लिखा हो, या जिससे call पर बात हो चुकी हो (connected / बाद में call करें)। जिससे कभी बात नहीं हुई, उसे कभी नहीं।",
    "STOP / बंद करो / मत भेजो लिखने वाले, \"Not interested\", personal numbers, बिका (Won) और गया (Lost) वालों को कभी नहीं।",
    "जवाब आते ही अपने-आप रुकेगा — lead जिसके पास है उसे \"call back\" task और notification मिलेगा। Won / Lost होने या STOP लिखने पर भी रुकेगा।",
    `सिर्फ़ सुबह ${FU_LIMITS.startHour} से शाम ${FU_LIMITS.endHour - 12} बजे तक; आपके नंबर से हर 15 मिनट में ज़्यादा से ज़्यादा ${FU_LIMITS.perRun} और दिन में ${FU_LIMITS.perDay}; एक व्यक्ति को ${FU_LIMITS.minGapH} घंटे में एक से ज़्यादा नहीं।`,
    "Official WhatsApp API: पहला message ग्राहक के आख़िरी message के लगभग 20 घंटे बाद जाता है (24 घंटे की सीमा के अंदर); उसके बाद वाले 24 घंटे से बाहर हों तो WhatsApp task बनते हैं (हाथ से भेजें)।",
    "Card पर business का नाम नहीं है तो कुछ नहीं जाएगा (lead के page पर कारण दिखेगा)।",
    "अगर WhatsApp AI का अपना follow-up (AI Training) चालू है, तो जिसने कभी भी लिखा उसे AI ही follow-up करता है — उसे यहाँ से कभी नहीं; बाकी को सिर्फ़ connected call के बाद, और वो लिख दें तो यहाँ से रुक जाएगा।",
    `चालू करने पर सिर्फ़ पिछले ${FU_LIMITS.lookbackDays} दिन के lead लिए जाते हैं।`,
  ] : [
    "Starts only for a lead who wrote to you on WhatsApp first, or after a call with them connected (connected / call back). Never for a number nobody spoke to.",
    "Never for people who said STOP (or band karo / mat bhejo), \"Not interested\", personal numbers, Won or Lost.",
    "Stops by itself when they reply — whoever holds the lead gets a \"call back\" task and a notification. Also stops on Won / Lost or STOP.",
    `Sends only ${FU_LIMITS.startHour} am–${FU_LIMITS.endHour - 12} pm; at most ${FU_LIMITS.perRun} every 15 minutes and ${FU_LIMITS.perDay} a day from your number; never two to one person within ${FU_LIMITS.minGapH} hours.`,
    "Official WhatsApp API: the first message goes about 20 hours after their last message (inside the 24-hour limit); later ones outside 24 hours become WhatsApp tasks for your team to send by hand.",
    "No business name on your card → nothing is sent (the lead page shows why).",
    "If your WhatsApp AI follow-up (AI Training) is on, anyone who ever wrote in is left to it — never started here; others start only after a connected call, and stop here as soon as they write in.",
    `When you switch it on, only leads from the last ${FU_LIMITS.lookbackDays} days are picked up.`,
  ];
  return (
    <Fold I={Repeat} title={T("Auto follow-up", "अपने-आप follow-up")} note={on ? T("on", "चालू") : T("off", "बंद")}>
      <p className="text-xs text-muted">{T("Messages that go to a new lead by themselves, on the days you set.", "नए lead को आपके चुने दिनों पर अपने-आप जाने वाले messages।")}<AppHelp e={HELP_CRM.followupCard} /></p>
      {/* The other follow-up is not this one: the WhatsApp AI's own later messages (card.botFollow), set in AI Training, step 4. */}
      <a href="/poster/ai" className="block text-xs font-semibold text-brand-ink">{T("The WhatsApp AI's own second, third and fourth message are not here. Change them in AI Training, step 4 →", "WhatsApp AI के अपने दूसरे, तीसरे और चौथे message यहाँ नहीं हैं। उन्हें AI Training के step 4 में बदलें →")}</a>
      {!meta.ready && <p className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">{T("Run migration 0116 first — until then nothing is sent.", "पहले migration 0116 चलाएँ — तब तक कुछ नहीं जाएगा।")}</p>}
      <label className="flex items-center justify-between gap-3 text-xs font-semibold text-ink">{T("Send these messages by themselves", "ये messages अपने-आप भेजें")}<input type="checkbox" checked={on} disabled={busy} onChange={(e) => void save(e.target.checked)} /></label>
      <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">{rules.map((r) => <li key={r}>{r}</li>)}</ul>
      {steps.map((s, i) => (
        <div key={i} className="space-y-1.5 rounded-xl border border-border p-2">
          <div className="flex items-center gap-2 text-xs text-ink">
            <span className="font-semibold">{T(`Message ${i + 1} · day`, `Message ${i + 1} · दिन`)}</span>
            <input type="number" min={1} max={60} value={s.day} onChange={(e) => edit(i, { day: parseInt(e.target.value || "0", 10) })} className={inputCls + " w-20"} />
            <button type="button" onClick={() => { setOk(false); setSteps(steps.filter((_, j) => j !== i)); }} className="inline-flex min-h-10 items-center justify-center ml-auto rounded-lg px-2 py-1 text-xs text-danger" aria-label="remove">✕</button>
          </div>
          <textarea value={s.text} onChange={(e) => edit(i, { text: e.target.value.slice(0, 1000) })} rows={4} className={inputCls} />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {steps.length < FU_MAX_STEPS && <button type="button" onClick={() => { setOk(false); setSteps([...steps, { day: (steps[steps.length - 1]?.day ?? 0) + 3, text: "" }]); }} className="rounded-xl border border-dashed border-border px-3 py-2 text-xs font-semibold text-brand-ink">＋ {T("Add a message", "message जोड़ें")}</button>}
        <button type="button" onClick={() => { setOk(false); setSteps(defaultSteps(meta.kind, hi)); }} className="rounded-xl border border-border px-3 py-2 text-xs text-muted">{T("Default messages", "पहले से लिखे messages")}</button>
      </div>
      <p className="text-xs text-faint">{T("Day = days after they first wrote / the call. Fill-ins:", "दिन = पहले message / call के इतने दिन बाद। अपने-आप भरेंगे:")} {PLACEHOLDERS.join(" ")}{meta.kind === "shop" ? T(" ({checklink} and {price} are for Shubhora sales teams)", " ({checklink} और {price} Shubhora sales team के लिए हैं)") : ""}</p>
      {err && <p className="text-xs text-danger">{err}</p>}
      <button type="button" disabled={busy} onClick={() => void save()} className="grad-brand inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : ok ? <Check className="h-4 w-4" /> : null} {ok ? L.saved : L.save}</button>
    </Fold>
  );
}

type View = { ready: boolean; on: boolean; total: number; row: { step: number; next_at: string | null; started_by: string; stopped_at: string | null; stop_reason: string; last_error: string; sends: number } | null };
const REASON: Record<string, { en: string; hi: string }> = {
  replied: { en: "they replied", hi: "जवाब आ गया" }, converted: { en: "won", hi: "बिक गया" }, lost: { en: "lost", hi: "गया" },
  opted_out: { en: "said STOP", hi: "STOP लिखा" }, not_interested: { en: "not interested", hi: "रुचि नहीं" }, blocked: { en: "personal number", hi: "personal number" },
  personal: { en: "personal chat", hi: "personal chat" }, done: { en: "all sent", hi: "सब भेज दिए" }, manual: { en: "stopped by hand", hi: "हाथ से रोका" },
  failed: { en: "could not send", hi: "भेज नहीं पाए" }, bridge_ai: { en: "the WhatsApp AI follows them", hi: "WhatsApp AI follow-up कर रहा है" }, no_number: { en: "no number", hi: "नंबर नहीं" },
  lead_gone: { en: "lead removed", hi: "lead हटाया गया" }, no_text: { en: "empty message", hi: "message ख़ाली" },
};

/** "Auto follow-up: step 2 of 4, next on 20 Dec, 10:00 am · Stop" — nothing when the feature is off and the lead never had one. */
export function FollowupLine({ leadId }: { leadId: string }) {
  const { L, as } = useShell();
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const [v, setV] = useState<View | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const load = useCallback(() => api<View>(`/api/crm/followup?lead=${leadId}${as ? `&as=${as}` : ""}`).then((r) => { if (r.ok) setV(r.data); }).catch(() => undefined), [leadId, as]);
  useEffect(() => { void load(); }, [load]);
  if (!v || !v.ready || (!v.on && !v.row)) return null;
  async function act(action: "stop" | "restart") {
    setBusy(true); setErr("");
    const r = await api<{ error?: string }>("/api/crm/followup", { method: "POST", json: { lead_id: leadId, action, as: as ?? undefined } }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setErr(r?.data.error || L.failed); return; }
    void load();
  }
  const when = (iso: string) => new Date(iso).toLocaleString(L.hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const row = v.row;
  const running = !!row && !row.stopped_at;
  const btn = (t: string, f: () => void) => <button type="button" disabled={busy} onClick={f} className="inline-flex min-h-10 items-center justify-center shrink-0 rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-ink disabled:opacity-60">{busy ? "…" : t}</button>;
  return (
    <div className="space-y-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs">
      <div className="flex items-center gap-2">
        <Repeat className="h-3.5 w-3.5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1 text-ink">
          {running ? T(`Auto follow-up: step ${Math.min(row.step + 1, v.total)} of ${v.total}${row.next_at ? `, next on ${when(row.next_at)}` : ""}`, `अपने-आप follow-up: ${v.total} में से step ${Math.min(row.step + 1, v.total)}${row.next_at ? `, अगला ${when(row.next_at)}` : ""}`)
            : row ? T(`Auto follow-up stopped: ${REASON[row.stop_reason]?.en ?? row.stop_reason} (${row.sends} sent)`, `अपने-आप follow-up रुका: ${REASON[row.stop_reason]?.hi ?? row.stop_reason} (${row.sends} गए)`)
            : T("Auto follow-up: not started — starts once they write first or a call connects", "अपने-आप follow-up: शुरू नहीं — पहले उनका message या connected call चाहिए")}
        </span>
        <AppHelp e={HELP_CRM.followupLine} className="ml-0" />
        {running ? btn(T("Stop", "रोकें"), () => void act("stop")) : v.on ? btn(row ? T("Restart", "फिर शुरू") : T("Start", "शुरू करें"), () => void act("restart")) : null}
      </div>
      {running && row.last_error && <p className="text-xs text-danger">{row.last_error}</p>}
      {err && <p className="text-xs text-danger">{err}</p>}
    </div>
  );
}
