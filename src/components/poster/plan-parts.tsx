"use client";
// "What you have now" on My plan: one line each for the monthly plan, the website's year, the V-Card's year and services bought alone, each
// with its own end date (owner, 24 Dec 2026: one ending says nothing about the other). A Renew button stands on a line only when it is due;
// what the plan holds opens in place. Redesigned 27 Dec 2026: before, the same plan stood here in two boxes, and the V-Card in a third.
import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Gift, Globe, IdCard, Sparkles, type LucideIcon } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { CardRenewButton } from "@/components/card-renew-button";
import { SubscribeButton } from "@/components/subscribe-button";
import { Fold, LineBox } from "@/components/poster/line-box";
import { CARD_RENEWAL, SAAS_PLANS, rupees } from "@/lib/billing";
import { renewsHere, type CardYear, type Monthly } from "@/lib/my-plan";
import { SINGLE_SERVICES } from "@/lib/single-services";
import { day, GROWTH_PRICE, reminderText, SITE_PATH, sitePrice, type Part, type PlanStatus } from "@/lib/plan-status";

const BTN = "grad-brand mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white";
type Tone = "good" | "amber" | "danger" | "plain";
const CHIP: Record<Tone, string> = { good: "bg-good/10 text-good", amber: "bg-amber/10 text-amber", danger: "bg-danger/10 text-danger", plain: "bg-surface2 text-muted" };

