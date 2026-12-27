// /preview/<token> and /preview/<token>/<page> — the free website PREVIEW (Part 5, 18 Dec 2026; lib/site-preview.ts). The website the
// build made is drawn with the same renderer as /c/<user> (SiteView), from site_previews (migration 0117) — never from cards, so it is
// never public, never in the sitemap, never indexed (noindex here and an X-Robots-Tag header, next.config.ts). Every page wears a fixed
// "Preview — goes live after payment · Pay and go live" bar on top and at the foot, and a faint diagonal PREVIEW. Links stay inside
// /preview/<token>/…. Ended: "Preview ended — pay to make it live" (the made website is kept 30 days more). Paid: the live website.
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { SiteView } from "@/components/site-view";
import { qrDataUrl } from "@/lib/qr";
import { restAsService } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { composeSite, type Built } from "@/lib/site-order-server";
import { previewBuiltOf, previewRowByToken } from "@/lib/site-preview-db";
import { daysLeft, isHindiLang, previewStatus } from "@/lib/site-preview";
import { publicCard } from "@/lib/site-ready";
import { shownCard } from "@/lib/site-catalog";
import { withQuality } from "@/lib/site-quality";
import { withoutFreeCard, withoutShubhoraLeaks } from "@/lib/shubhora-page";
import { findProduct, productPageOf } from "@/lib/product-page";
import { SITE_URL } from "@/lib/site-url";
import type { Card, CardBlock } from "@/lib/types";

export const NOINDEX: Metadata["robots"] = { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } };

const BLOCK_LISTS: Partial<Record<CardBlock["kind"], string>> = {
  highlights: "items", services: "items", product: "items", testimonials: "items", faq: "items",
  gallery: "images", image: "images", carousel: "images", hours: "rows", compare: "rows",
};
const withLists = (b: CardBlock): CardBlock => {
  const key = BLOCK_LISTS[b.kind];
  return key && !Array.isArray((b as unknown as Record<string, unknown>)[key]) ? ({ ...b, [key]: [] } as CardBlock) : b;
};

type Loaded =
  | { kind: "none" }
  | { kind: "paid"; href: string }
  | { kind: "building" | "failed" | "ended"; token: string; hi: boolean; business: string }
  | { kind: "ready"; token: string; hi: boolean; card: Card; days: number };

/** The preview behind a token, as the visitor sees it. */
async function loadPreview(token: string): Promise<Loaded> {
  const row = await previewRowByToken(token);
  if (!row) return { kind: "none" };
  const st = previewStatus({ ...row, has_data: !!row.built_at });
  if (st === "paid") {
    const live = await myCard(row.user_id).catch(() => null);
    return { kind: "paid", href: live ? `/c/${live.username}` : "/" };
  }
  const lang = (await restAsService<{ lang: string | null }[]>(`poster_profiles?user_id=eq.${row.user_id}&order=is_default.desc,created_at&select=lang&limit=1`).catch(() => null))?.data?.[0]?.lang ?? "";
  const hi = isHindiLang(lang);
  if (st === "building") return { kind: "building", token, hi, business: "" };
  // Never made (its tries used up, or stale): the payment, and the team makes the website — never an endless "being made".
  if (st === "failed") return { kind: "failed", token, hi, business: "" };
  const built = await previewBuiltOf(row.user_id);
  if (!built?.card) return { kind: "building", token, hi, business: "" };
  const b = built as unknown as Built & { card: NonNullable<Built["card"]> };
  if (st !== "ready") return { kind: "ended", token, hi, business: String(b.card.company || b.card.name || "") };
  // Exactly what goes live (lib/site-order-server.ts composeSite) — merged into the account's card if it has one — under a link of its own.
  const existing = await myCard(row.user_id).catch(() => null);
  const raw = composeSite((existing?.data as Card | undefined) ?? null, b, existing?.id ?? row.user_id, "preview");
  const site = { ...(raw.site ?? {}), enabled: true, premiumOn: false, staffLogin: false, legalOn: false } as Record<string, unknown>;
  delete site.readyAt; delete site.advancedReadyAt; delete site.paused;
  const card0: Card = {
    ...raw, username: "preview", site: site as Card["site"],
    pages: (Array.isArray(raw.pages) ? raw.pages : []).filter((p) => p && typeof p.slug === "string").map((p) => ({ ...p, blocks: (Array.isArray(p.blocks) ? p.blocks : []).filter(Boolean).map(withLists) })),
    links: Array.isArray(raw.links) ? raw.links : [],
    botPersona: undefined, botKnowledge: undefined, botFollow: undefined, botRules: undefined,
  };
  const card = shownCard(withQuality(withoutFreeCard(withoutShubhoraLeaks(publicCard(card0)), false)));
  return { kind: "ready", token, hi, card, days: daysLeft(row.until) };
}

