// The owner's side of "the kit grows" (Phase 7 round 2, docs/kit-grows.md): the sections Super Admin APPROVED are offered to the
// shops they fit, and the owner puts one on their website or takes it off. A section is a recipe — data drawn by the one generic
// renderer (components/site-adv/draft.tsx) — and lives on the card as `site.drafts` (at most 3). Every design draws them on the home
// page, after its own sections and before the closing band / footer.
//
// Sign-in (bearer), same origin, 60 calls an hour. The card is the caller's own (`cardId`, else their newest).
//
//   GET  /api/site/kit-sections?cardId=<uuid>
//     → { ready: boolean,        // false: the kit has no table yet (migration 0103) or nothing is approved — show nothing
//         open: boolean,         // false: adding is switched off on this server (KIT_SECTIONS=1 turns it on) — hide "add"
//         max: 3,                // how many sections one website carries
//         on:   Section[],       // what the website carries now, in the order drawn (n = 1, 2, 3 → slots draft.<n>.title / .lede)
//         fits: Section[] }      // approved sections that fit THIS shop and are not on it (at most 2; [] when on.length = max)
//     Section = { draft: string | null,      // the kit row (uuid) — the key for add / remove; null for a section with no row
//                 id: string,                // the recipe's id ("promise-beside-photo")
//                 name: { en, hi? },         // what to call it in the editor
//                 kin: string,               // the kit section it is nearest to (about, services, faq …)
//                 recipe: DraftRecipe }      // the recipe itself, for a preview with <DraftSection>
//
//   POST /api/site/kit-sections   { cardId?, action: "add", draft: <uuid of a section in `fits`> }
//   POST /api/site/kit-sections   { cardId?, action: "remove", draft: <uuid> | id: <recipe id> }
//     → 200 { ok: true, drafts: SiteDraft[], on: Section[], fits: Section[] }
//       `drafts` is the card's new `site.drafts` exactly as saved: the editor must put it into its own copy of the card
//       (card.site.drafts = drafts), or its next Save writes the old list back.
//     → 400 { error } bad request · 401 sign in · 403 { error, open: false } adding is switched off · 404 no card / no website
//       409 { error, why: "full" | "on-card" | "not-fit" } · 429 too many calls · 500 could not save
//
// Rules: only an approved recipe that fits the card NOW can be added (checked again here, never taken from the request); the card is
// read again just before the save and only `site.drafts` changes, as /api/site/photo-check saves its field; removing always works
// and leaves an empty list (`[]`), which also tells the build's auto-add never to add one again. Nothing here calls the AI.
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { approvedRecipes, fitInputs, fitsForCard, kitSectionsOn } from "@/lib/kit-approved-server";
import { SITE_DRAFTS_MAX, addSiteDraft, cleanSiteDrafts, fitOf, removeSiteDraft, withSiteDrafts, type KitEntry } from "@/lib/kit-fit";
import type { SiteDraft } from "@/lib/kit-recipe";
import type { Card } from "@/lib/types";

const UUID = /^[0-9a-f-]{36}$/i;
const section = (d: SiteDraft | KitEntry) => ({ draft: d.draft ?? null, id: d.recipe.id, name: d.recipe.name, kin: d.recipe.kin, recipe: d.recipe });

/** What the website carries and what it could: the answer of every call. */
async function state(card: Card) {
  const on = cleanSiteDrafts(card.site?.drafts);
  const fits = on.length >= SITE_DRAFTS_MAX ? [] : await fitsForCard(card);
  return { on: on.map(section), fits: fits.map(section) };
}

