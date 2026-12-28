"use client";
// /poster/site/choose — the delivered website's one screen, the same for Standard and Premium (owner, 14 Nov 2026: "dono ke steps same
// hone chahiye — easy and professional"):
//   1. Your design             the design made for this business, already on the website, with its preview. Nothing to pick (owner,
//                              27 Nov 2026: "app automatically ek best select karke de de, baad me wo change karna chahe to kar de").
//                              "Change the whole layout" opens the twelve designs of its line of work (also opened straight from Edit →
//                              Design: ?all=1), the three of the free preview among them with the same numbers (owner, 27 Dec 2026).
//   2. Check your details      what the website says about the business, and the way to change it
//   3. Share your website      the link, Copy, WhatsApp
//   Not happy? Tell us         a line or two to the team (the first change is free)
// Every design for everyone (owner, 15 Nov 2026: "koi Standard nahi, koi Premium nahi — sab ek kar do"): the twelve of the work and the ones
// that are this website's own — an older one, one made by AI, one worn before (api/card/advanced { more }, put on by { acceptSeed }, no AI
// run: the words, photos and prices stay). Without them (the server did not answer) the six looks of the basic website (lib/site-looks.ts, put
// live by a normal publish). The package only decides the Premium features (lib/site-tier.ts).
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, LoaderCircle, MessageCircle, Pencil, Share2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { fetchMyCardsStrict, publishCard } from "@/lib/cloud";
import { useT } from "@/lib/poster-i18n";
import { cardHomeShown } from "@/lib/site-url";
import { applyLook, openingLook, styleFitsTrade, threeLooks, type Look } from "@/lib/site-looks";
import { wearAdvanced, type AdvPreview } from "@/lib/adv-preview";
import type { Card } from "@/lib/types";
import { SiteCheck } from "@/components/site-check";
import { isShubhoraSellerCard, withoutFreeCard } from "@/lib/shubhora-page";
import type { OrderState } from "@/lib/site-order";
import { SITE_PALETTES, brandPalette, fontSetFor } from "@/lib/site-style";
import { designKey } from "@/lib/design-parts";
import { ownColours } from "@/lib/design-paint";
import { DesignThumb } from "@/components/site-adv/layout-thumb";
import { TasteCard } from "@/components/poster/taste-questions";
import { tasteAsked, tasteOf, type SiteTaste } from "@/lib/site-taste";

/** What tells the designs apart at a glance (owner, 16 Nov 2026: "ek nazar me farak dikhe"): a sketch of the page in its own colours. */
type Swatch = { bg: string; fg: string; accent: string; font: string };
function swatchOf(palKey: string | undefined, color: string | undefined, tone: "light" | "dark", font: string | undefined): Swatch {
  const p = SITE_PALETTES.find((x) => x.key === palKey && x.key !== "brand") ?? (color && /^#[0-9a-f]{6}$/i.test(color) ? brandPalette(color) : undefined);
  const mid = p?.mid ?? color ?? "#2f5bf5";
  const deep = p?.deep ?? "#141a33";
  const light = tone === "light" || p?.tone === "light";
  return light ? { bg: p?.tone === "light" ? deep : "#fbf8f3", fg: p?.tone === "light" ? (p.ink ?? "#2f261d") : deep, accent: mid, font: font || "Georgia" }
    : { bg: deep, fg: "#ffffff", accent: p?.accent ?? mid, font: font || "Georgia" };
}

/** The colours a design is drawn in: a whole-page design wears its own until the owner gives it another (lib/design-paint.ts). */
function coloursOf(spec: Design["spec"]): Swatch {
  const pal = spec?.palette, own = pal?.paint || designKey(spec?.seed) === "care" ? null : ownColours(spec?.seed);
  if (own) return { bg: designKey(spec?.seed) === "campus" ? "#f7f8ff" : designKey(spec?.seed) === "desk" ? "#f4f5f7" : own[2].startsWith("#c") || own[2].startsWith("#9") || own[2].startsWith("#f0a") ? "#fbf8f3" : own[2], fg: own[0], accent: own[1], font: "" };
  return swatchOf(pal?.key, pal?.color, pal?.tone === "dark" ? "dark" : "light", spec?.fonts?.heading);
}
const isDark = (hex: string) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex); return !!m && parseInt(m[1], 16) * 0.3 + parseInt(m[2], 16) * 0.59 + parseInt(m[3], 16) * 0.11 < 110; };

