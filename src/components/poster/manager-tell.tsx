"use client";
// "Tell the manager, it does it" (owner, 24 Dec 2026: "app ke andar jo kuch karna ho, karana ho — sirf manager ko bol ke kara paaye"),
// the screen: one box to write or speak in. A question is answered from the records. A piece of work comes back as a card that says
// exactly what will change, and is done only on "Yes, do it"; where the card says so, it can be taken back afterwards.
// Used on AI Manager → Today and, through the round button, on every screen (components/poster/manager-dock.tsx).
// The server part is src/lib/gm-tell-server.ts; the rules and the words are src/lib/gm-tell-calc.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Copy, Download, LoaderCircle, Mic, RefreshCw, Send, Share2, Sparkles, Square, TriangleAlert, Undo2, X } from "lucide-react";
import { api, downloadPoster, shareFile } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import type { ProductSync } from "@/lib/card-personalize";
import type { Link as GoTo, Reply, Result, Shown } from "@/lib/gm-tell-calc";
import { isOwnName, useManagerName } from "@/components/poster/manager-name";

/* ---------------- is it there yet ---------------- */
let asking: Promise<boolean> | null = null;
/** Has the database step (migration 0129) run? Asked once a visit; a yes is remembered for the browser session. */
async function askReady(): Promise<boolean> {
  try { if (sessionStorage.getItem("gm-tell") === "1") return true; } catch { /* private mode */ }
  asking ??= api<{ ready?: boolean }>("/api/manager/tell", { fresh: true })
    .then((r) => { const yes = r.ok && r.data.ready === true; if (yes) { try { sessionStorage.setItem("gm-tell", "1"); } catch { /* ignore */ } } else if (!r.ok) asking = null; return yes; })
    .catch(() => { asking = null; return false; });
  return asking;
}
/** null = not known yet. `on`: false while nobody is signed in (nothing is asked then). */
export function useTellReady(on = true): boolean | null {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void askReady().then((v) => { if (live) setReady(v); });
    return () => { live = false; };
  }, [on]);
  return on ? ready : null;
}

