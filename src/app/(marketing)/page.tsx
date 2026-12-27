import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Bot, Check, FileText, Globe, Image as ImageIcon, LayoutDashboard, Megaphone, MessageCircle, Network, ShieldCheck, Smartphone, UsersRound, Workflow } from "lucide-react";
import { pageMeta } from "@/lib/site-brand";
import { SERVICES } from "@/lib/services";
import { ALL_TEMPLATES } from "@/lib/template-catalog";
import { NOT_PUBLIC_TEMPLATES } from "@/lib/templates";
import { FIRST_SITES, toLite } from "@/lib/template-lite";
import { GST_PCT, PRO_CUSTOM } from "@/lib/billing";
import { TOOL_COUNT } from "@/lib/tool-catalog";
import { AiTalk } from "@/components/site/ai-talk";
import { AppShot } from "@/components/site/app-shot";
import { SiteStrip } from "@/components/site/site-strip";

// The home page as Shubhora is today (owner, 27 Dec 2026: "people should understand from the site what Shubhora really is"): the AI Manager
// first, then the parts it works with, shown on the app's own screens (sample data). Only what is on in the app is said here.
export const metadata: Metadata = pageMeta("/", {
  title: "Shubhora — the AI Manager for your business",
  description: "Say it and it gets done: bills, website, posters, WhatsApp replies, customers, staff and stock in one app, with an AI Manager that works in Hindi and English. Website and visiting card ready in 24 to 48 hours.",
});

const SOLUTION_ICONS: Record<string, typeof Bot> = {
  "direct-selling-software": Network,
  "ai-software": Bot,
  "business-automation": Workflow,
  "crm-software": LayoutDashboard,
  "whatsapp-automation": MessageCircle,
  "web-mobile-apps": Smartphone,
  "social-media-management": Megaphone,
};

const STEPS = [
  { n: "1", title: "Say it", hi: "बोलिए", body: "Speak or type, in Hindi, Hinglish or English. “Asha ka bill banao”, “aaj kitni bikri hui?”" },
  { n: "2", title: "Look at the card", hi: "देखिए", body: "It shows exactly what will change: the name, the item, the amount. Nothing has happened yet." },
  { n: "3", title: "Press yes", hi: "हाँ दबाइए", body: "Only then is it done, in your bills, your website or your customer list." },
];

const PARTS = [
  { icon: Globe, title: "Website and visiting card", points: ["Ready in 24 to 48 hours, made for your line of work", "One link: a website on a computer, a card on a phone", "Change it by saying it"], href: "/templates", go: "See websites" },
  { icon: ImageIcon, title: "Posters and videos", points: ["A new poster every morning with your name and logo", "Festivals and offers, in your language", "Reels and product videos from your photos"], href: "/features#posters", go: "How it works" },
  { icon: MessageCircle, title: "WhatsApp and customers", points: ["AI answers on your own WhatsApp, day and night", "Every enquiry saved, with the next follow-up", "Bookings, reminders and your call list"], href: "/features#customers", go: "How it works" },
  { icon: FileText, title: "Bills and accounts", points: ["GST bill, quotation, challan and purchase order", "Who owes how much, with a one-tap reminder", "Stock, expenses, profit and files for your CA"], href: "/features#bills", go: "How it works" },
  { icon: UsersRound, title: "Staff and salary", points: ["Work given on WhatsApp, and asked about until done", "Attendance, leave, duty roster and salary slips", "A login of their own, only for the work you tick"], href: "/features#staff", go: "How it works" },
  { icon: Megaphone, title: "Google and ads", points: ["Your Google profile, posts and review replies", "Run an ad in five easy steps", "See where every enquiry came from"], href: "/features#google", go: "How it works" },
];

const SHOTS = [
  { name: "home", title: "Your day on one screen", alt: "The app's home screen with today's work" },
  { name: "manager", title: "Tell the AI Manager", alt: "The AI Manager with a finished piece of work" },
  { name: "crm", title: "Who to call today", alt: "The customer list with today's follow-ups" },
  { name: "bill", title: "A bill in a minute", alt: "A GST bill made in the app" },
];

