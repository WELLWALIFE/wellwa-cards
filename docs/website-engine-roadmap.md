# The website engine — the full roadmap

Owner, 30 Nov 2026: "अब आपने कई सारी साइटें रिव्यू कर ली, अपना खुद का स्ट्रक्चर भी देख लिया। बेस्ट, इजी, परफेक्ट एंड प्रोफेशनल
तरीका क्या है, उसका पूरा रोड मैप तैयार करो, फिर वर्क स्टार्ट करो।" Before that: "हम चाहते हैं हमारा इंजन इतना स्ट्रॉन्ग हो कि
कुछ भी बनाए परफेक्ट बने" (pre-launch: few customers, most sites in test mode).

This is the master plan. It brings together docs/website-framework.md (content / modules / designs), docs/on-page-editor.md (edit
on the page itself) and the reviews of GoDaddy Airo, Canva Websites and Shopify's theme editor (free test sites, 30 Nov 2026, nothing
published or bought). Each phase is built, checked on the test bench, shown to the owner and deployed only on the owner's yes.

## The decision: a growing kit + an AI designer, never free AI code

| | Library only (old way) | AI writes every site (GoDaddy) | **Kit + AI designer (ours)** |
|---|---|---|---|
| Look | standard | new each time | different per shop, always designed |
| Editing | safe | breaks (code rewritten by line numbers; edit mode showed half a page black) | safe: every part has a named slot |
| Made-up data | no | yes (phone +91 12345 67890, prices, an ended subsidy) | never: numbers only from the shop's data |
| Phone | fine | unchecked | checked by the bench before it ships |
| Cost / speed | free, instant | ~2½ min a site, ~1 min and AI credits a change | AI only to choose and write; edits free and instant |
| New / latest | by hand | yes | AI drafts new sections; they join the kit after the bench passes them |

What exists already (code map, 30 Nov 2026) is most of the kit:
* **Premium designs**: 15 hero, 8 trust, 12 about, 14 services, 11 gallery, 9 proof, 7 process, 7 faq, 6 visit, 6 cta, 7 footer
  variants (src/lib/site-advanced.ts, registry.ts), ~340 archetypes in 35 trade groups (site-advanced-archetypes.ts), palettes, font
  pairings, shapes, density, motion. Hand-made whole-page designs: the Showroom (motors) and the bridal store (two looks).
* **The designer**: /api/card/advanced puts the trade's finished design first, else the first library design (no AI); the AI path
  (designAdvanced: review, spec, copy — Gemini) adapts an archetype; specFromSeed is the no-AI fallback.
