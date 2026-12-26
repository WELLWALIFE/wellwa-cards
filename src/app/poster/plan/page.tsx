"use client";
// My plan — what the customer is on, what is left this month, and how to subscribe or renew.
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, Check, ChevronLeft, Sparkles, AlertTriangle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { NO_LOCK_IN, SAAS_PLANS, PREMIUM, PREMIUM_ITEMS, PREMIUM_FIRST_PAISE, PREMIUM_EXTRA_PAISE, GST_PCT, rupees, CARD_RENEWAL, PRO_CUSTOM, type SaasTier } from "@/lib/billing";
import { TalkToUs } from "@/components/talk-to-us";
import { waLink } from "@/lib/site-brand";
import { packsFor } from "@/lib/media/ad-pricing";
import { SubscribeButton } from "@/components/subscribe-button";
import { CardRenewButton } from "@/components/card-renew-button";
import { FlexPayments } from "@/components/poster/flex-payments";
import { SingleServicesBox } from "@/components/poster/single-services-box";
import { PlanParts } from "@/components/poster/plan-parts";
import { planChanged, usePlanStatus } from "@/lib/plan-status-client";

type Res = {
  tier: SaasTier | null; state: "none" | "active" | "grace" | "expired"; expires_at: string | null; days_left: number;
  credits: { monthly: number; packs: number; total: number }; trial: { days_left: number; expired: boolean } | null;
  // A plan given by Shubhora (Super Admin) lives on the profile, not in the paid subscription.
  given?: { plan: string; expires_at: string | null } | null;
  payments: { amount: number; created_at: string; provider_ref: string; plan?: string }[];
  /** The V-Card's year (null before migration 0057). */
  card: { state: "included" | "active" | "grace" | "paused"; until: string | null; days_left: number | null; pause_on: string | null; renewed: boolean } | null;
  /** The newest monthly autopay (null = never set up). */
  autopay?: { id: string; status: string; charge_at: string | null; paid_count: number } | null;
};
/** Razorpay states in which the monthly debit is on (the same three as lib/autopay.ts LIVE_STATES, which is server-only). */
const AUTOPAY_ON = ["authenticated", "active", "pending"];
const INCLUDED: Record<SaasTier, string[]> = {
  // Starter is no longer sold; it keeps its own list only for someone already on it. Standard is COMMON; Pro adds its own lines.
  starter: ["AI salesman on your website: it answers questions, suggests items, and takes orders and bookings", "WhatsApp order and UPI pay buttons for customers", "Bookings calendar with reminders", "Follow-up messages go out by themselves for every enquiry", "Festival wishes and offers to your customers", "A message asking for a Google review after every sale", "A report every Monday", "Change your website just by saying what you want; no Shubhora tag"],
  // No repeats of the common lines below (the list said "website" and "daily poster" twice).
  growth: [],
  pro: ["3 business profiles or brands", "10,000 AI replies a month", "5 team members who can use your customer list", "Your videos and pictures are made first, and you get help first"],
};
// The Standard plan in the owner's own words (16 Oct 2026); Pro (a running subscriber only) adds its own lines on top.
const COMMON = [
  "Digital business card on one link",
  "Standard website (up to 5 pages), with a sub-domain address",
  "Daily poster on Facebook, Instagram and WhatsApp Status",
  "Meta Ads (Facebook and Instagram)",
  "WhatsApp AI assistant that answers customers and filters leads",
  "AI Ad Studio and Reel Maker",
  "Google reviews and Google Business posts",
  "Works in 12 Indian languages",
  "WhatsApp AI replies, up to 1,000 a month (fair use)",
];
const HI: Record<string, string> = {
  "AI salesman on your website: it answers questions, suggests items, and takes orders and bookings": "आपकी website पर AI salesman: सवालों के जवाब देता है, सामान सुझाता है, order और booking लेता है",
  "WhatsApp order and UPI pay buttons for customers": "ग्राहकों के लिए WhatsApp order और UPI pay के button",
  "Bookings calendar with reminders": "Booking का calendar, reminder के साथ",
  "Follow-up messages go out by themselves for every enquiry": "हर enquiry पर follow-up message अपने-आप जाते हैं",
  "Festival wishes and offers to your customers": "आपके ग्राहकों को त्योहार की शुभकामनाएँ और offer",
  "A message asking for a Google review after every sale": "हर बिक्री के बाद Google review माँगने का message",
  "A report every Monday": "हर सोमवार एक report",
  "Change your website just by saying what you want; no Shubhora tag": "जो चाहिए बस बोलकर website बदलें; Shubhora का tag नहीं",
  "3 business profiles or brands": "3 business profile या brand",
  "10,000 AI replies a month": "महीने में 10,000 AI जवाब",
  "5 team members who can use your customer list": "5 team के लोग, जो आपकी ग्राहक list इस्तेमाल कर सकते हैं",
  "Your videos and pictures are made first, and you get help first": "आपके video और photo सबसे पहले बनते हैं, और मदद भी पहले मिलती है",
  "Digital business card on one link": "एक link पर digital business card",
  "Standard website (up to 5 pages), with a sub-domain address": "Standard website (5 page तक), sub-domain address के साथ",
  "Daily poster on Facebook, Instagram and WhatsApp Status": "Facebook, Instagram और WhatsApp Status पर रोज़ का poster",
  "Meta Ads (Facebook and Instagram)": "Meta Ads (Facebook और Instagram)",
  "WhatsApp AI assistant that answers customers and filters leads": "WhatsApp AI assistant, जो ग्राहकों को जवाब देता है और सही lead छाँटता है",
  "AI Ad Studio and Reel Maker": "AI Ad Studio और Reel Maker",
  "Google reviews and Google Business posts": "Google review और Google Business post",
  "Works in 12 Indian languages": "12 भारतीय भाषाओं में चलता है",
  "WhatsApp AI replies, up to 1,000 a month (fair use)": "WhatsApp AI जवाब, महीने में 1,000 तक (fair use)",
  // lib/billing.ts: taglines, Premium and Custom Solutions
  "An AI salesman on your website and WhatsApp": "आपकी website और WhatsApp पर AI salesman",
  "Standard website (up to 5 pages), social posting and WhatsApp AI": "Standard website (5 page तक), social posting और WhatsApp AI",
  "For teams, more brands and more AI video": "Team, ज़्यादा brand और ज़्यादा AI video के लिए",
  "Everything in Standard": "Standard का सब कुछ",
  "Premium website: a page for every product and service, About, Gallery, Contact, a layout made for your business": "Premium website: हर product और service का अपना page, About, Gallery, Contact, और आपके business के लिए बना layout",
  "Google SEO: every page and product on Google with schema and a sitemap": "Google SEO: हर page और product Google पर, schema और sitemap के साथ",
  "Try up to 3 layouts and keep the one you like": "3 layout तक आज़माएँ और जो पसंद आए वह रखें",
  "Advanced features for your trade (Orders · Silai for tailors and boutiques first): customised for you, charged separately": "आपके काम के लिए advanced features (सबसे पहले दर्ज़ी और boutique के लिए Orders · Silai): आपके हिसाब से बनाए जाते हैं, इनका पैसा अलग लगता है",
  "On request": "पूछने पर",
  "Need more than Standard or Premium? We build the software you need, set Shubhora up your way, and make daily work run by itself.": "Standard या Premium से ज़्यादा चाहिए? हम आपकी ज़रूरत का software बनाते हैं, Shubhora को आपके तरीके से set करते हैं, और रोज़ का काम अपने-आप चलने लगता है।",
  "A manager from Shubhora just for you": "Shubhora का एक manager, सिर्फ़ आपके लिए",
  "Software, apps and websites built for you": "आपके लिए बने software, app और website",
  "Shubhora set up the way your business works": "Shubhora वैसे set, जैसे आपका business चलता है",
  "Daily work done by itself — WhatsApp, customers, follow-ups, billing, reports": "रोज़ का काम अपने-आप — WhatsApp, ग्राहक, follow-up, billing, report",
  "Your own customer and business software, screens that show your numbers, and logins for your team": "आपका अपना ग्राहक और business software, आपके आँकड़े दिखाने वाली screen, और team के लिए login",
  "AI assistants and chat bots taught about your business": "आपके business के बारे में सिखाए हुए AI assistant और chat bot",
  "Works with your other tools — online payments, Tally, Google Sheets and what you already use": "आपके दूसरे tools के साथ चलता है — online payment, Tally, Google Sheets और जो आप पहले से इस्तेमाल करते हैं",
  "More brands and branches on one account": "एक account पर ज़्यादा brand और branch",
};
/** A list line or a billing text in the app's language (an unknown line stays as it is written). */
const tr = (hi: boolean, s: string) => (hi ? HI[s] ?? s : s);
const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

