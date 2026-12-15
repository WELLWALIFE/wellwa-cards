import "server-only";
// Reads a public website the user gives as a reference, so the AI can follow its structure and tone.
// Only public http(s) pages: private, local and internal addresses are refused (so this can never be used to
// reach our own server), redirects are re-checked, and only the first 1.5 MB of HTML is read.
import { lookup } from "node:dns/promises";
import net from "node:net";
import type { ReferenceStyle } from "@/lib/site-style";
import { htmlOf, readLayoutShots } from "@/lib/render-page";
import { referencePlan } from "@/lib/reference-plan";
import type { RefPlan } from "@/lib/site-reference";
import type { MeasuredLook } from "@/lib/site-style";

function privateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

async function safeUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try { u = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`); } catch { return null; }
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) return null;
  try {
    const addrs = await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  } catch { return null; }
  return u;
}

/** One public URL (same safety rules as the pages: no private or local addresses, redirects re-checked), at most
 *  maxBytes. `want` checks the content type: html pages, json catalogs or images. Null on any failure. */
export async function fetchPublic(raw: string, want: "html" | "json" | "image" | "xml", maxBytes = 1_500_000, timeoutMs = 10_000): Promise<{ url: string; type: string; body: Buffer } | null> {
  let u: URL | null = await safeUrl(raw);
  const accept = want === "html" ? "text/html" : want === "json" ? "application/json" : want === "xml" ? "application/xml, text/xml" : "image/*";
  for (let hop = 0; hop < 4 && u; hop++) {
    const r: Response | null = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "user-agent": "Mozilla/5.0 (compatible; ShubhoraBot/1.0; +https://shubhora.com)", accept } }).catch(() => null);
    if (!r) return null;
    if (r.status >= 300 && r.status < 400) { const loc: string | null = r.headers.get("location"); u = loc ? await safeUrl(new URL(loc, u).toString()) : null; continue; }
    const type = (r.headers.get("content-type") ?? "").toLowerCase();
    const ok = want === "html" ? type.includes("html") : want === "json" ? type.includes("json") : want === "xml" ? /xml/.test(type) : type.startsWith("image/");
    if (!r.ok || !ok) { r.body?.cancel().catch(() => undefined); return null; }
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len && len > maxBytes && want !== "html") { r.body?.cancel().catch(() => undefined); return null; }
    const reader = r.body?.getReader(); if (!reader) return null;
    const chunks: Uint8Array[] = []; let size = 0;
    while (size < maxBytes) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; }
    const cut = size >= maxBytes;
    reader.cancel().catch(() => undefined);
    if (cut && want !== "html") return null; // a half image or half JSON is useless
    return { url: u.toString(), type, body: Buffer.concat(chunks) };
  }
  return null;
}

const clean = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

export type Reference = {
  url: string; summary: string; themeColor?: string; style?: ReferenceStyle;
  /** What the browser measured on the page — the real colours, fonts, rounding, spacing and section order.
   *  Only filled in when the caller asks for it, because it costs a browser visit. */
  look?: MeasuredLook;
  /** What its pictures showed, in the renderer's words (lib/reference-plan.ts): which top, which sections, in which order. */
  plan?: RefPlan;
  /** The page's own words in full (headings, lists, paragraphs — pageWords), for a reference the site is MODELLED on: the writer
   *  takes its offerings, selling points and questions from here and rewrites them (owner, 14 Dec 2026). Only with `look`. */
  words?: string;
  /** The owner said they do the same kind of business as the reference (CardFacts.referenceMode "same"). */
  same?: boolean;
};

const GENERIC_FONT = /^(?:inherit|initial|unset|sans-serif|serif|monospace|system-ui|ui-sans-serif|ui-serif|cursive|fantasy|emoji|math|arial|helvetica(?: neue)?|verdana|tahoma|segoe ui|roboto|-apple-system|blinkmacsystemfont|times new roman|courier new|noto sans|noto serif|sans serif)$/i;
const hex6 = (c: string): string | null => {
  const m = /^#([0-9a-f]{6})$/i.exec(c); if (m) return `#${m[1].toLowerCase()}`;
  const s = /^#([0-9a-f]{3})$/i.exec(c); return s ? `#${s[1].split("").map((x) => x + x).join("").toLowerCase()}` : null;
};
const hsl = (h: string): [number, number] => {
  const n = parseInt(h.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  const sat = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  return [sat, l];
};

/** What the page LOOKS like, read from its raw HTML: brand colours, font families, a dark body, a big top photo.
 *  Heuristics on the HTML alone (no CSS files are fetched), so a site that keeps everything in external
 *  stylesheets yields little — the caller falls back to our own defaults. */
export function readStyle(html: string): ReferenceStyle {
  const head = html.slice(0, 400_000);
  const styles = [...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const inline = [...head.matchAll(/style=["']([^"']{0,400})["']/gi)].map((m) => m[1]).join(";");
  const css = `${styles}\n${inline}`;

  // --- fonts: Google Fonts links first (they name exactly what the site loads), then font-family declarations.
  const fonts = new Map<string, number>();
  const bump = (name: string, w: number) => { const f = name.replace(/^["']|["']$/g, "").trim(); if (f && !GENERIC_FONT.test(f) && f.length < 40) fonts.set(f, (fonts.get(f) ?? 0) + w); };
  for (const m of head.matchAll(/fonts\.googleapis\.com\/css2?\?([^"'\s>]+)/gi)) {
    for (const fam of m[1].split(/&|%26/).filter((x) => /^family=/i.test(x))) bump(decodeURIComponent(fam.replace(/^family=/i, "").replace(/\+/g, " ")).split(/[:|]/)[0], 5);
  }
  for (const m of css.matchAll(/font-family\s*:\s*([^;}"']+|"[^"]+"|'[^']+')/gi)) bump(m[1].split(",")[0], 1);
  const fontList = [...fonts.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f).slice(0, 4);

  // --- colours: a declared brand variable or theme-color first, then the most-used saturated colours.
  const colors = new Map<string, number>();
  const addColor = (c: string | undefined, w: number) => {
    const h = c ? hex6(c) : null; if (!h) return;
    const [sat, l] = hsl(h);
    if (sat < 0.18 || l > 0.86 || l < 0.06) return; // greys, near-white, near-black are not a brand colour
    colors.set(h, (colors.get(h) ?? 0) + w);
  };
  for (const m of css.matchAll(/--(?:[\w-]*?)(?:primary|brand|accent|main|theme)(?:[\w-]*?)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) addColor(m[1], 12);
  addColor(head.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{3,6})/i)?.[1], 10);
  addColor(head.match(/<meta[^>]+name=["']msapplication-TileColor["'][^>]+content=["'](#[0-9a-f]{3,6})/i)?.[1], 4);
  for (const m of css.matchAll(/(?:background(?:-color)?|color|border(?:-color)?|fill)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) addColor(m[1], 1);
  const colorList = [...colors.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 3);

  // --- dark page: a dark body/html background, or the site says so.
  let dark = /<meta[^>]+name=["']color-scheme["'][^>]+content=["']dark/i.test(head) || /<html[^>]+class=["'][^"']*\bdark\b/i.test(head);
  const body = /(?:^|[}\s])(?:body|html)\s*\{[^}]*?background(?:-color)?\s*:\s*(#[0-9a-f]{3,6})\b/i.exec(styles)?.[1];
  if (body) { const h = hex6(body); if (h) dark = hsl(h)[1] < 0.22; }

  // --- a big picture at the top: a large image, a background image or a video in the first stretch of the body.
  const at = head.search(/<body\b/i);
  const top = head.slice(at < 0 ? 0 : at, (at < 0 ? 0 : at) + 30_000);
  const heroImage = /<video\b/i.test(top) || /background(?:-image)?\s*:\s*url\(/i.test(top) || /<img\b[^>]*(?:class=["'][^"']*(?:hero|banner|cover|slide)|width=["']?(?:[6-9]\d\d|\d{4})\b|srcset=)/i.test(top)
    || /<(?:section|div|header)\b[^>]*class=["'][^"']*(?:hero|banner|masthead|jumbotron)[^"']*["'][^>]*>[\s\S]{0,4000}?<img\b/i.test(top);

  return { colors: colorList, fonts: fontList, dark, heroImage };
}

/** Returns a short text outline of the page (title, menu, headings, key lines), or null when it cannot be read. */
export async function readReference(raw: string, opts: { look?: boolean } = {}): Promise<Reference | null> {
  let u: URL | null = await safeUrl(raw);
  if (!u) return null;
  let html = "";
  for (let hop = 0; hop < 4 && u; hop++) {
    const r: Response | null = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "user-agent": "Mozilla/5.0 (compatible; ShubhoraBot/1.0; +https://shubhora.com)", accept: "text/html" } }).catch(() => null);
    if (!r) return null;
    if (r.status >= 300 && r.status < 400) { const loc: string | null = r.headers.get("location"); u = loc ? await safeUrl(new URL(loc, u).toString()) : null; continue; }
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("html")) return null;
    const reader = r.body?.getReader(); if (!reader) return null;
    const chunks: Uint8Array[] = []; let size = 0;
    while (size < 1_500_000) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; }
    reader.cancel().catch(() => undefined);
    html = Buffer.concat(chunks).toString("utf8");
    break;
  }
  if (!html || !u) return null;
  // The same for a reference or an own site read here: if the HTML is a shell, take what the page becomes
  // once its JavaScript has run — otherwise its look and its words are both invisible to us.
  html = (await htmlOf(u.toString(), html)) ?? html;
  const style = readStyle(html);
  const words = opts.look ? pageWords(html).slice(0, 9000) : "";
  html = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, " ");
  const pick = (re: RegExp, n: number, len: number) => [...html.matchAll(re)].map((m) => clean(m[1])).filter((t) => t.length > 1).map((t) => t.slice(0, len)).filter((t, i, a) => a.indexOf(t) === i).slice(0, n);
  const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/gi, 1, 120)[0] ?? "";
  const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i)?.[1] ?? "").slice(0, 200);
  const themeColor = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{3,8})/i)?.[1];
  const nav = pick(/<nav[^>]*>([\s\S]*?)<\/nav>/gi, 2, 800).join(" ").slice(0, 400);
  const heads = pick(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi, 25, 120);
  const paras = pick(/<p[^>]*>([\s\S]*?)<\/p>/gi, 12, 220).filter((t) => t.length > 40);
  const summary = [`Title: ${title}`, desc && `Description: ${desc}`, nav && `Menu: ${nav}`, heads.length && `Headings in order:\n- ${heads.join("\n- ")}`, paras.length && `Sample lines:\n- ${paras.join("\n- ")}`]
    .filter(Boolean).join("\n").slice(0, 4000);
  if (themeColor && !style.colors.includes(themeColor.toLowerCase())) style.colors.unshift(themeColor.toLowerCase());
  if (summary.length <= 40) return null;
  // Only for a site we are copying the look of: one more browser visit, to measure what it really looks
  // like rather than what its HTML hints at.
  const seen = opts.look ? await readLayoutShots(u.toString()).catch(() => null) : null;
  const look = seen?.look;
  // …and the page is LOOKED at: its pictures go to a vision model, which names the top and each band in our own layouts.
  const plan = seen?.shots.length ? await referencePlan({ url: u.toString(), shots: seen.shots, look, summary }).catch(() => null) : null;
  return { url: u.toString(), summary, themeColor, style, ...(look ? { look } : {}), ...(plan ? { plan } : {}), ...(words.length > 200 ? { words } : {}) };
}

/** The owner's OWN website, read for facts (not just style): the home page plus the usual About / Products /
 *  Services / Contact pages when they exist. Same safety rules as readReference. */
export async function readOwnSite(raw: string): Promise<{ url: string; text: string } | null> {
  const home = await readReference(raw);
  if (!home) return null;
  const origin = new URL(home.url).origin;
  const paths = ["/about", "/about-us", "/products", "/services", "/contact", "/contact-us"];
  const more = await Promise.all(paths.map((p) => readReference(`${origin}${p}`).catch(() => null)));
  const seen = new Set([home.summary]);
  const parts = [`[Home page]\n${home.summary}`];
  more.forEach((r, i) => { if (r && !seen.has(r.summary) && new URL(r.url).origin === origin) { seen.add(r.summary); parts.push(`[${paths[i]} page]\n${r.summary}`); } });
  return { url: home.url, text: parts.join("\n\n").slice(0, 7000) };
}

/** The full words of one page for the assistant's knowledge: headings, paragraphs, list items, and every table / spec row
 *  as "label: value" — readReference's summary keeps only headings and a few lines, so a product's specifications
 *  (plate size, warranty, wattage…) never reached the AI (owner, 28 Oct 2026: "plate size kya hai" — the AI dodged). */
export function pageWords(html: string): string {
  let h = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>|<header[\s\S]*?<\/header>|<footer[\s\S]*?<\/footer>/gi, " ");
  // Table rows and definition lists: one "label: value" line each.
  h = h.replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (_m, row: string) => `\n${[...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => clean(c[1])).filter(Boolean).join(": ")}\n`);
  h = h.replace(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi, (_m, a: string, b: string) => `\n${clean(a)}: ${clean(b)}\n`);
  h = h.replace(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi, (_m, t: string) => `\n## ${clean(t)}\n`);
  h = h.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, t: string) => `\n- ${clean(t)}\n`);
  h = h.replace(/<\/(p|div|section|article|span|dd|dt|label|button|a)>|<br\s*\/?>/gi, "\n");
  const lines = clean(h.replace(/\n/g, " \u0001 ")).split("\u0001").map((l) => l.trim()).filter((l) => l.length > 1);
  // Spec grids built from <div>s come out as a label line then a value line: kept as they are, next to each other.
  const out: string[] = [];
  for (const l of lines) if (out[out.length - 1] !== l) out.push(l);
  return out.join("\n");
}

/** The business's whole website for the assistant: the home page, the pages its sitemap and links name (product pages
 *  first), each page's full words. ~20 pages, ~60k characters. */
export async function readSiteDeep(raw: string): Promise<{ url: string; text: string; pages: number } | null> {
  const first = await fetchPublic(raw, "html").catch(() => null);
  if (!first) return null;
  const homeUrl = first.url;
  const origin = new URL(homeUrl).origin;
  const homeHtml = (await htmlOf(homeUrl, first.body.toString("utf8")).catch(() => null)) ?? first.body.toString("utf8");
  const found = new Set<string>();
  const add = (href: string) => {
    try {
      const u = new URL(href, homeUrl);
      if (u.origin !== origin) return;
      if (/\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4|css|js|xml|ico)$/i.test(u.pathname)) return;
      if (/\/(login|signin|signup|register|cart|checkout|account|wp-admin|admin|privacy|terms|cookie)/i.test(u.pathname)) return;
      u.hash = ""; u.search = "";
      const s = u.toString().replace(/\/$/, "");
      if (s !== homeUrl.replace(/\/$/, "")) found.add(s);
    } catch { /* not a link */ }
  };
  for (const m of homeHtml.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)) add(m[1]);
  const map = await fetchPublic(`${origin}/sitemap.xml`, "xml", 1_000_000).catch(() => null);
  if (map) for (const m of map.body.toString("utf8").matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) add(m[1]);
  const rank = (u: string) => (/\/products?\/[^/]+/i.test(u) ? 0 : /product|model|compare|spec|technolog|price|faq|support|about|contact|service/i.test(u) ? 1 : 2);
  const list = [...found].sort((a, b) => rank(a) - rank(b) || a.length - b.length).slice(0, 20);
  const parts: string[] = [`[Home page ${homeUrl}]\n${pageWords(homeHtml).slice(0, 6000)}`];
  for (let i = 0; i < list.length; i += 4) {
    const got = await Promise.all(list.slice(i, i + 4).map(async (u) => {
      const p = await fetchPublic(u, "html").catch(() => null);
      if (!p) return null;
      const html = (await htmlOf(p.url, p.body.toString("utf8")).catch(() => null)) ?? p.body.toString("utf8");
      const words = pageWords(html);
      return words.length > 80 ? `[Page ${new URL(p.url).pathname}]\n${words.slice(0, 6000)}` : null;
    }));
    for (const g of got) if (g) parts.push(g);
    if (parts.join("\n\n").length > 60_000) break;
  }
  // Lines every page repeats (menus, footers) once only: on the home page AND on most other pages. Not the spec labels
  // the product pages share ("Plate dimensions"), which the home page does not carry.
  const seen = new Map<string, number>();
  for (const p of parts) for (const l of new Set(p.split("\n"))) seen.set(l, (seen.get(l) ?? 0) + 1);
  const onHome = new Set(parts[0].split("\n"));
  const common = new Set([...seen].filter(([l, n]) => onHome.has(l) && n >= Math.max(3, Math.ceil(parts.length * 0.6)) && !l.startsWith("[")).map(([l]) => l));
  const text = parts.map((p, i) => (i === 0 ? p : p.split("\n").filter((l) => !common.has(l)).join("\n"))).join("\n\n").slice(0, 60_000);
  return text.trim().length > 80 ? { url: homeUrl, text, pages: parts.length } : null;
}
