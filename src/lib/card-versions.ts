// Card versions (supabase/migrations/0102_card_versions.sql): the pure parts — what a version is called in the list, and what a
// restore writes back. Round 1 of docs/website-framework.md (owner, 29 Nov 2026: "edit ke option perfect kaam karein").
import type { Card } from "@/lib/types";

/** Fields of the card the server owns, kept as they are NOW when an older version comes back: the link (a renamed link must
 *  keep working), the 24-hour wait and its message (site-live cron), and Premium switched off at its expiry (advanced-expiry
 *  cron) — an old version must never switch a lapsed Premium website back on. */
export function restoreData(current: Card, old: Card): Card {
  const cs = (current.site ?? {}) as Record<string, unknown>;
  const os = { ...((old.site ?? {}) as Record<string, unknown>) };
  for (const k of ["readyAt", "advancedReadyAt", "liveToldAt"]) {
    if (cs[k] === undefined) delete os[k]; else os[k] = cs[k];
  }
  // Premium can only stay as off as it is now: an old "on" never beats today's "off".
  if (cs.advancedOn === false) os.advancedOn = false;
  return { ...old, id: current.id, username: current.username, ...(old.site || current.site ? { site: os as Card["site"] } : {}) };
}

/** One line for a version in the list: how many pages and items, the website design, the banner line. */
export function versionSummary(data: Partial<Card> | null | undefined): { pages: number; items: number; design: string; headline: string } {
  const pages = (data?.pages ?? []).filter((p) => !p.hidden);
  const items = pages.flatMap((p) => p.blocks ?? []).reduce((n, b) => n + (Array.isArray((b as { items?: unknown[] }).items) ? (b as { items: unknown[] }).items.length : 0), 0);
  const adv = (data?.site as { advanced?: { archetype?: string } } | undefined)?.advanced;
  const hero = (data?.site as { hero?: { headline?: string; slides?: { headline?: string }[] } } | undefined)?.hero;
  return {
    pages: pages.length,
    items,
    design: String(adv?.archetype ?? "").slice(0, 40),
    headline: String(hero?.slides?.[0]?.headline || hero?.headline || "").slice(0, 60),
  };
}

/** What changed between two states of a card, in the owner's words (round 6 of docs/on-page-editor.md: a version says what came after
 *  it). At most four, most visible first. `before` is a version; `after` the next newer state (the next version, or the card now). */
export function describeChanges(before: Partial<Card> | null | undefined, after: Partial<Card> | null | undefined): { en: string; hi: string }[] {
  if (!before || !after) return [];
  const j = (x: unknown) => JSON.stringify(x ?? null);
  const sa = (before.site ?? {}) as Record<string, unknown>, sb = (after.site ?? {}) as Record<string, unknown>;
  const ha = (sa.hero ?? {}) as Record<string, unknown>, hb = (sb.hero ?? {}) as Record<string, unknown>;
  const slides = (h: Record<string, unknown>) => (Array.isArray(h.slides) ? h.slides as Record<string, unknown>[] : []);
  const blocks = (c: Partial<Card>) => (c.pages ?? []).flatMap((p) => p.blocks ?? []);
  const ofKind = (c: Partial<Card>, ...k: string[]) => blocks(c).filter((b) => k.includes(b.kind));
  const advA = (sa.advanced ?? {}) as Record<string, unknown>, advB = (sb.advanced ?? {}) as Record<string, unknown>;
  const pick = (o: Record<string, unknown>, ...k: string[]) => k.map((x) => o[x]);
  const out: { en: string; hi: string }[] = [];
  const add = (cond: boolean, en: string, hi: string) => { if (cond && out.length < 4) out.push({ en, hi }); };
  add(j(pick(ha, "headline", "sub", "kicker", "ctaLabel")) !== j(pick(hb, "headline", "sub", "kicker", "ctaLabel")) || j(slides(ha).map((s) => [s.headline, s.sub])) !== j(slides(hb).map((s) => [s.headline, s.sub])), "Banner words", "बैनर के शब्द");
  add(ha.imageUrl !== hb.imageUrl || j(slides(ha).map((s) => s.imageUrl)) !== j(slides(hb).map((s) => s.imageUrl)), "Banner photo", "बैनर की फ़ोटो");
  add(j(pick(advA, "seed", "hero", "sections", "palette", "fonts", "shape", "density")) !== j(pick(advB, "seed", "hero", "sections", "palette", "fonts", "shape", "density")) || sa.advancedOn !== sb.advancedOn || j(sa.style) !== j(sb.style), "Design / look", "डिज़ाइन / रूप");
  const parts = (o: Record<string, unknown>) => (o.parts ?? {}) as Record<string, unknown>;
  const homeA = (sa.home ?? {}) as Record<string, unknown>, homeB = (sb.home ?? {}) as Record<string, unknown>;
  const homeBlocks = (c: Partial<Card>) => (c.pages?.[0]?.blocks ?? []).map((b) => b.id);
  add(j([parts(advA).order, parts(advA).hide, homeA.order, homeA.hidden]) !== j([parts(advB).order, parts(advB).hide, homeB.order, homeB.hidden]) || j(homeBlocks(before)) !== j(homeBlocks(after)), "Sections moved / hidden", "हिस्सों का क्रम / छिपाना");
  const items = (c: Partial<Card>) => ofKind(c, "product").flatMap((b) => (b as { items: { name?: string; price?: string; mrp?: string; images?: string[] }[] }).items.map((i) => [i.name, i.price, i.mrp, (i.images ?? [])[0]]));
  add(j(items(before)) !== j(items(after)), "Products / prices", "प्रोडक्ट / दाम");
  add(j(ofKind(before, "about").map((b) => [(b as { title?: string }).title, (b as { body?: string }).body, (b as { imageUrl?: string }).imageUrl])) !== j(ofKind(after, "about").map((b) => [(b as { title?: string }).title, (b as { body?: string }).body, (b as { imageUrl?: string }).imageUrl])) || before.about !== after.about, "About", "परिचय");
  add(j(ofKind(before, "faq")) !== j(ofKind(after, "faq")), "Questions", "सवाल-जवाब");
  add(j(ofKind(before, "gallery", "image", "carousel")) !== j(ofKind(after, "gallery", "image", "carousel")), "Photos", "फ़ोटो");
  add(j(before.links) !== j(after.links) || j(ofKind(before, "location", "hours")) !== j(ofKind(after, "location", "hours")), "Contact / address / timings", "संपर्क / पता / समय");
  add(j((before.pages ?? []).map((p) => [p.slug, p.label, p.hidden])) !== j((after.pages ?? []).map((p) => [p.slug, p.label, p.hidden])), "Pages", "पेज");
  // Anything else (a section's words, a button): one plain line rather than nothing.
  if (!out.length && j(before) !== j(after)) out.push({ en: "Words and settings", hi: "शब्द और सेटिंग" });
  return out;
}
