# Scalio (scalio.app) — competitor review, 1 Dec 2026

Owner: "scalio hamara competitor hai, isliye scalio se better hona chahiye sab kuch". Looked at signed in on the owner's own
account (web.scalio.app), read only — nothing created, bought or changed. Their line: "Run marketing 24/7 — posting, answering and
advertising for you". "Over 10K businesses".

## What they have

| Area | What it is |
|---|---|
| Top menu | Home · Maya · Calendar · Ads · Customers · Fashion Studio · Library · Grow (Google Growth, Website Studio, My Business, Connections, Automations) · credits · account |
| Home | One hero (Maya, "your video director", one button) → **"What will you create today?"** with four big picture tiles (Create Videos, Create Social Media Posts, Create Photoshoot, Growth Tools) → "Ideas for you": video ideas written for THIS business in Hinglish, each with a storyboard, a length, "Make Video — 40 credits", "Edit in chat" |
| Calendar | A month grid with a thumbnail of each day's post; states Ready / Drafts / Needs attention; Month · Week · List; "Auto Pilot" posts to Instagram / Facebook / Google Business Profile |
| Customers | Locked on the lower plan: "AI Reply Assistant is included with Professional" |
| Money | Credits everywhere: 120 on the bar, a video 20–60 credits, and even seeing an idea costs 1 credit ("Unlock Idea") |

## What they do well (worth learning)

1. **One question on the home page** — "What will you create today?" — and four big doors. Nothing else fights for attention.
2. **Pictures, not icons**, on the doors; a lot of white; one green; large type.
3. **Ideas written for the business** (its trade, its city, its language) — the home page never looks empty.
4. **The calendar shows the real post** of each day and its state in one word.
5. Menu words are plain: Calendar, Ads, Customers, Library.

## Where they are weak (our openings)

1. **Credits on every step.** An idea is locked for 1 credit; the counter is always in view. Ours: the day's poster is simply ready.
2. **Home says nothing about the business today** — no leads, no messages, no "who is waiting", no link to share, no views.
3. **Customers / AI replies are behind the higher plan.** Our CRM and WhatsApp AI are part of the product.
4. **No website + card as the centre.** Website Studio is one item under "Grow". Ours is the owner's own address with a design per trade.
5. **English interface.** Ideas are Hinglish, the screens are not. Ours is Hindi / English on every screen.
6. Heavy on video (Maya). A shopkeeper who wants "today's poster on WhatsApp in one tap" has more steps there.

## What we changed on our Home the same day (src/components/poster/home-parts.tsx, src/app/poster/page.tsx)

