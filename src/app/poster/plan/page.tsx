"use client";
// My plan (redesigned 27 Dec 2026; owner: "My plan ko bhi aapko sahi se design karna padega"). Four boxes, each with one job:
//   1 What you have now   the website, the monthly plan, the V-Card, each with its date; Renew only when it is due (plan-parts.tsx)
//   2 Credits             what is left, the packs, where they went (credits-box.tsx); Home's "Add credits" opens the page on it (?go=credits)
//   3 Plans               only what can still be taken, short, the rest of each list opens in place (plan-card.tsx)
//   4 Payments            the advance balance, a different amount, what was paid, the GST invoice
// Phone: one column; plans stand before credits for an account that has nothing paid yet. Computer: 1 and 3 left, 2 and 4 right.
// What is shown when: lib/my-plan.ts (tested). ?renew=card / ?renew=growth (reminders) colour their line; ?welcome=1 is the sign-up's "choose your plan".
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, Check, ChevronLeft, AlertTriangle, RefreshCw } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { GROWTH_ITEMS, GROWTH_ITEMS_HI, NO_LOCK_IN, SAAS_PLANS, PREMIUM_EXTRA_PAISE, GST_PCT, rupees, PRO_CUSTOM, type SaasTier } from "@/lib/billing";
import { autopayOn, monthlyPlan, offers, paidNow, type PlanRes } from "@/lib/my-plan";
import { day } from "@/lib/plan-status";
import { TalkToUs } from "@/components/talk-to-us";
import { waLink } from "@/lib/site-brand";
import { SubscribeButton } from "@/components/subscribe-button";
import { FlexPayments } from "@/components/poster/flex-payments";
import { SingleServicesBox } from "@/components/poster/single-services-box";
import { planList } from "@/components/poster/website-plan";
import { HaveBox } from "@/components/poster/plan-parts";
import { PlanCard } from "@/components/poster/plan-card";
import { CreditsBox } from "@/components/poster/credits-box";
import { LineBox } from "@/components/poster/line-box";
import { planChanged, usePlanStatus } from "@/lib/plan-status-client";

const INCLUDED: Record<SaasTier, string[]> = {
  // Starter is no longer sold; it keeps its own list only for someone already on it. Standard is COMMON; Pro adds its own lines.
  starter: ["AI salesman on your website: it answers questions, suggests items, and takes orders and bookings", "WhatsApp order and UPI pay buttons for customers", "Bookings calendar with reminders", "Follow-up messages go out by themselves for every enquiry", "Festival wishes and offers to your customers", "A message asking for a Google review after every sale", "A report every Monday", "Change your website just by saying what you want; no Shubhora tag"],
  // No repeats of the common lines below (the list said "website" and "daily poster" twice).
  growth: [],
  pro: ["3 business profiles or brands", "10,000 AI replies a month", "5 team members who can use your customer list", "Your videos and pictures are made first, and you get help first"],
};
// The Growth Plan's list, one source with the Pricing page; Pro (a running subscriber only) adds its own lines on top.
const COMMON = GROWTH_ITEMS;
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
  ...Object.fromEntries(GROWTH_ITEMS.map((x, i) => [x, GROWTH_ITEMS_HI[i]])),
  // lib/billing.ts: taglines, Premium and Custom Solutions
  "An AI salesman on your website and WhatsApp": "आपकी website और WhatsApp पर AI salesman",
  "Daily posters, WhatsApp AI and CRM, by the month": "रोज़ के poster, WhatsApp AI और CRM, महीने के हिसाब से",
  "For teams, more brands and more AI video": "Team, ज़्यादा brand और ज़्यादा AI video के लिए",
  "On request": "पूछने पर",
  "Need more than these plans? We build the software you need, set Shubhora up your way, and make daily work run by itself.": "इन plans से ज़्यादा चाहिए? हम आपकी ज़रूरत का software बनाते हैं, Shubhora को आपके तरीके से set करते हैं, और रोज़ का काम अपने-आप चलने लगता है।",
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

/** "Stop automatic payment" as a line of "What you have now" (26 Dec 2026: the API was there, no screen called it). Asked first, then the
 *  result is said. The month already paid keeps running; nothing is deleted (POST /api/billing/autopay/cancel). */
