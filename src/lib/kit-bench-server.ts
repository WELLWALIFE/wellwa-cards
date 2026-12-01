import "server-only";
// Phase 7 round 2 (docs/kit-grows.md, "Bench gate"): the bench looks at a drafted section in a real browser. The recipe is drawn by
// the one generic renderer on the bench's sample shops by /preview/kit-draft (handed over through localStorage, as the quality gate
// hands a card to /preview/site), opened in the server's Chromium at 390 and 1280 px, and the engine's own checks
// (src/lib/site-checks.ts) run on each drawing. The pure part — how the runs become a result and the decision — is src/lib/kit-bench.ts.
//
// Harmless by design: each drawing is its own job in the one-at-a-time browser of src/lib/render-page.ts; without a browser (local
// dev with no CHROME_PATH) nothing runs and the caller is told so; a page that does not open is "not checked", never a pass; the
// table missing (migration 0103 not applied) is "not set up", never an error. Nothing here touches a card or a website.
import { runSiteChecks, type CheckOpts, type CheckResult } from "@/lib/site-checks";
import { browserAvailable, withBrowserPage } from "@/lib/render-page";
import { svc } from "@/lib/service";
import { SITE_URL } from "@/lib/site-url";
import { validateRecipe } from "@/lib/kit-recipe";
import { BENCH_SHOPS } from "@/lib/kit-draft-sample";
import { benchLine, benchPlan, statusAfterBench, summarizeBench, type BenchResult, type BenchRun } from "@/lib/kit-bench";

/** The preview page's storage key and address (src/app/preview/kit-draft). */
export const BENCH_KEY = "kit-draft-bench";
const NAV_MS = 20_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Where the preview is opened: the quality gate's own switch (QUALITY_SITE_URL can point at this box itself). */
const base = () => (process.env.QUALITY_SITE_URL || SITE_URL).replace(/\/$/, "");
const checksIn = (opts: CheckOpts) => `(${runSiteChecks.toString()})(window, ${JSON.stringify(opts)})`;

/** PostgREST says the table is not there (migration 0103 not applied): 404 with PGRST205, or Postgres 42P01. */
export const kitTableMissing = (r: { status: number; text: string }) => r.status === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(r.text);

/** One drawing: the recipe on one sample shop at one width. Null when the page could not be opened or checked. */
async function drawOnce(json: string, shop: (typeof BENCH_SHOPS)[number], width: number): Promise<BenchRun | null> {
  let why = "";
  const res = await withBrowserPage(async (p): Promise<{ ready: boolean; drawn: boolean; checks: CheckResult }> => {
    await p.setUserAgent(`Mozilla/5.0 (${width < 600 ? "Linux; Android 14; Pixel 8" : "X11; Linux x86_64"}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 ${width < 600 ? "Mobile " : ""}Safari/537.36 ShubhoraQuality/1.0`);
    await p.setViewport(width < 600 ? { width, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { width, height: 900, deviceScaleFactor: 1 });
    await p.evaluateOnNewDocument((key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage off: the page says there is nothing to draw */ } }, BENCH_KEY, json);
    await p.setRequestInterception(true);
    p.on("request", (r) => (r.resourceType() === "media" ? r.abort().catch(() => undefined) : r.continue().catch(() => undefined)));
    await p.goto(`${base()}/preview/kit-draft?shop=${shop.key}`, { waitUntil: "networkidle2", timeout: NAV_MS });
    // The recipe is read in an effect: the page marks itself when it has drawn (or has decided there is nothing to draw).
    await p.waitForFunction(() => !!document.querySelector("[data-kit-ready]") || !!document.querySelector("[data-nextjs-dialog]"), { timeout: NAV_MS }).catch(() => undefined);
    await p.evaluate(async () => {
      try { await document.fonts?.ready; } catch { /* ignore */ }
      document.querySelectorAll("[data-reveal]").forEach((e) => e.classList.add("in"));
      const wait = Promise.all(Array.from(document.images).map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); }))));
      await Promise.race([wait, new Promise((r) => setTimeout(r, 4000))]);
    });
    await sleep(250);
    const seen = (await p.evaluate(() => ({ ready: !!document.querySelector("[data-kit-ready]"), drawn: !!document.querySelector("[data-draft]") }))) as { ready: boolean; drawn: boolean };
    const checks = (await p.evaluate(checksIn({ width, home: false, lang: shop.hi ? "hi" : "en", own: shop.own }))) as CheckResult;
    return { ...seen, checks };
  }, (e) => { why = e instanceof Error ? e.message : String(e); });
  if (!res || !Array.isArray(res.checks?.issues)) {
    if (why) console.log("[kit-bench] not drawn", shop.key, width, why.slice(0, 200));
    return null;
  }
  // A crash is a result (the worst one). A page that never marked itself ready and did not crash was not checked at all.
  const crashed = res.checks.issues.some((i) => i.rule === "crash");
  if (!res.ready && !crashed) return null;
  return { shop: shop.key, width, drawn: res.drawn || crashed, issues: res.checks.issues };
}

