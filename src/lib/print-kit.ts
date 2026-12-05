// Print from the website (round 7 "Reach": "brochure PDF and QR standee made from the site"): a 2-page A4 brochure and a table
// standee (A5 or A4), both as HTML for the server's HTML → PDF (htmlToPdf in lib/render-page.ts), made from the card's OWN facts —
// name, banner photo, about, the first six products / services with the prices the card gives, contact, a QR to the website.
// Nothing is invented: a product without a price shows no price, a card without a photo has no photo frame.
//
// Pure (no fetch, no env): the route (app/api/site/print-kit) loads the card, makes the QR and renders; the tests read this.
import type { Card, CardBlock } from "@/lib/types";
import { isStepItem, isStepsBlock } from "@/lib/seo";

export type PrintKind = "brochure" | "standee";
export type StandeeSize = "a5" | "a4";

export type PrintItem = { name: string; price: string; mrp: string; desc: string; photo: string };
export type PrintFacts = {
  name: string; tagline: string; about: string; trade: string;
  banner: string; logo: string;
  items: PrintItem[];
  /** "Menu" (food), "Products", "Services" — what the standee says it opens. */
  what: "menu" | "products" | "services" | "website";
  phone: string; whatsapp: string; email: string; address: string; city: string; gstin: string;
  hours: { day: string; time: string }[];
  url: string;
  hindi: boolean;
  theme: string;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
/** A picture the PDF may load: https, or a small raster data: URL. Never SVG art, never http. */
export const printablePic = (u: unknown): string => {
  const v = str(u);
  if (/^https:\/\//i.test(v) && !/\.svg(\?|#|$)/i.test(v) && !v.includes("/api/monogram/")) return v;
  if (/^data:image\/(png|jpe?g|webp);base64,/i.test(v) && v.length < 1_500_000) return v;
  return "";
};
const blocksOf = (card: Card): CardBlock[] => (Array.isArray(card.pages) ? card.pages : []).filter((p) => p && !p.hidden).flatMap((p) => (Array.isArray(p.blocks) ? p.blocks : [])).filter(Boolean);
const FOOD = /sweet|restaurant|cafe|café|bakery|dhaba|food|kitchen|caterer|catering|tiffin|mithai|hotel|dining/i;

export function printFacts(card: Card, url: string): PrintFacts {
  const blocks = blocksOf(card);
  const links = (Array.isArray(card.links) ? card.links : []).filter((l) => l && str(l.value));
  const link = (t: string) => str(links.find((l) => l.type === t)?.value);
  const items: PrintItem[] = [];
  for (const b of blocks) {
    if (b.kind !== "product" || !Array.isArray(b.items)) continue;
    for (const p of b.items) if (p && str(p.name) && !p.sample) items.push({ name: str(p.name), price: str(p.price), mrp: str(p.mrp), desc: str(p.desc), photo: printablePic(p.images?.[0] ?? p.imageUrl) });
  }
  for (const b of blocks) {
    if (b.kind !== "services" || !Array.isArray(b.items) || isStepsBlock(b.title)) continue;
    for (const s of b.items) if (s && str(s.name) && !isStepItem(s.name)) items.push({ name: str(s.name), price: "", mrp: "", desc: str(s.desc), photo: printablePic(s.imageUrl) });
  }
  const seen = new Set<string>();
  const top = items.filter((i) => { const k = i.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
  const hasProducts = blocks.some((b) => b.kind === "product" && Array.isArray(b.items) && b.items.length);
  const hasServices = blocks.some((b) => b.kind === "services" && Array.isArray(b.items) && b.items.length);
  const tradeWords = [card.seo?.categoryKey, card.seo?.category, card.jobTitle].map(str).join(" ");
  const what: PrintFacts["what"] = FOOD.test(tradeWords) && hasProducts ? "menu" : hasProducts ? "products" : hasServices ? "services" : "website";
  const loc = blocks.find((b) => b.kind === "location") as Extract<CardBlock, { kind: "location" }> | undefined;
  const hoursB = blocks.find((b) => b.kind === "hours") as Extract<CardBlock, { kind: "hours" }> | undefined;
  const photos = [card.site?.hero?.imageUrl, card.coverUrl, ...items.map((i) => i.photo)].map(printablePic).filter(Boolean);
  const about = str(card.about) || str((blocks.find((b) => b.kind === "about") as { body?: string } | undefined)?.body);
  return {
    name: str(card.company) || str(card.name),
    tagline: str(card.tagline),
    about: about.length > 700 ? `${about.slice(0, 700).replace(/\s+\S*$/, "")}…` : about,
    trade: str(card.seo?.category) || str(card.jobTitle),
    banner: photos[0] ?? "",
    logo: printablePic(card.site?.logoUrl) || (card.avatarShape === "square" ? printablePic(card.avatarUrl) : ""),
    items: top,
    what,
    phone: link("phone"), whatsapp: link("whatsapp"), email: link("email"),
    address: str(loc?.address), city: str(card.seo?.city), gstin: str(card.gstin).toUpperCase(),
    hours: (Array.isArray(hoursB?.rows) ? hoursB!.rows : []).filter((r) => r && (str(r.day) || str(r.time))).slice(0, 7).map((r) => ({ day: str(r.day), time: str(r.time) })),
    url,
    hindi: card.language === "hi",
    theme: /^#[0-9a-f]{6}$/i.test(str(card.themeColor)) ? str(card.themeColor) : "#1f2a44",
  };
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const shownUrl = (u: string) => u.replace(/^https?:\/\//, "").replace(/\/$/, "");
const fmtPhone = (v: string) => { const d = v.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""); return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : v; };

/** Fonts the PDF draws with: the same Noto faces as the CRM quotation PDF (lib/crm-pro3.ts), Latin and Devanagari. */
const FONT_STACK = `"Noto Sans", "Noto Sans Devanagari", Arial, sans-serif`;
const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap');`;

function contactRows(f: PrintFacts): string[] {
  const L = f.hindi;
  return [
    f.phone && `<li><b>${L ? "फ़ोन" : "Phone"}</b> ${esc(fmtPhone(f.phone))}</li>`,
    f.whatsapp && f.whatsapp.replace(/\D/g, "").slice(-10) !== f.phone.replace(/\D/g, "").slice(-10) && `<li><b>WhatsApp</b> ${esc(fmtPhone(f.whatsapp))}</li>`,
    f.email && `<li><b>${L ? "ईमेल" : "Email"}</b> ${esc(f.email)}</li>`,
    f.address && `<li><b>${L ? "पता" : "Address"}</b> ${esc(f.address)}</li>`,
    !f.address && f.city && `<li><b>${L ? "शहर" : "City"}</b> ${esc(f.city)}</li>`,
    `<li><b>${L ? "वेबसाइट" : "Website"}</b> ${esc(shownUrl(f.url))}</li>`,
    f.gstin && `<li><b>GSTIN</b> ${esc(f.gstin)}</li>`,
  ].filter((x): x is string => !!x);
}

/** Two A4 pages: (1) banner, name, tagline, about, contact; (2) the first six products / services, timings, the QR. */
export function brochureHtml(f: PrintFacts, qr: string): string {
  const L = f.hindi;
  const t = esc(f.theme);
  const items = f.items.map((i) => `
      <div class="it">${i.photo ? `<img src="${esc(i.photo)}" alt="">` : ""}
        <div><h3>${esc(i.name)}</h3>${i.price ? `<p class="pr">${esc(i.price)}${i.mrp && i.mrp !== i.price ? ` <s>${esc(i.mrp)}</s>` : ""}</p>` : ""}${i.desc ? `<p class="ds">${esc(i.desc.slice(0, 140))}</p>` : ""}</div>
      </div>`).join("");
  const itemsHead = f.what === "menu" ? (L ? "हमारा मेनू" : "Our menu") : f.what === "services" ? (L ? "हमारी सेवाएँ" : "Our services") : (L ? "हमारे उत्पाद" : "Our products");
  const hours = f.hours.length ? `<h2>${L ? "समय" : "Timings"}</h2><table class="hr">${f.hours.map((r) => `<tr><td>${esc(r.day)}</td><td>${esc(r.time)}</td></tr>`).join("")}</table>` : "";
  return `<!DOCTYPE html><html lang="${L ? "hi" : "en"}"><head><meta charset="utf-8"><title>${esc(f.name)}</title><style>
${FONT_IMPORT}
@page{size:A4;margin:0}
*{box-sizing:border-box}body{margin:0;font-family:${FONT_STACK};color:#1d2433;font-size:12.5pt;line-height:1.5}
.pg{width:210mm;height:296mm;padding:16mm 16mm 14mm;position:relative;overflow:hidden;page-break-after:always}
.pg:last-child{page-break-after:auto}
.band{height:6mm;background:${t};margin:-16mm -16mm 10mm}
.ban{width:100%;height:92mm;object-fit:cover;border-radius:4mm;display:block}
.hd{display:flex;align-items:center;gap:5mm;margin-top:8mm}.hd img{height:18mm;width:auto;max-width:40mm;object-fit:contain}
h1{font-size:28pt;line-height:1.15;margin:0;color:${t}}.tg{font-size:14pt;margin:2mm 0 0;color:#46506a}
.tr{font-size:10.5pt;letter-spacing:.06em;text-transform:uppercase;color:#6a7286;margin:0}
.ab{margin-top:7mm;white-space:pre-line}
h2{font-size:15pt;margin:8mm 0 3mm;color:${t}}
ul.ct{list-style:none;margin:0;padding:0}ul.ct li{margin:1.2mm 0}ul.ct b{display:inline-block;min-width:26mm;color:#46506a;font-weight:600}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:5mm}
.it{display:flex;gap:4mm;border:1px solid #e3e6f2;border-radius:3mm;padding:3.5mm;break-inside:avoid}
.it img{width:26mm;height:26mm;object-fit:cover;border-radius:2mm;flex:none}
.it h3{font-size:12.5pt;margin:0;line-height:1.3}.pr{margin:1mm 0 0;font-weight:700;color:${t}}.pr s{color:#8a90a2;font-weight:400}
.ds{margin:1mm 0 0;font-size:10.5pt;color:#46506a}
table.hr{border-collapse:collapse}table.hr td{padding:.8mm 6mm .8mm 0}
.qr{position:absolute;left:16mm;right:16mm;bottom:14mm;display:flex;align-items:center;gap:6mm;border-top:1px solid #e3e6f2;padding-top:6mm}
.qr img{width:34mm;height:34mm}.qr p{margin:0}.qr .u{font-weight:700;font-size:13pt;color:${t}}
</style></head><body>
<section class="pg"><div class="band"></div>
${f.banner ? `<img class="ban" src="${esc(f.banner)}" alt="">` : ""}
<div class="hd">${f.logo ? `<img src="${esc(f.logo)}" alt="">` : ""}<div>${f.trade ? `<p class="tr">${esc(f.trade)}</p>` : ""}<h1>${esc(f.name)}</h1>${f.tagline ? `<p class="tg">${esc(f.tagline)}</p>` : ""}</div></div>
${f.about ? `<p class="ab">${esc(f.about)}</p>` : ""}
<h2>${L ? "संपर्क" : "Contact"}</h2><ul class="ct">${contactRows(f).join("")}</ul>
</section>
<section class="pg"><div class="band"></div>
${f.items.length ? `<h2 style="margin-top:0">${itemsHead}</h2><div class="grid">${items}</div>` : ""}
${hours}
<div class="qr"><img src="${esc(qr)}" alt=""><div><p>${L ? "पूरी जानकारी और नए दाम हमारी वेबसाइट पर — फ़ोन के कैमरे से स्कैन करें" : "Everything, with the latest prices, on our website — scan with your phone camera"}</p><p class="u">${esc(shownUrl(f.url))}</p></div></div>
</section>
</body></html>`;
}

/** One page to stand on a table or counter: "Scan to see our menu", a big QR, the logo / name, the WhatsApp number. */
export function standeeHtml(f: PrintFacts, qr: string, size: StandeeSize = "a5"): string {
  const L = f.hindi;
  const t = esc(f.theme);
  const head = {
    menu: L ? "हमारा मेनू देखने के लिए स्कैन करें" : "Scan to see our menu",
    products: L ? "हमारे उत्पाद देखने के लिए स्कैन करें" : "Scan to see our products",
    services: L ? "हमारी सेवाएँ देखने के लिए स्कैन करें" : "Scan to see our services",
    website: L ? "हमारी वेबसाइट देखने के लिए स्कैन करें" : "Scan to see our website",
  }[f.what];
  const wa = f.whatsapp || f.phone;
  const [w, h] = size === "a4" ? [210, 297] : [148, 210];
  const k = size === "a4" ? 1.4 : 1;   // everything grows with the sheet
  return `<!DOCTYPE html><html lang="${L ? "hi" : "en"}"><head><meta charset="utf-8"><title>${esc(f.name)}</title><style>
${FONT_IMPORT}
@page{size:${size.toUpperCase()};margin:0}
*{box-sizing:border-box}body{margin:0;font-family:${FONT_STACK};color:#1d2433}
.pg{width:${w}mm;height:${h - 1}mm;padding:${10 * k}mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;border:${3 * k}mm solid ${t}}
.lg{height:${18 * k}mm;width:auto;max-width:70%;object-fit:contain}
h1{font-size:${22 * k}pt;line-height:1.15;margin:${2 * k}mm 0 0;color:${t}}
.tg{font-size:${11 * k}pt;margin:${1.5 * k}mm 0 0;color:#46506a}
h2{font-size:${17 * k}pt;line-height:1.25;margin:0}
.qr{width:${88 * k}mm;height:${88 * k}mm}
.u{font-size:${11 * k}pt;margin:${1 * k}mm 0 0;color:#46506a}
.wa{display:inline-block;font-size:${14 * k}pt;font-weight:700;padding:${2.5 * k}mm ${6 * k}mm;border-radius:99px;background:#1a8f4c;color:#fff}
</style></head><body><section class="pg">
<div>${f.logo ? `<img class="lg" src="${esc(f.logo)}" alt="">` : ""}<h1>${esc(f.name)}</h1>${f.tagline ? `<p class="tg">${esc(f.tagline.slice(0, 90))}</p>` : ""}</div>
<h2>${head}</h2>
<div><img class="qr" src="${esc(qr)}" alt=""><p class="u">${esc(shownUrl(f.url))}</p></div>
${wa ? `<div class="wa">WhatsApp ${esc(fmtPhone(wa))}</div>` : "<div></div>"}
</section></body></html>`;
}