const languages = ["English", "हिन्दी", "मराठी", "ગુજરાતી", "ਪੰਜਾਬੀ", "বাংলা", "ଓଡ଼ିଆ", "తెలుగు", "ಕನ್ನಡ", "தமிழ்", "മലയാളം", "اردو"];

const faqs = [
  { q: "What is Shubhora, in one line?", a: "One app for a small business: website, visiting card, posters, WhatsApp replies, customers, bills, stock and staff, with an AI Manager you simply talk to." },
  { q: "Can the AI Manager do something wrong by itself?", a: "It shows a card with exactly what will change and waits for your yes. Money, discounts, posts and messages to customers always wait for you. It never sends money, never removes staff and never deletes your data." },
  { q: "Do I need to know computers or design?", a: "No. Answer a few simple questions once. After that, say what you want in your own words, on your phone." },
  { q: "Can I see my website before I pay?", a: "Yes. Tell us your work and your name and look at a preview of your own website. When you like it, choose a plan; the finished website and card are ready in 24 to 48 hours." },
  { q: "Will the AI answer on my own WhatsApp number?", a: "Yes. Link your WhatsApp with a QR code, as you do for WhatsApp Web. The AI answers from your own products and prices, in the customer's language, and hands over to you when a person is needed." },
  { q: "Which languages does it know?", a: "The app is in Hindi and English. Posters, captions and replies to customers also come in ten more Indian languages, in their own scripts." },
  { q: "What do the plans cost?", a: "Website Standard is ₹2,999 a year and Website Premium ₹5,999 a year; both include your digital visiting card. The Growth Plan is ₹2,999 a month for daily posters, the WhatsApp AI, CRM and Google posts. All prices include GST." },
  { q: "Can you build custom software for my company?", a: "Yes. We also build AI assistants, CRMs, automation and web or mobile apps around your own way of working, with the price agreed before we start." },
];


