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
