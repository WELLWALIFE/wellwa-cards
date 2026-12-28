import { partsLabel } from "@/lib/trade-parts";
import "server-only";
// Everything the owner already told us, in one place, for "Make your V-Card": the setup (auth metadata + poster
// profile), the saved card facts, their products (or their brand's, when they have none), and approved reviews.
// Used by GET/PATCH /api/card/facts and POST /api/card/build.
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { restAsService } from "@/lib/poster-server";
import { listMark, type ProductSync } from "@/lib/card-products";
import { categoryOf } from "@/lib/poster-categories";
import { noClaims } from "@/lib/product-lookup";
import { normalizeFacts, type CardFacts, type SavedProduct, type SetupInfo } from "@/lib/card-facts";
import { aboutNamesOther } from "@/lib/own-words";
import { cutSentence } from "@/lib/cut";

type Meta = {
  display_name?: string; full_name?: string; phone?: string; contact_email?: string;
  business?: { name?: string; role?: string; reach?: string; category?: string; trade?: string; city?: string; address?: string; about?: string; website?: string; gstin?: string; map?: string; nameFromSite?: boolean; categoryFromSite?: boolean; aboutFromSite?: boolean };
};
type ProfileRow = { id: string; name: string | null; phone: string | null; photo_url: string | null; logo_url: string | null; city: string | null; category: string | null; persona: string | null; card_facts?: unknown };
type Photo = { url?: unknown; view?: unknown; role?: unknown };
/** A poster_products row as read here. price, mrp and brand exist once migration 0050 has run. */
export type ProductRow = { id: string; name: string; photo_url: string | null; photos: Photo[] | null; benefits: unknown; offer: string | null; price?: string | null; mrp?: string | null; brand?: string | null; category?: string | null };
export type Review = { name: string; city: string; text: string; rating: number };

export type CardInputs = {
  setup: SetupInfo;
  profileId: string | null;
  facts: CardFacts;
  products: SavedProduct[];
  brandProducts: boolean;
  /** Approved reviews, newest first, at most 12. */
  reviews: Review[];
  /** Count and average rating of ALL approved reviews (reviews above is only the newest 12). */
  reviewStats: { count: number; avg: number };
  /** The owner's own product rows as stored (photos with their view tags) — [] for brand products. */
  ownRows: ProductRow[];
};

const PROFILE_COLS = "id,name,phone,photo_url,logo_url,city,category,persona";
const PRODUCT_COLS = "id,name,photo_url,photos,benefits,offer";
const NEW_PRODUCT_COLS = ",price,mrp,brand,category";
const S = (v: unknown, n: number) => (typeof v === "string" ? v : "").trim().slice(0, n);

const WAIT = 10_000;
/** What the owner reads when their own details could not be read. */
export const DETAILS_NOT_READ = "Your details could not be read just now. Please try again in a moment.";

const isOther = (s: string) => /^(other|others|अन्य)$/i.test(s.trim());

/**
 * The trade in words — never the list's bare "Other" (owner's test, 5 Oct 2026: the card read "a complete website
 * of a Other"). The trade the owner typed comes first, for ANY category ("Mithai wala" stays "Mithai wala" even
 * when the list matched it to Sweets — the list's key keeps the seeds and the look, the owner's words are what the
 * card, the website and the AI brief say). Else a known trade is its category name; an "other" (or unknown) one is
 * their "what do you do" line (trade-questions.ts, key `main`); else "Business" — the word every caller already
 * fell back to. The about text is never a source: its opening words ("Sharma Enterprises is") are no trade.
 */
export function tradeLabelOf(setup: Pick<SetupInfo, "category" | "categoryLabel">, answers?: CardFacts["tradeAnswers"]): string {
  const typed = S(setup.categoryLabel, 40);
  if (typed && !isOther(typed)) return typed;
  const cat = categoryOf(setup.category);
  const part = partsLabel(setup.category, answers);   // "Cleaning", from a combined "Pest control / cleaning" (lib/trade-parts.ts)
  if (part) return part;
  if (cat && cat.key !== "other") return cat.en;
  const main = S(answers?.main?.[0], 60);
  if (main && !isOther(main)) return main;
  return "Business";
}

