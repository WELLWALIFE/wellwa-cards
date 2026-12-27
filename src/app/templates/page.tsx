import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { pageMeta } from "@/lib/site-brand";
import { TemplateBrowser } from "@/components/template-browser";
import { emojiOf, sitesFirst, toLite } from "@/lib/template-lite";
import { NOT_PUBLIC_TEMPLATES, type CardTemplateDef } from "@/lib/templates";
import { ALL_TEMPLATES } from "@/lib/template-catalog";
import { getPublicSupabase } from "@/lib/supabase/public";

export const metadata: Metadata = pageMeta("/templates", {
  title: "Websites and visiting cards to look at | Shubhora",
  description: "Complete sample websites and digital visiting cards for doctors, salons, shops, schools, gyms, property, food and 90 lines of work. Open one and walk through it.",
});

export const dynamic = "force-dynamic";

async function loadAll(): Promise<CardTemplateDef[]> {
  const built = ALL_TEMPLATES;
  const sb = getPublicSupabase();
  if (!sb) return built;
  try {
    const { data } = await sb
      .from("card_templates")
      .select("key,name,category,description,emoji,data,sort")
      .eq("active", true)
      .order("sort");
    const custom = (data ?? []) as (CardTemplateDef & { sort?: number })[];
    return [
      ...built.filter((b) => !custom.some((c) => c.key === b.key)),
      ...custom,
    ];
  } catch {
    return built;
  }
}

export default async function TemplateGallery({ searchParams }: { searchParams: Promise<{ c?: string; v?: string }> }) {
  // "blank" is an empty card to start from in the app: nothing to look at here.
  const templates = (await loadAll()).filter((t) => t.key !== "blank" && !t.draft && !NOT_PUBLIC_TEMPLATES.has(t.key) && !/direct selling|distributor/i.test(`${t.category} ${t.name}`));
  const { c = "", v } = await searchParams;
  return (
    <div className="flex flex-1 flex-col">
      <SiteNav />
      <div className="flex-1 bg-bg px-5 py-12 md:py-16">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <h1 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">See yours before you buy it</h1>
            <p className="mx-auto mt-3 max-w-xl text-muted">A website or a visiting card: choose what you want to look at, then your line of work. The names in them are samples; yours is made with your own name, photos and prices.</p>
          </div>
          <TemplateBrowser items={sitesFirst(templates.map((t) => ({ ...toLite(t), emoji: emojiOf(t) })))} initial={c} view={v === "card" ? "card" : "site"} />
          <div className="mt-14 rounded-3xl border border-border bg-surface p-7 text-center md:p-10">
            <h2 className="text-2xl font-semibold tracking-tight">Want to see your own name on it?</h2>
            <p className="mx-auto mt-2 max-w-lg text-muted">Tell us your work and your name, and look at your own website first. You pay only when you like it.</p>
            <Link href="/signup" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-semibold text-white shadow-glow">Free website preview <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
