"use client";

// AI Training → "मेरा मेनू" for a Shubhora partner (owner, 28 Nov 2026: "shubhora partner ki site me auto sari cheez lag jaaye,
// but agar wo change karta hai to change apply hona chahiye"). Every option and link comes from Shubhora (Super Admin) by itself;
// the partner may rename, rewrite, take out, add or reorder options and rename, switch off or add links for their own number
// (29 Nov 2026), and bring Shubhora's back with one tap. Only the change is stored on the card (card.botMenu) — whatever they
// never touched keeps following Shubhora's latest text. The editor itself: components/menu-builder.tsx.
import { useEffect, useMemo, useState } from "react";
import { ListOrdered, LoaderCircle } from "lucide-react";
import { publishCard } from "@/lib/cloud";
import type { Card } from "@/lib/types";
import { MenuBuilder, type MenuLayer } from "@/components/menu-builder";
import { cleanMenuConfig, resolveMenu } from "../../../bridge/shubhora-menu.mjs";

type BotMenu = NonNullable<Card["botMenu"]>;

export function AiShubhoraMenu({ card, onSaved, hi }: { card: Card; onSaved: (c: Card) => void; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [platform, setPlatform] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    fetch("/api/shubhora/menu").then((r) => r.json()).then((d) => setPlatform(d?.menu ?? {})).catch(() => setPlatform({}));
  }, []);

  const below = useMemo(() => resolveMenu(platform ?? {}, {}), [platform]);

  async function onSave(next: MenuLayer): Promise<string | null> {
    const clean = cleanMenuConfig(next) as BotMenu;
    const c: Card = { ...card, botMenu: Object.keys(clean).length ? clean : undefined };
    const r = await publishCard(c).catch(() => ({ ok: false } as { ok: false }));
    if (!r.ok) return T("Could not save — try again.", "Save नहीं हुआ — दोबारा try करें।");
    onSaved(c);
    return null;
  }

  if (platform === null) return <div className="grid place-items-center rounded-2xl border border-border bg-surface p-5"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div>;

  return (
    <div className="rounded-2xl border border-border bg-surface p-3.5 space-y-3">
      <div className="flex items-start gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ai/10 text-ai"><ListOrdered className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{T("My menu", "मेरा मेनू")}</p>
          <p className="mt-0.5 text-xs text-muted">{T("A new Hi gets this menu; each number gets its answer. All set by Shubhora — rename, rewrite, remove, add or reorder for your number.", "नए Hi पर यह मेनू जाता है, हर नंबर पर उसका जवाब। सब Shubhora से लगा है — चाहें तो नाम, जवाब बदलें, हटाएँ, नया जोड़ें या ↑↓ से क्रम बदलें।")}</p>
        </div>
      </div>
      <MenuBuilder layer={(card.botMenu ?? {}) as MenuLayer} resolve={(l) => resolveMenu(platform, l)} below={below} mine="own"
        lang={hi ? "hi" : "en"} hi={hi} partner={card.partnerPlan !== false} onSave={onSave} />
    </div>
  );
}
