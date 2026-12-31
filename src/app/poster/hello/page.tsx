"use client";
// Setting up a new account by talking to the AI Manager (owner, 25 Dec 2026), one short question at a time, tapped, typed or spoken.
// The road (owner, 27 Dec 2026): the language first, two big buttons; then "What do you do?", the same for everybody, with the same boxes
// as the form (components/poster/kind-step.tsx); every question after it is in the words of that work, and one that does not fit is not
// asked (lib/setup-chat.ts). Each answer is kept as it is given (26 Dec 2026), on the account where the form's own autosave keeps it, so
// a person who leaves and comes back goes on from the next question. The last "Yes" (/api/setup/chat) opens the Make screen, as after
// the form. The form stays one tap away.
// The mic is the AI Manager's own (components/poster/use-mic.ts): it stays on until it is tapped, and says why when it cannot listen. The
// one this page had before stopped at the first silence and told nobody.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, Mic, Send, Sparkles, Square } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT, type UiLang } from "@/lib/poster-i18n";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { KindStep } from "@/components/poster/kind-step";
import { useMic, type MicTrouble, type Voice } from "@/components/poster/use-mic";
import { categoryOf } from "@/lib/poster-categories";
import { ownName, whoOf } from "@/lib/who-kind";
import { afterAnswer, cleanFacts, hello, keepBusinessOf, keptChanged, mergeFacts, missingOf, nextQuestion, tradeChoices, workOf, type Choice, type SetupFacts } from "@/lib/setup-chat";

type Msg = { role: "assistant" | "user"; text: string };
type Said = { facts?: SetupFacts; reply?: string; choices?: Choice[]; error?: string };
/** What the chat knows, kept on this phone too (timings and the starting year have no place on the account before the profile is made). */
const draftKey = (uid: string) => `hello-draft:${uid}`;
const KEPT_KEYS = ["category", "business", "trade", "city", "address", "about"] as const;