export type BenchOutcome =
  | { ok: true; bench: BenchResult }
  /** no-browser: this box cannot draw (local dev) · unsafe: the recipe does not pass the rules · failed: no drawing could be opened. */
  | { ok: false; why: "no-browser" | "unsafe" | "failed" | "not-found" | "not-set-up"; detail: string };

/** Draws one recipe on every sample shop at every width and returns the result. Never throws. */
export async function benchRecipe(input: unknown): Promise<BenchOutcome> {
  const v = validateRecipe(input);
  if (!v.ok) return { ok: false, why: "unsafe", detail: `The recipe does not pass the rules: ${v.errors.slice(0, 3).join("; ")}` };
  if (!browserAvailable()) return { ok: false, why: "no-browser", detail: "This server has no browser to draw with (local dev without CHROME_PATH), so the bench cannot run here." };
  const json = JSON.stringify(v.recipe);
  const runs: BenchRun[] = [];
  try {
    for (const p of benchPlan(BENCH_SHOPS)) {
      const r = await drawOnce(json, BENCH_SHOPS.find((s) => s.key === p.shop)!, p.width);
      if (r) runs.push(r);
    }
  } catch (e) {
    console.log("[kit-bench] failed", e instanceof Error ? e.message : e);
  }
  if (!runs.length) return { ok: false, why: "failed", detail: "The bench could not open its preview page, so nothing was checked. Try again in a minute." };
  return { ok: true, bench: summarizeBench(runs, BENCH_SHOPS) };
}

type Row = { id: string; recipe: unknown; status: string };

/** Benches the stored draft and keeps the result on its row (`bench`, and `benched` / `new` for an open draft). The row is read again
 *  just before the save, so a decision Super Admin made while the browser ran is never undone. */
export async function runDraftBench(id: string): Promise<BenchOutcome> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, why: "not-found", detail: "Draft not found." };
  const cur = await svc<Row[]>(`kit_drafts?id=eq.${id}&select=id,recipe,status&limit=1`);
  if (!cur.ok) return kitTableMissing(cur) ? { ok: false, why: "not-set-up", detail: "The kit's tables are not in the database yet (migration 0103)." } : { ok: false, why: "failed", detail: "Could not read the draft." };
  const row = cur.data?.[0];
  if (!row) return { ok: false, why: "not-found", detail: "Draft not found." };
  const t0 = Date.now();
  const out = await benchRecipe(row.recipe);
  if (!out.ok) { console.log("[kit-bench]", id, out.why); return out; }
  const fresh = (await svc<Row[]>(`kit_drafts?id=eq.${id}&select=id,recipe,status&limit=1`)).data?.[0];
  if (!fresh) return { ok: false, why: "not-found", detail: "The draft was removed while the bench ran." };
  const status = statusAfterBench(fresh.status, out.bench);
  const w = await svc(`kit_drafts?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ bench: out.bench, ...(status !== fresh.status ? { status } : {}) }) });
  console.log("[kit-bench]", id, benchLine(out.bench), `${Math.round((Date.now() - t0) / 1000)} s`, w.ok ? "saved" : `not saved ${w.status}`);
  if (!w.ok) return { ok: false, why: "failed", detail: "The bench ran but its result could not be saved." };
  return out;
}

/** Kept on globalThis: each route may get its own copy of this module, and the runs must share one line. */
const reg = ((globalThis as { __kitBench?: { waiting: Set<string>; chain: Promise<unknown> } }).__kitBench ??= { waiting: new Set(), chain: Promise.resolve() });

/** Benches a draft in the background, right after it was stored. Never throws, never waits. `KIT_BENCH=0` turns this off (the
 *  inbox's "Run the check" button still works); without a browser nothing is queued. */
export function queueDraftBench(id: string | null | undefined): void {
  if (!id || !browserAvailable() || process.env.KIT_BENCH === "0" || reg.waiting.has(id)) return;
  reg.waiting.add(id);
  const t = setTimeout(() => {
    reg.chain = reg.chain.then(() => runDraftBench(id)).catch((e) => console.log("[kit-bench] failed", id, e instanceof Error ? e.message : e)).finally(() => reg.waiting.delete(id));
  }, 1500);
  t.unref?.();
}