/** The digital V-Card's year: free for 1 year, then ₹1,499 a year, covered by a running Standard / Pro plan. The renew
 *  button shows only in the last 30 days, the 7-day grace and while paused — never pushed on a fresh account. */
function CardYearBox({ card, planLabel, highlight, onRenewed, hi }: { card: NonNullable<Res["card"]>; planLabel: string | null; highlight: boolean; onRenewed: () => void; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const price = `${rupees(CARD_RENEWAL.amount)} / ${T("year", "साल")}`;
  const renewBtn = <CardRenewButton onDone={() => setTimeout(onRenewed, 1200)} className="grad-brand mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white">{T("Renew V-Card", "V-Card renew करें")} — {price}</CardRenewButton>;
  if (card.state === "included") {
    return (
      <div id="vcard" className="rounded-2xl border border-good/40 bg-good/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Digital V-Card</p>
        <p className="mt-0.5 flex items-center gap-1.5 font-bold"><Check className="h-4 w-4 text-good" /> {hi ? `${planLabel ?? "आपके plan"} में शामिल` : `Included in ${planLabel ?? "your plan"}`}</p>
        <p className="mt-0.5 text-xs text-muted">{T("No extra V-Card charge while your plan is running.", "जब तक आपका plan चल रहा है, V-Card का अलग पैसा नहीं लगता।")}</p>
      </div>
    );
  }
  if (card.state === "paused") {
    return (
      <div id="vcard" className={`rounded-2xl border-2 border-danger/50 bg-danger/5 p-4 ${highlight ? "ring-2 ring-danger/40" : ""}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-danger">Digital V-Card · {T("paused", "रुका हुआ")}</p>
        <p className="mt-1 text-sm text-ink">{hi ? `आपके V-Card का साल ${d(card.until)} को पूरा हो गया। अब आपका link खोलने वालों को “Card renew karein” दिखता है। Renew करते ही card तुरंत वापस आ जाएगा। आपकी जानकारी, photo और ग्राहक सुरक्षित हैं।` : `Your V-Card year ended on ${d(card.until)}. People who open your link now see “Card renew karein”. Renew and it comes back right away. Your details, photos and customers are safe.`}</p>
        {renewBtn}
        <p className="mt-1.5 text-[11px] text-faint">{price}, {T("GST included · or choose Standard below, which includes the V-Card.", "GST शामिल · या नीचे Standard चुनें, उसमें V-Card शामिल है।")}</p>
      </div>
    );
  }
  if (card.state === "grace") {
    return (
      <div id="vcard" className={`rounded-2xl border-2 border-amber/50 bg-amber/10 p-4 ${highlight ? "ring-2 ring-amber/40" : ""}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-amber">Digital V-Card · {T("renew now", "अभी renew करें")}</p>
        <p className="mt-1 text-sm text-ink">{hi ? `आपके V-Card का साल ${d(card.until)} को पूरा हो गया। यह ${d(card.pause_on)} तक चलता रहेगा। उसके बाद renew करने तक आपके link पर “Card renew karein” दिखेगा।` : `Your V-Card year ended on ${d(card.until)}. It keeps working till ${d(card.pause_on)}. After that your link shows “Card renew karein” until you renew.`}</p>
        {renewBtn}
        <p className="mt-1.5 text-[11px] text-faint">{price}, {T("GST included · or choose Standard below, which includes the V-Card.", "GST शामिल · या नीचे Standard चुनें, उसमें V-Card शामिल है।")}</p>
      </div>
    );
  }
  const due = card.days_left !== null && card.days_left <= 30;
  return (
    <div id="vcard" className={`rounded-2xl border p-4 ${due ? "border-amber/50 bg-amber/5" : "border-border"} ${highlight ? "ring-2 ring-brand/40" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Digital V-Card</p>
          <p className="mt-0.5 font-bold">{card.until ? (hi ? `${d(card.until)} तक ${card.renewed ? "चालू" : "free"}` : `${card.renewed ? "Active" : "Free"} till ${d(card.until)}`) : T("Active", "चालू")}</p>
        </div>
        {card.days_left !== null && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${due ? "bg-amber/10 text-amber" : "bg-good/10 text-good"}`}>{hi ? `${card.days_left} दिन बाकी` : `${card.days_left} day${card.days_left === 1 ? "" : "s"} left`}</span>}
      </div>
      {due || highlight ? renewBtn : null}
      <p className="mt-1.5 text-[11px] text-faint">{hi ? `उसके बाद ${price}, GST शामिल। Standard में यह शामिल है।` : `After that it is ${price}, GST included. Standard includes it.`}</p>
    </div>
  );
}

function MyPlan() {
  const router = useRouter();
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const params = useSearchParams();
  const welcome = params.get("welcome") === "1";
  // From the paused card's "Card renew karein" button or a reminder: open on the V-Card box.
  const renew = params.get("renew") === "card", renewGrowth = params.get("renew") === "growth";
  // What this account has, each part with its own end date (24 Dec 2026).
  const status = usePlanStatus();
  const [r, setR] = useState<Res | null>(null);
  const [err, setErr] = useState("");
  /** When this page was opened: a date is called "ahead" or "passed" against it. */
  const [openedAt] = useState(() => Date.now());
  const [packs, setPacks] = useState<{ credits: number; paise: number }[] | null>(null);
  // "Stop automatic payment": asked first, then the result is said here.
  const [stop, setStop] = useState<"" | "ask" | "busy" | "done" | "failed">("");
  const [stopErr, setStopErr] = useState("");

  const load = useCallback(async () => {
    let res: Awaited<ReturnType<typeof api<Res & { error?: string }>>>;
    try { res = await api<Res & { error?: string }>("/api/poster/plan"); } catch { setErr("offline"); return; }
    if (!res.ok) { setErr("failed"); return; }
    setR(res.data);
    api<{ packs?: { credits: number; paise: number }[] }>("/api/poster/pay/credits").then((x) => { if (x.ok && x.data.packs?.length) setPacks(x.data.packs); }).catch(() => {});
  }, []);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(renew ? "/poster/plan?renew=card" : renewGrowth ? "/poster/plan?renew=growth" : "/poster/plan")}`); return; } load(); })(); }, [router, load, renew, renewGrowth]);
  useEffect(() => { if (renewGrowth && status?.growth && r) document.getElementById("growth-plan")?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [renewGrowth, status, r]);
  useEffect(() => { if (renew && r?.card) document.getElementById("vcard")?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [renew, r?.card]);

  // Stops the monthly debit (POST /api/billing/autopay/cancel, as it is). The month already paid keeps running; nothing is deleted.
  async function stopAutopay() {
    setStop("busy"); setStopErr("");
    try {
      const x = await api<{ ok?: boolean; error?: string }>("/api/billing/autopay/cancel", { method: "POST" });
      if (x.ok && x.data.ok) { setStop("done"); planChanged(); void load(); return; }
      setStopErr(x.data.error && !hi ? x.data.error : "");
    } catch { /* said below */ }
    setStop("failed");
  }

  // This page is opened from many places (the paywalls, Me, Home, Connections, Social, Business, reminders): Back = the screen the owner was just on;
  // opened fresh (a reminder, a renew link), Me. The loading and error screens carry the way out too: a page that is slow or failed to load must not be a dead end.
  // In the sign-up "Choose your plan" run (welcome=1) there is no Back (it would land on the finished sign-up form): the way on is Skip.
  const backBtn = <button type="button" onClick={() => goBack(router, "/poster/more")} className="text-muted" aria-label={lang === "en" ? "Back" : "पीछे"}><ChevronLeft className="h-5 w-5" /></button>;
  const skipBtn = <Link href="/poster/onboard?skip=1" className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink">{T("Skip for now →", "अभी छोड़ें →")}</Link>;
  const exitRow = <div className="flex items-center gap-2">{welcome ? <div className="ml-auto">{skipBtn}</div> : backBtn}</div>;
  if (err) return <div className="space-y-4">{exitRow}<div className="py-16 text-center space-y-3"><p className="text-sm text-danger">{err === "offline" ? T("No internet right now. Check your connection and try again.", "अभी internet नहीं है। Connection देखकर दोबारा try करें।") : T("We could not open your plan. Please try again.", "आपका plan नहीं खुल पाया। दोबारा try करें।")}</p><button type="button" onClick={() => { setErr(""); void load(); }} className="grad-brand rounded-xl px-5 py-2.5 text-sm font-semibold text-white">{T("Try again", "दोबारा try करें")}</button></div></div>;
  if (!r) return <div className="space-y-4">{exitRow}<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div></div>;
  const on = r.tier ? SAAS_PLANS[r.tier] : null;
  // A plan given by Shubhora runs everything even when an old paid subscription has ended (Wellwa, 6 Dec 2026: "Your plan has
  // ended" was shown over a Growth plan given till Nov 2027): no ended / grace warning then, the given plan is shown instead.
  const givenOn = !!r.given && (!on || r.state === "expired" || r.state === "grace");
  // "Bonus credits end on …" is said only while that day is still ahead (seen live, 26 Dec 2026: a plan that ended on 24 Oct still
  // said "end on 24 Oct 2026"). After it the bonus credits are over: the line says only what is still true, bought credits stay.
  const bonusRuns = !!r.expires_at && new Date(r.expires_at).getTime() > openedAt;
  // The parts box below says it with the dates; this line stays for when the dates could not be read.
  const banner = (givenOn || status?.growth) && (r.state === "expired" || r.state === "grace") ? null
    : r.state === "grace"
    ? { cls: "border-amber/50 bg-amber/10 text-amber", text: hi ? `आपका plan ${d(r.expires_at)} को खत्म हो गया। कुछ दिन और सब कुछ चलता रहेगा। Renew कर लें ताकि कुछ रुके नहीं।` : `Your plan ended on ${d(r.expires_at)}. Everything still works for a few more days. Renew so that nothing stops.` }
    : r.state === "expired"
    ? { cls: "border-danger/50 bg-danger/5 text-danger", text: T("Your plan has ended. Auto-posting, the WhatsApp assistant and new AI videos are paused. Your card, website and data are safe.", "आपका plan खत्म हो गया है। Auto-posting, WhatsApp assistant और नए AI video रुके हुए हैं। आपका card, website और data सुरक्षित हैं।") }
    : r.trial && !r.trial.expired
    ? { cls: "border-brand/50 bg-brand-soft/40 text-brand-ink", text: hi ? `Free trial: ${r.trial.days_left} दिन बाकी। आप कभी भी plan ले सकते हैं। Trial का कोई पैसा नहीं लगता।` : `Free trial: ${r.trial.days_left} day${r.trial.days_left === 1 ? "" : "s"} left. You can subscribe any time. The trial costs nothing.` }
    : null;
  // The monthly debit is on: the status says so, or (when the status could not be read) the newest mandate does.
  const autopayOn = !!status?.growth?.autopay || (!!r.autopay && AUTOPAY_ON.includes(r.autopay.status));
  const paidTill = r.expires_at ? d(r.expires_at) : status?.growth?.until ? d(new Date(status.growth.until).toISOString()) : "";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {/* Not in the sign-up "Choose your plan" run: Back there would land on the finished sign-up form; Skip / Start free go on. */}
        {!welcome && backBtn}
        <h1 className="flex-1 text-lg font-bold">{welcome ? T("Choose your plan", "अपना plan चुनें") : T("My plan", "मेरा plan")}</h1>
        {/* Skip (owner's call, 23 Sep 2026): straight into the app on the free plan; details can be filled any time from Setup. */}
        {welcome && skipBtn}
      </div>
      {welcome && (
        <div className="space-y-2">
          <p className="text-sm text-muted">{T("Your account is ready. Choose a plan for your website and digital card.", "आपका account तैयार है। अपनी website और digital card के लिए plan चुनें।")}</p>
        </div>
      )}
      {banner && <p className={`rounded-xl border p-3 text-sm ${banner.cls}`}>{r.state === "expired" || r.state === "grace" ? <AlertTriangle className="mr-1.5 inline h-4 w-4" /> : null}{banner.text}</p>}

      {!welcome && status && <PlanParts status={status} highlight={renewGrowth} onRenewed={() => { planChanged(); setTimeout(() => void load(), 1200); }} />}

      {on && r.state !== "expired" && (
        <div className="rounded-2xl border border-brand/40 bg-brand-soft/30 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{T("Current plan", "अभी का plan")}</p>
              <p className="text-lg font-bold">{on.label}</p>
              <p className="text-sm text-muted">{hi ? `${rupees(on.amount)} महीना · ${d(r.expires_at)} तक चालू` : `${rupees(on.amount)} a month · active till ${d(r.expires_at)}`}</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.state === "active" ? "bg-good/10 text-good" : "bg-amber/10 text-amber"}`}>{r.state === "active" ? (hi ? `${r.days_left} दिन बाकी` : `${r.days_left} days left`) : T("Renew now", "अभी renew करें")}</span>
          </div>
        </div>
      )}

      {/* A plan Shubhora turned on (owner, 6 Dec 2026: Wellwa's Growth plan showed "No plan yet" here although everything worked). */}
      {givenOn && r.given && (
        <div className="rounded-2xl border border-brand/40 bg-brand-soft/30 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{T("Current plan", "अभी का plan")}</p>
          <p className="text-lg font-bold">{r.given.plan === "team" ? "Team plan" : "Growth plan"}</p>
          <p className="text-sm text-muted">{T("Turned on by Shubhora", "Shubhora ने चालू किया है")}{r.given.expires_at ? (hi ? ` · ${d(r.given.expires_at)} तक चालू` : ` · active till ${d(r.given.expires_at)}`) : ""}</p>
        </div>
      )}

      {/* Stop automatic payment (26 Dec 2026: the API was there, no screen called it). Asked first, then the result is said. */}
      {!welcome && (autopayOn || stop === "done") && (
        <div className="rounded-2xl border border-border p-4">
          {stop === "done" ? (
            <p className="flex items-start gap-1.5 text-sm text-ink"><Check className="mt-0.5 h-4 w-4 shrink-0 text-good" /><span><b>{T("Automatic payment is stopped.", "Automatic payment बंद हो गया।")}</b> {paidTill ? (hi ? `आपका plan ${paidTill} तक चलता रहेगा। उसके बाद यह अपने-आप renew नहीं होगा।` : `Your plan stays active until ${paidTill}. After that it will not renew by itself.`) : T("No more money will be taken by itself.", "अब अपने-आप कोई पैसा नहीं कटेगा।")}</span></p>
          ) : stop === "ask" || stop === "busy" ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-ink">{T("Stop automatic payment?", "Automatic payment बंद करें?")}</p>
              <p className="text-sm text-muted">{paidTill ? (hi ? `आपका plan ${paidTill} तक चालू रहेगा; उसके बाद यह अपने-आप renew नहीं होगा।` : `Your plan stays active until ${paidTill}; it will not renew by itself.`) : T("Your plan stays active till the end of the month you have paid for; it will not renew by itself.", "जिस महीने का पैसा दे चुके हैं, उसके अंत तक plan चालू रहेगा; उसके बाद यह अपने-आप renew नहीं होगा।")} {T("Nothing is deleted.", "कुछ भी delete नहीं होता।")}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={stop === "busy"} onClick={() => setStop("")} className="rounded-xl border border-border py-2.5 text-sm font-semibold text-ink disabled:opacity-60">{T("No, keep it on", "नहीं, चालू रखें")}</button>
                <button type="button" disabled={stop === "busy"} onClick={() => void stopAutopay()} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-danger py-2.5 text-sm font-semibold text-white disabled:opacity-60">{stop === "busy" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{T("Yes, stop it", "हाँ, बंद करें")}</button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-muted"><b className="text-ink">{T("Automatic payment is on.", "Automatic payment चालू है।")}</b> {T("Your plan is paid by itself every month.", "आपके plan का पैसा हर महीने अपने-आप कटता है।")}</p>
              {stop === "failed" && <p className="text-sm text-danger" role="alert">{stopErr || T("We could not stop it right now. Please try again, or stop it from your UPI app or bank.", "अभी बंद नहीं हो पाया। दोबारा try करें, या अपने UPI app या bank से बंद कर दें।")}</p>}
              <button type="button" onClick={() => setStop("ask")} className="rounded-xl border border-border px-3 py-2.5 text-sm font-semibold text-ink">{T("Stop automatic payment", "Automatic payment बंद करें")}</button>
            </div>
          )}
        </div>
      )}

      {!welcome && r.card && <CardYearBox card={r.card} planLabel={on && r.state !== "expired" ? on.label : null} highlight={renew} onRenewed={load} hi={hi} />}

      {!welcome && <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border p-3"><p className="text-2xl font-bold tabular-nums">{r.credits.monthly}</p><p className="text-xs text-muted">{T("Bonus credits this month", "इस महीने के bonus credits")}</p></div>
        <div className="rounded-xl border border-border p-3"><p className="text-2xl font-bold tabular-nums">{r.credits.packs}</p><p className="text-xs text-muted">{T("Credits you bought (never expire)", "आपके ख़रीदे credits (कभी खत्म नहीं होते)")}</p></div>
      </div>}
      {!welcome && <p className="text-xs text-muted">{on && r.expires_at && bonusRuns ? <>{hi ? `Bonus credits ${d(r.expires_at)} को खत्म होंगे। बचे हुए आगे नहीं जुड़ते। Bonus credits हमेशा पहले इस्तेमाल होते हैं। ` : `Bonus credits end on ${d(r.expires_at)}. Unused ones do not carry over. Bonus credits are always used first. `}</> : r.given || on ? <>{T("Bought credits never expire. ", "ख़रीदे हुए credits कभी खत्म नहीं होते। ")}</> : <>{T("No plan yet — bought credits never expire. ", "अभी कोई plan नहीं — ख़रीदे हुए credits कभी खत्म नहीं होते। ")}</>}<Link href="/poster/video" className="underline">{T("Use them in Product video →", "इन्हें Product video में इस्तेमाल करें →")}</Link></p>}

      {/* Flexible payments (owner, 1 Nov 2026): requests made for this account, the advance balance, "pay a different amount". */}
      {!welcome && <FlexPayments onChanged={() => void load()} />}

      <h2 className="pt-2 text-sm font-bold">{welcome ? T("Paid plans", "Paid plans") : on ? T("Change plan", "Plan बदलें") : "Plans"}</h2>
      <p className="rounded-xl border border-good/30 bg-good/10 px-3 py-2 text-xs text-ink"><b>{hi ? NO_LOCK_IN.shortHi : NO_LOCK_IN.short}{hi ? "।" : "."}</b> {hi ? NO_LOCK_IN.hi.replace(/^कोई lock-in नहीं। /, "") : NO_LOCK_IN.en.replace(/^No lock-in\. /, "")}</p>
      <div className="space-y-3">
        {/* Sold here: Standard, Premium and Custom Solutions (owner, 16 Oct 2026). Starter and Pro are no longer offered;
            someone already on one of them still sees their own running plan and can renew it. */}
        {(r.tier === "pro" ? (["growth", "pro"] as const) : r.tier === "starter" ? (["starter", "growth"] as const) : (["growth"] as const)).map((tier, i) => {
          const p = SAAS_PLANS[tier]; const current = r.tier === tier && r.state === "active";
          return (
            <div key={tier} className={`rounded-2xl border p-4 ${current ? "border-good/50 bg-good/5" : tier === "growth" ? "border-brand/60" : "border-border"}`}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-bold">{welcome ? `${i + 2}. ` : ""}{p.label}{tier === "starter" && !current ? <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-ink">AI salesman</span> : null}</p>
                <p className="text-sm"><b className="text-lg">{rupees(p.amount)}</b> <span className="text-muted">{T("/ month, GST included", "/ महीना, GST शामिल")}</span></p>
              </div>
              <p className="text-xs text-muted">{tr(hi, p.tagline)} · {rupees(p.base)} + {GST_PCT}% GST</p>
              <ul className="mt-2 space-y-1">
                {(tier === "starter" ? INCLUDED.starter : [...COMMON, ...INCLUDED[tier]]).map((f) => <li key={f} className="flex items-start gap-1.5 text-xs text-muted"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />{tr(hi, f)}</li>)}
              </ul>
              {current
                ? <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-good"><Check className="h-4 w-4" /> {T("Your current plan", "आपका अभी का plan")}</p>
                : <SubscribeButton tier={tier} className="grad-brand mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white">{r.tier === tier ? (hi ? `${p.label} renew करें` : `Renew ${p.label}`) : (hi ? `${p.label} लें` : `Subscribe to ${p.label}`)}</SubscribeButton>}
            </div>
          );
        })}
        {/* Premium: ₹5,999 for the FIRST month only, then ₹2,999 a month (one autopay). Someone already on Standard pays just the ₹3,000 difference. */}
        {r.tier !== "pro" && r.tier !== "starter" && !(r as { premium?: boolean }).premium && (() => {
          const onStandard = r.tier === "growth" && r.state === "active";
          const n = welcome ? 3 : null;
          return (
            <div className="rounded-2xl border-2 border-brand p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-bold">{n ? `${n}. ` : ""}{PREMIUM.label}<span className="ml-2 rounded-full bg-good/10 px-2 py-0.5 text-[11px] font-semibold text-good">{T("Most popular", "सबसे ज़्यादा पसंद")}</span></p>
                {onStandard
                  ? <p className="text-sm"><b className="text-lg">{rupees(PREMIUM_EXTRA_PAISE)}</b> <span className="text-muted">{T("more, one time", "और, एक बार")}</span></p>
                  : <p className="text-sm"><b className="text-lg">{rupees(PREMIUM_FIRST_PAISE)}</b> <span className="text-muted">{T("first month only", "सिर्फ़ पहले महीने")}</span></p>}
              </div>
              <p className="text-xs text-muted">
                {onStandard
                  ? <>{hi ? `आप Standard पर हैं, इसलिए सिर्फ़ ${rupees(PREMIUM_EXTRA_PAISE)} का फ़र्क देना है। उसके बाद ${rupees(SAAS_PLANS.growth.amount)} महीना ही रहेगा। ` : `You are on Standard, so you pay only the ${rupees(PREMIUM_EXTRA_PAISE)} difference. After that it stays ${rupees(SAAS_PLANS.growth.amount)} a month. `}</>
                  : <>{hi ? `फिर दूसरे महीने से ${rupees(SAAS_PLANS.growth.amount)} महीना। ` : `Then ${rupees(SAAS_PLANS.growth.amount)} a month from the 2nd month. `}</>}
                {T("GST included.", "GST शामिल।")}
              </p>
              <ul className="mt-2 space-y-1">
                {PREMIUM_ITEMS.map((f) => <li key={f} className="flex items-start gap-1.5 text-xs text-muted"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />{tr(hi, f)}</li>)}
              </ul>
              <SubscribeButton tier="growth" premium className="grad-brand mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white">{onStandard ? (hi ? `Premium में upgrade करें — ${rupees(PREMIUM_EXTRA_PAISE)} और` : `Upgrade to Premium — ${rupees(PREMIUM_EXTRA_PAISE)} more`) : T("Get Premium", "Premium लें")}</SubscribeButton>
            </div>
          );
        })()}
        {/* Single services (owner, 28 Nov 2026): only for an account without a running plan — a plan already has all of them. */}
        {!welcome && !(on && r.state !== "expired") && <SingleServicesBox />}
        {r.tier !== "pro" && (
          <div className="rounded-2xl border border-border p-4">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold">{welcome ? (r.tier === "starter" ? "3. " : "4. ") : ""}{PRO_CUSTOM.label}</p>
              <p className="text-sm"><b className="text-lg">{tr(hi, PRO_CUSTOM.price)}</b> <span className="text-muted">{T("price", "दाम")}</span></p>
            </div>
            <p className="text-xs text-muted">{tr(hi, PRO_CUSTOM.tagline)}</p>
            <ul className="mt-2 space-y-1">
              {PRO_CUSTOM.items.map((f) => <li key={f} className="flex items-start gap-1.5 text-xs text-muted"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />{tr(hi, f)}</li>)}
            </ul>
            <div className="mt-3"><TalkToUs label={T(PRO_CUSTOM.cta, "हमसे बात करें")} /></div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border p-3">
        <p className="text-sm font-semibold">{T("Need more credits?", "और credits चाहिए?")}</p>
        {/* The price list MUST be the one this owner will be charged, so it comes from the same
            GET /api/poster/pay/credits the Buy box uses (the server decides who counts as a
            subscriber — a trial of the suite does too). Until it answers, the local guess. */}
        <p className="mt-1 text-xs text-muted">{T("Packs never expire. They are used after your bonus credits run out:", "Pack कभी खत्म नहीं होते। ये bonus credits खत्म होने के बाद इस्तेमाल होते हैं:")} {(packs ?? packsFor(!!on && r.state !== "expired")).map((c) => (hi ? `${rupees(c.paise)} में ${c.credits}` : `${c.credits} for ${rupees(c.paise)}`)).join(" · ")}{hi ? "।" : "."}</p>
        {/* ?credits=1 opens the packs straight away — the old link landed on step 5 where they only appear if the balance is already too low. */}
        <Link href="/poster/video?credits=1" className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-brand px-3 py-2.5 text-sm font-semibold text-brand-ink"><Sparkles className="h-4 w-4" /> {T("Buy credits", "Credits ख़रीदें")}</Link>
      </div>

      {r.payments.length > 0 && (
        <div className="rounded-xl border border-border p-3">
          <p className="mb-1.5 text-sm font-semibold">{T("Payments", "Payments")}</p>
          {r.payments.map((p) => (
            <div key={p.provider_ref} className="flex items-center justify-between gap-2 border-t border-border py-1.5 text-xs first:border-0">
              <span>{d(p.created_at)}</span><span className="text-muted">{p.plan === "card" ? T("V-Card · 1 year", "V-Card · 1 साल") : "Plan"}</span><span className="tabular-nums">{rupees(p.amount)}</span><span className="mono text-faint">{p.provider_ref.slice(-8)}</span>
            </div>
          ))}
          {/* No invoice is made by the app: the line opens WhatsApp to support with the sentence ready (the newest payment's date). */}
          <p className="mt-2 text-[11px] text-faint">{T("Billed by Wellwa Life India Pvt Ltd.", "Bill Wellwa Life India Pvt Ltd की ओर से।")} {T("Need a GST invoice?", "GST invoice चाहिए?")} <a href={waLink(hi ? `मुझे ${d(r.payments[0].created_at)} के payment का GST invoice चाहिए।` : `I need the GST invoice for my payment of ${d(r.payments[0].created_at)}.`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink underline">{T("Ask us on WhatsApp", "WhatsApp पर माँगें")}</a></p>
        </div>
      )}
    </div>
  );
}

// useSearchParams needs a Suspense boundary at build time.
export default function MyPlanPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><MyPlan /></Suspense>;
}
