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
