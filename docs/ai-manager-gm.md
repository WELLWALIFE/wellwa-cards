# AI Manager → "general manager" (GM): the list, the build order, and what is built

Owner, 24 Dec 2026: the AI Manager must become a super manager for the COMPLETE app and every kind of business (not only
Wellwa). It sees everything, thinks how to do better, does what it can itself, gets the rest done by the team, and asks
permission for the rest, so the owner can hand the company over and be free. The owner also said the upgrades still needed
are Claude's to decide ("aap khud se soch ke kar sakte hain"). Deploys and migrations still need the owner's yes each time.

## How the GM works (one loop)
See → understand (compare with yesterday, last week, the goal; say why) → decide one of three lanes (do it itself / give it
to the team / ask the owner) → do, and write it in the log → measure the result, repeat what worked, drop what did not.
The owner only: writes goals, sets limits, says yes or no. One voice: every owner message comes from the manager.

## Jobs by area (itself / through the team / on the owner's yes)
1 Leads and sales  2 Ads  3 Website and SEO (daily blog)  4 Google profile and reviews  5 Social and content
6 Money (day close, credit ageing, spending jumps)  7 Stock and buying  8 Service, repairs, complaints
9 Team (work, attendance, score, chat check, coaching, STAFF DEMAND → hiring)  10 Office (papers, machines, dates)
11 System health (WhatsApp, website, plan, ad account)  12 Planning (goal → weeks and days, health score, forecast)

## New apps (15)
1 Approvals inbox + action log   2 Goals and needs   3 Daily record (no screen)   4 Limits and quiet hours
5 AI blog writer (+ blog in sitemap)   6 One staff list   7 One complaints register + stored ratings
8 Staffing-need check   9 Change log for expenses and stock counts   10 Purchase order   11 Google Search link
12 Talk to the manager on every screen + the list of actions each app opens to the AI ("tell the manager, it does it")
13 Chat-style sign-up (the AI asks, then builds card, website, catalogue, posters, CRM, bills, team, goals)
14 One business file + "what is still missing" (asks for data and papers, reads a photo / PDF, files it in Documents)
15 One list for items and for customers across bills, website, CRM, repairs

## Claude's own additions (the owner delegated these)
- A playbook per kind of business (grow the 18 kits in ai-manager-kits.ts): its numbers, questions, season calendar,
  lead portals, usual work, papers it needs. This is what makes it work for every service.
- Works with NO staff: then "through the team" becomes the owner's own work, and the AI does more itself.
- A trust ladder per area: advise only → ask then do → do inside a limit; it may offer to move up after many accepted ones.
- Every proposal carries the evidence, the cost, the expected result; afterwards the real result.
- "Stop everything" in one word, quiet hours, daily caps.
- Away mode: "I am out for 5 days" → only urgent pings, approvals to a named deputy inside limits.
- Offline world by photo or voice: a bill, a receipt, a visiting card, "today's sale 12,400" → read and entered.
- Cash ahead: next 30 days of money in and out, and the day it runs short.
- Benchmarks against similar businesses, as averages only, never names.
- First seven days for a new user: one small win a day.

## Build order (each phase is built whole, then ONE deploy on the owner's yes)
1 Spine: approvals inbox + log, goals, daily record, limits; the lead check and the product check. **BUILT, see below.**
2 Tell the manager, it does it: website, poster, items first; then CRM and bills (needs the action list per app). **BUILT, see below.**
3 Chat-style sign-up and "what is still missing" (the business file). **BUILT in part, see below.**
4 Eyes and brain: every other source into the manager (Google profile, social, repairs, expenses), morning three, weekly review. **BUILT, see below.**
5 Own channels (low risk): Google post, reviews, social, blog, SEO, catalogue. **BUILT in part, see below.**
6 On the owner's yes: ads (budget, a new ad), offers, credit reminders, purchase order. **BUILT in part, see below.**
7 Team: one staff list, staff demand and hiring, chat check, complaints register. **BUILT in part, see below.**
8 Learning: "what it earned", health score, rival trend. **BUILT in part, see below.**

