# The kit grows by itself — Phase 7 of the website engine

Roadmap (docs/website-engine-roadmap.md, Phase 7): "When a shop needs something the kit lacks, the AI drafts a new section variant
within the rules (slots, style tokens, phone check). It is used on that site as 'new'; after the bench passes it and Super Admin says ✓,
it joins the kit for everyone. Usage teaches the kit: looks owners keep rise, looks they undo fall."

This file says how that works end to end, what **round 1** (1 Dec 2026, branch `phase7-kit-grows`) built, and what is left.
Nothing of round 1 changes a live website: no card carries a drafted section, nothing records an event, nothing is deployed.

## The decision: a drafted section is DATA, never code

The roadmap's first table already says why we do not let an AI write a site: code rewritten by line numbers breaks, numbers get made
up, the phone is unchecked. The same holds for one section. If the AI wrote a React component or HTML + CSS for a shop:

* it would run on a customer's public website without anyone having read it (script, a tracking pixel, a link to anywhere);
* nothing would guarantee slots — so the on-page editor could not edit it — nor the phone layout, nor "no made-up content";
* every draft would be a new thing to review line by line; Super Admin cannot do that, and the bench only sees what it draws.

So the AI answers with a **recipe**: a small JSON object composed only from six safe primitives. **One generic renderer** draws every
recipe. The guarantees are written once, in the renderer and the validator, and hold for every draft the AI will ever make:

| Guarantee | Where it is enforced |
|---|---|
| No code, markup, link, colour, font or CSS from the AI | `validateRecipe` keeps only known keys and tokens; the renderer has no inline style and no `dangerouslySetInnerHTML` |
| No made-up fact | Every list entry, photo, fact and button comes from the card through a NAMED source; the AI's own words are one name, one heading, one lede — refused if they hold a digit (any script), a price, a link, markup or a claim ("best", "guaranteed") |
| Slots on everything | `drawRecipe` gives each drawn word / photo its slot name (`item.3.name`, `faq.1.q`, `about.photo`, `draft.1.title`); a test checks every name is in `site-slots.ts` |
| Phone layout | The renderer's CSS is phone-first; wider arrangements switch on by the section's own width (container queries) — a browser without them keeps the phone layout |
| Nothing empty | A primitive with nothing to show is left out; a section that would be too thin is not drawn (`null`) |
| A bad row can never break a page | The recipe is validated again on every draw; anything that does not pass draws nothing |

The price of this: a recipe can only arrange what the card already has. A shop that needs a **new kind of data** ("brands we stock"
as its own list) is not served by round 1 — see "What is left".

## The recipe (src/lib/kit-recipe.ts)

```jsonc
{
  "v": 1,
  "id": "promise-beside-photo",                    // kebab-case, the look's id in the kit
  "name": { "en": "Our promise, beside a photo", "hi": "हमारा वादा, फ़ोटो के साथ" },   // ≤ 40 letters
  "kin": "about",                                  // the kit section it is nearest to: trust about services gallery proof process faq visit cta
  "tone": "alt",                                   // paper | alt | ink
  "layout": "split",                               // stack | split | split-reverse (first photo beside the rest on a wide screen)
  "align": "start",                                // start | center
  "parts": [                                       // 2 to 6
    { "p": "photo", "from": "about.photo", "pick": 1, "ratio": "4/5" },
    { "p": "heading", "words": { "en": "What you can count on", "hi": "जिस पर आप भरोसा कर सकते हैं" }, "size": "l" },
    { "p": "list", "from": "point", "fields": ["point"], "show": "numbered", "cols": 1, "max": 6 },
    { "p": "buttons", "actions": ["whatsapp", "call"] }
  ]
}
```

| Primitive | Reads | Tokens | Per recipe |
|---|---|---|---|
| `heading` | its own `words` {en, hi} ≤ 60, **or** `from`: header.name, hero.title, hero.sub, about.title, about.text, services.title | `size` m / l | 1 |
| `lede` | its own `words` ≤ 160, or `from` as above | — | 1 |
| `list` | `from`: **item** (name, line, price, photo) · **faq** (q, a) · **review** (text, name) · **step** (name, text) · **point** (the good-to-know list) · **gallery** (photo, caption) · **hours** (day, time); `fields` picks which | `show` rows / cards / chips / numbered, `cols` 1–3, `max` 2–8 | 2 |
| `photo` | `from`: about.photo, hero.photo, gallery.photo (`pick` = which) | `ratio` 1/1, 4/3, 4/5, 16/9 | 2 |
| `facts` | the card's trust facts | `max` 2–4 | 1 |
| `buttons` | `actions`: whatsapp, call, map — the renderer writes their words in both languages | — | 1 |