/** The browser's speech recognition, where it exists (Chrome on Android, Safari): a mic beside the box. */
type Recognizer = { lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null; start: () => void; stop: () => void };
type Voice = "hi-IN" | "en-IN";
const joinSaid = (...parts: string[]) => parts.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ").slice(0, 600);
/** With nothing heard for this long the mic lets go by itself, so it is never left open for hours. */
const QUIET = 3 * 60_000;
/** The time now (asked only from a tap or an answer, never while the screen is drawn). */
const clock = () => Date.now();
function speechCtor(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type Act = "yes" | "no" | "undo" | "keep" | "drop";
/** One thing the owner said in this visit, and what came back. `full`: with what was said before, while a question is being answered. */
type Turn = { key: number; said: string; full: string; busy?: boolean; text?: string; link?: GoTo; ask?: string; ids?: string[]; notes?: { text: string; link?: GoTo }[] };

const linkCls = "inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-brand-ink";
/** A screen of the app, or (a poster) a file that opens beside it. */
function Go({ to }: { to: GoTo }) {
  return to.href.startsWith("/") ? <Link href={to.href} className={linkCls}>{to.label} →</Link> : <a href={to.href} target="_blank" rel="noopener noreferrer" className={linkCls}>{to.label} ↗</a>;
}

export function ManagerTell({ bare = false, focus = false, onChange }: { /** Inside the round button's sheet: no frame and no heading of its own. */ bare?: boolean; /** The cursor goes into the box (a computer only: on a phone the keyboard would cover the examples). */ focus?: boolean; /** Something was done: the screen around it reads its data again. */ onChange?: () => void }) {
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  // The owner's own name for the manager, where the box names it (components/poster/manager-name.ts).
  const mgrName = useManagerName();
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);                       // newest first
  const [rows, setRows] = useState<Record<string, Shown>>({});
  const [old, setOld] = useState<string[]>([]);                         // what it was told before this visit
  const [busy, setBusy] = useState("");                                 // "say" or "<action>:<id>"
  const [err, setErr] = useState("");
  const [cardErr, setCardErr] = useState<{ id: string; msg: string } | null>(null);
  const [site, setSite] = useState<Record<string, "going" | "bad" | "bad2">>({});   // a product change on its way to the website
  const [copied, setCopied] = useState("");
  const [showOld, setShowOld] = useState(false);
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLTextAreaElement | null>(null);

  const reload = useCallback(async () => {
    const r = await api<{ ready?: boolean; rows?: Shown[] }>("/api/manager/tell", { fresh: true }).catch(() => null);
    if (!r?.ok || !r.data.rows) return;
    const list = r.data.rows;
    setRows((m) => ({ ...m, ...Object.fromEntries(list.map((x) => [x.id, x])) }));
    setOld(list.map((x) => x.id));
    // A card that still waits for a yes, or a changed poster that waits to be kept, is shown without a tap.
    if (list.some((x) => x.status === "waiting" || x.result?.keep === "wait")) setShowOld(true);
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (focus && window.matchMedia?.("(pointer: fine)").matches) box.current?.focus(); }, [focus]);
  // "Tell me" on the business file (manager-file.tsx): the start of the sentence comes into the box, the owner finishes it.
  const filled = useRef<(t: string) => void>(() => undefined);
  useEffect(() => { filled.current = (t) => typed(t); });
  useEffect(() => {
    const fill = (e: Event) => {
      const t = (e as CustomEvent<string>).detail;
      if (typeof t !== "string" || !t) return;
      filled.current(t);
      const el = box.current;
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus({ preventScroll: true }); requestAnimationFrame(() => el.setSelectionRange(t.length, t.length)); }
    };
    window.addEventListener("gm-tell-fill", fill);
    return () => window.removeEventListener("gm-tell-fill", fill);
  }, []);

  // Speak instead of type (owner, 25 Dec 2026: "jab tak bole sun ke type karta rahe; chup ho jaye to chalta rahe, type kuch na kare"):
  // the mic stays on until it is tapped again, the words show in the box while they are spoken, a silence types nothing, and nothing
  // is sent by itself. The language spoken is the owner's choice, not the screen's (Hindi was heard as English on an English screen).
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [voice, setVoice] = useState<Voice>("hi-IN");
  const rec = useRef<Recognizer | null>(null);
  /** want: the owner has the mic on. base: the box before this stretch of listening. kept: base + what is final. skip / seen: results
   *  the owner has typed over. heard: when a word last came. dry: stretches in a row with no word (a phone beeps at each new one). */
  const mic = useRef({ want: false, base: "", kept: "", skip: 0, seen: 0, heard: 0, dry: 0 });
  useEffect(() => {
    const can = !!speechCtor();
    const t = setTimeout(() => { setCanSpeak(can); try { if (localStorage.getItem("gm-voice") === "en-IN") setVoice("en-IN"); } catch { /* private mode */ } }, 0);
    const m = mic.current;
    return () => { clearTimeout(t); m.want = false; try { rec.current?.stop(); } catch { /* not started */ } };
  }, []);
  function stopMic() { mic.current.want = false; try { rec.current?.stop(); } catch { /* not started */ } setListening(false); }
  function listen(lang: Voice) {
    const Ctor = speechCtor(), m = mic.current;
    if (!Ctor) { m.want = false; setListening(false); setErr(T("Speaking does not work in this browser. Please type it.", "इस browser में बोलना नहीं चलता। टाइप करें।")); return; }
    const r = new Ctor(), phone = /Android/i.test(navigator.userAgent);
    // A phone's Chrome repeats itself when left listening in one go: there each sentence is heard by itself and the mic starts again.
    r.lang = lang; r.continuous = !phone; r.interimResults = true; r.maxAlternatives = 1;
    m.skip = 0; m.seen = 0; m.kept = m.base;
    let got = false;
    r.onresult = (e) => {
      if (rec.current !== r) return;
      let fin = "", mid = "";
      for (let i = m.skip; i < e.results.length; i += 1) { const x = e.results[i], t = x?.[0]?.transcript ?? ""; if (x?.isFinal) fin += `${t} `; else mid += t; }
      m.seen = e.results.length; m.heard = Date.now(); got = true;
      m.kept = joinSaid(m.base, fin);
      setText(joinSaid(m.kept, mid));
    };
    r.onerror = (e) => {
      if (rec.current !== r) return;
      const code = e?.error ?? "";
      if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") { m.want = false; setErr(T("Could not use the microphone. Allow the microphone for this site and tap the mic again, or type it.", "microphone नहीं मिला। इस साइट को microphone की इजाज़त दें और माइक दोबारा दबाएँ, या टाइप करें।")); }
      else if (code === "network") { m.want = false; setErr(T("Speaking needs the internet. Check it and tap the mic again, or type it.", "बोलने के लिए इंटरनेट चाहिए। इंटरनेट देखें और माइक दोबारा दबाएँ, या टाइप करें।")); }
      // "no-speech" and the rest: a silence is not a mistake; onend starts it again.
    };
    r.onend = () => {
      if (rec.current !== r) return;
      m.base = m.kept; setText(m.kept);
      m.dry = got ? 0 : m.dry + 1;
      if (m.want && Date.now() - m.heard < QUIET && !(phone && m.dry >= 3)) { setTimeout(() => { if (m.want && rec.current === r) listen(lang); }, 250); return; }
      m.want = false; setListening(false);
    };
    rec.current = r;
    try { r.start(); } catch { m.want = false; setListening(false); setErr(T("Could not start the microphone. Please type it.", "microphone शुरू नहीं हुआ। टाइप करें।")); }
  }
  function speak() {
    if (listening) { stopMic(); return; }
    setErr("");
    const m = mic.current;
    m.want = true; m.base = text; m.heard = clock(); m.dry = 0;
    setListening(true);
    listen(voice);
  }
  /** The other language, from the next word on. */
  function pickVoice(v: Voice) {
    if (v === voice) return;
    setVoice(v);
    try { localStorage.setItem("gm-voice", v); } catch { /* private mode */ }
    if (!listening) return;
    const m = mic.current, old = rec.current;
    m.base = m.kept; rec.current = null;
    try { old?.stop(); } catch { /* not started */ }
    listen(v);
  }
  /** Typed while the mic is on: what is typed stands, and the mic goes on after it. */
  function typed(v: string) {
    const m = mic.current;
    m.base = v; m.kept = v; m.skip = m.seen;
    setText(v);
    if (err) setErr("");
  }

  /** The question it asked last, while it still waits for the answer. */
  const asked = turns[0]?.ask ? turns[0] : null;

  async function say() {
    const q = text.replace(/\s+/g, " ").trim();
    if (busy) return;
    if (q.length < 2) { setErr(T("Write or say what you want done.", "लिखें या बोलें कि क्या करना है।")); box.current?.focus(); return; }
    if (listening) stopMic();
    const prev = asked?.ask ? { said: asked.full, asked: asked.ask } : null;
    const key = clock(), full = (prev ? `${prev.said} | ${q}` : q).slice(0, 600);
    setTurns((t) => [{ key, said: q, full, busy: true }, ...t]); setText(""); setErr(""); setCardErr(null); setBusy("say");
    const r = await api<{ reply?: Reply; error?: string }>("/api/manager/tell", { method: "POST", json: { action: "say", text: q, lang: hi ? "hi" : "en", prev } }).catch(() => null);
    setBusy("");
    const rep = r?.ok ? r.data.reply : undefined;
    if (!rep) {
      // Nothing came back: the sentence goes back into the box and the question before it (if any) still stands.
      setTurns((t) => t.filter((x) => x.key !== key)); setText(q);
      setErr(r?.data?.error || T("No answer came. Check the internet and send it again.", "जवाब नहीं आया। इंटरनेट देखें और दोबारा भेजें।"));
      return;
    }
    const done = (patch: Partial<Turn>) => setTurns((t) => t.map((x) => (x.key === key ? { ...x, busy: false, ...patch } : x)));
    if (rep.kind === "text") done({ text: rep.text, ...(rep.link ? { link: rep.link } : {}) });
    else if (rep.kind === "ask") { done({ ask: rep.text }); box.current?.focus(); }
    else { setRows((m) => ({ ...m, ...Object.fromEntries(rep.rows.map((x) => [x.id, x])) })); done({ ids: rep.rows.map((x) => x.id), notes: rep.notes }); }
  }

  /** A product changed: the website's copy of the products follows, by the same step and on the same condition (a website that is built
   *  and on) as the Products screen after a save (src/app/poster/products/page.tsx, liveSync). No website: nothing to follow, nothing said. */
  async function toSite(id: string) {
    let ok = false;
    try {
      const [{ fetchMyCardsStrict }, { isThinCard }] = await Promise.all([import("@/lib/cloud"), import("@/lib/card-facts")]);
      if (!(await fetchMyCardsStrict()).some((c) => c.active !== false && !isThinCard(c))) return;
      setSite((s) => ({ ...s, [id]: "going" }));
      const r = await api<{ products?: ProductSync[] }>("/api/poster/products", { fresh: true });
      if (r.ok) { const list = r.data.products ?? []; if (list.length) { const { syncProductsToCard } = await import("@/lib/card-personalize"); await syncProductsToCard(list); } ok = true; }
    } catch { ok = false; }
    setSite((s) => { const next = { ...s }; if (ok) delete next[id]; else next[id] = "bad"; return next; });
  }

  /** A business detail changed: the website follows by the Setup screen's own step (syncCardFromSetup), and only in the one thing that
   *  changed, so words written on the website by hand are never laid over. No website: nothing to follow, nothing said. */
  async function toSetup(id: string, set: NonNullable<Result["set"]>) {
    let ok = false;
    try {
      const { setupCard, syncCardFromSetup } = await import("@/lib/card-personalize");
      if (!(await setupCard())) return;
      const f = set.field, v = set.value, w = set.was;
      if (f === "gstin" || f === "since" || f === "areas") return;   // the website keeps no copy of these to change
      setSite((s) => ({ ...s, [id]: "going" }));
      const r = await api<{ setup?: { phone?: string; city?: string } }>("/api/card/facts", { fresh: true });
      if (r.ok) {
        const city = (r.data.setup?.city ?? "").trim(), phone = (r.data.setup?.phone ?? "").trim();
        const full = (a: string) => (a.trim() ? [a.trim(), city].filter(Boolean).join(", ") : "");
        const none = { name: "", business: "", photo: null, logo: null };
        if (f === "whatsapp") { if (phone) await syncCardFromSetup({ ...none, phone, whatsapp: v }); }
        else await syncCardFromSetup({ ...none, phone: "", facts: f === "about" ? { about: v, oldAbout: w } : f === "hours" ? { hours: v, oldHours: w } : f === "address" ? { address: full(v), oldAddress: full(w) } : f === "map" ? { map: v } : { [f]: v } });
        ok = true;
      }
    } catch { ok = false; }
    setSite((s) => { const next = { ...s }; if (ok) delete next[id]; else next[id] = "bad2"; return next; });
  }

  async function act(id: string, action: Act) {
    if (busy) return;
    setBusy(`${action}:${id}`); setCardErr(null); setErr("");
    const r = await api<{ row?: Shown; error?: string }>("/api/manager/tell", { method: "POST", json: { action, id, lang: hi ? "hi" : "en" } }).catch(() => null);
    setBusy("");
    const row = r?.ok ? r.data.row : undefined;
    if (!row) {
      // The tap may still have reached the server: the list is read again, and a second tap can never do the work twice.
      setCardErr({ id, msg: r?.data?.error || T("No answer came. Check the internet, then tap again: the work is never done twice.", "जवाब नहीं आया। इंटरनेट देखें, फिर दोबारा दबाएँ: काम दो बार कभी नहीं होगा।") });
      void reload();
      return;
    }
    setRows((m) => ({ ...m, [id]: row }));
    if (row.result?.sync === "products" && (row.status === "done" || row.status === "undone") && (action === "yes" || action === "undo")) void toSite(id);
    if (row.result?.sync === "setup" && row.result.set && (row.status === "done" || row.status === "undone") && (action === "yes" || action === "undo")) void toSetup(id, row.result.set);
    if (action !== "no") onChange?.();
  }

  function copy(id: string, what: string) {
    void navigator.clipboard?.writeText(what).then(() => { setCopied(id); setTimeout(() => setCopied(""), 1800); }).catch(() => undefined);
  }

  const EXAMPLES = [
    T("How much did we sell this month?", "इस महीने कितनी बिक्री हुई?"),
    T("Put a notice on the website: closed this Sunday", "वेबसाइट पर सूचना लगाओ: इस रविवार को बंद रहेगा"),
    T("Make a poster: 10% off on every purchase this week", "पोस्टर बनाओ: इस हफ़्ते हर ख़रीद पर 10% छूट"),
    T("Remind me tomorrow at 10 am: go to the bank", "कल सुबह 10 बजे याद दिलाना: बैंक जाना है"),
  ];
  const CAN: [string, string][] = [
    [T("Website", "वेबसाइट"), T("words, sections, colours, a notice: “write on top of the website: free home delivery”", "शब्द, सेक्शन, रंग, सूचना: “वेबसाइट पर ऊपर लिखो: फ़्री होम डिलीवरी”")],
    [T("Products and prices", "प्रोडक्ट और दाम"), T("“make the price of (name) 950”, “add a new product: (name), 499”, “take (name) off the website”", "“(नाम) का दाम 950 कर दो”, “नया प्रोडक्ट जोड़ो: (नाम), 499”, “(नाम) वेबसाइट से हटा दो”")],
    [T("Posters", "पोस्टर"), T("“make a poster for the New Year offer”, “change the heading of today's poster to …”", "“नए साल के ऑफ़र का पोस्टर बनाओ”, “आज के पोस्टर की हेडिंग बदलो: …”")],
    [T("Customers (CRM)", "ग्राहक (CRM)"), T("“new lead: (name), (mobile)”, “remind me to call (name) tomorrow at 11”, “(name) is won”, “write on (name): wants delivery on Monday”", "“नया लीड: (नाम), (मोबाइल)”, “(नाम) को कल 11 बजे कॉल की याद लगाओ”, “(नाम) का सौदा पक्का”, “(नाम) पर लिखो: सोमवार को डिलीवरी चाहिए”")],
    [T("Bills", "बिल"), T("“make a bill for (name): 2 (item), cash”, “an estimate for (name): 1 (item)”, “got 500 in cash from (name)”", "“(नाम) का बिल बनाओ: 2 (सामान), नकद”, “(नाम) का एस्टिमेट: 1 (सामान)”, “(नाम) से 500 नकद मिले”")],
    [T("Stock", "स्टॉक"), T("“10 more (item) came”, “(item) are 25 now”, “add a new item: (name), 350”", "“(सामान) 10 और आ गए”, “(सामान) अब 25 हैं”, “नया सामान जोड़ो: (नाम), 350”")],
    [T("Team and your own work", "टीम और आपका अपना काम"), T("“give (name) this work: put up the board by tomorrow”, “remind me on Friday: pay the rent”", "“(नाम) को काम दो: कल तक बोर्ड लगाना”, “शुक्रवार को याद दिलाना: किराया देना है”")],
    [T("Questions", "सवाल"), T("“who owes us money?”, “what is low in stock?”, “whose work is late?”", "“किससे पैसे लेने हैं?”, “कौन सा माल कम है?”, “किसका काम देर से है?”")],
  ];

  /** One card, as it stands: waiting for a yes, being done, done (with what can follow), or not done. */
  function card(r: Shown) {
    const c = r.card, res = r.result ?? {}, mine = (a: Act) => busy === `${a}:${r.id}`, anyBusy = !!busy;
    const poster = r.kind === "poster_make" || r.kind === "poster_words";
    const shell = "rounded-xl border bg-surface p-3 space-y-2";
    const problem = cardErr?.id === r.id ? <p className="text-sm text-danger">{cardErr.msg}</p> : null;
    if (r.status === "waiting") return (
      <div key={r.id} className={`${shell} border-brand/40`}>
        <p className="text-sm font-bold">{c.title}</p>
        <ul className="space-y-1 text-sm">{(c.lines ?? []).map((l, i) => <li key={i} className="flex gap-1.5"><span className="text-brand">•</span><span className="min-w-0 break-words">{l}</span></li>)}</ul>
        {c.cost && <p className="text-xs font-semibold text-ink">{c.cost}</p>}
        {(c.warn ?? []).map((w, i) => <p key={i} className="flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" /><span>{w}</span></p>)}
        <div className="flex gap-2">
          <button type="button" disabled={anyBusy} onClick={() => void act(r.id, "no")} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm disabled:opacity-60">{mine("no") ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} {T("No", "नहीं")}</button>
          <button type="button" disabled={anyBusy} onClick={() => void act(r.id, "yes")} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {mine("yes") ? <><LoaderCircle className="h-4 w-4 animate-spin" /> {poster ? T("Making it… about a minute", "बन रहा है… क़रीब एक मिनट") : T("Doing it…", "कर रहा हूँ…")}</> : <><Check className="h-4 w-4" /> {T("Yes, do it", "हाँ, कर दो")}</>}
          </button>
        </div>
        {c.undo && <p className="text-[11px] text-muted">{T("If it turns out wrong, you can take it back here for 24 hours.", "ग़लत लगे तो 24 घंटे तक यहीं से ‘वापस करो’ दबा सकते हैं।")}</p>}
        {problem}
      </div>
    );
    if (r.status === "doing") return (
      <div key={r.id} className={`${shell} border-border`}>
        <p className="text-sm font-bold">{c.title}</p>
        <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Being done…", "काम चल रहा है…")}
          <button type="button" onClick={() => void reload()} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><RefreshCw className="h-3.5 w-3.5" /> {T("Look again", "फिर देखें")}</button></p>
      </div>
    );
    if (r.status === "refused" || r.status === "expired") return (
      <div key={r.id} className={`${shell} border-border`}>
        <p className="text-sm font-semibold text-muted">{c.title}</p>
        <p className="text-xs text-muted">{r.status === "refused" ? T("Not done: you said no.", "नहीं किया: आपने मना किया।") : T("This card waited more than 30 minutes, so nothing was done. Tell me again if it is still needed.", "यह कार्ड 30 मिनट से ज़्यादा रुका रहा, इसलिए कुछ नहीं किया। अब भी करना हो तो फिर से बोलें।")}</p>
      </div>
    );
    const bad = r.status === "failed", back = r.status === "undone";
    return (
      <div key={r.id} className={`${shell} ${bad ? "border-danger/40" : back ? "border-border" : "border-good/40"}`}>
        <p className="text-sm font-bold">{c.title}</p>
        <p className={`whitespace-pre-wrap text-sm ${bad ? "text-danger" : back ? "text-muted" : ""}`}>
          {bad ? "✕ " : back ? "↩ " : <span className="font-semibold text-good">✓ </span>}
          {res.text || (bad ? T("This could not be finished, or it stopped half-way. Look at the screen to see what happened, then tell me again.", "यह काम पूरा नहीं हो पाया या बीच में रुक गया। स्क्रीन पर देख लें कि क्या हुआ, फिर दोबारा बोलें।") : back ? T("Taken back.", "वापस ले लिया।") : T("Done.", "हो गया।"))}
        </p>
        {res.image && !back && (
          // eslint-disable-next-line @next/next/no-img-element -- a made poster, straight from storage
          <img src={res.image} alt={T("The poster", "पोस्टर")} onError={(e) => { e.currentTarget.style.display = "none"; }} className="w-full max-w-[260px] rounded-lg border border-border" />
        )}
        {res.caption && !back && (
          <div className="rounded-lg bg-surface2 p-2 text-xs">
            <p className="whitespace-pre-wrap">{res.caption}</p>
            <button type="button" onClick={() => copy(r.id, res.caption ?? "")} className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-ink"><Copy className="h-3.5 w-3.5" /> {copied === r.id ? T("Copied", "कॉपी हो गया") : T("Copy the caption", "कैप्शन कॉपी करें")}</button>
          </div>
        )}
        {res.keep === "wait" && r.status === "done" && (
          <div className="flex gap-2">
            <button type="button" disabled={anyBusy} onClick={() => void act(r.id, "drop")} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm disabled:opacity-60">{mine("drop") ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} {T("Keep the old one", "पुराना ही रखो")}</button>
            <button type="button" disabled={anyBusy} onClick={() => void act(r.id, "keep")} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">{mine("keep") ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {T("Keep this one", "यही रखो")}</button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {r.kind === "poster_make" && res.image && r.status === "done" && <>
            <button type="button" onClick={() => void shareFile(res.image ?? "", res.caption ?? "", "poster.jpg", "image/jpeg")} className={linkCls}><Share2 className="h-3.5 w-3.5" /> {T("Share", "शेयर करें")}</button>
            <button type="button" onClick={() => void downloadPoster(res.image ?? "", "poster.jpg")} className={linkCls}><Download className="h-3.5 w-3.5" /> {T("Save", "सेव करें")}</button>
          </>}
          {res.link && !back && !(r.kind === "poster_make" && res.image) && <Go to={res.link} />}
          {r.can_undo && r.status === "done" && <button type="button" disabled={anyBusy} onClick={() => void act(r.id, "undo")} className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60">{mine("undo") ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />} {T("Take it back", "वापस करो")}</button>}
        </div>
        {site[r.id] === "going" && <p className="flex items-center gap-1.5 text-xs text-muted"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> {T("Changing the website too…", "वेबसाइट पर भी बदल रहा हूँ…")}</p>}
        {site[r.id] === "bad2" && <p className="text-xs text-amber-700">{T("This is saved, but it has not reached the website yet. Open Card & Website → Edit once and press Save there.", "यह save हो गया, पर अभी वेबसाइट तक नहीं पहुँचा। ‘कार्ड और वेबसाइट’ → Edit एक बार खोलकर वहाँ Save दबाएँ।")}</p>}
        {site[r.id] === "bad" && <p className="text-xs text-amber-700">{T("This has not reached the website yet. Open the Products screen once: it puts it right by itself.", "यह अभी वेबसाइट तक नहीं पहुँचा। ‘प्रोडक्ट’ की स्क्रीन एक बार खोलें: वह अपने आप ठीक कर देगी।")}</p>}
        {problem}
      </div>
    );
  }

  const inTurns = new Set(turns.flatMap((t) => t.ids ?? []));
  const before = old.filter((id) => !inTurns.has(id) && rows[id]);
  const bubble = "rounded-xl bg-surface2 p-3 text-sm";

  return (
    <section className={bare ? "space-y-3" : "rounded-2xl border-2 border-brand/30 bg-brand-soft/30 p-3 space-y-3"}>
      {!bare && <p className="flex items-center gap-2 text-[15px] font-bold"><Sparkles className="h-4 w-4 text-brand" /> {isOwnName(mgrName) ? T(`Tell ${mgrName}`, `${mgrName} को बोलें`) : T("Tell your AI Manager", "अपने AI Manager को बोलें")}</p>}
      <p className="text-xs text-muted">{T("Ask anything, or tell it what to do. Before it does anything it shows you what will change, and does it only on your yes.", "कुछ भी पूछें, या बताएँ कि क्या करना है। कुछ भी करने से पहले यह दिखाएगा कि क्या बदलेगा, और आपकी हाँ पर ही करेगा।")}</p>

      {asked && (
        <div className="rounded-xl border border-brand/40 bg-surface p-3 text-sm">
          <p className="font-semibold">{asked.ask}</p>
          <p className="mt-1 flex items-center gap-2 text-[11px] text-muted">{T("Write the answer below.", "जवाब नीचे लिखें।")}
            <button type="button" onClick={() => setTurns((t) => t.map((x, i) => (i === 0 ? { ...x, ask: undefined, text: T("Left it.", "ठीक है, छोड़ दिया।") } : x)))} className="font-semibold underline">{T("Leave it", "रहने दो")}</button></p>
        </div>
      )}

      <div className="flex gap-2">
        <textarea ref={box} value={text} rows={2} maxLength={600} onChange={(e) => typed(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void say(); } }}
          aria-label={isOwnName(mgrName) ? T(`Tell ${mgrName}`, `${mgrName} को बोलें`) : T("Tell the AI Manager", "AI Manager को बोलें")}
          placeholder={listening ? T("Listening… speak", "सुन रहा हूँ… बोलिए") : asked ? T("Your answer…", "आपका जवाब…") : T("Write here, or tap the mic and speak", "यहाँ लिखें, या माइक दबाकर बोलें")}
          className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand" />
        <div className="flex shrink-0 flex-col justify-end gap-1.5">
          {canSpeak && <button type="button" onClick={speak} disabled={!!busy} aria-label={listening ? T("Stop", "रोकें") : T("Speak", "बोलें")} aria-pressed={listening} className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 ${listening ? "animate-pulse border-danger bg-danger text-white" : "border-brand/40 bg-surface text-brand-ink"} disabled:opacity-60`}>{listening ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}</button>}
          <button type="button" onClick={() => void say()} disabled={!!busy} aria-label={T("Send", "भेजें")} className="inline-flex items-center justify-center rounded-xl grad-brand px-3 py-2.5 text-white disabled:opacity-60">{busy === "say" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
        </div>
      </div>
      {canSpeak && listening && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted" aria-live="polite">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-danger" />{T("Listening. Keep speaking; tap the red button to stop.", "सुन रहा हूँ। बोलते रहिए; रोकने के लिए लाल बटन दबाएँ।")}</span>
          <span className="inline-flex overflow-hidden rounded-full border border-border">
            {([["hi-IN", "हिंदी"], ["en-IN", "English"]] as [Voice, string][]).map(([v, label]) => (
              <button key={v} type="button" onClick={() => pickVoice(v)} aria-pressed={voice === v} className={`px-2.5 py-1 font-semibold ${voice === v ? "bg-brand text-white" : "bg-surface text-fg"}`}>{label}</button>
            ))}
          </span>
        </div>
      )}
      {err && <p className="text-sm text-danger">{err}</p>}

      {turns.length === 0 && (
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => { setText(e); setErr(""); box.current?.focus(); }} className="rounded-full border border-border bg-surface px-2.5 py-1 text-left text-[11px]">{e}</button>)}
        </div>
      )}

      {turns.map((t) => (
        <div key={t.key} className="space-y-2">
          <p className="text-xs text-muted">“{t.said}”</p>
          {t.busy && <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Reading it…", "समझ रहा हूँ…")}</p>}
          {t.text && <div className={bubble}><p className="whitespace-pre-wrap leading-relaxed">{t.text.replace(/\*/g, "")}</p>{t.link && <p className="mt-2"><Go to={t.link} /></p>}</div>}
          {t.ask && t !== asked && <div className={bubble}><p>{t.ask}</p></div>}
          {/* What could not be done comes first: under two tall cards it would be missed. */}
          {(t.notes ?? []).map((n, i) => <div key={i} className={bubble}><p>{n.text}</p>{n.link && <p className="mt-2"><Go to={n.link} /></p>}</div>)}
          {(t.ids ?? []).map((id) => (rows[id] ? card(rows[id]) : null))}
        </div>
      ))}

      {before.length > 0 && (
        <div className="space-y-2">
          <button type="button" onClick={() => setShowOld((v) => !v)} aria-expanded={showOld} className="inline-flex items-center gap-1 text-xs font-semibold text-muted">{T(`What you told it earlier (${before.length})`, `पहले बताए काम (${before.length})`)} <ChevronDown className={`h-3.5 w-3.5 transition ${showOld ? "rotate-180" : ""}`} /></button>
          {showOld && before.map((id) => card(rows[id]))}
        </div>
      )}

      <div>
        <button type="button" onClick={() => setHelp((v) => !v)} aria-expanded={help} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink">{T("What can I tell it?", "क्या-क्या बोल सकते हैं?")} <ChevronDown className={`h-3.5 w-3.5 transition ${help ? "rotate-180" : ""}`} /></button>
        {help && (
          <div className="mt-2 space-y-1.5 rounded-xl bg-surface p-3 text-xs">
            {CAN.map(([k, v]) => <p key={k}><b>{k}:</b> <span className="text-muted">{v}</span></p>)}
            <p className="pt-1 text-muted">{T("For what it cannot do itself yet (a photo, the phone number, an ad, salary…), it tells you which screen to open.", "जो यह अभी ख़ुद नहीं कर सकता (फ़ोटो, फ़ोन नंबर, विज्ञापन, सैलरी…), उसके लिए बता देगा कि कौन सी स्क्रीन खोलनी है।")}</p>
          </div>
        )}
      </div>
    </section>
  );
}