## Rules that never change
Money and messages to customers only on the owner's yes or inside a limit the owner set. Nothing only for Wellwa.
Rule-based first (cheap, testable); an AI call only where words must be written or understood. Never invent a figure:
a reason is given only when the records hold it, and "the records show no clear reason" is said when they do not.
The owner's own rules for the AI Manager (24 Dec 2026): it asks the owner first for spending above Rs 10,000, a customer
discount, a leave and a supplier order; it never sends money, removes staff or deletes data; a customer who asks for a
human goes to customer care, not to the boss. Anything new that sends starts OFF and goes on one switch at a time, on the
owner's yes: the AI Manager is live for real people (Wellwa, @Next_Level).

## Phase 1 as built (24 Dec 2026)
Files
- `supabase/migrations/0128_ai_manager_gm.sql`: four tables of its own (`gm_settings`, `gm_goals`, `gm_days`,
  `gm_proposals`), additive. Until it has run, every part below does nothing and the screen shows nothing. Run on 24 Dec 2026.
- `src/lib/gm-calc.ts`: the rules and the words (pure; used by the server and the screen). Tests: `gm-calc.test.mjs`.
- `src/lib/gm-server.ts`: reads the records, keeps the daily record, runs the check, keeps the advice, does a yes.
  Tests: `gm-server.test.mjs` (the whole flow against a stand-in for the database, the clock held still).
- `src/app/api/manager/gm/route.ts`: GET the state; POST `check | decide | goal_add | goal_done | goal_del | limits`.
- `src/components/poster/manager-gm.tsx`: on the AI Manager's Today tab (`src/app/poster/manager/page.tsx`).
- Hooks in `src/lib/ai-manager.ts`: `gmRun` in the 15-minute run (after `giveFound`); `readOwner` understands
  "1 haan / 2 nahi" (`{"type":"advice"}`); `answerOwner` gets the findings (`gmFacts`); the night report gets the goals
  and how much advice waits (`gmReportLines`); `away` is exported. `gm-server.ts` imports only types from
  `ai-manager.ts`: its functions come in as "hands", so there is no import circle.

What it reads (two months, read in full or not used at all): `ms_bills` (sales and returns, with their lines),
`crm_sales` (counted only for a business with no bills here), `leads` (with source, src, ad title, status),
`ms_items` + `ms_units` (stock), unpaid bills, `ad_campaigns`, website visits (`card_events`), Google rating.

What it works out
- Products, the last 30 days against the 30 before: what sells most and WHY (share of sale, growth, how many buyers,
  repeat buyers, price cut, margin, bought with another item); what sells less and WHY (out of stock, out on some days,
  price up, one big buyer stopped, fewer buyers, returns; when the whole sale is down it says so; when the records hold
  no reason it says so) and WHAT TO DO; what is about to run out; what has not sold in 60 days; pairs.
- Leads, the last 7 full days against the 7 before, source by source; when they fell by 30% or more: the source that
  fell, an ad that ended, no ad running, fewer website visits; and the steps: run the ad again, check the portal's
  connection, share the website, add a source not in use (ads, IndiaMART, JustDial).
- Money: owed, owed for over 30 days, this month so far against last month to the same date.
- Goals (sale, profit, bills, new leads, or the owner's own words): done, what a day must bring, behind or not
  (under 85% of where it should have stood by last night), where it will end at this pace.

What it proposes, and what a yes does
- `leads_down` → the steps as work: to marketing when there is somebody, else into the owner's own work.
- `item_out` (runs out in 10 days or is out) → "ask the supplier's rate" to purchase / stores.
- `item_fall` → call the buyer who stopped (sales), ask the supplier's rate when it fell because it ran out (purchase;
  the order itself waits for the owner), or price / poster / offer (marketing; the work says that a price, an offer or a
  discount is decided only after asking the owner, and ad money likewise).
- `src_stopped` (a portal went quiet while leads did not fall overall) → "check the connection" into the owner's work.
- `watch_payments`, `watch_leads` → turns on the AI Manager's own switch (only offered when there is a team).
- `dead_stock` → "decide a clearance offer" into the owner's work.
- Nobody to give work to (no team, or the AI Manager off): the same work goes into the owner's own work.
- Limits: five new ones a day at most, none while ten wait, gone after 14 days without an answer, each thing once a
  month (leads once a week). An item under its own low mark is left to the AI Manager's "stock" switch when that is on.
