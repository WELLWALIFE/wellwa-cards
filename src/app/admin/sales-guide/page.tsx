"use client";
// Admin → Sales guide (owner, 14 Dec 2026): how a sales person presents Shubhora to a business owner — the visit in seven
// steps, the pitch by kind of business, the price card, answers to objections, ready WhatsApp messages and the rules.
// Words only (src/lib/sales-guide.ts in Hindi, src/lib/sales-guide-en.ts in English), no API. Made for a phone in the
// field: one part at a time, big type, Copy buttons. English | हिंदी switch (owner, 18 Dec 2026), English by default,
// the choice kept in localStorage.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, X, ExternalLink } from "lucide-react";
import { PageHeader, Card, Tabs, CopyBtn, Badge } from "@/components/admin/ui";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_SALES_GUIDE } from "@/lib/help-texts";
import { sgGuide, type SgLang } from "@/lib/sales-guide-en";

type Tab = "visit" | "trade" | "price" | "no" | "msg" | "rules";
const LANG_KEY = "sg-lang";

/** The page's own words, in both languages. */
const UI = {
  en: {
    sub: "How to present Shubhora to a customer: the 15-minute visit, lines to say, prices and answers.",
    tabs: { visit: "7 steps of the visit", trade: "By business", price: "Prices", no: "Answers to objections", msg: "Messages", rules: "Rules and after the sale" },
    links: { check: "Free Google check", sites: "Ready websites", pricing: "Pricing page", pay: "Make a payment link" },
    goal: "Goal", opening: "Opening line", pain: "Their pain", show3: "Show these 3 things", suggest: "Suggest",
    needsTitle: "Show according to what the customer says",
    pricesTitle: "Prices", pricesSub: "All prices include GST. No lock-in: even after stopping, the website and card keep running.",
    priceTalk: "When telling the price", customer: "Customer",
    msgNote: "Copy, paste in WhatsApp and fill in the [ ] places. Don't remind one customer more than three times.",
    always: "Always", never: "Never", afterTitle: "After the sale: the first 2 days",
    afterSub: "The customer must see work happen on the very first day. Only then do they stay and send others.",
  },
  hi: {
    sub: "ग्राहक के सामने Shubhora कैसे रखें: 15 मिनट की मुलाकात, बोलने की लाइनें, दाम और जवाब।",
    tabs: { visit: "मुलाकात के 7 कदम", trade: "धंधे के हिसाब से", price: "दाम", no: "आपत्तियों के जवाब", msg: "Messages", rules: "नियम और बिक्री के बाद" },
    links: { check: "मुफ़्त Google जाँच", sites: "बनी हुई websites", pricing: "दाम का पन्ना", pay: "Payment link बनाएँ" },
    goal: "मक़सद", opening: "शुरुआत की लाइन", pain: "इनका दर्द", show3: "ये 3 चीज़ें दिखाएँ", suggest: "सुझाएँ",
    needsTitle: "ग्राहक जो बोले, उसके हिसाब से दिखाएँ",
    pricesTitle: "दाम", pricesSub: "सब दामों में GST शामिल है। कोई lock-in नहीं: रोकने पर भी website और card चलते रहते हैं।",
    priceTalk: "दाम बताते समय", customer: "ग्राहक",
    msgNote: "Copy करके WhatsApp में चिपकाएँ और [ ] वाली जगह भरें। एक ग्राहक को तीन बार से ज़्यादा याद न दिलाएँ।",
    always: "हमेशा", never: "कभी नहीं", afterTitle: "बिक्री के बाद: पहले 2 दिन",
    afterSub: "ग्राहक को पहले ही दिन काम होता दिखे, तभी वह टिकता है और दूसरों को भेजता है।",
  },
} as const;
const TAB_KEYS: Tab[] = ["visit", "trade", "price", "no", "msg", "rules"];
const LINKS: { href: string; key: keyof (typeof UI)["en"]["links"]; inside?: boolean }[] = [
  { href: "/google-check", key: "check" },
  { href: "/in", key: "sites" },
  { href: "/pricing", key: "pricing" },
  { href: "/admin/payments", key: "pay", inside: true },
];
const LANGS: [SgLang, string][] = [["en", "English"], ["hi", "हिंदी"]];

/** A line to speak: quoted, with a Copy button. */
function Say({ text }: { text: string }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-brand-soft/60 px-3.5 py-2.5">
      <p className="text-[15px] leading-relaxed text-ink">“{text}”</p>
      <span className="shrink-0"><CopyBtn text={text} /></span>
    </div>
  );
}
const Dot = ({ children }: { children: React.ReactNode }) => (
  <li className="flex items-start gap-2 text-sm leading-relaxed text-ink"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />{children}</li>
);

