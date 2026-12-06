"use client";
// Social → Google: what the app does on Google by itself and what the owner does (owner, 6 Dec 2026: "iska kya process hai wo app
// ke andar likho taaki user ko bhi pata lag jaye kya karne ka hai"). Plain list, no calls. The two switches show their real state.
import { CheckCircle2, CircleDashed, ChevronDown } from "lucide-react";

function List({ items, Icon, cls }: { items: React.ReactNode[]; Icon: typeof CheckCircle2; cls: string }) {
  return <ul className="space-y-1.5">{items.map((x, i) => <li key={i} className="flex gap-2 text-[12px] text-ink"><Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${cls}`} /><span>{x}</span></li>)}</ul>;
}

export function GoogleHowItWorks({ hi, autoPost, autoReply }: { hi: boolean; autoPost: boolean; autoReply: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const on = (x: boolean) => x
    ? <span className="ml-1 rounded bg-good/10 px-1.5 py-0.5 text-[10px] font-semibold text-good">{T("on", "चालू")}</span>
    : <span className="ml-1 rounded bg-danger/10 px-1.5 py-0.5 text-[10px] font-semibold text-danger">{T("off — turn on under Automatic", "बंद — 'अपने-आप' में चालू करें")}</span>;
  const auto: React.ReactNode[] = [
    <>{T("Every day at 4 AM: today's poster goes up as a Google update.", "रोज़ सुबह 4 बजे: आज का poster Google update बनकर जाता है।")}{on(autoPost)}</>,
    <>{T("Every 30 min: the AI answers new Google reviews.", "हर 30 मिनट: AI नए Google reviews का जवाब देता है।")}{on(autoReply)}</>,
    T("After a sale (a booking marked done, a lead marked converted, a job delivered): a thank-you with your review link goes to the customer — from your WhatsApp if it is linked, otherwise you get it ready to send in one tap.", "बिक्री के बाद (booking done, lead converted, job delivered): ग्राहक को धन्यवाद + review link जाता है — WhatsApp जुड़ा हो तो अपने-आप, नहीं तो आपको एक टैप में भेजने के लिए तैयार मिलता है।"),
    T("Every Monday: the Google & website check below runs and lists what to fix.", "हर सोमवार: नीचे की Google और website जाँच चलती है और बताती है क्या ठीक करना है।"),
    T("Views, calls, directions and your rating update here by themselves.", "Views, calls, directions और rating यहाँ अपने-आप update होते हैं।"),
  ];
  const once = [
    T("Edit Google profile: main + more categories, description (Write with AI), phone, website, hours, service options → Save to Google.", "Edit Google profile: main + और categories, description (Write with AI), phone, website, समय, service options → Save to Google।"),
    T("Add photos: Edit Google profile → Photos on Google.", "Photos: Edit Google profile → Photos on Google।"),
    T("Turn on the switches under Automatic: daily Google update and AI replies to reviews.", "'अपने-आप' में switch चालू करें: Google पर रोज़ update और reviews पर AI जवाब।"),
  ];
  const weekly = [
    T("Send the review link to every happy customer (Ask a customer for a review, or the QR poster at your counter). Google allows only the customer to write a review — this is the biggest lever.", "हर खुश ग्राहक को review link भेजें (Ask a customer for a review, या counter पर QR poster)। Review सिर्फ ग्राहक ही लिख सकता है — rank का सबसे बड़ा कारण यही है।"),
    T("Call back anyone who left a low rating and fix the problem.", "कम rating देने वाले को फ़ोन करें और problem ठीक करें।"),
    T("Post offers and news with Write an update.", "Offer और खबर Write an update से डालें।"),
  ];
  const google = [
    T("Name and address change only on business.google.com (Google verifies again).", "नाम और पता सिर्फ business.google.com पर बदलते हैं (Google फिर verify करता है)।"),
    T("Rank on Maps rises over weeks, not in a day: posts, fresh reviews and a full profile move it.", "Maps पर rank हफ्तों में बढ़ती है, एक दिन में नहीं: posts, नए reviews और पूरी profile से।"),
  ];
  return (
    <details className="group rounded-xl border border-border p-3">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
        <span>
          <span className="block text-sm font-semibold text-ink">{T("How Google works with Shubhora", "Shubhora Google पर कैसे काम करता है")}</span>
          <span className="block text-[11px] text-muted">{T("What the app does by itself, and what you do", "App अपने-आप क्या करता है, और आपको क्या करना है")}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 space-y-3">
        <div><p className="mb-1.5 text-xs font-semibold text-good">{T("The app does by itself (with a plan)", "App अपने-आप करता है (plan के साथ)")}</p><List items={auto} Icon={CheckCircle2} cls="text-good" /></div>
        <div><p className="mb-1.5 text-xs font-semibold text-brand-ink">{T("You do once", "आपको एक बार करना है")}</p><List items={once} Icon={CircleDashed} cls="text-brand-ink" /></div>
        <div><p className="mb-1.5 text-xs font-semibold text-brand-ink">{T("You do every week", "आपको हर हफ्ते करना है")}</p><List items={weekly} Icon={CircleDashed} cls="text-brand-ink" /></div>
        <div><p className="mb-1.5 text-xs font-semibold text-muted">{T("Google's own rules", "Google के अपने नियम")}</p><List items={google} Icon={CircleDashed} cls="text-muted" /></div>
      </div>
    </details>
  );
}
