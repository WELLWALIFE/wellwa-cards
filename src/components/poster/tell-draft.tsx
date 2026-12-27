"use client";
// What the AI Manager wrote for the owner to send (gm-write.ts): shown whole, may be changed, and opened ready in Gmail, the phone's
// mail app or WhatsApp. Nothing is sent from here: the last press is the owner's, in that app.
import { useState } from "react";
import { Check, Copy, Mail, MessageCircle, Printer } from "lucide-react";
import { gmailLink, isMail, mailtoLink, waLink, waPhone, type Draft } from "@/lib/gm-help-calc";

const btn = "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-semibold";
const main = "inline-flex min-h-11 items-center gap-1.5 rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white";
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";

export function TellDraft({ draft, hi }: { draft: Draft; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState(draft);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState("");
  const say = (t: string) => { setNote(t); setTimeout(() => setNote((x) => (x === t ? "" : x)), 6000); };
  const copy = async (words: string) => { try { await navigator.clipboard.writeText(words); return true; } catch { return false; } };
  async function go(what: "gmail" | "mail" | "wa") {
    setBad("");
    const phone = what === "wa" && d.to ? waPhone(d.to) : "";
    if (what === "wa" ? d.to && !phone : d.to && !isMail(d.to.trim())) { setBad(what === "wa" ? T("This mobile number does not look right.", "यह मोबाइल नंबर सही नहीं लगता।") : T("This e-mail address does not look right.", "यह e-mail का पता सही नहीं लगता।")); return; }
    const x = what === "gmail" ? gmailLink({ ...d, to: d.to.trim() }) : what === "mail" ? mailtoLink({ ...d, to: d.to.trim() }) : waLink({ ...d, to: phone });
    if (!x.whole && (await copy(d.body))) say(T("It is long, so the words are copied: paste them there.", "बात लंबी है, इसलिए copy कर दी है: वहाँ paste कर दें।"));
    if (what === "mail") window.location.href = x.href; else window.open(x.href, "_blank", "noopener,noreferrer");
  }
  function print() {
    const w = window.open("", "_blank", "width=800,height=900");
    if (!w) { say(T("Allow pop-ups to print.", "Print के लिए pop-up की इजाज़त दें।")); return; }
    const p = w.document.createElement("pre");
    p.textContent = d.body; p.style.cssText = "white-space:pre-wrap;font:15px/1.7 'Noto Sans Devanagari',Georgia,serif;margin:48px";
    w.document.title = d.subject || "Letter"; w.document.body.appendChild(p); w.focus(); w.print();
  }
  const phoneApp = typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent);
  const letter = d.what === "letter", message = d.what === "message";
  return (
    <div className="space-y-2.5 rounded-2xl border border-brand/40 bg-surface p-3.5">
      {!letter && <input value={d.to} onChange={(e) => { setD({ ...d, to: e.target.value }); setBad(""); }} maxLength={120} inputMode={message ? "tel" : "email"} aria-label={message ? T("Mobile number", "मोबाइल नंबर") : T("To", "किसे")} placeholder={message ? T("Mobile number (or pick in WhatsApp)", "मोबाइल नंबर (या WhatsApp में चुन लें)") : T("To: e-mail address", "किसे: e-mail का पता")} className={box} />}
      {!message && <input value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} maxLength={150} aria-label={T("Subject", "विषय")} placeholder={T("Subject", "विषय")} className={`${box} font-semibold`} />}
      <textarea value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} maxLength={4000} rows={Math.min(14, Math.max(4, Math.ceil(d.body.length / 55) + d.body.split("\n").length))} aria-label={T("The text", "पूरी बात")} className={`${box} leading-relaxed`} />
      {bad && <p role="alert" className="text-xs font-semibold text-danger">{bad}</p>}
      <div className="flex flex-wrap gap-2">
        {message ? <button type="button" onClick={() => void go("wa")} className={main}><MessageCircle className="h-4 w-4" />{T("Open in WhatsApp", "WhatsApp में खोलें")}</button>
          : letter ? <button type="button" onClick={print} className={main}><Printer className="h-4 w-4" />{T("Print or PDF", "Print या PDF")}</button>
          : <button type="button" onClick={() => void go(phoneApp ? "mail" : "gmail")} className={main}><Mail className="h-4 w-4" />{phoneApp ? T("Open in the mail app", "Mail app में खोलें") : T("Open in Gmail", "Gmail में खोलें")}</button>}
        {!message && !phoneApp && <button type="button" onClick={() => void go(letter ? "gmail" : "mail")} className={btn}>{letter ? "Gmail" : T("Another mail app", "दूसरी mail app")}</button>}
        <button type="button" onClick={() => void copy(message || !d.subject ? d.body : `${d.subject}\n\n${d.body}`).then((ok) => say(ok ? T("Copied", "Copy हो गया") : T("Could not copy", "Copy नहीं हुआ")))} className={btn}>{note === "Copied" || note === "Copy हो गया" ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}{T("Copy", "Copy करें")}</button>
      </div>
      <p aria-live="polite" className="text-[11px] text-muted">{note || (letter ? T("Change any word here.", "यहाँ कोई भी शब्द बदल सकते हैं।") : T("Change any word here. It goes only when you press Send there.", "यहाँ कोई भी शब्द बदल सकते हैं। वहाँ Send दबाने पर ही जाएगा।"))}</p>
    </div>
  );
}
