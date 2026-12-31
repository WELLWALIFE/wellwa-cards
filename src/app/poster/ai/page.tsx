"use client";
// "AI Training" (owner, 14 Oct 2026: "brand ke niche ek tab banao AI Training, aur AI related sab is tab me dal do"): every
// setting that teaches or drives the AI, in one place.
// Laid out as six steps in the order a new owner does them (owner, 29 Nov 2026: "naye user ko guide karne ki zaroorat na pade,
// dekh ke hi samajh jaaye — iske baad ye, iske baad ye"): 1 link WhatsApp → 2 the first message → 3 what the AI knows →
// 4 the later messages → 5 how the AI talks → 6 when it stays quiet. A strip on top says where things stand; one step is open at a
// time and each ends with "next step". The same six steps for a Shubhora partner and for any other business — a partner sees the
// Shubhora menu in step 2 and only the settings its assistant really follows (bridge/shubhora-agent.mjs), nothing that does nothing.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bot, Check, ChevronDown, ChevronRight, LoaderCircle, MessageCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { fetchMyCardsStrict } from "@/lib/cloud";
import { useT } from "@/lib/poster-i18n";
import { BotSiteBox } from "@/components/poster/bot-site-box";
import { BotLearn } from "@/components/poster/bot-learn";
import { AiMessages } from "@/components/poster/ai-messages";
import { AiAway, AiReport, AiWho } from "@/components/poster/ai-guard";
import { AiMoreSettings, AiNight, AiQuickSetup, AiSwitch } from "@/components/poster/ai-setup";
import { WhoAnswers } from "@/components/poster/who-answers";
import { Help, type HelpKey } from "@/components/poster/field-help";
import { CardChat } from "@/components/card-chat";
import { AiShubhoraMenu } from "@/components/poster/ai-shubhora-menu";
import { publishCard } from "@/lib/cloud";
import type { Card } from "@/lib/types";

type Status = { hasCard: boolean; cardId?: string; url?: string; error?: string };

