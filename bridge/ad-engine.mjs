// Ad Builder engine: template-based product ads rendered with sharp + ffmpeg.
// No AI video — only a short AI script (optional) and Gemini TTS. ₹~1/video.
//
// job.input = { product, headline?, offer, features[], phone, lang (hi|hinglish|en),
//   template, music, formats ["reel","square","wide"], photos [urls], logoUrl?,
//   brandName, voiceStyle, script? (4-5 lines) }
// Output: input.outputs = { reel, square, wide } public URLs; output_url = first.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { FPS, SAFE, INTERMEDIATE, DELIVERY_V, DELIVERY_A, MASTER_AF, DUCK, MUSIC_VOL, MUSIC_SOLO } from "./caption-engine.mjs";
import { calm, joinClips, xfadeGraph } from "./reel-join.mjs";

export const DEV = "Noto Sans Devanagari, Noto Sans Gujarati, Noto Sans Gurmukhi, Noto Sans Bengali, Noto Sans Tamil, Noto Sans Telugu, Noto Sans Kannada, Noto Sans Malayalam, Noto Sans Oriya, Liberation Sans, DejaVu Sans, sans-serif"; // every Indic script we ship (fontconfig picks the face that has the glyphs)
const LAT = "Liberation Sans, DejaVu Sans, Arial, sans-serif";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hasDev = (s) => /[\u0900-\u0D7F]/.test(String(s ?? "")); // any Indic block, not just Devanagari
/** Font stack for a string: the nine-face Indic stack when it contains an Indic script, else Latin. */
export const fam = (s) => (hasDev(s) ? DEV : LAT);
export const CTA_LABELS = { en: "Call / WhatsApp now", hi: "अभी Call / WhatsApp करें", hinglish: "Abhi Call / WhatsApp karein", mr: "आत्ताच Call / WhatsApp करा", gu: "હમણાં જ Call / WhatsApp કરો", pa: "ਹੁਣੇ Call / WhatsApp ਕਰੋ", bn: "এখনই Call / WhatsApp করুন", ta: "இப்போதே Call / WhatsApp செய்யுங்கள்", te: "ఇప్పుడే Call / WhatsApp చేయండి", kn: "ಈಗಲೇ Call / WhatsApp ಮಾಡಿ", ml: "ഇപ്പോൾ തന്നെ Call / WhatsApp ചെയ്യൂ", or: "ଏବେ Call / WhatsApp କରନ୍ତୁ" };

export const FORMATS = { reel: { w: 1080, h: 1920 }, square: { w: 1080, h: 1080 }, wide: { w: 1920, h: 1080 } };  // full HD like the big studios

// Six looks. Each: palette + decoration + motion feel.
export const TEMPLATES = {
  bold:    { name: "Bold",     bg: ["#0f172a", "#1e3a8a"], accent: "#fbbf24", text: "#ffffff", sub: "#cbd5e1", deco: "circles", zoom: "in" },
  clean:   { name: "Clean",    bg: ["#ffffff", "#e0f2fe"], accent: "#0e9e90", text: "#0b1220", sub: "#475569", deco: "dots",    zoom: "out" },
  festive: { name: "Festive",  bg: ["#7c2d12", "#b45309"], accent: "#fde68a", text: "#fff7ed", sub: "#fed7aa", deco: "sparks",  zoom: "in" },
  offer:   { name: "Offer",    bg: ["#b91c1c", "#f59e0b"], accent: "#ffffff", text: "#ffffff", sub: "#fef3c7", deco: "burst",   zoom: "pan" },
  trust:   { name: "Trust",    bg: ["#082f49", "#0e7490"], accent: "#67e8f9", text: "#ffffff", sub: "#bae6fd", deco: "lines",   zoom: "out" },
  fresh:   { name: "Fresh",    bg: ["#064e3b", "#0e9e90"], accent: "#a7f3d0", text: "#ffffff", sub: "#d1fae5", deco: "waves",   zoom: "in" },
};

function deco(kind, W, H, color, seed = 7) {
  let x = seed; const rnd = () => ((x = (x * 48271) % 2147483647) / 2147483647);
  let out = "";
  if (kind === "circles" || kind === "dots") for (let i = 0; i < 16; i++) { const r = kind === "dots" ? 4 + rnd() * 10 : 30 + rnd() * 140; out += `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * H).toFixed(0)}" r="${r.toFixed(0)}" fill="${color}" opacity="${(0.05 + rnd() * 0.1).toFixed(2)}"/>`; }
  if (kind === "sparks") for (let i = 0; i < 40; i++) { const cx = rnd() * W, cy = rnd() * H, r = 2 + rnd() * 5; out += `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${r.toFixed(1)}" fill="${color}" opacity="${(0.3 + rnd() * 0.6).toFixed(2)}"/>`; }
  if (kind === "burst") for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; out += `<line x1="${W / 2}" y1="${H / 2}" x2="${(W / 2 + Math.cos(a) * W).toFixed(0)}" y2="${(H / 2 + Math.sin(a) * W).toFixed(0)}" stroke="${color}" stroke-opacity="0.08" stroke-width="${W / 30}"/>`; }
  if (kind === "lines") for (let i = 0; i < 12; i++) { const y = rnd() * H; out += `<line x1="0" y1="${y.toFixed(0)}" x2="${W}" y2="${(y + (rnd() - 0.5) * 300).toFixed(0)}" stroke="${color}" stroke-opacity="0.08" stroke-width="2"/>`; }
  if (kind === "waves") for (let i = 0; i < 5; i++) { const y = H * 0.55 + i * 60; out += `<path d="M0 ${y} Q ${W / 4} ${y - 40} ${W / 2} ${y} T ${W} ${y} V ${H} H0 Z" fill="${color}" opacity="0.06"/>`; }
  return out;
}

function wrap(text, max) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean); const lines = []; let cur = "";
  for (const w of words) { if ((cur + " " + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  if (cur) lines.push(cur); return lines;
}
/**
 * Fit text into at most `maxLines` lines WITHOUT deleting any of it: put more
 * characters on a line and shrink the type by the same factor until it fits.
 * This used to be `lines.slice(0, 4)`, which quietly cut a long offer or CTA
 * off mid-sentence — a truthfulness problem, not just a layout one.
 */
function fit(text, max, size, maxLines = 4) {
  let n = max, s = size, lines = wrap(text, n);
  for (let i = 0; i < 10 && lines.length > maxLines; i++) {
    const k = Math.min(1.3, lines.length / maxLines);
    n = Math.max(n + 1, Math.round(n * k));
    s = Math.max(Math.round(size * 0.5), Math.round(s / k));
    lines = wrap(text, n);
  }
  return { lines, size: s };
}
/** Stable per-job seed: two shops never get the same decoration scatter. */
const seedOf = (s) => { let x = 2166136261; for (const ch of String(s ?? "wellwa")) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619); } return ((x >>> 0) % 2147483646) + 1; };
function textBlock(lines, x, y, size, opts = {}) {
  const { fill = "#fff", weight = 800, anchor = "start", lh = 1.18, family } = opts;
  return lines.map((l, i) => `<text x="${x}" y="${(y + i * size * lh).toFixed(0)}" text-anchor="${anchor}" font-family="${family || fam(l)}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(l)}</text>`).join("");
}

