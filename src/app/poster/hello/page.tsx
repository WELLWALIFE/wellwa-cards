"use client";
// Setting up a new business by talking to the AI Manager (owner, 25 Dec 2026): one question at a time, typed or spoken, instead of the
// form. It asks the business's name, what it does and the city; shows what it understood; and saves only on the owner's yes
// (src/lib/setup-chat.ts, /api/setup/chat). Then the Make screen opens, as after the form. The form stays one tap away.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, Mic, Send, Sparkles, Square } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { hello, missingOf, nextQuestion, type Choice, type SetupFacts } from "@/lib/setup-chat";

type Msg = { role: "assistant" | "user"; text: string };
type Said = { facts?: SetupFacts; reply?: string; done?: boolean; picked?: string; choices?: Choice[]; error?: string };
type Recognizer = { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };
function speechCtor(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function HelloPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [facts, setFacts] = useState<SetupFacts>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "load" | "say" | "save">("load");
  const [err, setErr] = useState("");
  const [check, setCheck] = useState<{ picked: string; choices: Choice[] } | null>(null);
  const [cat, setCat] = useState("");
  const [hearing, setHearing] = useState(false);
  const [canHear, setCanHear] = useState(false);
  const rec = useRef<Recognizer | null>(null), end = useRef<HTMLDivElement | null>(null), base = useRef("");

  useEffect(() => { (async () => {
    if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent("/poster/hello")}`); return; }
    setCanHear(!!speechCtor());
    const r = await api<{ name?: string; facts?: SetupFacts; error?: string }>("/api/setup/chat", { fresh: true }).catch(() => null);
    const f = r?.ok ? r.data.facts ?? {} : {};
    setFacts(f); setMsgs([{ role: "assistant", text: hello(r?.ok ? r.data.name ?? "" : "", f, hi) }]);
    // Everything is known already (an account set up before): straight to the check.
    if (!missingOf(f).length) { const c = await api<Said>("/api/setup/chat", { method: "POST", json: { action: "say", text: T("Check what you have.", "जो पता है वह दिखाइए।"), facts: f, history: [], lang } }).catch(() => null); if (c?.ok && c.data.done) { setCheck({ picked: c.data.picked ?? "", choices: c.data.choices ?? [] }); setCat(c.data.picked ?? ""); } }
    setBusy("");
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, check, busy]);
  useEffect(() => () => { try { rec.current?.stop(); } catch { /* not started */ } }, []);

  const send = useCallback(async () => {
    const said = text.trim();
    if (!said || busy) return;
    try { rec.current?.stop(); } catch { /* not started */ }
    setErr(""); setBusy("say"); setText(""); setCheck(null);
    const history = msgs.slice(-10);
    setMsgs((m) => [...m, { role: "user", text: said }]);
    const r = await api<Said>("/api/setup/chat", { method: "POST", json: { action: "say", text: said, facts, history, lang } }).catch(() => null);
    if (r?.ok) {
      const f = r.data.facts ?? facts;
      setFacts(f); setMsgs((m) => [...m, { role: "assistant", text: r.data.reply || nextQuestion(f, hi) }]);
      if (r.data.done) { setCheck({ picked: r.data.picked ?? "", choices: r.data.choices ?? [] }); setCat(r.data.picked ?? ""); }
    } else { setText(said); setMsgs((m) => m.slice(0, -1)); setErr(r?.data?.error || T("No answer came. Check the internet and send it again.", "जवाब नहीं आया। इंटरनेट देखकर फिर भेजें।")); }
    setBusy("");
  }, [text, busy, msgs, facts, lang, hi]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (busy || !cat) return;
    setErr(""); setBusy("save");
    const r = await api<{ ok?: boolean; next?: string; error?: string }>("/api/setup/chat", { method: "POST", json: { action: "save", facts, category: cat, lang } }).catch(() => null);
    if (r?.ok && r.data.next) { router.push(r.data.next); return; }
    setErr(r?.data?.error || T("Could not save. Try again.", "Save नहीं हुआ। फिर कोशिश करें।")); setBusy("");
  }
  function hear() {
    if (hearing) { try { rec.current?.stop(); } catch { /* not started */ } return; }
    const Ctor = speechCtor(); if (!Ctor) return;
    const r = new Ctor(); rec.current = r; base.current = text ? `${text.trim()} ` : "";
    r.lang = hi ? "hi-IN" : "en-IN"; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => { let s = ""; for (let i = 0; i < e.results.length; i++) s += e.results[i][0]?.transcript ?? ""; setText((base.current + s).slice(0, 800)); };
    r.onend = () => setHearing(false); r.onerror = () => setHearing(false);
    try { r.start(); setHearing(true); } catch { setHearing(false); }
  }
  const row = (label: string, v?: string) => (v ? <p className="text-sm"><span className="text-muted">{label}: </span><span className="font-semibold">{v}</span></p> : null);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col gap-3 py-4">
      <header className="flex items-center gap-2">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full grad-brand text-white"><Sparkles className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1"><h1 className="text-base font-bold">{T("Set up with your AI Manager", "AI Manager के साथ सेटअप")}</h1><p className="text-xs text-muted">{T("Two or three questions. Nothing is saved until you say yes.", "दो-तीन सवाल। आपकी हाँ के बिना कुछ save नहीं होता।")}</p></div>
        <Link href="/poster/onboard" className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted">{T("Use the form", "फ़ॉर्म से भरें")}</Link>
      </header>

      <div className="flex-1 space-y-2" aria-live="polite">
        {busy === "load" && <p className="py-10 text-center text-sm text-muted"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin" />{T("One moment…", "एक पल…")}</p>}
        {msgs.map((m, i) => <p key={i} className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm ${m.role === "user" ? "ml-auto grad-brand text-white" : "border border-border bg-surface"}`}>{m.text}</p>)}
        {busy === "say" && <p className="max-w-[85%] rounded-2xl border border-border bg-surface px-3.5 py-2.5 text-sm text-muted"><LoaderCircle className="mr-1.5 inline h-4 w-4 animate-spin" />{T("Reading…", "पढ़ रहा हूँ…")}</p>}
        {check && (
          <section className="space-y-3 rounded-2xl border border-brand/40 bg-brand-soft p-4">
            <h2 className="text-sm font-bold">{T("This is what I understood", "मैंने यह समझा है")}</h2>
            <div className="space-y-1">{row(T("Business", "बिज़नेस"), facts.business)}{row(T("What you do", "आपका काम"), facts.trade)}{row(T("City", "शहर"), facts.city)}{row(T("Address", "पता"), facts.address)}{row(T("Timings", "समय"), facts.hours)}{row(T("Since", "कब से"), facts.since)}{row(T("About", "परिचय"), facts.about)}</div>
            <fieldset>
              <legend className="text-xs font-semibold">{T("Which kind of business fits best?", "कौन-सा प्रकार सबसे ठीक बैठता है?")}</legend>
              <div className="mt-1.5 flex flex-wrap gap-1.5">{check.choices.map((c) => <button key={c.key} type="button" aria-pressed={cat === c.key} onClick={() => setCat(c.key)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${cat === c.key ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{c.key === "other" ? T("None of these", "इनमें से कोई नहीं") : hi ? c.hi : c.en}</button>)}</div>
              {!cat && <p className="mt-1 text-xs text-muted">{T("Pick one to go on. You can change it later in Setup.", "आगे बढ़ने के लिए एक चुनें। बाद में सेटअप में बदल सकते हैं।")}</p>}
            </fieldset>
            <button type="button" disabled={!cat || !!busy} onClick={() => void save()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand py-3 text-sm font-semibold text-white disabled:opacity-50">{busy === "save" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{T("Yes, this is right: go on", "हाँ, यह सही है: आगे बढ़ें")} <ArrowRight className="h-4 w-4" /></button>
            <p className="text-xs text-muted">{T("Something wrong? Just tell me below what to change.", "कुछ ग़लत है? नीचे बता दें क्या बदलना है।")}</p>
          </section>
        )}
        <div ref={end} />
      </div>

      {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">{err}</p>}
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="sticky bottom-2 flex items-end gap-2 rounded-2xl border border-border bg-surface p-2 shadow-float">
        <label className="sr-only" htmlFor="hello-box">{T("Your answer", "आपका जवाब")}</label>
        <textarea id="hello-box" rows={1} value={text} disabled={busy === "load" || busy === "save"} onChange={(e) => setText(e.target.value.slice(0, 800))} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={hearing ? T("Listening… speak now", "सुन रहा हूँ… बोलिए") : T("Write your answer here", "अपना जवाब यहाँ लिखें")} className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-sm outline-none" />
        {canHear && <button type="button" onClick={hear} aria-pressed={hearing} aria-label={hearing ? T("Stop listening", "सुनना बंद करें") : T("Speak your answer", "बोलकर बताएँ")} className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${hearing ? "border-danger bg-danger text-white" : "border-border"}`}>{hearing ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}</button>}
        <button type="submit" disabled={!text.trim() || !!busy} aria-label={T("Send", "भेजें")} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl grad-brand text-white disabled:opacity-50"><Send className="h-5 w-5" /></button>
      </form>
    </div>
  );
}
