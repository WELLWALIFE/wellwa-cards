"use client";
// Talk to the AI Manager (owner, 27 Dec 2026: "neeche bada sa mic, dabane se wo sune aur answer de; text likha ho aur saath mein voice
// ki awaaz bhi aaye, jaise Gemini"). The inside of its popup (manager-dock.tsx): the conversation, the words being spoken, one round mic. Tap it and speak; tap it again and the answer comes, written and spoken (use-mic.ts, use-voice-out.ts).
// What it does (owner, 24 Dec 2026: "app ke andar jo kuch karna ho … sirf manager ko bol ke kara paaye"): a question is answered from the
// records; a piece of work comes back as a card that says exactly what will change, and is done only on "Yes, do it"; where the card
// says so, it can be taken back afterwards. What it cannot do itself opens under the popup, which is then made small. The server part is src/lib/gm-tell-server.ts; the rules and the words are src/lib/gm-tell-calc.ts.
import { SETUP_SAY, type SayNext } from "@/lib/gm-guide";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, AudioLines, Check, ChevronDown, ClipboardList, Copy, Download, LoaderCircle, Mic, Pencil, RefreshCw, Send, Settings, Share2, Sparkles, Square, TriangleAlert, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { api, downloadPoster, shareFile } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import type { ProductSync } from "@/lib/card-products";
import type { BrowserView, Link as GoTo, Reply, Result, Shown } from "@/lib/gm-tell-calc";
import type { Draft } from "@/lib/gm-help-calc";
import { TellDraft } from "@/components/poster/tell-draft";
import { BrowserLive } from "@/components/poster/manager-browser";
import { MGR_DESK, MGR_SETUP, underHref } from "@/lib/manager-place";
import { asVoice, cardsAloud, inHindi, yesNo } from "@/lib/voice-text";
import { MANAGER, isOwnName, useManagerSelf } from "@/components/poster/manager-name";
import { useMic, type MicTrouble, type Voice } from "@/components/poster/use-mic";
import { useVoiceOut } from "@/components/poster/use-voice-out";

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

/** The time now (asked only from a tap or an answer, never while the screen is drawn). */
const clock = () => Date.now();
/** How much of the screen's foot the phone keyboard covers: the box stands on top of it, so nothing is typed in blind. */
function useKeyboard(on: boolean): number {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!on || !vv) return;
    const read = () => { const gap = Math.round(window.innerHeight - vv.height - vv.offsetTop); setKb(gap > 80 ? gap : 0); };
    const t = setTimeout(read, 0);
    vv.addEventListener("resize", read); vv.addEventListener("scroll", read);
    return () => { clearTimeout(t); vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); };
  }, [on]);
  return on ? kb : 0;
}

type Act = "yes" | "no" | "undo" | "keep" | "drop";
/** One thing the owner said in this visit, and what came back. `full`: with what was said before, while a question is being answered.
 *  `aloud`: what is spoken of the answer. `under`: the screen it opened, or did not open because something was typed there. */
type Turn = { key: number; said: string; full: string; busy?: boolean; text?: string; link?: GoTo; ask?: string; fields?: string[]; ids?: string[]; notes?: { text: string; link?: GoTo }[]; aloud?: string; under?: { how: Under; label: string }; draft?: Draft; sources?: GoTo[]; /** a job the live browser started: its window */ browser?: BrowserView; /** answers for one tap */ next?: SayNext[] };
/** "opened": the screen now stands under the popup. "same": it stood there already. "kept": the owner has typed on the screen under it, so that one stays. */
export type Under = "opened" | "same" | "kept";

const linkCls = "inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-brand-ink";
/** A screen of the app, or (a poster) a file that opens beside it. */
function Go({ to }: { to: GoTo }) {
  return to.href.startsWith("/") ? <Link href={to.href} className={linkCls}>{to.label} →</Link> : <a href={to.href} target="_blank" rel="noopener noreferrer" className={linkCls}>{to.label} ↗</a>;
}

/** What is said of the screen under the popup, on the screen and aloud. */
const underSay = (u: { how: Under; label: string }, hi: boolean) => u.how === "kept"
  ? (hi ? `यह ‘${u.label}’ में हो जाएगा। पीछे वाली screen पर आपने कुछ लिखा है, इसलिए उसे अपने आप नहीं बदला।` : `You can do it in “${u.label}”. You have typed something on the screen behind me, so I did not change it.`)
  : u.how === "same" ? (hi ? `‘${u.label}’ पीछे खुला ही है। मुझे छोटा करके वहाँ काम कीजिए।` : `“${u.label}” is already open behind me. Make me small and work there.`)
  : hi ? `‘${u.label}’ पीछे खोल दिया है। मुझे छोटा करके वहाँ काम कीजिए।` : `I have opened “${u.label}” behind me. Make me small and work there.`;
