"use client";
// AI Manager → set-up: its name, and how much it speaks by itself (owner, 26 Dec 2026: "ऐसा दोस्त चाहिए था"; on the set-up page since
// 27 Dec 2026, from the partner's card). Both work with no staff and with the AI Manager switched off. Data: /api/manager/partner.
import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { sayTime } from "@/lib/partner-calc";
import { hindiVoices, keepVoice, pickedVoice, sampleVoice, type Sex } from "@/components/poster/use-voice-out";
import { asVoice } from "@/lib/voice-text";

type State = { ready: boolean; name: string; named: string; speak: "off" | "less" | "normal" | "more"; voice?: "he" | "she"; morning_hour: number; evening_hour: number; wa?: boolean; error?: string };
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const icon = "grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2 disabled:opacity-50";
const pad = (n: number) => String(n).padStart(2, "0");

export function ManagerSelf() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [s, setS] = useState<State | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  // The phone's own Hindi voices (they differ from phone to phone); the one picked is kept on this phone.
  const [voices, setVoices] = useState<{ name: string; sex: Sex | "" }[]>([]);
  const [picked, setPicked] = useState("");
  useEffect(() => {
    const read = () => setVoices(hindiVoices());
    const t = setTimeout(() => { read(); setPicked(pickedVoice()); }, 0);
    window.speechSynthesis?.addEventListener?.("voiceschanged", read);
    return () => { clearTimeout(t); window.speechSynthesis?.removeEventListener?.("voiceschanged", read); };
  }, []);
  const load = useCallback(async () => { const r = await api<State>("/api/manager/partner", { fresh: true }).catch(() => null); if (r?.ok) setS(r.data); }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  async function post(action: string, json: Record<string, unknown>): Promise<boolean> {
    if (busy) return false;
    setBusy(action); setNote("");
    const r = await api<State>("/api/manager/partner", { method: "POST", json: { action, ...json } }).catch(() => null);
    setBusy("");
    if (!r?.ok) { setNote(r?.data?.error || T("Could not save. Try again.", "Save नहीं हुआ। फिर से करें।")); return false; }
    setS((old) => ({ ...r.data, wa: old?.wa }));
    return true;
  }
  if (!s) return null;
  const clock = (hm: string) => sayTime(hm, !hi);
  const SPEAK: { key: State["speak"]; name: string; line: string }[] = [
    { key: "off", name: T("Off", "बंद"), line: T("Nothing comes to you. Your reminders only show on this screen.", "आपको कुछ नहीं आएगा। याद सिर्फ़ इस screen पर दिखेगी।") },
    { key: "less", name: T("Less", "कम"), line: T("Only the reminders you set yourself, at their time.", "सिर्फ़ वही याद जो आपने खुद लगाई है, उसके समय पर।") },
    { key: "normal", name: T("Normal", "ठीक"), line: T(`Your reminders, one more ask after 15 minutes if you do not answer, and one message at ${clock(`${pad(s.morning_hour)}:00`)} and one at ${clock(`${pad(s.evening_hour)}:00`)}.`, `आपकी याद, जवाब न मिले तो 15 मिनट बाद एक बार और, और ${clock(`${pad(s.morning_hour)}:00`)} व ${clock(`${pad(s.evening_hour)}:00`)} पर एक-एक message।`) },
    { key: "more", name: T("More", "ज़्यादा"), line: T(`Everything in "Normal", and one more message at ${clock("14:00")}.`, `"ठीक" वाला सब, और ${clock("14:00")} पर एक message और।`) }];


  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      {naming === null ? (
        <div className="flex items-center gap-1">
          <p className="min-w-0 flex-1 truncate text-sm"><span className="text-muted">{T("Its name", "इसका नाम")}: </span><b>{s.name}</b></p>
          <button type="button" onClick={() => setNaming(s.named)} aria-label={T("Change its name", "इसका नाम बदलें")} className={icon}><Pencil className="h-4 w-4" /></button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void post("name", { name: naming }).then((ok) => { if (ok) { setNaming(null); window.dispatchEvent(new CustomEvent("gm-name", { detail: naming.trim() || "AI Manager" })); } }); }} className="grid grid-cols-[1fr_auto_auto] gap-2">
          <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} maxLength={24} aria-label={T("Its name", "इसका नाम")} placeholder={T("Give it a name, e.g. Meera", "इसे एक नाम दें, जैसे: मीरा")} className={box} />
          <button disabled={!!busy} className={btn}>{busy.startsWith("name") ? <Loader2 className="h-4 w-4 animate-spin" /> : T("Save", "Save")}</button>
          <button type="button" onClick={() => setNaming(null)} aria-label={T("Close", "बंद करें")} className={icon}><X className="h-4 w-4" /></button>
        </form>
      )}
      {note && <p className="mt-2 text-sm text-danger">{note}</p>}
      <div className="mt-3 border-t border-border pt-3">
        <p className="text-xs font-semibold text-muted">{T("Its voice", "इसकी आवाज़")}</p>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">{(["she", "he"] as const).map((v) => (
          <button type="button" key={v} aria-pressed={(s.voice ?? "she") === v} disabled={!!busy} onClick={() => (s.voice ?? "she") !== v && void post("voice", { voice: v }).then((ok) => { if (ok) { window.dispatchEvent(new CustomEvent("gm-voice", { detail: v })); sampleVoice(asVoice(`नमस्ते, मैं ${s.name} हूँ। बताइए, क्या करना है?`, v), picked, v); } })}
            className={`min-h-11 rounded-xl border px-3 py-2 text-sm ${(s.voice ?? "she") === v ? "border-brand bg-brand/10 font-semibold" : "border-border"}`}>{v === "she" ? T("Woman", "महिला") : T("Man", "पुरुष")}</button>))}</div>
        <p className="mt-1.5 text-xs text-muted">{T("It speaks of itself that way (\"I will do it\") and reads its answers in such a voice of this phone.", "यह अपने बारे में वैसे ही बोलेगा (\"कर दूँगी\" / \"कर दूँगा\") और इस phone की वैसी आवाज़ में पढ़ेगा।")}</p>
        {voices.length > 1 && (
          <div className="mt-2 flex items-center gap-1.5">
            <select value={picked} onChange={(e) => { setPicked(e.target.value); keepVoice(e.target.value); }} aria-label={T("Which voice of this phone", "इस phone की कौन-सी आवाज़")} className={`${box} min-h-11 flex-1`}>
              <option value="">{T("Best voice for this choice", "इस चुनाव की सबसे अच्छी आवाज़")}</option>
              {voices.map((v) => <option key={v.name} value={v.name}>{v.name}{v.sex ? ` · ${v.sex === "she" ? T("woman", "महिला") : T("man", "पुरुष")}` : ""}</option>)}
            </select>
            <button type="button" onClick={() => sampleVoice(asVoice(`नमस्ते, मैं ${s.name} हूँ। बताइए, क्या करना है?`, s.voice ?? "she"), picked, s.voice ?? "she")} className={`${btn} px-3`}>{T("Hear", "सुनें")}</button>
          </div>
        )}
        {voices.length === 0 && <p className="mt-1.5 text-xs text-muted">{T("This phone has no Hindi voice: the answers stay written.", "इस phone में Hindi की आवाज़ नहीं है: जवाब लिखे हुए ही रहेंगे।")}</p>}
      </div>
      {s.ready && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs font-semibold text-muted">{T("How much shall I speak?", "मैं कितना बोलूँ?")}</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">{SPEAK.map((o) => <button type="button" key={o.key} aria-pressed={s.speak === o.key} disabled={!!busy} onClick={() => s.speak !== o.key && void post("speak", { speak: o.key })} className={`min-h-12 rounded-xl border px-1 text-sm font-bold ${s.speak === o.key ? "border-brand bg-brand text-white" : "border-border bg-surface2"}`}>{o.name}</button>)}</div>
          <p className="mt-1.5 text-xs text-muted">{SPEAK.find((o) => o.key === s.speak)?.line}</p>
          {s.speak !== "off" && <p className="mt-1 text-xs text-muted">{s.wa ? T("It comes on your WhatsApp and as a notification on this phone.", "यह आपके WhatsApp पर और इस phone के notification में आता है।") : s.wa === false ? T("It comes as a notification on this phone.", "यह इस phone के notification में आता है।") : ""}</p>}
        </div>
      )}
    </section>
  );
}