export async function previewMetadata(token: string): Promise<Metadata> {
  const p = await loadPreview(token).catch(() => ({ kind: "none" }) as Loaded);
  const name = p.kind === "ready" ? (p.card.company || p.card.name || "") : p.kind === "ended" || p.kind === "building" ? p.business : "";
  return { title: { absolute: `Preview${name ? ` — ${name}` : ""}` }, robots: NOINDEX };
}

const T = (hi: boolean, en: string, h: string) => (hi ? h : en);

function Notice({ title, sub, token, hi, refresh }: { title: string; sub: string; token: string; hi: boolean; refresh?: boolean }) {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 py-16 text-center">
      {refresh && <meta httpEquiv="refresh" content="15" />}
      <div className="max-w-md space-y-3">
        <p className="text-2xl font-extrabold">{title}</p>
        <p className="text-sm text-muted">{sub}</p>
        <a href={`/preview/${token}/pay`} className="inline-flex items-center justify-center rounded-2xl bg-[#12144a] px-5 py-3 text-base font-bold text-white">{T(hi, "Pay and go live", "Payment करके live करें")}</a>
      </div>
    </div>
  );
}

export async function PreviewSite({ token, slug }: { token: string; slug?: string | null }) {
  const p = await loadPreview(token);
  if (p.kind === "none") notFound();
  if (p.kind === "paid") redirect(p.href);
  if (p.kind === "failed") return <Notice token={token} hi={p.hi} title={T(p.hi, "This preview could not be made", "ये preview नहीं बन पाया")} sub={T(p.hi, "Pay and our team makes your website.", "Payment करें, हमारी team आपकी website बनाएगी।")} />;
  if (p.kind === "building") return <Notice token={token} hi={p.hi} refresh title={T(p.hi, "Your website preview is being made", "आपकी website का preview बन रहा है")} sub={T(p.hi, "About a minute. This page opens it by itself.", "लगभग एक मिनट। ये page अपने आप खुल जाएगा।")} />;
  if (p.kind !== "ready") return <Notice token={token} hi={p.hi} title={T(p.hi, "Preview ended — pay to make it live", "Preview खत्म — live करने के लिए payment करें")} sub={T(p.hi, `${p.business ? `${p.business}'s` : "The"} website is kept for you. Pay and this same website goes live in 24 to 48 hours.`, `${p.business ? `${p.business} की ` : ""}website आपके लिए रखी है। Payment करते ही यही website 24 से 48 घंटे में live हो जाएगी।`)} />;
  const { card, hi, days } = p;
  const product = findProduct(card, slug);
  const page = product ? productPageOf(card, product) : slug ? card.pages.find((x) => x.slug === slug) ?? null : null;
  if (slug && !page) notFound();
  const pub: Card = product ? { ...card, pages: [...card.pages, page!] } : card;
  const base = `/preview/${token}`;
  const qr = await qrDataUrl(`${SITE_URL}${base}`, card.themeColor);
  const bar = "fixed inset-x-0 z-[70] flex items-center justify-center gap-3 bg-[#12144a] px-3 text-center text-white shadow-lg";
  const pay = <a href={`${base}/pay`} className="shrink-0 rounded-full bg-[#ffd54a] px-3 py-1 text-[12px] font-extrabold text-[#12144a]">{T(hi, "I like it, confirm", "पसंद है, confirm करें")}</a>;
  const line = T(hi, "Preview — this website goes live after payment", "Preview — ये website payment के बाद live होगी");
  const left = days > 0 ? T(hi, ` · ${days} day${days === 1 ? "" : "s"} left`, ` · ${days} दिन बाकी`) : "";
  return (
    <div className="pv-wrap">
      <style>{".pv-wrap .sticky{top:40px!important}"}</style>
      <div className={`${bar} top-0 h-10`} role="note"><span className="min-w-0 truncate text-[12px] font-semibold">{line}<span className="font-normal text-white/70">{left}</span></span>{pay}</div>
      <div aria-hidden className="h-10" />
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[65] grid place-items-center overflow-hidden">
        <span className="select-none whitespace-nowrap font-black tracking-[0.2em]" style={{ transform: "rotate(-30deg)", fontSize: "min(22vw, 220px)", color: "rgba(128,128,128,0.13)" }}>PREVIEW</span>
      </div>
      <SiteView card={pub} qr={qr} brand={null} shareUrl={`${SITE_URL}${base}`} free={false} initialPage={page?.slug} linkBase={base} joinHandle={null} nudge={false} shubhora={null} updates={[]} unlisted={product ? [page!.slug] : []} />
      <div aria-hidden className="h-14" />
      <div className={`${bar} bottom-0 h-12`} role="note"><span className="min-w-0 truncate text-[12px] font-semibold">{line}</span>{pay}</div>
    </div>
  );
}