function UnderRow({ u, hi, onShrink }: { u: { how: Under; label: string }; hi: boolean; onShrink: () => void }) {
  return <>
    <p className="mt-1">{underSay(u, hi)}</p>
    {u.how !== "kept" && <button type="button" onClick={onShrink} className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-semibold text-white"><ArrowDown className="h-4 w-4" /> {hi ? `छोटा करके ${u.label} पर जाएँ` : `Make small, go to ${u.label}`}</button>}
  </>;
}

export function ManagerTalk({ active, onShrink, onOpen, onTalk, needs = 0, top }: {
  /** Is the popup open? Small or closed, it neither listens nor speaks, and what was said stays. */ active: boolean; /** Make the popup small. */ onShrink: () => void;
  /** Open this screen under the popup. */ onOpen: (href: string) => Under; /** There is a conversation to come back to. */ onTalk: () => void;
  /** How many things wait for the owner in the work part. */ needs?: number; /** Above the conversation (a reminder that is ringing). */ top?: ReactNode }) {
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? asVoice(h, sex) : en);
  // The owner's own name for the manager (components/poster/manager-name.ts).
  const { name: mgrName, she } = useManagerSelf(), sex = she ? "she" as const : "he" as const;
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);                       // oldest first, as people talk
  const [rows, setRows] = useState<Record<string, Shown>>({});
  const [old, setOld] = useState<string[]>([]);                         // what it was told before this visit
  const [busy, setBusy] = useState("");                                 // "say" or "<action>:<id>"
  const [ending, setEnding] = useState(false);                          // the mic was tapped off, the last words are on their way
  const [err, setErr] = useState("");
  const [tip, setTip] = useState("");
  const [trouble, setTrouble] = useState<MicTrouble | "">("");
  const [cardErr, setCardErr] = useState<{ id: string; msg: string } | null>(null);
  const [site, setSite] = useState<Record<string, "going" | "bad" | "bad2">>({});   // a product change on its way to the website
  const [copied, setCopied] = useState("");
  const [showOld, setShowOld] = useState(false);
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const last = useRef<HTMLDivElement | null>(null);
  const kb = useKeyboard(active);
  const out = useVoiceOut();
  const mic = useMic(setText, setTrouble);

  const reload = useCallback(async () => {
    const r = await api<{ ready?: boolean; rows?: Shown[] }>("/api/manager/tell", { fresh: true }).catch(() => null);
    if (!r?.ok || !r.data.rows) return;
    const list = r.data.rows;
    setRows((m) => ({ ...m, ...Object.fromEntries(list.map((x) => [x.id, x])) }));
    setOld(list.map((x) => x.id));
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  // Closed: it stops listening and speaking at once. An answer that comes after that stays written.
  const live = useRef(active);
  const { stop: hush } = out, { stop: micOff } = mic;
  useEffect(() => { live.current = active; if (!active) { hush(); micOff(); } }, [active, hush, micOff]);
  useEffect(() => { if (active && window.matchMedia?.("(pointer: fine)").matches) box.current?.focus(); }, [active]);
  // The start of a sentence comes from another screen (the business file, the Set-up page); the owner finishes it.
  const filled = useRef<(t: string) => void>(() => undefined), sent = useRef<(t: string) => void>(() => undefined);
  useEffect(() => { sent.current = (t) => void say(t, true); });
  useEffect(() => { filled.current = (t) => { micOff(); setText(t); setErr(""); setTrouble(""); setTip(T("Finish it: tap the mic and speak, or type.", "माइक दबाकर बात पूरी करें, या लिखें।")); }; });
  useEffect(() => {
    const fill = (e: Event) => {
      const t = (e as CustomEvent<string>).detail;
      if (typeof t !== "string" || !t) return;
      filled.current(t);
      // On a phone the keyboard would cover the mic: there the box is only filled.
      const el = box.current;
      if (el && window.matchMedia?.("(pointer: fine)").matches) { el.focus({ preventScroll: true }); requestAnimationFrame(() => el.setSelectionRange(t.length, t.length)); }
    };
    const send = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (typeof t === "string" && t) sent.current(t); };
    window.addEventListener("gm-tell-fill", fill); window.addEventListener("gm-tell-say", send);
    return () => { window.removeEventListener("gm-tell-fill", fill); window.removeEventListener("gm-tell-say", send); };
  }, []);
  // The box grows with the words, up to five lines.
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight + 2, 128)}px`; }, [text, mic.listening]);
  // The newest words are in view: the whole of the last answer, or its beginning when it is taller than the screen.
  useEffect(() => {
    const b = list.current, l = last.current;
    if (!b || !l || !turns.length) return;
    b.scrollTo({ top: l.offsetHeight > b.clientHeight - 24 ? l.offsetTop - 12 : b.scrollHeight, behavior: "smooth" });
  }, [turns]);

  const end = turns[turns.length - 1];
  /** The question it asked last, while it still waits for the answer. */
  const asked = end?.ask ? end : null;
  const clear = () => { setErr(""); setTip(""); setTrouble(""); };

  /** `fresh`: a sentence from a button; it stands by itself, never as the answer to an open question. */
  async function say(words: string, fresh = false) {
    const q = words.replace(/\s+/g, " ").trim();
    if (busy) return;
    clear();
    if (q.length < 2) { setErr(T("Write or say what you want done.", "लिखें या बोलें कि क्या करना है।")); return; }
    if (mic.listening) mic.stop();
    // The answer comes in the language it was spoken to in, also on an English screen.
    const inHi = hi || inHindi(q), word = asked || fresh ? "" : yesNo(q), wait = (end?.ids ?? []).filter((id) => rows[id]?.status === "waiting");
    // A bare "yes" is not enough: the work is done by the card's own button, where what will change can be read.
    if (word && wait.length) {
      setText("");
      if (word === "no" && wait.length === 1) { void act(wait[0], "no"); return; }
      const t = word === "yes" ? (inHi ? asVoice("कार्ड पर ‘हाँ, कर दो’ दबाइए, तभी करूँगा।", sex) : "Press “Yes, do it” on the card: I do it only on that.") : inHi ? "जो नहीं करना है उस कार्ड पर ‘नहीं’ दबाइए।" : "Press “No” on the card you do not want.";
      setTip(t); out.say(t, "tip", false, sex);
      return;
    }
    const prev = asked?.ask && !fresh ? { said: asked.full, asked: asked.ask } : null;
    const key = clock(), full = (prev ? `${prev.said} | ${q}` : q).slice(0, 600);
    onTalk();
    setTurns((t) => [...t, { key, said: q, full, busy: true }]); setText(""); setCardErr(null); setBusy("say");
    const r = await api<{ reply?: Reply; error?: string }>("/api/manager/tell", { method: "POST", json: { action: "say", text: q, lang: inHi ? "hi" : "en", prev } }).catch(() => null);
    setBusy("");
    const rep = r?.ok ? r.data.reply : undefined;
    if (!rep) {
      // Nothing came back: the sentence goes back into the box and the question before it (if any) still stands.
      setTurns((t) => t.filter((x) => x.key !== key)); setText(q);
      setErr(r?.data?.error || T("No answer came. Check the internet and send it again.", "जवाब नहीं आया। इंटरनेट देखें और दोबारा भेजें।"));
      return;
    }
    // It did not do it itself: the screen where the owner does it opens under the popup.
    const href = underHref(rep), to = rep.kind === "text" ? rep.link : rep.kind === "cards" ? rep.notes[0]?.link : undefined;
    const under = href && to ? { how: onOpen(href), label: to.label } : undefined;
    const aloud = [rep.kind === "cards" ? [...rep.rows.filter((x) => x.status !== "waiting").map((x) => x.result?.text ?? ""), cardsAloud(rep.rows.filter((x) => x.status === "waiting").map((x) => x.card), rep.notes.map((n) => n.text), inHi)].filter(Boolean).join("\n") : rep.text, under ? underSay(under, inHi) : ""].filter(Boolean).join("\n");
    const done = (patch: Partial<Turn>) => setTurns((t) => t.map((x) => (x.key === key ? { ...x, busy: false, aloud, under, ...patch } : x)));
    if (rep.kind === "text") done({ text: rep.text, ...(rep.link ? { link: rep.link } : {}), ...(rep.draft ? { draft: rep.draft } : {}), ...(rep.sources?.length ? { sources: rep.sources } : {}), ...(rep.browser ? { browser: rep.browser } : {}), ...(rep.next?.length ? { next: rep.next } : {}) });
    else if (rep.kind === "ask") done({ ask: rep.text, ...(rep.fields?.length ? { fields: rep.fields } : {}) });
    else { setRows((m) => ({ ...m, ...Object.fromEntries(rep.rows.map((x) => [x.id, x])) })); done({ ids: rep.rows.map((x) => x.id), notes: rep.notes }); rep.rows.forEach(follow); }
    if (live.current) out.say(aloud, String(key), false, sex);
  }

  /** The big button: listen; tapped again, the answer comes. While it speaks, a tap stops it and listens. */
  async function tapMic() {
    if (busy || ending) return;
    if (!mic.listening) { out.stop(); clear(); mic.start(text); return; }
    out.ready();
    setEnding(true);
    const said = await mic.finish();
    setEnding(false);
    if (said.trim().length < 2) { setText(said); setTip(T("I heard nothing. Tap the mic and speak.", "कुछ सुनाई नहीं दिया। माइक दबाकर बोलिए।")); return; }
    void say(said);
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

  /** Several details of the business told in one breath: one yes for all of them, each still done and shown by itself. */
  async function yesAll(ids: string[]) { for (const id of ids) await act(id, "yes"); }

  /** A business detail changed: the website follows in that one thing (lib/setup-fill-client.ts). No website: nothing said. */
  async function toSetup(id: string, set: NonNullable<Result["set"]>) {
    let ok = false;
    try {
      const { websiteFollows } = await import("@/lib/setup-fill-client");
      if ((await websiteFollows(set, () => setSite((s) => ({ ...s, [id]: "going" })))) === "none") return;
      ok = true;
    } catch { ok = false; }
    setSite((s) => { const next = { ...s }; if (ok) delete next[id]; else next[id] = "bad2"; return next; });
  }
  /** Done or taken back: the website's copy follows (also after work it did by itself). */
  function follow(row: Shown) {
    if (row.status !== "done" && row.status !== "undone") return;
    if (row.result?.sync === "products") void toSite(row.id);
    if (row.result?.sync === "setup" && row.result.set) void toSetup(row.id, row.result.set);
  }
  async function act(id: string, action: Act) {
    if (busy) return;
    setBusy(`${action}:${id}`); setCardErr(null); clear(); out.stop();
    const inHi = hi || inHindi(rows[id]?.said ?? "");
    const r = await api<{ row?: Shown; error?: string }>("/api/manager/tell", { method: "POST", json: { action, id, lang: inHi ? "hi" : "en" } }).catch(() => null);
    setBusy("");
    const row = r?.ok ? r.data.row : undefined;
    if (!row) {
      // The tap may still have reached the server: the list is read again, and a second tap can never do the work twice.
      setCardErr({ id, msg: r?.data?.error || T("No answer came. Check the internet, then tap again: the work is never done twice.", "जवाब नहीं आया। इंटरनेट देखें, फिर दोबारा दबाएँ: काम दो बार कभी नहीं होगा।") });
      void reload();
      return;
    }
    setRows((m) => ({ ...m, [id]: row }));
    if (action === "yes" || action === "undo") follow(row);
    if (live.current && (action === "yes" || action === "undo")) out.say(row.result?.text || (row.status === "failed" ? (inHi ? "यह काम पूरा नहीं हो पाया।" : "This could not be finished.") : row.status === "undone" ? (inHi ? "वापस ले लिया।" : "Taken back.") : inHi ? "हो गया।" : "Done."), `row:${id}`, false, sex);
  }

  function copy(id: string, what: string) {
    void navigator.clipboard?.writeText(what).then(() => { setCopied(id); setTimeout(() => setCopied(""), 1800); }).catch(() => undefined);
  }

  const EXAMPLES = [
    T("How much did we sell this month?", "इस महीने कितनी बिक्री हुई?"),
    T("Who owes us money?", "किससे पैसे लेने हैं?"),
    T("Make a poster: 10% off on every purchase this week", "पोस्टर बनाओ: इस हफ़्ते हर ख़रीद पर 10% छूट"),
    T("Remind me tomorrow at 10 am: go to the bank", "कल सुबह 10 बजे याद दिलाना: बैंक जाना है"),
    T("Give me the list of dues every Monday", "हर सोमवार उधार की list दो"),
    T("Make my Google profile", "मेरी Google profile बनाओ"),
  ];
  const CAN: [string, string][] = [
    [T("Website", "वेबसाइट"), T("words, sections, colours, a notice: “write on top of the website: free home delivery”", "शब्द, सेक्शन, रंग, सूचना: “वेबसाइट पर ऊपर लिखो: फ़्री होम डिलीवरी”")],
    [T("Products and prices", "प्रोडक्ट और दाम"), T("“make the price of (name) 950”, “add a new product: (name), 499”, “take (name) off the website”", "“(नाम) का दाम 950 कर दो”, “नया प्रोडक्ट जोड़ो: (नाम), 499”, “(नाम) वेबसाइट से हटा दो”")],
    [T("Posters", "पोस्टर"), T("“make a poster for the New Year offer”, “change the heading of today's poster to …”", "“नए साल के ऑफ़र का पोस्टर बनाओ”, “आज के पोस्टर की हेडिंग बदलो: …”")],
    [T("Customers (CRM)", "ग्राहक (CRM)"), T("“new lead: (name), (mobile)”, “remind me to call (name) tomorrow at 11”, “(name) is won”, “write on (name): wants delivery on Monday”", "“नया लीड: (नाम), (मोबाइल)”, “(नाम) को कल 11 बजे कॉल की याद लगाओ”, “(नाम) का सौदा पक्का”, “(नाम) पर लिखो: सोमवार को डिलीवरी चाहिए”")],
    [T("Bills", "बिल"), T("“make a bill for (name): 2 (item), cash”, “an estimate for (name): 1 (item)”, “got 500 in cash from (name)”", "“(नाम) का बिल बनाओ: 2 (सामान), नकद”, “(नाम) का एस्टिमेट: 1 (सामान)”, “(नाम) से 500 नकद मिले”")],
    [T("Stock", "स्टॉक"), T("“10 more (item) came”, “(item) are 25 now”, “add a new item: (name), 350”", "“(सामान) 10 और आ गए”, “(सामान) अब 25 हैं”, “नया सामान जोड़ो: (नाम), 350”")],
    [T("Team and your own work", "टीम और आपका अपना काम"), T("“give (name) this work: put up the board by tomorrow”, “remind me on Friday: pay the rent”", "“(नाम) को काम दो: कल तक बोर्ड लगाना”, “शुक्रवार को याद दिलाना: किराया देना है”")],
    [T("Rules of your own", "अपने नियम"), T("“give me the list of dues every Monday”, “tell me today's sales every night at 9”", "“हर सोमवार उधार की list दो”, “रोज़ रात 9 बजे आज की बिक्री बताना”")],
    [T("From the internet", "Internet से"), T("“what do others take for (item) in my city?”, “look at this website and tell me: (address)”", "“मेरे शहर में दूसरे (सामान) कितने का देते हैं?”, “ये website देखकर बताओ: (पता)”")],
    [T("Mail, message, letter", "Mail, message, चिट्ठी"), T("“write a mail to the bank: …”, “write a message to the supplier: …”, “put the meeting in my calendar”", "“बैंक को mail लिखो: …”, “supplier को message लिखो: …”, “meeting calendar में डालो”")],
    [T("Google and other sites", "Google और दूसरी sites"), T("“make my Google profile”, “help me with Udyam”, “list me on IndiaMART”", "“मेरी Google profile बनाओ”, “Udyam में मदद करो”, “IndiaMART पर डालना है”")],
    [T("Live browser (when on in Setup)", "Live browser (Setup में चालू हो तो)"), T("“put my shop on JustDial”, “download the GST return from the portal”: it works on that site while you watch; passwords and OTP you type yourself", "“JustDial पर मेरी दुकान डालो”, “portal से GST return download करो”: वो उस site पर काम करेगा, आप देखेंगे; password और OTP आप ख़ुद लिखेंगे")],
    [T("Questions", "सवाल"), T("“who owes us money?”, “what is low in stock?”, “whose work is late?”", "“किससे पैसे लेने हैं?”, “कौन सा माल कम है?”, “किसका काम देर से है?”")],
  ];

  /** One card, as it stands: waiting for a yes, being done, done (with what can follow), or not done. */
  function card(r: Shown) {
    const c = r.card, res = r.result ?? {}, mine = (a: Act) => busy === `${a}:${r.id}`, anyBusy = !!busy;
    const poster = r.kind === "poster_make" || r.kind === "poster_words";
    const shell = "rounded-2xl border bg-surface p-3.5 space-y-2";
    const problem = cardErr?.id === r.id ? <p className="text-sm text-danger">{cardErr.msg}</p> : null;
    if (r.status === "waiting") return (
      <div key={r.id} className={`${shell} border-brand/40`}>
        <p className="text-sm font-bold">{c.title}</p>
        <ul className="space-y-1 text-sm">{(c.lines ?? []).map((l, i) => <li key={i} className="flex gap-1.5"><span className="text-brand">•</span><span className="min-w-0 break-words">{l}</span></li>)}</ul>
        {c.cost && <p className="text-xs font-semibold text-ink">{c.cost}</p>}
        {(c.warn ?? []).map((w, i) => <p key={i} className="flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" /><span>{w}</span></p>)}
        <div className="flex gap-2">
          <button type="button" disabled={anyBusy} onClick={() => void act(r.id, "no")} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm disabled:opacity-60">{mine("no") ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} {T("No", "नहीं")}</button>
          <button type="button" disabled={anyBusy} onClick={() => { out.ready(); void act(r.id, "yes"); }} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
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
        {res.auto && !back && <p className="text-[11px] text-muted">{T("Done without asking, inside the limits you set.", "बिना पूछे किया, आपकी दी हुई सीमा में।")} <Link href="/poster/manager/setup#own" className="font-semibold text-brand-ink">{T("Change", "बदलें")}</Link></p>}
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
  /** The details of this answer that still wait for a yes (only when it is nothing but details). */
  const details = (t: Turn) => { const mine = (t.ids ?? []).map((id) => rows[id]).filter(Boolean); return mine.every((r) => r.kind === "biz_set") ? mine.filter((r) => r.status === "waiting").map((r) => r.id) : []; };
  const kept = (t: Turn) => { const mine = (t.ids ?? []).map((id) => rows[id]).filter(Boolean); return mine.some((r) => r.kind === "biz_set" && r.status === "done") && mine.every((r) => r.status !== "waiting"); };
  /** The owner is being taken through the set-up in this talk. */
  const walking = turns.some((t) => t.next);
  const inTurns = new Set(turns.flatMap((t) => t.ids ?? []));
  const before = old.filter((id) => !inTurns.has(id) && rows[id]);
  // A card that still waits for a yes, or a changed poster that waits to be kept, is shown without a tap.
  const waits = before.filter((id) => rows[id].status === "waiting" || (rows[id].status === "done" && rows[id].result?.keep === "wait")), rest = before.filter((id) => !waits.includes(id));
  const phase = busy === "say" || ending ? "think" : mic.listening ? "hear" : out.saying ? "speak" : "idle";
  const TROUBLE: Record<MicTrouble, string> = {
    none: T("Speaking does not work in this browser. Please type it, or open Shubhora in Chrome.", "इस browser में बोलना नहीं चलता। लिखकर बताएँ, या Shubhora को Chrome में खोलें।"),
    denied: T("Could not use the microphone. Allow the microphone for this site and tap the mic again, or type it.", "microphone नहीं मिला। इस साइट को microphone की इजाज़त दें और माइक दोबारा दबाएँ, या लिखें।"),
    offline: T("Speaking needs the internet. Check it and tap the mic again, or type it.", "बोलने के लिए इंटरनेट चाहिए। इंटरनेट देखें और माइक दोबारा दबाएँ, या लिखें।"),
    start: T("Could not start the microphone. Please type it.", "microphone शुरू नहीं हुआ। लिखकर बताएँ।"),
  };
  const bad = err || (trouble ? TROUBLE[trouble] : "");
  const note = tip || (out.noHindi && out.on ? T("This browser has no Hindi voice, so the answer is only written. Chrome also speaks it.", "इस browser में हिंदी आवाज़ नहीं है, इसलिए जवाब सिर्फ़ लिखा आएगा। Chrome में बोलकर भी आता है।") : "");
  const CAPTION = { idle: asked ? T("Tap and answer", "दबाकर जवाब दीजिए") : T("Tap and speak", "दबाकर बोलिए"), hear: T("Finished? Tap for the answer", "बोल लिया? दबाइए, जवाब आएगा"), think: T("Thinking…", "सोच रहा हूँ…"), speak: T("Tap to speak again", "फिर बोलने के लिए दबाइए") }[phase];
  const bubble = "max-w-[92%] rounded-2xl rounded-tl-md bg-surface2 px-3.5 py-3 text-[15px] leading-relaxed";
  const pill = "relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface2";
  const side = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold";

  return (
    <section aria-label={mgrName || MANAGER} className="flex min-h-0 w-full flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-border px-2 pb-2 lg:py-2">
        <button type="button" onClick={onShrink} aria-label={T("Make it small", "छोटा करें")} title={T("Make it small", "छोटा करें")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface2 text-ink active:scale-95"><ChevronDown className="h-6 w-6" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate pt-0.5 text-base font-bold leading-normal">{mgrName || MANAGER}</h1>
          {isOwnName(mgrName) && <p className="-mt-0.5 truncate text-xs text-muted">{MANAGER}</p>}
        </div>
        <Link href={MGR_DESK} className={pill}><ClipboardList className="h-4 w-4 text-brand" /> <span className="sm:hidden">{T("Work", "काम")}</span><span className="hidden sm:inline">{T("Work and team", "काम और टीम")}</span>
          {needs > 0 && <span className="absolute -right-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white" aria-label={T(`${needs} waiting for you`, `${needs} आपके जवाब के लिए`)}>{needs}</span>}</Link>
        <Link href={MGR_SETUP} className={pill}><Settings className="h-4 w-4 text-brand" /> Setup</Link>
      </header>

      <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="mx-auto w-full max-w-2xl space-y-5">
          {top}
          {rest.length > 0 && (
            <div className="space-y-2">
              <button type="button" onClick={() => setShowOld((v) => !v)} aria-expanded={showOld} className="mx-auto flex min-h-9 items-center gap-1 text-xs font-semibold text-muted">{T(`What you told it earlier (${rest.length})`, `पहले बताए काम (${rest.length})`)} <ChevronDown className={`h-3.5 w-3.5 transition ${showOld ? "rotate-180" : ""}`} /></button>
              {showOld && rest.map((id) => card(rows[id]))}
            </div>
          )}
          {waits.length > 0 && <div className="space-y-2"><p className="text-xs font-semibold text-muted">{T("Waiting for your answer", "आपके जवाब के इंतज़ार में")}</p>{waits.map((id) => card(rows[id]))}</div>}

          {turns.length === 0 && (
            <div className="space-y-4 pt-2 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#a78bfa] text-white"><Sparkles className="h-7 w-7" /></span>
              <div>
                <p className="text-xl font-bold">{T("Tell me, what shall I do?", "बताइए, क्या करना है?")}</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{T("You can ask questions too. Before I do anything I show you what will change and wait for your yes. Only the small work you allowed in Setup is done at once.", "सवाल भी पूछ सकते हैं। कुछ करने से पहले दिखाऊँगा कि क्या बदलेगा और आपकी हाँ लूँगा। सिर्फ़ वे छोटे काम तुरंत होंगे जिनकी छूट आपने Setup में दी है।")}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((e) => <button key={e} type="button" disabled={!!busy} onClick={() => { out.ready(); void say(e); }} className="min-h-10 rounded-full border border-border bg-surface px-3.5 py-2 text-left text-[13px] hover:border-brand/50">{e}</button>)}
              </div>
              <div>
                <button type="button" onClick={() => setHelp((v) => !v)} aria-expanded={help} className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-brand-ink">{T("What can I tell it?", "क्या-क्या बोल सकते हैं?")} <ChevronDown className={`h-3.5 w-3.5 transition ${help ? "rotate-180" : ""}`} /></button>
                {help && (
                  <div className="mt-1 space-y-2 rounded-2xl bg-surface2 p-3.5 text-left text-[13px]">
                    {CAN.map(([k, v]) => <p key={k}><b>{k}:</b> <span className="text-muted">{v}</span></p>)}
                    <p className="pt-1 text-muted">{T("For what it cannot do itself yet (a photo, the phone number, an ad, salary…), it tells you which screen to open.", "जो यह अभी ख़ुद नहीं कर सकता (फ़ोटो, फ़ोन नंबर, विज्ञापन, सैलरी…), उसके लिए बता देगा कि कौन सी स्क्रीन खोलनी है।")}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {turns.map((t) => (
            <div key={t.key} ref={t === end ? last : null} className="space-y-2.5">
              <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-tr-md bg-brand-soft px-3.5 py-2.5 text-[15px]">{t.said}</p>
              {t.busy && <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Thinking…", "सोच रहा हूँ…")}</p>}
              {t.text && <div className={bubble}><p className="whitespace-pre-wrap">{t.text.replace(/\*/g, "")}</p>{t.under && <UnderRow u={t.under} hi={hi} onShrink={onShrink} />}{t.link && (!t.under || t.under.how === "kept") && <p className="mt-2"><Go to={t.link} /></p>}
                {t.sources && <div className="mt-3 border-t border-border pt-2.5"><p className="mb-1.5 text-[11px] text-muted">{T("Seen on these pages. Prices there can change.", "इन पेजों पर देखा। वहाँ के दाम बदल सकते हैं।")}</p><div className="flex flex-wrap gap-1.5">{t.sources.map((x) => <a key={x.href} href={x.href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-8 max-w-full items-center rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-brand-ink"><span className="truncate">{x.label}</span></a>)}</div></div>}</div>}
              {t.draft && <TellDraft draft={t.draft} hi={hi || inHindi(t.said)} />}
              {t.browser && <BrowserLive view={t.browser} hi={hi || inHindi(t.said)} />}
              {t.ask && <div className={bubble}><p>{t.ask}</p>{t === asked && t.fields && <AskForm fields={t.fields} hi={hi || inHindi(t.said)} busy={!!busy} onSend={(answer) => void say(answer)} />}{t === asked && <button type="button" onClick={() => { out.stop(); setTurns((all) => all.map((x) => (x.key === t.key ? { ...x, ask: undefined, aloud: undefined, text: T("Left it.", "ठीक है, छोड़ दिया।") } : x))); }} className="mt-1 min-h-9 text-xs font-semibold text-muted underline">{T("Leave it", "रहने दो")}</button>}</div>}
              {/* What could not be done comes first: under two tall cards it would be missed. */}
              {(t.notes ?? []).map((n, i) => <div key={i} className={bubble}><p>{n.text}</p>{t.under && <UnderRow u={t.under} hi={hi} onShrink={onShrink} />}{n.link && (!t.under || t.under.how === "kept") && <p className="mt-2"><Go to={n.link} /></p>}</div>)}
              {t === end && details(t).length > 1 && <button type="button" disabled={!!busy} onClick={() => { out.ready(); void yesAll(details(t)); }} className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-semibold text-white disabled:opacity-60"><Check className="h-4 w-4" /> {T(`Yes, keep all ${details(t).length}`, `हाँ, ये ${details(t).length} सब save करो`)}</button>}
              {(t.ids ?? []).map((id) => (rows[id] ? card(rows[id]) : null))}
              {/* The set-up, step by step: what the owner may answer with one tap; after a detail was kept, the way to the next step. */}
              {t === end && !busy && (t.next ?? (walking && kept(t) ? [{ label: T("Next step", "अगला कदम"), say: hi ? SETUP_SAY.next.hi : SETUP_SAY.next.en }] : [])).map((n) => (
                <button key={n.label} type="button" onClick={() => { if (n.fill) { filled.current(n.fill); box.current?.focus(); } else { out.ready(); void say(n.say ?? "", true); } }} className="mr-2 inline-flex min-h-11 items-center rounded-full border border-brand/40 bg-surface px-4 text-sm font-semibold text-brand-ink">{n.label}</button>
              ))}
              {out.can && t.aloud && (out.saying === String(t.key)
                ? <button type="button" onClick={out.stop} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-brand-ink"><Square className="h-3.5 w-3.5 fill-current" /> {T("Stop", "रोकें")}</button>
                : <button type="button" onClick={() => out.say(t.aloud ?? "", String(t.key), true, sex)} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-muted"><Volume2 className="h-4 w-4" /> {T("Listen", "सुनें")}</button>)}
            </div>
          ))}
        </div>
      </div>

      <footer className="border-t border-border px-4 pt-3" style={{ paddingBottom: kb ? kb + 12 : "calc(0.75rem + env(safe-area-inset-bottom))" }}>
        <div className="mx-auto w-full max-w-2xl space-y-3">
          {bad ? <p role="alert" className="text-sm text-danger">{bad}</p> : note ? <p className="text-sm text-muted" aria-live="polite">{note}</p> : null}
          {mic.listening || ending ? (
            <p aria-live="polite" className={`max-h-36 min-h-12 overflow-y-auto text-center text-lg font-semibold leading-snug ${text ? "" : "text-muted"}`}>{text || T("Listening… speak", "सुन रहा हूँ… बोलिए")}</p>
          ) : (
            <div className="flex items-end gap-2">
              <textarea ref={box} value={text} rows={1} maxLength={600} onChange={(e) => { setText(e.target.value); if (bad || tip) clear(); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); out.ready(); void say(text); } }}
                aria-label={isOwnName(mgrName) ? T(`Tell ${mgrName}`, `${mgrName} को बताएँ`) : T("Tell the AI Manager", "AI Manager को बताएँ")}
                placeholder={asked ? T("Your answer…", "आपका जवाब…") : T("Or write here", "या यहाँ लिखें")}
                className="min-h-12 w-full resize-none rounded-2xl border border-border bg-bg px-4 py-3 text-[15px] leading-snug outline-none focus:border-brand" />
              <button type="button" onClick={() => { out.ready(); void say(text); }} disabled={!!busy || !text.trim()} aria-label={T("Send", "भेजें")} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl grad-brand text-white disabled:opacity-40">{busy === "say" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}</button>
            </div>
          )}

          {/* The keyboard is open, or this browser cannot listen: writing only. */}
          {mic.can !== false && !kb && (
            <div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                {mic.listening ? <button type="button" onClick={() => { mic.stop(); setText(""); clear(); }} className={`${side} justify-self-start text-muted`}><X className="h-4 w-4" /> {T("Cancel", "रद्द")}</button> : (
                  <span role="group" aria-label={T("The language you speak", "आप किस भाषा में बोलेंगे")} className="inline-flex justify-self-start overflow-hidden rounded-full border border-border">
                    {([["hi-IN", "हिंदी"], ["en-IN", "English"]] as [Voice, string][]).map(([v, label]) => (
                      <button key={v} type="button" onClick={() => mic.pick(v)} aria-pressed={mic.voice === v} className={`min-h-10 px-3 text-xs font-semibold ${mic.voice === v ? "bg-brand text-white" : "bg-surface text-muted"}`}>{label}</button>
                    ))}
                  </span>
                )}
                <button type="button" onClick={() => void tapMic()} disabled={phase === "think"} aria-label={CAPTION} className="relative grid h-16 w-16 place-items-center rounded-full disabled:opacity-80">
                  {(phase === "hear" || phase === "speak") && <span aria-hidden className={`absolute inset-0 rounded-full opacity-40 motion-safe:animate-ping ${phase === "hear" ? "bg-danger" : "bg-brand"}`} />}
                  <span className={`relative grid h-full w-full place-items-center rounded-full text-white shadow-lg ${phase === "hear" ? "bg-danger" : "grad-brand"}`}>
                    {phase === "think" ? <LoaderCircle className="h-7 w-7 animate-spin" /> : phase === "hear" ? <Send className="h-6 w-6" /> : phase === "speak" ? <AudioLines className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
                  </span>
                </button>
                {mic.listening ? <button type="button" onClick={() => { mic.stop(); requestAnimationFrame(() => box.current?.focus()); }} className={`${side} justify-self-end text-muted`}><Pencil className="h-4 w-4" /> {T("Correct it", "ठीक करें")}</button>
                  : out.can ? <button type="button" onClick={() => out.turn(!out.on)} aria-pressed={out.on} aria-label={out.on ? T("Voice is on. Switch it off", "आवाज़ चालू है। बंद करें") : T("Voice is off. Switch it on", "आवाज़ बंद है। चालू करें")} className={`${side} justify-self-end ${out.on ? "text-brand-ink" : "text-muted"}`}>{out.on ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />} {out.on ? T("Voice on", "आवाज़ चालू") : T("Voice off", "आवाज़ बंद")}</button> : <span />}
              </div>
              <p className="mt-2 text-center text-xs font-semibold text-muted">{CAPTION}</p>
            </div>
          )}
        </div>
      </footer>
    </section>
  );
}

/** More than one thing was missing: one small form, sent as one answer ("ग्राहक का नाम: Asha; mobile: 98…; रक़म: 500"). */
function AskForm({ fields, hi, busy, onSend }: { fields: string[]; hi: boolean; busy: boolean; onSend: (answer: string) => void }) {
  const [vals, setVals] = useState<string[]>(() => fields.map(() => ""));
  const filled = vals.filter((v) => v.trim()).length;
  return (
    <form className="mt-2 grid gap-1.5" onSubmit={(e) => { e.preventDefault(); if (!filled || busy) return; onSend(fields.map((f, i) => (vals[i].trim() ? `${f}: ${vals[i].trim()}` : "")).filter(Boolean).join("; ")); }}>
      {fields.map((f, i) => <label key={f} className="grid gap-0.5 text-xs text-muted">{f}<input value={vals[i]} onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))} className="min-h-10 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-text outline-none focus:border-brand" /></label>)}
      <button disabled={!filled || busy} className="mt-0.5 min-h-10 rounded-lg bg-brand px-3 text-sm font-semibold text-white disabled:opacity-50">{hi ? "भेजें" : "Send"}</button>
    </form>
  );
}
