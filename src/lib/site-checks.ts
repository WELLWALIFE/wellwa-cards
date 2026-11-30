// Checks a rendered website page the way a visitor would meet it: does it break on a phone, is anything broken,
// empty, cut off, made up or unreadable. Used by the engine test bench (/preview/bench, docs/website-engine-roadmap.md
// Phase 0) on every test shop at phone and computer width, and meant for the quality gate on every new site later.
//
// `runSiteChecks` is SELF-CONTAINED on purpose (no imports, no outside names): a headless browser can run it as it is
// with `page.evaluate(runSiteChecks, opts)`, and the bench runs it on an iframe's document.

export type CheckRule =
  | "crash" | "blank" | "overflow" | "cut-off" | "broken-img" | "junk-text" | "made-up" | "empty-section"
  | "thin-section" | "clipped-text" | "dup-photo" | "no-contact" | "tiny-text" | "small-tap" | "no-h1"
  | "long-heading" | "no-alt" | "too-long" | "mixed-lang";

export type CheckIssue = { rule: CheckRule; where: string; detail?: string };
export type CheckResult = { issues: CheckIssue[]; stats: { height: number; screens: number; sections: number; images: number; words: number;
  /** Phase 2 (lib/site-slots.ts): the visible words and photos on the page, and how many of them sit in a named slot (data-slot). */
  slots?: { total: number; named: number } } };
export type CheckOpts = { width: number; home: boolean; lang?: "en" | "hi";
  /** The owner's own words (item names, the business name): kept as typed, so never "English on a Hindi page". Lower case. */
  own?: string[] };

/** How much one issue costs out of 100, and the most one rule can cost on a page. */
export const RULES: Record<CheckRule, { cost: number; cap: number; en: string; hi: string }> = {
  crash: { cost: 100, cap: 100, en: "Page crashed", hi: "पेज टूट गया" },
  blank: { cost: 100, cap: 100, en: "Page is blank", hi: "पेज खाली" },
  overflow: { cost: 25, cap: 25, en: "Page wider than the screen", hi: "पेज स्क्रीन से चौड़ा" },
  "cut-off": { cost: 8, cap: 24, en: "Something cut off at the edge", hi: "किनारे पर कुछ कटा" },
  "broken-img": { cost: 10, cap: 30, en: "Broken photo", hi: "टूटी फ़ोटो" },
  "junk-text": { cost: 15, cap: 30, en: "Code words in the text (undefined, null…)", hi: "text में code शब्द" },
  "made-up": { cost: 15, cap: 30, en: "Placeholder / made-up text", hi: "नकली / भराव वाला text" },
  "empty-section": { cost: 8, cap: 24, en: "Empty section", hi: "खाली section" },
  "thin-section": { cost: 3, cap: 12, en: "Section with almost nothing in it", hi: "लगभग खाली section" },
  "clipped-text": { cost: 3, cap: 15, en: "Text wider than its box", hi: "text अपने डिब्बे से बाहर" },
  "dup-photo": { cost: 5, cap: 15, en: "Same photo many times", hi: "एक ही फ़ोटो कई बार" },
  "no-contact": { cost: 15, cap: 15, en: "No Call / WhatsApp on the page", hi: "Call / WhatsApp नहीं" },
  "tiny-text": { cost: 1, cap: 8, en: "Text too small to read on a phone", hi: "phone पर बहुत छोटे अक्षर" },
  "small-tap": { cost: 1, cap: 8, en: "Button too small for a thumb", hi: "अँगूठे के लिए छोटा बटन" },
  "no-h1": { cost: 3, cap: 3, en: "No main heading (Google)", hi: "मुख्य heading नहीं (Google)" },
  "long-heading": { cost: 2, cap: 6, en: "Heading too long", hi: "heading बहुत लंबी" },
  "no-alt": { cost: 1, cap: 5, en: "Photo without a description (Google)", hi: "फ़ोटो का विवरण नहीं (Google)" },
  "too-long": { cost: 5, cap: 5, en: "Page far too long on a phone", hi: "phone पर पेज बहुत लंबा" },
  "mixed-lang": { cost: 4, cap: 12, en: "English heading on a Hindi page", hi: "हिंदी पेज पर English heading" },
};

/** 100 minus what the issues cost, each rule capped. */
export function pageScore(issues: CheckIssue[]): number {
  const by = new Map<CheckRule, number>();
  for (const i of issues) by.set(i.rule, (by.get(i.rule) ?? 0) + 1);
  let lost = 0;
  for (const [rule, n] of by) lost += Math.min(RULES[rule].cap, RULES[rule].cost * n);
  return Math.max(0, 100 - lost);
}

