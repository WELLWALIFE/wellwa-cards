"use client";
// /poster/site/order — the order's page (owner, 13–14 Nov 2026 — lib/site-order.ts), the same every time it is opened until the website is live.
//   ordered, not paid → "Thank you. Our team is working on your … website, delivered within 24 to 48 hours. Please make the payment." + Pay
//   paid              → "Thank you for your payment. We will deliver your website within 24 to 48 hours" (24 hours from the ORDER; an order
//                       paid after them is made and live at once)
// An order that is not paid does not hold the person here: "Go to the app" is under the Pay button, and the order waits (26 Dec 2026).
// It never offers "Make my website" again. The website is made once, by the server, in the plan that was paid: this page only asks the
// server to start (a build already running or finished is left alone).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, LoaderCircle, MessageCircle, ShieldCheck } from "lucide-react";
import { PayRequestButton } from "@/components/poster/pay-request";
import { SiteProgress } from "@/components/poster/website-plan";
import { LiveNowButton } from "@/components/poster/site-making";
import { SitePreviewBox } from "@/components/poster/site-preview-box";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { rupees } from "@/lib/billing";
import { readyText } from "@/lib/site-ready";
import { ORDER_HOURS, type OrderState } from "@/lib/site-order";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_SITE } from "@/lib/help-texts";

