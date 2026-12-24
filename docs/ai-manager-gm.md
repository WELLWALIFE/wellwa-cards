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
2 Tell the manager, it does it: website, poster, items first; then CRM and bills (needs the action list per app).
3 Chat-style sign-up and "what is still missing" (the business file).
4 Eyes and brain: every other source into the manager (Google profile, social, repairs, expenses), morning three, weekly review.
5 Own channels (low risk): Google post, reviews, social, blog, SEO, catalogue.
6 On the owner's yes: ads (budget, a new ad), offers, credit reminders, purchase order.
7 Team: one staff list, staff demand and hiring, chat check, complaints register.
8 Learning: "what it earned", health score, rival trend.

## Rules that never change
Money and messages to customers only on the owner's yes or inside a limit the owner set. Nothing only for Wellwa.
Rule-based first (cheap, testable); an AI call only where words must be written or understood. Never invent a figure:
a reason is given only when the records hold it, and "the records show no clear reason" is said when they do not.

## Phase 1 as built (24 Dec 2026)
Files
- `supabase/migrations/0128_ai_manager_gm.sql`: four tables of its own (`gm_settings`, `gm_goals`, `gm_days`,
  `gm_proposals`), additive. Until it has run, every part below does nothing and the screen shows nothing.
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
- `item_fall` → call the buyer who stopped (sales), restock (purchase), or price / poster / offer (marketing).
- `src_stopped` (a portal went quiet while leads did not fall overall) → "check the connection" into the owner's work.
- `watch_payments`, `watch_leads` → turns on the AI Manager's own switch (only offered when there is a team).
- `dead_stock` → "decide a clearance offer" into the owner's work.
- Nobody to give work to (no team, or the AI Manager off): the same work goes into the owner's own work.
- Limits: five new ones a day at most, none while ten wait, gone after 14 days without an answer, each thing once a
  month (leads once a week). One WhatsApp message a day with three at most, numbered ("1 haan / 1 nahi"), never in the
  owner's quiet hours. "Give team work without asking" is off until the owner turns it on, and then only work inside
  the business goes by itself, only to somebody at work that day, and the owner is told what was given.
- Measured later: an item's 30-day count after 14 days, a week's leads after 7 (shown under "What became of my advice").

Not in phase 1 (known, on purpose)
- No money is spent and no customer is written to: the "hands" for ads, posters, offers and customer messages come in
  phases 5 and 6. Today a yes becomes work for a person, work for the owner, or a switch.
- Website orders are not counted as sales yet. Profit is 0 for a business that keeps sales only in the CRM.
- "Out of stock on N days" is seen once a day (the morning check), so it is a sample.
- One process starts at most six daily checks in ten minutes; fine for now, to be looked at when many accounts have it on.
- Seen in a browser only with made-up data (a stand-in for the route); with real data it can be seen only after 0128 runs.
- Found while reading, in `giveFound` (`src/lib/ai-manager.ts`), not changed: `findWork` is cut to 15 before the insert
  that skips duplicates, so with 13 or more low-stock items the payments and deliveries may never be given that month.

After the migration, to check: open AI Manager → Today. "My advice" shows with Yes / No; add a goal; "Check my records now".
The first WhatsApp message with advice goes the next morning (from the morning hour, outside quiet hours), only to an
account whose AI Manager is on.