export default function HelloPage() {
  const router = useRouter();
  const { lang, setLang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  /** "lang": the first screen, the two languages. "talk": the questions. */
  const [stage, setStage] = useState<"load" | "lang" | "talk">("load");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [facts, setFacts] = useState<SetupFacts>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "say" | "save">("");
  const [err, setErr] = useState("");
  /** The nearest kinds for what they said, when it does not name one clearly; "none of these" opens the boxes. */
  const [near, setNear] = useState<Choice[]>([]);
  const [boxes, setBoxes] = useState(false);
  const [person, setPerson] = useState("");
  /** An account that was set up before (it has a poster profile): its answers are kept on this phone only, and its saved details
   *  change on the last "Yes", as before. A new account's answers go on the account at once. */
  const setUp = useRef(false);
  const uid = useRef(""), keeping = useRef<Promise<void>>(Promise.resolve());
  const end = useRef<HTMLDivElement | null>(null);
  const [trouble, setTrouble] = useState<MicTrouble | "">("");
  const mic = useMic(setText, setTrouble);

  /** One answer kept: on this phone at once, and what changed of it on the account (as the form's autosave does), one write after the
   *  other. A failed write loses nothing: the phone has it and the last "Yes" writes it all. */
  const keep = (f: SetupFacts, before: SetupFacts) => {
    try { if (uid.current) localStorage.setItem(draftKey(uid.current), JSON.stringify({ v: 1, at: Date.now(), facts: f })); } catch { /* storage off */ }
    if (setUp.current || !keptChanged(before, f)) return;
    const changed: SetupFacts = {};
    for (const k of KEPT_KEYS) if (f[k] && f[k] !== before[k]) changed[k] = f[k];
    keeping.current = keeping.current.then(async () => {
      const sb = getBrowserSupabase(); if (!sb) return;
      const u = (await sb.auth.getUser()).data.user; if (!u) return;
      const old = ((u.user_metadata ?? {}) as { business?: Record<string, unknown> }).business ?? {};
      await sb.auth.updateUser({ data: { business: keepBusinessOf(old, changed) } });
    }).catch(() => undefined);
  };

  useEffect(() => { (async () => {
    if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent("/poster/hello")}`); return; }
    const [r, user] = await Promise.all([
      api<{ name?: string; facts?: SetupFacts; hasProfile?: boolean; error?: string }>("/api/setup/chat", { fresh: true }).catch(() => null),
      Promise.resolve(getBrowserSupabase()?.auth.getUser()).then((x) => x?.data.user ?? null).catch(() => null),
    ]);
    uid.current = user?.id ?? ""; setUp.current = !r?.ok || !!r.data.hasProfile;
    // What this phone kept of an unfinished talk (7 days): it only fills what the account does not have, the account's own wins.
    let mine: SetupFacts = {};
    try {
      const d = JSON.parse((uid.current && localStorage.getItem(draftKey(uid.current))) || "null") as { v?: number; at?: number; facts?: unknown } | null;
      if (d?.v === 1 && Date.now() - (d.at ?? 0) < 7 * 86_400_000) mine = cleanFacts(d.facts);
    } catch { /* a bad draft is ignored */ }
    const f = mergeFacts(mine, r?.ok ? r.data.facts ?? {} : {});
    setPerson(r?.ok ? r.data.name ?? "" : ""); setFacts(f);
    if (missingOf(f)[0] === "kind") setNear(tradeChoices(f.trade ?? "", f.business ?? "").choices);
    // Back in the middle of a talk: the language was chosen then, it goes on in it.
    if (Object.keys(mine).length) { setMsgs([{ role: "assistant", text: hello(r?.ok ? r.data.name ?? "" : "", f, hi) }]); setStage("talk"); return; }
    // Asked once (part D of the final review, 31 Dec 2026): a person who chose the language on sign-up or login (the switch at the top
    // of both, the app's own stored choice) is not asked again here; the talk opens in it. Nobody chose yet: the two big buttons, as
    // before. It can be changed any time on the Set-up page and in the menu.
    let chosen: UiLang | "" = "";
    try { const v = localStorage.getItem("akp-ui-lang"); if (v === "hi" || v === "en") chosen = v; } catch { /* storage off */ }
    if (chosen) { mic.pick(chosen === "hi" ? "hi-IN" : "en-IN"); setMsgs([{ role: "assistant", text: hello(r?.ok ? r.data.name ?? "" : "", f, chosen === "hi") }]); setStage("talk"); }
    else setStage("lang");
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // "nearest": the box to answer in and the choices stay in sight, the page does not jump past them.
  useEffect(() => { if (msgs.length > 1) end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [msgs, busy]);

  /** The first tap: the language of the questions, of the app from here on, and of the mic. */
  function begin(l: UiLang) {
    setLang(l); mic.pick(l === "hi" ? "hi-IN" : "en-IN");
    setMsgs([{ role: "assistant", text: hello(person, facts, l === "hi") }]);
    setStage("talk");
  }
  /** What an answer changes, whoever gave it (a tap or the AI's reading): kept, said back, and the next question. */
  function goOn(f: SetupFacts, before: SetupFacts, saidBack = "") {
    setFacts(f); keep(f, before); setBoxes(false);
    setMsgs((m) => [...m, { role: "assistant", text: [saidBack, nextQuestion(f, hi)].filter(Boolean).join("\n") }]);
  }
  /** A kind tapped: in the boxes, or among the nearest ones. */
  function pickKind(key: string, words = "") {
    const f = cleanFacts({ ...facts, category: key, trade: key === "other" ? words || facts.trade : words });
    if (!words && key !== "other") delete f.trade;
    // A leader has no business name: one kept from an earlier choice does not follow them.
    if (ownName(key) && !ownName(facts.category) && facts.category) delete f.business;
    setErr(""); setNear([]);
    setMsgs((m) => [...m, { role: "user", text: words || (hi ? categoryOf(key)?.hi : categoryOf(key)?.en) || key }]);
    goOn(f, facts);
  }

  const send = useCallback(async (given?: string) => {
    if (busy) return;
    const said = (given ?? (mic.listening ? await mic.finish() : text)).trim();
    if (!said) return;
    mic.stop();
    setErr(""); setTrouble(""); setBusy("say"); setText("");
    const history = msgs.slice(-10);
    setMsgs((m) => [...m, { role: "user", text: said }]);
    const r = await api<Said>("/api/setup/chat", { method: "POST", json: { action: "say", text: said, facts, history, lang } }).catch(() => null);
    if (r?.ok) {
      const f = r.data.facts ?? facts;
      setNear(missingOf(f)[0] === "kind" ? r.data.choices ?? [] : []);
      goOn(f, facts, r.data.reply);
    } else { setText(said); setMsgs((m) => m.slice(0, -1)); setErr(r?.data?.error || T("No answer came. Check the internet and send it again.", "जवाब नहीं आया। इंटरनेट देखकर फिर भेजें।")); }
    setBusy("");
  }, [text, busy, msgs, facts, lang, hi, mic]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (busy) return;
    setErr(""); setBusy("save"); mic.stop();
    await keeping.current;   // an answer still on its way must not land after this
    const r = await api<{ ok?: boolean; next?: string; error?: string }>("/api/setup/chat", { method: "POST", json: { action: "save", facts, lang } }).catch(() => null);
    if (r?.ok && r.data.next) { try { if (uid.current) localStorage.removeItem(draftKey(uid.current)); } catch { /* */ } router.push(r.data.next); return; }
    setErr(r?.data?.error || T("Could not save. Try again.", "Save नहीं हुआ। फिर कोशिश करें।")); setBusy("");
  }
  function hear() {
    setTrouble("");
    if (mic.listening) { mic.stop(); return; }
    mic.start(text);
  }
  const TROUBLE: Record<MicTrouble, string> = {
    none: T("This browser cannot listen. Open Shubhora in Chrome, or type your answer.", "यह browser सुन नहीं सकता। Shubhora को Chrome में खोलें, या लिखकर बताएँ।"),
    denied: T("The microphone is blocked. Tap the lock beside the web address, allow the microphone, then tap the mic again.", "माइक बंद है। ऊपर address के पास ताले पर दबाकर microphone की इजाज़त दें, फिर माइक दबाएँ।"),
    offline: T("Speaking needs the internet. Check it and tap the mic again, or type.", "बोलने के लिए इंटरनेट चाहिए। देखकर माइक फिर दबाएँ, या लिखें।"),
    start: T("The mic did not start. Tap it once more, or type.", "माइक शुरू नहीं हुआ। एक बार फिर दबाएँ, या लिखें।"),
  };

  const ask = missingOf(facts)[0];
  const openBoxes = boxes || (ask === "trade" && facts.category !== "other") || (ask === "kind" && !near.some((c) => c.key !== "other"));
  const row = (label: string, v?: string, change?: () => void) => (v ? <p className="text-sm"><span className="text-muted">{label}: </span><span className="font-semibold">{v}</span>{change && <button type="button" onClick={change} className="ml-2 text-xs font-semibold text-brand-ink underline underline-offset-2">{T("Change", "बदलें")}</button>}</p> : null);
  const chip = "min-h-[44px] rounded-full border border-border bg-surface px-4 py-2 text-left text-sm font-semibold hover:border-brand";

  if (stage === "load") return <p className="py-24 text-center text-sm text-muted"><LoaderCircle className="mx-auto h-6 w-6 animate-spin" /></p>;
  if (stage === "lang") return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center gap-6 py-6 text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full grad-brand text-white shadow-float"><Sparkles className="h-8 w-8" /></span>
      <h1 className="text-2xl font-bold leading-snug"><span lang="hi">अपनी भाषा चुनें</span><span lang="en" className="mt-1 block text-base font-semibold text-muted">Choose your language</span></h1>
      <div className="grid gap-3">
        {([["hi", "हिंदी", "हिंदी में बात करें"], ["en", "English", "Talk in English"]] as [UiLang, string, string][]).map(([l, name, line]) => (
          <button key={l} type="button" lang={l} onClick={() => begin(l)} className="flex w-full items-center gap-3 rounded-2xl border-2 border-border bg-surface px-5 py-4 text-left shadow-card transition-colors hover:border-brand focus-visible:border-brand">
            <span className="min-w-0 flex-1"><span className="block text-xl font-bold">{name}</span><span className="block text-sm text-muted">{line}</span></span><ArrowRight className="h-5 w-5 shrink-0 text-brand-ink" />
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col gap-3 py-4">
      <header className="flex items-center gap-2">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full grad-brand text-white"><Sparkles className="h-5 w-5" /></span>
        <h1 className="min-w-0 flex-1 text-base font-bold">AI Manager</h1>
        <Link href="/poster/onboard" className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted">{T("Fill a form", "फ़ॉर्म से भरें")}</Link>
      </header>

      <div className="flex-1 space-y-2.5">
        <div className="space-y-2.5" aria-live="polite">
          {msgs.map((m, i) => <p key={i} className={`w-fit max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-base ${m.role === "user" ? "ml-auto grad-brand text-white" : "border border-border bg-surface"}`}>{m.text}</p>)}
          {busy === "say" && <p className="w-fit rounded-2xl border border-border bg-surface px-4 py-3"><LoaderCircle className="h-4 w-4 animate-spin text-muted" /><span className="sr-only">{T("Reading", "पढ़ रहा हूँ")}</span></p>}
        </div>
        {!busy && openBoxes && <KindStep hi={hi} value={boxes ? facts.category ?? "" : ""} custom="" onPick={(k) => pickKind(k)} onWords={(w) => void send(w)} otherWords={() => undefined} />}
        {!busy && !openBoxes && ask === "kind" && (
          <div className="flex flex-wrap gap-2">
            {near.filter((c) => c.key !== "other").map((c) => <button key={c.key} type="button" onClick={() => pickKind(c.key, facts.trade)} className={chip}>{hi ? c.hi : c.en}</button>)}
            <button type="button" onClick={() => setBoxes(true)} className={`${chip} text-muted`}>{T("None of these", "इनमें से कोई नहीं")}</button>
          </div>
        )}
        {!busy && !openBoxes && ask === "business" && person && whoOf(facts.category) !== "org" && whoOf(facts.category) !== "agent" && (
          <button type="button" onClick={() => { const f = afterAnswer(facts, { business: person }); setMsgs((m) => [...m, { role: "user", text: person }]); goOn(f, facts); }} className={chip}>{T(`In my own name: ${person}`, `मेरे नाम से: ${person}`)}</button>
        )}
        {!openBoxes && !ask && (
          <section className="space-y-3 rounded-2xl border border-brand/40 bg-brand-soft p-4">
            <div className="space-y-1.5">
              {row(T("Name", "नाम"), facts.business || person)}
              {row(T("Work", "काम"), workOf(facts, hi) || T("Other", "अन्य"), () => setBoxes(true))}
              {facts.category && facts.category !== "other" && facts.trade && row(T("Kind", "प्रकार"), hi ? categoryOf(facts.category)?.hi : categoryOf(facts.category)?.en)}
              {row(whoOf(facts.category) === "leader" ? T("Area", "क्षेत्र") : T("City", "शहर"), facts.city)}{row(T("Address", "पता"), facts.address)}{row(T("Timings", "समय"), facts.hours)}{row(T("Since", "कब से"), facts.since)}{row(T("About", "परिचय"), facts.about)}
            </div>
            <button type="button" disabled={!!busy} onClick={() => void save()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand py-3.5 text-base font-semibold text-white disabled:opacity-60">{busy === "save" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : null}{T("Yes, go on", "हाँ, आगे बढ़ें")} <ArrowRight className="h-5 w-5" /></button>
            <p className="text-xs text-muted">{T("Something wrong? Tell me below what to change.", "कुछ ग़लत है? नीचे बता दें क्या बदलना है।")}</p>
          </section>
        )}
        <div ref={end} />
      </div>

      {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">{err}</p>}
      {trouble && <p role="alert" className="rounded-xl border border-amber/50 bg-amber/10 px-3 py-2 text-sm">{TROUBLE[trouble]}</p>}
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="sticky bottom-2 rounded-2xl border border-border bg-surface p-2 shadow-float">
        {mic.listening && (
          <div className="flex items-center gap-2 px-2 pb-1.5 text-xs font-semibold text-danger" role="status">
            <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />{T("Listening, speak now", "सुन रहा हूँ, बोलिए")}
            <span className="ml-auto inline-flex rounded-full border border-border p-0.5 text-muted">
              {([["hi-IN", "हिंदी"], ["en-IN", "English"]] as [Voice, string][]).map(([v, label]) => <button key={v} type="button" aria-pressed={mic.voice === v} onClick={() => mic.pick(v)} className={`rounded-full px-2.5 py-1 ${mic.voice === v ? "bg-brand text-white" : ""}`}>{label}</button>)}
            </span>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label className="sr-only" htmlFor="hello-box">{T("Your answer", "आपका जवाब")}</label>
          <textarea id="hello-box" rows={1} value={text} disabled={busy === "save"} onChange={(e) => setText(e.target.value.slice(0, 600))} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            placeholder={ask === "trade" ? T("Or type / speak here", "या यहाँ लिखें / बोलें") : T("Type or speak", "लिखें या बोलें")} className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-base outline-none" />
          {mic.can !== false && <button type="button" onClick={hear} disabled={!!busy} aria-pressed={mic.listening} aria-label={mic.listening ? T("Stop listening", "सुनना बंद करें") : T("Speak your answer", "बोलकर बताएँ")} className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border disabled:opacity-50 ${mic.listening ? "border-danger bg-danger text-white" : "border-border"}`}>{mic.listening ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}</button>}
          <button type="submit" disabled={(!text.trim() && !mic.listening) || !!busy} aria-label={T("Send", "भेजें")} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl grad-brand text-white disabled:opacity-50"><Send className="h-5 w-5" /></button>
        </div>
      </form>
    </div>
  );
}
