# Edit on the page itself — the plan

Owner, 30 Nov 2026: "साइट का कोई भी पेज खोलें, उसमें जो सही नहीं लग रहा हम उस पे एडिट करें … वहीं पे मल्टीपल ऑप्शन आ जाए,
रिप्लेस करना है, टेक्स्ट एडिट करना है, ऊपर ले जाना है, नीचे ले जाना है … ईज़ी माहौल होना चाहिए, कन्फ्यूजिंग नहीं" and
"कोई भी कहीं भी साइट बने but वो edit easily होनी चाहिए", then "Haan, plan banao".

Status: **plan only, nothing built yet.** Each round is built, checked locally, shown to the owner and deployed only on the
owner's yes for that round. It sits on top of docs/website-framework.md (content / modules / designs kept apart).

## What we saw (free test sites, 30 Nov 2026, nothing published or bought)

| | GoDaddy Airo | Canva Websites | Shopify theme editor |
|---|---|---|---|
| Tap a part | text: type in place + "tell me how to change this" AI box + style bar | small bar beside it: comment, lock, copy, delete; double-click to type | name tag + floating bar: **Ask for changes (AI), copy, hide, delete**; that block's settings open on the left |
| Section controls | only by chat | **rail beside each section: ↑ ↓, hide, lock, copy, delete, + section** | tree on the left (section → blocks), drag to move, eye to hide |
| Photo | Replace (library, upload, stock search pre-filled), Modify (AI), delete | Replace, crop, flip, eraser; "Magic recommendations" | per block settings |
| Add | chat ("add a FAQ") | + section, page strip at the bottom | "Add section" with search, groups, **a picture of each option on hover**, Generate (AI); **+ between parts in the preview** |
| Phone preview | desktop / tablet / phone | side panel, desktop / phone | phone button |
| Safety | every chat change is a named version | undo / redo | Undo / Redo, nothing live until Save |
| Weak point | invents data (phone +91 12345 67890, models, prices, an ended subsidy); rewrites page code by line numbers | free placement: longer text **broke the phone layout** | moving a section = drag in the tree, hard on a phone |

Shopify's shape is closest to ours: fixed sections with blocks, the page adapts to the phone, words like a product's name and
price come from the shop's data (a "Title" pill), not typed by hand.

## The editor we build

The preview **is** the editor. One switch on top: **✏️ Edit**. Off = the site as a customer sees it.

### 1. Section bar (Canva's rail, made for a thumb)
Every section, when Edit is on, carries one bar (always shown on touch, on hover with a mouse):

`✏️ Edit · ⬆️ · ⬇️ · 👁️ Hide · 🎨 Look · ⋯ (copy, delete)`

* ⬆️ ⬇️ are buttons, not drag — drag of sections only with a mouse, as an extra.
* The banner stays first; header and footer have only ✏️ and 🎨.
* Hidden sections stay in the editor as a thin grey strip "Hidden — 👁️ Show", never on the live site.

### 2. Tap a piece inside a section (Shopify's floating bar)
Every word and photo a design shows has a **slot name** (`hero.title`, `models.3.photo`, `faq.2.q`), set by the design itself.
A tap selects that slot: an outline, a small name tag ("Heading", "Model photo") and a bar:

