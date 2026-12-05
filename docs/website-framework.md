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
