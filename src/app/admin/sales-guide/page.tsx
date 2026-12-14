"use client";
// Admin → Sales guide (owner, 14 Dec 2026): how a sales person presents Shubhora to a business owner — the visit in seven
// steps, the pitch by kind of business, the price card, answers to objections, ready WhatsApp messages and the rules.
// Words only (src/lib/sales-guide.ts), no API. Made for a phone in the field: one part at a time, big type, Copy buttons.
import { useState } from "react";
import Link from "next/link";
import { Check, X, ExternalLink } from "lucide-react";
import { PageHeader, Card, Tabs, CopyBtn, Badge } from "@/components/admin/ui";
import { SG_STEPS, SG_TRADES, SG_NEEDS, SG_OBJECTIONS, SG_MESSAGES, SG_DOS, SG_DONTS, SG_AFTER, sgPrices, sgGrowthLine } from "@/lib/sales-guide";

type Tab = "visit" | "trade" | "price" | "no" | "msg" | "rules";
const TABS: { key: Tab; label: string }[] = [
  { key: "visit", label: "मुलाकात के 7 कदम" },
  { key: "trade", label: "धंधे के हिसाब से" },
  { key: "price", label: "दाम" },
  { key: "no", label: "आपत्तियों के जवाब" },
  { key: "msg", label: "Messages" },
  { key: "rules", label: "नियम और बिक्री के बाद" },
];
const LINKS = [
  { href: "/google-check", label: "मुफ़्त Google जाँच" },
  { href: "/work", label: "बनी हुई websites" },
  { href: "/pricing", label: "दाम का पन्ना" },
  { href: "/admin/payments", label: "Payment link बनाएँ", inside: true },
];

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
  const [tab, setTab] = useState<Tab>("visit");
  const [trade, setTrade] = useState(SG_TRADES[0].id);
  const t = SG_TRADES.find((x) => x.id === trade) ?? SG_TRADES[0];
  const prices = sgPrices();

  return (
    <div className="max-w-4xl">
      <PageHeader title="Sales guide" sub="ग्राहक के सामने Shubhora कैसे रखें: 15 मिनट की मुलाकात, बोलने की लाइनें, दाम और जवाब।" />

      <div className="mb-4 flex flex-wrap gap-2">
        {LINKS.map((l) => l.inside
          ? <Link key={l.href} href={l.href} className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50">{l.label}</Link>
          : <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50">{l.label}<ExternalLink className="h-3 w-3 text-muted" /></a>)}
      </div>

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      <div className="mt-5 space-y-4">
        {tab === "visit" && SG_STEPS.map((s) => (
          <Card key={s.n} title={<span className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs font-bold text-white">{s.n}</span>{s.title}</span>} actions={<Badge>{s.time}</Badge>}>
            <p className="text-sm font-semibold text-brand-ink">मक़सद: {s.goal}</p>
            {s.say.length > 0 && <div className="mt-3 space-y-2">{s.say.map((x) => <Say key={x} text={x} />)}</div>}
            <ul className="mt-3 space-y-1.5">{s.tips.map((x) => <Dot key={x}>{x}</Dot>)}</ul>
          </Card>
        ))}

        {tab === "trade" && (
          <>
            <div className="flex flex-wrap gap-2">
              {SG_TRADES.map((x) => (
                <button key={x.id} type="button" onClick={() => setTrade(x.id)} aria-pressed={x.id === trade}
                  className={`rounded-full border px-3 py-1.5 text-sm transition ${x.id === trade ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink hover:border-brand/50"}`}>
                  {x.emoji} {x.name}
                </button>
              ))}
            </div>
            <Card title={`${t.emoji} ${t.name}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-faint">शुरुआत की लाइन</p>
              <div className="mt-2"><Say text={t.line} /></div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-faint">इनका दर्द</p>
                  <ul className="mt-2 space-y-1.5">{t.pain.map((x) => <Dot key={x}>{x}</Dot>)}</ul>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-faint">ये 3 चीज़ें दिखाएँ</p>
                  <ol className="mt-2 space-y-1.5">{t.show.map((x, i) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{i + 1}</span>{x}</li>)}</ol>
                </div>
              </div>
              <p className="mt-4 rounded-xl border border-border bg-surface2/60 px-3.5 py-2.5 text-sm text-ink"><span className="font-semibold">सुझाएँ:</span> {t.plan}</p>
            </Card>
            <Card title="ग्राहक जो बोले, उसके हिसाब से दिखाएँ" pad={false}>
              <div className="divide-y divide-border">
                {SG_NEEDS.map((n) => (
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
            <Card title="दाम" sub="सब दामों में GST शामिल है। कोई lock-in नहीं: रोकने पर भी website और card चलते रहते हैं।" pad={false}>
              <div className="divide-y divide-border">
                {prices.map((p) => (
                  <div key={p.name} className="grid gap-1 px-5 py-3 sm:grid-cols-[1.2fr_auto] sm:gap-4">
                    <div><p className="text-sm font-semibold text-ink">{p.name}</p><p className="mt-0.5 text-sm text-muted">{p.note}</p></div>
                    <p className="text-base font-semibold tabular-nums text-brand-ink sm:text-right">{p.price}</p>
                  </div>
                ))}
              </div>
            </Card>
            <Card title="दाम बताते समय">
              <div className="space-y-2">
                <Say text={sgGrowthLine()} />
                <Say text="Standard से Premium कभी भी, सिर्फ़ ₹3,000 का फ़र्क़ देकर।" />
              </div>
              <ul className="mt-3 space-y-1.5">
                <Dot>₹5,999 साल का दाम है। इसे महीने का दाम कभी न बोलें।</Dot>
                <Dot>AI video और AI फ़ोटो credit पर चलते हैं (1 credit = ₹10)। बाकी सब plan में शामिल है।</Dot>
                <Dot>जिस दाम पर “कंपनी से पूछें” लिखा है, वह अपनी तरफ़ से न बताएँ।</Dot>
              </ul>
            </Card>
          </>
        )}

        {tab === "no" && SG_OBJECTIONS.map((o) => (
          <Card key={o.q} title={`ग्राहक: “${o.q}”`}>
            <Say text={o.a} />
          </Card>
        ))}

        {tab === "msg" && (
          <>
            <p className="text-sm text-muted">Copy करके WhatsApp में चिपकाएँ और [ ] वाली जगह भरें। एक ग्राहक को तीन बार से ज़्यादा याद न दिलाएँ।</p>
            {SG_MESSAGES.map((m) => (
              <Card key={m.when} title={m.when} actions={<CopyBtn text={m.text} />}>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{m.text}</p>
              </Card>
            ))}
          </>
        )}

        {tab === "rules" && (
          <>
            <Card title="हमेशा">
              <ul className="space-y-2">{SG_DOS.map((x) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{x}</li>)}</ul>
            </Card>
            <Card title="कभी नहीं">
              <ul className="space-y-2">{SG_DONTS.map((x) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />{x}</li>)}</ul>
            </Card>
            <Card title="बिक्री के बाद: पहले 24 घंटे" sub="ग्राहक को पहले ही दिन काम होता दिखे, तभी वह टिकता है और दूसरों को भेजता है।">
              <ol className="space-y-2">{SG_AFTER.map((x, i) => <li key={x} className="flex items-start gap-2 text-sm leading-relaxed text-ink"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{i + 1}</span>{x}</li>)}</ol>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