* The link on top was unnamed with a tiny "👁 0": it is now a card **"Your website & card"** — Live, the address, **"Opened N times so far"**
  (the real count: Home read a stale copy inside the card's data; it now reads the `cards.views` column), and Share · Copy · Open.
* **"What do you want to do today? / आज क्या करना है?"** — four big doors that carry the day's real numbers: Share today's poster ·
  Answer customers ("3 waiting for you today") · Change my website · Make something new.
* "Today's work" no longer shows four zeros: with nothing waiting it is one calm line.
* The shortcuts grid has a name ("Everything in your app"); the partner's team line moved below the day's work.

## Next ideas (not built)

* Picture doors instead of icon doors (needs four good pictures per trade group).
* "Ideas for you" on Home: three post ideas for this trade and city, free to open (we already plan the month — show the next three with their pictures).
* The calendar month grid with each day's poster thumbnail and its state.
* Views over time (today / 7 days) from `card_events`, not only the all-time count.
* A top menu of plain words on the computer view (Home · Customers · Calendar · Website · Create).

## 7 Dec 2026 — Scalio's posts, looked at closely (owner's paid account, read only + one discarded test edit)
**How a Scalio post is made.** The whole picture — the scene AND the headline — comes out of an AI image model in one go
(file names `image-studio/…/calendar-v4/…-generated.webp`, 4:5). Every post is "editorial": a big bold 2–3 line English
headline, a small kicker chip ("Daily Counter Routine"), one sub-line, a real-looking Indian shop / office scene (ledger,
chai, brass bell, UPI slips), sometimes a numbered checklist card or a made-up software screen. Only "Shubhora" as plain
text at the top: no logo, no phone, no WhatsApp button. Topics are sharp and specific ("Reconcile split UPI slips at
midday", "15-minute drawer balancing checklist"). 30% are carousels.
**Post page.** Title · picture · Download · Edit post · Reference photos (the 3–5 brand photos it was made from) · caption ·
CTA · hashtags (their hashtags print as `#A','#B'` — a bug) · schedule / mode · "Why this was suggested?" (one line + tag).
**Edit post** = four doors: Edit copy (free) · **Edit image — type what should change**, Standard / HD, up to 5 reference
images, 15 edits a month · Change photos and recreate (10 a month) · Regenerate creative. An edit makes a NEW picture and
shows **Current → Edited side by side; the post stays as it was until "Replace"** (or Download / Discard).
Test: "headline in Hindi: सर्दियों के बल्क ऑर्डर, बिना टेंशन …" → correct Devanagari, same scene, ~30 s. Discarded.
**Customize** (3 steps): Post mix (images / carousels %) + Content focus chips (product, educational, festival, trust,
offers, behind the scenes, awareness, tips) + caption language (11) → Brand photos → Publishing mode (Manual creation /
Manual publish / Auto Pilot; Instagram + Facebook daily, Google 2 a week). Settings: audience line, "Instructions — add
instructions or post ideas", brand assets (photos, packaging, logos, past posts).
**Plan limits seen:** 30 image posts a month, extra = 4 credits; 10 regenerations, 15 image edits, 10 stories a month.

### Where we are already ahead
Hindi + 10 languages ON the poster; logo, phone and WhatsApp button on every poster; WhatsApp Status video with voice;
posts ready every day without "Generate now"; the 1:1 cut for Google; no credits for the daily poster.
### What to take (proposed, waiting for the owner's OK)
1. AI "editorial" poster as an extra look — scene + headline drawn by the image model from the day's brief and the
   owner's photos, our brand strip (logo · phone · WhatsApp) added by code underneath so it is never missing.
2. "AI से बदलें" in our editor: type a change → new picture → before / after → "यही रखें" or "पहले वाला".
3. Month plan settings: content focus chips, carousel share, an "instructions / ideas" box.
4. Post page: "यह पोस्ट क्यों?" line (we store brief.why already) and the photos it used.

## 20 Dec 2026 — the parts not seen before (Starter account, read only, nothing launched or paid)
Seen earlier the same week: Fashion Studio (taken: who wears it, background, several garments), AI video, AI actor, Ideas,
Customers, Connections. Today:
- **Library**: All / Images / Videos, each card tagged by the studio that made it, status, age; "⋯" = Download · Share image ·
  "Share Scalio link" (a branded page per result) · Connect Instagram. Ours (All my work) was built from it already; the link page
  is not taken — sending the file itself on WhatsApp fits our users better.
- **Ads** (open on Starter): one Google-ads wallet paid by UPI inside Scalio ("Scalio sets it up for you") or the owner's own
  Google Ads account; AI search ad preview (weak, generic: "Professional Help | Shubhora Services"), search terms, All India /
  cities, ₹300 / ₹500 / ₹1,000 a day (min ₹70). Not taken: ads cost real money and the Google Ads work waits for the owner.
- **My Business** (settings): one profile behind every AI job — website as the source with Refresh, identity, category, brand voice
  (tone chips, USP, services), photos with **"No new photos in 6 weeks"**, colours and video outros. Ours has the same in Brand
  setup, and the stale-photo reminder was already taken on 18 Dec (components/poster/home-nudges.tsx, newest product photo over
  42 days). Nothing new taken from it.
- **Automations**: AI replies and Google review answers locked (Professional); only posting Manual / Auto Pilot. Ours is ahead.
- **Support**: a human chat, offline on Sunday. Ours: "?" help on every screen.

## 20 Dec 2026 (night) — Calendar, post screen, Grow (Starter account, read only, nothing generated or paid)
- **Calendar**: month grid, each day's picture + one word (Ready 26 · Drafts 5 · Needs attention) with filter chips on top; a
  "What supports this calendar" box (who the customers are, key moments: Christmas, New Year's Eve); "5 photos ready · Add more
  for future posts". Ours (poster/calendar) already has the real poster per day, caption, why-this-post, strategy and activity.
- **A day's post**: caption, a separate call-to-action line, hashtags, "Why this was suggested?", change / publish history,
  reference photos, and **its own posting time (20:30 IST)** with Manual / Auto publish. Ours posts every day at 4 AM.
- "Create Social Media Posts" on Home opens the same calendar. Google Growth and Website Studio: Professional only (locked).
- Their posts: mostly AI photos of people at work with a big headline; captions in English, generic for the trade.
Ideas to take (proposed, waiting for the owner): posting time of the owner's choice; status chips with counts on our calendar;
a "photos left for future posts" line.

## 20 Dec 2026 (late night) — the rest, one by one (read only, nothing generated or paid) and what was applied
| Scalio part | Ours | Done |
|---|---|---|
| Own posting time per post | Already built 19 Dec (components/poster/post-time.tsx: 4 AM / 9 AM / 1 PM / 7 PM for FB, IG, Google; WhatsApp Status stays 4 AM) | — |
| Calendar chips Ready / Drafts / Needs attention | **Added**: All · Coming up · Posted · Needs a look (a failed post only; WhatsApp-only past days are no alarm), tap filters list and grid | ✓ |
| "5 photos ready · Add more for future posts" | **Added** under the calendar: N product photos ready (or none) → /poster/photos; the calendar API now sends products.photo_url | ✓ |
| Grow: "Connect Instagram so your posts publish on their own" | **Added** to Home nudges: paid plan with no FB/IG → "Connect Facebook / Instagram"; a dropped connection → "got disconnected" (both → /poster/social, "Later" hides 14 days) | ✓ |
| Customise: post mix, focus, language, photos, Manual / Auto Pilot | Ours: focus chips, posts a week, carousels a week, own ideas; language from Brand | — |
| Product Photoshoot "Feature Callouts" | Already taken 19 Dec (photoshoot "Features with labels") | — |
| Maya video ideas with storyboard panels, 20–60 credits | Waits on the presenter reel (fal balance) | — |
| Credits ₹999/200 · ₹1,999/440 · ₹4,999/1,150, never expire | "My credits" built 19 Dec | — |
| Google Growth, Website Studio, Customers | Locked on their Starter; ours open | — |