/** True when a logo's visible pixels are mostly pale (white letters made for a dark background). */
export async function logoIsLight(buf) {
  try {
    const { data, info } = await sharp(buf).ensureAlpha().resize(96, 96, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
    let light = 0, n = 0;
    for (let i = 0; i < data.length; i += info.channels) { if (data[i + 3] < 128) continue; if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] > 205) light++; n++; }
    // a logo with no clear pixels is its own plate (a photo-like square): it shows on anything. Otherwise: pale when a
    // good part of what is drawn is near-white (white letters beside a coloured mark, like a two-wheeler brand logo)
    return n > 0 && n < (data.length / info.channels) * 0.95 && light / n > 0.35;
  } catch { return false; }
}

async function fitPhoto(buf, w, h) {
  return sharp(buf).resize(w, h, { fit: "inside", withoutEnlargement: false }).png().toBuffer();
}
async function circlePhoto(buf, d) {
  const mask = Buffer.from(`<svg width="${d}" height="${d}"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}" fill="#fff"/></svg>`);
  return sharp(buf).resize(d, d, { fit: "cover" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}

/** One scene card. kind: hook | product | features | offer | cta */
export async function renderScene(file, { kind, fmt, tpl, inp, photo, logo, caption, seed }) {
  const { w: W, h: H } = FORMATS[fmt]; const T = TEMPLATES[tpl] ?? TEMPLATES.bold;
  // Per-job scatter. With the old fixed seed = 7 every customer's every card
  // carried the identical decoration.
  const dseed = Number(seed) || seedOf(inp.__jobId ?? inp.jobId ?? `${inp.brandName ?? ""}|${inp.product ?? ""}`);
  const sq = W === H, tall = H >= W, wide = W > H;
  const pad = Math.round(W * 0.08);
  const k = sq ? 0.78 : 1;                       // square: same layout as tall, smaller type
  const base = (s) => Math.round((tall ? W : H) * s * k);
  const wrapN = (n) => (sq ? Math.round(n * 0.85) : n);
  let body = "", imgs = [];
  const brand = String(inp.brandName || "").slice(0, 60);
  const phone = String(inp.phone || "");

  if (kind === "hook") {
    const { lines, size: hs } = fit(inp.headline || inp.product, wrapN(tall ? 14 : 22), base(tall ? 0.115 : 0.12), 4);
    body += textBlock(lines, W / 2, tall ? H * 0.42 : H * 0.42, hs, { fill: T.text, anchor: "middle", weight: 900 });
    body += `<rect x="${W / 2 - 60}" y="${tall ? H * 0.42 + lines.length * base(0.135) + 10 : H * 0.42 + lines.length * base(0.14) + 10}" width="120" height="6" rx="3" fill="${T.accent}"/>`;
    if (brand) body += `<text x="${W / 2}" y="${H * 0.14}" text-anchor="middle" font-family="${fam(brand)}" font-size="${Math.min(base(0.045), Math.floor((W * 0.9 - brand.length * 4) / (brand.length * 0.74)))}" font-weight="700" letter-spacing="4" fill="${T.accent}">${esc(brand.toUpperCase())}</text>`;
  }
  if (kind === "product") {
    if (photo) {
      // Tall: photo 0.12–0.50 H, title from 0.57 H. The word-by-word caption band sits at 0.72–0.78 H
      // (SAFE.bottomReel), and a two-line product name that started at 0.66 H ran straight through it.
      const pw = tall ? Math.round(W * (sq ? 0.55 : 0.78)) : Math.round(H * 0.7), ph = tall ? Math.round(H * (sq ? 0.36 : 0.38)) : Math.round(H * 0.7);
      const p = await fitPhoto(photo, pw, ph); const m = await sharp(p).metadata();
      const left = tall ? Math.round((W - m.width) / 2) : Math.round(W * 0.06 + (pw - m.width) / 2), top = tall ? Math.round(H * 0.12 + (ph - m.height) / 2) : Math.round((H - m.height) / 2);
      body += `<rect x="${left - 14}" y="${top - 14}" width="${m.width + 28}" height="${m.height + 28}" rx="28" fill="#ffffff" opacity="0.95"/>`;
      imgs.push({ input: p, left, top });
    }
    const { lines, size: ps } = fit(inp.product, wrapN(tall ? 16 : 13), base(tall ? (sq ? 0.085 : 0.075) : 0.075), 2);
    const tx = tall ? W / 2 : W * 0.58, ty = tall ? H * (sq ? 0.58 : 0.57) : H * 0.34;
    body += textBlock(lines, tx, ty, ps, { fill: T.text, anchor: tall ? "middle" : "start", weight: 900 });
    // The first feature under the name — on a tall card only when the name took one line, or it lands in the captions.
    if (inp.features?.[0] && !sq && (!tall || lines.length === 1)) { const f0 = fit(inp.features[0], wrapN(tall ? 26 : 22), base(0.045), 2); body += textBlock(f0.lines, tx, ty + lines.length * base(tall ? 0.1 : 0.09) + base(0.02), f0.size, { fill: T.sub, anchor: tall ? "middle" : "start", weight: 600 }); }
  }
  if ((kind === "features" || kind === "offer") && photo) {
    const pw = Math.round(W * (tall ? 0.34 : 0.22)), ph2 = Math.round(H * (tall ? 0.2 : 0.3));
    const p = await fitPhoto(photo, pw, ph2); const m = await sharp(p).metadata();
    imgs.push({ input: p, left: Math.round(W - m.width - pad * 0.6), top: Math.round(kind === "features" ? H * 0.06 : H * 0.72) });
  }
  if (kind === "features") {
    const feats = (inp.features || []).filter(Boolean).slice(0, 3);
    const y0 = tall ? H * 0.3 : H * 0.28, gap = tall ? base(0.19) : base(0.2);
    body += `<text x="${W / 2}" y="${tall ? H * 0.2 : H * 0.16}" text-anchor="middle" font-family="${fam(inp.product)}" font-size="${base(0.06)}" font-weight="900" fill="${T.accent}">${esc(inp.product)}</text>`;
    feats.forEach((f, i) => {
      const y = y0 + i * gap;
      body += `<circle cx="${pad + 22}" cy="${y - 12}" r="22" fill="${T.accent}"/><text x="${pad + 22}" y="${y - 2}" text-anchor="middle" font-family="${LAT}" font-size="26" font-weight="900" fill="${T.bg[0]}">✓</text>`;
      const ft = fit(f, wrapN(tall ? 22 : 40), base(0.055), 2);
      body += textBlock(ft.lines, pad + 64, y, ft.size, { fill: T.text, weight: 700 });
    });
  }
  if (kind === "offer" && inp.offer) {
    const { lines, size: os } = fit(inp.offer, wrapN(tall ? 14 : 22), base(0.1), 4);
    body += `<rect x="${pad}" y="${H * 0.3}" width="${W - 2 * pad}" height="${H * 0.4}" rx="32" fill="#000" opacity="0.18"/>`;
    body += `<text x="${W / 2}" y="${H * 0.3 + base(0.11)}" text-anchor="middle" font-family="${LAT}" font-size="${base(0.045)}" font-weight="700" letter-spacing="6" fill="${T.accent}">${esc(inp.lang === "en" ? "SPECIAL OFFER" : "ख़ास ऑफ़र")}</text>`;
    body += textBlock(lines, W / 2, H * 0.3 + base(0.24), os, { fill: T.text, anchor: "middle", weight: 900 });
  }
  if (kind === "quote" && inp.testimonial) {
    const tm = inp.testimonial;
    const rating = Math.max(1, Math.min(5, Number(tm.rating) || 5));
    const stars = "★".repeat(rating) + "☆".repeat(5 - rating);
    body += `<text x="${pad}" y="${H * 0.2}" font-family="${LAT}" font-size="${base(0.16)}" font-weight="900" fill="${T.accent}" opacity="0.55">&#8220;</text>`;
    const { lines, size: qs } = fit(String(tm.text || ""), wrapN(tall ? 16 : 26), base(tall ? 0.058 : 0.05), 6);
    body += textBlock(lines, W / 2, H * 0.34, qs, { fill: T.text, anchor: "middle", weight: 700 });
    const afterY = H * 0.34 + lines.length * base(tall ? 0.078 : 0.068) + base(0.07);
    body += `<text x="${W / 2}" y="${afterY}" text-anchor="middle" font-family="${LAT}" font-size="${base(0.06)}" fill="${T.accent}">${stars}</text>`;
    const who = [tm.customer_name, tm.city].filter(Boolean).join(", ");
    if (who) body += `<text x="${W / 2}" y="${afterY + base(0.1)}" text-anchor="middle" font-family="${fam(who)}" font-size="${base(0.045)}" font-weight="700" fill="${T.sub}">${esc(who)}</text>`;
  }
  if (kind === "cta") {
    // A reel with no number, website or closing line: the logo and the name alone, in the middle (owner, 25 Dec 2026).
    const plain = inp.plainEnd === true && !phone && !inp.website && !inp.ctaText;
    if (logo) {
      let l = await fitPhoto(await sharp(logo).trim({ threshold: 12 }).toBuffer().catch(() => logo), Math.round(W * 0.3), Math.round(H * 0.14));
      // white letters on the light Clean card vanished (11 Dec 2026, a reel's closing card): a dark plate behind a pale logo
      if (await logoIsLight(l)) {
        const lm = await sharp(l).metadata(); const pd = Math.round(Math.max(lm.width, lm.height) * 0.12); const pw = lm.width + pd * 2, ph = lm.height + pd * 2;
        l = await sharp(Buffer.from(`<svg width="${pw}" height="${ph}" xmlns="http://www.w3.org/2000/svg"><rect width="${pw}" height="${ph}" rx="${Math.round(ph * 0.18)}" fill="#111" fill-opacity="0.88"/></svg>`)).composite([{ input: l, left: pd, top: pd }]).png().toBuffer();
      }
      const m = await sharp(l).metadata(); imgs.push({ input: l, left: Math.round((W - m.width) / 2), top: Math.round(H * (plain ? 0.36 : 0.14)) });
      // Logo + the name people know, together on the closing card (the no-phone, no-line card below draws its own).
      // A long name is written smaller, never cut ("Wellwa Life India Private Li", 25 Dec 2026).
      const name = String(inp.brandName || "").trim().slice(0, 40); const ns = name.length > 28 ? Math.min(base(0.05), Math.floor((W * 0.9) / (name.length * 0.6))) : base(0.05);
      if (brand && (plain || phone || inp.website || inp.ctaText)) body += textBlock([name], W / 2, H * (plain ? 0.36 : 0.14) + m.height + base(0.07), ns, { fill: T.text, anchor: "middle", weight: 900 });
    }
    else if (brand) {
      // auto-fit: long firm names ("Wellwa Life India Pvt Ltd") wrap to 2 lines and shrink so they never run off the card
      const bl = fit(String(inp.brandName || "").trim().slice(0, 40), wrapN(tall ? 16 : 26), base(0.07), 2).lines;
      const longest = Math.max(...bl.map((l) => l.length));
      const bs = Math.min(base(0.07), Math.floor((W * 0.86) / (longest * 0.6)));
      body += textBlock(bl, W / 2, H * (plain ? 0.46 : 0.2), bs, { fill: T.text, anchor: "middle", weight: 900 });
    }
    // The spoken closing line as the card's message (realistic / presenter tiers pass it in)
    if (inp.ctaText) {
      const { lines: cl, size: cs } = fit(String(inp.ctaText), wrapN(tall ? 18 : 30), base(phone || inp.website ? 0.05 : 0.068), 3);
      const y0 = phone || inp.website ? H * 0.72 : H * 0.42;
      body += textBlock(cl, W / 2, y0, cs, { fill: T.text, anchor: "middle", weight: 800 });
    }
    // Phone is optional — only draw the "call now" pill when there's a real number to show;
    // otherwise leave the closing scene as a clean brand card (logo/name + caption strip).
    if (phone) {
      body += `<text x="${W / 2}" y="${H * 0.45}" text-anchor="middle" font-family="${DEV}" font-size="${base(0.06)}" font-weight="700" fill="${T.sub}">${esc(CTA_LABELS[inp.lang] ?? CTA_LABELS.en)}</text>`;
      body += `<rect x="${W / 2 - Math.round(W * 0.36)}" y="${H * 0.5}" width="${Math.round(W * 0.72)}" height="${base(0.13)}" rx="${base(0.065)}" fill="${T.accent}"/>`;
      body += `<text x="${W / 2}" y="${H * 0.5 + base(0.09)}" text-anchor="middle" font-family="${LAT}" font-size="${base(0.065)}" font-weight="900" fill="${T.bg[0]}">${esc(phone)}</text>`;
      if (inp.website) body += `<text x="${W / 2}" y="${H * 0.5 + base(0.2)}" text-anchor="middle" font-family="${LAT}" font-size="${Math.min(base(0.04), Math.floor((W * 0.9) / (String(inp.website).length * 0.62)))}" fill="${T.sub}">${esc(inp.website)}</text>`;
    } else if (inp.website) {
      body += `<rect x="${W / 2 - Math.round(W * 0.36)}" y="${H * 0.5}" width="${Math.round(W * 0.72)}" height="${base(0.13)}" rx="${base(0.065)}" fill="${T.accent}"/>`;
      body += `<text x="${W / 2}" y="${H * 0.5 + base(0.09)}" text-anchor="middle" font-family="${LAT}" font-size="${Math.min(base(0.05), Math.floor((W * 0.66) / (String(inp.website).length * 0.62)))}" font-weight="900" fill="${T.bg[0]}">${esc(inp.website)}</text>`;
    } else if (!inp.ctaText && !plain) {
      // No number and no website (the owner has not added a phone yet): the closing card used to be a small logo on
      // a plain gradient. It still has to say who and what to do — the brand name under the logo and the
      // call-to-action in the accent pill where the number would sit.
      if (logo && brand) {
        const bl = fit(brand, wrapN(tall ? 16 : 26), base(0.06), 2).lines;
        const bs = Math.min(base(0.06), Math.floor((W * 0.86) / (Math.max(...bl.map((l) => l.length)) * 0.6)));
        body += textBlock(bl, W / 2, H * 0.36, bs, { fill: T.text, anchor: "middle", weight: 900 });
      }
      const lbl = CTA_LABELS[inp.lang] ?? CTA_LABELS.en;
      const ls = Math.min(base(0.052), Math.floor((W * 0.64) / ([...lbl.replace(/\p{M}/gu, "")].length * 0.55)));
      body += `<rect x="${W / 2 - Math.round(W * 0.36)}" y="${H * 0.5}" width="${Math.round(W * 0.72)}" height="${base(0.13)}" rx="${base(0.065)}" fill="${T.accent}"/>`;
      body += `<text x="${W / 2}" y="${H * 0.5 + base(0.085)}" text-anchor="middle" font-family="${DEV}" font-size="${ls}" font-weight="900" fill="${T.bg[0]}">${esc(lbl)}</text>`;
    }
  }
  // Caption strip (the spoken line), bottomed on the SAME safe line the rest of the
  // pipeline uses — not flush to the frame. At y = H - ch - pad/2 a 1080x1920 strip
  // sat at 1796-1877, i.e. entirely behind the Instagram Reels username/caption bar
  // (>= 1498) and the WhatsApp Status reply box (>= 1651). This strip is the ONLY
  // subtitle on the video whenever the owner unticks "Word-by-word captions", so
  // being covered means being lost.
  if (caption) {
    const { lines: cl, size: cs } = fit(caption, wrapN(tall ? 30 : 48), base(0.036), 3); const ch = cl.length * cs * 1.3 + 30;
    const inset = tall && !sq ? SAFE.bottomReel(H) : SAFE.bottomStatus(H);
    const yTop = H - ch - inset;
    body += `<rect x="${pad / 2}" y="${yTop}" width="${W - pad}" height="${ch}" rx="18" fill="#000" opacity="0.45"/>`;
    body += textBlock(cl, W / 2, yTop + cs * 1.15, cs, { fill: "#fff", anchor: "middle", weight: 600 });
  }
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="${wide ? 1 : 0}" y2="${wide ? 0 : 1}"><stop offset="0" stop-color="${T.bg[0]}"/><stop offset="1" stop-color="${T.bg[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${deco(T.deco, W, H, T.accent, dseed)}${body}</svg>`;
  let img = sharp(Buffer.from(svg)).png();
  if (imgs.length) { const bg = await img.toBuffer(); img = sharp(bg).composite(imgs).png(); }
  await img.toFile(file);
}

/** Script lines per language when the user gave none. */
export function defaultScript(inp) {
  const f = (inp.features || []).filter(Boolean);
  const L = inp.lang;
  const offerLine = inp.offer ? { en: `${inp.offer}.`, hi: `${inp.offer}।`, hinglish: `${inp.offer}.` }[L] ?? `${inp.offer}.` : "";
  const ctaLine = inp.phone
    ? { en: `Call or WhatsApp ${inp.phone} today!`, hi: `आज ही Call या WhatsApp करें ${inp.phone} पर!`, hinglish: `Aaj hi Call ya WhatsApp karein ${inp.phone} par!` }[L]
    : { en: `Get in touch today!`, hi: `आज ही संपर्क करें!`, hinglish: `Aaj hi contact karein!` }[L];
  if (L === "en") return [inp.headline || `Introducing ${inp.product}.`, `${inp.product} — ${f[0] || "quality you can trust"}.`, f[1] ? `${f[1]}. ${f[2] || ""}`.trim() : `Made for you.`, offerLine, ctaLine].filter(Boolean);
  if (L === "hi") return [inp.headline || `पेश है ${inp.product}।`, `${inp.product} — ${f[0] || "भरोसेमंद क्वालिटी"}।`, f[1] ? `${f[1]}। ${f[2] || ""}`.trim() : `आपके लिए बना।`, offerLine, ctaLine].filter(Boolean);
  return [inp.headline || `Pesh hai ${inp.product}.`, `${inp.product} — ${f[0] || "bharosemand quality"}.`, f[1] ? `${f[1]}. ${f[2] || ""}`.trim() : `Aapke liye bana.`, offerLine, ctaLine].filter(Boolean);
}

/**
 * Render one ad in one format. helpers: { ffmpeg(args), ttsLine(text,wav,voice) }.
 * Returns the output mp4 path.
 */
export async function renderAd(dir, fmt, inp, assets, helpers, voLines, kinds = ["hook", "product", "features", "offer", "cta"]) {
  const { w: W, h: H } = FORMATS[fmt]; const T = TEMPLATES[inp.template] ?? TEMPLATES.bold;
  const files = [];
  for (let i = 0; i < kinds.length; i++) {
    const f = path.join(dir, `${fmt}-${i}.png`);
    const ph = assets.photos?.length ? assets.photos[i % assets.photos.length] : assets.photo;
    if (assets.pro) await renderProScene(f, { topFile: path.join(dir, `${fmt}-${i}-top.png`), kind: kinds[i], fmt, tpl: inp.template, inp, cut: assets.cut, photo: ph, bg: assets.bgs?.length ? assets.bgs[i % assets.bgs.length] : null, logo: assets.logo, line: inp.scenes?.[i]?.caption_text || "" });
    else await renderScene(f, { kind: kinds[i], fmt, tpl: inp.template, inp, photo: ph, logo: assets.logo, caption: voLines[i]?.caption ?? voLines[i]?.text });
    files.push(f);
  }
  const durs = kinds.map((_, i) => Math.max(2.2, (voLines[i]?.sec ?? 0) + 0.5));
  const total = durs.reduce((a, b) => a + b, 0) - 0.3 * (kinds.length - 1);
  // Every still is given ONCE: zoompan makes all of its frames from it. Looped as well, one picture became thousands of full-HD
  // frames waiting in memory and the server stopped the encode at 900 MB (25 Dec 2026).
  const fps = FPS, XF = 0.3, starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0) - XF * i);
  const move = (i, zoom) => {
    const frames = Math.ceil(durs[i] * fps) + 2;
    const z = zoom === "out" ? `if(eq(on,1),1.12,max(zoom-0.0008,1.0))` : zoom === "pan" ? `1.08` : zoom === "near" ? `1+0.1*(1-pow(1-on/${frames},2))` : `min(zoom+0.0008,1.12)`;
    const x = zoom === "pan" ? `(iw-iw/zoom)*on/${frames}` : `iw/2-(iw/zoom/2)`, y = zoom === "near" ? "(ih-ih/zoom)*0.68" : "ih/2-(ih/zoom/2)";
    return `scale=${W * 2}:${H * 2},zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${W}x${H}:fps=${fps}`;
  };
  const args = ["-y", "-loglevel", "error"]; let fc = "", vi = files.length;
  if (assets.pro) {
    // Scene by scene: the picture moves, its words and logo stand still on top; then joined a few at a time (reel-join.mjs).
    const clips = [];
    for (let i = 0; i < files.length; i++) {
      const out = path.join(dir, `${fmt}-${i}.mp4`), d = (durs[i] + 0.05).toFixed(2);
      const fadeIn = i ? "fade=t=in:st=0.15:d=0.4:alpha=1," : ""; // the first scene is the video's cover: its words are there at once
      await helpers.ffmpeg(["-y", "-loglevel", "error", "-i", files[i], "-loop", "1", "-framerate", String(fps), "-t", d, "-i", path.join(dir, `${fmt}-${i}-top.png`), "-filter_complex",
        `[0:v]${move(i, kinds[i] === "product" ? "near" : T.zoom)}[p];[1:v]format=rgba,${fadeIn}setpts=PTS-STARTPTS[t];[p][t]overlay=0:0,format=yuv420p[o]`, "-map", "[o]", "-an", "-t", d, "-r", String(fps), ...INTERMEDIATE, out]);
      clips.push(["-i", out]);
    }
    const joined = await joinClips(helpers.ffmpeg, clips, starts, { fps, xf: XF, size: `${W}:${H}`, codec: INTERMEDIATE, file: (k) => path.join(dir, `${fmt}-join-${k}.mp4`) });
    vi = joined.inputs.length; args.push(...joined.inputs.flatMap(calm)); fc = xfadeGraph(joined.starts, { fps, xf: XF, size: `${W}:${H}`, label: "joined" });
    fc += `[joined]fade=t=out:st=${(total - 0.6).toFixed(2)}:d=0.6[vout];`;
  } else {
    files.forEach((f, i) => { args.push("-i", f); fc += `[${i}:v]${move(i, T.zoom)},format=yuv420p[v${i}];`; });
    let last = "v0";
    for (let i = 1; i < files.length; i++) { fc += `[${last}][v${i}]xfade=transition=${i % 2 ? "fade" : "slideleft"}:duration=${XF}:offset=${starts[i].toFixed(2)}[x${i}];`; last = `x${i}`; }
    fc += `[${last}]fade=t=out:st=${(total - 0.6).toFixed(2)}:d=0.6[vout];`;
  }
  if (assets.voWav) args.push("-i", assets.voWav);
  if (assets.music) args.push("-stream_loop", "-1", "-i", assets.music);
  // Audio is FINISHED here: the caption burn that may follow copies it through
  // untouched, so the duck and the -14 LUFS master have to happen on this pass.
  const mi = vi + (assets.voWav ? 1 : 0);
  const S = "aresample=48000,aformat=channel_layouts=stereo";
  const fadeOut = `afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5`;
  if (assets.voWav && assets.music) fc += `[${vi}:a]${S},apad=whole_dur=${total.toFixed(2)},asplit=2[vo1][vo2];[${mi}:a]${S},volume=${MUSIC_VOL},${fadeOut}[bg];[bg][vo1]${DUCK}[bgd];[vo2][bgd]amix=inputs=2:duration=first:normalize=0,${MASTER_AF}[aout]`;
  else if (assets.voWav) fc += `[${vi}:a]${S},apad=whole_dur=${total.toFixed(2)},${MASTER_AF}[aout]`;
  else if (assets.music) fc += `[${mi}:a]${S},volume=${MUSIC_SOLO},${fadeOut},${MASTER_AF}[aout]`;
  else fc += `anullsrc=r=48000:cl=stereo[aout]`; // digital silence: loudnorm would try to lift it by +70 dB
  const fcFile = path.join(dir, `${fmt}-filter.txt`); fs.writeFileSync(fcFile, fc);
  const out = path.join(dir, `ad-${fmt}.mp4`);
  // One delivery encode per file: when word captions are burnt in afterwards
  // THAT pass is the final one and this concat stays intermediate.
  const deliver = inp.__deliver ?? (inp.captions === "off" || !voLines.some((l) => l?.sec > 0));
  args.push("-filter_complex_script", fcFile, "-map", "[vout]", "-map", "[aout]", "-t", total.toFixed(2), "-r", String(fps), ...(deliver ? DELIVERY_V : INTERMEDIATE), ...DELIVERY_A, out);
  await helpers.ffmpeg(args);
  return out;
}