function Line({ id, icon: I, name, sub, chip, note, ring, children }: { id: string; icon: LucideIcon; name: string; sub: string; chip: [Tone, string]; note?: string; ring?: boolean; children?: ReactNode }) {
  return (
    <div id={id} className={`scroll-mt-20 p-4 ${ring ? "bg-brand-soft/60" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><I className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2"><p className="font-bold leading-snug">{name}</p><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP[chip[0]]}`}>{chip[1]}</span></div>
          <p className="text-[13px] text-muted">{sub}</p>
          {note && <p className="mt-1 text-[13px] leading-relaxed text-ink">{note}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
const Items = ({ list }: { list: string[] }) => <ul className="space-y-1 pb-1">{list.map((f) => <li key={f} className="flex items-start gap-1.5 text-[13px] text-muted"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" />{f}</li>)}</ul>;

export function HaveBox({ status, monthly, card, siteItems, planItems, ring, onRenewed, onCardRenewed, children }: {
  status: PlanStatus | null; monthly: Monthly | null; card: CardYear | null;
  /** what the running website and the running monthly plan hold */ siteItems: string[]; planItems: string[];
  /** the line a reminder's link came for */ ring: "growth" | "card" | "";
  onRenewed: () => void; onCardRenewed: () => void; /** the automatic payment's line */ children?: ReactNode;
}) {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const site = status?.site ?? null, services = status?.services ?? [];
  const chip = (p: Part): [Tone, string] => p.state === "ended" ? ["danger", T("Ended", "ख़त्म")] : p.state === "grace" ? ["amber", T("Renew now", "अभी renew करें")]
    : p.state === "soon" ? ["amber", T(`${p.left} day${p.left === 1 ? "" : "s"} left`, `${p.left} दिन बाकी`)] : ["good", T("On", "चालू")];
  const till = (p: Part) => (p.until === null ? T("No end date", "कोई आख़िरी तारीख़ नहीं") : p.state === "ended" || p.state === "grace" ? T(`Ended on ${day(p.until, false)}`, `${day(p.until)} को ख़त्म हुआ`) : T(`Till ${day(p.until, false)}`, `${day(p.until)} तक`));
  const siteDue = site && (site.state === "soon" || site.state === "ended") && !(monthly && monthly.state !== "ended" && monthly.autopay);
  const siteName = { site_premium: "Website Premium", site_standard: "Website Standard", custom: "Custom Solutions", growth: T("Website (12 months)", "Website (12 महीने)") };
  const planName = monthly ? (monthly.tier === "team" ? "Team plan" : SAAS_PLANS[monthly.tier].label) : "";
  const what = T("What is in it", "इसमें क्या-क्या है");
  return (
    <LineBox title={T("What you have now", "अभी आपके पास")} order="order-1">
      {!monthly && !site && !services.length && (
        <Line id="free-plan" icon={Gift} name="Free plan" sub={T("Your digital card. The plans add a website and the daily work.", "आपका digital card। Plan लेने पर website और रोज़ का काम भी जुड़ता है।")} chip={["plain", "Free"]} />
      )}
      {site && (
        <Line id="website-year" icon={Globe} name={siteName[site.pkg]} sub={till(site)} chip={chip(site)}
          note={site.state === "active" ? undefined : reminderText({ kind: "site", mark: "ended", ref: "" }, status!, hi, "").body}>
          {siteDue ? <Link href={SITE_PATH} className={BTN}>{T("Renew website", "Website renew करें")} · {sitePrice(site.pkg)} / {T("year", "साल")}</Link> : null}
          {site.state !== "ended" && siteItems.length > 0 && <Fold label={what}><Items list={siteItems} /></Fold>}
        </Line>
      )}
      {monthly && (
        <Line id="growth-plan" icon={Sparkles} name={planName} ring={ring === "growth"} chip={chip(monthly)}
          sub={`${till(monthly)}${monthly.given ? T(" · turned on by Shubhora", " · Shubhora ने चालू किया है") : monthly.autopay ? T(" · renews by itself every month", " · हर महीने अपने-आप renew") : ""}`}
          note={monthly.state === "active" || !status?.growth ? undefined : reminderText({ kind: "growth", mark: "ended", ref: "" }, status, hi, "").body}>
          {renewsHere(monthly) && <SubscribeButton tier="growth" className={BTN} onPaid={onRenewed}>{T("Renew Growth Plan", "Growth Plan renew करें")} · {GROWTH_PRICE} / {T("month", "महीना")}</SubscribeButton>}
          {monthly.state !== "ended" && planItems.length > 0 && <Fold label={what}><Items list={planItems} /></Fold>}
        </Line>
      )}
      {services.map((x) => (
        <Line key={x.key} id={`svc-${x.key}`} icon={Sparkles} name={T(SINGLE_SERVICES[x.key].en, SINGLE_SERVICES[x.key].hi)} sub={till(x)} chip={chip(x)}
          note={x.state === "active" ? undefined : reminderText({ kind: x.key, mark: "ended", ref: "" }, status!, hi, "").body} />
      ))}
      {card && <CardLine card={card} hi={hi} ring={ring === "card"} onRenewed={onCardRenewed} />}
      {children}
    </LineBox>
  );
}

/** The digital V-Card's year: free for 1 year, then ₹1,499 a year, covered by a running plan. The renew button shows only in the last 30
 *  days, the 7-day grace and while paused (or when a reminder's link came for it) — never pushed on a fresh account. */
function CardLine({ card, hi, ring, onRenewed }: { card: CardYear; hi: boolean; ring: boolean; onRenewed: () => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const d = (s: string | null) => day(s ? Date.parse(s) : null, hi) || "—";
  const price = `${rupees(CARD_RENEWAL.amount)} / ${T("year", "साल")}`;
  const due = card.days_left !== null && card.days_left <= 30;
  const say: { sub: string; chip: [Tone, string]; note?: string } = card.state === "included"
    ? { sub: T("Included in your plan, nothing extra to pay", "आपके plan में शामिल, अलग पैसा नहीं"), chip: ["good", T("On", "चालू")] }
    : card.state === "paused"
    ? { sub: T(`Year ended on ${d(card.until)}`, `साल ${d(card.until)} को पूरा हुआ`), chip: ["danger", T("Paused", "रुका हुआ")], note: T("People who open your link now see “Card renew karein”. Renew and it comes back right away. Your details, photos and customers are safe.", "आपका link खोलने वालों को “Card renew karein” दिखता है। Renew करते ही card तुरंत वापस आ जाएगा। आपकी जानकारी, photo और ग्राहक सुरक्षित हैं।") }
    : card.state === "grace"
    ? { sub: T(`Year ended on ${d(card.until)}`, `साल ${d(card.until)} को पूरा हुआ`), chip: ["amber", T("Renew now", "अभी renew करें")], note: T(`It keeps working till ${d(card.pause_on)}. After that your link shows “Card renew karein” until you renew.`, `यह ${d(card.pause_on)} तक चलता रहेगा। उसके बाद renew करने तक आपके link पर “Card renew karein” दिखेगा।`) }
    : { sub: card.until ? T(`${card.renewed ? "Active" : "Free"} till ${d(card.until)}`, `${d(card.until)} तक ${card.renewed ? "चालू" : "free"}`) : T("Active", "चालू"), chip: due ? ["amber", T(`${card.days_left} day${card.days_left === 1 ? "" : "s"} left`, `${card.days_left} दिन बाकी`)] : ["good", T("On", "चालू")] };
  const button = card.state === "paused" || card.state === "grace" || (card.state === "active" && (due || ring));
  return (
    <Line id="vcard" icon={IdCard} name="Digital V-Card" sub={say.sub} chip={say.chip} note={say.note} ring={ring}>
      {button && <CardRenewButton onDone={() => setTimeout(onRenewed, 1200)} className={BTN}>{T("Renew V-Card", "V-Card renew करें")} · {price}</CardRenewButton>}
      {card.state !== "included" && <p className="mt-1 text-xs text-muted">{button ? "" : T("After that ", "उसके बाद ")}{price}, {T("GST included. Every website plan includes it.", "GST शामिल। हर website plan में यह शामिल है।")}</p>}
    </Line>
  );
}
