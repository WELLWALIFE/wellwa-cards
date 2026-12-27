import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Ban, Check, Hand, Zap } from "lucide-react";
import { pageMeta } from "@/lib/site-brand";
import { AiTalk } from "@/components/site/ai-talk";
import { AppShot } from "@/components/site/app-shot";

// The AI Manager explained to somebody who has never seen it (owner, 27 Dec 2026). Every sentence under "What you can say" is a kind of work
// it has (lib/gm-tell-calc.ts, gm-help-calc.ts); what still waits for a switch or an approval outside is not here.
export const metadata: Metadata = pageMeta("/ai-manager", {
  title: "AI Manager — you say it, it gets done | Shubhora",
  description: "An AI Manager for small businesses in India: makes bills and quotations, changes your website, reminds customers who owe, gives work to staff on WhatsApp and tells you what sells. In Hindi, Hinglish and English, by voice or typing.",
});

const SAY: { title: string; lines: string[] }[] = [
  { title: "Bills and money", lines: ["Asha ka 2 fan ka bill banao", "Verma Traders ko quotation bana do", "Mahesh ne 5,000 cash diye", "Jinka paisa baaki hai sabko yaad dila do"] },
  { title: "Website", lines: ["Timing 10 se 8 kar do", "Cotton saree ka daam 950 kar do", "Naya product jodo: table fan, 1,450", "Offer wala section hata do"] },
  { title: "Customers", lines: ["Rohit ko customer me jodo, demo chahiye", "Kal 4 baje Rohit ko call karna hai", "Kavita ki shikayat likho: pump band hai", "Aaj kis-kis ko phone karna hai?"] },
  { title: "Staff", lines: ["Ramesh ko bolo 5 baje tak board laga de", "Aaj kaun-kaun aaya?", "Kiska kaam late chal raha hai?"] },
  { title: "Posters, Google and ads", lines: ["Sunday ke 20% off ka poster banao", "Aaj ka poster post kar do", "Naye reviews ka jawab do", "Ad ka budget 300 kar do"] },
  { title: "Stock and buying", lines: ["Fan ke stock me 20 jodo", "Kya khatam hone wala hai?", "Kam maal ka purchase order bana do"] },
  { title: "Letters and questions", lines: ["CA ko GST ke kagaz ka mail likho", "Supplier ko WhatsApp message likh do", "Solar panel par kitni subsidy hai?"] },
  { title: "You, yourself", lines: ["Roz 9 baje dawai yaad dilana", "25 tarikh ko kiraya dena hai", "Har Monday udhaar ki list dena"] },
];

const LANES = [
  { icon: Zap, title: "At once", tint: "text-brand", lines: ["Answers from your own bills, customers, stock and staff", "Looks something up on the internet and shows the pages", "Writes a mail, a letter or a message for you to read"] },
  { icon: Hand, title: "Only after your yes", tint: "text-brand", lines: ["A bill, a price, a change on the website", "A discount, an offer, an order to a supplier", "Any post, and any message to a customer"] },
  { icon: Ban, title: "Never", tint: "text-danger", lines: ["Send money from your account", "Remove somebody from the staff", "Delete your data"] },
];

const DAILY = [
  { title: "What sells, and why", body: "The last 30 days against the 30 before: which item rose, which one fell, and the reason when your records show one. When they do not, it says so." },
  { title: "Today's three", body: "Of everything open in the business, the three things that matter most today, each with a tap to the right place." },
  { title: "Money that is stuck", body: "Who owes you, for how long, and how this month stands against the last." },
  { title: "Enquiries that dried up", body: "When fewer people ask than last week, it finds the source that fell and proposes what to do." },
];

const TEAM = ["Gives each person their work on WhatsApp and asks if it is done", "Takes attendance and leave requests; the leave waits for your yes", "Finds who is free, and which technician is in that city", "Tells you in the evening what was finished and what is late"];

const faqs = [
  { q: "Do I have to learn commands?", a: "No. Say it as you would say it to a person in your shop. If something is missing, a price or a name, it asks." },
  { q: "What if it understood me wrong?", a: "You see it on the card before anything happens, and press No. Many kinds of work can also be taken back for 24 hours." },
  { q: "Can it do small work without asking?", a: "Only if you want it. In its set-up you can allow small work, like a stock count or a note, inside limits you choose. All of this is off when you start." },
  { q: "Does the team need an app?", a: "No. The AI Manager writes to them on WhatsApp from a number you keep for it. If you like, you can also give each person their own login." },
  { q: "Does it remember what I told it?", a: "Yes. It keeps the talk of the last 30 days, and the things you ask it to remember. You can look at these notes and remove them." },
];