function AutopayLine({ paidTill, onStopped, hi }: { paidTill: string; onStopped: () => void; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [stop, setStop] = useState<"" | "ask" | "busy" | "done" | "failed">("");
  const [stopErr, setStopErr] = useState("");
  async function stopAutopay() {
    setStop("busy"); setStopErr("");
    try {
      const x = await api<{ ok?: boolean; error?: string }>("/api/billing/autopay/cancel", { method: "POST" });
      if (x.ok && x.data.ok) { setStop("done"); onStopped(); return; }
      setStopErr(x.data.error && !hi ? x.data.error : "");
    } catch { /* said below */ }
    setStop("failed");
  }
  if (stop === "done") return <p role="status" className="flex items-start gap-1.5 p-4 text-sm text-ink"><Check className="mt-0.5 h-4 w-4 shrink-0 text-good" /><span><b>{T("Automatic payment is stopped.", "Automatic payment बंद हो गया।")}</b> {paidTill ? T(`Your plan stays active until ${paidTill}. After that it will not renew by itself.`, `आपका plan ${paidTill} तक चलता रहेगा। उसके बाद यह अपने-आप renew नहीं होगा।`) : T("No more money will be taken by itself.", "अब अपने-आप कोई पैसा नहीं कटेगा।")}</span></p>;
  if (stop === "ask" || stop === "busy") return (
    <div className="space-y-3 p-4">
      <p className="text-sm font-semibold text-ink">{T("Stop automatic payment?", "Automatic payment बंद करें?")}</p>
      <p className="text-sm text-muted">{paidTill ? T(`Your plan stays active until ${paidTill}; it will not renew by itself.`, `आपका plan ${paidTill} तक चालू रहेगा; उसके बाद यह अपने-आप renew नहीं होगा।`) : T("Your plan stays active till the end of the month you have paid for; it will not renew by itself.", "जिस महीने का पैसा दे चुके हैं, उसके अंत तक plan चालू रहेगा; उसके बाद यह अपने-आप renew नहीं होगा।")} {T("Nothing is deleted.", "कुछ भी delete नहीं होता।")}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={stop === "busy"} onClick={() => setStop("")} className="min-h-11 rounded-xl border border-border text-sm font-semibold text-ink disabled:opacity-60">{T("No, keep it on", "नहीं, चालू रखें")}</button>
        <button type="button" disabled={stop === "busy"} onClick={() => void stopAutopay()} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-danger text-sm font-semibold text-white disabled:opacity-60">{stop === "busy" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{T("Yes, stop it", "हाँ, बंद करें")}</button>
      </div>
    </div>
  );
  return (
    <div className="p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><RefreshCw className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1"><p className="font-bold leading-snug">{T("Automatic payment", "Automatic payment")}</p><p className="text-[13px] text-muted">{T("On: your plan is paid by itself every month", "चालू: plan का पैसा हर महीने अपने-आप कटता है")}</p></div>
        <button type="button" onClick={() => setStop("ask")} className="min-h-10 shrink-0 rounded-xl border border-border px-3 text-sm font-semibold text-ink">{T("Stop", "बंद करें")}</button>
      </div>
      {stop === "failed" && <p className="mt-2 text-sm text-danger" role="alert">{stopErr || T("We could not stop it right now. Please try again, or stop it from your UPI app or bank.", "अभी बंद नहीं हो पाया। दोबारा try करें, या अपने UPI app या bank से बंद कर दें।")}</p>}
    </div>
  );
}

const BTN = "grad-brand inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white";
function MyPlan() {
  const router = useRouter();
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const params = useSearchParams();
  const welcome = params.get("welcome") === "1", go = params.get("go") === "credits";
  // From the paused card's "Card renew karein" button or a reminder: open on that line.
  const renew = params.get("renew") === "card" ? "card" as const : params.get("renew") === "growth" ? "growth" as const : "";
  // What this account has, each part with its own end date (24 Dec 2026).
  const status = usePlanStatus();
  const [r, setR] = useState<PlanRes | null>(null);
  const [err, setErr] = useState("");
  /** When this page was opened: a date is called "ahead" or "passed" against it. */
  const [openedAt] = useState(() => Date.now());
  /** A payment or a request changed something: the payment lines are read again. */
  const [round, setRound] = useState(0);
  const [allPaid, setAllPaid] = useState(false);

  const load = useCallback(async () => {
    let res: Awaited<ReturnType<typeof api<PlanRes & { error?: string }>>>;
    try { res = await api<PlanRes & { error?: string }>("/api/poster/plan", { fresh: true }); } catch { setErr("offline"); return; }
    if (!res.ok) { setErr("failed"); return; }
    setR(res.data);
  }, []);
  const again = () => { planChanged(); setRound((n) => n + 1); setTimeout(() => void load(), 1200); };
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { const q = params.toString(); router.replace(`/login?next=${encodeURIComponent(`/poster/plan${q ? `?${q}` : ""}`)}`); return; } load(); })(); }, [router, load, params]);
  // The box a link came for: scrolled to once it is drawn (the lines above it have their height by then).
  const target = go ? "credits" : renew === "card" ? "vcard" : renew === "growth" ? "growth-plan" : "";
  const drawn = !!r && (!!status || !renew);
  useEffect(() => { if (!target || !drawn) return; const t = setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: target === "credits" ? "start" : "center" }), 250); return () => clearTimeout(t); }, [target, drawn]);

  // This page is opened from many places (the paywalls, Me, Home, Connections, Social, Business, reminders): Back = the screen the owner was just on;
  // opened fresh (a reminder, a renew link), Me. The loading and error screens carry the way out too: a page that is slow or failed to load must not be a dead end.
  // In the sign-up "Choose your plan" run (welcome=1) there is no Back (it would land on the finished sign-up form): the way on is Skip.
  const backBtn = <button type="button" onClick={() => goBack(router, "/poster/more")} className="text-muted" aria-label={T("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></button>;
  const skipBtn = <Link href="/poster/onboard?skip=1" className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink">{T("Skip for now →", "अभी छोड़ें →")}</Link>;
  const exitRow = <div className="flex items-center gap-2">{welcome ? <div className="ml-auto">{skipBtn}</div> : backBtn}</div>;
  if (err) return <div className="space-y-4">{exitRow}<div className="py-16 text-center space-y-3"><p className="text-sm text-danger">{err === "offline" ? T("No internet right now. Check your connection and try again.", "अभी internet नहीं है। Connection देखकर दोबारा try करें।") : T("We could not open your plan. Please try again.", "आपका plan नहीं खुल पाया। दोबारा try करें।")}</p><button type="button" onClick={() => { setErr(""); void load(); }} className="grad-brand rounded-xl px-5 py-2.5 text-sm font-semibold text-white">{T("Try again", "दोबारा try करें")}</button></div></div>;
  if (!r) return <div className="space-y-4">{exitRow}<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div></div>;

  const d = (s: string | null) => day(s ? Date.parse(s) : null, hi) || "—";
  const monthly = monthlyPlan(r, status), sell = offers(r, status), paid = paidNow(r, status);
  // "Bonus credits end on …" is said only while that day is still ahead (26 Dec 2026: a plan that ended on 24 Oct still said "end on 24 Oct").
  const bonusTill = r.expires_at && Date.parse(r.expires_at) > openedAt ? d(r.expires_at) : "";
  // What ended is said on its own line with the dates; these stay for when the dates could not be read, and for the free trial.
  const banner = !status && !monthly?.given && r.state === "grace"
    ? { cls: "border-amber/50 bg-amber/10 text-amber", warn: true, text: T(`Your plan ended on ${d(r.expires_at)}. Everything still works for a few more days. Renew so that nothing stops.`, `आपका plan ${d(r.expires_at)} को खत्म हो गया। कुछ दिन और सब कुछ चलता रहेगा। Renew कर लें ताकि कुछ रुके नहीं।`) }
    : !status && !monthly?.given && r.state === "expired"
    ? { cls: "border-danger/50 bg-danger/5 text-danger", warn: true, text: T("Your plan has ended. Auto-posting, the WhatsApp assistant and new AI videos are paused. Your card, website and data are safe.", "आपका plan खत्म हो गया है। Auto-posting, WhatsApp assistant और नए AI video रुके हुए हैं। आपका card, website और data सुरक्षित हैं।") }
    : r.trial && !r.trial.expired
    ? { cls: "border-brand/50 bg-brand-soft/40 text-brand-ink", warn: false, text: T(`Free trial: ${r.trial.days_left} day${r.trial.days_left === 1 ? "" : "s"} left. You can subscribe any time. The trial costs nothing.`, `Free trial: ${r.trial.days_left} दिन बाकी। आप कभी भी plan ले सकते हैं। Trial का कोई पैसा नहीं लगता।`) }
    : null;

  const web = planList(hi), pkg = status?.site?.pkg;
  const planItems = !monthly || monthly.tier === "starter" ? (monthly ? INCLUDED.starter.map((x) => tr(hi, x)) : []) : [...COMMON, ...(monthly.tier === "pro" ? INCLUDED.pro : [])].map((x) => tr(hi, x));
  const siteItems = pkg === "site_premium" || pkg === "site_standard" ? web.find((p) => p.pkg === pkg)?.items ?? [] : [];
  const year = T("/ year, GST included", "/ साल, GST शामिल"), month = T("/ month, GST included", "/ महीना, GST शामिल");
  const cards = [
    // Sold here: the same plans as the Pricing page (owner, 26 Dec 2026): Website Standard and Premium by the year, the Growth Plan by the month,
    // Custom Solutions. The old monthly Premium is no longer sold. Starter and Pro: only someone already on one sees and renews it.
    ...(sell.websites ? web.map((p) => (
      <PlanCard key={p.key} title={p.title} tag={p.tag} price={p.price} per={year} lead={p.lead} items={p.items} strong={p.key === "premium"}>
        <Link href="/poster/site/plans" className={BTN}>{hi ? `${p.title} लें` : `Get ${p.title}`}</Link>
      </PlanCard>
    )) : []),
    // Standard to Premium for the difference, one time (Pricing page: "any time for ₹3,000"). With a running Growth Plan the Premium page takes it.
    ...(sell.upgrade ? [
      <PlanCard key="upgrade" title="Website Premium" price={rupees(PREMIUM_EXTRA_PAISE)} per={T("more, one time", "और, एक बार")} lead="" items={(web.find((p) => p.key === "premium")?.items ?? []).slice(1, 6)} strong>
        {sell.upgrade === "page"
          ? <Link href="/poster/site/advanced" className={BTN}>{T("Upgrade to Website Premium", "Website Premium में upgrade करें")}</Link>
          : <TalkToUs label={T("Upgrade to Website Premium", "Website Premium में upgrade करें")} text="Hi Shubhora, I have Website Standard and want to upgrade to Website Premium (₹3,000)." />}
      </PlanCard>] : []),
    ...sell.tiers.map((tier) => {
      const p = SAAS_PLANS[tier];
      return (
        <PlanCard key={tier} title={p.label} price={rupees(p.amount)} per={month}
          lead={`${tr(hi, p.tagline)}${tier === "growth" ? T(" · 1st month free with Website Premium", " · Website Premium के साथ पहला महीना free") : ""} · ${rupees(p.base)} + ${GST_PCT}% GST`}
          items={(tier === "starter" ? INCLUDED.starter : [...COMMON, ...INCLUDED[tier]]).map((x) => tr(hi, x))}>
          <SubscribeButton tier={tier} className={BTN} onPaid={again}>{r.tier === tier ? (hi ? `${p.label} renew करें` : `Renew ${p.label}`) : (hi ? `${p.label} लें` : `Subscribe to ${p.label}`)}</SubscribeButton>
        </PlanCard>
      );
    }),
    ...(sell.custom ? [
      <PlanCard key="custom" title={PRO_CUSTOM.label} price={tr(hi, PRO_CUSTOM.price)} per="" lead={tr(hi, PRO_CUSTOM.tagline)} items={PRO_CUSTOM.items.map((x) => tr(hi, x))} show={paid ? 0 : 3}>
        <TalkToUs label={T(PRO_CUSTOM.cta, "हमसे बात करें")} />
      </PlanCard>] : []),
  ];
  const plans = (order: string) => (
    <section className={`${order} min-w-0 space-y-3`} aria-label={T("Plans", "Plans")}>
      <h2 className="px-1.5 text-xs font-bold uppercase tracking-wide text-muted">{paid ? T("You can also take", "ये भी ले सकते हैं") : T("Plans", "Plans")}</h2>
      <div className={`grid gap-3 ${cards.length > 1 ? "md:grid-cols-2" : ""}`}>{cards}</div>
      {/* Single services (owner, 28 Nov 2026): only for an account without a running plan — a plan already has all of them. */}
      {!welcome && sell.services && <SingleServicesBox />}
      <p className="flex items-start gap-1.5 px-1.5 text-xs text-muted"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" />{hi ? `${NO_LOCK_IN.shortHi}।` : `${NO_LOCK_IN.short}.`}</p>
    </section>
  );
  const head = (
    <div className="flex items-center gap-2">
      {/* Not in the sign-up "Choose your plan" run: Back there would land on the finished sign-up form; Skip / Start free go on. */}
      {!welcome && backBtn}
      <h1 className="flex-1 text-lg font-bold">{welcome ? T("Choose your plan", "अपना plan चुनें") : T("My plan", "मेरा plan")}</h1>
      {/* Skip (owner's call, 23 Sep 2026): straight into the app on the free plan; details can be filled any time from Setup. */}
      {welcome && skipBtn}
    </div>
  );
  const note = banner && <p className={`rounded-2xl border p-3 text-sm ${banner.cls}`}>{banner.warn ? <AlertTriangle className="mr-1.5 inline h-4 w-4" /> : null}{banner.text}</p>;
  if (welcome) return (
    <div className="space-y-4">{head}
      <p className="text-sm text-muted">{T("Your account is ready. Choose a plan for your website and digital card.", "आपका account तैयार है। अपनी website और digital card के लिए plan चुनें।")}</p>
      {note}{plans("")}
    </div>
  );
  const till = r.expires_at ? d(r.expires_at) : status?.growth?.until ? day(status.growth.until, hi) : "";
  const history = allPaid ? r.payments : r.payments.slice(0, 3);
  return (
    <div className="space-y-4 pb-2">
      {head}{note}
      {/* Flexible payments (owner, 1 Nov 2026): what Shubhora or the partner asked this account to pay stands first. */}
      <FlexPayments key={`ask-${round}`} part="requests" onChanged={again} />
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <HaveBox status={status} monthly={monthly} card={r.card} siteItems={siteItems} planItems={planItems} ring={renew} onRenewed={again} onCardRenewed={() => void load()}>
            {autopayOn(r, status) && <AutopayLine paidTill={till} onStopped={again} hi={hi} />}
          </HaveBox>
          {plans(paid ? "order-3" : "order-2")}
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <CreditsBox order={paid ? "order-2" : "order-3"} ring={go} total={r.credits.total} bonus={r.credits.monthly} bonusTill={bonusTill} onDone={() => void load()} />
          <LineBox title={T("Payments", "Payments")} order="order-4">
            <FlexPayments key={`rest-${round}`} part="rest" onChanged={again} />
            {r.payments.length > 0 && (
              <div className="px-4 py-3">
                <p className="text-sm font-bold">{T("What you paid", "आपने जो payment किए")}</p>
                {history.map((p) => (
                  <div key={p.provider_ref} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                    <span className="min-w-0"><span className="block font-semibold">{p.plan === "card" ? T("V-Card · 1 year", "V-Card · 1 साल") : SAAS_PLANS[p.plan as SaasTier]?.label ?? "Plan"}</span><span className="block text-xs text-muted">{d(p.created_at)} · {p.provider_ref.slice(-8)}</span></span>
                    <b className="shrink-0 tabular-nums">{rupees(p.amount)}</b>
                  </div>
                ))}
                {r.payments.length > 3 && !allPaid && <button type="button" onClick={() => setAllPaid(true)} className="min-h-10 text-[13px] font-bold text-brand-ink">{T(`See all ${r.payments.length}`, `सारे ${r.payments.length} देखें`)}</button>}
                {/* No invoice is made by the app: the line opens WhatsApp to support with the sentence ready (the newest payment's date). */}
                <p className="mt-1 text-xs text-muted">{T("Need a GST invoice?", "GST invoice चाहिए?")} <a href={waLink(hi ? `मुझे ${d(r.payments[0].created_at)} के payment का GST invoice चाहिए।` : `I need the GST invoice for my payment of ${d(r.payments[0].created_at)}.`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink underline">{T("Ask us on WhatsApp", "WhatsApp पर माँगें")}</a></p>
              </div>
            )}
            <p className="px-4 py-3 text-xs text-muted">{T("Billed by Wellwa Life India Pvt Ltd.", "Bill Wellwa Life India Pvt Ltd की ओर से।")} {T("Trouble paying?", "Payment में दिक्कत?")} <a href={waLink(T("Shubhora plan: I need help with a payment.", "Shubhora plan: payment में मदद चाहिए।"))} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink underline">{T("WhatsApp us", "WhatsApp करें")}</a></p>
          </LineBox>
        </div>
      </div>
    </div>
  );
}

// useSearchParams needs a Suspense boundary at build time.
export default function MyPlanPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><MyPlan /></Suspense>;
}
