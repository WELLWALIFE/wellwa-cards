// POST (bearer) BuildRequest { facts, products: BuildRow[] } → BuildResponse { ok, card, checks, missing, siteRead? }.
// (Older clients send the facts flat in the body; that still works.)
//
// Builds the V-Card from everything the owner already told us (setup, saved facts, saved products, approved
// reviews) plus this form:
//   1. saves the typed product rows to poster_products (never deletes; never touches benefits or offers) and the
//      facts to poster_profiles.card_facts, so a rebuild, the website and the posters all start from them;
//   2. reads the owner's own website — its text, and (site-import.ts) its logo, cover and gallery pictures and its
//      products with price, photos and specifications, all copied into our bucket and added where the owner has
//      nothing yet (owner's call, 27 Sep 2026) — and, for branded products, the maker's public details;
//   3. ONE cheap text-AI call writes the wording only (card-ai.ts);
//   4. code lays the card out (card-compose.ts) — prices, photos, timings and trust tiles are the owner's, never AI's.
// The card is returned, not saved: the owner checks it and publishes. Free; rate-limited.
// The build runs as a job (card-jobs.ts): it carries on when the screen is closed, a second tap joins it, and the
// finished card waits on the server until the phone takes it.
import { stockBlocked } from "@/lib/stock-block";
import { researchTrade, researchText } from "@/lib/trade-research";
import { NextResponse, after } from "next/server";
import { claim, currentJob, jobView, startJob, touch, type BuildStage, type CardJob } from "@/lib/card-jobs";
import { finishOrder, hasRunningPackage } from "@/lib/site-order-server";
import { finishPreview, takePreviewBuild } from "@/lib/site-preview-server";
import { notify } from "@/lib/notify";
import { bannerKeys } from "@/lib/banners-server";
import { rateLimited } from "@/lib/api-security";
import { restAsService, userFromRequest, stockEngineMod, posterQuota } from "@/lib/poster-server";
import { writeCard, fillThinText, type CardBrief, type CardCopy } from "@/lib/card-ai";
import { toneLine } from "@/lib/site-taste";
import { textAudit, applyThinText } from "@/lib/card-text";
import { readOwnSite, readReference } from "@/lib/reference-site";
import { dealerEnrich, importSite, siteImportText, storeSiteMedia, type SiteImport, type StoredSite } from "@/lib/site-import";
import { cleanStyle, lookIsBlank } from "@/lib/site-style";
import { lookupProducts } from "@/lib/product-lookup";
import { DETAILS_NOT_READ, brandFitsTrade, changeFacts, isOwnMedia, layOver, loadCardInputs, loadProducts, ownMediaFacts, patchBusinessMeta, tradeLabelOf } from "@/lib/card-inputs";
import { matchCategory } from "@/lib/category-match";
import { categoryOf } from "@/lib/poster-categories";
import { recipeFor, tradeDataFor } from "@/lib/site-recipes";
import { partsOf } from "@/lib/trade-parts";
import { partData } from "@/lib/trade-data/parts";
import { designSite, differentFrom, fallbackLooks } from "@/lib/site-designer";
import { logoColor } from "@/lib/media/logo-color";
import { tradeStyle } from "@/lib/site-recipes";
import { auditCard } from "@/lib/card-audit";
import { bannerFocus } from "@/lib/media/photo-focus";
import { IMG_MODEL, bannerSet, referenceImages } from "@/lib/media/ai-image";
import { writeSlides } from "@/lib/site-slides";
import { pool, stockPhotoForProduct, usedPhotoIds } from "@/lib/media/product-stock";
import { logImages } from "@/lib/ai-usage";
import { screenshotCard } from "@/lib/render-page";
import { queueQualityGate, siteCardOf } from "@/lib/site-quality-gate-server";
import { queueKitAutoSection } from "@/lib/kit-approved-server";
import { queueKitBuildDraft } from "@/lib/kit-build-drafts-server";
import { reviewDesign } from "@/lib/design-review";
import { applyEdits } from "@/lib/card-edits";
import { SITE_URL } from "@/lib/site-url";
import { googleRow } from "@/lib/google-server";
import { isBridalTrade } from "@/lib/site-advanced-archetypes";
import { composeCard, factsText, productName, mergeRefresh, addStockMedia, cityCase, ownOfferings } from "@/lib/card-compose";
import { BOOKING_CATEGORIES, MAX_GALLERY_PHOTOS, MAX_WRITE_AGAIN_PHOTOS, mergeFacts, writeAgainCredits, type BuildResponse, type SavedProduct, type WriteAgainWant } from "@/lib/card-facts";
import { isShubhoraHost } from "@/lib/site-role";
import { hasPaidPlan } from "@/lib/site-access";
import type { Card } from "@/lib/types";

// A site that has to be rendered page by page takes longer to read than one that hands over its HTML —
// wellwalife.com measured 74s before the browser was shared, and Apache on this box allows 300s.
export const maxDuration = 285;

const S = (v: unknown, n: number) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim().slice(0, n);
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : {});
/** p, or null after ms (the promise keeps running but is no longer waited for). */
const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((res) => setTimeout(() => res(null), ms))]);
/** Six of the pool in an order fixed by the seed (a small hash), so a business keeps its pictures across rebuilds. */
function pickSix<T>(list: T[], seed: string, n = 6): T[] {
  if (list.length <= n) return list;
  let h = 2166136261;
  for (const ch of seed.toLowerCase()) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; const j = h % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, n);
}
/** A measured page background that reads as dark. */
const luminanceDark = (hex: string | undefined) => { const n = parseInt(String(hex ?? "").replace("#", ""), 16); if (!Number.isFinite(n)) return false; const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45; };

type Row = { id: string; name: string; brand: string; price: string; photo: string; studio: boolean };

/** A product write. Until migration 0050 has run, PostgREST refuses price/mrp/brand, so it is sent once more
 *  without them (the card still shows what was typed). Returns the row id, or null when it could not be saved. */
async function writeProduct(path: string, method: "POST" | "PATCH", body: Obj): Promise<string | null> {
  const send = (b: Obj) => restAsService<{ id: string }[]>(path, { method, headers: { Prefer: "return=representation" }, body: JSON.stringify(b) });
  let r = await send(body);
  if (!r.ok && r.status === 400 && /\b(price|mrp|brand)\b/i.test(r.text)) {
    const rest = { ...body };
    delete rest.price; delete rest.mrp; delete rest.brand;
    r = await send(rest);
  }
  return r.ok ? r.data?.[0]?.id ?? null : null;
}

type Me = { id: string; token: string };
type Done = { status: number; body: unknown };
const answer = (body: unknown, status = 200): Done => ({ status, body });

/** GET (bearer) → this account's latest build: { job: null } or { job, state, stage, elapsed, status?, result? }.
 *  The phone asks every few seconds while it waits, and once on opening (a build left running, or finished while
 *  the screen was closed, is picked up). */
export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const job = await currentJob(me.id);
  // The free preview's build (lib/site-preview-server.ts) is kept by the server, never handed to the phone: the Make screen could put it
  // live without the payment.
  if (!job || job.preview) return NextResponse.json({ job: null });
  touch(me.id);
  return NextResponse.json(jobView(job));
}