export default function SiteOrderPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [o, setO] = useState<OrderState | null>(null);
  const started = useRef(false);
  const [tick, setTick] = useState(0);   // read the order again (just paid)
  // Paid earlier, website made again (a Fresh start / a rebuild): no "Thank you for your payment" — nothing was paid now (owner, 17 Dec 2026).
  const [again, setAgain] = useState(false);
  const wasMaking = useRef(false);
  // When the order was last read (the render itself never asks the clock — React Compiler purity).
  const [readAt, setReadAt] = useState(0);
  useEffect(() => {
    let stop = false; let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      if (!(await isLoggedIn())) { router.replace("/login?next=/poster/site/order"); return; }
      // Back from "Change my details" (site-preview-box): the same design is filled again with the new answers, once.
      if (new URLSearchParams(window.location.search).get("again") === "1") {
        window.history.replaceState(null, "", window.location.pathname);
        await api("/api/site/preview", { method: "POST", json: { op: "again" } }).catch(() => null);
        if (stop) return;
      }
      let r = await api<OrderState>("/api/site/order", { fresh: true }).catch(() => null);
      if (stop) return;
      // Paid and not made yet: the server is asked to make it — once from this page; a failed build is tried again on a later visit.
      if (r?.ok && (r.data.stage === "queued" || r.data.premiumPending || r.data.wordsPending) && !r.data.fresh && !started.current) {
        started.current = true;
        r = await api<OrderState>("/api/site/order", { method: "POST", json: { op: "start" } }).catch(() => r);
        if (stop) return;
      }
      if (r?.ok) {
        const st = r.data;
        // "none", or a Fresh start not walked yet (lib/fresh-start.ts): the build page, which opens the set-up walk.
        if (st.stage === "none" || st.review || st.fresh) { router.replace("/poster/card/build?make=1"); return; }
        const makingNow = st.stage === "queued" || st.stage === "building";
        // Made while this page watched: straight to Card & Website — the link, Share, See website (owner, 17 Dec 2026: "processing ke
        // baad sidha link"), not a second "Open Card & Website" tap.
        if (wasMaking.current && st.stage === "live") { router.replace("/poster/site?made=1"); return; }
        wasMaking.current = makingNow;
        setAgain(!!st.receipt && Date.now() - Date.parse(st.receipt.paidAt) > 60 * 60_000);
        setReadAt(Date.now());
        setO(st);
        try { sessionStorage.setItem("shubhora.order-seen", "1"); } catch { /* */ }
        // Being made (about a minute): read again often, so "ready" shows the moment it is. The free preview the same (Part 5).
        if (st.stage === "queued" || st.stage === "building" || (st.stage === "preview" && st.preview?.building)) timer = setTimeout(load, 5_000);
        else if (st.premiumPending) timer = setTimeout(load, 15_000);
      } else timer = setTimeout(load, 15_000);
    };
    void load();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [router, tick]);
  if (!o) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  // The plan that is PAID names the website (an order for Standard that was given Premium said "Standard website" beside "Website Premium", 19 Nov 2026).
  const siteName = `${(o.pkg === "site_standard" || o.pkg === "site_premium" ? o.pkg : o.wanted) === "site_standard" ? "Standard" : "Premium"}${o.custom ? " + Customise" : ""}`;
  // The free preview (Part 5, lib/site-preview.ts): its private link, the confirm, then the Pay buttons — live 24 to 48 hours after the payment.
  if (o.stage === "preview" && o.preview) return (
    <div className="mx-auto w-full max-w-md space-y-4 px-4 pb-10 pt-5">
      <SitePreviewBox o={o} hi={hi} onChange={() => { started.current = false; setO(null); setTick((n) => n + 1); }} />
      <Link href="/poster" className="block text-center text-sm font-semibold text-muted underline underline-offset-2">{T("Go to the app", "App खोलें")}</Link>
    </div>
  );
  if (o.stage === "pay" && o.pay) {
    const due = o.orderedAt ? Date.parse(o.orderedAt) + ORDER_HOURS * 3600_000 : 0;
    const late = !!due && due <= readAt;
    const by = due && !late ? new Date(due).toLocaleString(hi ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "";
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 pb-10 pt-5">
        <section className="relative overflow-hidden rounded-3xl grad-brand p-6 text-center text-white shadow-float">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/20"><CheckCircle2 className="h-9 w-9" /></span>
          <h1 className="mt-3 text-2xl font-extrabold">{T("Thank you — your order is placed", "धन्यवाद — आपका order हो गया")}</h1>
          <p className="mt-1 text-sm text-white/90">{late
            ? T(`Your ${siteName} website is ready to be delivered. Please make the payment and it goes live right away.`, `आपकी ${siteName} website deliver होने के लिए तैयार है। Payment करें, और वो तुरंत live हो जाएगी।`)
            : T(`Our team is working on your ${siteName} website. It will be delivered within 24 to 48 hours. Please make the payment.`, `हमारी team आपकी ${siteName} website पर काम कर रही है। 24 से 48 घंटे में deliver होगी। कृपया payment करें।`)}</p>
          {(o.custom || o.pkg === "custom") && <p className="mt-1 text-sm text-white/90">{T("The custom work is done within a week.", "Custom काम एक हफ़्ते के अंदर हो जाएगा।")}</p>}
        </section>
        <section className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
          <dl className="divide-y divide-border text-sm">
            <div className="flex justify-between py-2.5"><dt className="text-muted">{T("Website", "Website")}</dt><dd className="font-semibold">{siteName}</dd></div>
            <div className="flex justify-between py-2.5"><dt className="text-muted">{T("Amount", "रकम")}</dt><dd className="font-semibold">{rupees(o.pay.amount)} <span className="font-normal text-muted">{T("for 1 year · GST included", "1 साल · GST शामिल")}</span></dd></div>
            {by && <div className="flex justify-between py-2.5"><dt className="text-muted">{T("Delivery", "Delivery")}</dt><dd className="font-semibold">{T(`by ${by}`, `${by} तक`)}</dd></div>}
          </dl>
          {o.previewFailed && <p className="rounded-xl border border-amber/50 bg-amber/10 px-3 py-2 text-xs">{T("Your free preview could not be made — after the payment our team makes your website.", "आपका free preview नहीं बन पाया — payment के बाद हमारी team आपकी website बनाएगी।")}</p>}
          {o.custom && <p className="text-xs text-muted">{T("Customising is charged separately, as per the work. Our team will talk to you about it after this payment.", "Customise का charge अलग से, काम के हिसाब से। इस payment के बाद हमारी team आपसे बात करेगी।")}</p>}
          <PayRequestButton code={o.pay.code} amountPaise={o.pay.amount} hi={hi} label={T(`Pay ${rupees(o.pay.amount)} now`, `अभी ${rupees(o.pay.amount)} दें`)}
            onPaid={() => { started.current = false; setO(null); setTick((n) => n + 1); }}
            buttonClass="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand px-4 py-3.5 text-base font-bold text-white disabled:opacity-60" />
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-good" /> {T("Secure payment by Razorpay · UPI, cards or net banking · one payment, no autopay", "Razorpay से सुरक्षित payment · UPI, card या net banking · एक बार payment, autopay नहीं")}</p>
        </section>
        <p className="text-center text-xs text-muted">{T("Nothing is charged until you pay here. You can pay later too.", "यहाँ payment करने तक कोई पैसा नहीं कटता। बाद में भी payment कर सकते हैं।")}</p>
        {/* The way out (26 Dec 2026): an order not paid yet used to hold the person on this page — Home sent them back here every time.
            Home now opens it once per visit ("shubhora.order-seen", set when this page loads), so this link really reaches the app. */}
        <Link href="/poster" className="inline-flex w-full items-center justify-center rounded-2xl border border-border bg-surface py-3.5 text-sm font-semibold">{T("Go to the app", "App खोलें")}</Link>
        <Link href="/poster/card/build?make=1&change=1" className="block text-center text-sm font-semibold text-muted underline underline-offset-2">{T("Change my choice", "अपनी पसंद बदलें")}</Link>
      </div>
    );
  }
  const live = o.stage === "live";
  // The website is made by the server in about a minute (owner's new-user test, 16 Dec 2026: it was live in 30 s while this page still
  // said "our team is working… 24 to 48 hours"). Made: it says so; being made: "about a minute"; the 24–48 hours only for a held one.
  const making = o.stage === "queued" || o.stage === "building";
  const made = o.stage === "waiting";
  const when = o.readyAt ? readyText(new Date(o.readyAt), hi) : "";
  const paidOn = o.receipt ? new Date(o.receipt.paidAt).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "";
  if (again && making) return (
    <div className="mx-auto grid w-full max-w-md place-items-center gap-3 px-4 py-24 text-center">
      <LoaderCircle className="h-8 w-8 animate-spin text-brand" />
      <h1 className="text-xl font-extrabold">{T("Your new website is being made", "आपकी नई website बन रही है")}</h1>
      <p className="text-sm text-muted">{T("About a minute. It opens here by itself when it is ready.", "लगभग एक मिनट। तैयार होते ही यहीं अपने आप खुल जाएगी।")}</p>
    </div>
  );
  const planName = o.receipt?.label ?? (o.pkg === "site_premium" ? "Website Premium" : o.pkg === "site_standard" ? "Website Standard" : o.pkg === "custom" ? "Custom Solutions" : "");
  return (
    <div className="mx-auto w-full max-w-md space-y-4 px-4 pb-10 pt-5">
      <section className="relative overflow-hidden rounded-3xl grad-brand p-6 text-center text-white shadow-float">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/20"><CheckCircle2 className="h-9 w-9" /></span>
        <h1 className="mt-3 text-2xl font-extrabold">{live ? T("Your website is live", "आपकी website live है") : T("Thank you for your payment", "Payment के लिए धन्यवाद")}</h1>
        <p className="mt-1 text-sm text-white/90">{live
          ? T("Thank you. Open it, share it, and change anything you like.", "धन्यवाद। खोलें, share करें, और जो चाहें बदलें।")
          : making
            ? T(`Your ${siteName} website is being made — about a minute. This page shows it the moment it is ready.`, `आपकी ${siteName} website बन रही है — लगभग एक मिनट। तैयार होते ही यहीं दिख जाएगी।`)
            : made && !o.paused && when
              ? T(`Your ${siteName} website goes live in 24 to 48 hours (${when}). We are giving it the finishing touches.`, `आपकी ${siteName} website 24 से 48 घंटे में live होगी (${when})। हम इसे final touch दे रहे हैं।`)
              : T(`Our team is working on your ${siteName} website. We will deliver it within 24 to 48 hours.`, `हमारी team आपकी ${siteName} website पर काम कर रही है। 24 से 48 घंटे में आपको मिल जाएगी।`)}</p>
        {!live && (o.custom || o.pkg === "custom") && <p className="mt-1 text-sm text-white/90">{T("The custom work is done within a week.", "Custom काम एक हफ़्ते के अंदर हो जाएगा।")}</p>}
      </section>
      <section className="rounded-3xl border border-border bg-surface shadow-card">
        <dl className="divide-y divide-border text-sm">
          {planName && <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">{T("Plan", "Plan")}</dt><dd className="font-semibold">{planName}</dd></div>}
          {o.receipt && <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">{T("Paid", "Paid")}</dt><dd className="font-semibold">{rupees(o.receipt.amount)}</dd></div>}
          {o.receipt && <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">{T("Payment ID", "Payment ID")}</dt><dd className="truncate text-xs font-semibold tabular-nums">{o.receipt.paymentId}</dd></div>}
          {paidOn && <div className="flex justify-between px-4 py-2.5"><dt className="text-muted">{T("Date", "तारीख")}</dt><dd className="font-semibold">{paidOn}</dd></div>}
        </dl>
      </section>
      {!live && (
        <section className="rounded-3xl border border-border bg-surface p-4 shadow-card">
          <p className="mb-3 text-sm font-bold">{T("What happens now", "अब आगे क्या होगा")}<HelpTip e={HELP_SITE.wait} hi={hi} /></p>
          <SiteProgress hi={hi} stage={made && !o.paused ? 2 : 1} when={o.paused ? T("Our team is giving it the final touches", "हमारी team इसे final touch दे रही है") : making ? T("About a minute", "लगभग एक मिनट") : when || undefined} />
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted"><MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {T("You do not have to do anything. We will WhatsApp you the moment your website is live.", "आपको कुछ नहीं करना है। Website live होते ही WhatsApp पर बता देंगे।")}</p>
        </section>
      )}
      {/* Made and waiting out its 24–48 hours: the owner who needs it today puts it live now and finishes the rest himself (owner, 16 Dec 2026). */}
      {made && !o.paused && <LiveNowButton hi={hi} onLive={() => router.push("/poster/site")} />}
      {live && (
        <section className="rounded-3xl border border-border bg-surface p-2.5 shadow-card">
          <p className="px-3 pb-1 pt-1.5 text-sm font-bold">{T("Change it or add to it", "बदलें या और जोड़ें")}</p>
          {([["/poster/card/edit", "✏️", T("Change words, photos, colours", "शब्द, photo, रंग बदलें")], ["/poster/products", "🛍️", T("Add products and prices", "Products और दाम जोड़ें")], ["/poster/site/link", "🌐", T("Your own domain", "अपना domain")], ["/poster/connect", "🔗", T("Connect WhatsApp and Google", "WhatsApp और Google जोड़ें")]] as const).map(([href, e, t]) => (
            <Link key={href} href={href} className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium active:bg-surface2"><span aria-hidden>{e}</span><span className="min-w-0 flex-1">{t}</span><ChevronRight className="h-4 w-4 shrink-0 text-faint" /></Link>
          ))}
        </section>
      )}
      {live
        ? <Link href="/poster/site" className="inline-flex w-full items-center justify-center rounded-2xl grad-brand py-3.5 text-base font-semibold text-white">{T("Open Card & Website", "Card & Website खोलें")}</Link>
        : <Link href="/poster" className="inline-flex w-full items-center justify-center rounded-2xl border border-border bg-surface py-3.5 text-sm font-semibold">{T("Go to the app", "App खोलें")}</Link>}
    </div>
  );
}