* **Text** — ✏️ type in place (the tap puts the cursor in the words; a length limit per slot shown as "32 / 40") · 🪄 AI · ↩️
* **Photo** — 🔄 Replace (gallery, camera, the shop's own photos, photos that fit this slot) · ✂️ crop / position · 🗑️
* **Shop data** (price, phone, address, timings, a product's name) — not typed on the page. The tag says "From shop details",
  and ✏️ opens that one field (the product's price, the phone) in a small sheet. The website can then never show a made-up
  number.
* A slot a design does not have cannot be selected — no free placement of elements (that is what broke Canva on the phone).

### 3. 🪄 AI for one slot only (GoDaddy's box + Shopify's "Ask for changes")
"छोटा करो", "Hindi में करो", "और भरोसेमंद". The AI returns **three options** for that slot only, inside its length limit,
in the chosen language. They show on the page one after another (swipe ‹ ›), ✓ keeps one, ✕ leaves it as it was. It never
touches another slot, the layout or shop data, and never invents numbers.

### 4. 🎨 Look — "ये कैसा रहेगा, ये कैसा रहेगा"
For a section: 3–4 looks of the same content, swiped on the page itself (‹ 2 / 4 ›), ✓ keeps one. For the whole page:
the design family and its colours, the same way.

### 5. ➕ Add, pages, phone / computer
* **➕ between two sections**: a sheet with sections that fit this trade, each with a picture, and "Ask AI to make one".
* **Page strip** at the bottom: Home · Models · Contact · … · ➕ page (rename, hide, move in its ⋯).
* **📱 / 💻** on top switches the preview width.

### 6. Never afraid
* Top bar always: ↩️ Undo · ↪️ Redo · **Draft · "Live करें"**. Nothing reaches customers before "Live करें".
* Every change lands in the version list with a name ("Models moved up", "Banner photo replaced").
* The editability test (website-framework.md step D): for every design, an automatic check that every visible part has a slot
  or is shop data, and that its bar opens. A design that fails is not offered.

## Built on what exists

* `src/app/preview/site/view.tsx` already puts a ✏️ chip on every section in `?tap=1` and tells the editor with
  `postMessage({ type: "preview-edit", … })`; the editor focuses parts with `preview-focus`. Round 1 grows that chip into the
  section bar and adds a `preview-act` message (`up` / `down` / `hide` / `look`, with the section's `data-sec` or `data-blk`).
* Hide / order for the whole-page designs (`site.advanced.parts.hide` / `order`, `showroomOrder`) and for the block designs
  already exist in `src/app/poster/website/edit/page.tsx` (`srMove`, `srToggle`) — the page bar calls the same functions, so
  Undo, Draft / Live and versions work unchanged.
* `edit-status.ts` (`partFor`, SEC_PART) maps a tapped section to its sheet; round 2 adds slot names next to it.

## Status 30 Nov 2026

* Round 1 ✅ built (3e8f9c79): the bar ✏️ ↑ ↓ 👁 on every home section of the Showroom / bridal store (by `data-sec` / `data-wsec`),
  the owner's own sections of a Premium home (`data-blk`) and the basic site's home (`data-hk`); hidden ones in a strip at the top with
  "Show". The editor sends what each may do ("preview-bar") and applies a tap ("preview-act") with its own functions. The 📱/💻 switch
  is the editor's existing phone-width preview.
* Round 2 ✅ words (e70f93a7): the owner's words typed in place (lib/slot-target.ts: banner, About, questions, steps, own blocks);
  "preview-text" → the editor writes the card. Photos: a tap still opens the section (✏️) — the Replace sheet for one photo slot is next.
* Round 2 photos ✅ (d3b41861): a tapped photo with a place of its own (banner, own banners, logo, About, gallery n-th, page top,
  own blocks) → the editor opens the phone's photos / camera → uploaded → put there.
* Round 3 ✅ (4f4cbf6e): 🪄 beside an open line → api/site/slot-ai → three versions within the limit, no made-up numbers → ✓.
* Round 4 ✅ (6bcefdc9): ‹ 🎨 › on Premium design sections and the Showroom's header / banner / models (the picker's own looks).
* Round 5 ✅ (f731b2a6): ➕ under each home section opens Add section; a pages strip at the foot of the window.
* Round 6 ✅ (96b9ba4e): each earlier version says what changed after it (no DB change). The first-time two questions move to the AI
  designer (roadmap Phase 5).
* Round 6, the two questions ✅ (1 Dec 2026, branch booking-and-onboarding; lib/site-taste.ts, components/poster/taste-questions.tsx):
  "How should your website look?" (Simple & clean / Bold & bright / Classic & premium) and "How should the words sound?" (Friendly /
  Professional / Festive & local) — big chips, Hindi and English, both skippable. Asked on the build form (sent with the build and
  with `{ first }`), else once at the top of /poster/site/choose for an owner never asked; reopened from Edit → Design → "Style & tone"
  (`?taste=1`). Stored as `site.taste { style?, tone?, at }` through api/site/status → patchSite → `cleanTaste`.
  Style orders the designs offered and the first pick (`stylePick` in lib/design-pick.ts: finished "|fix:" designs first, the best fit
  leads the library, the first three still clearly different, weak-usage designs last, `firstFree` unchanged); it never changes the
  design a website wears. Tone is one line (`toneLine`) in the build's copy prompt, the Premium copy prompt and 🪄 slot-ai; words
  already on a website are not rewritten. A skipped question changes nothing. No switch (only the owner's own answer acts), no SQL.
  Not checked signed in, and no AI call was run.
* The booking button (same branch; lib/book-action.ts, site-adv/book-time.tsx): the tap asks api/book/<username> once and opens the
  sheet only when a free hour is offered; otherwise the same button opens WhatsApp with "I'd like to book <service> — which time
  suits?", else a call. `NEXT_PUBLIC_BOOK_OWNER_OFF=1` (off by default) also respects the owner's "no bookings" / "on leave until"
  from AI Training.
* **Booking hours** (1 Dec 2026, branch `booking-hours`): the owner sets when the website's Book button takes bookings. Where:
  editor → **Settings** tab → the row "Booking hours / बुकिंग का समय" (one-line summary under it, e.g. "Mon–Sat · 10 am – 7 pm ·
  1 hour each") → a sheet: switch "Take bookings on the website", seven day chips, From / To (whole hours; the last booking starts
  at "To"), each booking 30 min / 1 hour, days ahead 3 / 7 / 14 / 30, closed dates (max 30, past ones dropped on save). It goes
  through the editor's `set({ booking })`, so Undo / Save work as for everything else; stored as `card.site.booking`
  (`SiteBooking` in lib/types.ts) through api/site/status → patchSite → `cleanBooking` (lib/site-booking.ts).
  **Defaults (no setting = exactly as before): every day, 9 am – 8 pm, 1 hour each, 7 days ahead, no closed dates, bookings on.**
  api/book/<username> (GET and POST) and lib/booking-slots.ts follow it; switched off → the API answers `why: "off"` and the button
  opens WhatsApp / a call (and is that link from the first paint, no env switch — it is the owner's own choice). A 30-minute slot
  travels as a half hour in the same `hour` field (16.5 = 4:30 pm); a booking blocks the slot its start falls in. India time.
  Not changed: the WhatsApp desk (bridge/shop-desk.mjs) still offers its own 9 am – 8 pm hourly slots. No SQL, no env switch.
  Unit tests: src/lib/site-booking.test.mjs. Not checked in the signed-in editor or on a phone.
* Drafted sections (Phase 7 round 2, docs/kit-grows.md): `preview-bar` rows `draft:<n>` (with `tag`) give a `data-draft` section a
  "New" tag, ↑ ↓ and 👁 — no ✏️, no 🎨; `preview-text` / `preview-ai` carry `lang` so `draft.<n>.title` / `.lede` are typed in the
  language on show; "More sections" and "Ask AI to make one" sit above the Add-section sheet.
* All checked with a harness standing in for the editor (and unit tests), not yet in the signed-in editor; the AI call of round 3 not
  run here (no AI key on this machine).

## Rounds

| Round | What the owner sees | Main files |
|---|---|---|
| 1 | Section bar on the page: ✏️ ⬆️ ⬇️ 👁️, hidden strip, 📱/💻 switch | view.tsx, edit/page.tsx |
| 2 | Tap a word → type in place; tap a photo → Replace sheet; shop data opens its field | slot names in the designs (showroom, store1, flow), view.tsx, a slot registry in src/lib |
| 3 | 🪄 AI for one slot, three options swiped on the page | an API route for one-slot rewrite, view.tsx |
| 4 | 🎨 Look swipe per section and for the page | design variants, view.tsx |
| 5 | ➕ between sections with pictures, page strip at the bottom | edit/page.tsx |
| 6 | Named versions, editability test for every design, first-time 2 questions (style, tone) | card-versions, a test script |

## Open for the owner

1. Text on a phone: **one tap selects, the ✏️ in its bar starts typing** (recommended — a single tap types by mistake while
   scrolling), or a double tap?
2. Which designs get round 2 first: the Showroom, the bridal store, or the block designs used by most trades?
