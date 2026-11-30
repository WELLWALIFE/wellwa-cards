import "server-only";
// The quality gate on every real website (Phase 3 of docs/website-engine-roadmap.md): the engine test bench's checks
// (src/lib/site-checks.ts) run on the server's Chromium for each website the engine builds — home and the first menu pages, on a
// phone (390 px) and a computer (1280 px) — and the score is kept on the card (site.quality) for Super Admin → Website quality.
//
// The website is drawn by /preview/site from the card itself (handed over through localStorage, as the design review does), NOT
// from the public address: a new website is held 24 hours (src/lib/site-ready.ts) and the public address shows only the card in
// that time, while the gate must see the website the engine made at once. The preview follows the public page's rules.
//
// Cheap and harmless by design: it runs in the background after the owner's build has answered, each page is its own job in the
// one-at-a-time browser of src/lib/render-page.ts (an importer or a PDF waits for one page, never for a whole site), a second
// request for the same card while one is queued is merged into it, and anything that fails just leaves no score. Without a
// browser (local dev with no CHROME_PATH) nothing runs at all.
import type { Card } from "@/lib/types";
import { runSiteChecks, type CheckOpts, type CheckResult } from "@/lib/site-checks";
import { browserAvailable, withBrowserPage } from "@/lib/render-page";
import { svc } from "@/lib/service";
import { SITE_URL } from "@/lib/site-url";
import { COMPUTER, PHONE, cardForCheck, cardLang, mergeQuality, ownWords, qualityPages, summarizeQuality, type PageRun, type SiteQuality } from "@/lib/site-quality-gate";

/** The preview page's storage key for the gate (letters, digits and dashes only — see preview/site/view.tsx). */
const KEY = "vcard-quality";
const NAV_MS = 20_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Where the preview is opened. QUALITY_SITE_URL can point the gate at this box itself (http://127.0.0.1:3001). */
const base = () => (process.env.QUALITY_SITE_URL || SITE_URL).replace(/\/$/, "");

/** Runs `runSiteChecks` in the page. It is self-contained on purpose (site-checks.ts), so its own source is sent as it is. */
const checksIn = (opts: CheckOpts) => `(${runSiteChecks.toString()})(window, ${JSON.stringify(opts)})`;

/** One page at one width, as a visitor meets it: drawn, scrolled to the end (reveals done, lazy photos loaded), back on top. */
async function checkPage(json: string, page: string, width: number, opts: Omit<CheckOpts, "width" | "home">): Promise<PageRun | null> {
  let why = "";
  const res = await withBrowserPage(async (p): Promise<CheckResult> => {
    await p.setUserAgent(`Mozilla/5.0 (${width < 600 ? "Linux; Android 14; Pixel 8" : "X11; Linux x86_64"}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 ${width < 600 ? "Mobile " : ""}Safari/537.36 ShubhoraQuality/1.0`);
    await p.setViewport(width < 600 ? { width, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { width, height: 900, deviceScaleFactor: 1 });
    await p.evaluateOnNewDocument((key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage off: the page says "Nothing to preview" and scores as blank */ } }, KEY, json);
    // Photos and fonts are part of what is checked (broken photos, text sizes); video and audio never are.
    await p.setRequestInterception(true);
    p.on("request", (r) => (r.resourceType() === "media" ? r.abort().catch(() => undefined) : r.continue().catch(() => undefined)));
    await p.goto(`${base()}/preview/site?k=${KEY}&shot=1${page ? `&page=${encodeURIComponent(page)}` : ""}`, { waitUntil: "networkidle2", timeout: NAV_MS });
    // The card is read in an effect: wait until the site has drawn (or an error shows). A page that never draws scores as blank.
    await p.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 200 || !!document.querySelector("[data-nextjs-dialog]"), { timeout: NAV_MS }).catch(() => undefined);
    await p.evaluate(async () => {
      try { await document.fonts?.ready; } catch { /* ignore */ }
      document.querySelectorAll("[data-reveal]").forEach((e) => e.classList.add("in"));
      document.querySelectorAll<HTMLImageElement>("img[loading='lazy']").forEach((i) => { i.loading = "eager"; });
      const H = document.documentElement.scrollHeight;
      for (let y = 0; y < H; y += Math.round(innerHeight * 0.9)) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
      scrollTo(0, 0);
      const wait = Promise.all(Array.from(document.images).map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); }))));
      await Promise.race([wait, new Promise((r) => setTimeout(r, 6000))]);
    });
    await sleep(350);
    return (await p.evaluate(checksIn({ ...opts, width, home: !page }))) as CheckResult;
  }, (e) => { why = e instanceof Error ? e.message : String(e); });
  if (!res || !Array.isArray(res.issues)) {
    if (why) console.log("[quality] page not checked", page || "home", width, why.slice(0, 200));
    return null;
  }
  return { page: page || "home", width, issues: res.issues };
}