const ask = <T>(path: string) => restAsService<T[]>(path, { signal: AbortSignal.timeout(WAIT) }).catch(() => null);
/**
 * A select that also asks for columns added by migration 0050. Without that migration PostgREST refuses the whole
 * select (400, 42703: "column … does not exist"), and only then is it asked once more without them: the V-Card still
 * works, it just cannot keep prices, brands and facts yet. null = the database gave no answer. That is never "nothing
 * is there": until 28 Dec 2026 any refusal was asked again without the details, they counted as empty, and saving one
 * of them wrote the empty ones over all the others.
 */
async function selectNew<T>(path: string, cols: string, extra: string): Promise<T[] | null> {
  let r = await ask<T>(`${path}&select=${cols}${extra}`);
  if (r?.status === 400 && /42703|PGRST204|does not exist/i.test(r.text)) r = await ask<T>(`${path}&select=${cols}`);
  return r?.ok && Array.isArray(r.data) ? r.data : null;
}

const MEDIA_PREFIX = SUPA_URL ? `${SUPA_URL}/storage/v1/object/public/media/` : "";

/** True for an image the owner uploaded to our own storage (never a picture hot-linked from another site). */
export function isOwnMedia(url: unknown, userId: string): url is string {
  return typeof url === "string" && !!MEDIA_PREFIX && url.startsWith(MEDIA_PREFIX) && url.includes(userId) && !/[\s"'<>\\]/.test(url);
}

/** True for an image in OUR media bucket, whoever uploaded it (a brand's product photo belongs to the brand
 *  admin, not to the member showing it). Used on the way OUT, so a row written before the check was added
 *  cannot put another website's picture — and every visitor's IP — on a card. */
export function isOurMedia(url: unknown): url is string {
  if (typeof url !== "string" || !url || /[\s"'<>\\]/.test(url)) return false;
  if (isCuratedStock(url)) return true;
  return MEDIA_PREFIX ? url.startsWith(MEDIA_PREFIX) : /^https:\/\/\S+$/.test(url);
}

/** Our own curated pictures served by /api/stock (the Shubhora plan images, trade banners, demo posters) — same-site,
 *  no third-party host. The "Promote Shubhora" products on /poster/products use these. */
export function isCuratedStock(url: unknown): boolean {
  return typeof url === "string" && /^\/api\/stock\/(vcard|banners|demo)\/[\w.-]+\.(jpe?g|png|webp)$/.test(url);
}

/** Facts with only the owner's own uploads kept as the shop banner and work photos. */
export function ownMediaFacts(f: CardFacts, userId: string): CardFacts {
  return { ...f, bannerUrl: isOwnMedia(f.bannerUrl, userId) ? f.bannerUrl : "", photos: f.photos.filter((u) => isOwnMedia(u, userId)) };
}

const VIEW_RANK: Record<string, number> = { generated: 0, front: 1, three_quarter: 2, in_use: 3, packaging: 4, other: 5, installed: 6, back: 7, output_closeup: 8 };
const rank = (v: unknown) => VIEW_RANK[String(v)] ?? 5;

/** Up to 3 https photos of a product: studio shot first, then front, three-quarter, in-use …; photo_url last. */
export function productImages(row: Pick<ProductRow, "photo_url" | "photos">): string[] {
  const list = (Array.isArray(row.photos) ? row.photos : [])
    .filter((p): p is Photo => !!p && typeof p === "object" && typeof p.url === "string")
    .map((p, i) => ({ url: String(p.url), r: rank(p.view), i }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((p) => p.url);
  if (row.photo_url) list.push(row.photo_url);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const u of list) {
    const key = u.split("?")[0];
    if (!isOurMedia(u) || seen.has(key)) continue;
    seen.add(key);
    out.push(u);
    if (out.length >= 3) break;
  }
  return out;
}

/** A poster_products row → the shape the V-Card form and composer use. */
export function toSavedProduct(row: ProductRow, brand = false): SavedProduct {
  const images = productImages(row);
  const benefits = (Array.isArray(row.benefits) ? row.benefits : [])
    .map((x) => (typeof x === "string" ? x.trim().slice(0, 90) : ""))
    .filter((x) => x && (!brand || noClaims(x)))
    .slice(0, 12);
  return {
    id: row.id,
    name: S(row.name, 60),
    brand: S(row.brand, 40),
    price: S(row.price, 30),
    mrp: S(row.mrp, 30),
    photo: images[0] ?? "",
    images,
    offer: S(row.offer, 60),
    benefits,
    category: S(row.category, 40),
    from: listMark(row as unknown as ProductSync),
  };
}

/** Whether a brand team's products belong on this member's own website: only when the member's trade is selling for the brand (network
 *  marketing, wellness products) or no trade is set yet. A member with a business of their own — a coaching centre, a salon — never gets
 *  the brand's catalogue (owner, 14 Dec 2026: a coaching centre on the Wellwa team was built, and re-built after every Admin clear, with
 *  the team's supplement and its photo — nothing the member had filled in). */
export const brandFitsTrade = (category: string | null | undefined): boolean => { const c = String(category ?? "").trim().toLowerCase(); return !c || c === "mlm" || c === "wellness"; };

/** The owner's own active products, or — only when they have none and their trade is the brand's (brandFitsTrade) — their brand's.
 *  `trade`: the member's category key; left out = not checked here (the caller checks). null = they could not be read: a build that took
 *  that for "no products" put every typed one in a second time. */
export async function loadProducts(userId: string, trade?: string): Promise<{ products: SavedProduct[]; brandProducts: boolean; rows: ProductRow[] } | null> {
  const own = await selectNew<ProductRow>(`poster_products?user_id=eq.${userId}&brand_id=is.null&active=eq.true&order=sort,created_at&limit=24`, PRODUCT_COLS, NEW_PRODUCT_COLS);
  if (!own) return null;
  if (own.length) return { products: own.map((r) => toSavedProduct(r)), brandProducts: false, rows: own };
  if (trade !== undefined && !brandFitsTrade(trade)) return { products: [], brandProducts: false, rows: [] };
  const member = await ask<{ brand_id: string | null }>(`profiles?id=eq.${userId}&select=brand_id`);
  if (!member?.ok) return null;
  const brandId = member.data?.[0]?.brand_id;
  if (!brandId || !/^[0-9a-f-]{36}$/i.test(brandId)) return { products: [], brandProducts: false, rows: [] };
  const brand = await selectNew<ProductRow>(`poster_products?brand_id=eq.${brandId}&active=eq.true&order=sort,created_at&limit=12`, PRODUCT_COLS, NEW_PRODUCT_COLS);
  if (!brand) return null;
  return brand.length ? { products: brand.map((r) => toSavedProduct(r, true)), brandProducts: true, rows: [] } : { products: [], brandProducts: false, rows: [] };
}

/** Writes a few business fields on the account (auth user_metadata.business) from the server — the build does
 *  this when the owner's own website settles the trade or the about text, so the posters, the footer line and
 *  the next set-up visit agree with the card. Merged key by key; best effort (false when it could not).
 *  `change` as a function: for who writes only where something is empty or old, it is given what stands there now ({} = nothing to write). */
export async function patchBusinessMeta(userId: string, change: Record<string, unknown> | ((business: Record<string, unknown>) => Record<string, unknown>)): Promise<boolean> {
  try {
    const h = { ...serviceHeaders(), "Content-Type": "application/json" };
    const cur = await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { headers: h, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)) as { user_metadata?: Meta } | null;
    if (!cur) return false;
    const md = cur.user_metadata ?? {};
    const patch = typeof change === "function" ? change((md.business ?? {}) as Record<string, unknown>) : change;
    if (typeof change === "function" && !Object.keys(patch).length) return true;
    // The login's key carries this along on every request: a long website text is kept there in short, the website has it whole.
    const business = { ...(md.business ?? {}), ...patch, ...(typeof patch.about === "string" ? { about: cutSentence(patch.about.trim(), 1200) } : {}) };
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { method: "PUT", headers: h, body: JSON.stringify({ user_metadata: { ...md, business } }) });
    return r.ok;
  } catch { return false; }
}

/** Just the saved facts and the profile they live on (the light read behind every autosave). null = the database gave no answer;
 *  profileId null = there is no profile yet. Who wants to CHANGE a detail uses changeFacts(). */
export async function loadSavedFacts(userId: string): Promise<{ profileId: string | null; facts: CardFacts } | null> {
  const rows = await selectNew<{ id: string; card_facts?: unknown }>(`poster_profiles?user_id=eq.${userId}&order=is_default.desc,created_at&limit=1`, "id", ",card_facts");
  return rows && { profileId: rows[0]?.id ?? null, facts: normalizeFacts(rows[0]?.card_facts ?? {}) };
}

export type FactsKept = { ok: true; facts: CardFacts } | { ok: false; why: "no-answer" | "no-profile" | "not-saved" };
const turns = new Map<string, Promise<unknown>>();
/** The one way to change the saved facts. They stand in ONE field, so every save writes the whole of it: what `change` is given is read
 *  right before the write, and for one account one save goes after the other (the app runs as one process). A banner or a build that takes
 *  minutes used to write back what it had read at its start, over everything typed meanwhile. Nothing is written when they could not be
 *  read, nor when `change` gives back the very thing it got. */
export function changeFacts(userId: string, change: (now: CardFacts) => CardFacts): Promise<FactsKept> {
  const save = async (): Promise<FactsKept> => {
    const saved = await loadSavedFacts(userId);
    if (!saved) return { ok: false, why: "no-answer" };
    if (!saved.profileId) return { ok: false, why: "no-profile" };
    const facts = change(saved.facts);
    if (facts === saved.facts) return { ok: true, facts };
    const w = await restAsService(`poster_profiles?id=eq.${saved.profileId}&user_id=eq.${userId}`, {
      method: "PATCH", signal: AbortSignal.timeout(WAIT), headers: { Prefer: "return=minimal" }, body: JSON.stringify({ card_facts: facts }),
    }).catch(() => null);
    return w?.ok ? { ok: true, facts } : { ok: false, why: "not-saved" };
  };
  const mine = (turns.get(userId) ?? Promise.resolve()).then(save, save), over = () => { if (turns.get(userId) === mine) turns.delete(userId); };
  turns.set(userId, mine); mine.then(over, over);
  return mine;
}
/** What a long job made of the facts it read at its start, laid over them as they stand now: only what the job itself changed, and only
 *  where nobody saved something else meanwhile. */
export function layOver(now: CardFacts, start: CardFacts, made: CardFacts): CardFacts {
  const N = now as Record<string, unknown>, S0 = start as Record<string, unknown>, M = made as Record<string, unknown>, out = { ...N };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const mine = [...new Set([...Object.keys(S0), ...Object.keys(M)])].filter((k) => !same(M[k], S0[k]) && same(N[k], S0[k]));
  for (const k of mine) out[k] = M[k];
  return mine.length ? (out as CardFacts) : now;
}

/** token: the owner's own, when the request has one. Without it (the daily run) the same details are read with the service key.
 *  null = the account, the profile or the products could not be read: nothing may be built, filled or saved from that. */
export async function loadCardInputs(me: { id: string; token?: string }): Promise<CardInputs | null> {
  const [who, profiles, prods, reviewRows, ratingRows] = await Promise.all([
    (me.token ? fetch(`${SUPA_URL}/auth/v1/user`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", Authorization: `Bearer ${me.token}` }, cache: "no-store", signal: AbortSignal.timeout(WAIT) })
      : fetch(`${SUPA_URL}/auth/v1/admin/users/${me.id}`, { headers: serviceHeaders(), cache: "no-store", signal: AbortSignal.timeout(WAIT) }))
      .then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ email?: string; user_metadata?: Meta } | null>,
    selectNew<ProfileRow>(`poster_profiles?user_id=eq.${me.id}&order=is_default.desc,created_at&limit=1`, PROFILE_COLS, ",card_facts"),
    loadProducts(me.id),
    ask<{ customer_name: string | null; text: string | null; rating: number | null; city: string | null }>(
      `poster_testimonials?user_id=eq.${me.id}&approved=eq.true&order=created_at.desc&limit=12&select=customer_name,text,rating,city`),
    ask<{ rating: number | null }>(`poster_testimonials?user_id=eq.${me.id}&approved=eq.true&select=rating&limit=1000`),
  ]);
  if (!who || !profiles || !prods) return null;
  const meta = who.user_metadata ?? {};
  const biz = meta.business ?? {};
  const profile = profiles[0] ?? null;
  // The brand team's catalogue is not a coaching centre's (brandFitsTrade): dropped before anything is built from it.
  if (prods.brandProducts && !brandFitsTrade(S(biz.category, 40) || S(profile?.category, 40))) { prods.products = []; prods.brandProducts = false; }
  const cat = categoryOf(biz.category || profile?.category || "");
  const facts = normalizeFacts(profile?.card_facts ?? {});
  const category = S(biz.category, 40) || S(profile?.category, 40);
  const about = S(biz.about, 1200);
  // The set-up writes an About in the background from the name and the trade only (onboard: aboutMade = its fingerprint). Nobody typed
  // it, and for "Coaching / tuition" it said "tuition… enroll your child" of a centre that teaches astrology — then the website was
  // written from it as the owner's own words (15 Dec 2026). Same fingerprint as the form's textSum().
  const sum = (s: string) => { let h = 5381; for (const c of s.trim()) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
  const made = (biz as { aboutMade?: { h?: unknown } }).aboutMade;
  // …and an About that welcomes visitors to the business's OLD name ("Welcome to Meri Apni Dukan…" after the name became "Hariom
  // Sweets", owner's new-user test 16 Dec 2026): a draft for someone else's business, not the owner's words for this one.
  const bizName = S(biz.name, 80) || (profile?.persona === "business" ? S(profile?.name, 80) : "");
  const aboutGuessed = !!about && ((!!made && typeof made.h === "string" && (made.h === sum(about) || made.h === sum(String(biz.about ?? "")))) || aboutNamesOther(about, bizName));

  const email = who.email && !/@phone\./.test(who.email) ? who.email : S(meta.contact_email, 120);
  const setup: SetupInfo = {
    // `role` (23 Sep 2026): business → the company leads; professional / agent / personal → the person leads.
    kind: biz.role ? (biz.role === "business" ? "business" : "person") : (S(biz.name, 80) ? "business" : "person"),
    role: (["business", "professional", "agent", "personal"] as const).find((r) => r === biz.role) ?? (S(biz.name, 80) ? "business" : "professional"),
    reach: (["local", "india", "online"] as const).find((r) => r === biz.reach) ?? "local",
    business: S(biz.name, 80) || (profile?.persona === "business" ? S(profile?.name, 80) : ""),
    person: S(meta.display_name, 60) || S(meta.full_name, 60),
    category,
    // The trade as the owner typed it ("Mithai wala", "drone repair") is the label everything downstream works
    // from — the writer, the designer, the posters — whatever the list matched it to, never a bare "Other" (tradeLabelOf).
    categoryLabel: tradeLabelOf({ category, categoryLabel: S(biz.trade, 40) }, facts.tradeAnswers),
    persona: cat?.persona ?? profile?.persona ?? "business",
    city: S(biz.city, 60) || S(profile?.city, 60),
    address: S(biz.address, 200),
    website: S(biz.website, 300),
    gstin: S(biz.gstin, 15).toUpperCase().replace(/[^0-9A-Z]/g, ""),
    about,
    map: S(biz.map, 300),
    logo: S(profile?.logo_url, 500),
    photo: S(profile?.photo_url, 500),
    phone: (S(profile?.phone, 20) || S(meta.phone, 20)).replace(/\D/g, "").slice(-10),
    email: S(email, 120),
    ...(typeof biz.nameFromSite === "boolean" ? { nameFromSite: biz.nameFromSite } : {}),
    ...(typeof biz.categoryFromSite === "boolean" ? { categoryFromSite: biz.categoryFromSite } : {}),
    ...(typeof biz.aboutFromSite === "boolean" ? { aboutFromSite: biz.aboutFromSite } : {}),
    ...(aboutGuessed ? { aboutGuessed: true } : {}),
  };

  const reviews: Review[] = (reviewRows?.ok && Array.isArray(reviewRows.data) ? reviewRows.data : [])
    .map((r) => ({ name: S(r.customer_name, 60), city: S(r.city, 40), text: S(r.text, 320), rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))) }))
    .filter((r) => r.text);
  const ratings = (ratingRows?.ok && Array.isArray(ratingRows.data) ? ratingRows.data : []).map((r) => Math.min(5, Math.max(1, Number(r.rating) || 5)));
  const reviewStats = ratings.length
    ? { count: ratings.length, avg: ratings.reduce((a, b) => a + b, 0) / ratings.length }
    : { count: reviews.length, avg: reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0 };

  // Shubhora's plans (saved as products by "Sell Shubhora", or reaching a brand-team member through the brand
  // fallback) are never a business's own products: a "Both" card is the owner's business with Shubhora on the
  // bottom strip only (owner's call, 2 Oct 2026). A partner whose business IS Shubhora keeps them.
  const shubhoraBiz = /shubhora/i.test(`${setup.business} ${setup.person}`);
  const ours = (p: { name?: string | null; brand?: string | null }) => /shubhora/i.test(`${p.name ?? ""} ${p.brand ?? ""}`);
  const products = shubhoraBiz ? prods.products : prods.products.filter((p) => !ours(p));
  return {
    setup,
    profileId: profile?.id ?? null,
    facts,
    products,
    brandProducts: prods.brandProducts && products.length > 0,
    reviews,
    reviewStats,
    ownRows: shubhoraBiz ? prods.rows : prods.rows.filter((r) => !ours(r)),
  };
}
