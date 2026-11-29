"use client";

// AI Training for a Shubhora partner (owner, 28 Nov 2026: "shubhora partner ki site me auto sari cheez lag jaaye, but agar wo
// change karta hai to change apply hona chahiye"). Everything comes from Shubhora (Super Admin) by itself; the partner may change
// it for their own number and bring Shubhora's back with one tap. Only the change is stored on the card (card.botMenu).
// Two halves of the same editor (components/menu-builder.tsx), placed in two steps of the page (29 Nov 2026):
//   show="options" — step 2 "पहला message": the welcome line + photo, the options, a test on the partner's own WhatsApp;
//   show="links"   — step 3 "AI क्या जानता है": Shubhora's PDF and videos, beside the partner's own files.
import { useEffect, useMemo, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { publishCard } from "@/lib/cloud";
import { api, uploadImage } from "@/lib/poster-client";
import type { Card } from "@/lib/types";
import { MenuBuilder, type MenuLayer } from "@/components/menu-builder";
import { cleanMenuConfig, resolveMenu } from "../../../bridge/shubhora-menu.mjs";
import { callReply, menuText } from "../../../bridge/shubhora-agent.mjs";

type BotMenu = NonNullable<Card["botMenu"]>;

export function AiShubhoraMenu({ card, onSaved, hi, show }: { card: Card; onSaved: (c: Card) => void; hi: boolean; show: "options" | "links" }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const lang = hi ? "hi" : "en";
  const [platform, setPlatform] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    fetch("/api/shubhora/menu").then((r) => r.json()).then((d) => setPlatform(d?.menu ?? {})).catch(() => setPlatform({}));
  }, []);

  const below = useMemo(() => resolveMenu(platform ?? {}, {}), [platform]);
  const seller = /^shubhora$/i.test((card.name ?? "").trim()) ? "" : (card.name ?? "").trim().split(/\s+/)[0] ?? "";
  const partner = card.partnerPlan !== false;

  async function onSave(next: MenuLayer): Promise<string | null> {
    const clean = cleanMenuConfig(next) as BotMenu;
    const c: Card = { ...card, botMenu: Object.keys(clean).length ? clean : undefined };
    const r = await publishCard(c).catch(() => ({ ok: false } as { ok: false }));
    if (!r.ok) return T("Could not save — try again.", "Save नहीं हुआ — दोबारा try करें।");
    onSaved(c);
    return null;
  }
  // The menu exactly as a new customer gets it, to the partner's own WhatsApp ("message yourself") — never to a customer.
  async function onTest(): Promise<{ text: string; bad?: boolean }> {
    const menu = resolveMenu(platform ?? {}, card.botMenu ?? {});
    const text = menuText({ lang, seller, cardUrl: null, partner, menu });
    const r = await api<{ message?: string | null; sent?: boolean }>("/api/wa/followups/test", { method: "POST", json: { step: -1, toMe: true, raw: true, text, imageUrl: menu.welcomeImage || "" } }).catch(() => null);
    if (!r || !r.ok) return { text: T("WhatsApp is not linked — link it first (step 1).", "WhatsApp जुड़ा नहीं है — पहले step 1 से जोड़ें।"), bad: true };
    return { text: r.data.sent ? T("Sent to your WhatsApp ✓ — open the chat with yourself.", "आपके WhatsApp पर भेजा ✓ — अपने ही नंबर वाली chat देखें।") : `${T("Preview (WhatsApp not linked, not sent):", "Preview (WhatsApp जुड़ा नहीं, भेजा नहीं):")}\n${text}` };
  }

  if (platform === null) return <div className="grid place-items-center rounded-2xl border border-border bg-surface p-5"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div>;

  return (
    <div className="rounded-2xl border border-border bg-surface p-3.5">
      <MenuBuilder layer={(card.botMenu ?? {}) as MenuLayer} resolve={(l) => resolveMenu(platform, l)} below={below} mine="own"
        lang={lang} hi={hi} partner={partner} onSave={onSave} show={show}
        onUpload={(f) => uploadImage(f, "wide")} onTest={show === "options" ? onTest : undefined} callDefault={callReply(seller, lang)}
        extraInsert={(card.botFiles ?? []).map((f) => ({ name: f.label, url: f.url, file: f.kind === "image" || f.kind === "pdf" }))} />
    </div>
  );
}