`validateRecipe(input)` → `{ ok: true, recipe, notes }` or `{ ok: false, errors }`.
**Refused**: not an object; unknown primitive; unknown source, field or action ("unknown slot"); words too long or with a number,
price, link, markup or claim; fewer than 2 or more than 6 parts; too many of one primitive; **no slot** (no list, photo or facts — nothing
reads the shop's data); bigger than 3,000 characters; unknown version.
**Repaired with a note** (style only, never safety): an unknown tone / layout / align / show / ratio / size falls back to the first
token; a count is brought inside its range; an unknown key is dropped.

`drawRecipe(recipe, content, { n, hi, can })` → what is actually drawn for one shop, or `null`. A list under two entries, a photo the
card lacks (or already drawn in this section), fewer than two facts, a button with no number behind it, a heading whose source is
empty: left out. A placeholder review is never shown. The section exists only with a list or the facts, or a photo with words beside
it — a heading and a button alone are not a section. Products keep their own slot number (`Offering.no`).

`draftPrompt(ask)` builds the ask ("this shop needs X that the kit lacks", the trade group, what the card has) and tells the model the
whole vocabulary; `cleanDraftOutput(answer)` takes text or an object, fenced or wrapped, and returns `validateRecipe`'s verdict.
A recipe that breaks a rule is thrown away — never repaired by hand, never stored.

## The renderer (src/components/site-adv/draft.tsx)

`<DraftSection draft n c x />` — `draft` is a recipe or `{ recipe }` and is trusted for nothing; `c` is the website's content
(`buildContent`, the same object every design reads); `x` is seven fields of the page's context. CSS prefix `dr-` (`DRAFT_CSS`), built
only on the site's tokens (`--paper`, `--ink`, `--accent`, `--r-card`, `--font-display` …), so a drafted section wears the shop's own
colours, corners and faces. No inline style. Sizes are fixed steps, not viewport units, so a 390 px frame on a wide screen shows the
phone truly.

**Where it is drawn.** Only where a card explicitly carries drafts: `card.site.drafts?: { recipe, draft? }[]` (type `SiteDraft`,
src/lib/types.ts). The Premium home page draws up to three, after the home page's own sections and before the closing WhatsApp / Call
band (index.tsx); the renderer's CSS is added to the page only then. **No card has `site.drafts` and no code writes it** — the live
flow is untouched until round 2 decides to write one. The whole-page designs (Showroom, Kitchen, Practice …) and the basic site do
not draw drafts yet.

## Usage teaches the kit (src/lib/kit-usage.ts) — the pure part

Events: `{ kind: kept | undone | replaced, section, variant, group, at }`.
* **kept** — the owner chose this look and it was still there at the next save / when the site went live;
* **undone** — chose it and took it back (Undo, or swiped on in the same visit);
* **replaced** — had been kept, later changed for another look (counts half an undo: it served for a while).

`scoreLooks(events, { halfLifeDays })` → a score 0…1 per look, overall and per trade group:
`(kept + 2) / (kept + undone + ½·replaced + 4)` — two imaginary keeps and undos, so one event decides nothing; events can fade with a
half-life. `lookScore(scores, section, variant, group)` blends the trade's own taste with everyone's by how much the trade has seen
the look; under 5 events a look has **no opinion** (0.5). `usageOrder(items, idOf, section, scores, { group, pinned })` reorders a
list: higher first, ties (closer than 0.05) and no-opinion looks keep the designer's order, `pinned` items never move, nothing is
dropped. `weakLooks(scores)` lists what owners take back most. `lib/design-pick.ts` is **not** changed: it can call `usageOrder`
before `distinctTrio` once there are events (round 2).

### Round 2 — usage is recorded, read and used (branch `kit-r2-usage`, 1 Dec 2026; not deployed)

**Recording (no switch: it changes nothing anyone sees).**
* `src/lib/look-events.ts` (pure, 12 tests) — the editor's bookkeeping. The looks are read off the design on the card
  (`looksOf(site)`: `hero`, every section's variant with the first id where none is chosen; for the Showroom its own parts as
  `showroom.header` / `showroom.hero` / `showroom.models`; the other whole-page designs have no looks yet) before and after every
  change, so ‹ 🎨 › on the page, the section-design picker and the Showroom's part picker are all counted the same way, and a new way of
  changing a look needs no new hook. An event says what happened to the **website**, so most wait for Save:
  | What the owner does | Sent |
  |---|---|
  | ↶ Undo takes a look away | `undone` for it, at once (once per look; the saved look is never "undone" by ↶) |
  | Save, and a section wears another look | `kept` for the new one, `replaced` for the one the website wore |
  | …looks tried on the way and not kept | `replaced` for each, once (not the ones already undone) |
  | "Put back as before the last Save" | `undone` for each look that Save had put on |
  | Leaves without saving · a load · a restored version · another design | nothing |
  (This is a little stricter than "replaced the moment a look is changed": a look swapped in the preview and never saved was never
  replaced on the website.)
* `src/lib/use-look-events.ts` — the hook. In `poster/website/edit/page.tsx` it is five lines: the import, `useLookEvents(cardId,
  card.site, dirty)`, `lookUse.saved(site, putBack)` after a Save that went through, and `lookUse.mark("undo" | "redo")` on ↶ ↷.
  Fire-and-forget: never awaited, every failure swallowed, `keepalive`.
* `POST /api/site/look-event` — sign-in, same-origin, 60 asks in ten minutes, at most 24 events an ask. Each event through
  `cleanLookEvent`, then `knownLook` (a look the kit really has) and "a part this card's design has". Trade group (`groupOfCard`) and
  design mark (`designMark`: `fix:motors-showroom` or the composition's name) come from the owner's card on the server. Written to
  `kit_look_events` with the service role. No table → `{ ok: true, stored: 0, ready: false }`; it never answers an error for a
  database problem.

**Reading.** `src/lib/kit-usage-server.ts` `usageScores()` — the scores, remembered ten minutes, half-life 90 days, never throws.
It asks for the view `kit_look_counts` first (**`supabase/migrations/0104_kit_usage_view.sql`, optional, NOT applied** — one counted
row per look, trade, kind and month, so every event counts) and without it reads the newest 5,000 events itself. `LookEvent.n` (a
counted row) was added to `kit-usage.ts` for this.

**Using — behind `KIT_USAGE_ORDER=1` (server env), OFF by default.** `design-pick.ts` `usagePick(items, scores, group)`, called by
`site-designs-server.ts` `tradeItems` (so by the choose screen, `more`, `accept` and a new website's first design in
`api/card/advanced`):
* a design's score = the mean of its looks' scores (`designUsageScore`; a look with no opinion counts 0.5);
* `byUsage` puts the library designs in that order with `usageOrder` — finished "|fix:" designs are pinned and never move;
* `distinctTrio(items, late)` still makes the first three clearly different, now choosing among designs in usage order, and a design
  under `WEAK_DESIGN` (0.475) is not one of the three while another is left — it is offered last;
* `firstFree` is untouched: a new website still never takes the look a neighbour wears.
With the switch off, or with no events, the order is exactly Phase 5's (tested: `usagePick(items, null)` = `distinctTrio(items)`).

**Super Admin → Kit inbox → "Weak looks"** (`components/admin/weak-looks.tsx`; the inbox API's GET now also answers `usage`): the looks
with at least five events and a score under 0.35, worst first, with kept / undone / replaced; says so when the table is missing or
nothing is recorded yet, and whether `KIT_USAGE_ORDER` is on.

**Left for later:** the 🎨 picker's own order of a section's looks by usage (`usageOrder` with the default pinned — needs the scores
sent to the editor); events for drafted sections (`draft` + recipe id — `knownLook` refuses them until drafts are in the editor);
"kept" when a website first goes live with its first design (only editor saves count today); a look tried and abandoned by closing
the editor is not counted. Not checked in a browser or against the database: no dev server was run, and 0103 is not applied.

## The database (supabase/migrations/0103_kit_grows.sql — NOT applied)

* `kit_drafts` — id, recipe_id, recipe (jsonb), need, trade_group, status `new | benched | approved | rejected`, bench (jsonb), card_id,
  created_by, created_at, decided_by, decided_at, note.
* `kit_look_events` — id, kind, section, variant, trade_group, design, card_id, owner_id, at.

Both: row level security on, no policy — the server's service role only. The owner applies the file; until then the inbox says
"Not set up yet" and nothing else notices.

## Super Admin → Kit inbox (/admin/kit-drafts, /api/admin/v2/kit-drafts)

* Menu: Content → Kit inbox (right `content.manage` to see it and to ask the AI; **✓ / ✕ need `settings.manage`** — what joins the kit
  for everyone is the Super Admin's call).
* Each draft: its name, what was needed, trade group, who / when, and the recipe **drawn by the generic renderer on a TEST shop**
  (src/lib/kit-draft-sample.ts — flat colour tiles for photos) at phone (390) or computer (1180) width, English or Hindi; the JSON
  under it. A stored row that no longer passes the rules shows the reason instead of a drawing and cannot be approved.
* "Ask the AI for a section": need + trade group → Gemini (the project's `geminiComplete`, `GEMINI_API_KEY`, same-origin, admin
  sign-in, 20 an hour) → `cleanDraftOutput` → stored as `new`. Refused drafts are not stored.
* Tables missing (migration not applied): GET answers `{ ready: false, drafts: [] }`, the page shows "Not set up yet" and two
  built-in example recipes, so the look of a drafted section can be seen today.
* Decisions are written to the audit log (`kit.draft_approved`, `kit.draft_rejected`, `kit.draft_made`).

## What round 1 is — and is not

Built and tested (30 unit tests: `kit-recipe.test.mjs` 15, `kit-usage.test.mjs` 8, `site-adv/draft.test.mjs` 7 — the last draws the
renderer to HTML without a browser):
the recipe schema + validator + draw model + prompt + cleaner; the generic renderer and its CSS; `site.drafts` on the card type and the
Premium home page drawing it; the usage scores and the ordering helper; the migration file; the inbox page and API.

**Not** done in round 1, on purpose:
1. **"Approved" is only recorded.** An approved recipe is not yet offered to any shop.
2. **Nothing writes `site.drafts`.** No build, no editor action puts a drafted section on a website.
3. **No event is recorded** and no order is changed by usage.
4. **The bench has not seen a drafted section in a browser.** The renderer was checked by tests on its HTML and CSS rules only; no
   dev server or browser was run for this round, and the AI was never called (no key on the build machine). The first real look at
   the inbox page is the owner's.
5. Status `benched` exists in the table and the page; nothing sets it yet.

## Round 2 (in this order)

1. **See it**: apply migration 0103; open /admin/kit-drafts; ask the AI for five sections for different trades; fix what the eye and
   the bench find in the renderer (`dr-` CSS) — add `draft` shops to `scripts/bench/cards.ts` (a card with `site.drafts`) so
   `site-checks.ts` runs on drafted sections at 390 / 1280.
2. **Bench gate**: after a draft is stored, draw it on 3–4 bench shops of its trade group through the quality gate's browser
   (`site-quality-gate-server.ts`), store the result in `kit_drafts.bench`, set `benched` only at 100; the inbox shows the score.
3. **Use on one site as "new"**: in the build (`/api/card/build` after `auditCard`) or from the editor's ➕, when the kit has nothing
   for a need: draft → validate → bench → write `site.drafts` on THAT card (behind a switch, e.g. `KIT_DRAFTS=1`, off by default).
4. **The editor knows drafts**: the section bar on a drafted section (hide / move / remove), `draft.<n>.title` / `.lede` typed on the
   page (`lib/slot-target.ts`), Undo. Today a drafted section carries `data-draft`, not `data-sec`, so the bar leaves it alone.
5. **Join the kit**: approved recipes offered to every shop of the trade group — in the editor's ➕ / 🎨 as extra looks, and to the
   designer. Needs a small cached read of approved rows, and the whole-page designs drawing drafts in their own section lists.
6. **Record events** — BUILT on branch `kit-r2-usage` (see "Round 2 — usage is recorded, read and used" above; switch
   `KIT_USAGE_ORDER=1` for the ordering; the 🎨 picker's own order is left). The plan was: in the editor's `barAct` (look+ / look−), `setShowroomPart` and Undo → POST to a new events route (sign-in,
   same-origin, rate limit) → `kit_look_events`; "kept" at save / go-live. Then `usageOrder` in `design-pick.ts` and in the 🎨 order,
   and a "Looks owners take back" list in Super Admin (`weakLooks`).
7. **More to compose from**: sources for the card's own blocks (showcase tiles, table rows, story items, updates) so a recipe can show
   data the kit's fixed sections do not; a `kicker` primitive; per-list headings. Each new source = one line in the vocabulary, one
   case in `drawRecipe`, one test.
8. **Monthly drafting** ("each month a few new styles from what is current"): a cron that asks for N recipes per busy trade group and
   files them as `new` — only after 1–6 work.

## Round 2 — the owner meets drafted sections in the editor (branch `kit-r2-editor`, items 3–5 above, the editor's half)

Nothing here changes a card that has no `site.drafts`: no bar row is sent, the save sends no `drafts`, "More sections" draws nothing.

**Pure part** — `src/lib/site-drafts.ts` (tests: `site-drafts.test.mjs`, 12):
`cleanDrafts` (any input → recipes that pass `validateRecipe`, one of each id, at most 3, the kit_drafts row id only when it is one) ·
`draftsForSave(input, prev, allowNew)` · `draftBarRows` · `draftAct` (up / down / hide) · `addDraft` / `addProblem` / `dropDraft` ·
`draftsPatch` (what Save sends) · `draftWordsTarget` (typing) · `fitsContent` (does a recipe draw on this card) · `cardHas` / `cleanNeed`
(the AI ask).

* **The bar on a drafted section.** The editor adds rows `draft:<n>` to `preview-bar` (`{ id, label, up, down, hide, tag: "New" }`, n =
  the place in `site.drafts`, the same number as the renderer's `adv-draft-<n>`). The window (view.tsx) draws for a `data-draft`
  section: a yellow **New** tag (editor only — the public page has no bar), ↑ ↓ among the drafted sections, 👁. No ✏️ (it has no
  sheet, so the Premium section sheet can never open for it), no ‹ 🎨 › (it has no `data-sec`, and its row never carries `looks`).
  `barAct` → `draftAct` → `set({ drafts })`: Undo / Redo, the local draft and Save work as for everything else. 👁 **removes** it
  from `site.drafts` (it is not kept in the "Hidden" strip; Undo brings it back before Save, "More sections" after).
* **Save.** `PATCH /api/site/status` takes `drafts` (sent only when they differ from what is saved); `patchSite` stores
  `draftsForSave(...)`: validated again, max 3, an empty list removes the key. **A save may ADD a section only while a kit switch is on**
  (`kitDraftsMayGrow()` in site-server.ts: `KIT_OWNER_DRAFTS=1`, `KIT_SECTIONS=1` or `NEXT_PUBLIC_KIT_EXAMPLES=1`); with all off a save
  can only remove, move or retype the sections the card already carries.
* **Typing.** `draft.<n>.title` / `draft.<n>.lede` are typed in place: `textSlotTarget(card, name, page, blockId, { hi })` →
  `draftWordsTarget`. The window sends the language on show (`lang` in `preview-text` / `preview-ai`); the write changes that language's
  words only, cuts at `RECIPE_LIMITS` (60 / 160), and leaves the card untouched when the words hold a number, price, link, markup or
  claim, or the recipe no longer validates. An emptied Hindi line falls back to English; English cannot be emptied. Words a recipe
  takes `from` a shop slot are drawn in that slot's name and edit the shop's field as before.
* **➕ Add section → "More sections"** (`src/components/poster/kit-sections.tsx`, shown above the Add-section sheet on the home page
  of a Premium design that is not a whole-page one — the only place drafts are drawn). Lists what
  `GET /api/site/kit-sections?card=<id>` returns (`lib/kit-sections-client.ts`, fail-soft: route missing / error / empty → no group)
  plus `EXAMPLE_RECIPES` while `NEXT_PUBLIC_KIT_EXAMPLES=1`; only recipes that **draw** on this card and are not on the page. "Add" →
  `set({ drafts })`: in the window at once, live with Save. The module also has `tellKitSection` (the `POST { card, add | remove }`) —
  **not called yet**: adding is local until Save, and what the POST does on the server is the gate branch's to say.
* **"Ask AI to make one"** — `GET /api/site/kit-draft` → `{ on }`; `POST { card_id, need }` → `{ recipe, draft? }`. Switch
  **`KIT_OWNER_DRAFTS=1`** (server, off by default; also needs `GEMINI_API_KEY`). Sign-in, same origin, 10 an hour. The ask carries the
  trade group and the card's lists as counts only (`cardHas`); the answer goes through `cleanDraftOutput`; filed in `kit_drafts` as
  `new` with `card_id`, `created_by: "owner"` when the table exists (skipped silently when not). The editor shows the section in the
  window with **✓ Keep it / ✕ Drop it**; a recipe that would draw nothing on this card is not added ("nothing to show from your
  details yet").

Not verified here: no browser, no dev server — the bar, the tag and the typing were checked by reading the code and by unit tests of
the pure parts only; the AI was never called. Left: 🪄 on a drafted line asks in the card's language, not the one on show, and a
version with a digit is silently not kept; a drafted section that is valid but too thin for the card has a bar row and no section
(harmless); events (`kept` / `undone`) for drafted sections are not recorded.

## Open questions for the owner

* Who may approve: today only a login with "Platform settings" (Super Admin). Should Admin / Content also approve?
* When a drafted section is used on a site before approval ("as new"), should the owner see a "New — being tested" mark in the editor?
* The AI's own headings are refused when they hold any digit. Strict on purpose; say if "24×7" style headings are wanted.

---

# Round 2, part "from a draft to the kit" (1 Dec 2026, branch `kit-r2-gate`)

The server side of a drafted section's life: **new → benched → approved → offered to shops → on a website**. It covers items 2
(bench gate) and 5 (join the kit) of the round-2 list above, the server half of item 3, and "the whole-page designs drawing drafts".
Not deployed, nothing applied. With the two switches below off — the default — **no website changes**: no card carries
`site.drafts`, and a card without drafts gets no section and no extra CSS on any design.

## Switches (server env, all read on the server)

| Env | Default | What it does |
|---|---|---|
| `KIT_SECTIONS=1` | off | The owner's API may **add** an approved section to their website. Off: it lists what is on the site and removes, but offers nothing (`open: false`, `fits: []`) and refuses `add` (403). |
| `KIT_AUTO_SECTIONS=1` | off | A **new** website (after a build / its first Premium design) is given at most **one** fitting approved section by itself. Off: the two hook lines do nothing. |
| `KIT_BENCH=0` | on | Turns off the automatic bench run after a draft is stored (the inbox's "Run the check" still works). The bench touches no website, so it is on by default. |
| `QUALITY_SITE_URL` | — | (exists) Where the server's browser opens the preview pages; the bench uses the quality gate's value. |

## 1. The bench gate

* **What is drawn.** `src/lib/kit-draft-sample.ts` now has three TEST shops (`BENCH_SHOPS`): the full sweet shop, **the same shop in
  Hindi** (`SAMPLE_SHOP_HI`, drawn with the recipe's Hindi words) and a **sparse** one (`SAMPLE_SHOP_SPARSE`: three services, no
  photo, no price, no gallery / reviews / questions / timings, one fact). A draft MUST draw on the two full shops; on the sparse one
  "nothing drawn" is right and is not scored.
* **Where.** A new public, never-indexed page `/preview/kit-draft?shop=full|hindi|sparse` (src/app/preview/kit-draft) draws ONE
  recipe (handed over in localStorage `kit-draft-bench`, validated again by `<DraftSection>`) on a sample shop inside a small page
  frame (an h1 and a line), with the same tokens + CSS the inbox preview uses. It reads nothing from the database.
* **How.** `src/lib/kit-bench-server.ts` → `benchRecipe(recipe)`: each shop at **390 and 1280 px** (six drawings) in the quality
  gate's one-at-a-time browser (`withBrowserPage`), `runSiteChecks` on each. `runDraftBench(id)` stores the result in
  `kit_drafts.bench` and sets the status (re-reading the row just before the save, so a decision made meanwhile is kept).
  `queueDraftBench(id)` runs it in the background right after a draft is stored.
* **The decision** (pure, `src/lib/kit-bench.ts`, 14 tests): a draft **passes** only when (a) every planned drawing was checked —
  a page that did not open is "not checked", never a pass; (b) it drew something on both full shops at both widths; (c) **no
  blocking rule** on any drawing: crash, blank, overflow, cut-off, broken photo, junk / made-up text, empty section, clipped text,
  English heading on the Hindi page; (d) the score — phone 60 %, computer 40 %, the engine bench's `pageScore` — is **95 or more**
  (`BENCH_PASS`). Page-level rules (no h1, no contact, too long) are the frame's and are not counted. Pass → status `benched`;
  otherwise it stays (or goes back to) `new` with the reasons. `approved` / `rejected` are never changed by a run.
* **Stored shape** (`kit_drafts.bench`, the existing jsonb column — **no new migration**):
  `{ v: 1, pass, score, phone, computer, at, runs, drawnOn: ["full","hindi"], issues: [{ rule, shop, where, detail?, phone?, computer?, n }] (≤ 10), reasons: string[] }`.
  `readBench` reads it back; a hand-edited "pass" with a low score, a reason or a blocking issue is not believed.
* **No browser** (local dev without `CHROME_PATH`): `GET` says `browser: false`, the button is disabled with a line saying why, and
  `POST { action: "bench" }` answers `{ ran: false, why: "no-browser", message }` — never an error page. Tables missing → 503 with the
  "migration 0103" message, as the rest of the inbox.
* **Inbox** (/admin/kit-drafts): each draft shows the bench line ("Passed · 98 (phone 97, computer 100) · 6 drawings"), when, the
  reasons, the issues the checks saw, and **Run the check** (right `content.manage`, 30 an hour). **✓ Approve** is offered only for
  a draft the bench passed. For any other draft Super Admin sees an amber warning and **Approve anyway**: a confirm box, then
  `override: true`; the server answers 409 `needsOverride` without it. An override is written into the row's note and the audit log
  (`kit.draft_approved`, note `override: …`) and the row carries an "approved without a bench pass" badge. New audit action:
  `kit.draft_benched`.

## 2. Approved recipes are part of the kit

* `approvedRecipes(tradeGroup?)` — `src/lib/kit-approved-server.ts`: rows with status `approved`, each validated again by
  `validateRecipe`, one per recipe id, the trade group's own first and then the ones approved for `general`. Cached five minutes in
  memory (an empty answer one minute), cleared on every ✓ / ✕. Fail-soft: table missing, database down, a bad row → fewer, down to `[]`.
* The chooser — `src/lib/kit-fit.ts` (pure, 8 tests): `fitOf(recipe, content, opts)` and `fittingRecipes(entries, content, opts, max = 2)`.
  A recipe **fits** a card when it **draws** on the card's own content (`drawRecipe`), is **not thin** (at least two parts drawn and
  at least half of what the recipe asks for), is **not already on the card**, and does **not duplicate**. Duplicating is simple on
  purpose: the page already has the kit section of the recipe's `kin` AND every source the recipe reads is what that section
  already shows (`KIN_SHOWS`: services → item, faq → faq, proof → review, process → step, gallery → gallery / gallery.photo, trust →
  facts, about → point / about.photo, visit → hours) — or the card carries a draft of the same kin reading the same sources.
  So "our promise beside a photo" does not fit a shop that has an About section; "facts + questions" fits beside a FAQ section.
* The card's content on the server is `buildContent` (site-adv/content.ts). For that, `splitGlyph` moved to `src/lib/glyph.ts`
  (pure); `card-view.tsx` re-exports it, nothing else changed.

## 3. Where a website gets them

### (a) The owner's API — `/api/site/kit-sections` (the editor UI is another task)

Sign-in (bearer), same origin, 60 calls an hour, the caller's own card (`cardId`, else their newest). The shape is also at the top
of the route file.

```
GET  /api/site/kit-sections?cardId=<uuid>
  → { ready, open, max: 3, on: Section[], fits: Section[] }
     ready  false = nothing to show (no table yet, or nothing approved and nothing on the site)
     open   false = adding is switched off on this server (KIT_SECTIONS) — hide "add"; fits is then []
     on     what the website carries now, in the order drawn (place n → slots draft.<n>.title / .lede)
     fits   approved sections that fit THIS shop and are not on it (≤ 2; [] when on.length = max)
  Section = { draft: uuid | null, id: "recipe-id", name: { en, hi? }, kin, recipe }     // recipe: for a preview with <DraftSection>

POST /api/site/kit-sections   { cardId?, action: "add",    draft: <uuid from fits> }
POST /api/site/kit-sections   { cardId?, action: "remove", draft: <uuid>  |  id: <recipe id> }
  → 200 { ok: true, drafts: SiteDraft[], on, fits }
  → 400 bad request · 401 · 403 { open: false } adding is off · 404 no website · 409 { why: "full" | "on-card" | "not-fit" } · 429 · 500
```

* `add` takes nothing from the request but the row id: the recipe is read from the approved list of the card's trade group and
  must fit the card as it is now. `remove` always works (also with the switch off).
* Saved as `/api/site/photo-check` saves its field: the card is read again just before the save and only `site.drafts` changes.
* **For the editor**: `drafts` in the answer is the card's new `site.drafts`. The editor must put it into its own copy of the card
  (as it does with `photoKinds`), or its next Save writes the old list back. Removing the last section leaves `site.drafts: []` —
  keep the empty list: it tells the auto-add "the owner has had their say".

### (b) Auto-add on a new website — `KIT_AUTO_SECTIONS=1`

`queueKitAutoSection(cardId, delay)` is called beside `queueQualityGate` in `/api/card/build` (`afterBuild`) and in the two places
`/api/card/advanced` puts a first design on. A little before the gate looks, `autoAddSection` gives the website the **first**
fitting approved recipe — only when the website is on, `site.drafts` is not a list yet (never a second time, never after the owner
removed one) and the gate has not looked at this website before (`site.quality` absent: a new website, not an old one changing its
design). Re-read before the save, only `site.drafts` written, logged as `[kit-auto]`.

## 4. Every design draws drafts

* `src/components/site-adv/draft-host.tsx` (new): `<WholeDrafts>` + `<DraftsProvider>` / `<HomeDrafts />` for the whole-page
  designs, `<BasicDrafts>` for the basic site, and the two small CSS strings.
* **Whole-page designs** (Showroom, Kitchen, Practice, Address, Campus, Desk, Profile, the bridal store): the shell (index.tsx)
  hands the home page's drafts down through context; each design file has **one line** — `{body}<HomeDrafts /></main>` — so the
  sections stand after the design's own home sections and before its footer. `.dr-whole` maps the design's short token names
  (`--bg --mu --ln --acc/--ind/--m --acc-ink --r`) to the names the renderer reads, so the section wears the design's colours.
* **Basic site** (site-view.tsx): `<BasicDrafts>` on the home page, before the review invite and the closing band. The basic site
  has the palette tokens; `.dr-basic` adds the section frame it lacks (padding, the three tones, the page width, the dark tone's
  button). The card's content is read with `buildContent`, as on the Premium page, so the slot names are the same.
* `DRAFT_CSS` now reads the type and corner tokens with a fallback (`var(--font-display,var(--look-head,inherit))` …).
* `data-draft` stays on every drafted section on every design. Slots are unchanged.
* Bench shops (`npm run bench:cards`, 41 shops): `draft-kitchen` (whole-page: sweets-kitchen) and `draft-salon` (basic site) carry
  the example recipes, next to round 1's `draft-gym` / `draft-kirana`. Tests draw both hosts to HTML (`draft-host.test.mjs`, 6).

## Not verified / left

* **No browser was run for this part** (rule of the round). Checked without one: tsc, eslint, 28 new unit tests, and the whole
  `SiteView` of draft-kitchen, draft-salon and draft-gym drawn to HTML once by hand (sections present, inside `<main>`, before the
  footer, in the right host) and of three shops without drafts (no section, no draft CSS). **Not seen by eye**: a drafted section in each whole-page
  design's colours and on the basic site at 390 / 1280 — open `/preview/bench` → draft-kitchen, draft-salon. The `.dr-whole` token
  map is the likeliest thing to want a taste fix (e.g. the alt tone on the Showroom's grey page).
* **The bench has never run**: `/preview/kit-draft` + the server's Chromium meet for the first time on the server. First run:
  apply 0103, ask for a draft, watch `pm2 logs` for `[kit-bench]`. If every drawing is "not checked", the preview page did not open
  from the server (see `QUALITY_SITE_URL`).
* The editor UI for (a), the section bar on a drafted section, `draft.<n>.title` typed on the page: another task. A whole-card Save
  from an editor that does not know `site.drafts` drops them (as it would any server-owned field it does not carry over).
* Drafts are drawn on the home page only; "duplicate" looks at the whole website's content, not at which sections the home page of
  this design really draws.
* "Use on one site as new" for an UNAPPROVED draft (round-2 item 3: draft during a build): built in round 3, below.

---

# Round 3 — the rest of Phase 7 (1 Dec 2026, branch `kit-r3-rest`; not deployed, nothing applied, no new migration)

Four things: a draft used on ONE new website "as new", drafted sections on inner pages, monthly drafting, and the inbox showing who
carries what. With the two new switches off — the default — **no website changes and the AI is never called by itself**. The only
thing that is not behind a switch is where an existing draft is DRAWN when its recipe names an inner page; no stored recipe names
one (the field is new), so every draft on a website today stays exactly where it is.

## Switches (server env, read on every request)

| Env | Default | What it does |
|---|---|---|
| `KIT_BUILD_DRAFTS=1` | off | After a NEW website is built, when the kit has nothing for it and its home page clearly lacks something, the AI drafts ONE section; if the bench passes it, it goes on that one website as new. |
| `KIT_BUILD_DRAFTS_PER_DAY` | 20 | The most build drafts the server asks for in a day (0 = none). |
| `KIT_MONTHLY_DRAFTS=1` | off | The monthly cron route drafts a few new styles. Off: the route answers `{ on: false }` and does nothing. |
| `KIT_MONTHLY_DRAFTS_MAX` | 6 | The most monthly drafts in a run, and for the cron in a calendar month (top 12). |

Both also need `GEMINI_API_KEY` and migration 0103; the build draft also needs the server's browser (the bench). Missing → nothing
happens, nothing breaks.

## 1. A draft used on one website "as new" — `KIT_BUILD_DRAFTS=1`

`queueKitBuildDraft(cardId, delay)` (src/lib/kit-build-drafts-server.ts) is called beside `queueKitAutoSection` in the same three
places (`/api/card/build` `afterBuild`, the two first-design places of `/api/card/advanced`), four seconds after it. `buildDraftFor`:

1. The website is on, has never carried drafts (`site.drafts` is not a list) and is NEW (`site.quality` absent) — as the auto-add.
2. **No approved recipe fits** (`fittingRecipes` of the trade's approved list is empty). If one fits, the kit is not lacking.
3. **The card clearly has material the home page does not show** — `buildNeed` (src/lib/kit-build-need.ts, pure, 7 tests). Conservative:
   * only a Premium LIBRARY design, whose home page draws only the home page's own sections (flow.tsx), so we know what it shows.
     A whole-page design composes its home from the whole card and the basic site shows everything: **never a need there**;
   * the card has enough real entries of one list a recipe can read — products / services ≥ 3, reviews ≥ 2 (a placeholder is not
     one), questions ≥ 3, photos ≥ 4, steps ≥ 3, good-to-know points ≥ 3 — and the home page has NO section of the kind that shows it;
   * one need, the first of that order. Timings and the facts are never a need.
4. **One per card, ever** (a `kit_drafts` row with this `card_id` and `created_by = build` is the memory, whatever became of it) and
   the **daily cap** (the rows filed today, plus the server's own count, which also counts answers that were thrown away).
5. The AI is asked once: `draftPrompt` (trade group, the card's lists as COUNTS only, the need, `place: home`) → `cleanDraftOutput` →
   `validateRecipe`. A refused answer is thrown away.
6. The recipe is filed in `kit_drafts` as `new` with the card's id, `created_by: "build"`.
7. It must answer the ask (read the missing list) and fit this card (`fitOf`: draws, not thin, no duplicate) — else it stays in the
   inbox as an idea only (its bench is queued).
8. The draft bench (`runDraftBench`) draws it in the browser. **Only on a pass**: the card is read again (still on, still no drafts,
   the recipe still fits, the row not rejected meanwhile) and `site.drafts = [{ recipe, draft: <row id> }]` is saved — only that field.
   Logged as `[kit-build] <card> added <recipe-id>` (or the one word why not: `no-need`, `kit-has-one`, `cap`, `bench-not-passed` …).

**Rejecting it takes it off.** In the inbox, ✕ on a draft that a build made (`created_by = build`) and that was never approved calls
`dropDraftFromCards(id)`: every card that carries the row is read again and only `site.drafts` is saved without it (the list stays a
list, so nothing is added there again by itself). The page asks first ("is on one website as new … Rejecting it takes the section
off"), the answer says `removedFrom`, the audit note says "taken off N website(s)". A section an OWNER chose — their own "Ask AI"
draft, or one that had been approved and joined the kit — is not removed by a ✕: it stays the owner's to remove.

## 2. Drafted sections on inner pages

* **Schema** (kit-recipe.ts): `place?: "about" | "catalogue" | "gallery" | "contact" | "faq"` — the ROLE of the page
  (site-advanced.ts `pageRole`). Absent = home; `"home"` is never stored, so every recipe from before round 3 validates to exactly
  what it was. An unknown place is repaired to home with a note (style, not safety). The prompt names the pages (rule 6) and
  `DraftAsk.place` asks for one.
* **Where it is drawn** — `draftsOnPage(drafts, page, roles)` (pure): a section stands on the FIRST page of its role; a website
  with no page of that role shows it on home (`standsOn`). Its number `n` stays its place in the whole `site.drafts`, whatever page
  it is on, so `adv-draft-<n>`, `draft.<n>.title` and the editor's `draft:<n>` rows do not move.
  * Premium (library) design and the whole-page designs' fallback pages: `AdvPageBody` (site-adv/pages.tsx) takes `drafts` and
    `placeDrafts` puts them just before the page's closing WhatsApp / Call band (every template ends with `slot("cta")`), or at the
    end of a page with no band. On a whole-page design they are wrapped in `.dr-whole` (`WholeDrafts`, now with `at` = the numbers).
  * Home: as before — minus the sections that stand on an inner page.
  * The bridal store (it draws its own inner pages) and the basic site: every section stays on home.
  * No design file was edited.
* **Fitting considers the page** (kit-fit.ts): `sitePages(card, present)` says which roles a website has and which kit sections
  each page itself draws; `fitOf` asks "duplicate?" of the page the recipe stands on (`FitOpts.roles`, `.at`), and two drafts are
  the same only when they are the same kin, the same sources AND on the same page. **One change for home sections on a library
  design**: "the page already has it" is now asked of the home page's own sections, not the whole website — so "our promise beside a
  photo" fits a shop whose About lives on its own page. Whole-page designs, the bridal store and the basic site judge home by the
  whole website, as before. This only matters where a kit switch is on.

## 3. Monthly drafting — `KIT_MONTHLY_DRAFTS=1`

* The chooser (src/lib/kit-monthly.ts, pure, 7 tests) `pickMonthlyAsks({ groups, have, usage, month, max })`: for every trade group ×
  kind of section (reviews, questions, products, about, steps, photos) it counts what the kit has — approved recipes of the trade
  or of `general`, plus drafts still waiting — and takes the pairs with fewer than two. Order: the emptiest; then where owners take
  the kit's own looks of that kind back (`lookScore` under 0.4 for that trade); then the trades that use the editor most; ties turn
  with the month. At most one ask per trade group and two per kind in a run.
* The run (src/lib/kit-monthly-server.ts `runMonthlyDrafts`): `usageScores()` + `kit_drafts` → the chooser → one AI recipe each
  (two at a time) → filed as `new`, `created_by: "monthly"` (the button: `monthly · <who>`) → `queueDraftBench`. No card is touched:
  a monthly draft reaches a shop only after the bench and Super Admin's ✓.
* **Cron route**: `GET /api/cron/kit-monthly`, authorised like every cron route (`x-cron-key` = `CRON_KEY`). With the switch off:
  `{ ok: true, on: false, made: 0 }`. On: never more than `KIT_MONTHLY_DRAFTS_MAX` in a calendar month, however often it is called.
* **The cron line is NOT installed** (deploy.sh is untouched). The owner adds it on the server when wanted — the 2nd of each month,
  10:00 IST — with the caller script `scripts/kit-monthly.sh` (reads `CRON_KEY` from the app's `.env.local`, as the other scripts):
  ```
  printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '30 4 2 * * root bash <APP>/scripts/kit-monthly.sh >> /var/log/shubhora-kit-monthly.log 2>&1' > /etc/cron.d/shubhora-kit-monthly && chmod 644 /etc/cron.d/shubhora-kit-monthly
  ```
  (`<APP>` = the app's folder on the server, the `$APP` of deploy.sh) and sets `KIT_MONTHLY_DRAFTS=1` in the server env.
* **Kit inbox → "Draft this month's ideas now"** (Super Admin, `settings.manage`; `POST { action: "monthly" }`, 3 an hour): the same
  run whatever the switch says, after a confirm box. Audit action `kit.monthly_drafted`.

## 4. Kit inbox

Each draft now shows **page: home / faq …**, **on N websites** with a few of their names (one fail-soft read of the cards that have
`site.drafts`), and for a build's draft **new on one site** (or "made for one site" when it never got on). GET also answers
`switches` (both new switches and their caps), shown beside the monthly button.

## Tests added (round 3)

`kit-build-need.test.mjs` 7 · `kit-monthly.test.mjs` 7 · `kit-recipe.test.mjs` +4 (place) · `kit-fit.test.mjs` +3 (pages) ·
`draft-host.test.mjs` +2 (numbers, `placeDrafts`).

## Not verified / left after round 3

* **Nothing of round 3 ran against the AI, the database or a browser**: the build draft, the monthly run, the cron route, the ✕
  removal and the inbox's new badges were checked by tsc, eslint and the unit tests of the pure parts only. First run: set the
  switch, watch `pm2 logs` for `[kit-build]` / `[kit-monthly]`.
* The carriers read asks PostgREST for `cards?select=id,username,drafts:data->site->drafts&data->site->drafts=not.is.null` — not
  tried against the live database; if it fails the inbox simply shows no "on N websites" (and a ✕ removes nothing — check the log).
* A build draft is added a minute or two after the build, usually AFTER the quality gate's look, so the gate has not seen that
  website with the section on it (the bench has seen the section on the sample shops).
* **A need on a whole-page design's home** (Showroom, Kitchen …) is never found: its home is composed from the whole card. It needs
  each design to say which lists its home shows (its section list and `parts.hide` are there in site-advanced.ts).
* The editor: "More sections" still offers and adds on the home page only; a section that stands on an inner page has its bar row
  (`draft:<n>`) only while that page is in the window — not checked in a browser. The owner's "Ask AI" does not ask for a place.
* The whole-page designs' OWN inner pages (the bridal store's) do not draw placed drafts — they stay on home there.
* A ✕ does not take an approved-then-rejected section off the websites whose owners added it.
* Still open from before: sources for the card's other blocks (table rows, showcase tiles …), a `kicker` primitive, events for
  drafted sections, the 🎨 picker's own order by usage.
