"use client";
// Google Forms from here (owner, 27 Dec 2026: "गूगल फॉर्म कनेक्ट नहीं करना आता तो कर दे"): say what the form is for, the AI writes the
// questions, one press makes it in the owner's own Google Drive. Answers come into the CRM by themselves. API: /api/google/forms.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, Copy, ExternalLink, FileSpreadsheet, LoaderCircle, MessageCircle, Pause, Play, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { asksPhone, MAX_QUESTIONS, type FormDraft, type QKind, type Question } from "@/lib/gform-calc";

type Made = { id: string; title: string; link: string; edit: string; at: string; count: number; sheet: string; on: boolean; phone: boolean; note: string };
type Data = { ready: boolean; configured: boolean; login: "none" | "ok" | "reconnect"; draft: FormDraft | null; forms: Made[] };
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface2 px-3 py-2 text-xs font-semibold disabled:opacity-60";
const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface2";
const KINDS: [QKind, string, string][] = [["short", "Short answer", "छोटा जवाब"], ["long", "Long answer", "लंबा जवाब"], ["one", "Pick one", "एक चुनें"], ["many", "Tick several", "कई चुनें"], ["date", "Date", "तारीख"]];
const IDEAS: [string, string][] = [["Customer enquiry", "Customer की पूछताछ"], ["Booking", "Booking"], ["Feedback after a purchase", "ख़रीद के बाद feedback"], ["Job application", "नौकरी का आवेदन"], ["Order", "Order"]];