* **The build**: /api/card/build composes the card (composeCard), audits it (auditCard, textAudit, applyThinText) and lets Gemini
  write the words; the trade seeds (site-recipes.ts, trade-data/*, trade-templates/data.json with photos per trade) fill what the AI
  leaves.
* **Editing**: draft / live, undo, versions (card_versions), ✏️ chips on the preview (?tap=1) that open the right sheet, hide / order
  for the whole-page designs.

What is missing is not more designs first — it is **proof**: nothing measured whether every site the engine makes is right. So:

## Phase 0 — The engine test bench ✅ built 30 Nov 2026

* `npm run bench:cards` builds **25 TEST shops** (3 per family + a long-name case) through the same steps as /api/card/build, with the
  AI's words left empty (the floor a site never falls below), and gives each the design a real build gives: Premium (specFromSeed),
  a finished whole-page design (fixedSpecs) or the basic site. Hard on purpose: Hindi only, no photos, no prices, MRP only, a very long
  name, a flyer as the banner, almost nothing filled in, 12 products with long names. Written to work/bench/cards (never deployed).
* `/preview/bench` (dev only) draws every page of every shop with the real renderer at phone 390 px and computer 1280 px, runs
  src/lib/site-checks.ts on it and scores it: crash, blank, wider than the screen, cut off at the edge, broken photo, code words,
  made-up text, empty / thin section, text out of its box, the same photo again and again, no Call / WhatsApp, tiny text, small
  buttons, headings, photo descriptions, page length, English headings on a Hindi page. Phone weighs 60 %.
* Also per shop: **engine problems before drawing** (e.g. a finished design lost) and **fullness** (siteDepth: address, prices,
  reviews, photos, hours, about).
* Each run is kept in work/bench/results/ (latest.json + one file per run), so every change can be compared with the last.
* `runSiteChecks` is self-contained, so the same checks can run on the server's Chromium for every new site (Phase 3).

**Baseline, 30 Nov 2026 (25 shops, 292 page checks):** engine score **98** (phone 97, computer 99). The score is "nothing broken";
fullness is shown beside it (an almost-empty shop can score 100 and still be thin — that is what fullness is for).

**First findings:**
1. FIXED — a long business name cut the spec's seed at 80 characters and with it the "|fix:" mark at its end: the shop silently lost
   its Showroom / bridal store design (src/lib/site-advanced.ts cleanSeed; test src/lib/site-advanced-seed.test.mjs; checked on the
   page: the long-named bridal shop now draws the Couture House).
2. FIXED — timings written inside the day ("Mon–Sat 10am–8pm") were dropped by the Premium inner pages, so "Enquiry timings" /
   "पूछताछ का समय" showed a heading over an empty table (coaching, school, trainer Join pages; site-adv/page-more.tsx).
3. Queued — photos without a description (alt) in banner / about / process sections: all 25 shops.
4. Queued — text under 11 px on phones (19 shops, mostly small labels and footers); buttons under 32 px (header links of the bridal
   store, slider dots, the basic site's "Home" crumb).
5. Queued — the same photo three times on one page (dental: banner, about and process).
6. Lesson: the WSL dev server does not see edits made on the Windows drive — restart it after every change before a bench run.

## Deploy rule (owner, 30 Nov 2026)

Nothing that can disturb live work goes out: owners may be editing their sites while this is built. Each phase is committed and pushed
on the branch and passed by the bench; a deploy happens only on the owner's yes, as a whole tested piece, checked live right after
(health, live sites, the editor). deploy.sh restarts the app for a few seconds — deploy at a quiet hour.

## Phase 1 — Fix what the bench finds ✅ committed 30 Nov 2026 (16b0eff8, not deployed)

Done: every photo described (PicAlt: the business's own words where a section gave none); no text under 11 px and 40 px links on
phones (one rule set in the Premium base CSS + the basic site's breadcrumb); fewer repeated photos (About / booking band / closing card
each start at their own place in the page's photos, the banner inset skips the About photo, the About photo is not the banner's own,
the bridal store's tiles use unused photos). Bench: tiny text 19 → 0 shops, small buttons 5 → 0, photo descriptions 25 → 0.
Left for Phase 2: a product photo shown three times (banner, About, gallery) in 10 shops — needs a photo per slot.

### (original plan)

* Photo allocation: one photo at most once per page, the best ones to the banner and products, the rest to the gallery.
* Every photo gets a description from the shop's own words (product name, section, business).
* Readable on a phone: no text under 12 px, buttons at least 40 px.
* The rule from now on: **no deploy that lowers the bench score**; every bug found on a live site becomes a bench shop or a check.

## Phase 2 — status 30 Nov 2026 ✅ slots built (eb6a17a5 … a72bcdee, not deployed)

* src/lib/site-slots.ts: the vocabulary (text / photo / data / action, limits), one NUMBERS rule (from 1, by place in the data; a
  product by its place among all items — Offering.no) and the DESIGN WORDS rule (`data-ui`). Tests: site-slots.test.mjs.
* Every Premium design, the Showroom, the bridal store and the basic site name what they draw (`data-slot`); built by parallel agents,
  one file group each, then one pass to unify the numbers.
* Bench: "editable" = what a visitor sees that sits in a named slot — 61% → 91% overall, 86–95% per shop; engine score 99.
* Left: one basic-site product heading ("Treatments") without a block number; per-design photo repeats (below).
* Photo repeats left (9 shops) are layout rules of single designs, moved to Phase 6: the bridal store shows the same few products on
  three shelves (categories, new arrivals, bestsellers) and puts product photos in the occasion tiles; the basic site puts product
  photos in the banner collage, a carousel and the product cards. Fix per design: distinct items per shelf when there are enough,
  fewer shelves when there are not.
* Update (30 Nov, c8741dbf + 3dc30097): bridal store shows each photo once; About photo comes after the banner's borrowed photos
  (SPARE_AT); the basic home strip leaves out product photos. Bench: engine 100, repeats only in ev-showroom (test data reuses
  one photo), editable 91%. Left: thin-section in coaching / school / yoga-trainer, one long heading (mobile-store).
* Phase 5 ✅ 9d0e9530 (lib/design-pick.ts): the first three designs offered differ (tone, heading face, density, colour); a new
  website skips a look another shop of the same trade nearby wears. Not yet run against the live database.

### (original plan)

## Phase 2 — The base: styles and slots (one base for the editor and the AI)

* Every section variant declares its **slots**: each word with a length limit, each photo with its shape, and which slots are shop data
  (price, phone, address, hours — never typed on the page, never made up).
* `data-slot` names in the rendered page (`hero.title`, `models.3.photo`), so the editor can select exactly one thing.
* The bench checks that every visible word and photo has a slot or is shop data (the "editability test").

## Phase 3 — Quality gate on every real site

* The same checks run on the server's Chromium for every new or rebuilt site, on phone and computer. A low score: the engine tries the
  next design of the kit by itself; still low: Super Admin sees it with the reason.

**Built (30 Nov 2026, not deployed yet):** src/lib/site-quality-gate.ts (pure: score — phone 60% — top 10 issues, pages, merge;
test site-quality-gate.test.mjs) and src/lib/site-quality-gate-server.ts (server only). After a build (paid order: 2 min; app build:
10 min, whatever the owner saved) and after the first Premium design (`first` / quiet apply: 1 min) the card is queued; one check at
a time draws the card through /preview/site in the shared browser of src/lib/render-page.ts (`withBrowserPage`, one job per page and
width), home + 3 menu pages at 390 px (mobile) and 1280 px, runs `runSiteChecks` from its own source, and saves only `site.quality`
on the card as it is then. Drawn from the card, not the public address: a new website is held 24 hours and the address shows only
the card meanwhile. Super Admin → Website quality (/admin/site-quality, GET/POST /api/admin/v2/site-quality): worst first, the
issues, "Check" for one website now (also for websites made before the gate). QUALITY_GATE=0 turns the background check off;
QUALITY_SITE_URL points it at another address. Not done yet: trying the next design by itself when the score is low.

## Phase 4 — Edit on the page itself (docs/on-page-editor.md)

1. Section bar on the page: ✏️ ⬆️ ⬇️ 👁️ 🎨 ⋯, hidden sections as a grey strip, 📱 / 💻 switch.
2. Tap a word → type in place; tap a photo → Replace (gallery, camera, the shop's photos, photos that fit the slot); shop data opens
   its own field.
3. 🪄 AI for one slot: three options, swiped on the page, ✓ keeps one.
4. 🎨 Look: 3–4 looks of a section swiped in place.
5. ➕ between sections (a picture of each), pages strip at the bottom.
6. Named versions; nothing reaches customers before "Live करें".

## Phase 5 — The AI designer: three real options

* From the form and photos the AI picks family, palette, fonts, sections, order and looks from the kit (it never writes code) and fills
  slots within their limits — three clearly different sites (premium / bright / classic) to choose from.
* Two shops of the same trade in the same city never get the same combination.

## Phase 6 — One good design for every family

* Today: Showroom and Store have whole-page designs. Next: Food, Clinic & care, Learning, Services, Property & stay, Personal brand —
  one each, built on the slots of Phase 2 and passed by the bench. Then more looks per family.
* 30 Nov: Food ✅ d3fb7d10 — "The Kitchen" (food.tsx, marks `sweets-kitchen` / `dining-kitchen`, FOOD_SECTIONS; editor lists via
  `wholeSections()`); bench shops kitchen-dhaba / kitchen-sweets 100 / 100, editable 91–92%.
* 1 Dec: the other five ✅ ceac2651 (built in parallel, one agent each, merged here): The Practice (care.tsx — clinic, beauty; mark
  `-care`), The Campus (campus.tsx — coaching, school, playschool, college, fitness; `-campus`), The Desk (desk.tsx — homeservice,
  advisory, tech, creative, travel; `-desk`), The Address (estate.tsx — property, stay; `-estate`), The Profile (profile.tsx — leader,
  community; `-profile`). One table draws them all: index.tsx `WHOLE_DESIGNS`, site-advanced.ts `WHOLE_LISTS` + `wholeSections()`.
  A new whole-page design = its file + one row in each + FIXED entries + two bench shops.
  Bench (quick, home pages, 37 TEST shops): engine 100 / 100 / 100, editable 98%. Full run (inner pages) not repeated after the merge.
  Open: the owner's eye on each look; each design's own "looks" (🎨) per part; slot names the agents added outside site-slots.ts
  (order.*, quote.*, areas.*, find.*) are not in the vocabulary yet; BookTime shown without checking the owner has booking hours.
* 1 Dec: each of the six has its own looks (🎨) ✅ — branch `looks-six-designs`. One registry, `src/lib/design-parts.ts`
  (`DESIGN_PARTS`, keyed by the seed mark; `SHOWROOM_PARTS` is its `showroom` row, unchanged). Saved as before in
  `site.advanced.parts[<part>] = <look id>`; `cleanParts(v, seed)` keeps only the looks of the design the seed draws. The FIRST id is
  the look the design had, so a site that chose nothing draws exactly as before (no switch needed: only the owner's pick changes a
  page). A look is CSS on the same markup (`data-look` on the section, under the design's own prefix): same slots, same `data-sec`,
  each photo still once. The part key is `hero` or the section's own key (`data-wsec`), which is how ◀ 🎨 Look ▶ finds it.

  | Design (mark) | Banner — `hero` | Main list |
  |---|---|---|
  | Kitchen (`-kitchen`) | `cover` · `split` · `type` | `menu`: `card` · `board` (dark, two columns) · `tiles` (sliding row) |
  | Practice (`-care`) | `arch` · `cover` · `type` | `care-treat`: `rows` · `cards` · `rail` |
  | Campus (`-campus`) | `frame` · `cover` · `type` | `campus-courses`: `cards` · `rows` (compact, small photo) · `rail` |
  | Desk (`-desk`) | `side` · `cover` · `light` (light paper, photo as a band) | `desk-services`: `sheet` · `cards` · `rail` |
  | Address (`-estate`) | `cover` · `split` · `type` | `estate-listings`: `feature` · `rows` (compact, small photo) · `rail` |
  | Profile (`-profile`) | `plate` · `cover` · `type` | `profile-work`: `record` · `lines` · `rail` |

  `cover` = words on the full photo, `split` = words beside the photo, `type` = big centred words with a small photo, `rail` = a
  sliding row. With no photo the banner keeps its words-only form (Desk and Profile: `cover` falls back to the first look).
  Editor: "Section designs" and ◀ 🎨 Look ▶ read the registry (`lookDesign` / `lookParts` in edit/page.tsx; sketches in
  site-adv/look-sketch.tsx); look events are named `<design>.<part>` (`kitchen.menu`). Bench: six TEST shops `looks-*` wear looks
  other than the first. A new look = its id appended in design-parts.ts + its words there + its CSS in the design's file.
  Open: checked by types, unit tests and the bench build only — no one has looked at the new looks in a browser yet.

## Phase 7 — The kit grows by itself

* When a shop needs something the kit lacks, the AI drafts a new section variant within the rules (slots, style tokens, phone check).
  It is used on that site as "new"; after the bench passes it and Super Admin says ✓, it joins the kit for everyone.
* Usage teaches the kit: looks owners keep rise, looks they undo fall. Each month a few new styles are drafted from what is current.

**Round 1 built (1 Dec 2026, branch `phase7-kit-grows`, not merged, not deployed) — docs/kit-grows.md.** The AI never writes code: a
drafted section is a RECIPE (JSON of six primitives reading named sources of the card — src/lib/kit-recipe.ts: validator, draw model,
prompt, cleaner) drawn by ONE renderer (site-adv/draft.tsx, `dr-` CSS) only on a card that carries `site.drafts` (nothing writes it
yet). Usage scores and a careful ordering helper (src/lib/kit-usage.ts). Super Admin → Kit inbox (/admin/kit-drafts): drafts drawn on a
TEST shop, ✓ / ✕, "ask the AI"; works before the tables exist. Migration FILE supabase/migrations/0103_kit_grows.sql (kit_drafts,
kit_look_events) — the owner applies it. 30 unit tests. Not done: recording events, auto-drafting in the build, approved recipes
offered to shops, a bench run in a browser (round 2, listed in the doc).

## Afterwards (from docs/website-framework.md, still open)

Google (review stars, area pages, Business profile sync), owner's numbers (visit sources, bookings), modules B (menu / cart, quote,
batches, team, property, packages, portfolio), more site languages, legal pages, brochure / QR.

## How to run the bench

1. `wsl -e bash -lc "source ~/.nvm/nvm.sh; cd /mnt/c/Projects/wellwa-cards && npm run bench:cards"` — builds the TEST shops.
2. Dev server (`preview_start next-dev-wsl`, port 3103) → open `http://localhost:3103/preview/bench` → **Full (every page)**.
3. Results: on the page, and in work/bench/results/latest.json.
