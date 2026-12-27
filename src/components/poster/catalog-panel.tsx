"use client";
// The Products / Services panel of Website edit (owner, 16 Dec 2026: the next part after Header and Banner — "ek hi jagah, bina
// training ke"). Part 1: ONE panel with numbered steps and the same guide, holding what was spread over three screens — the
// section's design, the products (the Products screen itself, shown inside), the services lists and the order buttons. Nothing
// about how a website is drawn changes here: every control is the one that existed, in one place.
import { useState, type ReactNode } from "react";
import { StepShell } from "@/components/poster/banner-panel";
import { CATALOG_COUNTS, CATALOG_LIMITS, CATALOG_LOOKS, type SiteCatalog } from "@/lib/site-catalog";

const chip = (on: boolean) => `rounded-lg border px-3 py-2 text-[13px] font-semibold transition ${on ? "border-brand bg-brand text-white shadow-sm" : "border-border bg-surface text-ink hover:border-brand/60"}`;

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
  /** The website is a Premium one (prices off, the button's words work on it); `sections` = made of sections (heading, how many, the list page). */
  premium?: boolean; sections?: boolean; hasListPage?: boolean;
  /** The home section is one of the section designs (not a whole-page design): how many it draws and the buttons' words work on it. */ made?: boolean;
  /** A choice for the full list page was made: the window goes to that page. */ onListPage?: () => void;
  designSlot: ReactNode; itemsSlot: ReactNode; servicesSlot: ReactNode; buttonsSlot: ReactNode;
  phoneView: boolean; onPhoneView: (phone: boolean) => void;
  /** The page has changes not saved yet. */ unsaved: boolean;
  /** The Products screen inside has typing not saved yet. */ itemsDirty: boolean;
  /** A step was opened in the guide: the window goes to the products / services section. */ onStep?: () => void;
  /** The step to open first (a tap on a product's button in the window opens "buttons"); "" = the short list of steps. */ openAt?: string;
};