const cta = "inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-sm font-semibold";

export default function AiManagerPage() {
  return (
    <div>
      <section className="hero-light border-b border-border">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 md:pb-24 md:pt-20 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <h1 className="text-[2.4rem] font-semibold leading-[1.05] tracking-tight text-balance text-ink md:text-[3.6rem]">A manager who knows your business. <span className="grad-text">Just talk to it.</span></h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">It sits on every screen of the app. Ask it a question and it answers from your own records. Tell it to do something and it brings you a card; press yes, and it is done.</p>
            <p className="mt-4 text-lg font-medium text-ink" lang="hi">हिंदी में बोलिए, Hinglish में लिखिए, जैसे मन हो।</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className={`${cta} bg-brand text-white shadow-glow`}>Get started <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/pricing" className={`${cta} border border-border-strong bg-surface text-ink hover:bg-surface2`}>See the plans</Link>
            </div>
          </div>
          <AiTalk className="mx-auto w-full max-w-[430px]" />
        </div>
      </section>

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance md:text-5xl">What you can say to it</h2>
          <p className="mt-3 max-w-2xl text-lg text-muted">These are only examples. Say it your own way.</p>
          <div className="mt-10 gap-5 sm:columns-2 lg:columns-3">
            {SAY.map((s) => (
              <article key={s.title} className="mb-5 break-inside-avoid rounded-2xl border border-border bg-bg p-5">
                <h3 className="font-semibold">{s.title}</h3>
                <ul className="mt-3 space-y-2">{s.lines.map((l) => <li key={l} className="w-fit rounded-2xl rounded-bl-md bg-brand-soft px-3.5 py-2 text-[15px] leading-snug text-brand-ink">{l}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-bg">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <h2 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance md:text-5xl">You stay the boss</h2>
          <p className="mt-3 max-w-2xl text-lg text-muted">It is quick with answers and careful with everything else.</p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {LANES.map(({ icon: Icon, title, tint, lines }) => (
              <article key={title} className="rounded-2xl border border-border bg-surface p-6">
                <h3 className="flex items-center gap-2.5 text-xl font-semibold"><Icon className={`h-5 w-5 ${tint}`} />{title}</h3>
                <ul className="mt-4 space-y-3 leading-snug text-muted">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:py-24 lg:grid-cols-[1.25fr_.75fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">It looks at your business every day</h2>
            <dl className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {DAILY.map((d) => <div key={d.title} className="border-t border-border-strong pt-4"><dt className="text-lg font-semibold">{d.title}</dt><dd className="mt-1.5 leading-relaxed text-muted">{d.body}</dd></div>)}
            </dl>
          </div>
          <AppShot name="manager" alt="The AI Manager in the app, with a finished piece of work" className="mx-auto w-full max-w-[290px]" />
        </div>
      </section>

      <section className="border-b border-border bg-bg">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:py-24 lg:grid-cols-[.75fr_1.25fr]">
          <AppShot name="team" alt="The team's work on one screen" className="order-last mx-auto w-full max-w-[290px] lg:order-none" />
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">It gets the work out of the team</h2>
            <p className="mt-3 text-lg text-muted">Your staff need nothing new: the work comes to them on WhatsApp.</p>
            <ul className="mt-7 space-y-3.5 text-lg">{TEAM.map((l) => <li key={l} className="flex gap-3"><Check className="mt-1 h-5 w-5 shrink-0 text-brand" />{l}</li>)}</ul>
            <p className="mt-6 text-sm text-muted">No staff? Then it keeps the list for you alone, and reminds you.</p>
          </div>
        </div>
      </section>

      <section className="bg-surface">
        <div className="mx-auto max-w-3xl px-5 py-16 md:py-20">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Questions, answered</h2>
          <div className="mt-8 space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-2xl border border-border bg-bg p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{f.q}<ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-90" /></summary>
                <p className="mt-3 leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link href="/signup" className={`${cta} bg-brand text-white shadow-glow`}>Get started <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