async function guard(req: Request) {
  if (!sameOrigin(req)) return { res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  const user = await userFromRequest(req);
  if (!user) return { res: NextResponse.json({ error: "sign in required" }, { status: 401 }) };
  if (rateLimited(`kit-sections:${user.id}`, 60, 60 * 60_000)) return { res: NextResponse.json({ error: "Too many tries. Please try a little later." }, { status: 429 }) };
  return { user };
}

export async function GET(req: Request) {
  const g = await guard(req); if (!g.user) return g.res;
  const cardId = new URL(req.url).searchParams.get("cardId") ?? "";
  const row = await myCard(g.user.id, UUID.test(cardId) ? cardId : undefined);
  if (!row?.data?.site) return NextResponse.json({ ready: false, open: kitSectionsOn(), max: SITE_DRAFTS_MAX, on: [], fits: [] });
  const s = await state(row.data);
  // "ready" = there is something to show: a section on the website, or an approved one in the kit (an empty kit and a missing
  // table look the same from here, and both mean: show nothing).
  const ready = s.on.length > 0 || (await approvedRecipes()).length > 0;
  return NextResponse.json({ ready, open: kitSectionsOn(), max: SITE_DRAFTS_MAX, ...s, fits: kitSectionsOn() ? s.fits : [] });
}

export async function POST(req: Request) {
  const g = await guard(req); if (!g.user) return g.res;
  const b = (await req.json().catch(() => ({}))) as { cardId?: string; action?: string; draft?: string; id?: string };
  if (b.action !== "add" && b.action !== "remove") return NextResponse.json({ error: "add or remove" }, { status: 400 });
  const row = await myCard(g.user.id, typeof b.cardId === "string" && UUID.test(b.cardId) ? b.cardId : undefined);
  if (!row?.data?.site) return NextResponse.json({ error: "no website" }, { status: 404 });

  let pick: KitEntry | null = null;
  const key = String(b.draft ?? b.id ?? "").slice(0, 60);
  if (b.action === "add") {
    if (!kitSectionsOn()) return NextResponse.json({ error: "Adding sections from the kit is not open yet.", open: false }, { status: 403 });
    if (!UUID.test(String(b.draft ?? ""))) return NextResponse.json({ error: "pick the section" }, { status: 400 });
    // Only what the kit holds as approved for this shop's trade, and only when it fits the card as it is now.
    const { c, o, group } = fitInputs(row.data);
    pick = (await approvedRecipes(group)).find((e) => e.draft === b.draft) ?? null;
    if (!pick) return NextResponse.json({ error: "This section is not in the kit for your trade.", why: "not-fit" }, { status: 409 });
    const fit = fitOf(pick.recipe, c, o);
    if (!fit.fits) return NextResponse.json({ error: fit.why === "on-card" ? "This section is already on your website." : "This section has too little to show on your website yet.", why: fit.why === "on-card" ? "on-card" : "not-fit" }, { status: 409 });
  } else if (!key) return NextResponse.json({ error: "pick the section" }, { status: 400 });

  // The card as it is NOW (it may have been saved meanwhile); only `site.drafts` changes.
  const fresh = await myCard(g.user.id, row.id);
  if (!fresh?.data?.site || fresh.id !== row.id) return NextResponse.json({ error: "no website" }, { status: 404 });
  let drafts: SiteDraft[];
  if (pick) {
    const added = addSiteDraft(fresh.data.site.drafts, pick);
    if (!added.ok) return NextResponse.json({ error: added.why === "full" ? `A website carries at most ${SITE_DRAFTS_MAX} of these sections. Remove one first.` : added.why === "on-card" ? "This section is already on your website." : "This section cannot be used.", why: added.why === "unsafe" ? "not-fit" : added.why }, { status: 409 });
    drafts = added.drafts;
  } else {
    drafts = removeSiteDraft(fresh.data.site.drafts, key).drafts;
  }
  const data = withSiteDrafts(fresh.data, drafts);
  if (!data) return NextResponse.json({ error: "no website" }, { status: 404 });
  const w = await restAsService(`cards?id=eq.${fresh.id}&owner_id=eq.${g.user.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data }) });
  if (!w.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  const s = await state(data);
  return NextResponse.json({ ok: true, drafts, ...s, fits: kitSectionsOn() ? s.fits : [] });
}