/* ------------------------------------------------------------------------------------------------
 * PRO LOOK (owner, 27 Oct 2026: "isko profactional video maker banao").
 * The product is cut out of its photo (a plain studio background → transparent, free, no AI) and
 * stood on a real-looking AI background (an empty counter / table in an Indian home — the product is
 * never redrawn by AI, so it stays exactly the owner's). Big type on top, a logo mark in the corner,
 * and a closing card with a big logo, the name and the number. Falls back to the template look.
 * ---------------------------------------------------------------------------------------------- */

export { cutout } from "./photo-cut.mjs"; // a light or a black backdrop → see-through

/** A photo whose backdrop cannot be removed: a card with a white border and round corners, never a bare rectangle. */
export async function photoCard(photo, w, h) {
  const b = Math.max(8, Math.round(w * 0.018)), rx = Math.round(w * 0.045);
  const p = await sharp(photo).rotate().resize(w - b * 2, h - b * 2, { fit: "inside" }).flatten({ background: "#ffffff" }).png().toBuffer(), m = await sharp(p).metadata();
  const box = (x, y, bw, bh, r, fill) => `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="${r}" fill="${fill}"/>`;
  const round = await sharp(p).composite([{ input: Buffer.from(`<svg width="${m.width}" height="${m.height}" xmlns="http://www.w3.org/2000/svg">${box(0, 0, m.width, m.height, rx - b / 2, "#fff")}</svg>`), blend: "dest-in" }]).png().toBuffer();
  return sharp(Buffer.from(`<svg width="${m.width + b * 2}" height="${m.height + b * 2}" xmlns="http://www.w3.org/2000/svg">${box(0, 0, m.width + b * 2, m.height + b * 2, rx, "#fff")}</svg>`)).composite([{ input: round, left: b, top: b }]).png().toBuffer();
}

