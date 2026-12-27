"use client";
// "Who answers your customers on WhatsApp?" (launch plan C, 26 Dec 2026). One choice, three cards, saved on the tap:
//   AI answers · I and my staff answer · AI first, then us.
// Under it: "tell me when nobody has answered" (off unless chosen) and the red row "Stop all automatic sending".
// Read and written through /api/wa/who-answers; the worker obeys it at once (bridge/answer-mode.mjs has the rules). The old switch
// "AI replies on WhatsApp" (AiSwitch, ai-setup.tsx) shows the same truth: each tells the other with the WHO_ANSWERS_EVENT below.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Check, Handshake, OctagonX, User } from "lucide-react";
import { api } from "@/lib/poster-client";
import { confirmSheet } from "@/components/poster/confirm-sheet";

export type AnswerMode = "ai" | "me" | "ai_then_me";
type View = { mode: AnswerMode | null; linked: boolean; connected: boolean; waitMinutes: number; stopAll: boolean; aiActive?: boolean; offline?: boolean; error?: string; message?: string
  /** An official API number that follows the same choice; line "api" = it is the only number. */
  api?: { phone: string; mode: AnswerMode }; line?: "api" };
/** Sent on window after the choice (or the old switch) changed, so both show the same. detail: { on: boolean } when known. */
export const WHO_ANSWERS_EVENT = "wa-who-answers";
export const tellWhoAnswers = (on?: boolean) => { try { window.dispatchEvent(new CustomEvent(WHO_ANSWERS_EVENT, { detail: { on } })); } catch { /* old browser */ } };

const sw = (on: boolean, red = false) => `relative h-7 w-12 shrink-0 rounded-full transition ${on ? (red ? "bg-danger" : "bg-brand") : "bg-border"}`;
const knob = (on: boolean) => `absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`;
const chip = (on: boolean) => `min-h-10 rounded-full border px-3.5 py-2 text-xs font-semibold ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"} disabled:opacity-50`;

