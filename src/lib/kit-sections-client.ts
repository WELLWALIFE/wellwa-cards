// Phase 7 round 2 (docs/kit-grows.md): what the editor's Add section → "More sections" asks the server, in one thin place.
//   GET  /api/site/kit-sections?cardId=<id>  → { ready, open, max, on: Section[], fits: Section[] }   Section = { draft, id, name, kin, recipe }
//        `fits` = the approved sections that fit this card and are not on it (empty while KIT_SECTIONS is off) — what the editor offers.
//   POST /api/site/kit-sections            { cardId, action: "add" | "remove", draft }   (the route's own write; the editor adds locally
//        and saves with Save, so it does not call this — see src/app/api/site/kit-sections/route.ts)
//   GET  /api/site/kit-draft               → { on }                       is "Ask AI to make one" switched on (KIT_OWNER_DRAFTS=1)?
//   POST /api/site/kit-draft               { card_id, need, page_role? } → { recipe, draft? }   one section drafted for this card
// Everything FAILS SOFT: a missing route, a table not in the database yet, a network error or an answer of another shape is "nothing to
// offer" — never an error for the owner. Whatever comes back is checked again with validateRecipe before the editor may use it.
// The caller passes the app's own `api` (lib/poster-client.ts), so this module has no browser import and the tests can stand in for it.
import { EXAMPLE_RECIPES, safeRecipe, type DraftRecipe, type RecipeContent, type Words } from "./kit-recipe";
import { addProblem, fitsContent } from "./site-drafts";

export type KitItem = { id: string; name: Words; kin: string; recipe: DraftRecipe; /** The kit_drafts row it came from, when the server says. */ row?: string };
export type ApiLike = <T>(path: string, init?: { method?: string; json?: unknown }) => Promise<{ ok: boolean; status: number; data: T }>;

const PATH = "/api/site/kit-sections";
const DRAFT_PATH = "/api/site/kit-draft";
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The server's answer → the items the editor may offer: only recipes that pass the rules, one of each id, at most 24. */
export function cleanKitItems(data: unknown): KitItem[] {
  // The owner API answers `fits`; `items` is the older name this module was written against.
  const list = isObj(data) ? (Array.isArray(data.fits) ? data.fits : Array.isArray(data.items) ? data.items : []) : [];
  const out: KitItem[] = [];
  const seen = new Set<string>();
  for (const raw of list.slice(0, 60)) {
    if (!isObj(raw)) continue;
    const recipe = safeRecipe(raw.recipe);
    if (!recipe || seen.has(recipe.id)) continue;
    seen.add(recipe.id);
    const row = typeof raw.draft === "string" && /^[0-9a-f-]{36}$/i.test(raw.draft) ? raw.draft : undefined;
    out.push({ id: recipe.id, name: recipe.name, kin: recipe.kin, recipe, ...(row ? { row } : {}) });
    if (out.length >= 24) break;
  }
  return out;
}

/** The kit's extra sections for this card, or [] (route missing, not set up, signed out, offline…). */
export async function fetchKitSections(api: ApiLike, cardId: string): Promise<KitItem[]> {
  try {
    const r = await api<unknown>(`${PATH}?cardId=${encodeURIComponent(cardId)}`);
    return r.ok ? cleanKitItems(r.data) : [];
  } catch { return []; }
}

/** Tells the kit a section was added to / removed from this card. True when the server took it; never throws. */
export async function tellKitSection(api: ApiLike, cardId: string, change: { add?: string; remove?: string }): Promise<boolean> {
  try {
    const draft = change.add ?? change.remove;
    return (await api<unknown>(PATH, { method: "POST", json: { cardId, action: change.add ? "add" : "remove", draft } })).ok;
  } catch { return false; }
}

/** The built-in example recipes, offered only while NEXT_PUBLIC_KIT_EXAMPLES=1 (off by default) — to try the flow before the kit has any. */
export function exampleItems(on: boolean = process.env.NEXT_PUBLIC_KIT_EXAMPLES === "1"): KitItem[] {
  return on ? EXAMPLE_RECIPES.map((recipe) => ({ id: recipe.id, name: recipe.name, kin: recipe.kin, recipe })) : [];
}

/** What "More sections" lists for this card: the items that DRAW on its content (drawRecipe) and are not on the page already, each id once. */
export function offerable(items: KitItem[], content: RecipeContent, drafts: unknown): KitItem[] {
  const seen = new Set<string>();
  return items.filter((it) => {
    if (seen.has(it.id) || addProblem([], it.recipe) || addProblem(drafts, it.recipe) === "there" || !fitsContent(it.recipe, content)) return false;
    seen.add(it.id);
    return true;
  });
}

/** Is "Ask AI to make one" on? False on any failure (the box is then not shown). */
export async function kitDraftOn(api: ApiLike): Promise<boolean> {
  try {
    const r = await api<unknown>(DRAFT_PATH);
    return r.ok && isObj(r.data) && r.data.on === true;
  } catch { return false; }
}

export type KitDraftAnswer = { ok: true; recipe: DraftRecipe; row?: string } | { ok: false; error: string };
/** The route's answer → a recipe that passes the rules, or the reason in the route's own words ("" when it gave none). */
export function cleanDraftAnswer(ok: boolean, data: unknown): KitDraftAnswer {
  const error = isObj(data) && typeof data.error === "string" ? data.error.slice(0, 300) : "";
  if (!ok || !isObj(data)) return { ok: false, error };
  const recipe = safeRecipe(data.recipe);
  if (!recipe) return { ok: false, error };
  const row = typeof data.draft === "string" && /^[0-9a-f-]{36}$/i.test(data.draft) ? data.draft : undefined;
  return { ok: true, recipe, ...(row ? { row } : {}) };
}
/** Asks the AI for one section this shop needs. `role`: the role of the page it is asked from (home, about, faq…), so the ask says
 *  which page it stands on; absent = the home page. Never throws. */
export async function askKitDraft(api: ApiLike, cardId: string, need: string, role?: string): Promise<KitDraftAnswer> {
  try {
    const r = await api<unknown>(DRAFT_PATH, { method: "POST", json: { card_id: cardId, need, ...(role && role !== "home" ? { page_role: role } : {}) } });
    return cleanDraftAnswer(r.ok, r.data);
  } catch { return { ok: false, error: "" }; }
}