export default function GoogleFormsPage() {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [fail, setFail] = useState(false);
  const [f, setF] = useState<FormDraft | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    setFail(false);
    const r = await api<Data>("/api/google/forms", { fresh: true }).catch(() => null);
    if (!r?.ok) { setFail(true); return; }
    setD(r.data); setF((x) => x ?? r.data.draft);
  }, []);
  useEffect(() => { void (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/google/forms"); return; }
    if (new URLSearchParams(window.location.search).get("google") === "error") setErr(T("Google login did not go through. Try again and tick the permission for files.", "Google login पूरा नहीं हुआ। फिर करें और फ़ाइल वाली इजाज़त पर ✓ लगाएँ।"));
    void load();
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, router]);

  const call = async <R,>(what: string, body: Record<string, unknown>): Promise<R | null> => {
    setBusy(what); setErr(""); setNote("");
    const r = await api<R & { error?: string }>("/api/google/forms", { method: "POST", body: JSON.stringify({ ...body, lang: hi ? "hi" : "en" }) }).catch(() => null);
    setBusy("");
    if (r?.ok) return r.data;
    setErr(r?.data?.error ?? T("No internet. Try again.", "Internet नहीं है। फिर करें।"));
    if (r?.status === 409) void load();
    return null;
  };
  const write = async (w: string) => { const r = await call<{ draft: FormDraft }>("draft", { do: "draft", words: w }); if (r) { setF(r.draft); setWords(""); } };
  const toGoogle = async () => {
    if (f && !(await call("login", { do: "save", draft: f }))) return;
    setBusy("login");
    const r = await api<{ url?: string; error?: string }>("/api/google/connect", { method: "POST", body: JSON.stringify({ for: "files", return_to: "/poster/google/forms" }) }).catch(() => null);
    if (r?.ok && r.data.url) { window.location.href = r.data.url; return; }
    setBusy(""); setErr(r?.data?.error ?? T("Could not open Google. Try again.", "Google नहीं खुला। फिर करें।"));
  };
  const make = async () => {
    const r = await call<{ form: { id: string } }>("make", { do: "make", draft: f });
    if (r) { setF(null); setNote(T("Your form is ready. Send its link.", "Form बन गया। इसका link भेजें।")); void load(); }
  };
  const copy = async (m: Made) => { try { await navigator.clipboard.writeText(m.link); setCopied(m.id); setTimeout(() => setCopied(""), 1500); } catch { setErr(T("Could not copy.", "Copy नहीं हुआ।")); } };
  const pull = async () => { const r = await call<{ added: number; failed: number }>("pull", { do: "pull" }); if (r) { setNote(r.added ? T(`${r.added} new answers.`, `${r.added} नए जवाब आए।`) : r.failed ? "" : T("No new answers.", "नया जवाब नहीं है।")); void load(); } };
  const sheet = async (m: Made) => { const r = await call<{ sheet: string }>(`sheet:${m.id}`, { do: "sheet", id: m.id }); if (r) { setNote(T("The Sheet is made. Every answer goes into it.", "Sheet बन गई। हर जवाब इसमें जाएगा।")); void load(); } };
  const setQ = (i: number, p: Partial<Question>) => setF((x) => (x ? { ...x, questions: x.questions.map((q, n) => (n === i ? { ...q, ...p } : q)) } : x));

  const head = (
    <div className="mb-3 flex items-center gap-1">
      <button type="button" onClick={() => goBack(router, "/poster")} aria-label={T("Back", "पीछे")} className="-ml-2 grid h-11 w-9 place-items-center"><ChevronLeft className="h-5 w-5" /></button>
      <h1 className="text-lg font-bold">Google Form</h1>
    </div>
  );
  if (fail) return <main className="mx-auto max-w-2xl px-4 py-4">{head}<button type="button" onClick={() => void load()} className={ghost}>{T("Could not load. Try again.", "नहीं खुला। फिर कोशिश करें।")}</button></main>;
  if (!d) return <main className="mx-auto max-w-2xl px-4 py-4">{head}<LoaderCircle className="h-5 w-5 animate-spin text-muted" /></main>;
  const off = !d.ready || !d.configured, linked = d.login === "ok";
  return (
    <main className="mx-auto max-w-2xl space-y-3 px-4 py-4">
      {head}
      {err && <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm">{err}</p>}
      {note && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm"><Check className="h-4 w-4 shrink-0 text-emerald-600" />{note}</p>}
      {off && <p className="rounded-xl border bg-surface p-3 text-sm">{T("This will be ready in a little while.", "यह सुविधा कुछ देर में चालू होगी।")}</p>}

      {!off && !f && (
        <section className="rounded-2xl border bg-surface p-4">
          <h2 className="text-sm font-semibold">{T("What is the form for?", "Form किसलिए चाहिए?")}</h2>
          <textarea value={words} onChange={(e) => setWords(e.target.value)} rows={2} maxLength={600} aria-label={T("What is the form for?", "Form किसलिए चाहिए?")} placeholder={T("For example: people who want a free water test", "जैसे: जिन्हें पानी की free जाँच करानी है")} className={`${box} mt-2`} />
          <div className="mt-2 flex flex-wrap gap-2">{IDEAS.map(([en, h]) => <button key={en} type="button" disabled={!!busy} onClick={() => void write(hi ? h : en)} className="min-h-10 rounded-full border border-border bg-surface2 px-3 py-2 text-xs font-semibold disabled:opacity-60">{hi ? h : en}</button>)}</div>
          <button type="button" disabled={!!busy || words.trim().length < 3} onClick={() => void write(words)} className={`${btn} mt-3`}>{busy === "draft" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Write the questions", "सवाल लिख दो")}</button>
        </section>
      )}

      {!off && f && (
        <section className="space-y-3 rounded-2xl border bg-surface p-4">
          <input value={f.title} maxLength={100} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label={T("Form's name", "Form का नाम")} className={`${box} font-semibold`} />
          <textarea value={f.about} maxLength={600} rows={2} onChange={(e) => setF({ ...f, about: e.target.value })} aria-label={T("A line about it", "इसके बारे में एक line")} className={box} />
          <ol className="space-y-2">{f.questions.map((q, i) => (
            <li key={i} className="rounded-xl border border-border p-3">
              <div className="flex items-start gap-1">
                <input value={q.title} maxLength={200} onChange={(e) => setQ(i, { title: e.target.value })} aria-label={T(`Question ${i + 1}`, `सवाल ${i + 1}`)} className={box} />
                <button type="button" onClick={() => setF({ ...f, questions: f.questions.filter((_, n) => n !== i) })} aria-label={T("Remove this question", "यह सवाल हटाएँ")} className={icon}><X className="h-4 w-4" /></button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                {q.role === "name" || q.role === "phone" ? <span className="text-muted">{q.role === "phone" ? T("Becomes the customer's number in the CRM", "CRM में customer का number बनेगा") : T("Becomes the customer's name", "Customer का नाम बनेगा")}</span>
                  : <select value={q.kind} onChange={(e) => setQ(i, { kind: e.target.value as QKind })} aria-label={T("Kind of answer", "जवाब कैसा")} className="min-h-10 rounded-lg border border-border bg-bg px-2">{KINDS.map(([k, en, h]) => <option key={k} value={k}>{hi ? h : en}</option>)}</select>}
                {q.role !== "phone" && <label className="flex min-h-10 items-center gap-1.5"><input type="checkbox" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })} className="h-4 w-4" />{T("Must be answered", "भरना ज़रूरी")}</label>}
              </div>
              {(q.kind === "one" || q.kind === "many") && <textarea value={q.options.join("\n")} rows={Math.min(6, Math.max(2, q.options.length))} onChange={(e) => setQ(i, { options: e.target.value.split("\n").slice(0, 20) })} aria-label={T("Choices, one on each line", "विकल्प, हर line में एक")} placeholder={T("Choices, one on each line", "विकल्प, हर line में एक")} className={`${box} mt-2`} />}
            </li>))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {f.questions.length < MAX_QUESTIONS && <button type="button" onClick={() => setF({ ...f, questions: [...f.questions, { title: "", kind: "short", options: [], required: false, role: "" }] })} className={ghost}><Plus className="h-4 w-4" />{T("Add a question", "सवाल जोड़ें")}</button>}
            <button type="button" onClick={() => { setF(null); setErr(""); }} className={ghost}>{T("Start again", "नए सिरे से")}</button>
          </div>
          {!asksPhone(f) && <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">{T("There is no mobile number in it, so the answers will not become customers in the CRM.", "इसमें mobile number नहीं है, इसलिए जवाब CRM में customer नहीं बनेंगे।")}{" "}<button type="button" className="font-semibold text-brand" onClick={() => setF({ ...f, questions: [{ title: T("Mobile number", "Mobile number"), kind: "short", options: [], required: true, role: "phone" }, ...f.questions].slice(0, MAX_QUESTIONS) as Question[] })}>{T("Add it", "जोड़ दें")}</button></p>}
          {linked ? <button type="button" disabled={!!busy} onClick={() => void make()} className={btn}>{busy === "make" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Make the Google Form", "Google Form बनाएँ")}</button>
            : <><button type="button" disabled={!!busy} onClick={() => void toGoogle()} className={btn}>{busy === "login" && <LoaderCircle className="h-4 w-4 animate-spin" />}{d.login === "reconnect" ? T("Log in to Google again", "Google से दोबारा login करें") : T("Log in to Google", "Google से login करें")}</button>
              <p className="text-center text-[11px] text-muted">{T("Shubhora can only see the forms and sheets it makes, nothing else in your Drive.", "Shubhora सिर्फ़ अपने बनाए form और sheet देखता है, आपकी Drive की और कोई चीज़ नहीं।")}</p></>}
        </section>
      )}

      {d.forms.length > 0 && (
        <section className="rounded-2xl border bg-surface p-4">
          <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{T("My forms", "मेरे forms")}</h2>
            {linked ? <button type="button" disabled={!!busy} onClick={() => void pull()} className={ghost}><RefreshCw className={`h-4 w-4 ${busy === "pull" ? "animate-spin" : ""}`} />{T("New answers", "नए जवाब")}</button>
              : <button type="button" disabled={!!busy} onClick={() => void toGoogle()} className={ghost}>{T("Log in to Google again", "Google से दोबारा login करें")}</button>}</div>
          <ul className="divide-y divide-border">{d.forms.map((m) => (
            <li key={m.id} className="py-3">
              <p className="text-sm font-semibold">{m.title}</p>
              <p className="text-xs text-muted">{T(`${m.count} answers`, `${m.count} जवाब`)}{m.on ? (m.phone ? T(" · go into the CRM by themselves", " · अपने आप CRM में जाते हैं") : T(" · no mobile number asked", " · mobile number नहीं पूछा")) : T(" · not coming into Shubhora", " · Shubhora में नहीं आ रहे")}</p>
              {m.note && <p className="mt-1 text-xs text-rose-600">{T("The last answers could not be brought in. It is tried again every 15 minutes.", "पिछले जवाब नहीं आ पाए। हर 15 मिनट में फिर कोशिश होती है।")}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => void copy(m)} className={ghost}>{copied === m.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied === m.id ? T("Copied", "Copy हो गया") : T("Copy link", "Link copy करें")}</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(`${m.title}\n${m.link}`)}`} target="_blank" rel="noopener noreferrer" className={ghost}><MessageCircle className="h-4 w-4" />WhatsApp</a>
                {m.sheet ? <a href={m.sheet} target="_blank" rel="noopener noreferrer" className={ghost}><FileSpreadsheet className="h-4 w-4" />{T("Open the Sheet", "Sheet खोलें")}</a>
                  : linked && <button type="button" disabled={!!busy} onClick={() => void sheet(m)} className={ghost}>{busy === `sheet:${m.id}` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}{T("Answers in a Google Sheet", "जवाब Google Sheet में")}</button>}
                <a href={m.edit} target="_blank" rel="noopener noreferrer" className={ghost}><ExternalLink className="h-4 w-4" />{T("Open in Google", "Google में खोलें")}</a>
                <button type="button" disabled={!!busy} onClick={() => void (async () => { if (await call("on", { do: m.on ? "off" : "on", id: m.id })) void load(); })()} aria-label={m.on ? T("Stop bringing answers in", "जवाब लाना रोकें") : T("Bring answers in again", "जवाब फिर लाएँ")} className={icon}>{m.on ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                <button type="button" disabled={!!busy} onClick={() => void (async () => { if (await confirmSheet({ title: T("Take it off this list?", "इस list से हटाएँ?"), body: T("The form and its answers stay in your Google Drive. New answers will not come into the CRM.", "Form और उसके जवाब आपकी Google Drive में रहेंगे। नए जवाब CRM में नहीं आएँगे।"), ok: T("Remove", "हटाएँ"), danger: true }) && (await call("forget", { do: "forget", id: m.id }))) void load(); })()} aria-label={T("Take off this list", "इस list से हटाएँ")} className={icon}><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>))}
          </ul>
        </section>
      )}
    </main>
  );
}
