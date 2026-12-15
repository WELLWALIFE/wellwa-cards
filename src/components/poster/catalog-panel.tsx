"use client";
// The Products / Services panel of Website edit (owner, 16 Dec 2026: the next part after Header and Banner — "ek hi jagah, bina
// training ke"). Part 1: ONE panel with numbered steps and the same guide, holding what was spread over three screens — the
// section's design, the products (the Products screen itself, shown inside), the services lists and the order buttons. Nothing
// about how a website is drawn changes here: every control is the one that existed, in one place.
import { useState, type ReactNode } from "react";
import { StepShell } from "@/components/poster/banner-panel";
import { CATALOG_LIMITS, type SiteCatalog } from "@/lib/site-catalog";

const GROUP = "block rounded-xl border border-border bg-surface2/70 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]";
const CAP = "flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink before:h-3.5 before:w-1 before:shrink-0 before:rounded-full before:bg-brand before:content-['']";
const FIELD = "mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";
const HINT = "mt-1 block text-[11.5px] text-muted";

export type CatalogPanelProps = {
  hi: boolean;
  /** The trade's own word for what is sold ("Sarees", "Courses"), "" = Products. */ word: string;
  products: number; services: number;
  /** Step bodies, built by the editor from its own controls. */
  /** The section's heading (the title of the list it is drawn from); undefined = there is no such list yet. */
  heading?: string; onHeading?: (v: string) => void;
  /** The small label and the line (site.catalog) — only where the website draws them (a Premium design made of sections). */
  catalog?: SiteCatalog | null; onCatalog?: (c: SiteCatalog | null) => void; autoKicker?: string;
  designSlot: ReactNode; itemsSlot: ReactNode; servicesSlot: ReactNode; buttonsSlot: ReactNode;
  phoneView: boolean; onPhoneView: (phone: boolean) => void;
  /** The page has changes not saved yet. */ unsaved: boolean;
  /** The Products screen inside has typing not saved yet. */ itemsDirty: boolean;
  /** A step was opened in the guide: the window goes to the products / services section. */ onStep?: () => void;
};

export function CatalogPanel(p: CatalogPanelProps) {
  const T = (en: string, hin: string) => (p.hi ? hin : en);
  const W = p.word || T("Products", "Products");
  const steps = [
    { k: "design", name: T("Heading & design", "Heading और design"), sub: T("The section's name, a line under it, and how it looks", "हिस्से का नाम, उसके नीचे की line, और रूप") },
    { k: "items", name: `${W}${p.products ? ` · ${p.products}` : ""}`, sub: T("Add one, change a price, put a photo, hide or remove", "जोड़ें, दाम बदलें, photo लगाएँ, छिपाएँ या हटाएँ") },
    { k: "services", name: `${T("Services", "Services")}${p.services ? ` · ${p.services}` : ""}`, sub: T("The list of what you do, with a line for each", "आप क्या करते हैं उसकी सूची, हर एक की एक line") },
    { k: "buttons", name: T("Order buttons", "Order के बटन"), sub: T("A WhatsApp / Order button on each one, or none", "हर एक पर WhatsApp / Order का बटन, या कोई नहीं") },
  ];
  const c = p.catalog ?? {};
  const putCat = (patch: Partial<SiteCatalog>) => { const next = { ...c, ...patch }; (Object.keys(next) as (keyof SiteCatalog)[]).forEach((k) => { if (!next[k]) delete next[k]; }); p.onCatalog?.(Object.keys(next).length ? next : null); };
  // The heading is typed into a draft of its own: the stored one is tidied on every key (spaces joined, ends trimmed), and a field
  // fed straight from it would swallow the space between two words.
  const [hd, setHd] = useState<string | null>(null);
  const design = (
    <div className="space-y-3">
      {p.onHeading && p.heading !== undefined && (
        <label className={GROUP}><span className={CAP}>{T("Heading of this section", "इस हिस्से की heading")}</span>
          <input className={FIELD} maxLength={60} value={hd ?? p.heading} placeholder={T("Our products", "हमारे products")} onChange={(e) => { setHd(e.target.value); p.onHeading!(e.target.value); }} onBlur={() => setHd(null)} />
          <span className={HINT}>{T("The big name over your products or services. 2–4 words read best.", "आपके products या services के ऊपर का बड़ा नाम। 2–4 शब्द सबसे अच्छे।")}</span>
        </label>
      )}
      {p.onCatalog && (<>
        <label className={GROUP}><span className={CAP}>{T("Small label on top", "ऊपर का छोटा label")}</span>
          <input className={FIELD} maxLength={CATALOG_LIMITS.kicker} value={c.kicker ?? ""} placeholder={p.autoKicker} onChange={(e) => putCat({ kicker: e.target.value })} />
          <span className={HINT}>{T("One or two words over the heading. Empty = the website writes its own.", "Heading के ऊपर एक-दो शब्द। खाली = website खुद लिखती है।")}</span>
        </label>
        <label className={GROUP}><span className={CAP}>{T("Line under the heading", "Heading के नीचे की line")}</span>
          <textarea className={FIELD} rows={2} maxLength={CATALOG_LIMITS.line} value={c.line ?? ""} placeholder={T("e.g. Hand-picked pieces, new every week", "जैसे: चुने हुए pieces, हर हफ़्ते नए")} onChange={(e) => putCat({ line: e.target.value })} />
          <span className={HINT}>{T("Optional. Empty = no line, as now.", "ज़रूरी नहीं। खाली = कोई line नहीं, जैसा अभी है।")}</span>
        </label>
      </>)}
      <div className={GROUP}><p className={CAP}>{T("Design", "Design")}</p><div className="mt-2">{p.designSlot}</div></div>
    </div>
  );
  return (
    <StepShell hi={p.hi} steps={steps} guideKey="cat-guide-done" startGuided={p.products === 0 && p.services === 0} firstOpen="items" keep={KEEP}
      modeLock={p.itemsDirty ? T("Save the product you are typing first (the Save button on top), then switch.", "पहले जो product लिख रहे हैं उसे save करें (ऊपर Save बटन), फिर बदलें।") : undefined}
      onStep={p.onStep} phoneView={p.phoneView} onPhoneView={p.onPhoneView} unsaved={p.unsaved}
      title={T(`${W} & services — what you sell or do`, `${W} और services — आप क्या बेचते या करते हैं`)}
      intro={T("Four short steps: how the section looks, your products, your services, and the order buttons. Every change shows in the preview.", "चार छोटे चरण: हिस्सा कैसा दिखे, आपके products, आपकी services, और order के बटन। हर बदलाव preview में दिखता है।")}
      body={{ design, items: p.itemsSlot, services: p.servicesSlot, buttons: p.buttonsSlot }} />
  );
}
const KEEP = ["items"] as const;