export function WhoAnswers({ hi, onChange }: { hi: boolean; onChange?: (v: { mode: AnswerMode | null; linked: boolean }) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [v, setV] = useState<View | null>(null);
  const [busy, setBusy] = useState<string>("");          // what is being saved: a mode, "wait" or "stop"
  const [saved, setSaved] = useState<string>("");        // what was just saved (shown for a few seconds)
  const [err, setErr] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mine = useRef(false);                            // our own event: no need to read again

  const load = useCallback(async () => {
    const r = await api<View>("/api/wa/who-answers", { fresh: true }).catch(() => null);
    if (r?.ok) { setV((old) => ({ ...r.data, aiActive: r.data.aiActive ?? old?.aiActive })); onChange?.({ mode: r.data.mode, linked: r.data.linked }); }
    else setV((old) => old ?? { mode: null, linked: false, connected: false, waitMinutes: 0, stopAll: false, offline: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void load();
    const again = () => { if (mine.current) { mine.current = false; return; } void load(); };
    window.addEventListener(WHO_ANSWERS_EVENT, again);
    return () => { window.removeEventListener(WHO_ANSWERS_EVENT, again); if (timer.current) clearTimeout(timer.current); };
  }, [load]);

  const done = (what: string) => { setSaved(what); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setSaved(""), 4000); };
  async function post(what: string, json: Record<string, unknown>): Promise<View | null> {
    setBusy(what); setErr("");
    const r = await api<View>("/api/wa/who-answers", { method: "POST", json }).catch(() => null);
    setBusy("");
    if (!r?.ok) {
      setErr(r?.status === 409 ? T("Link your WhatsApp number first.", "पहले अपना WhatsApp number जोड़ें।")
        : r?.status === 403 ? T("Only the owner can change this.", "यह सिर्फ़ मालिक बदल सकते हैं।")
        : T("Could not save. Please try again.", "Save नहीं हुआ। दोबारा कोशिश करें।"));
      return null;
    }
    setV((old) => ({ ...r.data, aiActive: r.data.aiActive ?? old?.aiActive }));
    done(what);
    return r.data;
  }

  async function choose(mode: AnswerMode) {
    if (!v?.linked || busy || (v.mode === mode && (!v.api || v.api.mode === mode))) return;
    // The AI starts speaking to customers: asked once, in plain words. (Never switched on by anything but this tap.)
    if ((v.mode === "me" || v.api?.mode === "me") && mode !== "me" && !(await confirmSheet({
      hi,
      title: T("Switch the AI on?", "AI चालू करें?"),
      body: T("The AI will start answering your customers on WhatsApp from now.", "अब से AI WhatsApp पर आपके ग्राहकों को जवाब देना शुरू करेगा।"),
      ok: T("Yes, switch it on", "हाँ, चालू करें"),
    }))) return;
    const out = await post(mode, { mode });
    if (out) { onChange?.({ mode: out.mode, linked: out.linked }); mine.current = true; tellWhoAnswers(out.mode !== "me"); }
  }
  async function setWait(n: number) {
    if (!v?.linked || busy || v.waitMinutes === n) return;
    await post("wait", { waitMinutes: n });
  }
  async function toggleStop() {
    if (!v || busy) return;
    const on = !v.stopAll;
    if (!(await confirmSheet(on ? {
      hi, danger: true,
      title: T("Stop all automatic sending?", "सारे अपने-आप जाने वाले message रोकें?"),
      body: T("No follow-up, festival or birthday wish, reminder to customers (payment too), recurring bill, review request, broadcast or automatic Status will go out until you switch this off.\nA customer who writes to you still gets an answer, as chosen above.",
        "जब तक आप इसे बंद नहीं करते: कोई follow-up, त्योहार या जन्मदिन की बधाई, ग्राहक को reminder (payment का भी), हर महीने का bill, review का message, broadcast या अपने-आप Status नहीं जाएगा।\nजो ग्राहक आपको लिखेगा, उसे ऊपर चुने तरीक़े से जवाब मिलता रहेगा।"),
      ok: T("Yes, stop all", "हाँ, सब रोकें"),
    } : {
      hi,
      title: T("Start automatic sending again?", "अपने-आप message फिर शुरू करें?"),
      body: T("Follow-ups, wishes, reminders and review requests that you have switched on will go out again.", "जो follow-up, बधाई, reminder और review message आपने चालू रखे हैं, वे फिर जाने लगेंगे।"),
      ok: T("Yes, start again", "हाँ, फिर शुरू करें"),
    }))) return;
    await post("stop", { stopAll: on });
  }

  const CARDS: { key: AnswerMode; icon: typeof Bot; en: string; h: string; subEn: string; subH: string }[] = [
    { key: "ai", icon: Bot, en: "AI answers", h: "AI जवाब देगा", subEn: "The AI answers every customer, day and night. You can write in any chat whenever you like.", subH: "AI हर ग्राहक को दिन-रात जवाब देता है। आप जब चाहें किसी भी chat में खुद लिख सकते हैं।" },
    { key: "me", icon: User, en: "I and my staff answer", h: "मैं और मेरा staff जवाब देंगे", subEn: "The AI stays silent. Every message waits for you or your staff.", subH: "AI चुप रहेगा। हर message का जवाब आप या आपका staff देगा।" },
    { key: "ai_then_me", icon: Handshake, en: "AI first, then us", h: "पहले AI, फिर हम", subEn: "The AI answers. When a customer asks for a person, or the AI does not know, it tells you and stays quiet in that chat until you give it back.", subH: "AI जवाब देता है। जब ग्राहक किसी इंसान से बात करना चाहे, या AI को जवाब न पता हो, तो वह आपको बताता है और उस chat में चुप रहता है — जब तक आप chat वापस AI को न दें।" },
  ];
  const linked = !!v?.linked;
  const people = v?.mode === "me" || v?.mode === "ai_then_me";

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-surface p-3.5">
        <p className="text-sm font-bold">{T("Who answers your customers on WhatsApp?", "WhatsApp पर ग्राहकों को जवाब कौन देगा?")}</p>
        <p className="mt-0.5 text-xs text-muted">
          {v === null ? T("Checking…", "देख रहा हूँ…")
            : v.offline ? T("WhatsApp could not be reached just now. Open this page again in a minute.", "अभी WhatsApp से बात नहीं हो पाई। एक मिनट में यह page फिर खोलें।")
            : !linked ? <>{T("Link your WhatsApp number first, then choose.", "पहले अपना WhatsApp number जोड़ें, फिर चुनें।")} <Link href="/poster/connect" className="font-semibold text-brand-ink underline">{T("Link WhatsApp", "WhatsApp जोड़ें")}</Link></>
            : T("Tap one. It is saved at once.", "एक पर tap करें। तुरंत save हो जाता है।")}
        </p>
        {v?.api && <p className="mt-0.5 text-xs text-muted">{v.line === "api" ? T(`For your official API number ${v.api.phone}.`, `आपके official API number ${v.api.phone} के लिए।`)
          : v.api.mode === v.mode ? T(`The same on your official API number ${v.api.phone}.`, `आपके official API number ${v.api.phone} पर भी यही।`)
          : T(`Your official API number ${v.api.phone} is set differently now: ${CARDS.find((c) => c.key === v.api!.mode)!.en}. Tap a choice to set both the same.`, `आपके official API number ${v.api.phone} पर अभी अलग है: ${CARDS.find((c) => c.key === v.api!.mode)!.h}। एक पर tap करें, दोनों एक जैसे हो जाएँगे।`)}</p>}
        <div role="radiogroup" aria-label={T("Who answers", "जवाब कौन देगा")} className="mt-2.5 space-y-2">
          {CARDS.map((c) => {
            const on = linked && v?.mode === c.key;
            const Icon = c.icon;
            return (
              <button key={c.key} type="button" role="radio" aria-checked={on} disabled={!linked || !!busy} onClick={() => void choose(c.key)}
                className={`flex min-h-16 w-full items-start gap-3 rounded-2xl border-2 p-3 text-left transition disabled:opacity-60 ${on ? "border-brand bg-brand-soft" : "border-border bg-bg"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${on ? "bg-brand text-white" : "bg-surface text-muted"}`}><Icon className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <b className="block text-sm">{T(c.en, c.h)}</b>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">{T(c.subEn, c.subH)}</span>
                  {busy === c.key && <span className="mt-1 block text-xs font-semibold text-muted">{T("Saving…", "Save हो रहा है…")}</span>}
                  {on && saved === c.key && <span className="mt-1 block text-xs font-bold text-good" role="status">✓ {T("Saved", "Save हो गया")}</span>}
                </span>
                <span className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-brand bg-brand text-white" : "border-border"}`} aria-hidden>{on && <Check className="h-4 w-4" />}</span>
              </button>
            );
          })}
        </div>
        {linked && v?.mode !== "me" && v?.aiActive === false && (
          <p className="mt-2 text-xs font-semibold text-danger">{T("Your plan has no AI replies now, so the AI stays silent until it does.", "अभी आपके plan में AI जवाब नहीं है, इसलिए AI तब तक चुप रहेगा।")} <Link href="/poster/plan" className="underline">{T("See plans", "Plan देखें")}</Link></p>
        )}
        {linked && people && v?.line !== "api" && (
          <div className="mt-3 border-t border-border pt-3">
            <p className="text-sm font-bold">{T("Tell me when nobody has answered a customer", "जब किसी ग्राहक को जवाब न मिला हो, मुझे बताएँ")}</p>
            <p className="mt-0.5 text-xs text-muted">{v?.mode === "ai_then_me"
              ? T("In the chats the AI gave to you: one notification on your phone with the customer's name. Nothing is sent to the customer.", "जो chat AI ने आपको सौंपी हैं, उनमें: आपके phone पर ग्राहक के नाम के साथ एक notification। ग्राहक को कुछ नहीं जाता।")
              : T("One notification on your phone with the customer's name. Nothing is sent to the customer.", "आपके phone पर ग्राहक के नाम के साथ एक notification। ग्राहक को कुछ नहीं जाता।")}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {[0, 15, 30, 60].map((n) => <button key={n} type="button" disabled={!!busy} aria-pressed={(v?.waitMinutes ?? 0) === n} onClick={() => void setWait(n)} className={chip((v?.waitMinutes ?? 0) === n)}>{n === 0 ? T("Off", "बंद") : T(`After ${n} minutes`, `${n} मिनट बाद`)}</button>)}
              {saved === "wait" && <span className="text-xs font-bold text-good" role="status">✓ {T("Saved", "Save हो गया")}</span>}
            </div>
          </div>
        )}
        {err && <p className="mt-2 text-xs font-semibold text-danger" role="alert">{err}</p>}
      </div>

      <div className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 ${v?.stopAll ? "border-danger bg-danger/5" : "border-danger/50 bg-surface"}`}>
        <OctagonX className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{T("Stop all automatic sending", "सारे अपने-आप जाने वाले message रोकें")}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{v?.stopAll
            ? T("ON — no follow-up, wish, reminder, review request, broadcast or automatic Status is going out. Customers who write to you are still answered.", "चालू — कोई follow-up, बधाई, reminder, review message, broadcast या अपने-आप Status नहीं जा रहा। जो ग्राहक आपको लिखते हैं, उन्हें जवाब मिल रहा है।")
            : T("One switch for follow-ups, wishes, reminders to customers (payment too), recurring bills, review requests, broadcasts and the automatic Status. Customers who write to you are still answered.", "Follow-up, बधाई, ग्राहक को reminder (payment का भी), हर महीने के bill, review message, broadcast और अपने-आप Status — सबके लिए एक switch। जो ग्राहक आपको लिखते हैं, उन्हें जवाब मिलता रहेगा।")}</p>
          {busy === "stop" && <p className="mt-1 text-xs font-semibold text-muted">{T("Saving…", "Save हो रहा है…")}</p>}
          {saved === "stop" && <p className="mt-1 text-xs font-bold text-good" role="status">✓ {T("Saved", "Save हो गया")}</p>}
        </div>
        <button type="button" role="switch" aria-checked={!!v?.stopAll} disabled={v === null || !!busy} onClick={() => void toggleStop()} className={`${sw(!!v?.stopAll, true)} disabled:opacity-40`} aria-label={T("Stop all automatic sending", "सारे अपने-आप जाने वाले message रोकें")}><span className={knob(!!v?.stopAll)} /></button>
      </div>
    </div>
  );
}