export function CatalogPanel(p: CatalogPanelProps) {
  const T = (en: string, hin: string) => (p.hi ? hin : en);
  const W = p.word || T("Products", "Products");
  const steps = [
    { k: "design", name: T("Heading & design", "Heading और design"), sub: T("The section's name, a line under it, and how it looks", "हिस्से का नाम, उसके नीचे की line, और रूप") },
    // Two steps never share a name (owner, 22 Dec 2026, on a business whose word is "Services": step 2 and step 3 both read "Services").
    { k: "items", name: `${W}${p.products ? ` · ${p.products}` : ""}`, sub: T("Your main list, each with its price and photo: add, change, hide, remove", "आपकी मुख्य सूची, हर एक का दाम और photo: जोड़ें, बदलें, छिपाएँ, हटाएँ") },
    { k: "services", name: `${T("More lists, without prices", "और सूचियाँ, बिना दाम की")}${p.services ? ` · ${p.services}` : ""}`, sub: T("Short lists like “What we do” or “How it works”, one line each", "छोटी सूचियाँ जैसे “हम क्या करते हैं”, हर एक की एक line") },
    ...(p.premium && p.onCatalog ? [{ k: "show", name: T("What shows", "क्या दिखे"), sub: T("Prices on or off, and how many on the Home page", "दाम दिखें या नहीं, और Home पर कितने") }] : []),
    { k: "buttons", name: T("Order buttons", "Order के बटन"), sub: p.made && p.onCatalog ? T("A WhatsApp / Order button on each one, its words, or none", "हर एक पर WhatsApp / Order का बटन, उसके शब्द, या कोई नहीं") : T("A WhatsApp / Order button on each one, or none", "हर एक पर WhatsApp / Order का बटन, या कोई नहीं") },
    ...(p.sections && p.onCatalog && p.hasListPage ? [{ k: "page", name: T("Full list page", "पूरी list का page"), sub: T("Its look, search, sorting and categories", "उसका रूप, खोज, क्रम और categories") }] : []),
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
      {p.onCatalog && p.sections && (<>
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
  const two = (on: boolean, set: (on: boolean) => void, yes: string, no: string) => (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" aria-pressed={on} onClick={() => set(true)} className={chip(on)}>{yes}</button>
      <button type="button" aria-pressed={!on} onClick={() => set(false)} className={chip(!on)}>{no}</button>
    </div>
  );
  const show = (
    <div className="space-y-3">
      <div className={GROUP}><p className={CAP}>{T("Prices", "दाम")}</p>
        {two(c.price !== "off", (on) => putCat({ price: on ? undefined : "off" }), T("Show prices", "दाम दिखाएँ"), T("Hide prices", "दाम छिपाएँ"))}
        <span className={HINT}>{T("Hidden = no price anywhere on the website. Customers ask you for it.", "छिपाने पर website पर कहीं दाम नहीं दिखता। ग्राहक आपसे पूछते हैं।")}</span>
      </div>
      {p.made && p.hasListPage && <div className={GROUP}><p className={CAP}>{T("How many on the Home page", "Home page पर कितने")}</p>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {CATALOG_COUNTS.map((n) => <button key={n} type="button" aria-pressed={c.count === n && !c.auto} onClick={() => putCat({ count: n, auto: undefined })} className={chip(c.count === n && !c.auto)}>{n}</button>)}
          <button type="button" aria-pressed={!c.count || !!c.auto} onClick={() => { if (!c.auto) putCat({ count: undefined }); }} className={chip(!c.count || !!c.auto)}>{T("Auto", "अपने आप")}</button>
        </div>
        <span className={HINT}>{T("Auto = as many as suit the design, up to 9. The rest stay on the full list page.", "अपने आप = design के हिसाब से, 9 तक। बाकी पूरी list वाले page पर रहते हैं।")}</span>
      </div>}
    </div>
  );
  const buttons = (
    <div className="space-y-3">
      {p.made && p.onCatalog && <label className={GROUP}><span className={CAP}>{T("Words on each item's button", "हर item के बटन के शब्द")}</span>
        <input className={FIELD} maxLength={CATALOG_LIMITS.btnLabel} value={c.btnLabel ?? ""} placeholder={T("e.g. Order now", "जैसे: अभी order करें")} onChange={(e) => putCat({ btnLabel: e.target.value })} />
        <span className={HINT}>{T("Empty = the website writes its own (Ask, Order on WhatsApp…). An item with its own button words keeps them.", "खाली = website खुद लिखती है (Ask, Order on WhatsApp…)। जिस item के अपने शब्द हैं, वे बने रहते हैं।")}</span>
      </label>}
      {p.buttonsSlot}
    </div>
  );
  const putPage = (patch: Partial<SiteCatalog>) => { putCat(patch); p.onListPage?.(); };
  const LOOK: Record<(typeof CATALOG_LOOKS)[number], [string, string]> = { cards: ["Photo cards", "Photo cards"], wide: ["Wide cards", "चौड़े cards"], editorial: ["Magazine", "Magazine"], list: ["Simple list", "सीधी list"] };
  const listPage = (
    <div className="space-y-3">
      <div className={GROUP}><p className={CAP}>{T("Look of the list page", "List page का रूप")}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!c.look} onClick={() => putPage({ look: undefined })} className={`${chip(!c.look)} col-span-2`}>{T("As the design (automatic)", "Design के हिसाब से (अपने आप)")}</button>
          {CATALOG_LOOKS.map((k) => <button key={k} type="button" aria-pressed={c.look === k} onClick={() => putPage({ look: k })} className={chip(c.look === k)}>{T(LOOK[k][0], LOOK[k][1])}</button>)}
        </div>
        <span className={HINT}>{T("A pick here shows that page in the preview. A list with no photos stays a simple list.", "यहाँ कुछ चुनते ही preview में वह page दिखता है। बिना photo की list सीधी list ही रहती है।")}</span>
      </div>
      {([["search", T("Search box", "खोज का box")], ["sort", T("Sort by price", "दाम से क्रम")], ["cats", T("Category buttons", "Category के बटन")]] as const).map(([k, name]) => (
        <div key={k} className={GROUP}><p className={CAP}>{name}</p>
          {two(c[k] !== "off", (on) => putPage({ [k]: on ? undefined : "off" }), T("Show", "दिखाएँ"), T("Hide", "छिपाएँ"))}
        </div>
      ))}
      <span className={HINT}>{T("Search comes from 6 items, sorting from 4 prices, categories from 2 — as before.", "खोज 6 items से, क्रम 4 दामों से, categories 2 से आती हैं — पहले जैसा।")}</span>
    </div>
  );
  return (
    <StepShell hi={p.hi} steps={steps} guideKey="cat-guide-done" startGuided={p.products === 0 && p.services === 0} firstOpen={p.openAt ?? ""} keep={KEEP}
      modeLock={p.itemsDirty ? T("Save the product you are typing first (the Save button on top), then switch.", "पहले जो product लिख रहे हैं उसे save करें (ऊपर Save बटन), फिर बदलें।") : undefined}
      onStep={p.onStep} phoneView={p.phoneView} onPhoneView={p.onPhoneView} unsaved={p.unsaved}
      title={T(`${W} & services — what you sell or do`, `${W} और services — आप क्या बेचते या करते हैं`)}
      intro={T("Short steps: how the section looks, your products, your services and the order buttons. Every change shows in the preview.", "छोटे चरण: हिस्सा कैसा दिखे, आपके products, आपकी services, और order के बटन। हर बदलाव preview में दिखता है।")}
      body={{ design, items: p.itemsSlot, services: p.servicesSlot, show, buttons, page: listPage }} />
  );
}
const KEEP = ["items"] as const;