export default function Home() {
  const sites = ALL_TEMPLATES.filter((t) => t.full && !t.draft && !t.brand && !NOT_PUBLIC_TEMPLATES.has(t.key) && !/direct selling|distributor/i.test(`${t.category} ${t.name}`)).map(toLite);
  const strip = FIRST_SITES.flatMap((k) => sites.filter((t) => t.key === k));
  return (
    <div>
      {/* ---------------- Hero: the AI Manager at work ---------------- */}
      <section className="relative overflow-hidden border-b border-border hero-light">
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 md:pb-24 md:pt-20 lg:grid-cols-[1.1fr_.9fr]">
          <div className="animate-rise">
            <h1 className="text-[2.6rem] font-semibold leading-[1.04] tracking-tight text-balance text-ink md:text-[4rem]">The AI Manager <span className="grad-text">for your business.</span></h1>
            <p className="mt-5 text-xl font-medium text-ink md:text-2xl" lang="hi">आप बोलिए, काम हो जाएगा।</p>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">Bills, website, posters, WhatsApp, customers, stock and staff in one app. Tell the AI Manager what you want; it shows you, you say yes, it is done.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-semibold text-white shadow-glow transition-transform hover:-translate-y-0.5">See my website free <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/ai-manager" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-border-strong bg-surface px-6 text-sm font-semibold text-ink transition-colors hover:bg-surface2">Meet the AI Manager</Link>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-muted">
              {[[Globe, "Website and card in 24 to 48 hours"], [BadgeCheck, "From ₹2,999 a year, GST included"], [ShieldCheck, "Your data stays yours"]].map(([I, w]) => { const Icon = I as typeof Globe; return <li key={w as string} className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4 text-brand" />{w as string}</li>; })}
            </ul>
          </div>
          <AiTalk className="mx-auto w-full max-w-[430px]" />
        </div>
      </section>

      {/* ---------------- How it works ---------------- */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance md:text-4xl">Three steps. The same for every work.</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="border-t-2 border-brand pt-5">
                <h3 className="text-xl font-semibold">{s.title} <span className="font-medium text-muted" lang="hi">· {s.hi}</span></h3>
                <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------- The app's own screens ---------------- */}
      <section className="border-b border-border bg-bg">
        <div className="mx-auto max-w-6xl py-16 md:px-5 md:py-24">
          <div className="max-w-2xl px-5 md:px-0">
            <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">This is the app.</h2>
            <p className="mt-3 text-lg text-muted">Its real screens, with a sample shop in them. It works in the browser and installs on your phone.</p>
          </div>
          <ul className="mt-10 flex snap-x gap-5 overflow-x-auto px-5 pb-4 [scrollbar-width:none] md:grid md:grid-cols-4 md:overflow-visible md:px-0">
            {SHOTS.map((s) => <li key={s.name} className="w-[240px] shrink-0 snap-center md:w-auto"><AppShot name={s.name} alt={s.alt} /><p className="mt-4 text-center font-semibold">{s.title}</p></li>)}
          </ul>
        </div>
      </section>

      {/* ---------------- What is inside ---------------- */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">Everything the shop needs. One login.</h2>
              <p className="mt-3 text-lg text-muted">{TOOL_COUNT} tools that know each other: a customer or an item you write once is there in every one of them.</p>
            </div>
            <Link href="/all-tools" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-ink">See all {TOOL_COUNT} tools <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PARTS.map(({ icon: Icon, title, points, href, go }) => (
              <article key={title} className="flex flex-col rounded-2xl border border-border bg-bg p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand-ink"><Icon className="h-5 w-5" /></span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <ul className="mt-3 flex-1 space-y-2 text-sm leading-relaxed text-muted">{points.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{p}</li>)}</ul>
                <Link href={href} className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-ink">{go} <ArrowRight className="h-4 w-4" /></Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Languages and the free Google check ---------------- */}
      <section className="border-b border-border bg-bg">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:py-20 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">It speaks your customer&apos;s language</h2>
            <p className="mt-3 text-muted">Posters, captions and WhatsApp replies in 12 languages, each in its own script.</p>
            <div className="mt-5 flex flex-wrap gap-2">{languages.map((l) => <span key={l} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-base font-medium text-muted">{l}</span>)}</div>
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">Where does your shop stand on Google?</h2>
            <p className="mt-3 text-muted">Rating, reviews, place on Maps and the shops near you: one score out of 100, and the three things to put right first. Free, in a minute.</p>
            <Link href="/google-check" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold hover:bg-surface2">Check my Google score <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      {/* ---------------- Websites we make: the line that moves by itself ---------------- */}
      <section className="overflow-hidden border-b border-border bg-bg">
        <div className="mx-auto max-w-6xl px-5 pt-16 md:pt-24">
          <div className="flex flex-wrap items-end justify-between gap-6 pb-10">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">Websites we make</h2>
              <p className="mt-2 text-lg font-medium text-ink" lang="hi">हम ऐसी websites बनाते हैं।</p>
              <p className="mt-2 text-muted">Tap one and walk through it. The names in them are samples; yours carries your own name, photos and prices.</p>
            </div>
            <Link href="/templates" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white">See all {sites.length} websites <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
        <div className="pb-16 md:pb-24"><SiteStrip items={strip} /></div>
      </section>

      {/* ---------------- Pricing teaser ---------------- */}
      <section className="bg-surface">
        <div className="max-w-6xl mx-auto px-5 py-16 md:py-24 grid lg:grid-cols-[.8fr_1.2fr] gap-12 items-center">
          <div>
            <p className="text-sm font-semibold text-brand-ink">Simple pricing</p>
            <h2 className="mt-3 text-3xl md:text-5xl font-semibold tracking-tight text-balance">Costs less than one part&#8209;time hire.</h2>
            <p className="mt-4 text-lg text-muted leading-relaxed">Your digital card comes with every website plan. Pick Website Standard or Premium for a year, then add the Growth Plan for daily posters, WhatsApp AI and CRM.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-xl grad-brand px-5 py-3 text-sm font-semibold text-white shadow-glow">Get started <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/pricing" className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold hover:bg-surface2">Compare plans</Link>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-border bg-surface p-6">
              <h3 className="font-semibold text-lg">Website Standard</h3>
              <p className="mt-1 text-sm text-muted">Dynamic website, up to 5 pages</p>
              <p className="mt-5"><span className="text-4xl font-semibold tracking-tight tabular-nums">₹2,999</span><span className="text-sm text-muted"> / year</span></p>
              <p className="mt-1 text-xs text-faint">Incl. {GST_PCT}% GST · Growth Plan ₹2,999 / month</p>
            </div>
            <div className="rounded-2xl border border-brand ring-1 ring-brand shadow-float bg-surface p-6">
              <div className="flex items-center justify-between"><h3 className="font-semibold text-lg">Website Premium</h3><span className="rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-semibold text-white">Most popular</span></div>
              <p className="mt-1 text-sm text-muted">Dynamic &amp; Progressive website, installs like an app</p>
              <p className="mt-5"><span className="text-4xl font-semibold tracking-tight tabular-nums">₹5,999</span><span className="text-sm text-muted"> / year</span></p>
              <p className="mt-1 text-xs text-faint">Incl. {GST_PCT}% GST · Growth Plan ₹2,999 / month, 1st month free</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-6 sm:col-span-2">
              <h3 className="font-semibold text-lg">{PRO_CUSTOM.label}</h3>
              <p className="mt-1 text-sm text-muted">Every kind of software and automation, built around your business: CRM, apps, websites, WhatsApp and billing automation, AI assistants and chat bots</p>
              <p className="mt-5"><span className="text-4xl font-semibold tracking-tight">{PRO_CUSTOM.price}</span></p>
              <p className="mt-1 text-xs text-faint"><Link href="/pricing" className="underline">Contact us</Link></p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Custom software ---------------- */}
      <section className="border-y border-border bg-surface">
        <div className="max-w-6xl mx-auto px-5 py-16 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-brand-ink">Shubhora for companies</p>
              <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight text-balance">Need software built around your own workflow?</h2>
              <p className="mt-4 text-muted leading-relaxed">The same team builds custom AI assistants, CRMs, automation and apps, scoped and priced before we start.</p>
            </div>
            <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-semibold hover:bg-surface2">Discuss a project <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SERVICES.map((s) => {
              const Icon = SOLUTION_ICONS[s.slug] ?? Bot;
              return (
                <Link key={s.slug} href={`/solutions/${s.slug}`} className="group flex gap-4 rounded-2xl border border-border bg-bg p-5 hover:border-brand/40 transition-colors">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink"><Icon className="h-5 w-5" /></span>
                  <div>
                    <h3 className="font-semibold flex items-center gap-1.5">{s.name}<ArrowRight className="h-3.5 w-3.5 text-faint transition-transform group-hover:translate-x-0.5" /></h3>
                    <p className="mt-1 text-sm text-muted leading-relaxed">{s.short}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- FAQ ---------------- */}
      <section className="bg-bg">
        <div className="max-w-3xl mx-auto px-5 py-16 md:py-20">
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }) }} />
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">Questions, answered</h2>
          <div className="mt-8 space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-2xl border border-border bg-surface p-5">
                <summary className="cursor-pointer list-none font-medium flex items-center justify-between gap-4">{f.q}<ArrowRight className="h-4 w-4 text-muted transition-transform group-open:rotate-90 shrink-0" /></summary>
                <p className="mt-3 text-muted leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Last word ---------------- */}
      <section className="hero-light border-y border-border">
        <div className="mx-auto max-w-4xl px-5 py-20 text-center md:py-24">
          <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">Look at your own website first.</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-muted">Tell us your work and your name. When you like what you see, choose a plan.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-semibold text-white shadow-glow">See my website free <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/contact" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-border-strong bg-surface px-6 text-sm font-semibold text-ink hover:bg-surface2">Talk to us</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
