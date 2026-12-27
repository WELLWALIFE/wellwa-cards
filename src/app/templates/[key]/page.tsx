import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { SampleSwitch } from "@/components/sample-switch";
import { emojiOf, siteForCard, tradeOf } from "@/lib/template-lite";
import { NOT_PUBLIC_TEMPLATES, type CardTemplateDef } from "@/lib/templates";
import { ALL_TEMPLATES, findTemplate, TRADE_TEMPLATES } from "@/lib/template-catalog";
import { getPublicSupabase } from "@/lib/supabase/public";
import { qrDataUrl } from "@/lib/qr";
import { CardView } from "@/components/card-view";
import type { Card } from "@/lib/types";
import { demoCard } from "@/lib/template-demo";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** Built-in templates, with any owner-saved row of the same key winning. */
async function loadTemplate(key: string): Promise<CardTemplateDef | null> {
  // A company's own design (e.g. Wellwa's), and anything carrying the partner plan, is never a public page.
  const built = findTemplate(key);
  if (NOT_PUBLIC_TEMPLATES.has(key) || built?.brand || built?.draft) return null;
  const sb = getPublicSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from("card_templates")
        .select("key,name,category,description,emoji,data")
        .eq("key", key)
        .eq("active", true)
        .maybeSingle();
      if (data) return data as CardTemplateDef;
    } catch { /* fall through to built-ins */ }
  }
  return findTemplate(key) ?? null;
}

export async function generateMetadata({
  params,
}: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const t = await loadTemplate(key);
  if (!t) return { title: "Template not found" };
  return {
    title: `${tradeOf(t)} visiting card — sample | Shubhora`,
    description: t.description,
    robots: { index: false, follow: true }, // previews shouldn't compete with real cards
  };
}

export default async function TemplatePreview({
  params,
}: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const tpl = await loadTemplate(key);
  if (!tpl) {
    // An older hand-written template whose trade now has released designs is a draft (template-catalog.ts), but its address is
    // still printed on every partner's website (the "Templates by profession" gallery) — it opens the trade's first released
    // design instead of a 404 (seen 31 Oct 2026: doctor-clinic, restaurant-cafe, salon-spa).
    const old = findTemplate(key);
    const trade = old?.data.seo?.categoryKey ?? key.split("-")[0];
    const next = old && !old.brand && !NOT_PUBLIC_TEMPLATES.has(key) ? TRADE_TEMPLATES.find((t) => !t.draft && (t.data.seo?.categoryKey ?? t.key.split("-")[0]) === trade) : undefined;
    if (next) redirect(`/templates/${next.key}`);
    notFound();
  }

  // The website of the same line of work: the complete one, else this design's own.
  const site = tpl.brand ? null : siteForCard(tpl, ALL_TEMPLATES) ?? (tpl.data.site?.enabled ? tpl.key : null);

  // A template isn't a card — fill in the identity fields so it can render.
  const card: Card = demoCard(tpl);
  const qr = await qrDataUrl(`${SITE}/templates/${tpl.key}`, card.themeColor);

  return (
    <div className="flex-1 py-6 px-4" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-md mb-5">
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          {site && <div className="mb-4"><SampleSwitch on="card" siteHref={`/templates/${site}/site`} cardHref={`/templates/${tpl.key}`} wide /></div>}
          <div className="flex items-start gap-3">
            <span className="text-3xl leading-none">{emojiOf(tpl)}</span>
            <div className="min-w-0 flex-1">
              <p className="mono text-[10px] uppercase tracking-wide text-faint">Sample visiting card</p>
              <h1 className="font-semibold tracking-tight">{tradeOf(tpl)}</h1>
              <p className="text-sm text-muted mt-1">This is how the card opens on a phone. A website plan gives you both, on one link.</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Link href={tpl.full ? `/poster/template?key=${tpl.key}` : `/cards/new?template=${tpl.key}`}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg grad-brand px-4 py-2.5 text-sm font-semibold text-white shadow-card">
              <Sparkles className="h-4 w-4" /> Use this card
            </Link>
            <Link href="/templates?v=card"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2.5 text-sm font-medium hover:bg-surface2">
              <ArrowLeft className="h-4 w-4" /> All
            </Link>
          </div>
          <p className="mt-2 text-[11px] text-faint text-center">
            Sample content — you replace the name, photos and numbers with your own.
          </p>
        </div>
      </div>

      <CardView card={card} qr={qr} />
    </div>
  );
}
