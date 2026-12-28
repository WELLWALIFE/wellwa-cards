# One website framework for every business — the plan

Owner, 29 Nov 2026: "केवल EV स्कूटी की साइट नहीं, हमें ढाँचा बनाना है सभी के लिए परफेक्ट — भरी-पूरी साइट्स, एडवांस
फीचर्स, नाइस लुक, और एडिट के ऑप्शन परफेक्ट काम करें", then "और कुछ जो अभी भी मिसिंग है?" → "add karo".

Status: **plan only, nothing built yet.** Each round is built, checked locally, shown to the owner and deployed only on the
owner's yes for that round.

## Why websites still come out "theek-thaak"

* Two ways of building exist today. The hand-made whole-page designs (Showroom for motors, the bridal store) come out well. For
  every other trade (25+ groups) the AI picks one variant per section and stacks them: each piece is fine, the page is not
  designed as a whole, text lengths and photos vary, so the result is uneven.
* Even a hand-made design shows weak content as it is (Vipin's Showroom, 29 Nov 2026: a printed flyer as the banner photo, a
  2,000 px model list with a price on one model only, three thin "why us" points, no address / map / reviews, the rental
  business missing).
* Content, features and design are mixed together, so a fix in one place breaks another and the editor does not always match
  the design on the page.

## What the big ones do (Shopify, Wix, Squarespace, Durable; Ola Electric and TVS iQube read on 29 Nov 2026)

* Three layers kept apart: **content** (typed fields), **features** (modules per trade), **design** (whole pages by a designer;
  the AI only fills words and photos into fixed slots, with length limits).
* A section with too little content is hidden, never shown half-empty.
* Photos are chosen and cut for the slot they go in.
* After building, an automatic check (screenshots + rules); premium plans get a human look.
* EV brands specifically: on-road price by city + subsidy, EMI calculator (12–60 months), petrol-vs-EV savings, test-ride
  booking with date, time slot, model, at-home option and OTP, colour picker with photo change, spec table, model comparison,
  360° view, brochure PDF, bank finance offers, accessories with prices, warranty / roadside / numbers as trust.
* What we have and they did not show: WhatsApp AI 24×7, AI chat on the site, the site's own installable app, every enquiry in
  the CRM with follow-ups, Hindi + English.

## The framework

### 1. Content — one foundation for every trade

| Field group | For |
|---|---|
| Identity: name, logo, colour, one line, city | all |
| Contact: phone, WhatsApp, address, map, hours | all |
| **Items** — called product / service / course / room / dish / property / package by trade | all |
| Item fields: price, MRP, photos, colours / sizes (variants), specs (name → value), duration, available | as fits |
| Trust: numbers, certificates, team, brands carried, awards, GST / registration | all |
| Reviews (also pulled from Google) | all |
| Offers, FAQ, gallery, video, updates | all |

### 2. Features — modules switched on by trade

| Module | Used by |
|---|---|
| **Booking with date + time slot** (+ at home / at shop) | test ride, doctor, salon, table, site visit, demo class, room |
| **Calculators**: EMI, savings (EV / solar / RO), fee, BMI | vehicles, home, phones, solar, gym |
| **Compare** items side by side | vehicles, phones, plans, courses |
| **Variant picker** (colour / size changes the photo) | vehicles, clothes, phones, furniture |
| **Menu + cart + order** | food, sweets, kirana |
| **Ask for a quote** | interior, contractor, software, events |
| **Batches / timetable** | coaching, gym, yoga |
| **Team / doctor cards** | clinic, salon, CA |
| **Property listing** | real estate |
| **Packages** | travel, wedding, events |
| **Portfolio** | photographer, designer, architect |
| Always: WhatsApp, AI chat, app install, Hindi / English, Google reviews, map | all |

### 3. Design — eight families, three hand-made whole-page designs each