/** POST (bearer):
 *   { claim: <job id> }       — the phone has taken that finished build; it is not offered again;
 *   { async: true, ...build } — starts the build (or joins the one already running) and answers at once with the job;
 *   { ...build }              — older phones: the same, but the answer waits for the finished card. */
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = obj(await request.json().catch(() => null));
  if (typeof b.claim === "string") return NextResponse.json({ ok: await claim(me.id, b.claim) });

  // A second tap while a build runs joins it — never a second paid build (owner's call, 5 Oct 2026).
  const running = await currentJob(me.id);
  // A running free-preview build (Part 5) is never joined by a request that would wait for its result: its content goes only to
  // site_previews and is drawn only at /preview/<token>. The answer says it runs (jobView carries no result for a preview job);
  // finishPreview makes it live if the account has paid meanwhile.
  if (running?.state === "running" && running.preview) return NextResponse.json({ ...jobView(running), joined: true }, { status: 202 });
  if (running?.state !== "running") {
    // Keyed on the logged-in owner alone: an IP from X-Forwarded-For is whatever the caller sent, so mixing it
    // in would hand anybody a fresh bucket (and a new one every time a phone changes mobile tower).
    if (rateLimited(`card-build:${me.id}`, 6, 60 * 60_000)) {
      return NextResponse.json({ error: "You have made your V-Card 6 times in the last hour. Please try again in an hour." }, { status: 429 });
    }
  }
  // A paid order (lib/site-order.ts): when the build ends the website is saved and held by the server itself — the owner is not asked
  // to look, choose or publish — and a Premium order's design is started with this same session.
  const order = b.order === true;
  // The ONE free preview (Part 5, lib/site-preview-server.ts): allowed without payment only while the account's own preview row waits
  // for its build (startPreview made it, after the limits). Never a general bypass: any other unpaid build still answers 402.
  const preview = !order && b.preview === true && running?.state !== "running" && await takePreviewBuild(me.id);
  // Nothing is made before the payment (owner, 16 Nov 2026): no website package and no paid plan → no AI build at all, only the plans.
  if (running?.state !== "running" && !preview && !(await hasRunningPackage(me.id)) && !(await hasPaidPlan(me.token, me.id))) {
    return NextResponse.json({ error: "Choose your website plan and pay first. Your website and card are made after the payment.", plan: true }, { status: 402 });
  }
  const origin = `http://127.0.0.1:${process.env.PORT || 3001}`;
  const premiumNext = (body: object = { mode: "apply", quiet: true }) => fetch(`${origin}/api/card/advanced`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` }, body: JSON.stringify(body) }).then(() => undefined);
  const { job, done, joined } = await startJob(me.id, { fresh: !!b.fresh, preview }, (step) => runBuild(me, b, step), preview ? (j) => finishPreview(j).then(() => undefined) : order ? (j) => finishOrder(j, premiumNext).then(() => undefined).finally(() => afterBuild(j, 2 * 60_000)) : (j) => tellOwner(j).finally(() => afterBuild(j, 10 * 60_000)));
  if (joined) console.log("[card] build joined", job.id, me.id);
  // A preview build always answers at once (never the old wait-for-the-card answer, which would hand the content to the phone).
  if (b.async === true || job.preview) {
    // The build outlives this answer; a graceful restart waits for it.
    if (!joined) after(() => done.then(() => undefined));
    return NextResponse.json({ ...jobView(job), joined }, { status: 202 });
  }
  // This phone is waiting on the line, so it needs no message when the build ends (unless it hangs up).
  const watching = setInterval(() => { if (!request.signal.aborted) touch(me.id); }, 5_000);
  const end = await done.finally(() => clearInterval(watching));
  // The old one-request answer: the phone that waited has its card, so the result is not offered again.
  if (!joined) await claim(me.id, end.id);
  return NextResponse.json(end.result, { status: end.status ?? 500 });
}

/** The quality gate (src/lib/site-quality-gate-server.ts) after a finished build, in the background: a paid order's website is saved
 *  by the server (its Premium design follows within a minute or two, and the check is then merged into one); an app build is saved
 *  by the owner from the phone, so the check waits longer and looks at whatever website is saved then. Never slows or fails the build. */
function afterBuild(job: CardJob, delayMs: number) {
  if (job.state !== "done") return;
  // Phase 7 (docs/kit-grows.md): with KIT_AUTO_SECTIONS=1 the new website is first given at most one fitting approved section from
  // the kit — a little before the gate looks, so the gate sees it. Off by default: then this line does nothing.
  siteCardOf(job.uid).then((id) => { queueKitAutoSection(id, Math.max(5_000, delayMs - 25_000)); queueKitBuildDraft(id, Math.max(9_000, delayMs - 21_000)); queueQualityGate(id, delayMs); }).catch(() => undefined);
}

/** The owner left the screen before the build finished: tell them it is ready (or that it failed). */
async function tellOwner(job: CardJob) {
  if (Date.now() - job.seenAt < 20_000) return;
  const ok = job.state === "done";
  await notify(job.uid, "website_ready", ok
    ? { title: "Your website is ready", body: "आपकी website तैयार है — देखने और live करने के लिए खोलें।", path: "/poster/card/build", ref: job.id,
        whatsappText: `*आपकी website तैयार है*\nYour website is ready. Open it to see it and make it live:\n\n${SITE_URL}/poster/card/build` }
    : { title: "Your website could not be made", body: "आपकी website नहीं बन पाई — खोलकर दोबारा try करें।", path: "/poster/card/build", ref: job.id, channels: ["push"] });
}

async function runBuild(me: Me, b: Obj, step: (s: BuildStage) => void): Promise<Done> {
  // Where the time goes (owner, 6 Nov 2026: "website banane me bahut time"): one "[card] timing" line per build, in seconds since start.
  const T0 = Date.now(); const timing: Record<string, number> = {};
  const mark = (k: string) => { timing[k] = Math.round((Date.now() - T0) / 100) / 10; };
  /* ---- inputs ---- */
  const inputs0 = await loadCardInputs(me);
  // Never a website from "nothing known": it would stand there without their details, and every typed product would go in a second time.
  if (!inputs0) return answer({ error: DETAILS_NOT_READ }, 503);
  mark("inputs");
  // "Both" (owner's call, 2 Oct 2026): Shubhora is presented only by the small icon / strip and its own hidden page.
  // Shubhora's plans, saved as products by an earlier "Sell Shubhora" choice, never go on a business's own card
  // (a Shubhora partner's own card — the business IS Shubhora — keeps them).
  const shubhoraBiz = /shubhora/i.test(`${inputs0.setup.business} ${inputs0.setup.person}`);
  const isShubhoraProduct = (p: { name?: string | null; brand?: string | null }) => /shubhora/i.test(`${p.name ?? ""} ${p.brand ?? ""}`);
  const inputs = shubhoraBiz ? inputs0 : (() => { const products = inputs0.products.filter((p) => !isShubhoraProduct(p)); return { ...inputs0, ownRows: inputs0.ownRows.filter((r) => !isShubhoraProduct(r)), products, brandProducts: inputs0.brandProducts && products.length > 0 }; })();
  let setup = inputs.setup;
  const sent = b.facts && typeof b.facts === "object" && !Array.isArray(b.facts) ? b.facts : b;
  // Only the owner's own uploads may be the shop banner or work photos (never a picture hot-linked from another site).
  let facts = ownMediaFacts(mergeFacts(inputs.facts, sent), me.id);

  const ownIds = new Set(inputs.ownRows.map((r) => r.id));
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const x of (Array.isArray(b.products) ? b.products : []).slice(0, 6)) {
    if (!shubhoraBiz && x && typeof x === "object" && isShubhoraProduct(x as { name?: string; brand?: string })) continue;
    const o = obj(x);
    const name = S(o.name, 60);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const photo = S(o.photo, 500);
    const own = isOwnMedia(photo, me.id);
    rows.push({
      id: typeof o.id === "string" && ownIds.has(o.id) ? o.id : "",
      name,
      brand: S(o.brand, 40),
      price: S(o.price, 60).replace(/^(?:₹|rs\.?|inr)\s*/i, "").slice(0, 30).trim(),
      photo: own ? photo : "",
      studio: own && o.studio === true,
    });
  }

  if (!setup.business && !setup.person) return answer({ error: "Add your name and business in the setup first." }, 400);

  /* ---- the owner's website: its text and everything else on it, started now (it takes the longest) ---- */
  // Their own site, or the brand's site of the products they sell as a dealer / distributor (then: products only),
  // or a REFERENCE site they like (owner's call, 30 Sep 2026): read for its look and tone only — its facts, pictures
  // and products are somebody else's, so nothing is imported from it and it is never the owner's "Website" link.
  const role = facts.website ? facts.websiteRole : "own";
  // The seller template leaves https://shubhora.com in the account's business.website; a business set up after
  // it must never have OUR site own-imported and come out named "Shubhora".
  const ownUrl = isShubhoraHost(setup.website) ? "" : setup.website;
  // …and the card facts' website too: https://shubhora.com there (the seller set-up leaves it) is never own-imported.
  const website = role === "reference" ? ownUrl : (isShubhoraHost(facts.website) ? "" : facts.website) || ownUrl;
  const refT0 = Date.now();
  const referenceP = role === "reference" && facts.website
    ? within(readReference(facts.website, { look: true }).catch(() => null), 130_000).then((r) => {
        // Reading a reference site means up to two browser visits; the old 45s window was cutting heavier
        // sites off and the card quietly got our default look. Logged, so a miss can be seen rather than guessed.
        console.log("[card] reference", JSON.stringify({ url: facts.website, read: !!r, look: !!r?.look, accent: r?.look?.accent ?? null, plan: r?.plan ? { hero: r.plan.hero, order: r.plan.order } : null, ms: Date.now() - refT0 }));
        return r;
      })
    : Promise.resolve(null);
  const siteP = website ? within(readOwnSite(website).catch(() => null), 120_000) : Promise.resolve(null);
  const importRole = role === "reference" ? "own" : role;
  // The set-up asks the dealer to confirm they are the brand's authorised dealer before importing its products;
  // accounts that chose the dealer chip before that box existed are let through, and noted.
  if (importRole === "dealer" && website && !facts.dealerAssertedAt) console.log("[card] dealer import without assertion", me.id, website);
  const importP: Promise<{ imp: SiteImport; stored: StoredSite } | null> = website
    ? within(importSite(website).then((imp) => (imp && importRole === "dealer" ? dealerEnrich(imp).catch(() => imp) : imp))
      .then(async (imp) => (imp ? { imp, stored: await storeSiteMedia(me.id, imp, importRole) } : null)).catch(() => null), 150_000)
    : Promise.resolve(null);

  /* ---- save the typed products (service role; NEVER delete) ---- */
  const used = new Set<string>();
  const plans = rows.map((row) => {
    const target = inputs.ownRows.find((p) => row.id && p.id === row.id && !used.has(p.id))
      ?? inputs.ownRows.find((p) => !used.has(p.id) && (p.name ?? "").trim().toLowerCase() === row.name.toLowerCase());
    if (target) used.add(target.id);
    return { row, target };
  });
  const savedIds = await Promise.all(plans.map(async ({ row, target }, i): Promise<string | null> => {
    const photoObj = row.photo ? { url: row.photo, view: row.studio ? "generated" : "front", role: row.studio ? "context" : "identity" } : null;
    if (target) {
      const patch: Obj = { name: row.name, brand: row.brand, price: row.price };
      if (photoObj && row.photo !== target.photo_url) {
        // The new photo goes first; the old ones stay. When the owner went back from a studio shot to their
        // original ("Use original"), that studio shot is dropped so it does not keep ranking first.
        const old = (Array.isArray(target.photos) ? target.photos : [])
          .filter((p) => !!p && typeof p.url === "string" && p.url !== row.photo && !(!row.studio && p.view === "generated" && p.url === target.photo_url));
        patch.photo_url = row.photo;
        patch.photos = [photoObj, ...old].slice(0, 6);
      }
      return writeProduct(`poster_products?id=eq.${target.id}&user_id=eq.${me.id}`, "PATCH", patch).then((id) => id ?? target.id);
    }
    return writeProduct("poster_products", "POST", {
      user_id: me.id, name: row.name, brand: row.brand, price: row.price,
      photo_url: row.photo || null, photos: photoObj ? [photoObj] : [],
      benefits: [], offer: "", category: "", active: true, sort: 100 + i,
    });
  }));

  /* ---- what the website gave: its products (new ones only), cover, gallery and logo where the owner has none ---- */
  const typedNames = new Set(rows.map((r) => r.name.toLowerCase()));
  if (website) step("website");
  const got = await importP;
  mark("site-import");
  if (got) {
    const { stored } = got;
    const have = new Set([...inputs.ownRows.map((r) => (r.name ?? "").trim().toLowerCase()), ...typedNames, ...facts.hidden]);
    const room = Math.max(0, 12 - Math.max(inputs.ownRows.length, rows.length));
    const fresh = stored.products.filter((p) => !have.has(p.name.toLowerCase())).slice(0, room);
    // A dealer sets their own selling price: the brand's price goes in as the MRP, the price stays for them to fill.
    const brandName = importRole === "dealer" ? (got.imp.name || "").slice(0, 40) : "";
    await Promise.all(fresh.map((p, i) => writeProduct("poster_products", "POST", {
      user_id: me.id, name: p.name.slice(0, 60), brand: brandName,
      price: importRole === "dealer" ? "" : p.price.slice(0, 30), mrp: (importRole === "dealer" ? p.mrp || p.price : p.mrp).slice(0, 30),
      photo_url: p.stored[0] ?? null, photos: p.stored.map((url) => ({ url, view: "front", role: "identity" })),
      benefits: p.specs.slice(0, 6), offer: "", category: "", active: true, sort: 200 + i,
    })));
    if (!facts.bannerUrl && stored.cover) facts = { ...facts, bannerUrl: stored.cover };
    if (facts.photos.length < 5 && stored.gallery.length) facts = { ...facts, photos: [...facts.photos, ...stored.gallery.filter((u) => !facts.photos.includes(u))].slice(0, 5) };
    // The owner's OWN site's logo is the business's logo: it wins over the form's, and always over Shubhora's
    // own brand art left on the account by the seller template (seen live as a Shubhora feather in the header
    // of a card rebuilt from wellwalife.com). A dealer's brand logo is used only when the dealer has none of their own.
    const formLogoIsOurs = /\/art\/brand\/shubhora-/i.test(setup.logo ?? "");
    if (stored.logo && (importRole === "own" || !setup.logo || formLogoIsOurs)) setup = { ...setup, logo: stored.logo };
    else if (formLogoIsOurs) setup = { ...setup, logo: "" };
  }

  /* ---- the owner's OWN website is the truth about the business ---- */
  // Seen live (1 Oct 2026): the account still carried an older set-up — "Hariom Furniture", trade furniture, a
  // furniture "about", abc@gmail.com — and the website given was haldirams.com. The build took only the NAME
  // from the site; the trade, the about and the contacts came from the form, and the card read "Sweets and
  // Furniture". A business's own website is its public, considered description of itself; where the form
  // disagrees, the website is right — the trade, the about, the address, the email, the timings, the links.
  const ownSite = importRole === "own" && got?.imp.name ? got.imp : null;
  let tradeSwitched = false;
  const siteIsNew = b.siteChanged === true;
  if (ownSite) {
    if (setup.nameFromSite !== false) setup = { ...setup, business: ownSite.name.slice(0, 80) };
    // The trade, from the site's own words (name and description first, then its ranges and products): a plain
    // keyword match that answers only when sure, and costs nothing. The owner's hand-picked trade (set after
    // seeing the site's) is never overridden.
    const siteWords = [ownSite.name, ownSite.description, ...ownSite.categories, ...ownSite.products.map((p) => p.name), ...ownSite.facts].join(" ");
    const guess = matchCategory(siteWords);
    const c = guess ? categoryOf(guess) : null;
    if (c && c.key !== setup.category && setup.categoryFromSite !== false) {
      setup = { ...setup, category: c.key, categoryLabel: c.en, persona: c.persona };
      tradeSwitched = true;
      console.log("[card] trade from site", JSON.stringify({ form: inputs.setup.category, site: c.key, url: ownSite.url }));
    }
    // The form's older notes are dropped when the site is new to this account, the trade changed, or the about
    // itself came from the site — never when a legacy owner wrote their own about for the same trade.
    const dropFormText = tradeSwitched || siteIsNew || setup.aboutFromSite === true;
    if (dropFormText) {
      setup = { ...setup, about: ownSite.description.slice(0, 1200) };
      facts = { ...facts, work: "", specialText: "", customers: [] };
    }
    // Contacts the site states become the card's real address / email / timings / links where the form has none
    // (and, for a site new to this account, the site's email and address win over an older form's).
    const a = ownSite.address;
    if (a.full && (!setup.address || siteIsNew || tradeSwitched)) setup = { ...setup, address: ([a.street, a.region, a.pin].filter(Boolean).join(", ") || a.full).slice(0, 200) };
    if (a.city && !setup.city) setup = { ...setup, city: a.city.slice(0, 60) };
    if (ownSite.email && (!setup.email || siteIsNew || tradeSwitched)) setup = { ...setup, email: ownSite.email.slice(0, 120) };
    if (ownSite.hours.length && !facts.hours) facts = { ...facts, hours: ownSite.hours.join("\n").slice(0, 120) };
    const so = ownSite.social;
    facts = { ...facts, social: {
      ...facts.social,
      instagram: facts.social.instagram || so.instagram,
      facebook: facts.social.facebook || so.facebook,
      youtube: facts.social.youtube || so.youtube,
    } };
    // What the site settled is written back to the account, so the posters, the footer line and the next
    // set-up visit agree with the card (best effort; the card is built either way).
    const metaPatch: Record<string, unknown> = {};
    if (tradeSwitched) Object.assign(metaPatch, { category: setup.category, categoryFromSite: true });
    if (dropFormText) Object.assign(metaPatch, { about: setup.about, aboutFromSite: true });
    if (setup.address !== inputs.setup.address) metaPatch.address = setup.address;
    if (setup.city !== inputs.setup.city) metaPatch.city = setup.city;
    if (Object.keys(metaPatch).length) void patchBusinessMeta(me.id, metaPatch);
  }

  // No website from blank details (owner, 16 Nov 2026: a paid demo account was built as "Demo1 · Business services" before its
  // details were filled): the work and the city must be known — typed, or read from the owner's own website above.
  if (!setup.category || !setup.city) return answer({ error: "Fill your business name, work and city first. Your website is made from these.", details: true }, 400);

  // Free or paid, read once: it decides where the card's pictures come from, and nothing that costs money
  // may run before this is known.
  const paidPlan = (await posterQuota(me.token, me.id).catch(() => ({ plan: "free" as const }))).plan !== "free";
  // The free plan is the digital card only (owner, 16 Oct 2026): a free build comes back with the website switched OFF, so the link
  // opens the card everywhere. The saved card keeps a website that is already on (mergeBuiltCard). Starter and the card plans
  // count as paid here, and a failed plan lookup counts as paid.
  const websiteOk = paidPlan || await hasPaidPlan(me.token, me.id);

  // "Write again" (owner's call, 4 Oct 2026): Premium only, and 5 credits a time — charged here, before anything
  // that costs money runs, and given back if the AI does not answer. A free account is told it is Premium.
  const fresh = b.fresh && typeof b.fresh === "object" ? (() => {
    const f = b.fresh as { style?: unknown; round?: unknown; wants?: unknown; note?: unknown };
    const wants = (Array.isArray(f.wants) ? f.wants : []).filter((w): w is WriteAgainWant => w === "look" || w === "layout" || w === "banner" || w === "photos" || w === "pictures" || w === "words");
    const note = S(f.note, 200);
    const imageNote = S((f as { imageNote?: unknown }).imageNote, 600), wordsNote = S((f as { wordsNote?: unknown }).wordsNote, 400);
    const photoCount = Math.max(1, Math.min(MAX_WRITE_AGAIN_PHOTOS, Math.round(Number((f as { photoCount?: unknown }).photoCount)) || 1));
    const photoMode: "add" | "replace" = (f as { photoMode?: unknown }).photoMode === "replace" ? "replace" : "add";
    const replaceUrls = (Array.isArray((f as { replaceUrls?: unknown }).replaceUrls) ? ((f as { replaceUrls: unknown[] }).replaceUrls) : []).filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u)).slice(0, MAX_GALLERY_PHOTOS);
    // Replacing chosen pictures: as many new ones as were tapped.
    const count = photoMode === "replace" && replaceUrls.length ? Math.min(MAX_WRITE_AGAIN_PHOTOS, replaceUrls.length) : photoCount;
    return { style: cleanStyle(f.style) ?? null, round: Math.max(1, Math.min(50, Number(f.round) || 1)), wants: wants.length ? wants : (note || imageNote || wordsNote) ? [] : (["look", "layout"] as WriteAgainWant[]), note, imageNote, wordsNote, photoCount: count, photoMode, replaceUrls };
  })() : null;
  // One credit per thing asked for (owner's call, 4 Oct 2026: "ek image = 1 credit, text = 1 credit, jitna kaam utne").
  // Pictures (banner, photos) are made and charged at Final by /api/card/banner; this build charges the rest.
  const wordWants = fresh ? fresh.wants.filter((w) => w !== "photos" && w !== "banner" && w !== "pictures") : [];
  const WRITE_AGAIN_CREDITS = fresh && (wordWants.length || fresh.note || fresh.wordsNote) ? writeAgainCredits(wordWants, `${fresh.note}${fresh.wordsNote}`) : 0;
  let refundWriteAgain: null | (() => Promise<unknown>) = null;
  if (fresh) {
    if (!paidPlan) return answer({ error: "Write again is part of the Growth Plan: a new look and new words each time. Your free website and card stay as they are.", plan: true }, 402);
    const ref = `write-again-${me.id.slice(0, 8)}-${Date.now()}`;
    const spend = WRITE_AGAIN_CREDITS === 0 ? { ok: true } : await restAsService("rpc/spend_credits", { method: "POST", body: JSON.stringify({ p_user: me.id, p_amount: WRITE_AGAIN_CREDITS, p_reason: "write-again", p_ref: ref }) });
    if (!spend.ok) return answer({ error: `Write again uses ${WRITE_AGAIN_CREDITS} credits. Add credits and try again — your website stays as it is.`, needCredits: WRITE_AGAIN_CREDITS }, 402);
    refundWriteAgain = () => restAsService("rpc/grant_credits", { method: "POST", body: JSON.stringify({ p_user: me.id, p_amount: WRITE_AGAIN_CREDITS, p_reason: "write-again-refund", p_ref: ref }) });
    console.log(`[card] write again: ${WRITE_AGAIN_CREDITS} credit(s)`, JSON.stringify({ wants: fresh.wants, photos: fresh.wants.includes("photos") ? `${fresh.photoCount} ${fresh.photoMode}` : undefined }), me.id);
  }

  /* ---- a reference website: pictures made in its look, of the owner's OWN trade ---- */
  // Never the reference site's own photographs — those are its owner's. Only used where the owner has
  // nothing of their own, so their photos always win and we never spend on someone who is already covered.
  // The brand the business lives on (owner's call, 4 Oct 2026: "Hyundai dealer → Hyundai cars in every picture"):
  // a dealer's brand from its site, else the one brand most of their products carry. Every picture, photo and
  // clip is then of that brand's kind of thing, not of the trade in general.
  const brand = (() => {
    if (importRole === "dealer" && got?.imp.name) return got.imp.name.slice(0, 40);
    const counts = new Map<string, number>();
    for (const p of inputs.ownRows) { const b = (p.brand ?? "").trim(); if (b && !/shubhora/i.test(b)) counts.set(b, (counts.get(b) ?? 0) + 1); }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return top && top[1] >= 2 && top[1] * 2 >= inputs.ownRows.length ? top[0].slice(0, 40) : "";
  })();
  if (brand) console.log("[card] brand", brand);
  // The trade's stock photos are fetched from here on — beside the paid pictures, the copy and the design, none of
  // which needs them (owner's call, 4 Oct 2026: the first build may take three minutes, but it must come out complete).
  const mediaP = (async () => {
    try {
      const st = await stockEngineMod();
      // The pool answers as soon as six photos are in (owner's call, 4 Oct 2026: "6 laga sakte ho, thoda time lag
      // jaaye to theek") and keeps filling to twelve in the background. A paid build has already spent up to 80 s on
      // its own pictures, so it waits a little less; the AI copy runs meanwhile either way.
      // The full pool — twelve photos, and the clip for a paid site — before the page is laid out; only at the wait's
      // end is a shorter pool accepted. Starting here, it overlaps the paid pictures (80 s) and the copy.
      const waitMs = 175_000;
      // A wedding-wear shop gets its own pool: "saree fabric shop" brought street stalls and washing lines (seen 16 Nov 2026).
      const bridal = isBridalTrade(setup.category || "", [setup.business, setup.categoryLabel, setup.about, facts.work, facts.specialText].filter(Boolean).join(" "));
      return await within(st.ensureCardMedia({ category: bridal ? "bridal" : setup.category || "other", label: bridal ? "bridal lehenga boutique" : setup.categoryLabel || "", brand, soon: 12, waitMs }), waitMs + 5_000);   // 12 is plenty for this build's six; the pool fills to 30 behind it
    } catch (e) { console.log("[card] stock media skipped:", e instanceof Error ? e.message : e); return null; }
  })();
  // Paid only (owner's call, 1 Oct 2026). Making a picture costs real money every time, so a free card
  // never triggers it: it gets the trade's stock photos instead — Pexels, free for commercial use, and
  // cached per trade, so one search serves everyone in that line of work and the card costs us nothing.
  // Every paid build whose owner has no photos of their own (owner's call, 3 Oct 2026): a banner and two
  // pictures of THEIR trade and city — in the liked website's mood when one was given, else in the trade's own
  // colour. The photo coach replaces them with real photos as soon as the owner adds some.
  // Premium (owner's call, 4 Oct 2026): the banner is always made by AI when the owner has none — their trade, their
  // city, their colour — and two more pictures only when they have fewer than two of their own. Free gets the
  // trade's stock photographs instead (below).
  const wantsBanner = !fresh || fresh.wants.includes("banner") || fresh.wants.includes("pictures");
  const wantsPhotos = !fresh || fresh.wants.includes("photos") || fresh.wants.includes("pictures");
  // "Write again" asking for a new banner / new photos: the ones an earlier build made (ref-N files) are let go, so
  // new ones are made; an owner's own photos always stay.
  // Files this build line made earlier: poster/<uid>/ref-N-<time>.png (storeImage).
  const madeByUs = (u: string) => /\/ref-\d+(-\d+)?\.(png|jpe?g|webp)(\?|$)/i.test(u);
  if (fresh && wantsBanner && facts.bannerUrl && madeByUs(facts.bannerUrl)) facts = { ...facts, bannerUrl: "" };
  // "Replace": exactly the pictures the owner tapped go (their own included — they chose them); with none tapped,
  // the gallery pictures AI made before go. "Add" (the default): everything stays and the new ones join.
  if (fresh && wantsPhotos && fresh.photoMode === "replace") {
    const gone = new Set(fresh.replaceUrls);
    facts = { ...facts, photos: gone.size ? facts.photos.filter((u) => !gone.has(u)) : facts.photos.filter((u) => !madeByUs(u)) };
    if (gone.size && facts.bannerUrl && gone.has(facts.bannerUrl)) facts = { ...facts, bannerUrl: "" };
  }
  // Premium (owner's call, 7 Oct 2026: "premium me pehle hi banner AI se banwao, perfect sa"): the banner is painted
  // in the build itself — their trade, their city, their colour — so the three looks are shown with it and the
  // website goes live with it. Gallery pictures, and every "Write again" picture (charged a credit each), still
  // wait for Final (/api/card/banner), and a free build gets the trade's stock photographs instead.
  // The trade research needs only the trade, the city and the name — all final by now — so it runs beside the Premium
  // banner (up to 80 s) instead of after it (it used to add up to 28 s on top).
  const researchP = within(researchTrade(setup.categoryLabel || setup.category, setup.city || undefined, [...(setup.business || setup.person || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)), 28_000).catch(() => null);
  let aiPhotos = 0;
  let aiBannerUrl = "";
  // A paid order (lib/site-order.ts; owner, 14 Nov 2026): the top of the website is THREE banners that slide, so the page moves — the
  // owner's own banner first when there is one, the rest painted by AI (the place, the goods, a customer being helped).
  const wordsOnly = b.words === true;   // a template's website that is paid: words only (lib/template-fill.ts), no banner is painted
  const orderBuild = b.order === true && !fresh && !wordsOnly;
  let slideBanners: string[] = [];
  if (orderBuild) {
    step("pictures");
    // A dealer: the brand's own product banners (dealerEnrich, seen by the AI) come before any painted one.
    const have = [...new Set([...(facts.bannerUrl ? [facts.bannerUrl] : []), ...(importRole === "dealer" ? got?.stored.banners ?? [] : [])])].slice(0, 3);
    const ref = role === "reference" && facts.website ? await referenceP : null;
    const made = await within(
      have.length >= 3 ? Promise.resolve([] as string[]) : bannerSet(me.id, {
        trade: setup.categoryLabel || setup.category || "", brand, city: setup.city || "",
        products: importRole === "dealer" ? (got?.stored.products ?? []).flatMap((p) => p.stored.slice(0, 1)).slice(0, 2) : [],
        dark: ref?.style?.dark ?? false, color: ref?.style?.colors?.[0] ?? ref?.look?.accent ?? categoryOf(setup.category)?.accent,
        count: 3 - have.length,
      }).catch(() => [] as string[]),
      110_000,
    ) ?? [];
    logImages("card-banner", IMG_MODEL, made.length);
    slideBanners = [...have, ...made].slice(0, 3);
    if (!facts.bannerUrl && made[0]) { aiPhotos = made.length; aiBannerUrl = made[0]; facts = { ...facts, bannerUrl: made[0] }; }
    console.log("[card] order banners", slideBanners.length, "of 3");
    mark("banner");
  } else if (importRole === "dealer" && (got?.stored.banners ?? []).length >= 2) {
    // A dealer's card that is not an order: the brand's product banners still slide at the top (nothing painted, nothing spent).
    slideBanners = [...new Set([...(facts.bannerUrl ? [facts.bannerUrl] : []), ...got!.stored.banners!])].slice(0, 3);
  }
  const makeBanner = paidPlan && !fresh && !facts.bannerUrl && wantsBanner && !orderBuild && !wordsOnly;
  if (makeBanner) {
    step("pictures");
    const ref = role === "reference" && facts.website ? await referenceP : null;
    const made = await within(
      referenceImages(me.id, {
        trade: setup.categoryLabel || setup.category || "", brand, city: setup.city || "",
        products: importRole === "dealer" ? (got?.stored.products ?? []).flatMap((p) => p.stored.slice(0, 1)).slice(0, 2) : [],
        dark: ref?.style?.dark ?? false, color: ref?.style?.colors?.[0] ?? ref?.look?.accent ?? categoryOf(setup.category)?.accent,
        banner: true, count: 1,
      }).catch(() => [] as string[]),
      80_000,
    ) ?? [];
    logImages("card-banner", IMG_MODEL, made.length);
    if (made[0]) { aiPhotos = 1; aiBannerUrl = made[0]; facts = { ...facts, bannerUrl: made[0] }; }
    console.log("[card] premium banner", made[0] ? "made" : "skipped");
    mark("banner");
  }
  void wantsPhotos;

  /* ---- save the facts ---- */
  if (facts.hidden.some((h) => typedNames.has(h))) facts = { ...facts, hidden: facts.hidden.filter((h) => !typedNames.has(h)) };
  { const made = facts; await changeFacts(me.id, (now) => layOver(now, inputs.facts, made)); } // best effort: the card is built either way
  // "Write again" (owner's call, 4 Oct 2026): the owner saw the look and wants another. The look they picked by
  // hand earlier would pin it, so this build sets it aside (it stays on record for the next ordinary build).
  if (fresh) { facts = { ...facts, style: undefined }; console.log("[card] write again: a different look", JSON.stringify({ avoid: fresh.style, round: fresh.round })); }

  /* ---- the products on the card: the typed rows first, then the rest (minus the ones the owner took off) ---- */
  // Not read just now: the ones read at the start (the typed rows are laid over them below), never a website without its products.
  const fits = brandFitsTrade(setup.category);
  const after0 = await loadProducts(me.id, setup.category) ?? { rows: inputs0.ownRows, products: inputs0.brandProducts && !fits ? [] : inputs0.products, brandProducts: inputs0.brandProducts && fits };
  // The brand fallback (no products of their own → their brand team's rows) is how the Shubhora plans reached a
  // school's website (2 Oct 2026): the demo profile sits on the Shubhora brand. Same rule as the owner's rows.
  const after = shubhoraBiz ? after0 : (() => { const products = after0.products.filter((p) => !isShubhoraProduct(p)); return { ...after0, products, brandProducts: after0.brandProducts && products.length > 0 }; })();
  const taken = new Set<string>();
  const list: SavedProduct[] = rows.map((row, i) => {
    const id = savedIds[i];
    const found = (id ? after.products.find((p) => p.id === id && !taken.has(p.id)) : undefined)
      ?? after.products.find((p) => !taken.has(p.id) && p.name.toLowerCase() === row.name.toLowerCase());
    if (found) taken.add(found.id);
    const base: SavedProduct = found ?? { id: id ?? "", name: row.name, brand: "", price: "", mrp: "", photo: "", images: [], offer: "", benefits: [] };
    // What the owner typed now wins (also when the new columns could not be saved yet); their chosen photo leads.
    const images = row.photo ? [row.photo, ...base.images.filter((u) => u.split("?")[0] !== row.photo.split("?")[0])].slice(0, 3) : base.images;
    return { ...base, name: row.name, brand: row.brand, price: row.price, images, photo: images[0] ?? "" };
  });
  const hidden = new Set(facts.hidden);
  for (const p of after.products) {
    if (list.length >= 12) break;
    if (taken.has(p.id) || typedNames.has(p.name.toLowerCase()) || hidden.has(p.name.toLowerCase()) || hidden.has(productName(p).toLowerCase())) continue;
    taken.add(p.id);
    list.push(p);
  }
  const brandProducts = after.brandProducts && !rows.length;

  /* ---- the owner's website text (+ what the import found) and the makers' public details ---- */
  const [siteText, info, referenceRaw] = await Promise.all([
    siteP,
    lookupProducts(list.filter((p) => p.brand).slice(0, 6).map((p) => ({ name: p.name, brand: p.brand }))),
    referenceP,
  ]);
  // A reference site that blocked the browser (or an empty page) measures as a blank: treat it as not read,
  // so the owner is told — rather than getting our default look with no word about why.
  const reference0 = referenceRaw && referenceRaw.look && lookIsBlank(referenceRaw.look) ? null : referenceRaw;
  // How far it is followed (CardFacts.referenceMode): "look" keeps the colours, letters and the style of the top only — no section order,
  // no enquiry form, none of its words; "same" tells the writer this business does the same work.
  const refMode = facts.referenceMode ?? "whole";
  const reference = !reference0 ? null
    : refMode === "look" ? { ...reference0, words: undefined, ...(reference0.plan ? { plan: { ...reference0.plan, order: [], sections: {}, form: undefined } } : {}) }
    : refMode === "same" ? { ...reference0, same: true } : reference0;
  const extra = got ? siteImportText(got.imp, importRole) : "";
  const joined = siteText ? (extra ? { ...siteText, text: `${siteText.text}\n${extra}`.slice(0, 11000) } : siteText) : got ? { url: got.imp.url, text: extra } : null;
  const site = joined ? { ...joined, dealer: importRole === "dealer" } : null;

  /* ---- the words (one AI call) ---- */
  const details = (ownSite
    ? `THIS BUSINESS'S OWN WEBSITE: ${ownSite.url}\nIts name, what it sells or does, and how it describes itself are to be taken from the website's own words below. Where the form details disagree with the website — including the trade named under "Trade" — the website is right: write the job title, the about and the services for the business the website actually describes.\n\n`
    : "") + factsText({ setup, facts, products: list, info, site });
  // The card's chat bot answers only in the owner's own words: the maker's web text may steer the wording
  // (the owner ticks it off under "Please check"), but it is never stored as something they said.
  const knowledge = `${factsText({ setup, facts, products: list, info: new Map(), site })}${fresh?.note ? `\n\nThe owner's request for this rewrite: ${fresh.note}` : ""}${fresh?.wordsNote ? `\n\nThe owner's request for the WORDS (follow it): ${fresh.wordsNote}` : ""}`;
  const business = setup.business || setup.person;
  // The business's own colour, from its logo (brand-identity): the website wears it unless the designer says no.
  // One colour question, not two (owner, 2 Nov 2026): the colour picked for the posters in the set-up ("Your posters' look") is the
  // website's colour too — unless this is a "write again" that asks for a new look.
  const wantsNewLook = !!fresh && fresh.wants.includes("look");
  const posterHex = wantsNewLook ? null : await restAsService<{ layout: { accent?: unknown } | null }[]>(`poster_profiles?user_id=eq.${me.id}&select=layout&order=is_default.desc,created_at.asc&limit=1`)
    .then((r) => { const a = r.data?.[0]?.layout?.accent; return typeof a === "string" && /^#[0-9a-f]{6}$/i.test(a.trim()) ? a.trim().toLowerCase() : null; }).catch(() => null);
  const logoHex = posterHex ?? await logoColor(setup.logo);
  if (logoHex) console.log("[card] logo colour", logoHex);
  // The city is printed in the hero chip, the footer line and the search data: "dharuhera" is tidied once here.
  if (setup.city && cityCase(setup.city) !== setup.city) setup = { ...setup, city: cityCase(setup.city) };
  const recipe = recipeFor(setup.category);
  const tdata = tradeDataFor(setup.category, facts.tradeAnswers);
  // The owner's standing on Google, if they have connected the profile (best effort — never fails a build).
  const gRow = await googleRow(me.id).catch(() => null);
  const gRating = gRow?.rating && gRow.review_count ? { avg: Number(gRow.rating), count: Number(gRow.review_count) } : null;
  const own = ownOfferings(setup.category, facts.tradeAnswers, tdata);
  /* ---- sample products (owner, 14 Nov 2026) ---- */
  // A shop with no products of its own yet still gets a full catalogue: the trade's usual items (what the owner ticked, else the
  // trade's own list), each with a stock photograph found by its name, no price. Only for trades whose website has a catalogue
  // (shops); a service business already shows its services, and an eatery's menu is its own. They are marked `sample` after the layout and go when the
  // owner adds a product. Never on "Write again" (the card on screen keeps what it has).
  const NOT_AN_ITEM = /whatsapp|exchange|trial|fitting|alteration|deliver|courier|catalog|order|booking|bulk|wholesale|home visit|parking|payment|emi\b|repair|service|support|warranty|gift wrap|custom|consult|advice|corporate|dine|takeaway|help /i;
  const sampleSeeds = !list.length && !brandProducts && !fresh && recipe.catalog === "products"
    ? (own.seeds?.length ? own.seeds : [
        ...(tdata?.services ?? []),
        // Every kind of work in the trade (its sub-categories), when the owner's own ticks give fewer than six: a saree and lehenga shop
        // showed three samples (live check, 14 Nov 2026).
        ...(partsOf(setup.category).length > 1 ? partData(setup.category, partsOf(setup.category).map((x) => x.key), tdata)?.services ?? [] : []),
      ]).filter((s, i, a) => !NOT_AN_ITEM.test(s.en) && a.findIndex((t) => t.en.toLowerCase() === s.en.toLowerCase()) === i).slice(0, 6) : [];
  const sampleRows: SavedProduct[] = sampleSeeds.length >= 3
    ? sampleSeeds.map((s) => ({ id: "", name: facts.lang === "hi" ? s.hi || s.en : s.en, brand: "", price: "", mrp: "", photo: "", images: [], offer: "", benefits: [] })) : [];
  const sampleNames = new Set(sampleRows.map((r) => r.name.toLowerCase()));
  // The photographs are looked for now, beside the writing and the design (each up to 45 s, three at a time); a name that finds none
  // takes one of the trade's own photos later.
  const samplePhotosP: Promise<(string | null)[]> = sampleRows.length ? (async () => {
    const urls: (string | null)[] = sampleRows.map(() => null);
    const skip = usedPhotoIds(me.id);
    await pool(sampleSeeds.slice(0, sampleRows.length), 3, async (s, i) => { const u = (await stockPhotoForProduct(me.id, s.en, setup.categoryLabel || setup.category || "", { skip, maxMs: 45_000 })).url; urls[i] = stockBlocked(u) ? null : u; });
    return urls;
  })().catch(() => sampleRows.map(() => null)) : Promise.resolve([]);
  const guide = tdata ? {
    catalog: recipe.catalog,
    explain: tdata.explain,
    // The owner ticked what they have (trade-questions.ts): the AI is told only those, never one they lack — and
    // what they typed themselves ("Other ✎") first, in their own words (owner's test, 5 Oct 2026).
    services: [...own.typed, ...(own.seeds ?? tdata.services).map((x) => `${x.en} — ${x.desc}`)],
    whyUs: tdata.whyUs.map((x) => x.en),
    steps: tdata.steps.map((x) => `${x.en} — ${x.desc}`),
    faq: tdata.faq.map((x) => x.q),
  } : undefined;
  // The designer starts first: it needs no research, so it runs beside the research and the writing (a build used to wait for them one after the other).
  const designT0 = Date.now();
  const liked = reference ? { url: reference.url, colors: reference.look?.accent ? [reference.look.accent, reference.look.bg] : reference.style?.colors, fonts: reference.look?.headFont ? [reference.look.headFont, reference.look.bodyFont ?? ""] : reference.style?.fonts, dark: reference.look ? luminanceDark(reference.look.bg) : reference.style?.dark, heroImage: reference.look?.heroImage ?? reference.style?.heroImage, sections: reference.look?.sections } : null;
  const designP = within(designSite({ setup, facts, products: list, reviews: inputs.reviewStats?.count ?? inputs.reviews.length, defaults: tradeStyle(setup.category, facts.lang, setup.business || setup.person || ""), liked, logoColor: logoHex, stockBanner: true, ...(fresh ? { avoid: fresh.style, round: fresh.round, wants: fresh.wants, request: fresh.note } : {}) }), 30_000);
  const research = await researchP;
  mark("research");
  const brief: CardBrief = {
    business,
    person: setup.person && setup.person !== business ? setup.person : undefined,
    // `category` is written straight into the card (job title, bot knowledge), so it stays a plain trade
    // name. With the owner's own website in hand the AI is told, in `details`, to take the trade from the
    // site; the form's pick remains only as the fallback label.
    category: setup.categoryLabel || "Business",
    city: setup.city || undefined,
    phone: setup.phone || undefined,
    email: setup.email || undefined,
    details,
    lang: facts.lang,
    persona: setup.persona,
    booking: BOOKING_CATEGORIES.has(setup.category),
    products: list.map(productName),
    ...(ownSite ? { ownSite: ownSite.url } : {}),
    // The trade's guide (site-recipes.ts): what to explain, the usual services, why-us, steps and questions —
    // so the AI writes a complete site for THIS trade, not the same four sections for every business.
    ...(guide ? { guide } : {}),
    // What the public web says about this trade in this city (best effort, cached, never holds the build).
    ...(research ? { research: researchText(research) } : {}),
    // The voice the owner chose in the first-time questions (lib/site-taste.ts): one line for the writer; nothing when it was skipped.
    ...(toneLine((b.taste as { tone?: unknown } | undefined)?.tone) ? { voice: toneLine((b.taste as { tone?: unknown }).tone) } : {}),
  };
  // The designer AI (site-designer.ts) plans the look for THIS business — palette, fonts, hero, corners, section
  // order — beside the copy-writer. Not when a reference website sets the look. Never holds the build: slow or
  // down, the trade's default look stands.
  step("writing");
  let copy: CardCopy;
  try { copy = await writeCard(brief, reference); mark("writing"); } catch { await refundWriteAgain?.().catch(() => undefined); return answer({ error: "The AI did not respond. Please try again." }, 502); }
  const design0 = await designP;
  mark("design");
  // A rejected look never comes back: the plan is made to differ from it, whatever the designer said (or did not).
  const design = fresh ? differentFrom(design0, { setup, facts, products: list, reviews: inputs.reviewStats?.count ?? inputs.reviews.length, defaults: tradeStyle(setup.category, facts.lang, setup.business || setup.person || ""), liked, logoColor: logoHex, stockBanner: true, avoid: fresh.style, round: fresh.round, wants: fresh.wants, request: fresh.note }) : design0;
  console.log("[card] design", JSON.stringify({ used: !!design, ms: Date.now() - designT0, ...(design ? { style: design.style, order: design.order ?? null, why: design.why } : {}) }));

  /* ---- the layout (code) ---- */
  const { card, checks, missing: composed } = composeCard({
    setup, facts, products: list.length || brandProducts ? list : sampleRows, brandProducts, reviews: inputs.reviews, reviewStats: inputs.reviewStats,
    copy, info, siteUrl: site?.url ?? null, details: knowledge, bannerKeys: bannerKeys(),
    reference: reference ? { url: reference.url, style: reference.style, look: reference.look, plan: reference.plan } : null,
    design,
    logoColor: logoHex,
    googleRating: gRating,
    ...(ownSite ? { builtFrom: "own-site" as const, tradeSwitched } : {}),
  });
  // refresh: the owner's existing card comes along and only its empty parts are filled (see mergeRefresh).
  const current = b.refresh === true && b.current && typeof b.current === "object" && Array.isArray((b.current as { pages?: unknown }).pages) ? (b.current as Parameters<typeof mergeRefresh>[0]) : null;
  let built = current ? mergeRefresh(current, card) : card;
  // Their OWN website (not a dealer's brand site, not a reference): the assistant sends customers that link (owner,
  // 28 Oct 2026: "AI uski website hi send kare"). A site already set by hand in Train AI stays.
  const ownLink = role === "own" && website && !isShubhoraHost(website) ? (/^https?:\/\//i.test(website) ? website : `https://${website}`) : "";
  if (ownLink && !built.botSite?.trim()) built = { ...built, botSite: ownLink };
  // "Write again" without new words: the current card's words and pages stayed (mergeRefresh); the look and the
  // layout the owner asked for come from the fresh plan all the same.
  if (fresh && current && built.site && card.site) {
    const site0 = built.site;
    built = { ...built, site: { ...site0, style: card.site.style, ...(fresh.wants.includes("layout") && card.site.home ? { home: card.site.home } : {}), ...(wantsBanner ? { hero: card.site.hero ?? site0.hero } : {}) }, ...(wantsBanner ? { coverUrl: card.coverUrl } : {}) };
  }
  // A banner made for a Premium build goes on top (owner, 4 Oct 2026: "premium banaya, main top banner nahi bana"):
  // a hero that would not show it (split, stage, minimal, grid) becomes the photo hero — unless the owner picked
  // the hero by hand.
  if (aiBannerUrl && built.site && !facts.style?.hero && !["photo", "editorial"].includes(built.site.style?.hero ?? "")) {
    built = { ...built, coverUrl: aiBannerUrl, site: { ...built.site, style: { ...(built.site.style ?? {}), hero: "photo" }, hero: { ...(built.site.hero ?? { headline: setup.business, sub: "" }), imageUrl: aiBannerUrl } } };
    console.log("[card] hero → photo (AI banner on top)");
  }
  // Real photos + a short clip of the trade where the owner has none (cached per trade; ~20 s the first time).
  let stockUrls: string[] = [];
  try {
    const pool = await mediaP;
    // This business's six from the trade's pool of twelve, by its name: the same shop gets the same pictures on
    // every rebuild, the next shop of the trade gets different ones (owner's call, 4 Oct 2026).
    const media = pool ? { ...pool, photos: pickSix(pool.photos.filter((ph: { url?: string }) => !stockBlocked(ph.url)), `${setup.business}|${setup.person}|${setup.city}${fresh && wantsPhotos ? `|r${fresh.round}` : ""}`) } : null;
    stockUrls = media?.photos.map((p) => p.url) ?? [];
    // Free plan (owner's call, 23 Sep 2026): no made-for-you video on the card — only the photos; the clip comes with the plan.
    // Videos that a template carries (the Shubhora seller card's demos) are part of the template and stay.
    if (media) built = addStockMedia(built, paidPlan ? media : { ...media, clip: null }, facts.lang);
    if (media?.photos.length) {
      const photo = media.photos[0].url;
      // A card with no banner of its own gets one from those same stock photos, so it never opens bare — and the
      // fixed drawn banner of the trade gives way to a real photograph of it, different for each business.
      if (!built.coverUrl || /\/api\/stock\/banners\//.test(built.coverUrl)) built = { ...built, coverUrl: photo };
      // The website hero chose its picture at compose time, before these photos existed, so it fell back to
      // the logo — a mobile shop's website opened on a logo in a box with real phone photos further down.
      // A hero with no photograph takes the first one now.
      const heroImg = built.site?.hero?.imageUrl ?? "";
      const isLogo = !heroImg || heroImg === setup.logo || /\/art\/brand\//i.test(heroImg) || /logo/i.test(heroImg) || /\/api\/stock\/banners\//.test(heroImg);
      if (isLogo && built.site?.hero) built = { ...built, site: { ...built.site, hero: { ...built.site.hero, imageUrl: photo } } };
    }
    // The website opens on a banner (owner's call, 4 Oct 2026: "hero banner nahi aa raha"): with a real photograph
    // as the cover, a hero that would never show it (split, stage, minimal) becomes the photo hero — unless the
    // owner picked the hero by hand. Grid, person and marquee keep their own pictures.
    const cover = built.coverUrl ?? "";
    const realCover = !!cover && !/\/art\/cover-|\/art\/brand\/|\/api\/stock\/banners\//.test(cover);
    const heroNow = built.site?.style?.hero ?? "";
    if (realCover && built.site && !facts.style?.hero && (!heroNow || ["split", "stage", "minimal"].includes(heroNow))) {
      built = { ...built, site: { ...built.site, style: { ...(built.site.style ?? {}), hero: "photo" }, hero: { ...(built.site.hero ?? { headline: setup.business, sub: "" }), imageUrl: cover } } };
      console.log("[card] hero → photo (cover on top)", heroNow || "unset");
    }
  } catch (e) { console.log("[card] stock media skipped:", e instanceof Error ? e.message : e); }
  // The three sliding banners of a paid order: each picture with its own big line (written from the finished card; plain lines of
  // the card's own when the writer is not there). Never over banners the owner already made.
  if (slideBanners.length >= 2 && built.site && (built.site.hero?.slides ?? []).length < 2) {
    const hero = built.site.hero ?? { headline: setup.business || setup.person || "", sub: "" };
    const lines = (await within(writeSlides(built as unknown as Card, false).catch(() => null), 25_000))
      ?? [{ headline: hero.headline, sub: hero.sub }, { headline: built.tagline || hero.headline, sub: "" }, { headline: `${setup.business || setup.person}${setup.city ? ` · ${setup.city}` : ""}`, sub: "" }].filter((x) => x.headline);
    const focusOfSlide = await within(Promise.all(slideBanners.slice(0, 3).map((u) => bannerFocus(u).catch(() => null))), 10_000).catch(() => null);
    const slides = slideBanners.map((imageUrl, i) => ({ ...(lines[i % lines.length] ?? { headline: hero.headline }), imageUrl, ...(focusOfSlide?.[i]?.focus ? { focus: focusOfSlide[i]!.focus } : {}) })).filter((x) => x.headline).slice(0, 3);
    if (slides.length >= 2) built = { ...built, site: { ...built.site, hero: { ...hero, slides } } } as typeof built;
    console.log("[card] order slides", slides.length);
  }
  // The reviews' place on a paid order's website (owner, 14 Nov 2026: the delivered design should look complete). No customer is
  // invented: three placeholders that say what will stand there, seen only by the owner in the design preview — visitors never get
  // them (site-ready.ts publicCard) — and replaced by the first real reviews.
  if (orderBuild && !built.pages.some((pg) => pg.blocks.some((bl) => bl.kind === "testimonials"))) {
    const hi = facts.lang === "hi";
    const item = (n: number) => ({ sample: true as const, rating: 0, name: hi ? `आपके ग्राहक का नाम ${n}` : `Your customer's name ${n}`, text: hi ? "यहाँ आपके ग्राहक की राय दिखेगी। अपने ख़ुश ग्राहकों से दो लाइन लिखवाएँ और app से जोड़ें।" : "Your customer's review will show here. Ask your happy customers for a line or two and add them from the app." });
    const block = { id: `rv-${Date.now().toString(36)}`, kind: "testimonials" as const, title: hi ? "ग्राहक क्या कहते हैं" : "What customers say", items: [item(1), item(2), item(3)] };
    const home = built.pages.findIndex((pg) => !pg.hidden);
    if (home >= 0) built = { ...built, pages: built.pages.map((pg, i) => (i === home ? { ...pg, blocks: [...pg.blocks, block] } : pg)) } as typeof built;
  }
  // The sample products take their photographs and their mark (see "sample products" above).
  if (sampleRows.length) {
    const found = (await within(samplePhotosP, 60_000)) ?? [];
    const spare = stockUrls.length ? stockUrls : [];
    const order = sampleRows.map((r) => r.name.toLowerCase());
    let n = 0;
    built = { ...built, pages: built.pages.map((pg) => ({ ...pg, blocks: pg.blocks.map((bl) => bl.kind !== "product" ? bl : { ...bl, items: bl.items.map((it) => {
      if (!sampleNames.has(it.name.toLowerCase())) return it;
      const i = order.indexOf(it.name.toLowerCase());
      const photo = found[i] ?? (spare.length ? spare[(n++) % spare.length] : "");
      return { ...it, sample: true, price: "", mrp: "", ...(photo ? { imageUrl: photo, images: [photo] } : {}) };
    }) }) })) } as typeof built;
    console.log("[card] sample products", sampleRows.length, "photos", found.filter(Boolean).length);
  }
  // The last look (card-audit.ts): the same stock photo in three places, a city-only map, a thin section, a
  // generic line — fixed in code; and what had to stand in for the owner's own material is reported.
  const audited = auditCard(built, { stockPhotos: stockUrls, city: setup.city, trade: tdata, lang: facts.lang });
  built = audited.card;
  // "Make it better" says what THIS build could not fill: the audit knows the card went out wearing stock
  // pictures of the trade, which no fixed checklist can tell.
  let missing = composed;
  if (audited.standIns.includes("stock-photos") && !missing.some((m) => m.key === "banner" || m.key === "ownPhotos")) {
    missing = [{ key: "ownPhotos" as const, label: "📷 Replace the stock photos with yours" }, ...missing].slice(0, 6);
  }
  if (audited.fixed.length) console.log("[card] audit", JSON.stringify(audited.fixed));
  // The text manager (card-text.ts): every section held to what a finished website needs. The trade's seeds fill
  // what they can; the spots only writing can fix go to ONE short AI ask; what that leaves gets a plain line
  // from the facts — the card never goes out thin.
  // The trade in words, never the list's "Other" (tradeLabelOf): "X is a business in Rewari", not "a other".
  const tctx = { trade: tdata, lang: facts.lang, business: brief.business, tradeLabel: tradeLabelOf(setup, facts.tradeAnswers), city: setup.city, ...(facts.since ? { since: facts.since } : {}) };
  let tx = textAudit(built, tctx);
  built = tx.card;
  if (tx.thin.length) {
    let answers: Record<string, string> = {};
    try { answers = await fillThinText(brief, tx.thin); } catch (e) { console.log("[card] text fill skipped:", e instanceof Error ? e.message : e); }
    built = applyThinText(built, answers, tx.thin, tctx);
    const again = textAudit(built, tctx);
    built = again.card;
    tx = { card: built, filled: [...tx.filled, ...again.filled, ...Object.keys(answers).map((k) => `written: ${k}`)], thin: again.thin };
  }
  mark("text");
  if (tx.filled.length) console.log("[card] text", JSON.stringify(tx.filled));
  if (tx.thin.length) console.log("[card] text still thin", JSON.stringify(tx.thin.map((t) => t.id)));
  // Where the banner's subject is (photo-focus.ts): the hero keeps it in view on every screen and puts the words
  // on the side the picture leaves empty. Skipped for drawn art, which has no subject to find.
  if (built.coverUrl && built.site?.hero && !/\/art\/cover-|\/art\/brand\//i.test(built.coverUrl)) {
    try {
      const f = await within(bannerFocus(built.coverUrl), 9_000);
      if (f) { built = { ...built, site: { ...built.site, hero: { ...built.site.hero, focus: f.focus, textSide: f.textSide } } }; console.log("[card] banner focus", f.focus, "text", f.textSide); }
    } catch (e) { console.log("[card] banner focus skipped:", e instanceof Error ? e.message : e); }
  }
  // The designer looks at the page it made (design-review.ts): the website is drawn in the browser on the server
  // and the picture goes back to the model, which fixes what only a look can catch. Bounded; the build never
  // waits on it for long, and a card with no review is simply the card as it was.
  step("checking");
  let designReview: BuildResponse["designReview"];
  try {
    // The look-over by screenshot is off unless asked for: on the server it failed to load the page ("1/10 — Page failed to load") and
    // only added up to 70 seconds to every build (owner, 14 Oct 2026: "bahut time lag raha hai").
    const shot = process.env.CARD_DESIGN_REVIEW === "1" ? await within(screenshotCard(built, SITE_URL), 40_000) : null;
    if (shot) {
      // The reviewer and the editor work on a published card's shape; the unsaved card lacks only its ids.
      const asCard = { id: "", username: "", plan: "free", active: true, views: 0, createdAt: "", ...built } as unknown as Card;
      const rv = await within(reviewDesign({ shot, card: asCard, lang: facts.lang, category: brief.category }), 30_000);
      if (rv) {
        const ed = rv.ops.length ? applyEdits(asCard, rv.ops, facts.lang) : null;
        if (ed) { const { id: _i, username: _u, plan: _p, active: _a, views: _v, createdAt: _c, ...rest } = ed.card; void _i; void _u; void _p; void _a; void _v; void _c; built = rest as typeof built; }
        designReview = { score: rv.score, notes: rv.notes, fixed: ed?.notes ?? [] };
        console.log("[card] design-review", rv.score + "/10", JSON.stringify({ notes: rv.notes, fixed: ed?.notes ?? [] }));
        // Whatever the review did, the banner stays on top (owner's call, 4 Oct 2026: "top banner banwao, premium
        // me") — a Premium build's AI banner, or any real photograph that is the cover.
        const cv = built.coverUrl ?? "";
        const realCv = !!cv && !/\/art\/cover-|\/art\/brand\/|\/api\/stock\/banners\//.test(cv);
        const h = built.site?.style?.hero ?? "";
        if ((aiBannerUrl || realCv) && built.site && !facts.style?.hero && !["photo", "editorial"].includes(h)) {
          built = { ...built, site: { ...built.site, style: { ...(built.site.style ?? {}), hero: "photo" }, hero: { ...(built.site.hero ?? { headline: setup.business, sub: "" }), imageUrl: aiBannerUrl || cv } } };
          console.log("[card] hero → photo (banner kept on top after review)", h || "unset");
        }
      } else console.log("[card] design-review: no verdict");
    } else console.log("[card] design-review: no screenshot");
  } catch (e) { console.log("[card] design-review skipped:", e instanceof Error ? e.message : e); }
  // The three looks: the designer's, or the trade's mood brief's when the designer gave none. A card with no blueprint of
  // its own wears the first look from the start — the preview showed it as a plain cover under a "Bento" tick (6 Oct 2026).
  const looks = design?.looks ?? fallbackLooks({ setup, defaults: { ...tradeStyle(setup.category, facts.lang, setup.business || setup.person || ""), ...(built.site?.style ?? {}) } });
  if (built.site && !built.site.style?.blueprint && looks[0]) built = { ...built, site: { ...built.site, style: { ...(built.site.style ?? {}), ...looks[0].style, blueprint: looks[0].blueprint } } };
  if (!websiteOk && built.site) built = { ...built, site: { ...built.site, enabled: false } };
  const out: BuildResponse = {
    ok: true, card: built, checks, missing,
    ...(audited.standIns.length ? { standIns: audited.standIns } : {}),
    ...(tx.filled.length || tx.thin.length ? { text: { filled: tx.filled, thin: tx.thin.map((t) => t.where) } } : {}),
    ...(website ? { siteRead: !!site } : role === "reference" && facts.website ? { siteRead: !!reference } : {}),
    // What the site actually yielded, so the builder can say so instead of leaving the owner wondering why
    // their products did not come across.
    ...(website && importRole !== "dealer"
      ? { siteFound: { products: got?.stored.products.length ?? 0, photos: (got?.stored.gallery.length ?? 0) + (got?.stored.cover ? 1 : 0) } }
      : {}),
    ...(aiPhotos ? { aiPhotos } : {}),
    ...(designReview ? { designReview } : {}),
    ...(design ? { design: { style: design.style, ...(design.order ? { order: design.order } : {}), why: design.why } } : {}),
    looks,
  };
  mark("done");
  console.log("[card] timing", JSON.stringify(timing), me.id);
  return answer(out);
}