export default function AiTrainingPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [status, setStatus] = useState<Status | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [err, setErr] = useState("");
  const [wa, setWa] = useState<{ linked: boolean; on: boolean } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  // Once the owner opens a step themselves, the page never opens another one by itself (a ref: the WhatsApp check answers later).
  const picked = useRef(false);

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await api<Status>("/api/site/status");
      if (!r.ok) { setErr(r.data?.error || T("No internet — please try again.", "Internet नहीं है — दोबारा try करें।")); return; }
      setStatus(r.data);
      if (r.data.hasCard) { const cs = await fetchMyCardsStrict(); setCard(cs.find((c) => c.id === r.data.cardId) ?? cs[0] ?? null); }
    } catch { setErr(T("No internet — please try again.", "Internet नहीं है — दोबारा try करें।")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // replace, not push: Back from the login screen must not land here and bounce straight back to it.
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/ai"); return; } void load(); })(); }, [router, load]);

  // An old link to "Teach the bot" (/poster/learn, /poster/leads?tab=learn) lands on #ai-learn: that part is drawn only once the card has loaded.
  const hasCard = !!card;
  useEffect(() => {
    if (!hasCard) return;
    try { if (window.location.hash === "#ai-learn") setTimeout(() => document.getElementById("ai-learn")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150); } catch { /* ignore */ }
  }, [hasCard]);

  if (!status) return err
    ? <div className="py-16 text-center space-y-3"><p className="font-semibold">{err}</p><button type="button" onClick={() => void load()} className="rounded-xl grad-brand px-5 py-3 text-sm font-semibold text-white">{T("Try again", "दोबारा try करें")}</button></div>
    : <div className="py-20 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;

  const head = (
    <div>
      <h1 className="flex items-center gap-2 text-lg font-bold"><Bot className="h-5 w-5 text-brand" /> {T("AI Training", "AI Training")}</h1>
      <p className="mt-1 text-sm text-muted">{T("Six small steps. Do them top to bottom — or skip any: the AI already answers from your card.", "छह छोटे steps। ऊपर से नीचे करते जाइए — या कोई भी छोड़ दीजिए: AI आपके card से जवाब देता ही है।")}</p>
    </div>
  );
  if (!status.hasCard || !card) return (
    <div className="space-y-5">
      {head}
      <section className="space-y-3 rounded-xl border border-border p-4 text-center">
        <p className="text-sm text-muted">{T("Make your card first — the AI learns from it.", "पहले अपना card बनाएँ — AI उसी से सीखता है।")}</p>
        <Link href="/poster/card/build" className="inline-block rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{T("Make my card →", "मेरा card बनाएँ →")}</Link>
      </section>
    </div>
  );

  const partner = sellsShubhora(card);
  const f = card.botFollow, r = card.botRules, m = card.botMenu;
  // What the owner has set themselves, step by step (the rest the AI handles its own way).
  const done: Record<number, boolean> = {
    1: !!wa?.linked,
    2: partner ? !!m && Object.keys(m).some((k) => !["links", "linkNames", "linkOff", "extraLinks"].includes(k)) : f?.welcome?.mode === "own",
    3: (card.botFiles?.length ?? 0) > 0 || (partner ? !!(m?.links || m?.linkNames || m?.linkOff || m?.extraLinks) : (card.botKnowledge ?? "").trim().length > 0),
    4: !!f && (Array.isArray(f.steps) || f.weekly === true || f.start !== undefined),
    5: !!(card.botPersona ?? "").trim() || !!r && Object.keys(r).some((k) => k !== "night"),
    6: !!f?.onlyNew || !!f?.away?.on || !!r?.night?.on,
  };
  const count = [1, 2, 3, 4, 5, 6].filter((n) => done[n]).length;
  const HELP_OF: Record<number, HelpKey> = { 1: "aiWhatsapp", 2: "aiFirst", 3: "aiKnows", 4: "aiMessages", 5: "aiTone", 6: "aiWho" };
  const row = "flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left";
  const isOpen = (n: number) => open === n;
  const go = (n: number | null) => { picked.current = true; setOpen(n); if (n) setTimeout(() => document.getElementById(`ai-step-${n}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); };

  /** One step: its number (a tick once the owner set something), what it is in one line, where it stands, and its body. The body
   *  stays mounted while closed, so words typed in it are not lost. */
  const step = (n: number, title: string, sub: string, body: ReactNode) => (
    <section id={`ai-step-${n}`} key={n} className={`scroll-mt-20 rounded-2xl border ${isOpen(n) ? "border-brand/50 bg-brand-soft/20" : "border-border bg-surface"}`}>
      <div className="flex items-center gap-1 pr-2">
        <button type="button" onClick={() => go(isOpen(n) ? null : n)} aria-expanded={isOpen(n)} className="flex min-w-0 flex-1 items-center gap-3 p-3.5 text-left">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${done[n] ? "bg-good text-white" : n === 1 && wa && !wa.linked ? "bg-amber text-white" : "bg-surface2 text-muted"}`}>{done[n] ? <Check className="h-4 w-4" /> : n}</span>
          <span className="min-w-0 flex-1">
            <b className="block text-[15px] leading-tight">{title}</b>
            <span className="block text-xs text-muted">{sub}</span>
          </span>
          <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline ${done[n] ? "bg-good/15 text-good" : n === 1 && wa && !wa.linked ? "bg-amber/15 text-amber" : "bg-surface2 text-muted"}`}>
            {done[n] ? T("Set by you", "आपने set किया") : n === 1 ? (wa ? T("To do", "बाकी है") : "…") : partner && (n === 2 || n === 3) ? T("Ready from Shubhora", "Shubhora से तैयार") : T("AI handles it", "AI खुद सँभाल रहा है")}
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform ${isOpen(n) ? "rotate-180" : ""}`} />
        </button>
        {HELP_OF[n] && <Help k={HELP_OF[n]} />}
      </div>
      <div className={isOpen(n) ? "space-y-3 border-t border-border/70 p-3.5" : "hidden"}>
        {body}
        {n < 6
          ? <button type="button" onClick={() => go(n + 1)} className="inline-flex items-center gap-1 rounded-xl border border-brand/50 px-4 py-2 text-sm font-semibold text-brand-ink">{T(`Next: step ${n + 1}`, `आगे: step ${n + 1}`)} <ChevronRight className="h-4 w-4" /></button>
          : <button type="button" onClick={() => { go(null); document.getElementById("ai-try")?.scrollIntoView({ behavior: "smooth" }); }} className="inline-flex items-center gap-1 rounded-xl border border-brand/50 px-4 py-2 text-sm font-semibold text-brand-ink">{T("Done — now try your AI", "हो गया — अब अपने AI को आज़माएँ")} <ChevronRight className="h-4 w-4" /></button>}
      </div>
    </section>
  );

  return (
    <div className="space-y-4">
      {head}

      {/* Where things stand, in one strip. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface px-3.5 py-3 text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className={`h-2.5 w-2.5 rounded-full ${!wa ? "bg-border" : wa.linked ? (wa.on ? "bg-good" : "bg-amber") : "bg-danger"}`} />
          {!wa ? T("Checking WhatsApp…", "WhatsApp देख रहा हूँ…") : !wa.linked ? T("WhatsApp is not linked", "WhatsApp जुड़ा नहीं है") : wa.on ? T("WhatsApp linked · AI is answering", "WhatsApp जुड़ा है · AI जवाब दे रहा है") : T("WhatsApp linked · AI is off", "WhatsApp जुड़ा है · AI बंद है")}
        </span>
        <span className="text-xs text-muted">{T(`You have set ${count} of 6 — the AI handles the rest its own way.`, `आपने 6 में से ${count} set किए — बाकी AI अपने तरीके से सँभाल रहा है।`)}</span>
        {wa && !wa.linked && <button type="button" onClick={() => go(1)} className="ml-auto rounded-lg grad-brand px-3 py-1.5 text-xs font-semibold text-white">{T("Start with step 1", "Step 1 से शुरू करें")}</button>}
      </div>

      {/* Who answers the customer: one choice, always in sight (inside step 1 it was hidden once WhatsApp was linked). The same truth
          as the switch in step 1 (launch plan C). */}
      <WhoAnswers hi={hi} />

      {step(1, T("Link WhatsApp", "WhatsApp जोड़ें"), T("Link your number once; the AI answers your customers there.", "अपना number एक बार जोड़िए; AI वहीं ग्राहकों को जवाब देगा।"), <>
        <Link href="/poster/connect" className={row}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><MessageCircle className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-sm">{wa?.linked ? T("WhatsApp is linked ✓ — open Connections", "WhatsApp जुड़ा है ✓ — Connections खोलें") : T("Link WhatsApp (scan a QR once)", "WhatsApp जोड़ें (एक बार QR scan)")}</b><span className="block text-xs text-muted">{T("Facebook, Instagram and Google live in Connections too.", "Facebook, Instagram और Google भी Connections में हैं।")}</span></span>
          <ChevronRight className="h-5 w-5 text-muted" />
        </Link>
        <AiSwitch hi={hi} onState={(s) => { setWa(s); if (!picked.current) setOpen(s.linked ? ([2, 3, 4, 5, 6].find((n) => !done[n]) ?? null) : 1); }} />
      </>)}

      {step(2, T("The first message", "पहला message"), partner
        ? T("The welcome and the numbered menu a new customer gets.", "नए customer को जाने वाला welcome और number वाला मेनू।")
        : T("What a new customer gets when they first write to you.", "नया customer पहली बार लिखे तो उसे क्या जाए।"), partner ? <>
        <AiShubhoraMenu card={card} onSaved={setCard} hi={hi} show="options" />
        <AiPartnerSwitch card={card} onSaved={setCard} hi={hi} />
      </> : <AiMessages card={card} onSaved={setCard} part="first" />)}

      {step(3, T("What your AI knows and sends", "AI क्या जानता और भेजता है"), T("Prices, details, common questions — and the files, photos and links it may send.", "दाम, जानकारी, आम सवाल-जवाब — और वे फ़ाइलें, photos और links जो वह भेज सकता है।"), <>
        <BotSiteBox card={card} trainOnly onChanged={(c) => { setCard(c); void load(); }} />
        {partner && <AiShubhoraMenu card={card} onSaved={setCard} hi={hi} show="links" />}
        {partner && <p className="text-[11px] text-muted">{T("Everything in this step can be put into a menu answer in step 2 with the “+ name” buttons.", "इस step की हर चीज़ step 2 में मेनू के किसी जवाब में “+ नाम” वाले बटन से लग जाती है।")}</p>}
      </>)}

      {step(4, T("The later messages", "बाद के messages"), T("Second, third and fourth message on the days you choose, if the customer goes quiet.", "Customer चुप हो जाए तो दूसरा, तीसरा और चौथा message — आपके चुने दिनों पर।"),
        <>
        <AiMessages card={card} onSaved={setCard} part="later" />
        {/* The other follow-up is not this one: the CRM's own sequence for a customer in the list (owner_prefs.crm.followup). */}
        <p className="text-[11px] text-muted">{T("These are the AI's own messages on WhatsApp. The follow-up for customers in your CRM (after a call, or when the AI is off) is set in ", "ये WhatsApp पर AI के अपने messages हैं। CRM के ग्राहकों का follow-up (call के बाद, या AI बंद हो तब) यहाँ set होता है: ")}<Link href="/poster/crm?s=settings" className="font-semibold text-brand-ink underline">{T("CRM → Settings → Auto follow-up", "CRM → Settings → Auto follow-up")}</Link>.</p>
        </>)}

      {step(5, T("How your AI talks", "AI कैसे बात करे"), partner
        ? T("Language, manner, its name, and what it must never say.", "भाषा, अंदाज़, उसका नाम, और क्या कभी न कहे।")
        : T("Language, what it may do, prices and manner.", "भाषा, क्या-क्या करे, दाम और अंदाज़।"), <>
        <AiQuickSetup card={card} onSaved={setCard} hi={hi} partner={partner} />
        <AiTone card={card} onSaved={setCard} hi={hi} />
        <AiMoreSettings card={card} onSaved={setCard} hi={hi} partner={partner} />
      </>)}

      {step(6, T("When the AI stays quiet", "AI कब जवाब न दे"), partner ? T("Family and friends, a closed shop or leave.", "परिवार और दोस्त, दुकान बंद या छुट्टी।") : T("Family and friends, a closed shop or leave, the night.", "परिवार और दोस्त, दुकान बंद या छुट्टी, रात।"), <>
        <AiWho card={card} onSaved={setCard} hi={hi} />
        <div>
          <p className="mb-1.5 text-sm font-bold">{T("When you are not there", "जब आप न हों")}</p>
          <div className="space-y-2">
            <AiAway card={card} onSaved={setCard} hi={hi} />
            {!partner && <AiNight card={card} onSaved={setCard} hi={hi} />}
          </div>
        </div>
      </>)}

      {/* Not steps: looking at what the AI did, and trying it. */}
      <section id="ai-try" className="scroll-mt-20 space-y-2 pt-2">
        <h2 className="text-base font-bold">{T("Try your AI", "अपने AI को आज़माएँ")}<Help k="aiChat" /></h2>
        <p className="text-xs text-muted">{T("Ask it something as a customer would: here, or on your website.", "Customer की तरह कुछ पूछिए: यहीं, या अपनी website पर।")}</p>
        <CardChat username={card.username} name={card.name} theme={card.themeColor || "#2f5bf5"} launcher={(open) => (
          <button type="button" onClick={open} className={row}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><MessageCircle className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><b className="block text-sm">{T("Talk to your AI here", "यहीं अपने AI से बात करें")}</b><span className="block text-xs text-muted">{T("It answers you as it would answer a customer.", "वह वैसे ही जवाब देगा जैसे customer को देता है।")}</span></span>
            <ChevronRight className="h-5 w-5 text-muted" />
          </button>
        )} />
        {status.url && <a href={`${status.url}?view=site`} target="_blank" rel="noreferrer" className={row}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Bot className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-sm">{T("Open my website and chat with the AI", "मेरी website खोलकर AI से बात करें")}</b><span className="block text-xs text-muted">{T("The same AI answers on WhatsApp.", "WhatsApp पर भी यही AI जवाब देता है।")}</span></span>
          <ChevronRight className="h-5 w-5 text-muted" />
        </a>}
      </section>

      {/* The answers the owner typed by hand on WhatsApp, waiting for a yes (was /poster/learn and a tab in /poster/leads). */}
      <section id="ai-learn" className="scroll-mt-20 space-y-2">
        <h2 className="text-base font-bold">{T("Answers to approve", "मंज़ूर करने वाले जवाब")}</h2>
        <BotLearn />
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">{T("Report", "Report")}<Help k="aiReport" /></h2>
        <p className="text-xs text-muted">{T("What the AI did this week, and where it needed you.", "इस हफ़्ते AI ने क्या किया, और कहाँ उसे आपकी ज़रूरत पड़ी।")}</p>
        <AiReport card={card} onSaved={setCard} hi={hi} />
      </section>

      <p className="text-[11px] text-muted">{T("Changing the website (by talking, or writing it again) is in the Website editor.", "Website बदलना (बोलकर, या दोबारा लिखवाना) Website editor में है।")} <a href="/poster/website/edit" className="font-semibold text-brand-ink underline">{T("Open", "खोलें")}</a></p>
    </div>
  );
}

/** A Shubhora partner's card (the assistant sells Shubhora): the same test the assistant uses (bridge/shubhora-kb.mjs isShubhoraCard). */
const sellsShubhora = (c: Card) => (c.kb ? c.kb === "shubhora" : /shubhora/i.test(c.company ?? "") || /shubhora partner/i.test(c.jobTitle ?? ""));

/** "Partner programme" on / off (owner, 22 Nov 2026): a Shubhora number that sells software and websites only — the AI then never
 *  talks about the income plan, never sends its video or PDF, and the menu has no Direct Selling Plan. Saved at once. */
function AiPartnerSwitch({ card, onSaved, hi }: { card: Card; onSaved: (c: Card) => void; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const on = card.partnerPlan !== false;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  async function flip() {
    setBusy(true); setNote(null);
    const next: Card = { ...card, partnerPlan: on ? false : undefined };
    const r = await publishCard(next).catch(() => ({ ok: false } as { ok: false; error?: string }));
    setBusy(false);
    if (!r.ok) { setNote({ text: T("Could not save — try again.", "Save नहीं हुआ — दोबारा try करें।"), bad: true }); return; }
    onSaved(next); setNote({ text: T("✅ Saved. WhatsApp follows within 5 minutes.", "✅ Save हो गया। WhatsApp पर 5 मिनट में लागू।") });
  }
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{T("Partner programme (income plan)", "Partner programme (income plan)")}</p>
        <p className="text-xs text-muted">{on
          ? T("On: the AI explains the Shubhora partner plan and sends its video and PDF.", "On: AI Shubhora partner plan समझाता है और उसका video व PDF भेजता है।")
          : T("Off: the AI never talks about the partner plan; it sells software and websites only.", "Off: AI partner plan की बात नहीं करता; सिर्फ़ software और website बेचता है।")}</p>
        {note && <p className={`mt-1 text-xs font-semibold ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</p>}
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={T("Partner programme on / off", "Partner programme on / off")} disabled={busy} onClick={() => void flip()}
        className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-good" : "border border-border bg-surface2"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-card transition-all ${on ? "left-[1.15rem]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

/** The AI's manner (card.botPersona): a few taps, or the owner's own words. The language is not here any more (29 Nov 2026: it was
 *  asked twice) — it is chosen once, in the box above. */
const TONES: [string, string, string][] = [
  ["friendly", "Warm and friendly, like a family shop.", "दोस्ताना, घर की दुकान जैसा"],
  ["pro", "Polite and professional.", "विनम्र और professional"],
  ["short", "Keep replies short: two or three lines.", "छोटे जवाब — 2-3 line"],
];
function AiTone({ card, onSaved, hi }: { card: Card; onSaved: (c: Card) => void; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [text, setText] = useState(card.botPersona ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const has = (line: string) => text.includes(line);
  const toggle = (line: string) => setText((t) => (t.includes(line) ? t.replace(line, "").replace(/\s{2,}/g, " ").trim() : `${t.trim()} ${line}`.trim()));
  async function save() {
    setBusy(true); setNote(null);
    const next = { ...card, botPersona: text.trim().slice(0, 600) || undefined };
    const r = await publishCard(next).catch(() => ({ ok: false } as { ok: false; error?: string }));
    setBusy(false);
    if (!r.ok) { setNote({ text: T("Could not save — try again.", "Save नहीं हुआ — दोबारा try करें।"), bad: true }); return; }
    onSaved(next); setNote({ text: T("✅ Saved.", "✅ Save हो गया।") });
  }
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-surface p-3.5">
      <div className="flex flex-wrap gap-2">
        {TONES.map(([k, line, h]) => <button key={k} type="button" onClick={() => toggle(line)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${has(line) ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{has(line) ? "✓ " : ""}{hi ? h : line.replace(/\.$/, "")}</button>)}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={600} placeholder={T("Or write it yourself, e.g. Call the customer “ji”, never argue about price, always offer free delivery above ₹999.", "या खुद लिखें, जैसे: Customer को “जी” कहकर बात करें, दाम पर बहस न करें, ₹999 से ऊपर free delivery ज़रूर बताएँ।")} className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand" />
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => void save()} disabled={busy || text.trim() === (card.botPersona ?? "").trim()} className="rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "…" : T("Save", "Save करें")}</button>
        {note && <span className={`text-xs font-semibold ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</span>}
      </div>
    </div>
  );
}