| Family | Trades | Done |
|---|---|---|
| Showroom / dealer | vehicles, electronics, furniture | Showroom (1 of 3) |
| Store | clothes, jewellery, gifts, kirana | bridal store |
| Food | restaurant, sweets, café, tiffin | — |
| Clinic / care | doctor, dental, physio, salon, spa | — |
| Learning | coaching, school, gym, yoga | — |
| Services | repair, interior, travel, events, CA | — |
| Property / stay | real estate, hotel, PG | — |
| Personal brand | doctor, consultant, artist, leader | — |

Every design has fixed word limits per slot, fixed photo shapes, and hides a section that has too little content. Section
looks inside a design stay selectable (like the Showroom's header / banner / models).

### 4. Editor — "what you see is what you change"

1. The editor's parts are the page's parts, in the same order; each has words, look, and show / hide.
2. Tapping a part in the preview opens the editor on that part.
3. **Site score** on top: how complete the site is and the single next most useful thing to fill ("no address", "3 models
   without a price").
4. Modules switched on / off in one place.
5. Changing the design never loses content.
6. **Draft and publish apart; undo / restore an earlier version.**
7. A partner's change to a client's site waits for the client's yes.

### 5. Quality

* Screenshot check of every new site on phone and computer: broken photos, empty parts, too-long text, a poster in the banner.
  A low score shows in Super Admin.
* Every week 5–10 live sites reviewed by hand; what is found becomes a rule.

## Added after "और कुछ जो अभी भी मिसिंग है?" (owner: "add karo")

What already exists (checked in code, 29 Nov 2026): structured data for Google (business, products / services as offers, FAQ,
hours, geo — `src/lib/seo.ts`), the owner's Facebook Pixel / Google Ads / GA4 tags (`src/components/card-pixels.tsx`), ad /
UTM attribution of visits (`src/lib/track.ts`), a phone-width preview in the website editor, "write with AI" for the banner.

Missing, now in the plan:

| Area | Item |
|---|---|
| Editing trust | draft / publish, undo + version history, partner change → client approval |
| Photos | background removal for product photos; auto light / crop / size; spot posters and flyers and keep them out of the banner |
| Content help | "write with AI" on every part, not only the banner; Instagram / YouTube videos pulled onto the site |
| Google | review stars in the structured data; area landing pages ("electric scooter in Rewari", "… in Gurgaon"); hours, photos and reviews synced from the Google Business profile |
| Money | online advance / token payment (UPI) with a booking; festival offer banner on the site by itself |
| Owner's numbers | where visitors came from (Google / WhatsApp / Instagram / ads), which buttons, how many bookings; speed and error alerts |
| Legal and trust | each business's own Privacy / Terms / Refund pages; GST / registration / certificates shown; spam protection on forms (OTP); a WhatsApp confirmation to the customer on every booking / enquiry |
| Reach | site in Gujarati, Marathi, Punjabi… (the AI chat already answers in them); buy a domain + business email in one place; brochure PDF and QR standee made from the site |

## Rounds

| Round | What | Notes |
|---|---|---|
| 1 | **Editing trust + content foundation**: draft / publish, undo + versions; item fields (variants, specs, duration) and their editor screens; Site score | the base everything else stands on |
| 2 | **Modules A**: booking with slots (+ customer WhatsApp confirmation, + optional UPI advance), EMI / savings calculators, compare, variant picker | used by the most trades |
| 3 | **Photos**: background removal, poster detection, auto crop | fixes the biggest visible problem |
| 4 | **Editor match**: tap-to-edit from the preview, show / hide per part, AI write per part | |
| 5 | **Designs**: the remaining families, starting with the trades that have the most customers | owner to name the top 3–4 trades |
| 6 | **Google + numbers**: review stars, area pages, Google Business sync, visitor sources and booking report | |
| 7 | **Modules B + reach**: menu / cart, quote, batches, team, property, packages, portfolio; more site languages; legal pages; brochure / QR | |
| 8 | **Quality**: screenshot check and score in Super Admin | can start alongside round 5 |

Open questions for the owner:
1. Which 3–4 trades have the most customers and partners (designs start there)?
2. Is this order right, or should something come first?

## Round 6, numbers part — the owner's numbers (5 Dec 2026, branch owner-numbers; NOT deployed)
Owner's words (Added after): "where visitors came from (Google / WhatsApp / Instagram / ads), which buttons, how many bookings; speed and error alerts".
* **/poster/numbers — "My numbers / मेरे नंबर"** (src/app/poster/numbers/page.tsx): Today / 7 days / 30 days; Visits, Button taps, Bookings,
  New leads, each with one plain line; visits per day as plain bars (divs, no chart library); where visitors came from (Google, WhatsApp,
  Instagram, Facebook, Ads, QR code, Direct / other) and which buttons were tapped (WhatsApp, Call, Directions, Book, Order, Other); a card
  switch when the owner has several; empty states say what to do (share the link on WhatsApp; make a website). Opened from Home's website
  card ("See all numbers →") and the computer sidebar's Quick open ("My numbers").
* **Plain buckets** (src/lib/owner-numbers.ts, 5 tests in owner-numbers.test.mjs): `sourceOf` reads a view's ?src= / utm_* / referrer as
  src/lib/track.ts stores them — a campaign tag or paid medium is an Ad first, then the share tag / utm_source, then the referrer's host;
  `buttonOf` reads raw click targets (site-whatsapp, site-bar-phone, adv-kt-order-wa, adv-sr-hero-primary, adv-book-open …).
* **Data** (src/app/api/poster/numbers/route.ts): sign-in + same origin + 60 reads an hour; the caller's own cards only; at most 31 days.
  Grouped in the database by `public.owner_numbers` (**supabase/migrations/0105_owner_numbers.sql — FILE ONLY, not applied**); without it
  the rows are read in pages of 1000 (at most 15,000, newest first) and, when that cap is hit, the totals and days are counted exactly
  with count queries and the page says the split is from the latest visits. Bookings = `bookings` rows made in the period, cancelled
  left out; leads = `leads` rows; both are the owner's (all cards). Visits = page opens (card_events "view"), not unique people — which
  PAGE was opened is not recorded today (views carry no page), so "which pages" is not shown.
* **Alerts** (src/app/api/cron/site-alerts/route.ts, `siteAlerts` in owner-numbers.ts): once a day, a WhatsApp to the card's OWNER only,
  and only when something is wrong — the quality gate's score (site.quality, last 8 days) is under 75, or the public address / own domain
  answered an error. New notify type `site_alert` (Super Admin switches apply; test "(ignore)" accounts never get it). Sent once per
  quality check and once per India day for an error; if most sites fail at once it is the platform and no error alert goes out.
  **OFF unless SITE_ALERTS=1.** Not yet in deploy.sh's cron: add `curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/site-alerts`
  once a day (e.g. 10 am IST) when the owner wants it.
## Round 6 — Google part (5 Dec 2026, branch google-round6; NOT deployed)

All three are off on live sites until a switch is set; nothing was run against Google.

* **Review stars** — `src/lib/review-stars.ts` (`reviewMarkup`, test `review-stars.test.mjs`): `aggregateRating` + up to 3 `Review`
  on the business node of the structured data (`seo.ts` `seoJsonLd({ stars })`, from `render.tsx`). Only reviews the page SHOWS
  (testimonials on a visible page, not `sample`, with words and a 1–5 rating — a synced Google review counts once it is on the card),
  never fewer than 2. The connected Google profile's own rating / count is used only on a page that shows it (an area page's band).
  Google's rule: a LocalBusiness marking up reviews of itself is not eligible for the star snippet — the markup is still valid and
  carries no penalty; no stars should be promised to owners. Switch **`REVIEW_STARS=1`** (off).
* **Area landing pages** — `src/lib/area-pages.ts` (test `area-pages.test.mjs`), page `src/app/c/[username]/in/[area]/page.tsx`,
  band `src/components/area-band.tsx`. One page per place in `seo.areas` (max 10) plus the city — none unless the owner listed an
  area beyond the city — at `/c/<user>/in/<area>` and `/in/<area>` on an own domain or white-label address (`proxy.ts`). Title / H1
  "<trade> in <Area> — <Business>" (Hindi: "<Area> में <trade> — <Business>"), description, canonical; the band carries the line that
  the business serves the place, its real address, its real offers (sample products left out), the Google rating when known, Directions
  (exact pin, else the address) / WhatsApp / Call and links to the other area pages; the website's own home page is drawn under it.
  **Too little = noindex and no sitemap entry**: no address or map pin, no phone / WhatsApp, or fewer than 2 real offers. Indexed (and
  in the sitemap) only for a Premium website whose home is indexed, like a product's own page. Switch **`AREA_PAGES=1`** (off: 404,
  sitemap unchanged). The page carries two H1s (the band's and the home hero's).