/** A logo without its empty margins (a wordmark in a big white file became a tiny mark). */
export async function trimLogo(buf) { try { return await sharp(buf).trim({ threshold: 12 }).toBuffer(); } catch { return buf; } }

/** A product standing on the background: soft contact shadow under it. */
async function standOn(bgJpg, product, W, H, { box, bottomY }) {
  const p = await sharp(product).resize(box.w, box.h, { fit: "inside" }).png().toBuffer(); const m = await sharp(p).metadata();
  const left = Math.round((W - m.width) / 2), top = Math.round(bottomY - m.height);
  const sw = Math.round(m.width * 0.9), sh = Math.round(m.width * 0.12);
  const shadow = await sharp(Buffer.from(`<svg width="${sw}" height="${sh}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="${sw / 2}" cy="${sh / 2}" rx="${sw / 2}" ry="${sh / 2}" fill="#000" fill-opacity="0.45"/></svg>`)).blur(12).png().toBuffer();
  return { layers: [{ input: shadow, left: Math.round((W - sw) / 2), top: Math.round(bottomY - sh * 0.55) }, { input: p, left, top }], top };
}

/** One PRO scene (PNG at W×H). kind: hook | product | features | offer | cta. With `topFile` the words and the logo go to their own
 *  see-through picture, so they stand still while the picture under them moves (25 Dec 2026: the zoom cut the logo at the top). */