export default function SalesGuide() {
  const [lang, setLangState] = useState<SgLang>("en");
  const [tab, setTab] = useState<Tab>("visit");
  const g = sgGuide(lang);
  const u = UI[lang];
  const [trade, setTrade] = useState(g.trades[0].id);
  const t = g.trades.find((x) => x.id === trade) ?? g.trades[0];
  const tabs = TAB_KEYS.map((key) => ({ key, label: u.tabs[key] }));

  // The remembered choice is read after mount: localStorage is not there on the server, and render must stay pure.
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(LANG_KEY); } catch { /* storage blocked: stay on English */ }
    if (saved === "hi" || saved === "en") setLangState(saved);
  }, []);
  const setLang = (l: SgLang) => {
    setLangState(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* storage blocked */ }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader title={<>Sales guide<HelpTip e={HELP_SALES_GUIDE} hi={lang === "hi"} /></>} sub={u.sub} />

      <div className="mb-3 inline-flex rounded-full border border-border bg-surface p-0.5" role="group" aria-label="Language">
        {LANGS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setLang(k)} aria-pressed={lang === k}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${lang === k ? "bg-brand text-white" : "text-ink hover:text-brand-ink"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {LINKS.map((l) => l.inside
          ? <Link key={l.href} href={l.href} className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50">{u.links[l.key]}</Link>
          : <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50">{u.links[l.key]}<ExternalLink className="h-3 w-3 text-muted" /></a>)}
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      <div className="mt-5 space-y-4">
        {tab === "visit" && g.steps.map((s) => (
          <Card key={s.n} title={<span className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs font-bold text-white">{s.n}</span>{s.title}</span>} actions={<Badge>{s.time}</Badge>}>
            <p className="text-sm font-semibold text-brand-ink">{u.goal}: {s.goal}</p>
            {s.say.length > 0 && <div className="mt-3 space-y-2">{s.say.map((x) => <Say key={x} text={x} />)}</div>}
            <ul className="mt-3 space-y-1.5">{s.tips.map((x) => <Dot key={x}>{x}</Dot>)}</ul>
          </Card>
        ))}

        {tab === "trade" && (
          <>
            <div className="flex flex-wrap gap-2">
              {g.trades.map((x) => (
                <button key={x.id} type="button" onClick={() => setTrade(x.id)} aria-pressed={x.id === trade}
                  className={`rounded-full border px-3 py-1.5 text-sm transition ${x.id === trade ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink hover:border-brand/50"}`}>
                  {x.emoji} {x.name}
                </button>
              ))}
            </div>
            <Card title={`${t.emoji} ${t.name}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-faint">{u.opening}</p>
              <div className="mt-2"><Say text={t.line} /></div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-faint">{u.pain}</p>
                  <ul className="mt-2 space-y-1.5">{t.pain.map((x) => <Dot key={x}>{x}</Dot>)}</ul>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-faint">{u.show3}</p>
                  <ol className="mt-2 space-y-1.5">{t.show.map((x, i) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{i + 1}</span>{x}</li>)}</ol>
                </div>
              </div>
              <p className="mt-4 rounded-xl border border-border bg-surface2/60 px-3.5 py-2.5 text-sm text-ink"><span className="font-semibold">{u.suggest}:</span> {t.plan}</p>
            </Card>
            <Card title={u.needsTitle} pad={false}>
              <div className="divide-y divide-border">
                {g.needs.map((n) => (
                  <div key={n.says} className="grid gap-1 px-5 py-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-center sm:gap-4">
                    <p className="text-sm font-semibold text-ink">“{n.says}”</p>
                    <p className="text-sm text-muted">{n.show}</p>
                    <span><Badge tone="brand">{n.plan}</Badge></span>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}

        {tab === "price" && (
          <>
            <Card title={u.pricesTitle} sub={u.pricesSub} pad={false}>
              <div className="divide-y divide-border">
                {g.prices.map((p) => (
                  <div key={p.name} className="grid gap-1 px-5 py-3 sm:grid-cols-[1.2fr_auto] sm:gap-4">
                    <div><p className="text-sm font-semibold text-ink">{p.name}</p><p className="mt-0.5 text-sm text-muted">{p.note}</p></div>
                    <p className="text-base font-semibold tabular-nums text-brand-ink sm:text-right">{p.price}</p>
                  </div>
                ))}
              </div>
            </Card>
            <Card title={u.priceTalk}>
              <div className="space-y-2">{g.priceSay.map((x) => <Say key={x} text={x} />)}</div>
              <ul className="mt-3 space-y-1.5">{g.priceTips.map((x) => <Dot key={x}>{x}</Dot>)}</ul>
            </Card>
          </>
        )}

        {tab === "no" && g.objections.map((o) => (
          <Card key={o.q} title={`${u.customer}: “${o.q}”`}>
            <Say text={o.a} />
          </Card>
        ))}

        {tab === "msg" && (
          <>
            <p className="text-sm text-muted">{u.msgNote}</p>
            {g.messages.map((m) => (
              <Card key={m.when} title={m.when} actions={<CopyBtn text={m.text} />}>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{m.text}</p>
              </Card>
            ))}
          </>
        )}

        {tab === "rules" && (
          <>
            <Card title={u.always}>
              <ul className="space-y-2">{g.dos.map((x) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{x}</li>)}</ul>
            </Card>
            <Card title={u.never}>
              <ul className="space-y-2">{g.donts.map((x) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />{x}</li>)}</ul>
            </Card>
            <Card title={u.afterTitle} sub={u.afterSub}>
              <ol className="space-y-2">{g.after.map((x, i) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{i + 1}</span>{x}</li>)}</ol>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