* **Google Business sync** — Editor → Settings → "Sync from Google" (`src/components/poster/google-sync.tsx`): reads the profile
  (`GET /api/google/sync`, reads only), shows the hours now → from Google, up to 10 photos not on the site, recent reviews with
  words, each with a tick; "Put these on my website" applies the picks (`src/lib/google-sync.ts` `applySync`, test
  `google-sync.test.mjs`) into the hours block, the gallery and the testimonials (`source: "google"`, placeholders removed) and
  publishes. Photos use Google's own picture address (not copied to our storage). Not connected / not approved → the reason, plainly.
  Daily **`/api/cron/google-rating`** (x-cron-key) refreshes ONLY `google_accounts.rating` / `review_count`; behind **`GOOGLE_SYNC=1`**
  (off) — not yet in deploy.sh's cron list.
## Round 7 — reach + legal (5 Dec 2026, branch `reach-legal`, NOT deployed)

Two new env switches, both OFF by default: **`SITE_LEGAL=1`** (policy pages + footer links) and **`CUSTOMER_CONFIRM=1`** (the
customer's WhatsApp confirmation). No SQL.

| Item | What was built | Where |
|---|---|---|
| Own Privacy / Terms / Refund | `/c/<user>/privacy`, `/terms`, `/refund` (and `/privacy` … on the owner's own domain — `proxy.ts` stops sending `/privacy` to the platform's page when the switch is on). Written only from the card: business name, address, phone / WhatsApp / email, GSTIN, what it lists (products / services, a few names), bookings (appointment block or booking hours switched on), UPI shown, ad tags. No time limit, number or promise the owner did not give — the refund page says the business decides case by case and how to reach it. English and Hindi (`?lang=`; default the card's language). `noindex, follow`. A card with its OWN page at that address keeps it; switch off = the address shows what it showed before | `src/lib/site-legal.ts` (+ test), `src/app/c/[username]/legal.tsx`, `…/privacy|terms|refund/page.tsx` |
| Footer links + GSTIN | One line in every website footer (basic `site-view.tsx`; Premium `close.tsx` / `basics.tsx`; the eight whole-page designs). The designs whose footer had no GSTIN print it in that line. Drawn only when the server sets `site.legalOn` for the request (`render.tsx`), so never in the editor preview | `src/components/site-legal-links.tsx` |
| "Template" note | Decided: NOT on the public page (a visitor reads the business's policy). The owner sees it in the app, Share → "Print from your website": "Template — written from your card's details. Your business is responsible for its own policy", with the three links | `src/components/poster/print-kit.tsx` |
| Brochure + standee PDF | Share screen: brochure (2 pages A4: banner, name, tagline, about, contact; first 6 products / services with the card's prices, timings, QR) and table standee A5 / A4 ("Scan to see our menu / products / services / website", big QR, logo, name, WhatsApp number). Hindi when the card is Hindi. `POST /api/site/print-kit` (sign-in, same-origin, 10 new PDFs an hour; the same card facts are served from memory). `htmlToPdf` takes an optional sheet size | `src/lib/print-kit.ts` (+ test), `src/app/api/site/print-kit/route.ts` |
| More site languages | Already there: the language switch (`LanguagePicker`, `useCardLang`, `/api/translate/<user>`, cached per card + language in `card_translations`) offers English, Hindi, Marathi, Gujarati, Tamil, Telugu, Bengali, Kannada, Malayalam, Punjabi. Decided for the fixed interface words (`x.ui(en, hi)`): English in every language except Hindi; the owner's own words are translated. Added: a font for each script without a download ("Indic Local" = the device's own Noto / Nirmala / Sangam face per script by unicode-range, in the site's sans fallback) and the Hindi line-height / no-uppercase rules for those languages | `src/app/globals.css`, `src/lib/site-style.ts` (`SANS_FB`) |
| Customer confirmation | After a website booking and a site enquiry form: "Thank you, <shop> got your booking: <what>, <when>" / "… got your message", from the OWNER's linked WhatsApp (bridge, `sendCustomer`), only to the mobile number typed in that form, once per booking / enquiry. Off unless `CUSTOMER_CONFIRM=1` — an automatic message to a number that never wrote to the business can get the owner's number reported, which is why the booking route chose "confirm on WhatsApp" in the customer's hands | `src/lib/customer-confirm.ts` (+ test), `src/lib/customer-confirm-server.ts`, `api/book/[username]`, `api/leads/submit` |

Not done here: spam protection (OTP) on forms, buying a domain + business email, the phone card's (card-view) footer links.
## Round 7, modules B — built 5 Dec 2026 (branch `modules-b`, not deployed)

Switched on by the OWNER, per website: editor → Settings → **Website modules** (components/poster/site-modules.tsx; shown on a
Premium website). Stored as `card.site.modules` through the whitelisted save (api/site/status → patchSite → `cleanModules`,
lib/site-modules.ts). No module on = nothing drawn and no CSS added, so every existing site is unchanged; no env switch, no SQL.
Drawn on the Premium page and inside every whole-page design (the design's one `<HomeDrafts />` line already places them, in
`.dr-whole` so they wear the design's colours); the basic site does not draw them yet.

| Module | What the visitor gets | Code |
|---|---|---|
| **Order cart** (food, grocery, sweets, bakery) | "+ Add" on every item with a price — every catalogue layout (beside its ask button), the catalogue page's cards, the Kitchen's menu rows and dishes (one-line hooks in food.tsx), an item's own page; a − n + stepper; a sticky bar (count, total); the order sheet (quantities, note, name / address optional) → **Send order on WhatsApp** with the order typed out. Total = only prices that are one plain number ("₹1,099 / kg", "₹60 / piece", "₹2,499"); anything else ("₹1,299 onwards", a range) is "price on WhatsApp". No payment by itself; "Pay online" beside it only where the owner switched it on (28 Dec 2026, `cart-pay.tsx`; see the top of docs/HANDOFF.md). Kept per site in sessionStorage. Needs the card's WhatsApp. | lib/cart.ts (+ cart.test.mjs), components/site-adv/cart.tsx |
| **Quote request** (services, property, builders, events, IT) | Home section: what (chips from the owner's own items), where, when chips, budget chips (lakhs for property / building / interiors), name, mobile. One tap saves it as a lead (api/leads/submit — the site's form path: same-origin, rate limit, honeypot) and opens WhatsApp with the request typed out; without WhatsApp it is saved as a lead only. | lib/site-modules.ts quote*, components/site-adv/modules.tsx |
| **Packages** (travel, events, salons, gyms, clinics) | The items the owner picks (max 6) as cards side by side: badge, name, duration (a "Duration / Days / Sessions…" detail, else a duration in the name such as "3N/4D", "(3 months)"), price + MRP, line, "What is included" from the item's features; Enquire (WhatsApp) / Book (BookTime). No buttons on an information website. | lib/site-modules.ts packagesOf |
| **Team** (clinics, schools, coaching, agencies) | Home section: photo (or initials), name, role, one line; up to 12 people added in the same editor sheet (photo upload as elsewhere). Stored with the website (`site.modules.team`), not as a card block, so the phone card is not changed and no block switch had to grow. | lib/site-modules.ts cleanPerson |

Tests: src/lib/cart.test.mjs (7), src/lib/site-modules.test.mjs (5). Bench: six TEST shops `mod-*` in scripts/bench/cards.ts
(cart on the Kitchen and a Hindi kirana, quote + packages on interiors and the travel Desk, team + packages on the Practice, team +
quote on a Hindi coaching page). Not seen drawn yet: no dev server was run for this round — open them in /preview/bench.

Not built — what each needs:
* **Batches / timetable** (coaching, gym, yoga): rows of batch name, days, time, seats left (optional, owner-typed), fee; a
  `site.modules.batches` list edited like the team; drawn as a week grid on a computer and a list per day on a phone; "Join this
  batch" = a WhatsApp line or BookTime with the batch as the service. Seats are never counted by us unless the owner types them.
* **Property listing** (real estate): per listing — type (flat / plot / shop), BHK, area with unit, price or "on request", locality,
  status (ready / under construction), photos; filters by type, BHK and budget; a site-visit BookTime per listing. Needs either new
  item fields on ProductItem (kind, bhk, area, locality, status) with their editor inputs, or a spec-row convention read by a pure
  parser; the Address design (estate.tsx) already draws listings and would take a one-line hook for the filter bar.
  → built as Modules C — Property listing (below).
* **Portfolio** (photographer, designer, architect): projects = title, a few photos, client / place / year (owner-typed), a line;
  drawn as a masonry grid with a project sheet; the gallery's `group` already groups photos into albums and could be the source
  (one project per album), so a first cut needs no new storage.

## Modules C — Batches / timetable (built 5 Dec 2026, worktree branch, not deployed)

Coaching, gym, yoga. Editor → Settings → Website modules → **Batches / timetable** switch, then add / edit / remove up to 20 rows:
name, days (a chip per day, or Mon–Sat / every day / Sat–Sun in one tap), time as the owner says it, fee, seats left (optional —
shown only when the owner types a number, 0 = "Batch full"; we never count). Stored as `site.modules.batches` `{ on, rows }` through
the same save as modules B (`cleanModules` → `cleanBatches`); free-text days are cleaned into the fixed week, Hindi too ("सोम-शनि",
"सोमवार से शुक्रवार तक", "रोज़", "weekends"). On the website (home page, with the other modules, in a whole-page design's colours):
a computer gets a week grid (a column per day, each batch at its time) and one row per batch; a phone gets a chip per day (today's
picked when it has a batch) and that day's list, earliest first; a batch without days is listed under "Days on request". "Join this
batch" opens WhatsApp with a line naming the batch, days and time — or, when the owner has set Booking hours, the booking sheet
(BookTime) with the batch as the service (it falls back to WhatsApp / a call). No button on an information website. Code:
`src/lib/module-batches.ts` (+ `module-batches.test.mjs`, 5 tests), `components/site-adv/mod-batches.tsx` (classes `mb-`),
`components/poster/mod-batches-sheet.tsx`. Bench: `mod-batches-coaching` (English, coaching-campus design) and `mod-batches-yoga`
(Hindi, Premium page).
**Modules C — Property listing** (built 5 Dec 2026, not deployed). No new storage: switch `site.modules.property` ({ on }) in the same
sheet; the listings are the owner's own items whose Details rows (the product form's "Label: value" lines → `specs`) say Type, BHK,
Area, Locality or Status — English or Hindi labels (प्रकार, क्षेत्रफल, इलाका, स्थिति…); an item with none of them is not a listing, and
"Area: Sector 4" (no number) is read as the locality. Per listing: photo, the owner's type · BHK, name, price as written (none or
"on request" → "Price on request"), area, locality, status, and **Book a site visit** (BookTime with "Site visit — <name>": the
sheet when the owner has booking hours, else WhatsApp with that line, else a call; none on an information website). Chips filter
by type (flat / house / plot / shop / office), BHK (1, 2, 3, 4+) and budget (under ₹25 lakh … ₹2 crore +, "On rent" for a monthly
price); a filter is offered only when the listings carry two or more of its values; chips wrap (no sideways scroll); nothing left
→ "No listing matches" + Show all. On the Address design it takes the place of the design's listings section (one line in
estate.tsx; its photos avoid the banner, the owner's word and the gallery); elsewhere ModuleSections draws it, showing a listing's
second photo only (its cover is already in the page's items section). The editor row says which Details to fill and how many items
are read as listings. Code: lib/module-property.ts (+ module-property.test.mjs, 7 tests), components/site-adv/mod-property.tsx (`mp-`),
components/poster/mod-property-sheet.tsx. Bench: `mod-property-builder` (Address design, English, one item that is not a listing,
a rent, a price on request) and `mod-property-dealer` (Hindi, Premium).
## Modules C — Portfolio (built 5 Dec 2026, not deployed)

Editor → Settings → Website modules → **Portfolio** (`components/poster/mod-portfolio-sheet.tsx`). No new photo storage: the
gallery's albums (the heading on photos in Photos, `GalleryImage.group`) are the projects — one per album with 2+ photos (videos
not counted), cover = the album's first photo (its next one when the first is the banner). Stored: only the owner's words per album,
`site.modules.portfolio = { on, projects: [{ group, client?, place?, year?, line? }] }` (`lib/module-portfolio.ts` cleanPortfolio,
through cleanModules; max 24, empty entries dropped). The sheet lists the albums with client / place / year / one line; no album
of 2+ photos → "group your gallery photos into albums first". Website (`components/site-adv/mod-portfolio.tsx`, prefix `mf-`):
"Our work" — a masonry grid of covers (name, the typed facts, photo count), first of the module sections; a tap opens the project
sheet (photos large, swipe / ← → / buttons, line + facts, "Ask about a shoot like this" for photo / video trades, else "a project",
on WhatsApp; Esc / ✕ closes, focus kept inside and returned to the cover; no WhatsApp line on an information website). Each photo
once: with the module on, the home page's own photo sections leave each project's COVER out (flow.tsx on home, content.ts gallery
and About pick, proof.tsx framesOf) — the album's other photos show only in the sheet after a tap, so they stay free for the banner,
About and gallery (6 Dec: leaving every album photo out made a shop with all its photos in albums repeat one product photo 3×);
the Gallery page still shows every photo. Tests: `src/lib/module-portfolio.test.mjs` (5).
Bench: `mod-portfolio-photo` (English, Premium, one album of 1 photo left out) and `mod-portfolio-arch` (Hindi, with quote).

## RULE — one gallery for every design (owner, 21 Dec 2026: "aisa karo ki dobara miss na ho, hide na ho")
The search over the gallery was built once for the Standard site (Oct 2026) and lost when the Premium designs drew their own
gallery. Since 21 Dec 2026 there is ONE gallery: `components/gallery-browser.tsx` (rules in `lib/gallery-programs.ts`).
- Every website design (Standard `site-view.tsx`, Premium `site-adv/page-more.tsx` — the Gallery page and a stored gallery page)
  and the phone card (`card-view.tsx`) draw a gallery that has an album or a video with `<GalleryBrowser>`; a design gives only its
  colours, fonts and photo viewer. A few loose photos with no album may keep the design's own picture wall (`asPrograms`).
- What it always has: search (program, place, state in either language, date, caption), state / year / videos chips, a card per album
  (full name, place · state · date, counts) newest first, the album opened with its photos and YouTube videos (played in place — a
  video is a YouTube link, never an upload), a link per album (#p-<name>) to share, "show more", "nothing found".
- An album = the `group` its photos carry; its details (`GalleryAlbum`: place, state, date, line, cover) live on the gallery block
  (`albums`). Names up to 100 letters. 300 photos + 100 videos. API: `/api/card/photos` actions add / video / group / album /
  album-remove / cover.
- The editors give it its own entry, "Gallery: photos & videos" (website editor and card editor, `SitePhotos part="gallery"`).
- `src/lib/gallery-programs.test.mjs` checks all of this and `deploy.sh` runs it before every build: a design, editor or API that
  drops the search, the filters, the videos or the album details stops the deploy. Do not make a design's own gallery — style this one.