/** Runs inside the page (or on an iframe's window). Nothing outside this function may be used in it. */
export function runSiteChecks(win: Window, opts: CheckOpts): CheckResult {
  const doc = win.document;
  const issues: CheckIssue[] = [];
  const add = (rule: CheckRule, where: string, detail?: string) => { issues.push({ rule, where: where.slice(0, 60), ...(detail ? { detail: detail.slice(0, 120) } : {}) }); };
  const vw = win.innerWidth;
  const se = doc.scrollingElement ?? doc.documentElement;
  const body = doc.body;
  const text = (body?.innerText ?? "").trim();
  const words = text ? text.split(/\s+/).length : 0;
  const stats: CheckResult["stats"] = { height: se.scrollHeight, screens: Math.round((se.scrollHeight / Math.max(1, win.innerHeight)) * 10) / 10, sections: 0, images: 0, words };

  // 1. Crash / blank: nothing else is worth checking.
  if (doc.querySelector("[data-nextjs-dialog], nextjs-portal [data-nextjs-dialog-overlay]") || /Application error|Unhandled Runtime Error/.test(text.slice(0, 400))) {
    add("crash", "page", text.slice(0, 120)); return { issues, stats };
  }
  if (text.length < 80) { add("blank", "page", text.slice(0, 80)); return { issues, stats }; }

  const visible = (el: Element) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = win.getComputedStyle(el); return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05; };
  /** An ancestor that scrolls or clips sideways on purpose (a slider, a row of cards): what sits in it may run past the edge. */
  const insideSideways = (el: Element) => {
    for (let p = el.parentElement; p && p !== body && p !== doc.documentElement; p = p.parentElement) {
      const ox = win.getComputedStyle(p).overflowX;
      if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") return true;
    }
    return false;
  };
  const label = (el: Element) => {
    const sec = el.closest("section, header, footer");
    const h = sec?.querySelector("h1, h2, h3")?.textContent?.trim();
    const tag = sec ? (sec.getAttribute("data-sec") ?? sec.tagName.toLowerCase()) : el.tagName.toLowerCase();
    return h ? `${tag}: ${h}` : tag;
  };

  // 2. Wider than the screen (the phone scrolls sideways), and things cut off at the edge.
  const over = se.scrollWidth - se.clientWidth;
  if (over > 2) add("overflow", "page", `${over}px wider`);
  let cut = 0;
  for (const el of Array.from(doc.querySelectorAll("h1, h2, h3, p, li, a, button, img, input, table"))) {
    if (cut >= 6 || !visible(el) || insideSideways(el) || el.closest("[aria-hidden='true']")) continue;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 2 || r.left < -2) { cut++; add("cut-off", label(el), (el.textContent ?? el.getAttribute("src") ?? "").trim().slice(0, 60)); }
  }

  // 3. Photos: broken, missing description, the same one again and again.
  const imgs = Array.from(doc.querySelectorAll("img")).filter((i) => !i.src.startsWith("data:"));
  stats.images = imgs.length;
  const counts = new Map<string, number>();
  for (const img of imgs) {
    if (img.complete && img.naturalWidth === 0) add("broken-img", label(img), img.getAttribute("src") ?? "");
    const r = img.getBoundingClientRect();
    const content = r.width >= 80 && r.height >= 60;
    if (!content) continue;
    if (!(img.getAttribute("alt") ?? "").trim() && img.getAttribute("role") !== "presentation" && !img.closest("[aria-hidden='true']")) add("no-alt", label(img));
    // The same file at another size (?w=…) is the same photo.
    const key = (img.currentSrc || img.src).replace(/[?#].*$/, "");
    if (!img.closest("[aria-hidden='true']")) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const [src, n] of counts) if (n >= 3) add("dup-photo", "page", `${n}× ${src.split("/").pop()}`);

  // 4. Words that should never reach a visitor.
  for (const m of (text.match(/\bundefined\b|\bnull\b|\bNaN\b|\[object Object\]|\{\{|\}\}/g) ?? []).slice(0, 3)) add("junk-text", "page", m);
  for (const m of (text.match(/lorem ipsum|example\.com|your (business|company|shop) name|\bxxx+\b|12345[\s-]?67890|\b0{6,}\b|TODO\b|coming soon text/gi) ?? []).slice(0, 3)) add("made-up", "page", m);

  // 5. Sections: empty, or a heading with next to nothing under it.
  const secs = Array.from(doc.querySelectorAll("main section, section[data-sec], body > div section")).filter((s) => !s.parentElement?.closest("section") && visible(s));
  const uniq = Array.from(new Set(secs));
  stats.sections = uniq.length;
  for (const s of uniq) {
    const t = ((s as HTMLElement).innerText ?? "").trim();
    const media = s.querySelectorAll("img, video, iframe, canvas, picture").length;
    const h = s.querySelector("h1, h2, h3")?.textContent?.trim() ?? "";
    const rest = h ? t.replace(h, "").trim() : t;
    // A band holding only a "See all …" button under a list belongs to that list: not empty to a visitor.
    if (t.length < 25 && media === 0 && !s.querySelector("a[href], button")) add("empty-section", label(s), t);
    else if (h && rest.length < 40 && media === 0 && !s.querySelector("form, input, button, a[href^='tel:'], a[href*='wa.me'], iframe")) add("thin-section", label(s), rest);
  }

  // 6. Text running out of its own box (a long word, a stuck line).
  let clip = 0;
  for (const el of Array.from(doc.querySelectorAll("h1, h2, h3, h4, p, li, button, a"))) {
    if (clip >= 5) break;
    const e = el as HTMLElement;
    if (!visible(e) || e.clientWidth === 0 || insideSideways(e)) continue;
    const cs = win.getComputedStyle(e);
    if (cs.textOverflow === "ellipsis" || cs.overflow === "hidden" || cs.overflowX === "hidden" || cs.whiteSpace === "nowrap" && cs.overflow !== "visible") continue;
    // A flex / grid row (a link with its arrow icon) may poke an icon a few pixels out: only a text box running over counts.
    if (/flex|grid/.test(cs.display)) continue;
    if (e.scrollWidth > e.clientWidth + 8) { clip++; add("clipped-text", label(e), (e.textContent ?? "").trim().slice(0, 60)); }
  }

  // 7. A way to reach the shop (home page: Call or WhatsApp must be there).
  if (opts.home && !doc.querySelector("a[href^='tel:'], a[href*='wa.me'], a[href*='whatsapp'], a[href*='api.whatsapp']")) add("no-contact", "page");

  // 8. Reading on a phone: tiny letters, buttons too small for a thumb, a page that never ends.
  if (opts.width < 600) {
    let tiny = 0, small = 0;
    for (const el of Array.from(doc.querySelectorAll("p, li, span, a, small, label, td"))) {
      if (tiny >= 8) break;
      const e = el as HTMLElement;
      if (!e.childNodes.length || !Array.from(e.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 2) || !visible(e)) continue;
      if (parseFloat(win.getComputedStyle(e).fontSize) < 11) { tiny++; add("tiny-text", label(e), (e.textContent ?? "").trim().slice(0, 40)); }
    }
    for (const el of Array.from(doc.querySelectorAll("a[href], button"))) {
      if (small >= 8) break;
      const e = el as HTMLElement;
      if (!visible(e) || e.closest("p, li") && e.tagName === "A") continue;
      const r = e.getBoundingClientRect();
      if (r.width < 32 && r.height < 32) { small++; add("small-tap", label(e), (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 40)); }
    }
    if (opts.home && stats.screens > 30) add("too-long", "page", `${stats.screens} screens`);
  }

  // 8b. Editable: what a visitor reads or sees as a photo, and how much of it carries a slot name (the editor can select only those).
  let total = 0, named = 0;
  for (const el of Array.from(doc.querySelectorAll("h1, h2, h3, h4, p, li, blockquote, figcaption, td, th, a, button, img"))) {
    const e = el as HTMLElement;
    // Design words (data-ui: "Back to top", a QR code, "Based on 3 reviews") are not the owner's to edit and are not counted.
    if (!visible(e) || e.closest("[aria-hidden='true'], nav, [data-pv-chip], [data-ui], .nv-skip, .sr-only")) continue;
    if (e.tagName === "IMG") { const r = e.getBoundingClientRect(); if (r.width < 80 || r.height < 60) continue; }
    else if (!Array.from(e.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 2)) continue;
    total++;
    if (e.closest("[data-slot]")) named++;
  }
  stats.slots = { total, named };

  // 9. Headings: one main heading, none too long; on a Hindi page they are Hindi.
  const h1 = Array.from(doc.querySelectorAll("h1")).filter(visible);
  if (!h1.length) add("no-h1", "page");
  for (const h of Array.from(doc.querySelectorAll("h1, h2")).filter(visible)) {
    const t = (h.textContent ?? "").trim();
    if (t.length > (h.tagName === "H1" ? 80 : 90)) add("long-heading", label(h), t);
  }
  // Section headings only: an item's own name ("Kaju Katli", "Root Canal Treatment") is the owner's word and stays as typed.
  if (opts.lang === "hi") {
    for (const h of Array.from(doc.querySelectorAll("h1, h2")).filter(visible).slice(0, 30)) {
      const raw = (h.textContent ?? "").trim();
      const low = raw.toLowerCase();
      if ((opts.own ?? []).some((w) => w.length > 2 && (low.includes(w) || w.includes(low)))) continue;
      const t = raw.replace(/\b(WhatsApp|GST|EMI|AC|BIS|FAQ|UPI|Wi-?Fi|OK|SUV|EV|CA|IT)\b/g, "").trim();
      if (t.length > 6 && /[A-Za-z]{4,}/.test(t) && !/[ऀ-ॿ]/.test(t)) add("mixed-lang", label(h), t);
    }
  }
  return { issues, stats };
}