export async function renderProScene(file, { kind, fmt, tpl, inp, cut, photo, bg, logo, line, topFile }) {
  const { w: W, h: H } = FORMATS[fmt]; const T = TEMPLATES[tpl] ?? TEMPLATES.bold;
  const tall = H >= W; const base = (s) => Math.round((tall ? W : H) * s);
  const brand = String(inp.brandName || "").slice(0, 60); const phone = String(inp.phone || "");
  const product = async (w, h) => cut || (photo ? await photoCard(photo, w, h).catch(() => null) : null);
  // background: the AI room (or the product photo blurred) — cover, never stretched
  let bgBuf = bg ? await sharp(bg).resize(W, H, { fit: "cover" }).toBuffer() : photo ? await sharp(photo).resize(W, H, { fit: "cover" }).blur(30).modulate({ brightness: 0.8 }).toBuffer() : null;
  if (!bgBuf) bgBuf = await sharp(Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.bg[0]}"/><stop offset="1" stop-color="${T.bg[1]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`)).png().toBuffer();
  // Product video closing (owner, 27 Oct 2026: same finish as the cinematic Pro video): the product standing in its room,
  // the gold title on top and the lower-third with logo and number — no white card.
  if (kind === "cta" && inp.__titles) {
    const base0 = await sharp(bgBuf).resize(W, H, { fit: "cover" }).modulate({ brightness: 0.9 }).png().toBuffer();
    const layers0 = [];
    const box0 = { w: Math.round(W * 0.7), h: Math.round(H * 0.37) }, prod0 = await product(box0.w, box0.h); // the product is always there, cut out or as a card
    if (prod0) { const s0 = await standOn(base0, prod0, W, H, { box: box0, bottomY: Math.round(H * (tall && W !== H ? 0.68 : 0.72)) }); layers0.push(...s0.layers); }
    const tPng = topFile || file.replace(/\.png$/, "-titles.png");
    await renderEndTitle(tPng, { W, H, inp, logo });
    if (topFile) { await sharp(base0).composite(layers0).png().toFile(file); return; }
    await sharp(base0).composite([...layers0, { input: tPng, left: 0, top: 0 }]).png().toFile(file);
    return;
  }
  if (kind === "cta") bgBuf = await sharp(bgBuf).blur(18).modulate({ brightness: 0.55 }).toBuffer();
  const layers = [], still = []; let shade = "", svg = ""; // still = what must not move with the picture
  // shade at the top for the words, and at the bottom for the moving captions
  shade += `<defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.62"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><linearGradient id="b" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>`;
  if (kind !== "cta") shade += `<rect width="${W}" height="${Math.round(H * 0.36)}" fill="url(#t)"/><rect y="${Math.round(H * 0.66)}" width="${W}" height="${Math.round(H * 0.34)}" fill="url(#b)"/>`;
  const shadowText = (lines, y, size, weight = 900, fill = "#fff") => lines.map((l, i) => { const yy = (y + i * size * 1.15).toFixed(0); return `<text x="${W / 2}" y="${yy}" text-anchor="middle" font-family="${fam(l)}" font-size="${size}" font-weight="${weight}" fill="#000" fill-opacity="0.35" transform="translate(0,4)">${esc(l)}</text><text x="${W / 2}" y="${yy}" text-anchor="middle" font-family="${fam(l)}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(l)}</text>`; }).join("");
  if (kind !== "cta") {
    // the product, standing in the room
    const boxes = { hook: [0.74, H > W ? 0.36 : 0.3, 0.69], // a square or wide frame has less room under a two-line headline
      product: [0.9, 0.4, 0.7], features: [0.62, 0.3, 0.7], offer: [0.62, 0.3, 0.7] }[kind] ?? [0.66, 0.32, 0.69];
    const box = { w: Math.round(W * boxes[0]), h: Math.round(H * boxes[1]) }, prod = await product(box.w, box.h);
    // Every scene a different FRAMING of the one room (owner, 28 Oct 2026: "teeno image lagbhag ek jaisi"): the hook is the wide hero,
    // the product scene stands big in front of the room's other side, melted, and the camera moves in, the offer/features scene a smaller product low
    // in the frame under a big message. The product is whole in all of them and ends above the moving words (25 Dec 2026: a closer crop
    // put the words on the machine's buttons).
    if (prod) {
      if (kind === "product") bgBuf = await sharp(bgBuf).resize(W, H, { fit: "cover" }).flop().blur(9).toBuffer();
      const s = await standOn(bgBuf, prod, W, H, { box, bottomY: Math.round(H * boxes[2]) });
      layers.push(...s.layers);
    }
    // words on top
    const top = kind === "hook" ? (inp.headline || inp.product) : kind === "offer" && inp.offer ? inp.offer : (line || inp.product);
    const words = fit(top, kind === "hook" ? 14 : 18, base(kind === "hook" ? 0.105 : 0.08), 3), lines = words.lines;
    // The words end above the product, also at the camera's nearest: a three-line headline stood on the machine's tap (25 Dec 2026).
    const prodTop = boxes[2] - boxes[1], nearTop = kind === "product" ? 0.68 - (0.68 - prodTop) * 1.1 : 0.5 - (0.5 - prodTop) * 1.12;
    const size = prod && kind !== "offer" ? Math.min(words.size, Math.floor((H * (nearTop - 0.12) - base(0.045)) / (1 + 1.15 * (lines.length - 1) + 0.25))) : words.size;
    const y0 = Math.round(H * 0.12) + size;
    if (kind === "offer" && inp.offer) {
      const bw = Math.round(W * 0.84), bh = Math.round(lines.length * size * 1.15 + base(0.12));
      svg += `<rect x="${(W - bw) / 2}" y="${Math.round(H * 0.1)}" width="${bw}" height="${bh}" rx="${base(0.04)}" fill="${T.accent}"/>`;
      svg += `<text x="${W / 2}" y="${Math.round(H * 0.1) + base(0.06)}" text-anchor="middle" font-family="${LAT}" font-size="${base(0.035)}" font-weight="800" letter-spacing="6" fill="${T.bg[0]}">${inp.lang === "en" ? "SPECIAL OFFER" : "ख़ास ऑफ़र"}</text>`;
      svg += lines.map((l, i) => `<text x="${W / 2}" y="${(Math.round(H * 0.1) + base(0.06) + size * 1.1 * (i + 1)).toFixed(0)}" text-anchor="middle" font-family="${fam(l)}" font-size="${size}" font-weight="900" fill="${T.bg[0]}">${esc(l)}</text>`).join("");
    } else {
      svg += shadowText(lines, y0, size);
      svg += `<rect x="${W / 2 - 50}" y="${y0 + (lines.length - 1) * size * 1.15 + base(0.035)}" width="100" height="8" rx="4" fill="${T.accent}"/>`;
    }
    // the logo mark (or the name) in the top corner, like a TV channel
    if (logo) {
      const lh = Math.round(H * 0.05), pad = Math.round(lh * 0.25);
      const lg = await sharp(await trimLogo(logo)).resize({ height: lh, width: Math.round(W * 0.34), fit: "inside" }).png().toBuffer(); const m = await sharp(lg).metadata();
      const plate = await sharp(Buffer.from(`<svg width="${m.width + pad * 2}" height="${m.height + pad * 2}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" rx="${Math.round((m.height + pad * 2) * 0.22)}" fill="#fff" fill-opacity="0.94"/></svg>`)).composite([{ input: lg, left: pad, top: pad }]).png().toBuffer();
      still.push({ input: plate, left: Math.round(W * 0.05), top: Math.round(H * 0.035) });
    } else if (brand) svg += `<text x="${Math.round(W * 0.05)}" y="${Math.round(H * 0.06)}" font-family="${fam(brand)}" font-size="${Math.min(base(0.035), Math.floor((W * 0.9) / (brand.length * 0.68)))}" font-weight="800" fill="#fff" letter-spacing="2">${esc(brand)}</text>`;
  } else {
    // closing card: big logo on a white card, the name, the action and the number
    const cw = Math.round(W * 0.8), cx = Math.round((W - cw) / 2);
    const lg = logo ? await sharp(await trimLogo(logo)).resize({ width: Math.round(cw * 0.78), height: Math.round(H * 0.14), fit: "inside" }).png().toBuffer() : null; const lm = lg ? await sharp(lg).metadata() : null;
    // the card's height first, so it can sit a little above the middle of the screen
    const est = base(0.06) + (lm ? lm.height + base(0.05) : 0) + base(logo ? 0.05 : 0.08) + base(0.05) + base(0.045) + base(0.04) + (phone ? base(0.13) : 0) + base(0.06);
    const cy = Math.max(Math.round(H * 0.12), Math.round((H - est) / 2 - H * 0.06));
    let y = cy + base(0.06);
    const inner = [];
    if (lg && lm) { inner.push({ input: lg, left: Math.round((W - lm.width) / 2), top: y }); y += lm.height + base(0.05); }
    const nameSize = Math.min(base(logo ? 0.05 : 0.08), Math.floor((cw * 0.92) / Math.max(1, brand.length * 0.62)));
    const nameY = y + nameSize; y = nameY + base(0.05);
    const label = CTA_LABELS[inp.lang] ?? CTA_LABELS.en;
    const labelY = y + base(0.045); y = labelY + base(0.04);
    const pillY = y, pillH = phone ? base(0.13) : 0; y += pillH + base(0.06);
    const ch = y - cy;
    svg += `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${base(0.05)}" fill="#fff"/>`;
    if (brand) svg += `<text x="${W / 2}" y="${nameY}" text-anchor="middle" font-family="${fam(brand)}" font-size="${nameSize}" font-weight="900" fill="#0b1220">${esc(brand)}</text>`;
    svg += `<text x="${W / 2}" y="${labelY}" text-anchor="middle" font-family="${fam(label)}" font-size="${base(0.045)}" font-weight="700" fill="#475569">${esc(label)}</text>`;
    if (phone) { const pw = Math.round(cw * 0.82); svg += `<rect x="${(W - pw) / 2}" y="${pillY}" width="${pw}" height="${pillH}" rx="${pillH / 2}" fill="#25D366"/><text x="${W / 2}" y="${pillY + pillH * 0.66}" text-anchor="middle" font-family="${LAT}" font-size="${base(0.062)}" font-weight="900" fill="#fff">${esc(phone)}</text>`; }
    layers.push(...inner);
  }
  const sheet = (x) => ({ input: Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${x}</svg>`), left: 0, top: 0 });
  if (topFile) {
    await sharp(bgBuf).composite([sheet(shade), ...layers]).png().toFile(file);
    await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([sheet(svg), ...still]).png().toFile(topFile);
    return;
  }
  // background → shades and words → the product and the logo (the product stands below the words)
  await sharp(bgBuf).composite([sheet(shade + svg), ...layers, ...still]).png().toFile(file);
}

/** The closing titles of a CINEMATIC Pro video (owner, 27 Oct 2026: "Gemini jaisi ad"): no white card — the brand's
 *  name and one line in the top third of the hero shot, and a slim lower-third with the logo, the name and the number.
 *  A transparent W×H PNG laid over the last seconds of the film. */
export async function renderEndTitle(file, { W, H, inp, logo }) {
  const brand = String(inp.brandName || inp.product || "").slice(0, 60);
  const line = String(inp.headline || "").slice(0, 60);
  const phone = String(inp.phone || ""), web = String(inp.website || "").replace(/^https?:\/\//i, "").replace(/\/+$/, "").slice(0, 60);
  const base = (s) => Math.round(W * s);
  const tfont = fam(brand), lfont = fam(line);
  const bandH = Math.round(H * 0.105), bandY = H - bandH - Math.round(H * 0.06);
  let svg = `<defs><linearGradient id="top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f5d78e"/><stop offset="0.5" stop-color="#fff1c9"/><stop offset="1" stop-color="#d9a441"/></linearGradient></defs>
    <rect width="${W}" height="${Math.round(H * 0.34)}" fill="url(#top)"/>`;
  // Bold capitals are wide (~0.72 em each, plus the letter-spacing): "LICURE TECHNOLOGY" ran off both edges (27 Oct 2026).
  // A long name stands on two lines at a readable size; it used to be cut at 32 letters ("… PRIVATE LIMITE", 25 Dec 2026).
  const shown = hasDev(brand) ? brand : brand.toUpperCase(), wide = hasDev(brand) ? 0.62 : 0.74;
  const names = shown.length > 20 && shown.includes(" ") ? wrap(shown, Math.ceil(shown.length / 2) + 3).slice(0, 3) : [shown], longest = Math.max(4, ...names.map((x) => x.length));
  const bs = Math.min(base(names.length > 1 ? 0.075 : 0.095), Math.floor((W * 0.84) / (longest * wide))), nameTop = Math.round(H * 0.12) + bs;
  names.forEach((x, i) => { svg += `<text x="${W / 2}" y="${nameTop + Math.round(i * bs * 1.15)}" text-anchor="middle" font-family="${tfont}" font-size="${bs}" font-weight="900" letter-spacing="${hasDev(brand) ? 0 : Math.round(bs * 0.04)}" fill="url(#gold)">${esc(x)}</text>`; });
  if (line) { const { lines, size } = fit(line, 30, base(0.042), 2); svg += textBlock(lines, W / 2, nameTop + Math.round((names.length - 1) * bs * 1.15) + base(0.07), size, { fill: "#ffffff", anchor: "middle", weight: 600, family: lfont }); }
  // the lower-third: the number and / or the website; with neither, the logo alone
  const says = phone || web;
  if (says) svg += `<rect x="${base(0.05)}" y="${bandY}" width="${W - base(0.1)}" height="${bandH}" rx="${Math.round(bandH * 0.22)}" fill="#0b1220" fill-opacity="0.78"/>`;
  if (says) svg += `<rect x="${base(0.05)}" y="${bandY}" width="${base(0.012)}" height="${bandH}" rx="3" fill="url(#gold)"/>`;
  const imgs = [];
  let tx = base(0.1);
  if (logo) {
    try {
      const lh = Math.round(bandH * 0.62), pad = Math.round(lh * 0.18);
      const lg = await sharp(await trimLogo(logo)).resize({ height: lh - pad * 2, width: base(0.26), fit: "inside" }).png().toBuffer(); const m = await sharp(lg).metadata();
      const plate = await sharp(Buffer.from(`<svg width="${m.width + pad * 2}" height="${m.height + pad * 2}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" rx="${Math.round(pad * 1.2)}" fill="#fff"/></svg>`)).composite([{ input: lg, left: pad, top: pad }]).png().toBuffer();
      imgs.push({ input: plate, left: says ? tx : Math.round((W - m.width - pad * 2) / 2), top: Math.round(bandY + (bandH - (m.height + pad * 2)) / 2) }); tx += m.width + pad * 2 + base(0.04);
    } catch { /* no logo */ }
  }
  const label = CTA_LABELS[inp.lang] ?? CTA_LABELS.en, room = W - base(0.08) - tx;
  const row = (t, at, size, fill, weight, k) => `<text x="${tx}" y="${bandY + Math.round(bandH * at)}" font-family="${fam(t)}" font-size="${Math.min(size, Math.floor(room / Math.max(1, t.length * k)))}" font-weight="${weight}" fill="${fill}">${esc(t)}</text>`;
  if (phone) svg += row(label, web ? 0.31 : 0.42, base(web ? 0.028 : 0.032), "#cbd5e1", 600, 0.5) + row(phone, web ? 0.63 : 0.8, base(web ? 0.045 : 0.05), "#ffffff", 900, 0.62);
  if (web) svg += phone ? row(web, 0.88, base(0.03), "#cbd5e1", 600, 0.58) : row(web, 0.6, base(0.045), "#ffffff", 900, 0.62);
  const over = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`);
  await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: over, left: 0, top: 0 }, ...imgs]).png().toFile(file);
}