- Two switches, both OFF until the owner turns them on ("How far I may go" on the screen):
  "Write my advice to me on WhatsApp too": one message a day with three at most, numbered ("1 haan / 1 nahi"), never in
  the owner's quiet hours, and the goals and "N wait for your answer" in the night report. Off = the screen only.
  "Give team work without asking": only work inside the business (asking a rate, calling a buyer), only to somebody at
  work that day, and the owner is told what was given.
- Measured later: an item's 30-day count after 14 days, a week's leads after 7 (shown under "What became of my advice").

Not in phase 1 (known, on purpose)
- No money is spent and no customer is written to: the "hands" for ads, posters, offers and customer messages come in
  phases 5 and 6. Today a yes becomes work for a person, work for the owner, or a switch.
- Website orders are not counted as sales yet. Profit is 0 for a business that keeps sales only in the CRM.
- "Out of stock on N days" is seen once a day (the morning check), so it is a sample.
- One process starts at most six daily checks in ten minutes; fine for now, to be looked at when many accounts have it on.
- Seen in a browser with made-up data (a stand-in for the route) and, after the deploy of 24 Dec 2026, on one real account
  that has no bills (the leads table by source, the empty states). Not seen yet on real data: what sells and why, a piece
  of advice with its yes / no, a goal.
- Opening AI Manager → Today runs the check by itself when the last one is older than 12 hours (`manager-gm.tsx`), so a
  first visit writes the settings row and 61 days of `gm_days`; it sends nothing.
- The top five unpaid bills a month is still all the "payments" switch chases (`findWork`); the sixth waits until one
  of the five is paid. Left as it was.

Changed with phase 1, in the work the AI Manager finds by itself (`giveFound`, `src/lib/ai-manager.ts`; the rule is
`foundInTurn` + `planFound` in `src/lib/ai-manager-biz-calc.ts`): before, the first 15 found were tried on every run, so
once those were given nothing behind them went out (13 low-stock items kept payments and deliveries waiting all month).
Now what was given is read from the database, the kinds take turns (new leads, follow-ups, deliveries, installations,
payments, low stock), and a day has a limit: 20 for the business and 6 for one person. What does not fit waits for the
next day; a sale older than a day and a half is not brought up again, as before.

After the migration, to check: open AI Manager → Today. "My advice" shows with Yes / No; add a goal; "Check my records now".
No WhatsApp message goes until the owner turns on "Write my advice to me on WhatsApp too"; then the first one goes the
next morning (from the morning hour, outside quiet hours), only to an account whose AI Manager is on.

## Phase 2 as built (25 Dec 2026): "tell the manager, it does it"
What the owner gets
- One box, "Tell your AI Manager" (write or speak; Hindi, Hinglish or English): the first thing on AI Manager → Today, and
  behind a round button at the bottom LEFT of every screen (Help stays bottom right; its cross hides it for the visit; it
  stands above a bar that sits over the tabs). Staff logins do not get it.
- A question is answered from the records (`answerOwner`, as before). A piece of work comes back as a card that says
  exactly what will change (before → after, the cost, any warning) and is done only on "Yes, do it". Where the card says
  so it can be taken back for 24 hours. A card waits 30 minutes for its yes.