/** Checks one card's website. Null when there is no browser, no website, or no page could be checked. */
export async function checkSiteQuality(card: Card): Promise<SiteQuality | null> {
  if (!browserAvailable() || !card.site?.enabled) return null;
  const shown = cardForCheck(card);
  const json = JSON.stringify(shown);
  if (!json || json.length > 3_000_000) return null;
  const opts = { lang: cardLang(card), own: ownWords(card) };
  const runs: PageRun[] = [];
  for (const page of qualityPages(shown)) {
    for (const width of [PHONE, COMPUTER]) {
      const r = await checkPage(json, page, width, opts);
      if (r) runs.push(r);
    }
  }
  return runs.length ? summarizeQuality(runs) : null;
}

type Row = { id: string; owner_id: string; data: Card };
const readCard = async (id: string) => (await svc<Row[]>(`cards?id=eq.${id}&select=id,owner_id,data&limit=1`)).data?.[0] ?? null;

/** Checks the card's website as it is saved now and keeps the result on it. The card is read again just before the save and only
 *  `site.quality` is changed on that copy, so an owner's edit made while the check ran is never overwritten. */
export async function runQualityGate(cardId: string): Promise<SiteQuality | null> {
  if (!/^[0-9a-f-]{36}$/i.test(cardId) || !browserAvailable()) return null;
  const row = await readCard(cardId);
  if (!row?.data?.site?.enabled) return null;
  const t0 = Date.now();
  const q = await checkSiteQuality(row.data);
  if (!q) { console.log("[quality] not checked", cardId); return null; }
  const fresh = await readCard(cardId);
  const next = fresh ? mergeQuality(fresh.data, q) : null;
  if (!fresh || !next) return q;
  const w = await svc(`cards?id=eq.${fresh.id}&owner_id=eq.${fresh.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: next }) });
  console.log("[quality]", cardId, `score ${q.score} (phone ${q.phone}, computer ${q.computer})`, `${q.pages} pages`, `${Math.round((Date.now() - t0) / 1000)} s`, w.ok ? "saved" : `not saved ${w.status}`);
  return q;
}

/** Waiting checks, by card: a build and its first Premium design a minute later make one check of the final website, not two. */
/** Kept on globalThis: each route may get its own copy of this module, and the build and the Premium routes must share one queue. */
const reg = ((globalThis as { __qualityGate?: { waiting: Map<string, ReturnType<typeof setTimeout>>; chain: Promise<unknown> } }).__qualityGate ??= { waiting: new Map(), chain: Promise.resolve() });
const waiting = reg.waiting;

/** Asks for a check of this card's website in the background, after `delayMs` (the owner's save and a Premium design right after
 *  a build settle first). Never throws, never waits: the caller's answer is not slowed by it. Checks run one after another. */
export function queueQualityGate(cardId: string | null | undefined, delayMs = 90_000): void {
  if (!cardId || !browserAvailable() || process.env.QUALITY_GATE === "0") return;
  const had = waiting.get(cardId);
  if (had) clearTimeout(had);
  const t = setTimeout(() => {
    waiting.delete(cardId);
    reg.chain = reg.chain.then(() => runQualityGate(cardId)).catch((e) => console.log("[quality] failed", cardId, e instanceof Error ? e.message : e));
  }, delayMs);
  t.unref?.();
  waiting.set(cardId, t);
}

/** The owner's website card (their first card with a website), for a build that answered without a card id. */
export async function siteCardOf(ownerId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) return null;
  const r = await svc<{ id: string }[]>(`cards?owner_id=eq.${ownerId}&data->site->>enabled=eq.true&select=id&order=created_at.asc&limit=1`);
  return r.data?.[0]?.id ?? null;
}