/** A clean first frame for the "Live शुरुआत" hook: the product standing in the first AI room, no words — so the
 *  3-second Gemini shot flows straight into the picture ad that follows (27 Oct 2026: the hook's room did not match). */
export async function heroStill({ bg, cut, photo, fmt = "reel" }) {
  const { w: W, h: H } = FORMATS[fmt];
  const base0 = bg ? await sharp(bg).resize(W, H, { fit: "cover" }).png().toBuffer() : null;
  if (!base0) return null;
  const prod = cut || (photo ? await photoCard(photo, Math.round(W * 0.74), Math.round(H * 0.36)) : null);
  if (!prod) return null;
  const s0 = await standOn(base0, prod, W, H, { box: { w: Math.round(W * 0.74), h: Math.round(H * 0.36) }, bottomY: Math.round(H * 0.69) });
  return await sharp(base0).composite(s0.layers).jpeg({ quality: 92 }).toBuffer();
}

/** Every picture is given once (looped, they filled the server's memory and the opening was left out without a word, 25 Dec 2026).
 *  The "Live शुरुआत" hook made on our own server — no AI, ₹0 (owner, 28 Oct 2026: "jo hook Gemini se banwaya wo to hum
 *  apne aap se bhi bana sakte hai"; Gemini's 3 s also bent the machine). A fast eased push-in on the product standing in
 *  its room, a light sweep across it, rising golden particles, and a whoosh into a soft low hit. Writes an mp4 with sound. */