- 16 kinds of work: the website (words, sections, colours, a notice: the website editor's own AI edit, `editOpsFor` +
  `applyEdits`; paid plans only, as on the screen); a price (Products and / or the bill book); a new product; a product
  switched off (never deleted); a new bill-book item; the stock count (now N / N more / N fewer); a new poster from an idea
  (2 credits, said before the yes); today's poster's words or picture note (shown first, today's poster changes only on
  "Keep this"); a new lead; a note on a lead; a lead's stage (the owner's own stage rule, a WhatsApp to the customer, a
  follow-up, the review ask, is said on the card before the yes); a follow-up on a lead; a bill or an estimate (the bill
  book's own sums; never made for another total than the card showed; no message to the customer); money received against
  due bills (oldest first; not taken back from here); work for a team member; the owner's own reminder.
- What it cannot do it says, with a button to the screen that can (a photo, the logo, the phone number, salary, ads,
  deleting, a message to customers).

How it works
- `src/lib/gm-tell-calc.ts` (rules and words, pure), `src/lib/gm-tell-server.ts` (records, cards, doing, taking back),
  `src/app/api/manager/tell/route.ts`, `src/components/poster/manager-tell.tsx` (the box and the cards),
  `src/components/poster/manager-dock.tsx` (the round button), `supabase/migrations/0129_ai_manager_tell.sql`
  (`gm_commands`, one row per card; row level security, the owner reads). Tests: `src/lib/gm-tell-*.test.mjs` (38).
- One AI call reads the sentence (`ROUTER_SYSTEM`, JSON, temperature 0) and returns only WHAT is wanted (3 actions at most),
  checked by `cleanRouted`. The AI never sees or returns an id: the server finds the real record by name (`pick`; more than
  one fits → it asks which), builds the card from the records and keeps the plan. The yes carries only the card's id.
- The work goes through the app's own API as the owner (`ownApi`: the request the screen makes, so every plan lock, limit
  and check of the screen holds). Only the website save writes the card row itself, the way `publishCard` does.
- Two taps do it once (the status moves by a conditional update). Work "being done" for over 10 minutes is shown as not
  done, with "look at the screen first".
- A product change is copied to the website by the screen (the Products screen's own step, `syncProductsToCard`), only
  where a built website exists; the card and the result speak of "Products", which is what is certain.
- Before migration 0129 the route answers `{ready:false}`: the old "Ask" box stays and the round button does not show.
- Limits: 40 sentences an hour and 200 a day for an owner; 120 taps an hour.

Not in phase 2 (known, on purpose)
- Not tried before the deploy: the real AI reading real sentences, and the app's real APIs answering (no key outside the
  server). Tried instead: 38 tests with stand-ins, the screen in a browser with a stand-in route, and the instruction on
  another model with 24 sentences (all answers passed `cleanRouted`; two rules were added from it). After the deploy of 25 Dec 2026 (0129 run) the
  real AI was seen on three sentences that make no record (a question, a "cannot", a question back); no card has had its
  yes on real data yet.
- No telling it on WhatsApp, no spoken reply. Nothing is deleted, no money is sent, no ad, no supplier order, no message
  to customers: those stay the owner's, on the screens.
- A product's photo, an IMEI bill, branch stock, returns, part payment at the bill: a button to the screen.
- If the app is closed within a second or two of a yes on a product change, the website follows the next time the
  Products screen is opened (that screen puts it right by itself).

After migration 0129, to check: AI Manager → Today shows "Tell your AI Manager" on top; the round button shows on Home.
Say "remind me tomorrow at 10: go to the bank" → a card → Yes → it is on AI Manager → My work.

## Phase 3 as built (25 Dec 2026): the business file, filled by telling
What the owner gets
- AI Manager → Today, under the advice: "What I know about your business": N of M things known, a bar, papers whose date ends
  within 30 days or has passed, and what is still missing, the needed things first, three at a time ("See the whole file" shows
  all, by area: who you are, how customers find you, why they trust you, what you sell and getting paid, where you are seen,
  running the business). Each missing thing says in one line why it matters.
- "Tell me" puts the start of the sentence in the manager's box ("Our timings are: "); the owner finishes it by typing or
  speaking; the manager shows a card (before → after) and writes it on the yes. Taken back within a day. The rest has
  "Open" to the screen that keeps it.
- A new kind of work for "tell the manager", `biz_set`, 12 details: address, timings, about, Google Maps link, GST number,
  UPI ID, a separate WhatsApp number, Instagram, Facebook, YouTube, since which year, areas served. A value that cannot be
  the thing (a GST number of 5 characters, a link that is not Google Maps) is asked for again, never kept. The business name,
  the city, the phone number, the logo and the photos stay on Setup: posters, the login and the card's face are made from them.
- An About that the app wrote from the name alone counts as missing, and the list says so.

How it works
- `src/lib/gm-file-calc.ts` (which things, why, how to give each; pure; `gm-file-calc.test.mjs`), `src/lib/gm-file-server.ts`
  (reads only: `loadCardInputs`, the card row, counts, Google, Facebook / Instagram, the business's own Razorpay, own domain,
  team, goals, papers), `src/app/api/manager/file/route.ts` (GET), `src/components/poster/manager-file.tsx`.
