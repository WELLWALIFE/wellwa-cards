import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { pageMeta } from "@/lib/site-brand";
import { TOOL_COUNT } from "@/lib/tool-catalog";
import { AppShot } from "@/components/site/app-shot";

// What the app has, part by part, in the order of a shop's day (rewritten 27 Dec 2026: bills, stock, staff and the AI Manager were missing).
// Every line is a screen of the app (lib/tool-catalog.ts, the whole list is /all-tools).
export const metadata: Metadata = pageMeta("/features", {
  title: "Features — everything in one app | Shubhora",
  description: "AI Manager, website and visiting card, daily posters and videos, WhatsApp AI and CRM, GST bills, stock and accounts, staff and salary, Google profile and ads: every part of the Shubhora app explained.",
});

type Part = { id: string; name: string; title: string; body: string; shot: string; alt: string; items: [string, string][]; link?: [string, string] };
const PARTS: Part[] = [
  { id: "ai-manager", name: "AI Manager", title: "Tell it what to do", body: "On every screen, by voice or typing, in Hindi, Hinglish or English. It shows a card first and works only on your yes.", shot: "manager", alt: "The AI Manager in the app",
    items: [["Does the work", "Bills, prices, website changes, customers, stock, posters and staff work, by telling."], ["Answers questions", "“How much did we sell today?” from your own records, and questions from the internet with the pages shown."], ["Looks every day", "What sells and why, who owes, what is running out, and the three things that matter today."], ["Keeps reminders", "Medicine, rent, meetings: at the exact time, and it asks if it is done."]], link: ["Meet the AI Manager", "/ai-manager"] },
  { id: "website", name: "Website and card", title: "Your business on one link", body: "A complete website on a computer, a visiting card on a phone. Made for your line of work, ready in 24 to 48 hours.", shot: "website", alt: "A sample website on a phone",
    items: [["Look before you pay", "Tell us your work and name, and see a preview of your own website."], ["Change it yourself", "Say it to the AI, or tap on the page and change words, photos, products and colours."], ["Take orders", "Products with a cart; every order comes into your customer list."], ["Your own www name", "Use your own domain, your QR code, and see how many people came and from where."]], link: ["See websites", "/templates"] },
  { id: "posters", name: "Posters and videos", title: "Something new to share every day", body: "A poster for your business each morning, with your name, logo and number on it.", shot: "poster", alt: "Today's poster in the app",
    items: [["Festivals and offers", "The day's occasion or your own offer, in 12 languages."], ["From one line", "Write your idea; the AI makes the poster and the caption."], ["Reels and videos", "A status video with a voice, a product video, or a long explaining video. These use credits."], ["Goes out by itself", "Connect Facebook, Instagram and Google and the morning's post goes there."]] },
  { id: "customers", name: "WhatsApp and customers", title: "No enquiry is forgotten", body: "Every person who asks is in one list, with what they want and when to speak to them next.", shot: "crm", alt: "The customer list with today's follow-ups",
    items: [["AI on your WhatsApp", "Link your number by QR. It answers from your products and prices, and calls you in when a person is needed."], ["Today's calls", "Who to call, who is late, who is waiting for a reply, one after the other."], ["Bookings", "Appointments from the website and WhatsApp, day by day, with reminders."], ["Wishes and follow-ups", "Birthday, festival and follow-up messages, when you switch them on."]] },
  { id: "bills", name: "Bills and accounts", title: "From the quotation to the last rupee", body: "Every paper of a sale is made from the one before it, so nothing is written twice.", shot: "bill", alt: "A GST bill made in the app",
    items: [["Every paper", "Quotation, order, delivery challan, GST or plain bill, receipt, purchase order, debit note."], ["Who owes what", "Each customer's account with the balance, and a reminder in one tap."], ["Stock and purchase", "The count goes down with a sale and up with a purchase; you see what is running low."], ["For your CA", "Sale, expense, profit and GST reports, with files for your CA and Tally."]] },
  { id: "staff", name: "Staff and salary", title: "Work given, work done", body: "Whether you have two people or fifty: who came, what they did, and what they are to be paid.", shot: "team", alt: "The team's work on one screen",
    items: [["Work on WhatsApp", "The AI Manager gives each person their work and asks until it is done."], ["Attendance and leave", "Marked every day; a leave request waits for your yes."], ["Salary slips", "Days, overtime and advance put together into a slip."], ["Own login", "Tick what each person may see. Nothing else opens for them."]] },
  { id: "google", name: "Google and ads", title: "Be found by people near you", body: "See how your business stands on Google, and put the weak points right one by one.", shot: "home", alt: "The app's home screen",
    items: [["Google profile", "Connect it once; posts and replies to reviews are done from the app."], ["Reviews", "Ask happy customers for a review with one link, and turn good ones into posters."], ["Show up in search", "What to do so that Google finds your website, step by step."], ["Run an ad", "A Facebook or Instagram ad in five steps. The money goes from your own ad account."]], link: ["Check my Google score", "/google-check"] },
];

export default function FeaturesPage() {
  return (
    <div>
      <section className="hero-light border-b border-border">
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-14 md:pt-20">
          <h1 className="max-w-4xl text-4xl font-semibold leading-[1.05] tracking-tight text-balance md:text-6xl">One app for the whole business.</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">Seven parts, {TOOL_COUNT} tools, one login. They share the same customers, items and staff.</p>
          <nav aria-label="Parts of the app" className="-mx-5 mt-8 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
            {PARTS.map((p) => <a key={p.id} href={`#${p.id}`} className="shrink-0 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:border-brand">{p.name}</a>)}
          </nav>
        </div>
      </section>
      {PARTS.map((p, i) => (
        <section key={p.id} id={p.id} className={`scroll-mt-16 border-b border-border ${i % 2 ? "bg-bg" : "bg-surface"}`}>
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-[1.35fr_.65fr] md:gap-14 md:py-20">
            <div>
              <p className="font-semibold text-brand-ink">{p.name}</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance md:text-4xl">{p.title}</h2>
              <p className="mt-3 max-w-xl text-lg text-muted">{p.body}</p>
              <dl className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {p.items.map(([t, b]) => <div key={t} className="border-t border-border-strong pt-3.5"><dt className="font-semibold">{t}</dt><dd className="mt-1 text-[15px] leading-relaxed text-muted">{b}</dd></div>)}
              </dl>
              {p.link && <Link href={p.link[1]} className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold hover:bg-surface2">{p.link[0]} <ArrowRight className="h-4 w-4" /></Link>}
            </div>
            <AppShot name={p.shot} alt={p.alt} className="mx-auto w-full max-w-[250px]" />
          </div>
        </section>
      ))}
      <section className="bg-surface">
        <div className="mx-auto max-w-4xl px-5 py-16 text-center md:py-20">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">Which parts come with which plan?</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted">The website and card are bought by the year. Daily posters, the WhatsApp AI, the customer list and bills come with the monthly Growth Plan.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/pricing" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-semibold text-white">See the plans <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/all-tools" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-border-strong px-6 text-sm font-semibold hover:bg-surface2">All {TOOL_COUNT} tools</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
