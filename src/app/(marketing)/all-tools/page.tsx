// The public list of every tool in the app, with the count (owner, 23 Dec 2026: "jab customer ko saari facility dikhegi tabhi
// uska man karega ki lena chahiye"). Reads the same list as the app's own "All tools" screen (lib/tool-catalog.ts), so the number
// and the names here can never differ from what a customer gets after signing up.
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { pageMeta } from "@/lib/site-brand";
import { TOOL_COUNT, TOOL_GROUPS } from "@/lib/tool-catalog";

export const metadata: Metadata = pageMeta("/all-tools", {
  title: `All ${TOOL_COUNT} tools — Shubhora Business Suite`,
  description: `Every tool in the Shubhora app in one list: website and digital card, posters and videos, customers and WhatsApp AI, bills and accounts, staff and office — ${TOOL_COUNT} tools in one login.`,
});

export default function ToolsPage() {
  return <div>
    <section className="relative overflow-hidden hero-light border-y border-border"><div className="relative max-w-6xl mx-auto px-5 py-20 md:py-24">
      <span className="text-xs mono uppercase tracking-wide text-brand-ink">Shubhora Business Suite · all tools</span>
      <h1 className="mt-4 text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05] text-balance max-w-4xl"><span className="text-brand-ink">{TOOL_COUNT} tools</span> for your business, in one app.</h1>
      <p className="mt-5 text-lg text-muted max-w-2xl leading-relaxed">From your website to your bills, from the day&rsquo;s poster to your staff&rsquo;s salary slip — every job of a small business, in one login, on your phone.</p>
      <div className="mt-6 flex flex-wrap gap-2">{TOOL_GROUPS.map((g) => <a key={g.key} href={`#${g.key}`} className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold">{g.emoji} {g.en} · {g.tools.length}</a>)}</div>
      <div className="mt-8 flex flex-wrap gap-3"><Link href="/signup" className="inline-flex items-center gap-2 rounded-xl grad-brand px-5 py-3 text-sm font-semibold text-white">Get started <ArrowRight className="h-4 w-4" /></Link><Link href="/pricing" className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-semibold">See the plans</Link></div>
    </div></section>
    <div className="max-w-6xl mx-auto px-5 py-16 md:py-20 space-y-14">{TOOL_GROUPS.map((g) => <section key={g.key} id={g.key} className="scroll-mt-24">
      <div className="flex items-baseline justify-between gap-3 mb-5"><h2 className="text-xl font-semibold">{g.emoji} {g.en}</h2><span className="text-sm text-muted">{g.tools.length} tools</span></div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{g.tools.map((x) => <article key={x.href} className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-xl" aria-hidden>{x.emoji}</span>
        <div className="min-w-0"><h3 className="font-semibold text-sm">{x.en}</h3><p className="mt-1 text-sm text-muted leading-relaxed">{x.noteEn}</p></div>
      </article>)}</div>
    </section>)}</div>
    <section className="border-t border-border bg-surface"><div className="max-w-4xl mx-auto px-5 py-16 text-center"><h2 className="text-3xl font-semibold tracking-tight">All {TOOL_COUNT} tools, one login.</h2><p className="mt-3 text-muted">Start with your website and digital card; the rest is waiting inside the app.</p><Link href="/signup" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white">Get started <ArrowRight className="h-4 w-4" /></Link></div></section>
  </div>;
}