- A part that cannot be read is left out: nothing is called missing on a guess.
- `biz_set` in `gm-tell-calc.ts` (`BIZ_FIELDS`, `bizValue`) and `gm-tell-server.ts` (`bizNow` reads through GET
  `/api/card/facts` as the owner; `bizWrite` writes the account's business details through the new hand `bizMeta` =
  `patchBusinessMeta`, and the saved answers through PATCH `/api/card/facts`). The website follows on the screen, by the Setup
  screen's own step (`syncCardFromSetup`), only in the one thing that changed (`toSetup` in `manager-tell.tsx`). GST, the year
  and the areas have no copy on the website to change.
- No migration.

Not in phase 3 (known, on purpose)
- The sign-up itself is not changed: the walk the owner has tuned many times stays. Talking to the manager fills what the
  walk left empty. Replacing the walk with a chat is the owner's own decision, not taken here.
- Reading a photo or a PDF of a paper and filing it in Documents is not built: the app's upload bucket (`media`) is public,
  and a licence or a GST paper must not sit behind a public link. It needs a private bucket first (the owner's yes).
- The bill book keeps its own GST number and UPI (Bills → Settings); the card says so, it is not changed from here.
- Seen in a browser with a made-up business and a stand-in route (the list, the papers, "Tell me" filling the box); 49 tests.
  Not tried: real data, and a `biz_set` card with its yes on a real account.

## Phase 4 as built (25 Dec 2026): eyes on the rest of the business
What the owner gets, on AI Manager → Today, under the manager's box
- "Today's three": out of everything it looked at, the three things that matter most, the heaviest first, each with one line
  of why and a tap to the place where it is put right. Order: a website order not answered, an urgent or overdue complaint,
  advice waiting for a yes, a Google login that ran out, a paper past its date, repairs / orders past the promised date, new
  leads not spoken to, follow-ups past time, a social login that ran out, a goal that is behind, the team's work running
  late, money owed for over 30 days, then what only needs watching, then what is missing from the business file. Nothing
  waiting → it says so.
- "Around the business" (folded): each source with a red / amber / green dot and one to three lines: expenses (this month to
  date against last month to the same date, the category that rose), suppliers (owed, orders placed), repairs and orders in
  work (in work, ready, late, ready for over 3 days), complaints, website orders, follow-ups, bookings, the Google profile
  (rating, reviews, the latest without a reply, a login that ran out), posting (the last 7 days), the team's work. A source
  that was read and is quiet is named in one line at the end; a source that could not be read is not spoken of.
- "The last 7 days" (folded): the last seven full days against the seven before: sale, bills, profit, new leads, expenses,
  team work done, posts sent, with the change in percent. A daily record under two weeks old is said.
- The manager's answers to the owner's questions (the box and WhatsApp) now have these facts too (`eyesFacts` in `answerOwner`).

How it works
- `src/lib/gm-eyes-calc.ts` (rules and words, pure; `gm-eyes-calc.test.mjs`), `src/lib/gm-eyes-server.ts` (reads only:
  `ms_expenses`, `ms_purchases`, `ms_jobs`, `job_orders`, `biz_records` kind ticket, `crm_tasks`, `leads` tagged order,
  `bookings`, `google_accounts`, `social_posts`, `social_accounts`, `mgr_tasks`, `gm_days`, and the daily check's own state),
  `src/app/api/manager/eyes/route.ts` (GET), `src/components/poster/manager-eyes.tsx`.
- It is worked out when the screen opens (about 14 small reads); nothing is stored. No migration. It sends nothing.

Not in phase 4 (known, on purpose)
- The three are on the screen and in the manager's answers; they are not sent on WhatsApp by themselves (a new sending
  would start off anyway; the owner's daily advice message is as it was).
- "The latest reviews without a reply" is the count the Google screen kept the last time it was opened, used only while it
  is under a week old; Google is not asked again here.
- A repeat website order from a known customer is merged into the old lead and is not seen as new here.
- "Ready for over 3 days" on a repair uses when the job last changed, which any edit moves.
- Seen in a browser with made-up records and a stand-in route; 8 tests. Not tried on real data.

## Phase 5 as built (25 Dec 2026): its own channels, by telling
Four new kinds of work in "tell the manager" (21 in all). Each shows a card first and does nothing before the owner's yes.
- `post_today` ("aaj ka poster post kar do", "Instagram par daal do"): today's daily poster to the connected Facebook pages,
  Instagram accounts and the Google profile, or only the places the owner named. The card shows where and the words that go
  with it (the poster's saved words; if none, the AI writes them and they are kept on the poster at the yes). A place it has
  already gone to today is left out and said. The result names each place it went to and each it did not, with the reason.
  WhatsApp Status is not sent from here.
- `review_reply` ("reviews ka jawab de do", "Sunita ke review ka jawab do: ..."): the Google reviews and Facebook / Instagram
  comments without a reply, three at a time. The card shows each one with its stars and the exact reply (the app's own
  reply writer, or the owner's words for one person). Sent only at the yes. A Facebook Page review is left out (it can only
  be answered on Facebook); a review with stars and no words is left out.
- `google_post` ("Google par likh do ki Sunday ko band hai"): a written update on the Google Business Profile, the exact
  words on the card.
- `blog_write` ("mithai taza rakhne par blog likho"): the AI writes an article (350 to 500 words, headings, no prices, offers
  or promises it cannot know); it is kept as a DRAFT in the Blog tool. The owner reads and publishes it there.
- None of these can be taken back from the card (a public post), and the card says so.
- Files: `gm-tell-calc.ts` (wants, plans, router lines, screens `reviews`, `blog`), `gm-tell-server.ts` (`planFor`, `run`),
  `api/manager/tell/route.ts` (`hands.blog`). All through the app's own routes as the owner: `/api/social/accounts`,
  `/api/google/status`, `/api/poster/today`, `/api/social/post-status`, `/api/poster/caption`, `/api/social/post`,
  `/api/google/post`, `/api/social/reviews` (+ `/draft`), `/api/biz`. No migration. Nothing runs by itself.

Not in phase 5 (known, on purpose)
- SEO: there is no route that applies a fix; the SEO screen's checklist stays where it is. The parts the manager can already
  do: the About (`biz_set`), the products (`product_add`), the areas (`biz_set`).
- Catalogue: the app has no product catalogue to share (only the website and, for jewellers, `/jc/<username>`). Not built.
- Nothing here posts or replies by itself: the existing auto-post and auto-reply switches are untouched.
- An idea poster cannot go to Facebook / Instagram from here (the post route takes only a daily poster).
- A blog article is not in the sitemap (as before).
- Tested with stand-in routes (5 new tests). Not tried on a real account: no real post, reply or article was made.

## Phase 6 as built (25 Dec 2026): money and customers, only on the owner's yes
Four more kinds of work in "tell the manager" (25 in all). This changes what phase 2 said ("no ad, no supplier order, no
message to customers"): these now exist, each behind a card and the owner's yes, never by themselves.
- `ad_set` ("ad rok do", "Diwali wale ad ka budget 500 kar do"): an ad that is ALREADY made is paused, started again, or
  its daily budget changed (₹100 to ₹10,000). With two ads it asks which. The card shows the budget and what is spent;
  starting again or raising the budget carries a warning that Facebook charges the owner's own ad account. A NEW ad is
  not made here: the manager sends the owner to the Ads screen (the place, the audience and the link need the owner's eye).
- `offer` ("10% off sab mithai par, 5 January tak"): an offer for the daily posters of those days (`poster_offers`). A last
  day is asked for; three months at most. The card says it does not discount a bill and is not the website strip
  (that is `site_edit`). Removed on the Calendar screen.
- `dues_remind` ("Ramesh ko udhaar yaad dila do", "sab udhaar walon ko yaad bhejo"): the bill book's own payment
  reminder, to one customer (name or mobile) or to everyone who owes. The card shows who, how much, the bills, and when
  they were last reminded. It goes from the shop's WhatsApp; when that is not linked, the result gives the owner a button
  to send it from their own. "Everyone" leaves out those reminded in the last 3 days (the route's own rule).
- `po` ("Gupta Traders ko 10 cheeni ka order likho", "jo kam hai uska order bana do"): a purchase order, named items or
  everything at or under its low-stock mark (to twice the mark). It is only WRITTEN in Purchases: nothing goes to the
  supplier and no money moves; the owner sends it from that screen. Above ₹10,000 is said on the card. Can be taken back
  (the order is cancelled).
- Files: `gm-tell-calc.ts`, `gm-tell-server.ts`. Routes used: `/api/ads/campaigns`, `/api/ads/status`, `/api/ads/update`,
  `/api/poster/calendar`, `/api/mobile/bills/<id>` (remind), `/api/mobile/bills/remind`, `/api/mobile/items`,
  `/api/mobile/purchases`. No migration.

Not in phase 6 (known, on purpose)
- A new ad; a judgement of which ad is doing badly (the app has no such rule yet; phase 8).
- A discount that is applied on bills, or a coupon code: the app has no such system.
- Sending the purchase order to the supplier, paying a supplier: the owner's.
- Tested with stand-in routes (5 new tests). Not tried on a real account: no ad was touched, no reminder sent.

## Phase 7 as built (25 Dec 2026): the team, as the manager sees it
On AI Manager → People, at the top ("The team, as I see it"). It only reads.
- Work and hands (staff demand): each person's last 30 days of work through the manager (given, done, late, open now).
  "Overloaded" = 8 or more open, or 40% late out of 5 or more. Short of hands = 30% or more late out of 10 or more AND half
  the people overloaded: then it says so and links to the Jobs tool (hiring is the owner's; it opens no job by itself).
  One person overloaded while others are not → "move work across before hiring". Under 10 pieces of work → it says it
  cannot tell.
- Customer chats (chat check): customers whose LAST WhatsApp message is theirs and has stood for over 2 hours, in the last
  7 days, with the longest wait. The team's own numbers are left out. An automatic reply counts as an answer.
- Complaints: both places a complaint can sit, side by side: the complaints register (`biz_records` ticket) and work given
  to the team (`mgr_tasks` kind complaint). They are NOT merged into one table.
- One list of the people: AI Manager people, app logins and CRM helpers (`crm_agents`), and the staff register, matched on
  the mobile's last ten digits, with a chip per list and one line where a person is missing ("on the register, but not in
  the AI Manager: gets no work on WhatsApp", and the reverse). A row without a number stands alone and says so.
- A new kind of work in "tell the manager" (26 in all): `ticket` ("Ramesh ki shikayat likho: fridge thanda nahi kar raha").
  Customer and problem; the number comes from the customers if the name is known, else it is asked. Written on the yes
  into the complaints register, can be taken back. No message goes to the customer.
- The manager's answers get the same facts (`teamFacts` in `answerOwner`).
- Files: `gm-team-calc.ts` (+ test), `gm-team-server.ts`, `api/manager/crew/route.ts`, `components/poster/manager-team.tsx`.
  No migration.

Not in phase 7 (known, on purpose)
- The lists are shown together, not made one: adding a person still happens in each tool. Fixing a gap by one tap is not built.
- A customer's complaint on WhatsApp still goes to the owner as an alert (the old path) and writes no ticket; "to customer
  care, not to the boss" is not implemented on that path. Changing it changes live behaviour on real numbers: owner's yes.
- Reading what staff WROTE in chats (tone, wrong promises) is not built: only waiting time.
- Attendance and bills per counter are not in the "hands" rule yet.
- Tests only (5 + 1); not seen in a browser with real data.

## Phase 8 as built (25 Dec 2026): what it has learned
On AI Manager → Today, under the business file, three folded cards. It only reads and stores nothing.
- Business health (0 to 100): five parts of 20: money going out (expenses, suppliers), customers (website orders, complaints,
  follow-ups, bookings), work in hand (repairs, orders, the team's work), being seen (Google, posting), and how much of the
  business file is known. A part loses 8 for each thing phase 4 marks red and 4 for each amber; a part whose sources could
  not be read is not counted; under three parts no score is given. "What pulls it down" lists the reasons, red first.
  It is today's reading: no history is kept (keeping one needs a place in `gm_days`, written by the daily check).
- What my work brought: the last 30 days counted (advice given, yes, no, lapsed; work done by telling). For advice that got
  a yes and was measured by the daily check (`base` → `outcome`): "before N, after M", with a line that this is what
  happened after, not proof of why. No rupee figure is claimed: no record links advice to money.
- Nearby businesses on Google: the newest weekly Google report against the oldest one kept (at least two weeks apart,
  `google_checks`, query "weekly health"): the owner's reviews, rating and place in the nearby list, and each nearby
  business seen in BOTH reports (reviews then and now). One line says who gained more. No new paid call is made.
- The manager's answers get the same facts (`learnFacts` in `answerOwner`).
- Files: `gm-learn-calc.ts` (+ test), `gm-learn-server.ts`, `api/manager/learn/route.ts`,
  `components/poster/manager-learn.tsx`. No migration.

Not in phase 8 (known, on purpose)
- The score's history and a forecast; rupees earned by the manager; benchmarks against similar businesses.
- A business without Google connected, or with under two weekly reports, sees no rivals card.
- Seen in a browser with made-up records and stand-in routes (phases 7 and 8); 4 tests. Not tried on real data.

## After the first look on real data (25 Dec 2026)
- No answer from the AI at all (down, or its account without balance) → the box says "My AI is not answering right now",
  not "I did not follow".
- Work and hands: 30% or more late AND nothing marked done in 30 days → "the team is not answering me, speak to them
  first", never "think about one more person".

## The seven left-outs (25 Dec 2026)
What phases 3 to 8 left out on purpose, built on the owner's word. A new ad by telling is still out (waits for the ads work).

| What | Where | Rule that must hold |
|---|---|---|
| Score history + forecast | gm-learn-calc.ts `trendOf`, gm-learn-server.ts `keepHealth` / `healthDaily`, gm_days.state.health | One score per day; a score worked out without the business file is never kept; the forecast is a straight line through 30 days, only from 7 kept days over 10+, and says it is not a promise |
| One-tap list fix | gm-team-calc.ts `Member.fix`, manager-team.tsx | Only when both lists were read; never without a number or a name; two taps; nothing is sent |
| Complaints to customer care | care-calc.ts (rules), care-alert.ts (sending), limits.care | OFF by default; anything that cannot go to care goes to the owner as before; one message per customer per 30 minutes; orders and bookings are the owner's |
| SEO fix by telling | seo-fix.ts, tell kind `seo_fix` | Fills only what is empty; rule-based from Setup; AI only for the two Google lines, checked; the About is never written |
| Catalogue | catalogue.ts, /c/[username]/catalogue, tell kind `catalogue` | The website's own products and its own rules (no sample items, prices hidden when the owner hid them); nothing stored |
| Papers from a photo | paper-read.ts, /api/biz/paper, bucket biz-docs (0130) | Private bucket, service role only, path under the owner's id; five-minute links; only what is printed is kept; Aadhaar masked |
| Sign-up as a chat | setup-chat.ts, /api/setup/chat, /poster/hello | Nothing saved before the yes; the kind of business is the owner's pick; no phone, email or password asked; the form stays |

## Small work without asking, and the talk before (27 Dec 2026)
The owner's word: "सीमा में खुद काम". `lib/gm-own-calc.ts` is the only place that says what may be done at once; a kind of work it does not name always
asks. The limits are `gm_settings.limits.own` plus the older `auto_team`. Kinds that could lead to a message to a customer (a new lead, a stage) are left out on purpose.
The talk is `lib/mgr-talk.ts`; it is the owner's own, never used in an answer to a customer. What the light AI cannot place is asked once of the strong one.

## Work outside the app (27 Dec 2026)
What it prepares on other people's sites changes nothing, so it needs no card: `web`, `write`, `event`, `profile`, `outside` are kinds of their own in `cleanRouted`. The last press (Send, Save, Submit) is always the owner's.
`rule` and `rule_off` are actions: always a card in the app, never in `mayDo`. A rule may only tell the owner; anything that would write to a customer does not belong in a rule.
A question for the web leaves the house: only what customers can see goes along (`web-biz.ts`), never the talk before, the books or the CRM.
`gform` writes the questions of a Google Form and opens them; the form itself is made by the owner's press on `/poster/google/forms`.
ChatGPT and Claude reach the AI Manager through `ask_manager` (`mcp-tools.ts`): it answers, it does no work; the talk before and the notes are not given to them.