const PREVIEW_KEY = "site-choose";
type Design = AdvPreview & { spec?: { seed?: string; archetype?: string; hero?: string; palette?: { key?: string; color?: string; tone?: string; paint?: boolean }; fonts?: { heading?: string } }; group?: "set" | "own"; n?: number; en?: string; hi?: string; live?: boolean; fits?: boolean };
/** Where a design stands on the screen: the one on the website when it is not one of the twelve, the twelve, the website's other own ones. */
type Row = "now" | "set" | "own";
type Option = { id: string; row: Row; name: string; sub: string; card: Card; on: boolean; recommended?: boolean; fits?: boolean; look?: Look; seed?: string; hero?: string; swatch?: Swatch };
const designsOf = async (cardId: string): Promise<Design[]> => {
  const r = await api<{ designs?: Design[] }>("/api/card/advanced", { method: "POST", json: { cardId, more: true } }).catch(() => null);
  return r?.ok && Array.isArray(r.data.designs) ? r.data.designs : [];
};

export default function ChooseDesignPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [savedCard, setCard] = useState<Card | null>(null);
  const card = useMemo(() => savedCard && isShubhoraSellerCard(savedCard) ? withoutFreeCard(savedCard, true) : savedCard, [savedCard]);
  const [designs, setDesigns] = useState<Design[] | null>(null);   // the Premium designs; null = still loading
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<"" | "busy" | "free" | "quote">("");
  const [askErr, setAskErr] = useState("");
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [pending, setPending] = useState(false);   // the Premium design is still being made
  /** All the ready designs shown (to change the whole layout); otherwise only the one on the website. */
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { try { if (new URLSearchParams(window.location.search).get("all") === "1") setShowAll(true); } catch { /* */ } }, []);
  const [tick, setTick] = useState(0);
  // The first-time two questions (lib/site-taste.ts): shown by themselves once, to an owner never asked; reopened with ?taste=1
  // (Edit → Design → "Style & tone"). Answering marks the three that suit best — the numbers stay, the website's design does not change.
  const [tasteOpen, setTasteOpen] = useState<null | boolean>(null);   // null = follow "never asked"
  useEffect(() => { try { if (new URLSearchParams(window.location.search).get("taste") === "1") setTasteOpen(true); } catch { /* */ } }, []);
  // Opened from the editor's Design tab ("Style & tone" = ?taste=1, "Change the whole layout" = ?all=1): the screen says so and has a
  // way back; it used to open under "Your website is ready — three small steps" with no way back (owner, 23 Dec 2026).
  const [fromEdit, setFromEdit] = useState<"" | "taste" | "all">("");
  useEffect(() => { try { const q = new URLSearchParams(window.location.search); setFromEdit(q.get("taste") === "1" ? "taste" : q.get("all") === "1" ? "all" : ""); } catch { /* */ } }, []);
  async function tasteSaved(taste: SiteTaste) {
    if (!savedCard?.site) return;
    setCard({ ...savedCard, site: { ...savedCard.site, taste } });
    const all = await designsOf(savedCard.id);
    if (all.length) setDesigns(all);
    if (taste.style) { setPick(""); setShowAll(true); setMsg(T("The three designs that suit your style best are marked with ★. Your website's design has not changed.", "आपकी पसंद से सबसे ज़्यादा मेल खाते तीन designs पर ★ लगा है। आपकी website का design नहीं बदला है।")); }
  }

  useEffect(() => { (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/site/choose"); return; }
    const cards = await fetchMyCardsStrict().catch(() => []);
    const c = cards[0];
    if (!c?.site?.enabled) { router.replace("/poster/site/order"); return; }
    // A Premium order whose design is not on the website yet: it is started (again) and this page waits for it — a Premium customer is
    // never shown the Standard looks to choose from.
    if (!c.site.advanced) {
      const o = await api<OrderState>("/api/site/order", { method: "POST", json: { op: "start" } }).catch(() => null);
      if (o?.ok && o.data.premiumPending) { setPending(true); setTimeout(() => setTick((n) => n + 1), 15_000); return; }
    }
    setPending(false);
    // A Shubhora website is shown as it is drawn live (its story sections, three banners, no free-card lines), so the preview matches.
    setCard(c);
    // The twelve of its work and its own ones (any paid website; none when the server says no).
    setDesigns(await designsOf(c.id));
  })(); }, [router, tick]);

  const advOn = !!card?.site?.advanced && (card.site as { advancedOn?: boolean }).advancedOn !== false;
  const options = useMemo<Option[]>(() => {
    if (!card?.site) return [];
    const prem: Option[] = (designs ?? []).map((d, i) => ({
      id: `p${i}`, seed: d.spec?.seed, hero: d.spec?.hero, row: d.group === "own" ? (d.live && advOn ? "now" : "own") : "set",
      name: d.group === "own" ? (hi ? d.hi : d.en) ?? "" : `Design ${d.n ?? i + 1}`, sub: d.group === "own" ? String(d.spec?.archetype ?? "").replace(/-/g, " ") : (hi ? d.hi : d.en) ?? "",
      card: wearAdvanced(card, d), on: advOn && !!d.live, fits: d.fits,
      swatch: coloursOf(d.spec),
    }));
    // A look is the basic website: a Premium design on the card is put aside for its preview.
    const plain: Card = advOn ? { ...card, site: { ...card.site, advancedOn: false } as Card["site"] } : card;
    const cur = card.site.style?.blueprint;
    const keepOwn = styleFitsTrade(plain);
    const standard = threeLooks(plain, plain.site?.style);
    const best = openingLook(standard, plain.seo?.categoryKey);
    const ranked = best ? [best, ...standard.filter((look) => look.key !== best.key)] : standard;
    const looks: Option[] = ranked.slice(0, 6).map((l, i) => ({
      id: `s${l.key}`, row: "set", look: l, recommended: l.key === best?.key, name: `Design ${i + 1}`, sub: hi ? l.hi : l.name,
      // The look the website wears now keeps its own colours and choices; the others are drawn from it.
      // …unless those colours are another trade's (a cleaning company made in cream and brown before 17 Nov 2026): then it is shown in its trade's.
      card: l.key === cur && keepOwn ? plain : applyLook(plain, l), on: !advOn && l.key === cur,
      swatch: (() => { const st = l.key === cur && keepOwn ? plain.site?.style : l.style; return swatchOf(st?.palette, st?.color ?? card.themeColor, st?.body === "dark" ? "dark" : "light", fontSetFor(st?.font)?.display.family); })(),
    }));
    // Twelve finished templates of the trade: they are the choice; the six general looks are not mixed in.
    // Every trade has twelve Premium designs now (24 Nov 2026): the old basic looks are not offered any more. A website that still
    // wears one keeps seeing it here as its current design, so nothing changes until the owner picks another.
    const worn = looks.find((o) => o.on);
    if (prem.length) return worn ? [{ ...worn, row: "now", name: hi ? "अभी वाला design" : "Your design now", recommended: false }, ...prem] : prem;
    return looks;
  }, [card, designs, hi, advOn]);
  const chosen = options.find((o) => o.id === pick) ?? options.find((o) => o.on) ?? options[0];
  const setSize = options.filter((o) => o.row === "set").length;
  /** A design has been picked or confirmed by the owner (until then the app keeps opening on this screen). */
  const confirmed = !!(card?.site as { designChosenAt?: string } | undefined)?.designChosenAt;

  // The preview frame shows the design that is tapped (the real website renderer reads it from this phone's storage).
  useEffect(() => {
    if (!chosen) return;
    try { localStorage.setItem(PREVIEW_KEY, JSON.stringify({ ...chosen.card, username: "__preview" })); } catch { /* full or private */ }
    try { frame.current?.contentWindow?.postMessage(`preview:${PREVIEW_KEY}`, window.location.origin); } catch { /* ignore */ }
  }, [chosen]);

  /** One design, full size, in its own tab: the real website renderer reads that design from this phone's storage. */
  function openFull(o: Option) {
    const key = `${PREVIEW_KEY}-${o.id}`;
    try { localStorage.setItem(key, JSON.stringify({ ...o.card, username: "__preview" })); } catch { /* full or private */ }
    window.open(`/preview/site?k=${key}`, "_blank", "noopener");
  }

  async function applyDesign() {
    if (!savedCard || !chosen || (chosen.on && confirmed)) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      if (chosen.look) {
        // A Premium design on the website is switched off first (it stays stored, and can be chosen again here).
        let base = savedCard;
        if (advOn) {
          const t = await api<{ ok?: boolean; error?: string }>("/api/card/advanced", { method: "POST", json: { cardId: savedCard.id, toggle: false } });
          if (!t.ok || !t.data.ok) { setErr(t.data?.error || T("Could not change the design now. Please try again.", "Design अभी नहीं बदल पाया। दोबारा try करें।")); return; }
          base = (await fetchMyCardsStrict().catch(() => [])).find((x) => x.id === savedCard.id) ?? { ...savedCard, site: { ...savedCard.site!, advancedOn: false } as Card["site"] };
        }
        // The design already on the website is only confirmed (nothing redrawn); another one is put on. Either way the choice is recorded.
        const worn = chosen.on ? base : applyLook(base, chosen.look);
        const next = { ...worn, site: { ...worn.site!, designChosenAt: new Date().toISOString() } as Card["site"] } as Card;
        const r = await publishCard(next);
        if (!r.ok) { setErr(r.error); return; }
        setCard(next);
      } else {
        const r = await api<{ ok?: boolean; error?: string }>("/api/card/advanced", { method: "POST", json: { cardId: savedCard.id, accept: "choose", acceptSeed: chosen.seed } });
        if (!r.ok || !r.data.ok) { setErr(r.data?.error || T("Could not change the design now. Please try again.", "Design अभी नहीं बदल पाया। दोबारा try करें।")); return; }
        const fresh = (await fetchMyCardsStrict().catch(() => [])).find((x) => x.id === savedCard.id);
        // The list again: which one is on the website now, and the design it wore until now among its own.
        const all = await designsOf(savedCard.id);
        if (fresh) setCard(fresh);
        if (all.length) setDesigns(all);
      }
      setPick(""); setMsg(T("Done. This design is final on your website. You can still change it here any time.", "हो गया। यही design आपकी website पर final है। यहाँ से कभी भी बदल सकते हैं।"));
    } finally { setBusy(false); }
  }

  /** The six designs as six links on WhatsApp — to the customer, a partner, anyone: each opens that design on any phone (14 days). */
  const [linking, setLinking] = useState(false);
  const [linkErr, setLinkErr] = useState("");
  async function sendLinks() {
    if (!card || !options.length || linking) return;
    setLinking(true); setLinkErr("");
    // WhatsApp opens in a window made NOW (a tap), filled in when the links are ready: a window opened after the wait is taken for a pop-up.
    const win = window.open("", "_blank");
    try {
      // The twelve in their order, so the number a customer answers with is the number on this screen (app/t/[token]/[look]).
      const twelve = (designs ?? []).filter((d) => d.group !== "own");
      const json = {
        card,
        designs: twelve.map((d, i) => ({ name: `Design ${d.n ?? i + 1}`, adv: { spec: d.spec, copy: d.copy, slides: d.slides } })),
        looks: twelve.length ? [] : options.filter((o) => o.look).map((o) => o.look),
      };
      const r = await api<{ token?: string; keys?: string[]; error?: string }>("/api/card/test-links", { method: "POST", json });
      if (!r.ok || !r.data.token) throw new Error(r.data?.error || "x");
      const keys = r.data.keys ?? [];
      const lines = keys.map((k, i) => `Design ${i + 1}: ${window.location.origin}/t/${r.data.token}/${k}`);
      const who = (card.company || card.name || "").trim();
      const text = `${who ? `${who} — ` : ""}${T("website designs", "website के designs")}\n${T("Open each link to see that design, and tell me the number you like:", "हर link खोलकर design देखें, और जो पसंद हो उसका number बताएँ:")}\n\n${lines.join("\n")}`;
      const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
      if (win) win.location.href = url; else window.location.href = url;
    } catch {
      win?.close();
      setLinkErr(T("Could not make the links now. Please try again.", "Links अभी नहीं बन पाए। दोबारा try करें।"));
    } finally { setLinking(false); }
  }

  async function ask() {
    setSent("busy"); setAskErr("");
    const r = await api<{ ok?: boolean; free?: boolean; error?: string }>("/api/site/order", { method: "POST", json: { op: "change", note } }).catch(() => null);
    if (r?.ok && r.data.ok) { setSent(r.data.free ? "free" : "quote"); setNote(""); return; }
    setSent(""); setAskErr(r?.data?.error || T("Could not send it now. Please try again.", "अभी नहीं भेज पाए। दोबारा try करें।"));
  }

  if (pending) return (
    <div className="mx-auto max-w-md space-y-3 px-4 py-24 text-center">
      <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-brand" />
      <p className="text-base font-bold">{T("Your Premium designs are being prepared", "आपके Premium design तैयार हो रहे हैं")}</p>
      <p className="text-sm text-muted">{T("This takes two or three minutes. The page opens by itself; you can also come back later.", "इसमें दो-तीन मिनट लगते हैं। Page अपने-आप खुल जाएगा; बाद में भी आ सकते हैं।")}</p>
    </div>
  );
  if (!card || !designs) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const link = `https://${cardHomeShown(card.username, card.customDomain)}`;
  const box = "space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card";
  const head = (n: number, t: string, s: string) => (
    <div className="flex items-start gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full grad-brand text-sm font-bold text-white">{n}</span>
      <div className="min-w-0"><p className="text-base font-bold leading-tight">{t}</p><p className="text-xs text-muted">{s}</p></div>
    </div>
  );
  const details = [
    [T("Name", "नाम"), card.name], [T("Business", "Business"), card.company], [T("Line", "Line"), card.tagline],
  ].filter(([, v]) => (v ?? "").trim());
  const waText = encodeURIComponent(`${card.company || card.name}\n${link}`);
  return (
    <div className={`mx-auto w-full max-w-2xl space-y-4 px-4 pb-10 pt-5 ${fromEdit === "taste" && tasteOpen ? "[&>*:nth-child(n+3)]:hidden" : ""}`}>
      {/* The two questions opened from the editor show alone (the rest of this screen is under them only after an answer or Skip). */}
      {fromEdit ? (
        <div>
          <Link href="/poster/website/edit" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline">← {T("Back to the editor", "Editor पर वापस")}</Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{fromEdit === "taste" && tasteOpen ? T("Style & tone", "Style और अंदाज़") : T("Change the whole layout", "पूरा layout बदलें")}</h1>
          <p className="mt-1 text-sm text-muted">{fromEdit === "taste" && tasteOpen
            ? T("Tell us the look and the way of speaking you like. Nothing on your website changes here.", "बताइए कैसा रूप और बोलने का कैसा अंदाज़ पसंद है। यहाँ आपकी website पर कुछ नहीं बदलता।")
            : T("The ready designs for your business. Your website changes only when you choose one and confirm.", "आपके business के तैयार designs। Website तभी बदलती है जब आप कोई एक चुनकर पक्का करें।")}</p>
        </div>
      ) : (
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{T("Your website is ready", "आपकी website तैयार है")}</h1>
          <p className="mt-1 text-sm text-muted">{T("Three small steps. You can come back and change any of them later.", "तीन छोटे steps। बाद में कभी भी वापस आकर बदल सकते हैं।")}</p>
        </div>
      )}

      {(tasteOpen ?? !tasteAsked(card.site)) && <TasteCard hi={hi} cardId={savedCard?.id} initial={tasteOf(card.site)} onSaved={tasteSaved} onClose={() => setTasteOpen(false)} />}

      <section className={box}>
        {!showAll && (() => {
          const cur = options.find((o) => o.on) ?? options[0];
          return (
            <>
              {head(1, T("Your website's design", "आपकी website का design"), T("Made for your business and already on your website. Nothing to choose.", "आपके business के लिए बना, और website पर लग चुका है। कुछ चुनना नहीं है।"))}
              {cur && <SiteCheck card={cur.card} hi={hi} staged />}
              <div className="overflow-hidden rounded-2xl border border-border bg-surface2">
                <iframe ref={frame} title={T("Website preview", "Website का preview")} src={`/preview/site?k=${PREVIEW_KEY}&shot=1`} className="h-[30rem] w-full" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-2xl grad-brand py-3 text-sm font-semibold text-white"><ExternalLink className="h-4 w-4" /> {T("Open my website", "Website खोलें")}</a>
                <Link href="/poster/website/edit" className="inline-flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface py-3 text-sm font-semibold"><Pencil className="h-4 w-4" /> {T("Edit", "Edit करें")}</Link>
              </div>
              {options.length > 1 && (
                <button type="button" onClick={() => { setShowAll(true); setPick(""); }} className="w-full text-center text-[13px] font-semibold text-brand-ink underline underline-offset-2">
                  {T(`Change the whole layout — see all ${setSize} designs`, `पूरा layout बदलना है? सभी ${setSize} design देखें`)}
                </button>
              )}
            </>
          );
        })()}
        {showAll && head(1, T("Choose a design", "Design चुनें"), confirmed ? T("Tap a design to see it below. Your website has the ticked one.", "Design दबाएँ, नीचे दिखेगा। आपकी website पर ✓ वाला design है।") : T("Tap a design to see it below, then make one final. Until then this page opens every time.", "Design दबाएँ, नीचे दिखेगा, फिर एक को final करें। तब तक हर बार यही page खुलेगा।"))}
        {!showAll ? null : options.length ? (
          <>
            {/* The numbers belong to the twelve; what the website wears or wore besides them stands in rows of its own. */}
            {([["now", T("On your website now", "अभी website पर")], ["set", T(`${setSize} designs for your work`, `आपके काम के ${setSize} design`)], ["own", T("Your other designs", "आपके बाकी design")]] as const).map(([row, label]) => {
              const rowOpts = options.filter((o) => o.row === row);
              if (!rowOpts.length) return null;
              return (
            <div key={row} className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {rowOpts.map((o) => {
                const sel = chosen?.id === o.id;
                return (
                  <div key={o.id} className={`relative overflow-visible rounded-2xl border-2 text-center ${sel ? "border-brand bg-brand-soft" : "border-border bg-surface"}`}>
                    {o.fits && <span role="img" aria-label={T("Suits your style", "आपकी पसंद जैसा")} title={T("Suits your style", "आपकी पसंद जैसा")} className="absolute -left-1.5 -top-1.5 z-10 grid h-5 w-5 place-items-center rounded-full bg-amber text-[11px] leading-none text-white ring-2 ring-surface">★</span>}
                    {o.on && <span className="absolute -right-1.5 -top-1.5 z-10 grid h-5 w-5 place-items-center rounded-full bg-good text-white ring-2 ring-surface"><Check className="h-3 w-3" strokeWidth={3} /></span>}
                    <button type="button" aria-pressed={sel} onClick={() => { setPick(o.id); setMsg(""); setErr(""); }} className="block w-full px-1.5 pb-1.5 pt-2">
                      {o.swatch && (o.seed ? (
                        <DesignThumb seed={o.seed} hero={o.hero} colours={{ paper: o.swatch.bg, ink: o.swatch.fg, accent: o.swatch.accent, dark: isDark(o.swatch.bg) }} className="mx-auto mb-1.5 w-full max-w-[120px] overflow-hidden rounded-lg border border-border/70" />
                      ) : (
                        <span className="mx-auto mb-1.5 flex h-9 w-full max-w-[96px] items-center justify-center gap-1.5 rounded-lg" style={{ background: o.swatch.bg }}>
                          <span className="text-base leading-none" style={{ color: o.swatch.fg, fontFamily: `"${o.swatch.font}", Georgia, serif` }}>Aa</span>
                          <span className="h-3 w-3 rounded-full" style={{ background: o.swatch.accent }} />
                        </span>
                      ))}
                      <span className="block text-sm font-bold">{o.name}</span>
                      <span className="block min-h-[26px] text-[10px] leading-[13px] text-muted">{o.sub}</span>
                      {o.recommended && <span className="block text-[10px] font-semibold text-brand-ink">{T("Trade match", "आपके काम के लिए")}</span>}
                    </button>
                    {/* The whole website in this design, full size, in a new tab (owner, 14 Nov 2026). */}
                    <button type="button" onClick={() => openFull(o)} aria-label={T(`Open ${o.name} in a new tab`, `${o.name} नए tab में खोलें`)} title={T("Open in a new tab", "नए tab में खोलें")}
                      className="inline-flex w-full items-center justify-center gap-1 border-t border-border/70 py-1.5 text-[11px] font-semibold text-brand-ink">
                      <ExternalLink className="h-3.5 w-3.5" /> {T("Open", "खोलें")}
                    </button>
                  </div>
                );
              })}
            </div>
            </div>
              );
            })}
            {chosen && <SiteCheck card={chosen.card} hi={hi} staged />}
            {/* Right under the tiles: tapping a design only shows it; this button puts it on the website (owner, 14 Nov 2026: "click kar raha hu, select nahi ho raha" — the button was below the preview, out of sight). */}
            <button type="button" onClick={() => void applyDesign()} disabled={busy || !chosen || (chosen.on && confirmed)} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand py-3.5 text-base font-semibold text-white disabled:opacity-60">
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {chosen?.on ? (confirmed ? T("This design is on your website", "यही design आपकी website पर है") : chosen.row === "now" ? T("Keep this design — final", "यही design रखें — final") : T(`Keep ${chosen.name} — final`, `${chosen.name} ही रखें — final`)) : T(`Use ${chosen?.name ?? "this design"}`, `${chosen?.name ?? "यह design"} लगाएँ`)}
            </button>
            <div className="overflow-hidden rounded-2xl border border-border bg-surface2">
              <iframe ref={frame} title={T("Website preview", "Website का preview")} src={`/preview/site?k=${PREVIEW_KEY}&shot=1`} className="h-[30rem] w-full" />
            </div>
            <button type="button" onClick={() => void sendLinks()} disabled={linking} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#25d366] bg-surface py-3 text-sm font-semibold text-[#128c4a] disabled:opacity-60">
              {linking ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} {T(`Send all ${setSize} designs on WhatsApp`, `सभी ${setSize} design WhatsApp पर भेजें`)}
            </button>
            <p className="text-center text-[11px] text-muted">{T("One link for each design. Anyone can open them, for 14 days.", "हर design का एक link। कोई भी खोल सकता है, 14 दिन तक।")}</p>
            {linkErr && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{linkErr}</p>}
            {msg && <p role="status" className="rounded-xl border border-good/40 bg-good/10 px-3 py-2 text-sm font-medium">{msg}</p>}
            {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{err}</p>}
          </>
        ) : <p className="text-sm text-muted">{T("The designs could not be loaded. Please open this page again.", "Designs नहीं खुल पाए। यह page दोबारा खोलें।")}</p>}
      </section>

      <section className={box}>
        {head(2, T("Check your details", "अपनी details देख लें"), T("This is what your website says. Change anything that is not right.", "आपकी website यही बताती है। जो ठीक न हो, बदल दें।"))}
        <dl className="divide-y divide-border text-sm">
          {details.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2"><dt className="shrink-0 text-muted">{k}</dt><dd className="min-w-0 truncate text-right font-medium">{v}</dd></div>)}
        </dl>
        <Link href="/poster/site/next" className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface py-3 text-sm font-semibold"><Pencil className="h-4 w-4" /> {T("Change photos, words or products", "फ़ोटो, शब्द या products बदलें")}</Link>
      </section>

      <section className={box}>
        {head(3, T("Share your website", "अपनी website share करें"), T("Send this link to your customers.", "यह link अपने ग्राहकों को भेजें।"))}
        <p className="truncate rounded-xl bg-surface2 px-3 py-2.5 text-sm font-semibold">{link}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); }} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface py-3 text-sm font-semibold"><Copy className="h-4 w-4" /> {copied ? T("Copied", "Copy हो गया") : T("Copy link", "Link copy करें")}</button>
          <a href={`https://wa.me/?text=${waText}`} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#25d366] py-3 text-sm font-semibold text-white"><Share2 className="h-4 w-4" /> WhatsApp</a>
        </div>
        <Link href="/poster" onClick={() => { try { sessionStorage.setItem("shubhora.choose-seen", "1"); } catch { /* */ } }} className="block text-center text-sm font-semibold text-muted underline underline-offset-2">{T("Done — go to the app", "हो गया — app खोलें")}</Link>
      </section>

      <section className={box}>
        <div className="flex items-start gap-3">
          <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <div className="min-w-0"><p className="text-base font-bold leading-tight">{T("Not happy? Tell us", "पसंद नहीं आई? हमें बताएँ")}</p><p className="text-xs text-muted">{T("Write what you want changed. Our team makes the first change free.", "लिखें क्या बदलना है। पहला बदलाव हमारी team free करती है।")}</p></div>
        </div>
        {sent === "free" || sent === "quote" ? (
          <p role="status" className="rounded-xl border border-good/40 bg-good/10 px-3 py-2 text-sm font-medium">{sent === "free"
            ? T("Sent. Our team will make the change and tell you on WhatsApp.", "भेज दिया। हमारी team बदलाव करके WhatsApp पर बताएगी।")
            : T("Sent. Your free change is already used, so our team will tell you the charge for this one first.", "भेज दिया। Free बदलाव पहले हो चुका है, इसलिए team पहले इसका charge बताएगी।")}</p>
        ) : (
          <>
            <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 600))} rows={3} placeholder={T("e.g. I want a darker colour and my shop photo on top", "जैसे: रंग गहरा चाहिए और ऊपर मेरी दुकान की फ़ोटो")} className="w-full rounded-2xl border border-border bg-surface px-3 py-2.5 text-sm" />
            <button type="button" onClick={() => void ask()} disabled={sent === "busy" || note.trim().length < 5} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-brand/50 bg-brand-soft py-3 text-sm font-semibold text-brand-ink disabled:opacity-60">{sent === "busy" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Send to the team", "Team को भेजें")}</button>
            {askErr && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{askErr}</p>}
          </>
        )}
      </section>
    </div>
  );
}