export async function motionHook(ffmpeg, still, outFile, { fmt = "reel", sec = 3, seed = 7 } = {}) {
  const { w: W, h: H } = FORMATS[fmt]; const dir = path.dirname(outFile);
  const base = path.join(dir, "hook-still.png"), sweep = path.join(dir, "hook-sweep.png"), dust = path.join(dir, "hook-dust.png");
  await sharp(still).resize(W, H, { fit: "cover" }).png().toFile(base);
  // a soft diagonal light band
  const sw = Math.round(W * 0.55);
  await sharp(Buffer.from(`<svg width="${sw}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="${sw}" height="${H}" fill="url(#g)" transform="skewX(-18) translate(${Math.round(H * 0.32)},0)"/></svg>`)).png().toFile(sweep);
  // golden particles on a tall transparent sheet that drifts upwards
  let x = seed; const rnd = () => ((x = (x * 48271) % 2147483647) / 2147483647);
  let dots = ""; for (let i = 0; i < 70; i++) { const r = 3 + rnd() * 9; dots += `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * H * 1.6).toFixed(0)}" r="${r.toFixed(1)}" fill="#ffd98a" opacity="${(0.35 + rnd() * 0.6).toFixed(2)}"/>`; }
  await sharp(Buffer.from(`<svg width="${W}" height="${Math.round(H * 1.6)}" xmlns="http://www.w3.org/2000/svg"><defs><filter id="b"><feGaussianBlur stdDeviation="2.2"/></filter></defs><g filter="url(#b)">${dots}</g></svg>`)).png().toFile(dust);
  const F = Math.round(sec * FPS);
  const fc = [
    `[0:v]scale=${W * 2}:${H * 2},zoompan=z='1+0.16*pow(on/${F},0.7)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${F + 2}:s=${W}x${H}:fps=${FPS},format=yuv420p[bg]`,
    `[1:v]format=rgba[sw]`, `[2:v]format=rgba[du]`,
    `[bg][sw]overlay=x='-w+(W+w)*min(max((t-0.5)/1.5,0),1)':y=0:shortest=0[b1]`,
    `[b1][du]overlay=x=0:y='-${Math.round(H * 0.25)}-t*90':shortest=0,eq=contrast=1.06:saturation=1.08,fade=t=in:st=0:d=0.25,format=yuv420p[v]`,
    // whoosh (filtered noise swelling in) + a soft low hit as the camera settles
    `anoisesrc=d=${sec}:c=pink:a=0.5,highpass=f=350,lowpass=f=2800,afade=t=in:st=0:d=1.3,afade=t=out:st=1.5:d=${(sec - 1.5).toFixed(2)},volume=0.55[n]`,
    `sine=f=58:d=${sec},afade=t=in:st=1.45:d=0.04,afade=t=out:st=1.5:d=${(sec - 1.6).toFixed(2)},volume=0.9[h]`,
    `[n][h]amix=inputs=2:normalize=0,aresample=48000,aformat=channel_layouts=stereo[a]`,
  ].join(";");
  await ffmpeg(["-y", "-loglevel", "error", "-i", base, "-i", sweep, "-i", dust, "-filter_complex_threads", "1", "-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-t", String(sec), "-r", String(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", outFile]);
  return outFile;
}
