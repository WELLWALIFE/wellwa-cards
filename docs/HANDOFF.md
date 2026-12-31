# Shubhora — hand-off for a new Claude Code session (desktop)

**NOW: docs/LAUNCH-PLAN.md (26 Dec 2026: caring partner, one set-up page, who answers; waits for the owner's start). After it: docs/FINAL-TEST.md, then launch.**

Read this first. It is the state of the project on 12 Oct 2026, written for a session running on the owner's Mac.


## 30 Dec 2026: final review before launch: two batches of repairs and four of additions. LIVE 31 Dec 2026 (6d92e955)
Part D (easier, all eleven) is LIVE 31 Dec 2026 (ac58d6ad): list and what was left in docs/FINAL-REVIEW.md, last section. No migration.
Part C (merge and remove, all eleven, owner said yes 31 Dec 2026) is LIVE (9928c506): list and what was kept in docs/FINAL-REVIEW.md, last section. No migration.
The rest of part B was built as ONE batch on 31 Dec 2026 (migrations 0160 shop + 0161 job cards; list and what was left out: docs/FINAL-REVIEW.md, last section). Every new part probes its columns, so the code is safe before the migrations.
Day close (the cash drawer) is LIVE since 31 Dec 2026 09:05 IST (b546d84c; migration 0159 run before the deploy): page `/poster/mobile/close`, 84 tools.
Seen live in @Next_Level: cash in Rs 56 from the test bill, morning Rs 100, counted Rs 150, "Rs 6 is short", the day saved (note "TEST day close"). Not seen live: "Paid by" on a purchase and a cash payment to a supplier leaving the drawer.
With b546d84c the two wording repairs of the new-bill screen (63663502) went live too.
Units and part quantities (kg, metre, litre) are LIVE since 31 Dec 2026 05:30 IST (a2efed59; migration 0158 run before the deploy).
Seen live in @Next_Level: item "TEST Sugar loose" sold by kg, a bill of 1.25 kg (MB/2026-27/9, Rs 56), stock 10.5 kg to 9.25 kg, the tax invoice prints "1.25 kg".
Not seen live: purchase, return, stock-take and transfer of a part. Committed after that deploy, not live: the unit beside the stock in the bill search and "1 item" in place of "1.25 pcs" on the new-bill total.
The whole list is `docs/FINAL-REVIEW.md` (A broken 18, B missing 27, C merge or remove 11, D easier 11). The owner said "broken first".
First batch built (the end of that file has the numbers): GST rate on a hand-typed bill line, delete a customer from the CRM
(`DELETE /api/crm/lead`, `DeleteLeadButton` in `components/crm/call.tsx`), a confirm sheet before every message to many, Idea page
door, Library links, Logo maker price (`GET /api/poster/brand-kit`), Set-up SEO lines, 13th photo, developer words, welcome mail.
Second batch (29e70a19): cancel a wrong purchase, jewellery balance and confirms, link change asks, Hindi load errors (lib/say.ts). Left for a build of their own: units and part quantities, the cash drawer (both need a migration), own-domain rule (owner decides). One test fails late on 30 Dec only: einvoice-server.test.mjs 11 is tied to that date, not to this work.
First additions (b31d1669, see the end of docs/FINAL-REVIEW.md): Cash + UPI on one bill, bill date, discount in percent, Change on a saved bill, everyone who owes on the khaata page, call-back date when adding a customer. Seen live: the new-bill screen. Three e-way tests in einvoice-server.test.mjs fail since 30 Dec (fixed dates in the test).
Second additions (f5748733): take payment on the khaata page (oldest bills first), Who bought most + customer-wise file in Reports, Bought from each supplier, Give-to when adding a customer; the e-way tests run on a fixed clock, whole suite green. Seen live: Who bought most. Not seen live: take payment, Change on a bill.
Third and fourth additions (debdf2cc, 6d92e955): doors for Review replies and Google profile (83 tools), Give another item on a return bill, customers from an Excel file (api/crm/lead/file), sale and money received in the month report. Seen live: the two doors, the report tiles; the batch-1 and batch-2 bill parts were run live with a TEST bill (MB/2026-27/8, cancelled). Left of part B: what needs a migration (units, day close, second price, stock reason, udhaar without mobile) and the list at the end of docs/FINAL-REVIEW.md.
Nothing is removed without the owner's yes per page. Dummy data left in @Next_Level: item "TEST Mixer grinder", cancelled bill MB/2026-27/7.

## 30 Dec 2026: a filled sample on the first-open card. LIVE 30 Dec 2026 (feff010a)

Owner: "bachaya hua sample ... kevel sample wala kaam karo".
- `SAMPLES` in lib/tool-intro.ts: a filled bill, item, expenses, money to collect and a lead. The card (components/poster/tool-intro.tsx)
  has "See a filled sample": the paper, its total, and "what the app did then".
- It is DRAWN, never saved: a saved bill would take a bill number, a saved lead would need a phone number and the follow-ups would
  write to it. Everybody in it is invented; a test refuses any ten-digit number in a sample.
- To add one: an entry in `SAMPLES` under the tool's address (both languages, lines under 60 letters).
- The AI Manager pointing on the screen was started and put aside on the owner's word ("baad me banana"). The design: a `gp=1` mark
  on the link the manager gives; the screen then rings its first box to fill (or a `data-point` place). Nothing of it is in the code.

## 30 Dec 2026: the plan's four gaps. LIVE 30 Dec 2026 10:00 IST (735a6946)

Also: the plan is the 14th heading of the Set-up list ("Plan to grow", line `bizplan`, done = a plan is made; fact `more.bizplan` from setup-state-server.ts).


Owner, on the four things named as missing: "ye bana do".
- **Questions in the talk** (`planTalk`, gm-plan-server.ts; router kind `plan`, hand `bizPlan`): "mera plan banao" in the AI Manager's
  talk asks ONE question at a time (the five fixed ones, then up to three of the AI's own), reads the answer with the light AI into the
  plan's facts (`heardSystem`, `mergeHeard`), says back what it noted, and makes the plan at the end. State: `limits.plan.chat`
  ({on, seen, ai}). An answer it cannot read is asked once more, then left. A plan that stands is shown; "nayi yojana" starts again.
- **The plan changes itself** (`turnMonth`, once a day from `planSync`): the month that ended short is shared over the coming months,
  no month raised by more than a quarter, the rest comes off the year (`rebalance`, pure, tested). A month with NO sale on record
  changes nothing (bills may not be made here). The new month's work lines are written again by the AI from last month's result
  (`monthSystem`; a new quarter's too); no usable lines = the old ones stay and it tries the next day. `plan.changes` is shown on the
  plan page under last month's line.
- **A line as work**: under each line of "This month" on the plan page, "Give this as work": my own work (`self_add`) or a tap on a
  team member's name (`task_add`, which sends on WhatsApp as work given from the desk does). Nothing goes by itself.
- **Not seen**: no real plan has been made yet, in the talk or on the page; the AI's reading of spoken figures ("50 lakh") is untested live.

## 30 Dec 2026: the plan's add-ons. LIVE 30 Dec 2026 10:00 IST (735a6946)

Owner: "jo add-on nahin bane woh bhi bana do".
- **Festivals**: those of the first quarter go to the AI as facts when a plan is made (names only, it writes no dates); the plan page
  lists the next six weeks (`festivalsSoon`, from lib/festivals.ts).
- **Ticks** on the day's lines: kept on the phone for the day (`shubhora.plan-done`, in OWN_KEYS), clean again tomorrow.
- **Month review**: "last month: target, done, %, short by" from `gm_days` (`lastMonth`, `reviewLine`), on the plan page.
- **Monday message + first-of-month review** (`planBrief`): added to the manager's morning message in `gmRun`, so it goes ONLY when the
  owner has "advice on WhatsApp" (limits.brief) on. Off for everyone who has not switched that on.
- **Home**: one line under Today's work (`components/poster/plan-line.tsx`, `GET /api/manager/plan?line=1`); nothing without a plan.
- **Talk**: SCREENS.bizplan, so "make my plan" opens the plan page. The page's own Back arrow is gone (the layout's row stays).
- Not seen live. Not built: the plan as a step of the Set-up list; an AI-written review; the AI re-planning by itself after a bad month.

## 30 Dec 2026: the AI Manager plans: year, quarter, month, day. LIVE 30 Dec 2026 (5c4dc59b)

Owner: "ek senior manager poori planning ke saath kaam karta hai … planning for a year, a quarter, a month and a day" and "jaise aap
sawaal poochte ho, AI bhi pooch le taaki perfect plan nikal sake".
- **Page** `/poster/manager/plan` (a line on the desk page leads to it): six questions → the AI's own questions (at most 3, then once
  more at most 2, five in all) → the plan. Server `api/manager/plan`, `lib/gm-plan-server.ts`; rules and figures `lib/gm-plan.ts` (pure, tested).
- **Every figure is the code's**: the owner's yearly sale (or, on "you decide", the pace of the last ≤60 days of `gm_days` × 365 × 1.2, only
  with 14+ days on record; else it asks for the figure), shared over twelve months by days and by strong (×1.3) / weak (×0.7) months,
  adding up to the rupee. The AI writes only the work; a line of its words with a figure, ₹ or % is dropped; no usable words = plain
  lines, and the screen says so.
- **No migration**: the state is `gm_settings.limits.plan`; `saveLimits` keeps it. The targets are rows of `gm_goals` titled "Plan · …"
  (year, this quarter, this month, the month's leads), so pace, the Monday line and the answers read them. `planSync` runs after a plan
  is made and at the end of the daily `gmCheck`: the month and the quarter roll over by themselves. The owner's own goals are never touched.
- **Answers**: `gmFacts` carries `plan` (also "not made, make it on AI Manager → Plan"); the rule is in `answerOwner`'s system prompt.
- Nothing here sends anything. Under a week left in the month = the plan begins next month.
- NOT built: a weekly plan message on WhatsApp, the plan's daily lines as tick-off tasks, a Home line, festivals in the plan, a month-end
  review written by the AI, the talk popup opening the plan page. Seen live in @Next_Level: the form opens with the record's figure
  (₹17,66,000); NOT submitted there (no plan was made in the owner's account), so the AI's questions and words are not seen live yet.
  The page shows two Back buttons (the layout's and its own).

## 30 Dec 2026 (morning): "what the app did for you", a "Call me" button, commas in the manager's amounts. LIVE 30 Dec 2026 (5c4dc59b)

Owner: "jo pending hai woh sab niptao, phir check karte hain".
- **Report** (`/poster/report`, and the WhatsApp text of the 1st): a box "what the app did for you" (AI replies = `wa_messages sender=bot`; `lead_events kind=ai` are the AI's notes, not replies,
  posts, posters, sale bills from `ms_bills`), two new tiles, and at most three lines "you have this, but it stood idle" with the screen
  that starts each (`lib/report-did.ts`, pure, tested). An AI-reply count stops at 1,000 and then shows "1,000+".
- **Call me**: third choice in the Help sheet (`components/poster/help-dock.tsx`): number + optional trouble →
  `POST /api/poster/call-me` → `site_leads` source `call-me` → Admin → Leads, and the Super Admins are told as of any site lead.
  Nothing goes to the person. Three an hour per account. `lib/call-me.ts` (pure, tested) keeps only the path of the screen.
- **Commas**: `rupeeCommas` (`lib/ai-manager-biz-calc.ts`) on the answers of `answerOwner` and `guideAnswer`, after the figure check.
- NOT built, on purpose: a saved sample (a sample lead needs a real phone number and the automations would write to it; leads and
  items have no delete), the AI Manager pointing on the screen (needs anchors on every screen and a signed-in look), how-to videos
  (credits = the owner's money). Not seen live yet: all of the above; the tool card at phone width.

## First-open card on every tool, and the AI Manager's knowledge and voice. LIVE 30 Dec 2026 (72f77119)

Owner: "jo hai usko user easily use kar paye, how to use" and "AI Manager ko saari knowledge honi chahiye … ek senior manager ki tarah
jawab de … language aisi lagti hai jaise angrezi se Hindi mein convert kiya ho".

1. **First-open card** (`src/lib/tool-intro.ts`, `src/components/poster/tool-intro.tsx`, in `src/app/poster/layout.tsx`): the first time a
   tool is opened it says what the tool does, what is done there (FILLS of `gm-guide.ts`) and, for 13 main tools, one worked example
   (`EXAMPLES`). Closed with one tap, kept per login on the phone (`shubhora.tool-seen`, an OWN_KEY); "Don't show these cards" ends them
   all; Help has "show again what to do on this screen". An example is WORDS only: a real sample bill would take a bill number and a real
   sample customer needs a phone number, and neither a lead nor an item can be deleted in the app today. A sample that is saved and
   removed needs delete routes first: not built.
2. **Knowledge** (`src/lib/gm-know.ts`, `gm-know-server.ts`): a question about the app ("guide") is now ANSWERED by the AI from one text:
   every tool with its screen, what is filled and why, how the parts work together (`HOW`), and the prices from the constants the app
   charges with. An answer with a rupee amount that is not in that text is thrown away and the old fixed card is said. 60 a day per account.
   When prices change (docs/PRICING-PLAN.md), `priceLines()` follows the constants; `HOW` is hand-written: keep it true.
3. **Voice** (`src/lib/gm-voice.ts`): one set of lines, "how a senior manager answers" and "Hindi as it is spoken, not translated" (with
   translated/spoken pairs), now in every AI that writes to the owner: answers from the records, the talk, the internet look-up, mails and
   messages, the staff translation, the report's tip. Other languages get the same rule in their own name. Twelve stiff passive lines of
   the fixed replies in `gm-tell-server.ts` were said again ("पढ़ी नहीं जा सकी" → "खुल नहीं पाई").

Seen live as @Next_Level: the card on New bill; "WhatsApp AI aur aap mein kya fark, Growth plan mein kya milta hai" and "is mahine bikri kaisi rahi" answered in spoken Hindi, the price right. Not seen: phone width, other languages. Open: amounts without commas (₹241900).

## MASTER PLAN (30 Nov 2026): **docs/website-engine-roadmap.md** — kit + AI designer, phases 0–7
Phase 0 BUILT: the engine test bench (a developer tool). `npm run bench:cards` (in WSL with nvm) builds 25 TEST shops into
work/bench/cards (gitignored, never deployed); dev server (restart it after every edit — it does not see Windows-side edits) →
http://localhost:3103/preview/bench → "Full (every page)" draws every page at 390 / 1280 px and scores it (src/lib/site-checks.ts);
runs saved in work/bench/results/. Baseline: engine 98 (phone 97, computer 99), 292 page checks.
Fixed with it: (1) a long business name lost the Showroom / bridal store design (seed cut at 80 chars dropped the "|fix:" mark —
cleanSeed in site-advanced.ts, test site-advanced-seed.test.mjs); (2) "Enquiry timings" heading over an empty table on Premium Join /
Admissions pages (site-adv/page-more.tsx).
**DEPLOYED 30 Nov 2026 12:36 UTC** on the owner's yes (commit 6f512a3). Live: /api/health, Vipin's site + ?view=site, the editor 200;
/preview/bench 404; no test shops on the server; the new seed code is in the build. Found live: the bench API, then at
src/app/api/dev/bench, answered 500 — deploy.sh's `--exclude dev` skips EVERY folder named dev (or cache) in .next, so its compiled
file was never uploaded. Moved to src/app/api/bench (+ a warning comment in deploy.sh); that move is live since 28 Dec 2026, 23:34 IST (54b87f7d).

## 29 Dec 2026 (night): the Card & Website page is a door only. BUILT, NOT YET DEPLOYED
Owner, 29 Dec (screenshot of /poster/site): "kya is page ki zaroorat hai? Edit ke pages lag chuke hain; review karo." Review: every
part of it stood somewhere else already (Share → the Share button / /poster/share; Edit card / Edit website → the one editor with its
Card | Website switch; the 91 % bar → the Set-up bar, shown twice on one screen; "Just say it" → the AI Manager; Grow → Premium entry in
the editor's Settings + /poster/seo; the own-website box → the editor's AI fields). Done:
- `/poster/site` keeps its address (20 screens, the Set-up lines, WhatsApp alerts and old links point at it) but only opens the editor:
  `?edit=card` / `?edit=site` → that editor, else the one last used (website when it is on). Its 397 lines are gone.
- The website's state (paused / being made with "it is live now" / Premium being prepared) moved onto the top of the editor:
  `components/poster/site-status.tsx` (`SiteStatusStrip`). The editor already said "make your website first" when there is no card.
- All tools: "Manage card & website" is gone; "👑 Premium website" (/poster/site/advanced) is listed instead, so the count stays 81.
  Home shortcut, the old sidebar, the Set-up "Website and card" line, the journey, Find anything, the bot's "Change" link, the
  site-alert WhatsApp link, the WhatsApp login link and the card page now go to /poster/website/edit. Home shortcuts kept on accounts
  as "/poster/site" drop off by themselves (home-tools `known`), the main five show /poster/website/edit.
- The AI Manager's "what can you do" counts the tools from the list (TOOL_COUNT), no longer a typed 81.
Not moved (nothing else showed them): the "Your Shubhora card and website are ready" note after the first build, and the card chooser
for an account with several cards (the editor has its own). Left as they were: /poster/site/order, choose, plans, seo, link, advanced.

## 29 Dec 2026 (evening): the AI Manager knows the app, a voice of its own, "turn this on first", one small form, cheaper thinking. BUILT, NOT YET DEPLOYED
Owner, 29 Dec: "voice ladies ki hai lekin bolta hai main kar sakta hoon … AI Manager ko fully trained kijiye sabhi applications ke liye:
kya fill-up karna hai, kahan, kis purpose se; main naya hoon to bataye pehle kya bharun; jo cheez nahi hai bole pehle ye active kariye
phir main kar dunga". Seven steps, all code, tests 131/131, tsc clean, eslint clean. No migration (the voice lives in gm_settings.limits).
1. **Voice** (`Limits.voice` "she" | "he", default she = most phones' Hindi voice is a woman's): AI Manager set-up → "इसकी आवाज़" row
   (manager-self.tsx): महिला / पुरुष, a list of this phone's Hindi voices (kept on the phone, `gm-voice-name`), "सुनें". Every Hindi
   sentence of the manager passes `asVoice()` (voice-text.ts `sheSays`: कर सकता हूँ → कर सकती हूँ, कर दूँगा → कर दूँगी, रहा हूँ → रही
   हूँ, "मैं … पाया" → पाई; never "ऑफ़र हो सकता है" or "पोस्टर नहीं बन पाया"); the server does it in /api/manager/tell (`voiced()`
   maps every string of a reply except said/href/image/live_url), the screen for its own fixed lines (`T()` in manager-tell.tsx); the
   phone picks a voice of that sex (`bestVoice(..., { sex, name })`).
2. **Knowledge pack** `src/lib/gm-guide.ts`: the 81 tools of tool-catalog.ts are given to the AI as one TOOLS line; FILLS says for
   ~37 screens what is filled in and why (Hindi + English). New kinds of the router: `guide` (how / what / where about the app →
   `findTool` over names, notes, hrefs, Hindi nouns and Hinglish words; the reply is the catalogue's own text + "क्या भरना है" +
   "क्यों" + the link, never the AI's words) and `start` (new or lost owner → the Set-up page's own `setupView` → "आपका set-up N of M,
   पहले ये: 1… 2… 3…" in the page's order + "पता, समय, UPI मुझे बोल दीजिए तो मैं भर दूँगा"). "तुम क्या क्या कर सकते हो" → the 7 groups
   with counts. `gm-guide.test.mjs` fails if a FILLS key stops being a real screen.
3. **Set-up facts as a library** `src/lib/setup-state-server.ts` `setupFacts(id)` (moved out of /api/setup/state, which keeps the door);
   the tell route gives the manager `hands.setup` and `hands.name`.
4. **"Turn this on first"**: the browser line is ALWAYS in the AI's rules (with the switch off it says so), so a job on another website
   with Live browser OFF answers "यह मेरे पास अभी चालू नहीं है… ‘Live browser’ चालू कर दीजिए, फिर यही बात दोबारा बोलिए" + the button to
   Set-up#browser; social and Google not connected say "यह अभी चालू नहीं है … यहाँ जोड़ लीजिए, फिर मुझे दोबारा बोलिए, मैं कर दूँगा" with
   the link (the WhatsApp line already did).
5. **One small form**: an `ask` may carry `fields` (≤ 4 labels, the owner's language) when more than one thing is missing; the popup
   draws one input per label and sends "label: value; label: value" as the answer (the usual `prev` joins it with the sentence).
6. **Cost**: `cachedContentTokenCount` is read, printed in the `[ai]` line (`cached=`) and billed at a quarter (`CACHED_SHARE`, Google's
   context-caching price); Gemini 2.5+/3.5 caches the 4.3k-token rules by itself when the same prefix repeats, so the ₹0.17 a talk
   should fall on the server log over the next days — measure with `grep "\[ai\] gm-tell" ~/.pm2/logs/neuraledge-app-out*.log`.
   Monthly spend per account: NOT built as a screen (users do not pay per use; the ₹3/day cap in ai_spend stands); the log is the measure.
7. **Test**: 40 sentences for the live test are in docs/FINAL-TEST.md under "AI Manager, 29 Dec"; run them in @Next_Level after the
   deploy (the owner's Chrome), write PASS/FAIL per group.
Left for the owner: nothing to buy. After the deploy: open /poster/manager/setup → "इसकी आवाज़", hear both; talk: "मैं नया हूँ",
"बिल कैसे बनाऊँ", "IndiaMART पर listing बदल दो" (browser off → the turn-on reply).

## 29 Dec 2026 (afternoon): the three left-overs live (da742747, 13:35 IST) + the Set-up page in the order a shop really sets up
- Left-overs: jingle job in bridge/media-worker.mjs (my hunks only), coupon + delivery lines on the online cart payment (shop-pay.ts ruleLines), Shubhora-Setup-1.0.0.exe on the server's public/downloads/ and on /pc (details in the midday and night blocks).
- **Set-up page** (owner's review, 29 Dec): lib/setup-all.ts now has EIGHT numbered groups, each with the order of its lines (`SETUP_GROUPS[].keys`): 1 Who you are (business, logo, login mobile) · 2 How customers reach you (WhatsApp, who answers, AI training, products, hours) · 3 Website and card (website, address, UPI/social links, booking, SEO) · 4 Bills and payment (bill, online payment, items, monthly bills) · 5 Marketing (Google, Facebook, Instagram, daily posts, ads, automations, poster profiles) · 6 Team and AI Manager (staff, manager, its number, phone AI) · 7 CRM advanced (sources, integrations, follow-ups, list, orders, jewellery, rate) · 8 This phone and account. The ten counted lines (STEP) follow the same order: business, mobile, WhatsApp, who, training, hours, website, bills, Google, posts. A Def no longer carries group/step; a line in no group throws at load. Each heading shows "N of M done".
- **The way on** (components/poster/setup-next-bar.tsx, mounted in app/poster/layout.tsx): a Set-up line remembers itself (sessionStorage `setup-from`, 2 h); on the screen it opened a bar above the tabs says "Set-up" (back) and "Next: <first line still open after this one>"; Next remembers the next line, so the bar walks the whole page; X or the Set-up page ends it. It does not know whether the owner saved: it only offers the way. Tests: setup-all 12 pass (order test rewritten), local-reset 7 pass.

## 29 Dec 2026 (midday): the twelfth bundle — six "bills" rows of the comparison, one add-on each. LIVE since 29 Dec 2026, 12:38 IST (4f965b42: server = commit, compared 114, every site 200, the new pages 200, both WhatsApp numbers connected, the udhaar cron line in /etc/cron.d)
- **Migration 0153_ahead.sql RUN on the live database 29 Dec ~12:55 IST:** ms_bills.accepted (the e-sign of an accepted estimate), ms_udhaar (per-customer collection day, tone, auto-reminder switch, promise), booking_waits (waitlist of a full slot). Service role only; the owner reads their own waits. Every route is graceful without it.
- **Ledger:** a customer's statement as PDF (lib/ledger-pdf.ts, ledger-server.ts statementPdf / sendStatement; api/mobile/ledger `?f=pdf` and `{action:"send"}`) — download, or one tap to WhatsApp (Cloud API document, else the bridge, else a wa.me link). **Barcode label sheets** in 6 sizes (lib/label-sheet.ts; labels page: size, start sticker, price / MRP / code / shop toggles kept in localStorage ms.labels).
- **Udhaar:** "Collect today" screen /poster/mobile/collect (lib/udhaar.ts, udhaar-server.ts; api/mobile/collect): who to collect from today (promise date, then the customer's day, then the due date, then a 30-day balance not reminded in 7 days), one-tap WhatsApp reminder with the payment link, the owner's push at the shop's hour (Settings → Udhaar → collect hour, 0 = off, DEFAULT OFF). Per-customer auto-reminder (every N days, at most 3, DEFAULT OFF) through the new hourly cron api/cron/udhaar (scripts/udhaar.sh, deploy.sh `job udhaar '2 * * * *'`, watchman). Points taken by themselves at billing (Settings → Points → auto, DEFAULT OFF; mobile.ts autoPoints).
- **Online payment on a bill:** recurring bills get a due date and send themselves with the payment link (crm.msRecurSend, recurring page checkbox, DEFAULT OFF); a payment link may be part-paid (mobileSetup.payPart, online-pay card checkbox, DEFAULT OFF; createBillLink accept_partial, settleBillLink writes only the new part; notePayment gets one row per part).
- **Offline bills:** a server 5xx is queued like no network; the OfflineBar also on the bills list; tests src/lib/mobile-offline.test.mjs.
- **Booking:** "Add to Google Calendar" and .ics in the confirmation (lib/booking-calendar.ts); waitlist when the slot is taken (book-time.tsx → booking_waits, owner alert); a cancelled booking tells the waiters (bookings-server.ts tellWaiters).
- **Estimate:** online acceptance signed with name, time and IP (components/mobile/accept-estimate.tsx, lib/estimate-sign.ts → ms_bills.accepted; a line on the estimate page and in the bill notes).
- **Checks:** on the joined tree types 0, lint 0 errors; whole test set 2,200 pass (729 + 708 + 763) after one fix: recurring bills keep SENDING by default as before (the agent had made the new switch off; the checkbox now turns it off). **NOT tested:** a real WhatsApp send, Razorpay partial payment, the Chromium PDF and its upload, the cron on the server, every new screen in a browser.
- Skipped on purpose: multi-firm (one login already has several businesses through the join code and `?as=`).

## 29 Dec 2026 (night): twelve features in one bundle — "ahead in every row" (owner: "हाँ बनाओ … सुबह तक सारा काम लाइव एंड टेस्टेड")
- **LIVE since 29 Dec 2026, 12:03 IST (0580109f; the owner's night order was the go-ahead): deploy of 4 minutes, server = commit (compared 114, different 0), every site 200, the nine new pages 200, both WhatsApp numbers reconnected (customer care still enabled:false), the speed-to-lead cron line in /etc/cron.d.** Built by eleven agents in their own worktrees (branches worktree-agent-*), joined into this branch on the morning of 29 Dec (merges 5d6498fa … 27c057f9, then the type fixes of the joined tree). Migrations **0147, 0149, 0150, 0151, 0152, 0154, 0155, 0156, 0157 RUN on the live database 29 Dec ~06:50 IST** (one editor run; the nine tables and nine columns checked after). 0148 and 0153 do not exist (0148 not needed: the catalogue lives in owner_prefs; 0153 reserved for the bills add-ons below). On the joined tree: types 0, lint 0 errors; tests 2,176 pass (744 + 700 + 732), three groups green. Everything that sends, charges or needs an outside account is **OFF** until the shop switches it on.
- **Live window of the AI Manager** (lib/live-browser.ts, components/poster/manager-browser.tsx, api/manager/browser, migration 0156): the AI works on another website through a cloud browser (Browser Use Cloud API v2) and the owner watches in the popup; passwords, OTP and payments the owner types themselves. Needs the server env `BROWSER_USE_API_KEY` AND the shop switch (AI Manager → Setup → Live browser). 20 min a job, 10 jobs a day, one at a time; bank and password sites refused. The provider was never called for real.
- **PC app** (manifest display_override, shortcuts, csv file handler, web+shubhora protocol → /open; components/pc/titlebar.tsx, shortcuts.tsx Ctrl+N / Ctrl+P / F2 / Ctrl+S, pc-install.tsx; /pc page; lib/print-page.ts @page sizes). desktop/ holds the Electron source; **Shubhora-Setup-1.0.0.exe built 29 Dec 2026** (Windows node in desktop/, `npm run dist:win`; electron-builder's winCodeSign archive holds two Mac symlinks that Windows refuses without Developer Mode — extract it by hand with 7za `-x!darwin` into `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`, then build), 82 MB, not signed (SmartScreen "unknown publisher" → More info → Run anyway), NOT in git: uploaded by scp to the server's public/downloads/ (deploy.sh does not delete it), linked from /pc. The .dmg needs a Mac.
- **WhatsApp catalogue + payment** (lib/wa-catalogue.ts, bridge/catalogue-text.mjs, api/wa-catalogue, api/crm/catalogue): list / button replies and orders on the official number, [[CATALOGUE]] tool block of the AI, cart key wa:, the customer hears "paid" in WhatsApp (shop-pay-server tellPaid). Switch: owner_prefs.crm.waCatalogue (WhatsApp page and CRM 🛍 button). OFF per shop.
- **Payment sound + loan readiness** (migration 0152 payment_events; lib/payment-sound.ts, payment-note.ts notePayment() called from every paid path, loan-ready*.ts; pages /poster/mobile/sound, /poster/mobile/loan; PaySpeaker in poster/layout.tsx; Home line "आज आया"). Sound OFF per phone, push ON for the owner. No lending: a readiness report only.
- **Phone AI** (migration 0157 phone_ai_settings + crm_calls transcript/summary/purpose/attempt; lib/phone-ai.ts Twilio TwiML + Exotel, HMAC check; api/phone/ai/twilio, /exotel; api/crm/phone-ai; pages /poster/crm/phone-ai, /poster/crm/leaderboard + lib/staff-board.ts). The shop adds ITS OWN number and provider keys (sealed); Shubhora pays nothing. OFF per shop; hours 9–21 IST; ≤ 3 tries a purpose.
- **E-invoice + e-way bill through a GSP** (migration 0149; lib/einvoice.ts, eway.ts, einvoice-server.ts; gst-provider.ts EinvProvider nic; api/mobile/gst/einvoice; page /poster/mobile/gst/gsp; bill page buttons). OFF until the shop's GSP credentials (owner_prefs.crm.msGsp, sealed); sandbox by default; the files of 0143 work as before.
- **12 languages** (lib/langs.ts detectLang + dictionary, langs-messages.ts, text-translate-server.ts + migration 0150): Card.customerLang pin in AI setup; card-view picker + cookie ne-card-lang; bills (billMessage, /mb receipt), follow-up steps, booking and enquiry confirmations, api/crm/lead codes; the danda (।) bug of three detectors fixed. Not covered: udhaar reminders, jewellery texts, /f forms, the order cart, leads.lang from a WhatsApp script.
- **CRM / WhatsApp / leads / ads / staff add-ons** (migration 0154): wa-segment.ts, wa-template-library.ts (12 templates), broadcast report + retry, wa-csat.ts (one-tap rating after a human closes a chat), crm-ahead.ts (3-month forecast), speed-to-lead push (cron `crm-daily?job=speed` every 10 min — deploy.sh cron line + scripts/crm-daily.sh), lead-first-reply.ts (first answer from the official number), ads-ab.ts (poster B, the loser paused), staff-limits.ts, api/staff/attendance (tap in / out), evening staff summary. All OFF per shop.
- **Posters / reels / Google / web add-ons** (migration 0155): poster-sizes.ts (one poster → story / status / cover / A4 / card back), media/captions.ts (SRT / VTT + 3 hook lines), google-insights.ts in the weekly report, hashtags.ts, cart-rules.ts (coupons + delivery charge; shown in the cart and the WhatsApp order; online payment too since the 29 Dec afternoon bundle: the cart sends the code that worked, startPayment reads cards.cart_rules again and adds a coupon line (below zero) and a delivery line to the order, so the Razorpay page, the receipt and the owner's WhatsApp carry them (shop-pay.ts ruleLines)), biz-sla.ts, books-checklist.ts (CA page tab).
- **Stickers + jingle** (migration 0151): lib/stickers.ts + stickers-render.ts (WebP 512), jingle*.ts (10 credits), bridge/jingle-job.mjs; pages /poster/stickers, /poster/jingle; sticker in the CRM chat and on the official number. bridge/media-worker.mjs wired on 29 Dec afternoon (import runJingleJob; `kind=in.(reel,ad,explainer,jingle)` in the three queries; the jingle branch before the explainer branch) — only those hunks were committed, the other session's `.env` reader lines stayed uncommitted.
- **Batch + expiry** (migration 0147; mobile.ts fefoOrder / pickBatches / expiryBuckets, mobile-server.ts batchReady / trueLines / moveStock; items page switch + Expiry view; bill page batch select; purchase page; Home line; receipt "Batch · Exp"). Per item (track_batch); an item without batches counts exactly as before.
- **Not in this bundle:** the twelfth agent (udhaar collection list + reminders, ledger statement PDF, barcode label sheets, estimate e-sign, booking .ics, recurring bills; migration 0153) stopped at the usage limit with 53 uncommitted files in .claude/worktrees/agent-abc2383eb44214808 — resume it, then merge as a second bundle. The iPhone app and the talking face stay as before.
- **What needs the owner:** a Browser Use account + `BROWSER_USE_API_KEY` on the server; for a shop that wants phone AI, its Twilio / Exotel account; a GSP account for direct e-invoicing; and the real tests of docs/FINAL-TEST.md (nothing above was tried with a real customer, a real provider or a real payment).

## 28 Dec 2026 (night): "Books for your CA" LIVE (owner: "हाँ, जोड़ दो")
- **State.** Live since 28 Dec 2026, 23:34 IST (54b87f7d; the branch claude/ca-books-08530f joined as b2927dc0). Migration 0144 is on the live database since 21:37 IST the same day: 17 new tables, row security on for each, nothing open to the public or to a login, the service key may write; no other table was touched (106 rules and 42 triggers as before). What it does, how the figures are made, what was tested and what not: **docs/ca-books.md**.
- **Where:** Bills & accounts → "Books for your CA" (`/poster/mobile/books`); "Find anything" knows it. For everybody who has Bills & accounts; nothing is sent, filed or charged. Until somebody locks a month, bills, purchases, expenses, repair jobs and salaries work as they did.
- **First steps of a shop:** Settings of the books → first day, kind of business, cash and bank balance of that day. Then the statement of the bank (Excel or CSV) under Bank, and "To put right" on the Overview.
- **Still to be tried with a real shop:** a real bank's statement file, a CA's own login, the files in a real Tally, a TDS file in the department's checking program. The owner's CA should look at it once for half an hour. **To be answered by the owner once:** where the server and its nightly copy stand (city, in India?), see the end of docs/ca-books.md.
- **LIVE since 29 Dec 2026, 01:27 IST (3c932ee7, code 8e651317; the owner's word, deploy of 2 minutes, every WhatsApp worker started again and reconnected): 8e651317** = 9ad6b51b + the second reading of the worker and follow-up (2b533db3: a waiting message is not answered twice; a never-seen number waits until the personal numbers and the team are read; strict reading of the name, phone and card link in a follow-up step) + the old phone of a cancelled bill (e32842ed, lib/mobile-exchange.ts). On the joined tree types 0, lint 0, 1,964 tests pass (605+667+692), all three groups green. Earlier: 9ad6b51b = the linked number's worker and the rest of the CRM's follow-up (cc393de2, the two bullets below). Types, lint and the two test files pass; run beside the whole set with three files at a time, its timing tests (3-second waits in the real worker) and one of manager.test.mjs fail under load and pass alone. The deploy restarts every WhatsApp worker (a bridge file changed). The automatic check of this session refused the deploy without the owner's own yes.
- **The first whole deploy with the new deploy.sh** (built in `~/wellwa-release`, `COMMITTED=1`): 2 minutes from start to "deployed", the other sessions' unfinished files stayed out and untouched.
- **One payment is written once, and two payments are two** (`src/lib/books-money.ts`, 7dd5a442). Every tap has a name (`client_id`): papers and entries carry it, a payment on a bill has it as `key`. The same tap again, because its answer was lost on a weak network or only half of it was written, finds what stands there already and writes only the rest; before, the split over the open bills was worked out anew and the next purchase was paid too. After a success a form that stays open takes a NEW name: the second payment to a supplier (first cash, then UPI) went out under the old one and was lost while the screen said "Paid and written." The older pages have the same now: money on a bill and an advance on a repair job (`key`, `paidBefore()` in `src/lib/jewellery.ts`), money noted on a purchase (`had` = what the screen showed as paid). **A new form that takes money needs both.** The jewellery pages still write such a payment twice (`/api/jewellery/...`, seen, not changed).
- **Read a second time by two who had not written it** (28 Dec, evening and night; each fault first shown by a test that fails on the code before, and most of them would have cost a shop money or a wrong paper). *Bank* (210a2dbe): what counts as the bank's own charge, a loan's interest once a month, dates that Excel turned round, a payment whose books could not be read. *Books and balance sheet* (54b87f7d): a locked month keeps the worth of its goods and what each salary took of an advance; accounts made by hand in Capital or Reserves stand in the balance sheet, and should the two sides ever differ it is said on a line of its own instead of being rounded away; the EMIs that the bank takes know of a part paid early, a loan has a last day; a purchase written after its month was locked counts on the day it was written. *Income tax* (52f38ee6): what was not allowed in one year is not added a second time in the next and comes off when it is paid; cash sales written by hand count as cash; tax from 2025-26 on only; the last day of the return goes by the audit; interest for a late return runs until it is given; under the presumptive scheme no earlier loss comes off. The company's papers were read a second time for their dates only.
- **In the same deploy:** the details of a business can no longer be wiped by saving one of them (e7f07849, below), the AI on the official WhatsApp number stays out of a chat whose marks cannot be read (2487122e, joined as 87621fe1, below), the follow-ups of the CRM neither end nor go out while the database gives no answer (4573642d, below), removing a person in Orders → Staff and own fields of a customer (27df8189, e75fa75c), the name and the whole text of a website order in the CRM (da031847).

## 28 Dec 2026 (evening): "Pay online" in the cart of a customer's website. LIVE, OFF FOR EVERYBODY
- **State.** Live since 28 Dec 2026, 20:19 IST (54f56fa6; the branch joined as 1a8f13f3). Migration 0146 is on the live database since 19:35 IST the same day: 72 cards, none switched on. No website has the order cart on and no shop has Razorpay keys that evening, so every website draws what it drew before. No new setting on the server, no new cron line. Still to be seen: one real payment on a website of the owner's with their own Razorpay (see "Not tested"); the owner said "later" to test payments, so it waits for their word.
- **Looked at on the live site, 20:20 to 20:30 IST.** Server and commit are the same (110 files), all customer sites 200, every script file of the version before still answers. A proper cart sent to three websites and to one that does not exist: "off", in Hindi and English, nothing made; from another website 403; an unknown order 404, for the receipt too. Signed in as an owner: the settings page opens at the box "Online payment", monthly bills, CRM and its settings open; nothing was saved.
- **The visitor** finds a second button in the order sheet, "Pay ₹1,159 online", under "Send order on WhatsApp", which stays. A mobile number is needed for it. They pay on Razorpay's own page (open for 30 minutes) and come back to a receipt (`/wo/<id>?t=<token>`: no login, not in Google, in the language of the order, opens again at any time). On the website the cart is empty then and a small line says "₹1,159 paid · Receipt". Back without paying, page too old, price changed meanwhile, sold out, Razorpay silent: plain words in Hindi or English that say what to do next, and "do not pay again" whenever nobody can say yet whether money has gone.
- **The shop** gets one row in the CRM as with every website order, marked `paid-online`; its text begins "PAID ONLINE ₹… · W-XXXXXX · Razorpay pay_…", then name, address and note, then the things. That row has room for 2,000 letters and the customer's next order goes on top of it, and the CRM's chat shows its text only for a customer without WhatsApp messages. So the whole order also stands as a line of its own in the customer's **Activity** (`lead_events`, kind `order`, with the order's own id: written once, never written over), and the push opens the customer there (`/poster/crm?tag=order&lead=<id>&v=activity`). A later order that is only sent over WhatsApp takes the mark `paid-online` off the row again (the mark is about the last order); the line in the Activity stays. The money goes into the shop's own Razorpay account, never through ours.
- **Set up in one place:** Bills & accounts → Settings → Online payment (`/poster/mobile/settings#online-pay`). The keys the bills use serve here too; under them stands one switch for each website, which says what is missing (WhatsApp number, Premium design, products without a price) and switches the order cart on with it. Links lead there from Editor → Settings → Website modules → Order cart, "Find anything", the set-up list and the AI Manager's file (its line "Online payment on the website" is ticked now only when the switch is on; the keys alone are for bills). Removing the keys closes the open payment pages and takes the button off every website.
- **The amount is the server's.** The browser sends names and quantities, and the price it shows only so that a change is noticed: then the new total is shown and Pay is pressed again. `priceCart()` in `src/lib/shop-pay.ts` reads the prices from the shop's products by the same steps the page is drawn with. Not payable: a thing without a number as its price, sold out (in its words on the website, or finished in the bill book of a shop that counts), no longer on the website, less than ₹1 in all.
- **Once only.** `shop_orders` holds the locks: one open order for a cart, one row for a payment page, one for a payment. An older page of the same cart is asked about and closed before a new one is made; when Razorpay does not answer, no new one is made. The same things from the same number within three hours need a second yes. "Paid" is a change of state that one caller wins (the visitor's return, a second report, the minute job), so there is one row and one push however often it is told. What the return address says is never believed, Razorpay is asked. Should one cart be paid twice all the same, the shop reads it in the row; no money is sent back by itself. Whether it is paid is decided by the money on the page (`amount_paid`), not by the word beside it. "No answer" of the database is never "no such order": the route says 503, the cart keeps its key and asks again, the receipt says "does not open just now, do not pay again" and goes on asking, and whoever has been on a payment page of this cart never reads "nothing was paid" while nobody can say.
- **Known and left:** whoever knows a customer's number and the very same cart can, within three hours, close that customer's open payment page (they are told so and press Pay again) and learn that these things have been paid for. Closing only one's own pages would end that, and would let one person pay in two windows.
- **A phone closed right after paying** is found by the minute job (`ordersDue()` in `/api/cron/reminders`): every 2 minutes at first, then every 5 while the page is open, and 2 minutes, 30 minutes and 12 hours after its end. Its clock is in memory: a minute with nothing to look at asks the database nothing (once an hour it looks all the same). It does not wait for the reminders of the same minute, and every push now has an end (`timeout` in `src/lib/notify.ts`): by itself web-push waits for ever, and one phone company that never answers would have stopped this job until the next restart.
- **Names on Razorpay's page.** Razorpay's list of customers refuses names with vowel signs (nearly every name in Hindi) and names under three letters; whether its payment pages do is written nowhere. So a visitor's name goes along only when it is plain (the order and the receipt keep it as typed), picture signs are left out, and a page that is refused as written is asked for once more with only the order's code; the log says why ("refused as written"). The page of a bill (`createBillLink`) gets the same second try without the customer: until now a bill for "रवि कुमार" might not have opened it.
- **For whoever changes it:** `card.site.cartPay` comes only from the column `cards.cart_pay` (`src/lib/supabase/public.ts`; a trigger keeps a login from writing it), never from the card's JSON. `cart-pay.tsx` is loaded only where it is on. An order's `link_url` is emptied when its page is closed for certain: then nobody is told to "look in your Razorpay" for nothing. The shop's own Privacy, Terms and Refund pages (`src/lib/site-legal.ts`) say how such money goes, only where the switch is on.
- **Tested on 28 Dec** (a copy of the app on this computer, also as a full build; the stand-in database is a real Postgres with all our migrations; the stand-in Razorpay lives on this computer; nothing went out): the right amount; a price and a total changed in the browser; sold out, no price, gone; a payment reported ten times at once; the phone closed after paying; a restart in between, and a database or a Razorpay that gives no answer; a wrong signature and the page of another order; double tap, two windows, a changed cart, the same things again; a late payment; keys changed, refused, removed; test keys; the switch off, the column or the table missing. `src/lib/shop-pay.test.mjs` and `src/lib/shop-pay-server.test.mjs` (through the real routes). Old and new cart side by side with the switch off: 56 comparisons, none different; the policy pages of shops without it: 4,608, none different. Looked at on a phone's size in Hindi and English (sheet, messages, receipt, settings, editor, CRM) and once on a computer's. A second pair of eyes read the code afterwards: four of its five findings were real and are repaired, each with a test that fails on the code before (no answer of the database right after paying, the shop's lasting copy of an order, a push that never answers, money on a page that is called cancelled); the fifth is "Known and left". What the cart does while the database is silent was watched in the browser too. Types and lint clean, all test files of the project pass (193 files, 1,571 tests).
- **NOT tested:** a real Razorpay account (live or test keys), a real phone with a UPI app, a real push, a real order on the live database, a customer's own domain in a real browser (its address was only sent along to the route). Two things Razorpay's own pages do not say, to look at with the first real payment: whether a payment link's money is "captured" by itself also when the shop's account is set to capture by hand, and whether a payment that the bank lets through after the page was cancelled shows in the link's `amount_paid` (we look three times, up to 12 hours later).
- **Left out on purpose:** a delivery charge, a bill or stock from the order, sending money back (by hand in Razorpay), a look at the shop's plan at the moment of paying (as with the bills), the button in the editor's preview.
- **The build looked through the whole project folder** (28 Dec, evening: 7.0 GB of WSL's 7.6 GB, compile 11 minutes on /mnt/c, five warnings about `src/lib/last-good.ts`; it also read the other sessions' worktrees). The folder that file opens lies outside the app, so its lines now say `turbopackIgnore`. Tried in a copy on WSL's own disk: no warning, 3.6 GB, compile 55 seconds, the whole build 3.6 minutes. Live since 28 Dec, 23:34 IST; nothing changes for anybody.
- **deploy.sh builds in a copy on WSL's own disk now** (28 Dec, evening; `~/wellwa-release`, made by `scripts/bench/mirror.sh`, used by nothing else). Copy, gallery check and build together took 165 seconds, before it 15 to 40 minutes. The two uploads take the same copy, so what another window changes in the project during a deploy waits for the next one. **`COMMITTED=1 bash deploy.sh` puts only live what is committed:** files somebody is still working on stay out, and nobody has to put them aside for the deploy any more. It stops by itself when `.env.local` is not in the folder, when another deploy runs, and when the address of the database is not in the finished build. Tried: the copy is the commit file for file (5,204), the same files would go up as before (without the other window's unfinished ones), the build has the same 655 routes, 209 ready pages, 403 script files as the live one. The first whole deploy with it: 28 Dec, 23:34 IST, 2 minutes.
- **What a shop sets is saved in one way now** (`src/lib/shop-settings.ts`, tested in `shop-settings.test.mjs`; live since 20:19 IST). Bill settings, GST name and address, staff rights, monthly bills, the Razorpay keys, personal numbers, "stop all" and the CRM's settings stand in ONE field, `owner_prefs.crm`; eleven places wrote the whole of it back, and six of them took "no answer" of the database for "nothing is set": the write after it threw everything else away. `readCrm(ownerId)` answers null when nobody answered; `changeCrm(ownerId, change)` changes one part, one save after the other for a shop, and writes nothing when the read failed. **A new saver belongs into `changeCrm()`** (a test looks for others). With it: `msSetup`, `jwSetup` and `jobSetup` never give the empty settings for "no answer" (a bill of that minute had no GST and another number): the last known ones, else an error, and the screens say "Your settings could not be read just now"; a customer's page (`/mb`, `/jb` …) shows "try again" then. A **personal number** taken out while the list could not be read was saved alone, and the AI wrote to all the others again. A **monthly bill** goes out only after its next day is saved, so never twice. Money paid on a bill is written down also when the settings cannot be read.
- **A second pair of eyes on it** (joined into the main branch as 27df8189; live since 28 Dec, 23:34 IST). On the code before, a silent read wiped all other settings in all six places; with a database that answers, the six savers and the ten routes in front of them write what they wrote before, letter for letter. Two callers still said "done" when nothing was saved; both are repaired, with a test beside the route: **removing a person** in Orders → Staff (the login was gone, the name stayed in the steps; now the steps first, then the list, the rights last: whoever could not be removed is still there for another try, with the rights they had) and a business's **own fields on a customer**. Somebody added whose rights could not be saved stands open in the list at once, with what was picked. What did not work is said beside the buttons of the open person (on a phone nobody saw it above the list), and Setup & flow shows the message instead of our default steps. Both screens were watched in the browser with a stand-in database that refuses.
- **The details of a business are saved in one way too** (`src/lib/card-inputs.ts`, tested in `card-inputs.test.mjs`; joined as fe1d6d1f, live since 28 Dec, 23:34 IST). Hours, areas, UPI, offer, photos, banner, social links and the rest stand in ONE field, `card_facts` of the main poster profile. A read that was refused (503, 402, 429) was asked once more WITHOUT them, they counted as empty, and saving one detail wiped all the others while the screen said "saved". `loadSavedFacts`, `loadCardInputs` and `loadProducts` answer null now when nobody answered; the second read comes only for "column does not exist" (0050 not run). **A new saver belongs into `changeFacts(userId, change)`**: it reads right before it writes, one save after the other for an account, and writes nothing when the read failed. The form, the website's photos, the AI banner, the build, the brand screen, the set-up by talking, the UPI typed in the bill settings and a fresh start go through it. Found with it: (1) a build or an AI banner wrote back what it had read at its start, over everything typed meanwhile; now only what it made itself goes in. (2) The brand screen shows 12 photos of up to 300, and each Save there threw the photos after them out of the details (not off the website); now only what is taken off or added there changes. Photos lost that way before do not come back by themselves. (3) "No answer" was "no profile yet": the set-up made a second profile, the new one became the main one, and the details on the first were gone from every screen; `GET /api/poster/profiles` says 503 now, and the screens offer another try. (4) A build that could not read the products put every typed one in a second time; it stops now before it makes anything. (5) A photo taken off, changed or added on the website while the details cannot be read is refused before anything is written: on the website only, the next build would have brought the old one back, or thrown the new one out. With a database that answers, 96 requests through old and new code leave the same behind, letter for letter.
- **On the official WhatsApp number, "no answer" of the database is not "no marks" any more** (`src/lib/wa-cloud.ts`, tested through the real webhook in `wa-cloud.test.mjs`; live since 28 Dec, 23:34 IST). A customer's marks (`leads.tags`: `ai-off` = the owner answers this chat, `not-interested`, the shop's own) were read once, and a refused read counted as "none". So the AI answered in a chat the owner had taken over, and a form, an order or a hand-over of that moment wrote over all the marks: only the new one was left, `ai-off` was gone, and the AI went on in that chat. Now it is asked once more after 2.5 seconds (`twice()`, `marksOf()`); still no answer = **nothing automatic goes out in that chat, and no mark is written**; an order or a form keeps its name, text and amount. The same when the last messages cannot be read (the owner may just have written) and when the customer's message could not be saved. An order of the AI reads the marks again right before it writes: whoever takes the chat over while the AI is writing keeps it. STOP is tried twice, and we say "no more messages" only when it is kept. With a database that answers, 379 talks through old and new code send, ask and write the same, letter for letter (one more read for each order the AI writes down).
- **The linked number's worker: "no answer" of the database is not "no marks" there either** (`bridge/index.mjs`, tested with the real worker in `bridge/worker.test.mjs`; live since 29 Dec 2026, 01:27 IST (8e651317), which starts every worker again because a bridge file changed). The worker keeps a customer's marks in its memory, and that memory is empty after every start (a deploy, a crash, the server's own restart) and for a chat it has not looked at yet. A read without an answer then counted as "no marks": the AI answered in a chat the owner had taken over (`ai-off`), wrote to somebody marked "not interested" or "personal", to the owner's personal numbers and to the owner's own number (those two lists were empty until they had been read once), sent its own follow-up into such a chat, and took a "Stop all automatic sending" it could not read for "off". Now `leadFlags()` answers null when nobody knows (`rowsOf()`: null = no answer; a table or column that is not there IS an answer: none). The AI then stands aside as if the owner were in the chat: the message is kept as a lead and waits (`letWait`, `takeUpWaiting`), the CRM is asked again after 3 seconds and then every minute, for 2 hours at most, and the usual path answers as soon as the CRM says whose chat it is; what came meanwhile is written into the CRM then. What was read last still counts: a stop always, "no stop" for a day and only while nobody of the shop has written in the chat since. Somebody's very first message (no trace of an earlier chat, `people.seen`) is answered at once as before, since nobody can have marked a chat that never was; only right after a start, as long as the personal numbers and the team have not been read once, it waits too (it may be one of the owner's own people). The worker's follow-up and the "nobody answered" alert neither go out nor end on "not known". **A chat handed over to the people** ("talk to a person", or the AI did not know) while the CRM could not take the mark stays theirs all the same (`handOvers`), and the mark is written again every minute, up to 2 hours; before, the mark was lost without a word and the AI answered the next message. The note "the AI stepped aside" is written only when the mark is. With a database that answers, 34 steps of talk through the old and the new worker send and write the same, letter for letter (53 writes, the same questions to the database). A second pair of eyes read it afterwards (its repairs are a commit of their own on top of 9ad6b51b); each with a test that fails before: a message that waited is not answered a second time after a newer one of the same chat was answered (the CRM still gets it), and the never-seen number right after a start. Not tried: a real WhatsApp, the real AI, the real database, many chats at once after a long silence (ten are taken up a minute).
- **The CRM's follow-up: the rest of what ended or went out without an answer** (`src/lib/crm-followup-server.ts`, on top of 4573642d; ten more tests through the cron itself and the route in `crm-followup-server.test.mjs`, nine of them fail on the code before; live since 29 Dec 2026, 01:27 IST (8e651317)). The rule stands in the file's first lines now: what could not be read is not known; nothing is started, sent or ended on it, and the next run (15 minutes) looks again. (1) **The WhatsApp service gave no answer** (it starts again at every deploy; busy; no room for a worker): that counted as "its AI follows up whoever writes in", and one run in such a minute ended every follow-up of people who had written in, for good, as `bridge_ai`; the others counted a failed send. Now `bridgeFollows()` says null and the shop waits as it is (`held` in the cron's answer); a STOP is still written. An answer of the service, also "no number is linked" (409), is read as before. (2) The same end came when **the plan or the official number** could not be read ("no plan" and "no official number" both mean "the linked number's AI has them"); and with two lines and a silent service a step went out over the official number to people whom the linked number's AI already follows. `contextOf()` answers null now when the card, the sales team, the official number, the plan, the owner's own word (the switch, the personal numbers) or, with two lines, the service could not be read; `planEndOf()` in `crm-server.ts` is the plan's rule on a row that was read. (3) **A card that could not be read** sent the default words in Hindi to an English shop's customers, and a sales CRM the shop's words. (4) **"Stop all automatic sending" and the personal numbers** that could not be read counted as "off" and "nobody": the step went out. (5) **A STOP that could not be written on the customer**: the follow-up ended first, and a row that has ended is never looked at again, so the STOP was lost for good while the notes said "automatic messages are off"; wishes and offers still went. Now the STOP is written first, the note only when it is kept, and the row waits until it is. (6) **The line on the lead page** (`/api/crm/followup`): a follow-up that could not be read showed as "not started" with a Start button over one that was running, "Stop" looked done when nothing was stopped, and "Lead not found", "switched off" or "your WhatsApp AI already follows them" was said for "no answer". Now it answers 503 "try again in a minute", and the page keeps what it shows. (7) From the second reading: the name, the phone and the card's link that stand in the words are read strictly too; a line without them is left out, and an owner's step of one such line ended the follow-up as "no text". With a database and a service that answer, 61 pieces of work through old and new code answer, send, write and leave behind the same (175 writes); in three of them, a STOP, the same three writes come in the new order.
- **Seen on the way, not repaired (read in the code, not tried):** (1) A message on the official number that could not be saved at both tries is lost: Meta gets its 200 and does not send it again. (2) On the official number a menu that could not be read counts as "no menu" for a minute (`flowFor` in `wa-cloud.ts`). (3) "Not interested" after a call keeps only the first 12 marks of a customer (`api/crm/calls`). (4) In the worker: the owner's 15 minutes after writing in a chat, the messages that wait, and a hand-over whose mark is not written yet are in memory only, a restart loses them; a remembered "no stop" (up to a day) still lets the AI answer once when the owner only tapped "I answer myself", wrote nothing in the chat, and the database is silent at the customer's next message; the menu's "talk to a person" drops its own line of confirmation (the chat counts as the owner's before it is sent); a STOP in a chat marked `ai-off` is not written on the customer, and a STOP that cannot be written is tried once more after 10 seconds and then given up; an automatic Status post goes out right after a start while "Stop all automatic sending" cannot be read (`POST /status` with `auto`; what `social-autopost.mjs` does with a refusal has to be read first). (5) In the CRM's follow-up: with no number linked at all, follow-ups of people who wrote in still end as "your WhatsApp AI follows them" (the wrong reason; nothing could be sent anyway); a write that fails right after a send that worked leaves the row on its step, and the same step goes out again 20 minutes later; "Start" from a page that is not fresh sets a follow-up that is running back to its first step; with two lines, a last message that cannot be read sends over the linked number; the cron answers `ok: true` when the database gave no answer; a shop whose WhatsApp service is silent for hours waits without a reason on the lead page (before: "step skipped" in red), and with two lines it no longer sends over the official number meanwhile; a service that goes silent only at the moment of sending still counts a failed send. (6) Left from the second reading of the worker: a waiting message that is just being taken up while a newer one arrives can get two answers; writing the marks of handed-over chats again runs before the waiting messages and can hold them up for minutes while the database hangs; a hand-over whose customer is not in the CRM keeps the chat silent for 2 hours. (The names of website orders and the order's text in the CRM, named here before, are repaired: da031847.)
- **The income tax of the books, read a second time by somebody who had not written it** (`src/lib/books-income.ts`, `books-disallow.ts`, `books-year-facts.ts`, `books-blocks.ts`, `books-advance.ts`, `books-turnover.ts`; tested in `books-year.test.mjs`, `books-income.test.mjs`, `books-disallow.test.mjs`, `books-year-server.test.mjs`; live since 28 Dec 2026, 23:34 IST, 54b87f7d; a second small patch 52f38ee6: the comparison sheet of a year before 2025-26 no longer leads to Details). Repaired: cash for transport up to ₹35,000 a day to one person is let through for goods vehicles, and the sheet says so; PF / ESI and bills of micro and small suppliers of an earlier year were added back a second time in the next year: now once, in their own year, and they come off in the year they are paid (of PF / ESI only the shop's part); what was owed from before the books is only named; TDS paid in after the return's last day counts as not paid in, and its 30 % comes back in the year of the challan; a machine not used by 31 March does not wear down until its first use, and one bought just before the books began is a new one; the interest of a late return runs on what was missing on its last day until the return is given; no fee for a late return for those who need not give one; this year's loss from a house goes before earlier losses; partners' interest without a partner's name is not allowed, and the line says what to do; the minimum tax of a company just above a step grows by no more than the profit; sales written by hand with their money count as cash or bank; an LLP audited under its own Act has the audit's day for its return; "no audit" for a part year or a running year is a question, not an answer; Schedule AL is asked from ₹1 crore (it said ₹10 crore); years before 2025-26 keep their books and their comparison, but no income tax is worked out for them (the rates are not in the app). 24 new tests.d554

## 28 Dec 2026 (last round): small flaws that a look at every page showed
- **LIVE: a7e9132e (the part below) since 28 Dec 2026, 09:01 IST; 946a3851 + 20b38094 (whole words, plan button, directions) since 09:56 IST; 81f6d8b5 + 1e53b588 (offers, one phone with two logins) since 11:11; 97179920 (login key) since 11:39; 22905e7a (public links, logged-out bar, partner panel) since 12:12; 46eb9464 (words on an AI poster) since 12:54; 19998036 (festival days, "5 January" said in December) since 13:57; 8c425870 (door of the admin panel) since 14:43; 92863acc (the "Forgot password" mail, a copy of the database every night, fewer questions to the database) since 16:35; a2fbe678 (a customer's website stays open while the database gives no answer) since 17:16 IST.** All 257 public customer pages before and after: 216 the same, 31 only have commas in their prices, 10 changed as wanted (Wellwa's lost photos and details, one lost photo of @niteen). Then about 75 pages of the app at computer width signed in as @Next_Level (no text over the edge, no "undefined", no error) and all 83 pages of Shubhora's own website: every link opens.
- **Razorpay tells the app about every payment since 28 Dec 2026, 17:43 IST.** The webhook (`/api/billing/webhook`) had only the 10 subscription events; now it has all 21 of `WEBHOOK_EVENTS` (`src/lib/payment-rules.ts`), ticked in the owner's account on their word; address and secret were not touched. So a customer who pays and closes the phone gets the plan too. Read there the same evening: automatic capture is on (a payment the bank confirms later than 12 minutes is refunded at once); 21 payments this year, 4 captured, 17 given up by the customer (time over, cancelled, no money). Three of the four stand in the app; the fourth (Rs 5,000, 17 Oct) was a link made by hand in Razorpay (note `manual_link`), which the app ignores. Razorpay's calls in September and October were answered 200, so the secret fits. NOT seen yet: a real `payment.captured`. After the first payment look at the web log for `POST /api/billing/webhook`: 200 = good, 400 = the secret does not fit (Razorpay also writes to the alert e-mail). The smallest real test: a payment link of Rs 100 (the least the app takes) from Admin, Payments, for an own account; close the page before the UPI PIN is typed, then only the webhook can mark it paid.
- **A shortened line never stops in the middle of a word.** Google was told "… Dharuhera on Whats", the third column of a price list said "for everyday wat". One small file now: `src/lib/cut.ts` (`cut` = whole words and "…", `cutSentence` = whole sentences when they fill half of the room; "Rs. 500" is not the end of a sentence). Used by a product page's title and description (`productDescription` in `src/lib/seo.ts`: price and seller stand whole, the product's own words get the room that is left; without a price it says "Message …", not "Order from …"), the price list (`includesOf` in `src/lib/card-products.ts`), the line under the logo at the foot of the page, and what the AI writes for a new website. The price lists that already have a cut line are put right when the owner opens My products; a line the owner typed stays. Do not use `.slice(0, n)` for words a visitor reads.
- **AI Training, "Try your AI":** the round chat button lay under the app's own Help button on a phone and touched it on a computer. The button stands in the page now ("Talk to your AI here"): `CardChat` has an optional `launcher`. Without it (every website and card) nothing is different.
- **The connected Facebook page's picture** was torn on Social and Ads: Facebook's link to it ends after some weeks. `AccountPic` (`src/components/poster/social-connect.tsx`) shows the channel's own mark then. Use it wherever an account's picture is shown.
- **My products** writes ₹11,800 (it said ₹11800).
- **An account without a plan that opens a tool** (Bills & accounts, GST, stock, the small tools) read an English line, "… running Growth Plan. See More → Plan.", on a Hindi screen and had no button: the page looked for the words "running plan", which the server no longer said, and the menu has no "More". One component now for every page of these tools when its data does not come: `ErrNote` (`src/components/poster/err-note.tsx`), its words in `src/lib/err-words.ts` (plan → "See the plans", a module Shubhora switches on → My Shop, no internet → "Try again", no right → ask the owner). `src/lib/err-words.test.mjs` reads the server's own sentences from the files: change one there and the test tells you.
- **Directions to places that moved** ("More → Plan", "Customers → Today", "Leads → WhatsApp", "Website edit → Look", "Business info → Products", "Photo & banner") say today's names, in the app, in the reminders on WhatsApp and in the help pages. When a menu word changes, look for `→` in the texts.
- **"Send an offer to everyone" and the festival wishes said "sent" when WhatsApp was not linked.** The page's `linked` only meant "has a plan". Now the real connection is asked (`lineNow` in `src/lib/customer-send.ts`: on / off = scan again / down = reconnecting) before anything starts, and the box says why it cannot start, with a button (link WhatsApp, or the plans). Logged out on the way: it stops there, the place reached is kept, and the same words go on from there. Three refused tries no longer use up the day's three messages. The list goes from the oldest customer to the newest, so a new customer no longer moves everybody by one place (one person got the same offer twice, the new one never). The festival notice says "were not sent" and why. Tests: `customer-send.test.mjs` and `src/app/api/crm/customers/route.test.mjs` (the real routes against a stand-in database and WhatsApp). Next festival in the list: 1 January.
- **Plan names that are not sold any more** ("Personal / Business plan", "Pro plan") are out of the messages a customer can read; the CRM's chat showed the bare word "plan_expired".
- **One phone, two logins** (a shared phone, a partner who signs people up, "Open app as" of the admin): another business's half-made ad (a scooter) stood in Wellwa's Ads page. The same held for a half-made reel or video, the logo and name on a video, the Google review link, calls to fill in, held bills and a stock count; and a bill made without internet went up from whichever login was there, into that business's books. What is kept on a phone is one of three kinds now (`src/lib/local-reset.ts`, read its head): dropped when another login comes in; kept for each login or shop under its own name (`ownKey(…)`, `shopKey(…)`: the first login finds its work again); or written with the id from the start. A waiting bill says who made it and for which shop (`src/lib/mobile-offline.ts`), only that login or that shop sends it, and "Send now" asks again for a bill the server had refused (it did nothing). **A new `localStorage` key must be put into one of these lists:** `src/lib/local-reset.test.mjs` reads the whole app and fails otherwise.
- **A wrong Hindi word on an AI poster.** The image model paints the headline too, and on 28 Dec Wellwa's poster said "प्यूरीफ़ूाठयर" for "प्यूरीफ़ायर" (all 88 AI posters on the server were looked at by eye: 2 wrong headlines, this one and "आओ" for "आरओ" of 20 Dec; every second line was right). `bridge/poster-words.mjs` now: the small model SPELLS the headline sign by sign (["म","ि","ठ","ई"]) and our own code puts it together and compares, because a model that only reads writes the word it expects; beside that the headline is laid next to the same words set by our own font. When one of the two finds a mistake the stronger model spells it too, and a picture is refused only when two looks agree, because a refused picture (about ₹6) is paid for again. The second try is told which word came out wrong; two wrong tries = the Colourful design, as before. Measured on the server on 28 Dec: of the 88 kept posters both wrong ones are found; in the last run one right one was refused ("रुकता": both models wrote रू), and रु / रू is no difference since then (the first version refused two right ones, a second one two others: even the stronger model misreads a right word now and then, so one spelling alone never decides); of 16 trial posters with one letter painted wrongly by our own code 14 are found (reading: 12), missed are a doubled ा (चााय) and हफ़ता for हफ़्ता. About a quarter of the posters need the stronger model: some 20 paise a poster, from January some 40. `node bridge/poster-engine.mjs --words [files]` on the server looks at kept AI posters again (draws nothing, some paise each; the key is only on the server). A script our own font does not have (Gujarati, Tamil …) is only read. After "AI से बदलें" nothing is checked: the owner sees that picture before keeping it.
- **A login's key grows with what the account keeps on its login.** The owner's CRM said "Could not save" (28 Dec, 11:13 IST) and every other route "Please log in" while they WERE logged in: `userFromRequest` refused a key of more than 4,096 characters, and the key carries `user_metadata` (name, home shortcuts, the business with its whole "about" text). Theirs had grown to 4,115; a Hindi "about" of some 500 letters is enough. The limit is 16,384 now (`MAX_LOGIN_KEY` in `src/lib/poster-server.ts`; Apache takes 32 KB a header, Node 64 KB, Supabase's own door 32 KB and more), `patchBusinessMeta` keeps a website's long text there in at most 1,200 letters, and the CRM says "This page could not be opened" with the button. Test: `src/lib/login-key.test.mjs`. **Do not put anything long into `user_metadata`**: it travels with every request, twice (key and cookie).
- **A login that was ended on another phone says so.** "Log out" and a new password end the login everywhere, but a browser learns of that only when its key's hour is over; until then every screen failed with a line of its own. `api()` (`src/lib/poster-client.ts`) treats "Please log in" with a login in the browser like this now (`src/lib/login-check.ts`): a new key once and the request again; when the auth server says no, the dead key is thrown away here and the bar under the menu says "You have been logged out" with "Log in" (back to the same page after it). No network, a limit or a fault at the auth server logs nobody out; a wrong password (also a 401) is never sent twice; asked at most once in ten minutes (a staff login without the right to something gets the same 401). The set-up form keeps at most 4,500 bytes of the "about" on the login (`forLogin` in `src/lib/cut.ts`): the key and the cookie together must stay under the web server's 32 KB, which is reached at about 9,400 bytes of `user_metadata`.
- **Public links of "More tools" were dead for nearly every account** (complaint form, event, feedback, course, referral offer, job, leave form, the QR for tables, "See my blog"): the app gave them out with the ACCOUNT's name (`profiles.username`, "@Next_Level"), the pages look for the CARD's address (`cards.username`). `src/lib/public-name.ts`: `publicNameOf(ownerId)` for every link that is given out, `publicCard(name)` for every page that opens one; it takes the account's name too, so links and QR codes already sent work. Never put `profile.username` into `/f/`, `/blog/`, `/c/`, `/r/`, `/jc/`; `/signup?by=` and `/join/` are the ones that want it.
- **The same tools, seen with the links open:** answers in the form's language; an applicant or a staff member asking for leave no longer becomes a customer of the CRM; seats count people, not forms; many people at one address (an event, a shop's wifi) are not stopped by the limit; dates have a date picker; a link typed without https:// works and anything that is not a web address is never a link; an application shows the interview day, can be changed or added by hand, and has WhatsApp words ready. Editing a paid salary slip lost its link to the expense (a second expense could be written) and editing a document lost its file: PATCH keeps what the form does not show.
- **What WhatsApp shows of a link a shop sends** (bill, challan, quotation, repair, jewellery bill, order, passbook, review, `/f/…`, blog) was Shubhora's own title and picture. Now "Tax Invoice MB/… — Asha Silk" with the picture of the shop's card (`src/lib/share-preview.ts`). No amount and no customer's name in it; a wrong link says nothing about any shop. The title is also the file's name when the paper is saved as a PDF.
- **Logging out of the app ends the partner panel too, also when the panel refuses.** The panel under `/partners` is a program of its own (`/opt/shubhora-partner`, port 3002, its source is not in this repository) and takes 16 KB of request headers, Node's default; our app takes 64 KB. A browser with a large login (seen with the admin's cookie next to a long "about") got 431 at `POST /partners/logout` on 25 and 28 Dec: the panel's cookie stayed, and the next person on that phone could have opened the earnings pages. `endPartnerSession()` (`src/lib/logout.ts`) then asks our own `DELETE /api/partner-panel`, which throws the cookie `sp_m` away. Open, on the owner's word: with a still larger login the panel itself answers 431 when it is opened; it needs `--max-http-header-size=65536` in its NODE_OPTIONS and a restart.
- **Every day at 04:32 UTC (10:02 IST) all our programs on the server start again** (the app, the bridge with every WhatsApp number, the partner panel): cPanel's own update (`32 4 * * *` in root's crontab: `upcp`, step "Restarting any outdated services") restarts `pm2-root`. Nothing is broken and it takes about four seconds, but an offer that is going out at that minute stops there and keeps its place, and a visitor of that second gets a 503 (one on 28 Dec). Moving that line into the Indian night is a setting of the server: only on the owner's word.
- **After "Log out" the phone went on showing the account's notifications** (a new enquiry with the customer's name). There is one way to log out now, `logOutHere()` in `src/lib/push-here.ts` (menu, Me, /logout, the old dashboard, a staff login): this phone is taken off the account's notifications first, then the login ends. The same login gets them back by itself; another login on that phone sees the switch as off. Not tried with a real notification.
- **Festival days of 2027.** Basant Panchami stood on 23 January (right: 11 February) in the posters' list and would have gone out on every account at 4 AM, 19 days early; Akshaya Tritiya (9 May), Onam (12 September), Dussehra (9 October) and Sankranti / Pongal (15 January; 14 January keeps its fixed poster) were wrong in one of the lists, and the autumn of 2027 was missing. Three lists are kept by hand: `bridge/occasions.json` (posters, month plan, banners), `src/lib/festivals.ts` (wishes), `FU_OCCASIONS` in `bridge/index.mjs` (Wellwa's follow-up pictures). `bridge/occasions.test.mjs` works the lunar days out from the moon and the sun, wants the year complete and compares the three. **Add 2028 in autumn 2027.**
- **The month plan called a day "next" that had already gone out** when only Google took it at 4 AM: `googleMain` in `bridge/social-autopost.mjs` marks the plan's day as the other channels do, and the page looks at what was really posted.
- **"5 January" said in the last days of December** now and then comes back from an AI with the old year: a reminder was "already past", a booking or a leave was dropped without a word. `nearYear()` in `src/lib/near-year.ts`: a day more than ten months behind us is next year's day. Used where an AI writes a date (reminders, work, offers, meetings, the boss's words on WhatsApp, a customer's booking, a staff member's leave, a notice on the website). Not used where a person picks a date. Not seen with the real AI.
- **From 1 January 2027 Google takes double for the "Flash" models** (`from2027` in `src/lib/ai-usage.ts`): the ₹3 a day for thinking answers (`AI_DAY_LIMIT`) then holds half as many, after it the light model answers. The limit is the owner's decision.
- **Who may open the admin panel.** An address proves nobody: the login service lets anybody sign up with any address and confirms none (it has to, a mobile login is `p91…@phone.neuraledge.me`). Two addresses were trusted in the code (`src/lib/owner-emails.ts`) and one of them has no account, so whoever signed up with it would have been Super Admin. Nobody had: the admin log, `admin_users` and the logins show only the owner. Now only an active row of `admin_users` opens the panel and its APIs, the older ones (`x-owner-token`) too; an owner's address makes that row by itself once, on an installation that has no Super Admin (`mayBeFirst` in `src/lib/admin-v2.ts`). A second Super Admin is added in the panel: Staff. `src/lib/admin-door.test.mjs` also keeps the list of files that may read the addresses: a new one must not let anybody in by them.
- **Can one account reach another's data?** Tried on the live website with @Next_Level's login against the owner's own test account, past the app, straight at the database: reading shows only what is public; changing (the same value again) on 123 tables did nothing or was refused; adding was refused on all 123. Deleting was not tried. All 111 rules and 85 functions of the live database are the ones in `supabase/migrations`. Then every place where the server's own key asks for a row by its id was read (234): each asks whose it is, but one: the month plan gave the posters of any profile whose id was sent (and a poster's file name carries that id). It asks with the login's own key now.
- **Known and left, not urgent:** (1) the storage rule "auth updates own media" does not tie the folder a file is moved to (nothing of others can be read or overwritten); (2) somebody can sign up with another person's e-mail before that person uses "Continue with Google", and Google then opens the same account: the remedy is to confirm e-mails, a change of the login, so not in the last days before the launch; (3) the older admin routes do not ask for the 2-step code.
- **The database stands on Supabase's free plan** (seen on its usage page, 28 Dec): no backup of its own, 5 GB of answers a month, 4 GB of them used by 28 December with 32 people in the app, and "restrictions" when it is full, which would stop everything. The owner was told on 28 Dec to take Pro before the launch (their payment). Until then no mass comparisons of pages on live (257 customer pages = about 5 MB each time, a deploy's own checks are fine). Look: Supabase → organization → Usage.
- **What the app asks of the database when nobody is there** was about 3,000 requests an hour, day and night; measured after the change: 42 in five quiet minutes, about 500 an hour (28 Dec, 16:55 IST). Now: a linked WhatsApp number reads its card, the texts of the brand and the platform, the templates and its menu when a customer writes and what it has is older than 5 minutes (the menu: 1 minute), and once an hour at rest (`kept()` in `bridge/fresh.mjs`; before, all of it every 5 minutes and the menu every minute). The video worker looks once a minute and at once when a job is written (`bridge/media-wake.mjs`: `getAdminSupabase` touches a small file after a write to `media_jobs`). The jobs of every minute ask one small question first and write "ended well" every fourth minute (`watched(…, { everyMinute: true })`; an error is always written). A new worker or job: ask only when there is something to do.
- Found in it: a customer's only card that Super Admin had switched off went on answering on WhatsApp, and one failed question to the database left a number without its card and menu for up to five minutes. Now what is kept stays until there is an answer. `bridge/worker.test.mjs` starts the real worker against a stand-in database and WhatsApp.
- **A copy of the whole database and the photos every night at 02:15 IST** on our own server, kept 30 days: `docs/BACKUP.md` (what is in it, bringing one thing back, a whole new project, the drill). Logins are in it without their passwords. The privacy page and /data-deletion say how long. The watchman rings when a night fails. The structure of the live database was compared with `supabase/migrations` for it: what had been made by hand is written down in `0145_as_on_live.sql` (do NOT run it on live, it is there already; the next number is 0146).
- **"Forgot password" never sent a customer anything.** It asked the login service to send the mail, and that mailer writes only to the addresses of the project's own team, two an hour; the page said "check your email" all the same. Now the login service only makes the one-time token (`src/lib/password-link.ts`) and our own mail account sends it (`resetMail` in `src/lib/mailer.ts`), to the e-mail the account logs in with or, for an account made with a mobile number, the one given at sign-up. An account without an e-mail, and everybody while our mail server refuses us, is sent to support on WhatsApp instead of waiting for nothing. The link is `/auth/reset#t=…`: used up only when "Save" is pressed (`/api/login/reset`), one hour, once; any login that was open in the browser counted as permission before, now only the token does. A real mail was not sent in a test.
- **Does any mail of ours leave?** `mailCheck()` logs in to the mail server four times a day and sends nothing: Super Admin → System shows it, the watchman's log says `mail: ok | off | bad` and rings when it is refused.
- **A full login service is not a wrong password.** It takes 150 sign-ins in 5 minutes from one address, and all of ours come from our server. A 429, a fault or no answer is said as it is (503) and not counted, for owners and for staff; the login page then asks once from the person's own phone. A change of the login's own data that meets "too many" is made some seconds later (`patiently` in `src/lib/supabase/browser.ts`). Raising the limits is a setting of Supabase: the owner's word.
- **Months of the franchise list and the admin dashboard** began at 05:30 in the morning, and one month's table ended a day early or late. `monthBounds()` (`src/lib/sales-team.ts`) is India's month; use it for every new month border on the server.
- **WhatsApp API and rupees:** Meta's pricing page says that from 1 January 2027 it delivers no messages of an Indian business whose account is billed in another currency than INR. The connect page says so, and a number that is connected (or refreshed) with another currency shows it (`rupeeNote`, `currencyNote`). A number that is also on the WhatsApp Business app cannot be moved to another currency by the API.
- **A customer's website while the database gives no answer** (an outage, or the month's limit is full and it refuses everybody): it said "This card is not available" with a 404, which also takes a website out of Google, and a customer's own domain opened Shubhora's home page, for a minute after every single failed question. Now `src/lib/last-good.ts` keeps the last good answer (the card, its own domain, whose host it is) in `/root/.shubhora-last-good` and shows that while there is none; "there is none" (deleted, switched off) is an answer and throws it away; after 30 days it is neither used nor kept. A card nobody knows about says "try again" (500 / 503), never "no such card". What still does not work then: login, new enquiries, the AI chat, and photos when the storage refuses too. Another public page that must stay up: `lastGood("kind:key", ask)`; the page never waits for the disk. The watchman tells the owners when the database gives no answer (`databaseProblems()` in `src/app/api/cron/watchman/route.ts`): asked three times, by e-mail, once in six hours; when the monthly limit is full it says so and names the billing page. Tried on 28 Dec with the real build and a stand-in database that refuses, is silent and comes back, with a restart in between; no real outage.
- **The app left open over a deploy:** the server's log had one "ChunkLoadError" of 28 Dec, 14:25 IST, on the page where a website is ordered: the part of the app that was needed next belonged to the release before and was gone, so the person read "Something went wrong here" (Try again loads the page anew). `deploy.sh` keeps the script files of the last seven days beside the new ones now, as hard links, put there before the app starts because it lists its files once. Tried in a throw-away folder and with the real app (a file of another build is served); the first deploy that does it is the next one.
- **Compared with 22 other apps** (28 Dec, for the owner: https://claude.ai/artifact/1dLCWPdq4fvfi3Hb9jZRUT, private): 5 things ahead, 17 equal, 13 behind (since the payment in the cart is live). Order proposed for after the launch: payment in the website's cart (live since 28 Dec 2026, see the top); batch and expiry; iPhone app; e-invoice, e-way bill and GST return directly; catalogue and payment inside WhatsApp; AI on the phone. Nothing of it is to be built without the owner's word. (Payment in the cart was built the same evening, off and not live: see the top.)

## 28 Dec 2026 (afternoon): the parts below tried on the live website, and three small flaws that showed there
- **2ec6a995 is LIVE since 28 Dec 2026, 08:12 IST.** Tried signed in on the owner's own website (@Next_Level), each step compared on all its 22 pages: one full stop in "About us" changed that and nothing else, "Bring back" gave the old pages exactly; a TEST product added, renamed, given another price, its MRP taken out, hidden, shown, deleted: right everywhere at every step, and at the end the pages were what they were before. A new bill (not saved) for a buyer of Maharashtra: IGST. All 257 public customer pages before and after: 250 the same, 7 of Wellwa's changed as wanted (Aura 5-Plate said ₹90,000 on Home and in the price list, ₹80,000 in the list of products).
- **A photo or file that is no longer in the storage** (lost in the cleanup of November) left an empty box on the website, and the assistants offered a brochure whose link was dead. `bridge/gone-files.mjs` (pure + tests) takes such files out of what is SHOWN or OFFERED; the owner's data stays, so the editor still has the empty place. Used by `fetchCloudCard` (website, chat, share picture), the CRM's list of files to send, and `bridge/index.mjs`. It asks the storage in the background (first byte only, 3 at a time) and never makes a visitor wait: after a restart the first visit shows the page as before, the next one without the lost files. AI Training → "Files and links the AI can send" says it beside such a file.
- **Prices with Indian commas on every page:** "₹80000" typed in the list was ₹80,000 on Home and ₹80000 on the product's own page. Done once in `shownCard()` (`src/lib/site-catalog.ts`) for product prices, MRP, a colour's own price and the price list; photo captions at the place where they are drawn (after the translation, which is found by the words as typed). Sentences stay as written. The data is not changed.
- **A detail's name can have 32 characters** (24 before): "Dissolved hydrogen estimate: Up to 1,500 ppb" stood among the points instead of in the Details table. One rule now: `DETAIL`, `detailLine`, `detailRoom` in `src/lib/card-products.ts` (form, build, website).
- To upload again on the owner's website: three gallery photos (one of them also stood in the banner), the poster logo, and the assistant's photo "Wellwa vs Kangen SD501" and compensation plan PDF.

## 28 Dec 2026 (midday): the product list and the products on the website are one thing now
- **The fault:** the owner's list (`poster_products`: posters, WhatsApp AI, CRM, ads) and the products on the website (items of the card's product blocks) were matched by name only, and the whole list was laid over the website at every opening of the Products page. So a new name made a second product, an MRP / offer / photo taken out of the list stayed, a price typed on the website went back by itself, a product with a brand stood there twice, only 12 new ones went over, one of two products with the same name took both off, and a product taken off on the website came back. A price told to the AI Manager on WhatsApp never reached the website. The price list, the photo strip on Home, sentences and the assistant's notes kept the old price (seen on the owner's own website).
- **`src/lib/card-products.ts`** (pure, read its head first): `applyProducts` list → website, `evenOut` + `productEdits` a save of the website → its own copies and the list, `siteOnly` / `takeOff` what stands on the website and is in no list, `listMark` the mark the build writes. Each website item carries `from` = the product's id and what the list said when it was last written there: only what the LIST changed since goes over, what was changed on the website stays. The mark and `site.shelved` never reach a visitor (`publicCard`).
- Switched off and on again: the product comes back in its place with its words, its row of the price list, its picture in the strip and its offer line (`site.shelved`).
- **On the server** `src/lib/products-follow.ts` (`siteFollows`, `listFollows`): the AI Manager and the WhatsApp website helper, where no screen is open. In the app: `syncProductsToCard` and `productsFollow` in `src/lib/card-personalize.ts`.
- **The assistants** read `currentNotes(card)` (`bridge/card-digest.mjs`) instead of `card.botKnowledge`: in the built "Products:" line each product has today's price and offer; words the owner added there stay. Any new reader of the notes must use it too.
- **Products page:** new part "On your website, not in this list" (products that came with the design or were typed on the page): "Add to my list" opens the form filled from the website, "Remove" takes it off (the version before stays in "Earlier versions"). Saves of the website go one after the other. A list that could not be read says so (it said "No products yet").
- A product list, price list or photo strip with nothing in it is not drawn on the digital card any more, and its page leaves the tabs (the website did this already).
- The first opening of the Products page after this deploy writes the marks once (one more entry in "Earlier versions").
- **`deploy.sh` tries again by itself:** the hosting company takes no new connections for some minutes after it has seen many; two finished builds were thrown away for one refused connection. The line is tried for about ten minutes, a broken upload goes on from where it stopped. (Tried out with stand-ins for ssh and rsync.)
- Tests: `src/lib/card-products.test.mjs` (one per fault), `src/lib/gm-tell-server.test.mjs`; 20,000 made-up websites old sync against new at the first meeting: the same; 33,000 made-up shops with seven random changes each: nothing twice, nothing missing, one price everywhere, a second run changes nothing.

## 28 Dec 2026 (forenoon): Save in the website editor changes only what was changed
- **The fault** (found by a live test on the owner's own website): the editor opens "About us", "Contact" and "Business info" as a small screen of the set-up form (`/poster/onboard?step=…&back=…`). Its Save ran `applySetup()` with everything the ACCOUNT holds, so one full stop in "About us" also put the account's older name, address, GST number and logo over the website's own, and brought back sections the owner had taken off.
- **The rule now** (`applySetup` in `src/lib/card-personalize.ts`; `was: SetupWas` = what the small screen opened with): a focused edit writes onto the website only what was CHANGED in it. Saved without any change, it adds what that screen shows and the website has none of (Map & timings: the two sections; UPI & social: missing buttons; About & logo: GST number and logo). A section taken off never comes back from another screen. The live window above the form shows the same thing.
- A changed address or map pin goes to the main address only; another branch's address on the website keeps its own (before, all of them got the new one). Otherwise the whole set-up (no `was`) and the AI Manager write as before: 20,000 made-up cards, old function against new, no difference.
- "About & logo" shows the logo the WEBSITE has; left as it is, the poster profile keeps its own. A picture whose file is gone shows the empty box, not a torn picture (all three picture boxes of the form); the camera mark on the logo box no longer covers "600 × 600 px".
- Design page: "Keep this design — final" (it said "Keep Your design now — final").
- Tests: `src/lib/account-facts.test.mjs` (eight new); the real form was driven with made-up data on every small screen and the written card compared field by field.

## 28 Dec 2026 (morning): the two parts below are LIVE (0c206b2d, 0143 run); tests of what was doubtful, and what they found
- **A buyer in another state got CGST + SGST instead of IGST.** The new-bill page never sent the customer's state. Now `buyerState(gstin, state)` (`src/lib/mobile.ts`): the state chosen on the bill, else the first two digits of the buyer's GSTIN. Used by a new bill, an estimate made a bill (here or by the customer's own link) and the papers; a return keeps the first bill's state. The page has a "State" box (shops with GST only): a whole GSTIN fills it, and it can be changed, because a hotel room, a meal, a salon, a gym or a treatment is taxed in the shop's own state whoever pays. The page checks the GSTIN's length and last digit and shows "(IGST)". Bills made before are not changed.
- After "Hold this bill" (or a bill kept on the phone without internet) the next customer's bill still had the last customer's GSTIN and due date. Repaired; a held bill now keeps its own.
- Free preview: the two strips covered the website's own header and its WhatsApp / call / cart buttons. The upper strip now moves with the page; the lower one (48 px) lifts every fixed part of the website (`PREVIEW_LIFT`, `previewCss()` in `src/lib/site-preview.ts`). A test names any new fixed part that is not in that list.
- Admin → Users: "MRR (est.)" and a user's plan line added paise as if they were rupees, and "renews" read a column that does not exist (`current_end` is the right one).
- Checked on live after 0c206b2d: 257 public customer pages before and after (227 the same, 30 different by a count or a mark that nobody sees), 16 websites by picture, the GST page with real data in Hindi and English, a TEST GSTR-2B file put in and taken out again.
- A lesson: about 1,000 page loads from one PC in ten minutes and the hosting company starts to drop every fourth new connection of that PC for hours. The site itself is well (asked from the server and from another line). Compare pages slowly.

## 28 Dec 2026: ONE set of 12 website designs for every kind of work (owner: "ये तीन डिजाइन भी 12 में मिक्स हो जाए … 12 डिजाइन डिफरेंट लुक के ही रहे"; "जो 12 डिजाइन है वो कैटेगरी के हिसाब से बने"; "एडिट का ऑप्शन सभी का सिमिलर रहना चाहिए")
- `src/lib/design-set.ts`: `SET_LINES` = 92 kinds of work × 12 designs, chosen work by work (never one common set in other colours). Design 1 = the work's own complete website. `src/lib/card-designs.ts`: `cardDesigns(card)` = the twelve fitted to this website, `previewDesigns` = the first three (the free preview; the three most different ones), same numbers before and after the payment. No AI, no cost.
- Putting a design on = `putOn(card, spec)`: only the layout changes; the owner's words, photos, colours, letters, order and hidden parts stay. `site.worn` remembers earlier designs (at most 12), so an old one can be put back. Wedding designs are offered only when the owner's own words say wedding wear (`site.wedding`).
- Design page `/poster/site/choose`: "On your website now", "12 designs for your work", "Your other designs" (AI designs of older customers stay), each with a drawn sketch (`layout-thumb.tsx`).
- **Edit is the same in every design.** On a website that came complete from its template (`filledKey(card)`, `src/lib/home-parts.ts`) Home is one list of sections in every design (`home-parts.tsx`, `home-rows.ts`): same rows, same buttons, own sections can stand anywhere. Whole-page designs now obey: colours and corners (`design-paint.ts`), header buttons, logo size, "stays on top", sliding banners, the offer tag, "Keep in view" (`site.hero.focus`), number of products, order and hidden parts, every typed word and tapped photo.
- 21 new trade banners (`heroes-trade.tsx`). Estate design speaks of a builder's / interior designer's own work, not of listings. `site.catalog.auto` = the number of products came with the template (large cards then show fewer).
- **Live faults found and repaired:** every Save on a template website emptied its logo and `/art/tpl/…` photos (only https was accepted; `pic-url.ts`); a photo changed by a tap in About, gallery, own section or page top was not saved (`site.pics`); with two or more sliding banners a tap changed the wrong one; a new banner photo kept the old photo's crop; words typed on the page were lost after a tab's own Save; menu lines to a part of Home led nowhere in whole designs.
- A new complete template needs, besides its picture, a line in `SET_LINES` and one in `FULL_FOCUS` (`template-full/looks.ts`: which part of its banner photo stays in view).
- Tests: design-set, card-designs, home-parts, edit-same (1,116 designs: same list, same buttons), site-save, site-pics, design-paint, keep-in-view; `scripts/check-advanced.mjs` works again. Looked at: all 92 works × 12 on phone and computer; 11,040 pages drawn without an error; nothing wider than the screen.
- Pictures of the pages: the fast local server is `next-dev-mirror` (`scripts/bench/mirror.sh`, port 3103). Never edit or deploy from the mirror.
- Not tried: a real new sign-up → preview → payment.

## 28 Dec 2026: GST in Bills & accounts, and filing GSTR-1 / GSTR-3B from the app (owner: "जीएसटी का भी आप कंप्लीट कर देना, जिसमें जीएसटी रिटर्न 3B … वो सब फाइल हो पाए"); migration **0143_gst.sql** RUN 28 Dec 2026 (three tables, two columns, closed to browsers)
- Page `/poster/mobile/gst` (Bills & accounts → GST), five tabs: To pay (GSTR-3B figures), Sales (GSTR-1), Purchases (tax details of each), GSTR-2B match (the portal's JSON file), File return. E-way bill and e-invoice of a bill or challan as upload files: `/poster/mobile/gst/file?bill=` / `?paper=`.
- Sums in `src/lib/gst.ts`, `gst-files.ts`; returns in `gst-filing.ts`; server `gst-server.ts`, `gst-filing-server.ts`; the provider behind one small list of calls in `gst-provider.ts` (written for Sandbox / Quicko). Routes `/api/mobile/gst`, `/file`, `/filing`.
- **Direct filing is OFF until the server has** `GST_FILING_PROVIDER`, `GST_FILING_URL`, `GST_FILING_KEY`, `GST_FILING_SECRET` (an account with a GST company: the owner's choice and payment). Until then the page gives the GSTR-1 file for the portal and the 3B figures. The taxpayer once switches on My Profile → Manage API Access on gst.gov.in.
- Rules kept: only the signed-in owner files, by their own yes, PAN and OTP; the portal's password is never asked, OTP and PAN are never kept or logged; the app never pays tax; one filing at a time; "not sure" is asked at the portal before anything else; a company (Pvt Ltd) signs on the portal with its DSC. After GSTR-1 is filed a sale of that month cannot be cancelled ("Return items" works); after GSTR-3B the month's credit is closed.
- "Nothing to pay" is said only when the portal's own figures say so; zeros beside a return that has tax count as "still open" (`due3b`).
- Not in it (for the CA): imports, ISD, advances, exports and SEZ, marketplaces, cess, corrections of earlier months, rules 42/43, interest, late fee; monthly filers only. "GSTR-3A" is no return but the notice for a late one.
- Not tried: a real GSTR-2B file, an upload on a government site, a provider account, a real OTP or filing.

- **27 Dec 2026 (night): sign-up and set-up repaired, from the owner's own try as a new account.**
  - Sign-up while another account was open: the account guard reloaded /signup in the middle, so no "Congratulations" and no next page came. `lib/signing-up.ts` holds the guard back; the sign-up ends with a full page load on /poster/welcome. `lib/signup-finish.ts` (welcome page) finishes one that was cut off: username, join, welcome mail.
  - Set-up by talking (/poster/hello, `lib/setup-chat.ts`): language first (two buttons), then "What do you do?" for everybody (the form's own boxes, or typed / spoken), then only what fits that work. `lib/who-kind.ts` says who the person is (business, practice, agent, leader, person, student, organisation); the form reads the same rules, so a leader is never asked about a shop or business. The next question is always the app's own words; the AI only reads the answer.
  - "The profile could not be made": the server called its own public address and waited 30 s. The save is now `lib/poster-profile-save.ts`, used by the route and the talk. The same self-call is still in `api/admin/brands/route.ts` (credential book) — not touched.
  - Mic on the talk: the AI Manager's own `use-mic.ts` (stays on until tapped, says why it cannot listen).
  - Website after sign-up = Premium only (`PREVIEW_PKG` in `lib/site-order.ts`): preview, its payment, reminders, the Make screen, Home's step. Standard is still on the pricing page and for renewals. The mark "[pkg:…]" is no longer shown on the payment page (`noteText`).
## 27 Dec 2026: Shubhora's own public website made new (owner: a visitor must see at once what Shubhora is, and whether a sample is a website or a visiting card)
- Home `(marketing)/page.tsx`: "The AI Manager for your business", a moving sample talk (`components/site/ai-talk.tsx`), the app's screens (`components/site/app-shot.tsx`, `public/art/app/`: the real screens with an invented shop), six parts, a self-moving line of "Websites we make" (`components/site/site-strip.tsx`; they are samples and the page says so). Prices, plan names and plan rules were not touched.
- New `/ai-manager`; `/features` rewritten. Only what the app does today is said; the phone receptionist and "official API for all" are off the page.
- `/templates`: two big buttons, websites (`/templates/<key>/site`) or visiting cards (`?v=card`, `/templates/<key>`); every sample page has the switch (`components/sample-switch.tsx`), and a card leads to the complete website of its trade (`siteForCard`).
- `public/art/tpl/shots/<key>.webp` = first screen of each complete website. **A new complete template needs its own picture there** (720 × 450) and its sign in SIGN (`lib/template-lite.ts`).
- Computer menu: Home, About and Work are only in the phone menu and the footer (the logo is Home); ten names did not fit at 1280.

## 27 Dec 2026: the work first, a free PREVIEW made from a template without AI, a complete website for every category (owner: "category pe aane se pehle hi apni category select kar le"; "free website preview likho"; "free dikha rahe hain to AI ka use na ho ya minimum ho"; "complete bana ke hi lagana hai") — DEPLOYED 27 Dec 2026 (3f82a304); live check: 168 template pages and 1092 pictures answer 200, customer domains fine
- Set-up: You → **Your work** (`src/components/poster/kind-step.tsx`, step "kind": six boxes, then the work) → Website → Business → Details → Make. The business screen only shows the chosen work ("Change").
- Free preview: `src/lib/template-preview-server.ts` + `src/lib/template-fill.ts` fill the trade's template with the person's own details. No AI, no prices, no reviews, no names or promises of the sample. Three designs per trade ("See another design"). `/api/site/preview` ops: start, next, again (after "Change my details").
- Payment shows only after "I like it, confirm" (`site-preview-box.tsx`). Paid → the 24 to 48 hours board; meanwhile the AI writes better words once (`site.tplWords`), the design stays. Live → "Change it or add to it".
- Templates: `src/lib/template-full/` (looks.ts = design + banner words of 84 trades, samples.ts = new sample texts). Photos `public/art/tpl/f-<trade>/` (Canva, invented people): hero, card, p1–p8, s1–s4. 92 complete websites with the first eight. Test: `src/lib/template-full.test.mjs`.
- Showroom design: a garage has no "test ride" (WORKSHOP), "event" is not an electric-vehicle shop, shops say "A look inside". Campus design: button words were dark on dark (fixed), a sports coach has training words.
- Not tried: a real sign-up from zero and a real payment (needs the owner).

## 27 Dec 2026: business papers — challan, order, proforma, PO, GRN, receipt, voucher, debit note (docs/business-360.md, part 1)
- **One table, one engine**: `ms_papers` (migration 0142, run it before the code goes live), rules and sums in `lib/papers.ts` (tests beside it), server in `lib/papers-server.ts`,
  API `/api/mobile/papers` and `/papers/[id]`, screens `/poster/mobile/papers`, `/new?kind=&from=paper|bill|quote|copy:<id>`, `/[id]`, print sheet `components/mobile/paper-sheet.tsx`.
  The link sent to the other side is the bill's own: `/mb/<id>?t=` (looks for a bill first, then a paper).
- **Stock**: a challan and a debit note move it; a bill made from challans does not (`createBill(…, noStock)`). Cancel that bill → its challans are open again, the goods stay out. Cancel the challan, or
  "Goods came back" by the line → the goods come back. An order knows what has gone from its live challans and bills (`goneOf`, the line's `ref`).
- **Money**: an advance (a receipt with `meta.advance`) counts in the day close, reports and khaata from its own day; put on a bill it becomes that bill's payment with the same day, so never twice. It goes by itself on a
  bill made from its order, else by the button on the customer's bill. A voucher writes the expense or the payment on the purchase; cancelling takes it back. A supplier payment is still only a note on the purchase.
- PO and GRN papers are made from the purchase, once, when somebody opens them (or when the goods are taken in: the PO row is overwritten then, its paper keeps what was ordered).
- Never a sale and never in GST: only the bill is. Nothing is sent without a tap. Staff rights: customer papers = bill, supplier papers = stock, voucher = expense, cancel = cancel.
- AI Manager: "Asha को 2 fan का चालान बनाओ" (challan, order, proforma) as the bill's own card; undo cancels it.
- Not here yet: e-way bill and e-invoice (paid service), challan rules to be confirmed by the CA.
- DEPLOYED 27 Dec 2026 (f67b1b60, 0142 run) and tried live in @Next_Level with TEST papers, about 60 checks, all right (docs/FINAL-TEST.md). Their cancelled papers and bills stay in that account, because numbers are never deleted.

## 27 Dec 2026: eight complete template websites (owner: "app sath me ye sabhi web site banao, as a templete … सारे फ़ोटो एआई से बनाना"; "पहले आप टेम्पलेट लाइव करो")
- **The eight** (`lib/template-sites.ts`, 5 pages each, invented people and names): dentist-smile-studio, doctor-family-clinic, political-jan-sevak, astro-tara-jyotish,
  guru-prem-dham, union-vyapar-mandal, ngo-saathi-seva, mobile-electronics-showroom. Look: `/templates/<key>/site` (`?page=2..5`). Photos are AI made, `public/art/tpl/<folder>/`
  (`hero.jpg`, `card.jpg` = the wall's 3:4 picture). A new one = one more `Site` in that file, its photos, and `template-sites.test.mjs` says what is missing.
- They wear the finished designs: clinic (care.tsx, new tone `night`), leader (profile.tsx, tones green, maroon, teal), showroom. Tones = `DESIGN_TONES` in design-parts.ts, picked in the
  website editor under the looks ("Colours"). Unset = as before.
- Shown first on `/templates` ("Complete websites") and on the marketing home (`components/full-sites.tsx`). `CardTemplateDef.full` marks them.
- **The sample is safe**: `components/template-demo.tsx` stops calls, WhatsApp, maps and forms with a line; booking answers with sample hours and books nothing (username `preview-<key>`,
  `lib/template-demo.ts`); Hindi is translated once per site and kept.
- **"Use this website" → `/poster/template?key=…`**: works through login and sign-up (the template was lost there before; `require-auth.tsx` now keeps the question part too). No website
  package → the packages; no card → business name and work, then the editor filled in; a card → "only the design" (`POST /api/site/template`) or "the whole website" in the editor, live only on Save.
  The editor now waits for the owner's own details before it fills a template (the sample's name could stay before).
- `card-personalize.ts`: nothing of the sample (names, reviews, prices, "-demo" blocks, our /art/ face) goes into a customer's site.
- Also changed on customers' sites with these three designs: headings have their space again (a stronger rule had set it to 0), and inner pages have no white strips between tinted sections.
  The leader design's floating button waits on a phone until the banner is scrolled away; with many categories the first filter ("All") can be reached again on a computer.
  The campus design has the same lost heading space, not touched.
- DEPLOYED 27 Dec 2026 (80fdaaab, with round 2 below; owner: "पहले आप टेम्पलेट लाइव करो"): 40 pages and 113 photos answer 200, the Hindi of all eight is made and stored.
- **Hindi for a visitor** (`api/translate`): seen live, after eight pages in ten minutes the words fell back to English while the buttons stayed Hindi, on every customer's site too.
  Words translated before are now served under a wide limit (240); the limit of eight stands only before the AI is asked.

## 27 Dec 2026: work outside the app, round 2: Google Forms, and Shubhora inside ChatGPT and Claude
- **Google Form made by AI**: `/poster/google/forms` (`lib/gform-calc.ts` rules, `gform-server.ts`, `/api/google/forms`). The AI writes the questions, the owner looks at
  them, one press makes the form on the owner's own Google account and opens it for answers. Every 15 minutes (cron lead-pull) and on "New answers" each answer with
  a mobile number becomes a customer (source "google form"), once; an answer that could not be saved is tried again. One tap makes a Google Sheet that gets every answer.
  Login: scope `drive.file` only (Shubhora sees nothing else in the Drive), kept in `google_work` kind `files` (0139). Also by telling the AI Manager (kind `gform`), from
  Connections → Other apps, and from CRM → Lead sources. **Owner's Google Cloud project needs the Google Forms API and the Google Sheets API switched on.**
- **ChatGPT and Claude**: address `https://shubhora.com/api/mcp`, page `/poster/connect/apps`, consent page `/poster/allow`. Protocol `lib/mcp-calc.ts` (five protocol versions), login
  `mcp-auth.ts` + `/api/oauth/[step]` (OAuth 2.1, PKCE, tables app_clients, app_codes, app_logins, **0140**, only hashes kept), what it can do `mcp-tools.ts`: look (figures, dues, a
  customer, follow-ups, price list, a question to the AI Manager) and, only when ticked, add a customer or a reminder. It can never message anybody, move money, change or
  delete. Only claude.ai, claude.com and chatgpt.com may be the address it goes back to. The two `.well-known` pages are rewrites in next.config.ts. A staff login cannot allow it.
- **Google profile**, seen on the live account: a business that goes to its customers must name its city (Google refuses `service_area` without places). The form now asks city
  and state then, and `cityId` (google-check/places.ts) asks Google for the city's number (that call is free). The kinds of business that hold more of the words come first.
  A list found by one word ("water") is ordered by all the words typed (`&whole=`). Seen live: Google's check without saving says the details are right, and names the shop that stands already.
- **Web questions**: seen live, the answer gave prices and named no page. The search alone goes first (both tools together when the owner gave a link), the other way is tried when no
  page is named, and an answer from memory is not told at all. The log line is `[gm-web] pages N searched N`.
- Not tested: a real form, sheet and answer (needs the owner's Google login and the two APIs), a real connection from ChatGPT or Claude, a real new Google profile.
- DEPLOYED 27 Dec 2026 (80fdaaab; 0140 run the same day). A web question was asked live: right answer, pages named.

## 27 Dec 2026: the AI Manager works outside the app, round 1 (owner: "जो भी काम हमारे अपने नहीं है, दूसरे में है, वो सब करके दीजिए")
- Standing rules: "हर सोमवार उधार की list दो". Told once → a card → runs by itself (table mgr_rules, **0138**; gm-rules-calc.ts, gm-rules-server.ts; started from /api/cron/reminders without
  being waited for, so rings stay on their minute). It tells ONLY the owner; speaking "off" = on the screen only. List: Work and team → My rules (?rules=1). At most 10, of them 3 from websites.
- Looks on the public web (web-ask.ts, Gemini google_search + url_context): the answer with the pages it stands on. Only name, trade, city and price list go out, never the talk or the books. 30 a day per account.
- Writes a mail, a WhatsApp message or a letter (gm-write.ts, gm-help-calc.ts, tell-draft.tsx): shown, changed by the owner, opened ready in Gmail / mail app / WhatsApp. Nothing is sent from here.
  A calendar entry is Google Calendar's own filled-in page. Gmail/Calendar API permissions are "sensitive" (Google's review, demo video): not asked for.
- Makes a Google Business Profile: /poster/google/new (gbp-make.ts rules, gbp-make-server.ts, google-work.ts, table google_work **0139**, /api/google/new, state "google-new" in the callback).
  Order: Google login → form filled in from the account → Google checks it without saving (validateOnly) + look-alikes → Make → code by SMS / call / e-mail here, video on Google's page. No plan gate, no price:
  that is the owner's decision. The ₹499 made-by-team order stays. NOT seen live: a real creation and a real code (it would make a real profile).
- Registrations and listings: /poster/outside (outside-help.ts): 16 sites with the official address, papers, steps, and the business's details to copy. Amounts that were not on an official page are not written.
- On WhatsApp the owner's own number can do the first two as well (ai-manager.ts: "rule", ask with "web").
- Round 2 (not built): the AI working on a website in a live window, Google Form and Sheet made by the AI (google_work kind 'files'), Shubhora inside ChatGPT / Claude.

## 25 Dec 2026: the day's poster is made once, and an AI failure no longer leaves the old design: DEPLOYED (deploy 49, 0951324e) (owner: "why old petrn use app of poster" → "हाँ, बनाकर deploy करो")
- What happened: the noon run saved tomorrow's AI poster under the profile's old style key ("classic"), the app looked for "signature-ai", took it for another design and drew it a
  second time (a second AI picture paid). At 12:39 IST the Gemini prepaid balance was empty (402), so the drawn Colourful design came and replaced the good poster in the app.
- Rules: `bridge/poster-reuse.mjs` (pure file reads, 8 tests), used by /api/poster/today and social-autopost.mjs. (1) A row is the day's poster by its style OR by its file name ("-sige2" = AI design);
  rows made ahead are now saved under the app's style name. (2) A stand-in (Colourful drawn because the AI failed) gives way, free, to an AI poster of the same day and words already on the disk.
  (3) Otherwise the AI is asked again when the app is opened or before the post goes out: today and later only, at most every 30 minutes, one caller at a time, and only when the AI was down
  (402 / 429 / 5xx / no network). A misread headline or the month's limit is never asked again (it would cost). (4) A stand-in never replaces an AI poster. (5) A picture the owner picks in "versions" stays.
- `spec.json` beside a stand-in now carries `aiFail: { at, retry }`; `kept: true` = the owner's own choice.
- Tested with a pretend database and a pretend Gemini (15 checks: noon run → app, old rows, today's real case, AI down / back, two screens at once, name change, Colourful chosen).
- Open: nobody is told when the Gemini balance runs out; the owner checks it in AI Studio.
- Live look, 25 Dec 16:47 IST: @Next_Level's Home shows today's AI poster again (free, taken from the disk) and tomorrow's ready one; no new picture was drawn. NOT seen live: asking the AI again
  after an outage (one other profile, 404af459, still has a stand-in for 25 Dec and gets it at its next opening), and the first noon run with the new code (26 Dec, 12:00 IST).
- Videos: the list of ways and API prices asked for the same day is in docs/video-options.md. Nothing decided yet.

## 25 Dec 2026: "Learn the app in 7 steps" on Home: DEPLOYED (deploy 48, e10d551b). Live look: @Next_Level shows the one line, 5/7; nothing pressed on the live account (owner: "7 din ki bajay 7 steps"; "banne ke baad deploy kar dena aur test bhi karna")
- After the set-up (lib/journey.ts fills in the business) these seven teach the USE: WhatsApp, a product, a bill by speaking, the daily poster on
  Facebook / Instagram, Google, one staff, the business in one place. Rules and words: `src/lib/first-steps.ts` (9 tests). Reads: `GET /api/first-steps`
  (a part that cannot be read is null: never ticked, never pushed). Screen: `components/poster/first-steps.tsx` on Home and on /poster/setup ("All steps").
- A step ticks itself from the records; two (the report; free: sharing the card) tick when their button is pressed. Skip / seen / put away live on the
  account in `user_metadata.first_steps` (no migration). Open for accounts under 30 days or once somebody takes part; ONE line for older accounts.
- A free account gets other steps 3 and 4 (work for the AI Manager; send the card), because the bill book and daily posters are in a plan.
- "Speak" opens the AI Manager's sheet on the same screen with the sentence begun: `openManager(text)` in manager-dock.tsx (events gm-tell-open / gm-tell-closed).
- The "Finish setup" bar no longer shows on Home once the card is made (one "next" on one screen); on other screens it is as before.
- Seen in a browser on a throw-away database (new, old and free account, Hindi and English, phone and computer width). Not tried: a real new sign-up walking all seven.

## 24 Dec 2026: plan reminders and "your plan has ended" in the app: DEPLOYED (6d1d58fa, owner: "हाँ, deploy करो"), migrations 0126 + 0127 run. First real run of the job: 25 Dec 2026, 10:00 IST
- Owner's rule: a website, once made, is on for 12 months. The Growth plan is by the month. Two things, each with its own end date.
- Why nobody was told: the job read trials only; notification_log was never writable (no right on its id counter: 0 rows since 0048); no company WhatsApp chosen; a past plan date was sent to the bridge, which refused it; only 2 phones had notifications on.
- lib/plan-status.ts (pure, 12 tests) holds the dates, the reminder days and every word, Hindi and English. Growth and single services: 7, 3, 1 day before, on the day, 3 and 7 days after. Website: 30, 7, 1 day before, then the same. Autopay on: silent until 3 days after a missed renewal. "(ignore)" accounts are skipped.
- The job is still /api/cron/trial-reminders (10:00 IST, already in the crontab): app push + WhatsApp + email, each once per mark. `?dry=1` lists and sends nothing. It refuses to send while notification_log cannot be written (before 0127).
- App: plan-strip.tsx (big on Home, one line elsewhere, hidden where the owner pays or edits), plan-parts.tsx on My plan, the WhatsApp page and the old dashboard banner say the end date; SEO and the website editor open on a running website year; PushHome asks for notifications on Home.
- Website renewal: /poster/site/plans?renew=1 in the last 30 days or after the end; the new year is added to the old end; Premium renews as Premium only; the payment message gives the new date.
- Super Admin → Notifications: type the username of the account whose linked WhatsApp sends the company's messages (notification_settings.wa_sender, 0127). Until one is chosen, WhatsApp reaches only owners who linked their own number.
- 0126 now also counts a paid month of Growth: the website is on for 12 months from the last payment.
- Tested on a private copy (fake database, WhatsApp and mail server): 25 flow checks, 7 renewal/sender checks, 12 database checks, all 549 lib tests. NOT tested: a real push on a phone, a real Razorpay renewal, the Super Admin sender box on screen.

## 24 Dec 2026: a paid website package keeps the website on (migration 0126, RUN 24 Dec 2026)
Owner: "rajwal ki website nahi khul rahi, card open hota hai". Cause: card_owner_state() looked only at the Growth plan (profiles.plan_expires_at). Website Premium gives one free month of it, so the
website turned into the card one month after the purchase though package_until is a year ahead (Rajwal: 24 Dec 08:11 UTC). Off for the same reason: mamta-s-wedding-zone, demo1,
bhagwan-pratap-chhablani, sunita-sharma, dr-js-yadav (Premium / Custom) and pratik-tamrakar (Standard, never had a plan). Next: vipin-thakkar on 26 Dec.
0126 replaces two functions (card_owner_state, card_paid_until); no row changes; tested on PGlite (9 checks), live functions compared with our files first (same).
The WhatsApp AI of Rajwal stopped by the same date, but by the RULE (first Growth month free, then Growth plan): the owner decides. Still open: /poster/site/seo and the editor's notice box ask
usePlan() only, so a Premium owner whose free month ended sees "subscribe" there.

## 24 Dec 2026 — Staff login + Add staff on one screen — DEPLOYED (3b53bff8, owner: "हाँ, deploy करो"), migration 0125 run
No real staff login made yet: the owner adds Nitin Rajput and Nitin Yadav on /poster/staff.
- Owner's design (24 Dec 2026): /poster/staff — name, mobile, designation, email (optional), password (made by the app or typed), tick the work, Create. No limit on the number of staff. The login page has **Login | Staff login**; the staff password alone decides which company opens (no "where do you want to work?", no list of companies). A person's own account on the same mobile is wholly separate.
- A staff login = a `crm_agents` row with `tasks` + its own auth account `staff-<row id>@staff.neuraledge.me`, `app_metadata.staff_owner` = the owner. Only that app_metadata is trusted, never the row alone (an owner can write any id into a row). People who joined with a code (tasks null) work as before.
- Rules are in `lib/staff.ts` (ticks → routes, screens, bill rights; anything not listed is closed) and `lib/staff-server.ts`. A NEW API route or screen stays closed for staff until it is added there.
- Website tick: words, photos, buttons, products, reviews, SEO. The set-up screens (/poster/onboard: name, about, address, trade, social links) stay the owner's: they fill themselves from the owner's auth account and a staff save would write empty words over the website.
- Switch off / remove: closed at once (server), login locked; customers and work stay. "AI Manager" tick keeps the person on the manager's list; that tick alone makes no login.
- Tested: `src/lib/staff.test.mjs`; the migration and its access rules on a throw-away Postgres (17 checks); 59 checks through the real routes, and the screens in a browser, against a local stand-in for Supabase. NOT tested: the live Supabase, real WhatsApp, the Play Store app itself, posters / AI made by a staff login, jobs and jewellery screens as staff.

## 24 Dec 2026 — AI Manager is ON for Wellwa (first real use); three small fixes — DEPLOYED (8cb7acd1, owner: "हाँ, deploy करो")
- 9728411011 is linked; the owner switched the AI Manager on at 14:15 with all four watch switches (9 AM / 6 PM / 7 PM). Real WhatsApp works both
  ways: both Nitins got their list, the owner's question at 14:18 was answered in the same minute.
- Fixes (owner: "हाँ, बना दो"): (1) after 12 noon the list says "नमस्ते", not "सुप्रभात" (greetHi); (2) one person in two departments gets the same
  repeating work once, and a ready-made line gives way to a fuller one of the same kind (dropRepeats; titles the owner typed only word for word);
  (3) switching on also sends the owner one message with the three times, from the AI Manager's own number.
- Tested: 5 new checks, the engine trial with Wellwa's real departments, 78 bridge tests, tsc, eslint. (3) was not run against the live API.
- Open: "Test lead (Meta)" in the CRM goes to staff as real work until it is closed.

## 24 Dec 2026 — AI Manager: its own WhatsApp number, reads the books, simple setup — DEPLOYED (9cd67c5e, owner: "हाँ, deploy करो"), migration 0124 run
- Owner: the AI Manager is one more employee with its own number (Wellwa: 9728411011), only for the boss, staff and technicians. The business
  number (7410995599) stays for customers. Migration 0124 (additive): mgr_settings.line_phone + watch, mgr_tasks.ref (unique), table mgr_messages.
- Own number: header `X-Shubhora-Line: manager` → worker `bridge/manager-line.mjs`, folder `tenants/<user id>.mgr` (bridge/manager.mjs). Only the
  team's and the boss's messages are kept, in mgr_messages (never wa_messages: a row there makes a lead). When the number is off, nothing falls back
  to the business number. Messages to customers still go from the business number. No own number linked = everything as before.
- Books: ai-manager-biz.ts / -biz-calc.ts read bills, purchases, stock, expenses, leads. The boss can ask anything (screen or WhatsApp); figures of
  100 or more that are not in the data are never sent. Night report has the books. Switched off = it answers the boss's questions only.
- Finds work itself (`settings.watch`, all OFF until chosen): leads, low stock, money due, new sales → delivery + installation. Found before the
  morning list has gone = only in that list, not twice. Two people with the same first name are written with the full name to the owner.
- Screen: six-step setup until switched on, then five tabs (Today, Work, People, Money, Settings); every old card kept, only moved.
- Checked: real engine with a fake database / WhatsApp / AI (15 checks), real worker in an empty folder up to the QR, 78 bridge tests, the three
  AI Manager scripts, the screen with sample data (phone, desktop, Hindi, English, dark). NOT checked: real WhatsApp, signed in, real migration.
- Nitin Yadav is saved with 9728711011 (one digit apart from the AI Manager's 9728411011; both confirmed by the owner). Next: the owner links 9728411011 in step 1.

## 22 Dec 2026 — customer websites answer faster (all database reads start together) — DEPLOYED (8b5777e9, owner: "Haan, deploy karo")
- Measured on the server: astroauragurukul.com 1.6–2.0 s to the first byte, jaidevrajwal.com 1.3–1.5 s; TLS 0.013 s, server idle. The database
  is about 0.17–0.2 s away per question, and a page asked 6–7 rounds one after another (card → owner → package → plan / tracking → recent posters, 3 rounds).
- Fix (c/[username]/render.tsx `startReads`, `updatesOf`; site-server.ts `recentUpdates` takes the owner's id): every read starts at once with
  the card, each asked once per request (React `cache`). NOTHING is kept between visits, so a Save shows on the next visit as before. A new read a
  card page needs from the username alone belongs in `startReads`, never as one more `await` in the chain.
- Production builds of before and after against a fake database with the measured delays: 1.60 → 0.66 s (own domain home and inner page, platform
  link, phone, Googlebot), ?view=card 1.24 → 0.66 s, unknown link the same (about 0.2 s). Same page HTML in every case (scripts and links in the
  head left out of the comparison), also for paused, expired, switched off, website paused by admin and failed lookups; 3 visits = 3 views,
  a paused card counts none. tsc clean, 473 tests pass.
- Live after the deploy, measured on the server: jaidevrajwal.com 0.55–0.65 s (was 1.3–1.5), astroauragurukul.com 0.66–0.80 s (was 1.6–2.0);
  same page size and title as before, /gallery and a phone visit 200. The deploy ran from a copy of deploy.sh that left the other session's
  uncommitted bridge/*.mjs and actors/*-body.jpg out of the upload (their server copies are unchanged).
- Not done, what is left of the time: (1) the card's own JSON (Astroaura 150 KB, about 0.6 s) is now the longest read. Keeping it between visits
  needs a "changed at" mark on `cards` (there is no updated_at; about 28 places write the card), so a migration. (2) proxy.ts asks for the
  domain again after 60 s (about 0.2 s for the first visitor of that minute).

## 22 Dec 2026 — the editor's first screen follows the owner's ten-name list — step 1 DEPLOYED (6b4eceb2, owner: "Haan, deploy karo")
- The owner asked for "a perfect list, easy to operate, no confusion", reviewed it twice and approved it ("haan, yahi pakki"). The list:
  parts of the website top to bottom: 1 Header (logo, menu, pages, buttons) · 2 Banner · 3 Products / Services · 4 About us · 5 Photos &
  videos · 6 Reviews · 7 Contact (phone, WhatsApp, address, map, hours, UPI, social: all in one); then "+ add a section / order / hide";
  the whole website: 8 Offer / notice · 9 Colours & design · 10 Settings (name & category, Google search, domain, on / off, booking hours).
  Rules: one job in one place, every name plain and different, tap the thing on the website to open it, every part works the same way,
  every name says done or empty.
- STEP 1 built (components/poster/editor-start.tsx, website/edit/page.tsx): the first screen is these ten numbered rows in two groups,
  with a tick or "Empty" where the part has such an idea (lib/edit-status.ts). "Add a section…" opens the Sections tab and "Settings"
  the Settings tab of the full list, which is as before, except "Name & category" moved from Business info to the top of Settings.
  The six-tile screen (8381a1b3) is replaced; "All pages & text" is in the Sections tab's Library and in the search box.
  tsc and eslint clean, 473 tests pass. Seen on a temporary page in a copy (removed) at phone width, English and Hindi: ten rows, no
  cut text, every row calls its part. NOT tried: inside the real editor signed in.
  After the deploy: all sites 200, /poster/website/edit 200, the new screen's words are in the shipped code and the old
  "More options" line is not. Still NOT seen signed in on a real account.
- STEP 2 DEPLOYED (6661bc71, owner: "Haan, deploy karo"): "Contact" is ONE place with four steps (website/edit/page.tsx CONTACT_STEPS, contactGo): Phone & WhatsApp,
  Address & hours, UPI & social, Buttons. Each step is that part's own screen, unchanged (the same frames, the same Save); the open part
  says "Contact · Step 2 of 4", shows the four steps with "Empty" where one is, and "Next: …" / "Done — back to the list" under the
  screen (with "Press Save on top first" while a change is unsaved). The "Next:" chips are gone for these four. On the first screen
  Contact says Empty when the phone part or the address part is. Tried in the REAL editor on a temporary page in a copy with every /api
  answer and the login faked (removed): all four steps by Next, a jump by the step buttons, Done, phone width, Hindi. NOT tried: the
  four screens inside their frames (they need a real login) and Save.
  After the deploy: all sites and /poster/website/edit 200, the new words are in the shipped code. Still NOT seen signed in.
- Two faults the owner found in Header → Menu & pages on @Radhe_Radhe (22 Dec 2026, screenshots), fixed and DEPLOYED (6c0c106f, owner: "Haan, deploy karo"):
  (1) "Add something under this" seemed to do nothing: its box opened under the whole list, out of sight on a long menu. It now opens
  right under that line (menu-list.tsx `add.at`, `addHost`), is scrolled into view and says "What do you want to add under “Features”?".
  (2) "Change its text and photos" opened "All pages & text" with every page listed and Home open, while the window showed the page he
  picked. It now opens THAT page alone: the editor's frame gets `&page=<slug>` (website/edit/page.tsx `textPage`, `soloText`; the part
  is titled "“Features” page"), and components/editor/card-editor.tsx `soloPage` shows only that page's sections, open, without the
  page row and the pages list; "Show all pages" brings the rest back. "All pages & text" opened any other way is as before.
  Tried in the real editor on temporary pages in a copy (removed): the box under "Products", a link added there, the frame's address
  and title for "Services", and the one-page view on a sample card at phone width. NOT tried: signed in, on a real card, with Save.
  After the deploy: all sites and /poster/website/edit 200, the new words are in the shipped code.
- Step 3 of the ten-name list, "About us" (owner, 22 Dec 2026: "Hamare baare mein wala kadam shuru karo"), DEPLOYED (13c7bf4d, owner: "Haan, deploy karo"; sites and the editor page 200 after it): name 4 on
  the first screen opens ONE place with two steps, "Your story & logo" (the `about` screen) then "Why choose us" (the `details`
  screen), each its own screen unchanged, with Next and Done like Contact. website/edit/page.tsx: `ABOUT_STEPS`, and `STEP_SETS` /
  `stepSetOf` now draw the steps of both Contact and About us. The row says "Empty" when either step is empty. The Sections list
  still has both entries. Tried in the real editor on a temporary page in a copy (removed), phone width: both steps, Next, Done, and
  Contact still as before. NOT tried: signed in, the screens inside the frames, Save.
- Step 4 of the ten-name list, "Offer / notice" (owner, 22 Dec 2026: "Haan, shuru karo"), DEPLOYED (8db63d77, owner: "Haan, deploy karo"; sites and the editor page 200 after it): name 8 opens ONE place with
  "1. A line on top, or a pop-up" (the notice box, unchanged, kept with its own button) and "2. A small offer tag on the banner"
  (card.site.banner.badge, the same field as Banner panel → Offer tag; shown at once in the window, kept with Save on top; a design
  that cannot draw it, bannerCan().badge, says so). The part is named "Offer / notice" everywhere. Tried in the real editor on a
  temporary page in a copy (removed), phone width: the cafe card (tag typed, seen on the banner, Save lit) and the bridal store
  (the "does not draw" line). NOT tried: signed in, Save, the notice box's own save.
- Step 5 of the ten-name list, plain and different names (owner, 22 Dec 2026: "Haan, shuru karo"), DEPLOYED (ab61146d, owner: "Haan, deploy karo"; sites and the editor page 200 after it): only words changed,
  in website/edit/page.tsx `LABEL` and lib/edit-status.ts `PART_NAME` (the "Next: …" lines, also read by site-finish.tsx). The four
  contact entries start with "Contact:" and the two about entries with "About us:", the same words as their steps; "Gallery: photos &
  videos" is "Photos & videos" (as on the first screen) and "Banners & photos" is "Banner photos & About picture"; "Google search
  (SEO)" is "Google search", "Custom domain" is "Your own domain", "Pages shown" is "Show or hide pages", "Reviews & Google link" is
  "Reviews". The editor's search still finds them by the old words (lib/editor-search.ts synonyms; "seo" tried). Seen in the real
  editor on a temporary page in a copy (removed), phone width: the Settings, Info and Sections lists. Card edit and the setup
  screens keep their own words. NOT tried: signed in.
- Step 6 of the ten-name list, "Next" under every part (owner, 22 Dec 2026: "Agla button wala kadam shuru karo"), DEPLOYED (8022210f, owner: "Haan, deploy karo"; sites and the editor page 200 after it):
  website/edit/page.tsx `PART_FLOW` is the first screen's order with each step of About us and Contact in its place (header, banner,
  products, about, details, gallery, reviews, you, where, links, buttons). The button at the very end of an open part says "Next: …"
  and opens the next one; after Contact's last step, "Done — back to the list". It replaces the button the two step sets had under
  their frame. Not on another page's banner, and not on parts outside the list (offer, colours, settings). Walked in the real editor
  on a temporary page in a copy (removed), phone width: all eleven, then the list. NOT tried: signed in, with an unsaved change.
- The Banner screen made plain (owner, 22 Dec 2026, screenshot of @Radhe_Radhe: "bada confusing hai, samajh hi nahi aa raha"),
  DEPLOYED (6f3b878c, owner: "Haan, deploy karo"; sites and the editor page 200 after it). It showed the name twice, Computer / Phone twice, four "Next:" buttons, a row of page chips with a scroll bar, the guide
  and only then the steps. Now: the heading, "Banner of which page: [Home ▾]" (a select, BannerPageBar), one line "What do you want to
  change? Tap a row.", the guide button, the six steps. StepShell (also the Products panel) no longer draws its own Computer / Phone
  switch (the top bar has it) nor the second title; the related buttons are not drawn over the Banner (its photos and offer are its
  own steps), and elsewhere their label is "Related:", not "Next:" (that is now the button at the end). Nothing removed from the
  steps. Seen in the real editor on a temporary page in a copy (removed), computer width: guide and list, the page select picks
  "Menu" and back. NOT tried: signed in, phone width, the Products panel by eye.
- The Products / Services screen made plain the same way (owner, 22 Dec 2026, screenshot of @Radhe_Radhe: "service page bhi
  confusing bana hua hai"), DEPLOYED 23 Dec 2026 with 3c623139. On a business whose word is "Services", step 2 and step 3 were both named "Services": step
  3 is now "More lists, without prices" and step 2's line says it is the main list with prices (catalog-panel.tsx). The related
  buttons are not drawn over Products and Header either (as over Banner). Both panels (Banner, Products) now open with every step
  closed (StepShell firstOpen ""), so all the rows are seen at once; the first-visit guide is as before. Seen in the real editor
  on a temporary page in a copy (removed), computer width, on the AC-repair card. NOT tried: signed in (the test copy's fake login
  showed "Please log in." from the Products screen inside), phone width. NOT changed: the Products screen inside says "Add plan" from
  the business category while the editor's heading comes from the card's category (two sources) — tell the owner, fix on his word.
- Editor review, night of 22 Dec 2026 (owner: "pencil dikha rakhi hai par samajh nahi aa raha" + "sabhi pages ka review karein, confusing na rakhein"). DEPLOYED 23 Dec 2026 (3c623139, owner: "Haan, deploy karo"). All in `website/edit/page.tsx`:
  - The small screen of one Home-page section (the sheet): a line saying what it is, the main button is the coloured one and says what it changes ("Change this section's words & photos", "Change: Key figures"), a line under it saying a form opens, "Design of this section", "Move or hide this section", a "Back to all the sections" link; every word in Hindi too.
  - `LABEL_HI` + `lab(k)`: the names and lines of every part in Hindi (lists of the four tabs, open-part title, Related chips, Next button, "is empty"). Before, a Hindi screen had English titles over Hindi words. The four tabs, "91% ready / 4 to fix", "top to bottom", "Review one by one", "Library" (now "More places"), the fixed rows' lines and "Section designs" also have Hindi.
  - The "Related:" chips are not drawn on any part of the first screen's list (PART_FLOW): each has "Next" at its end. Whole-website parts (Offer, Colours, Settings rows, All pages & text, Banner photos) keep them.
  - Looked at, left as is: Gallery, Reviews, Contact steps, Offer, Colours & fonts, Google search, Name & category, Own domain, Website on/off, Show or hide pages. Not changed: design names in the pickers ("Card grid", "One neat row") and section kinds ("Key points · 4") are English only; the screens inside frames keep their own words.
  - Tested in the test copy with fake data, Hindi, computer width only. Not tested: English screen by eye, phone width, signed in, Save.
- "All pages & text" screen made plain, 23 Dec 2026 (owner: "saare pages aur text wali screen saaf karo"). DEPLOYED 23 Dec 2026 (ba67208d, owner: "Haan, deploy karo"). `card-editor.tsx` (PageSections, the pages box) + `block-editor.tsx` (a section's bar):
  - The box on top: "Your website's pages" + three numbered steps (tap a page, tap a section, change and Save); the page chips keep the jump and the drag, under a line saying what they are.
  - A page's row when closed is ONE row: number, whole name, "5 sections · tap to change its words and photos". Before: number pill, a name box, two arrows, bin and "Open · 5" on one row cut the name to "Produ". The name box and "Move page up / Move page down / Remove page" (words on the buttons) are inside the open page. Nothing removed.
  - Inside a page: "Sections of this page, top to bottom"; a section's bar has its heading on the whole width (two lines when closed) with its kind under it, not beside it.
  - The card editor (Card tab) uses the same two files, so it gets the same rows.
  - Tested in the test copy on a sample card at phone width (400 and 480), English: open/close, move a page (the open page stays open), a section opens, `?page=` alone still hides the page row. Not tested: Hindi by eye, inside the website editor's frame, signed in, Save, drag.
- "Style & tone" screen (Edit → Design), 23 Dec 2026 (owner: "Style aur andaaz wali screen dekho"). DEPLOYED 23 Dec 2026 (6de94860, owner: "Haan, deploy karo"). `poster/site/choose/page.tsx`: opened from the editor (`?taste=1` or `?all=1`) the screen now has "← Back to the editor", its own title ("Style & tone" / "Change the whole layout") and a line saying nothing changes on the website; with `?taste=1` the two questions show alone until answered or skipped. Before, they opened on top of "Your website is ready — three small steps" with no way back. Opened any other way the screen is as before. The questions card itself (taste-questions.tsx) was looked at in Hindi at phone width and left as is. Not tested in a browser: the page itself (it needs a signed-in account with a website; in the test copy it sends a fake account to /poster/site/order) — only tsc and eslint.
- "The part I tapped is the part that opens, and the screen shows it", 23 Dec 2026 (owner: "jis portion pe click kare wahi portion khule, top bottom show hoke confuse na kare … page khul gaya upar se"). DEPLOYED 23 Dec 2026 (4e70285e, owner: "Haan, deploy karo"). `card-editor.tsx` + `embed-pane.tsx`:
  - Found: the text screen inside Website edit's frame opened a section with `?block=` and called scrollIntoView INSIDE the frame; the frame is as tall as its screen, so nothing moved and the owner saw the top of the list of every page.
  - New message `embed-at { y }` (card-editor `flash` → EmbedPane): the page outside scrolls so the opened place shows, under the website window on a phone, under the top bar on a computer. Said twice (at once and after 0.7 s, when the section has its full height).
  - `?block=` with `?only=pages`: that ONE section shows, open (`soloBlock`, PageSections `onlyBlock`), under "This section, on the “Home” page" with "Show the whole page" (which leads to the one-page view, and that to "Show all pages"). The card editor (no `only=pages`) is as before.
  - Tested in the test copy: a page chip tapped inside a frame scrolled the outer page to that page (its top 96 px from the top); `?block=` shows one section, open, the pages box hidden. Not tested: the two together inside the real editor (the frame needs a signed-in card), a phone with the website window on top, Hindi.
- Same rule ("the thing I tapped is what shows") in the other forms, 23 Dec 2026 (owner: "Haan, shuru karo"). DEPLOYED 23 Dec 2026 (17e6979f, owner: "Haan, deploy karo").
  - `embed-mode.tsx` `showPlace(el)`: inside Website edit's frame it sends `embed-at` (the page outside scrolls), alone it scrolls this page.
  - Products (`poster/products/page.tsx`): a product tapped far down the list opened its form at the top of the screen, out of sight, with no scroll at all. Now the form that opens (edit or add) is brought into view.
  - Reviews (`poster/testimonials/page.tsx`): its two scrollIntoView calls go through `showPlace`.
  - Banner / Products-Services (`StepShell` in banner-panel.tsx) and Header (header-panel.tsx), the list of rows: a row tapped while a tall row above it was open slid off the screen when that row closed. Now the opened row is brought under the top bar (`data-step`, same 96 px rule as the guide's Next).
  - Looked at, nothing to change: Contact and About steps (one form each, opens from its top), the editor's "Next" (the next part opens from its top), the section sheet.
  - Tested in the test copy, Hindi, computer width: Banner, Header and Menu lists — first row open (621 to 998 px tall), last row tapped: it ends 97 to 135 px from the top, open. Not tested: Products and Reviews forms inside the frame (they need a signed-in account), phone width.
- The round "?" button (help-dock.tsx), 23 Dec 2026 (owner: "question mark ke chaaron taraf circle, upar Share screen, neeche chhota Help"). DEPLOYED 23 Dec 2026 (5f79606b, owner: "Haan, deploy karo"; the media worker restarted). A brand ring around it on every screen; on Home (/poster) only, "Share screen" in a pill over it and a small "Help" under it. The words are not on the other screens: there they would cover the work (the owner said "home pe"). Same tap, same sheet. Tested in the test copy at phone width, English, fake login. Not tested: Hindi by eye, signed in.
- Daily poster headings, 23 Dec 2026 (owner: "kitaabein subah chupchaap jagaati hain — bade ajeeb header … product ke according heading ho … jo instruction lagi hai usko hatao"). DEPLOYED 23 Dec 2026 (5f79606b, owner: "Haan, deploy karo"; the media worker restarted). Three causes found, all in the words given to the writer:
  - `bridge/poster-engine.mjs` `TRADE_LINE` said "a thought for the day, never an advertisement, never a product mention" → poetry that fitted no business. Now: both lines are about THIS trade and what it gives its customer, and may gently sell; trade examples (`TRADE_EXAMPLES`) in place of the thought examples when the trade is known. A festival day and a business with no trade keep the old words.
  - The same file kept the day's lines per trade GROUP while the prompt named the trade: the first business of a group to ask set the lines for every other trade in it. The file name now carries the trade too (and "-t2", so today's old lines are not used). Cost: one small text call per trade per day in place of one per group.
  - `productLines`: its tone examples were Shubhora's own lines ("One link, your whole business", "Customers don't wait") and came back on other products' posters. Now neutral examples and "about THIS product only — never an app, a link, a website". Its cache key has "|2": each product's lines are written once more.
  - A day without a product on which the AI look still puts the business's product photo in the scene: the words are that product's (`shown` in renderSignaturePoster), unless the day has its own heading from the month plan.
  - `src/lib/content-plan.ts` (the month plan's writer): "greeting" is no longer "a thought for the day"; a new rule says the title is about what that day's poster shows, never an app / link / "one link" unless that is the product.
  - NOT changed: the Sunday card poster's fixed line "एक लिंक पर पूरा बिज़नेस"; posters and month plans already made (a month plan keeps its titles until it is written again). No real poster was made with the new words: the copy has no AI key. tsc 0, 473 lib tests and the bridge tests pass.
- Poster headings are written to SELL, 23 Dec 2026 (owner: "we want to sell the product, chahe Shubhora ho ya uska apna product … attract kare, pinch kare, click karke lead generate kare"). DEPLOYED 23 Dec 2026 (5f79606b, owner: "Haan, deploy karo"; the media worker restarted). On top of the note above, same three writers (`signatureLines` and `productLines` in bridge/poster-engine.mjs, the month plan in src/lib/content-plan.ts): h1 / title PINCHES (a want or small worry the customer already has, in their words), h2 / sub says what the business or product does about it and ends with a call to act (call, WhatsApp, ask, order, visit); the caption's last line asks to act too. `SELL_RULES`: honest only — no made-up scare, fact, number, free thing or guarantee. Examples are now pairs "h1 → h2". Cache keys moved to "-t3" / "|3". Festival days are unchanged. No real poster made with these words (no AI key in the copy); tsc 0, 535 tests pass.
- Sunday card poster's lines, 23 Dec 2026 (owner: "Sunday card poster ki line bhi badal do"). DEPLOYED 23 Dec 2026 (4c91c450, owner: "Haan, deploy karo"; the media worker restarted). `bridge/poster-engine.mjs` renderSignaturePoster, card day: the fixed "एक लिंक पर पूरा बिज़नेस / One link, my whole business" is gone. h1 now names what THIS card really has, from cardFacts ("दाम, पता, समय — सब यहीं" / "Prices, address, timings — all here"; with fewer than two such things: "हम तक पहुँचना एक टैप दूर" / "Reach us in one tap"); h2 = "एक टैप में कॉल या WhatsApp — अभी खोलें" / "Call or WhatsApp in one tap — open it now". No AI call, no cost. The small line "मेरा डिजिटल कार्ड" and the chips are as before. Not seen on a real poster (next one is made on Sunday 27 Dec 2026); syntax check and the 62 bridge tests pass.
- Share-screen button, 23 Dec 2026 (owner: "Share screen aur Help round ke andar hi likh do, transparent rahe, upar cross ho; site khole ya refresh kare to aa jaye"). DEPLOYED 23 Dec 2026 (4c91c450, owner: "Haan, deploy karo"; the media worker restarted). `src/components/poster/help-dock.tsx`: one 68 px round button on every screen, see-through (60% surface), with a screen-share icon and the words "Share screen" + small "Help" inside it (Hindi: "Screen share" + "मदद"); the pill over it and the word under it are gone. A small cross on its corner puts it away for this visit only (plain state, nothing stored: a refresh or opening the app again brings it back). Seen in the test copy at 375 px on /poster: shows, the cross hides it, a reload brings it back, a tap opens the help sheet. Not seen signed in or on a real phone.
- Where a poster's tap goes, 23 Dec 2026 (owner: "poster dabane par lead kahan jaati hai, woh jaanch lo", then "Haan, lagao"). DEPLOYED 23 Dec 2026 (9bca69cd, owner: "Haan, deploy karo"; the media worker restarted). Found: the poster is a picture; the tappable things are in the caption (phone number, the card link, the joining link; on Google the Call button). A lead row is written only by the card's form, its AI chat or a booking; a tap on Call / WhatsApp is only a click count, no name or number is kept. Built: the card link under a poster is now `/c/<user>?view=card&src=poster` (bridge/social-autopost.mjs cardLinkFor + src/lib/poster-server.ts cardLinkFor; `cardLinkFix` rewrites the link in a caption written earlier), and src/lib/owner-numbers.ts has an eighth source bucket "poster" ("Daily poster" / "रोज़ का poster") that the Numbers screen shows. Channel (WhatsApp / Facebook) is not kept apart for such a visit. Not done, offered: the caption's link line still says "My digital card" (not the heading's call to act); a WhatsApp / Call tap still makes no lead. Not tested on the live site; tsc 0, 535 tests pass.
- "Super app" round 1, 23 Dec 2026 (owner: "ek super app — saari services ek platform par … ek saath banao, ek baar deploy"). DEPLOYED 23 Dec 2026 (81bb19ad; the owner asked for one deploy of the whole build). Finding first: bill / GST invoice, estimate, udhaar with reminders, UPI QR, stock, purchase + supplier dues, expenses, profit reports and loyalty points ALREADY existed, but only inside the paid Mobile shop add-on (src/app/poster/mobile, src/lib/mobile*.ts, tables ms_*). So nothing was rebuilt:
  - **"Bills & accounts" / "बिल और हिसाब" for every trade** = the same screens in a "general" mode. `shopOpen(ownerId)` in src/lib/mobile-server.ts is the ONE gate: the Mobile shop add-on → "mobile" (as before); any other account with a running paid plan (`ownerPlanExpiry`) → "general"; else 403 "works with a running plan". `MsAccess.general` goes out with every API answer; the client keeps it (src/components/mobile/general.tsx `useGeneral`, `shopLabel`; src/app/poster/mobile/layout.tsx learns it once per visit). General mode hides: repair jobs and their settings / staff right / commission, the phone item kind + IMEI, "fits which phones", the category list (category "other", HSN typed by hand), old-phone exchange, the mobile guide; help steps and the start list drop their phone-only lines. Home → "Everything in your app" has a "Bills & accounts" tile. No migration. The URL is still /poster/mobile.
  - **Website order cart** (src/components/site-adv/cart.tsx): on "Send order on WhatsApp" the same order is also saved by the new public route /api/shop/order as a Customers (CRM) row — source "form", src "website-order", tag "order", value = the total — with a push to the owner; an optional mobile-number field was added. No payment then; "Pay online" beside it was built on 28 Dec 2026 (see the top).
  - **Offer to everyone / festival wishes** (`customersOf`, src/lib/customer-send.ts) now skip rows tagged "team" or "personal".
  - Found, not changed: an incoming WhatsApp message already makes a lead (bridge `wa_log_message`, Cloud `logCloud`), so only a phone CALL tap makes none; /api/leads/submit does not dedupe by phone; "offer to everyone" still reaches the newest 150 only; the AI phone receptionist is built but its number is not set up; quotations with per-line GST live in Bills & accounts (estimate), the CRM quote has one GST %.
  - NOT tested signed in (the copy has no real account): opening Bills & accounts as a non-mobile paid account, making a bill there, the cart's saved order. tsc 0, 535 tests pass.
- "Super app" round 2, 23 Dec 2026 (owner: "jo is round mein nahi bana, woh bhi bana do"). DEPLOYED 23 Dec 2026 (6c72d507). Built two of the four left over:
  - **One person, one lead**: `mergeIntoLead` (src/lib/lead-in.ts) — a form / popup lead (/api/leads/submit) or a website order (/api/shop/order) from a mobile number the owner already has goes into that lead (matched on the last ten digits; new words on top with the day, unread = 1, an order adds its tag and value) and no second row is made. New form leads store the number as +91…. /api/contact, google-check and bookings still insert as before.
  - **Offer to everyone goes round the whole list**: still 150 a send and 3 sends a day, but each send starts where the last one stopped (`owner_prefs.crm.offerNext`, `blast({ from })` in src/lib/customer-send.ts); the screen says how many are left and to send again. Until now every send went to the same newest 150.
  - NOT built, and why: (1) a payment gateway for a business's own customers — each business needs its own Razorpay (or other) account and keys, or Shubhora must hold customers' money (Razorpay Route + KYC); that is the owner's business decision, UPI link / QR stays. (2) a lead from a phone CALL tap — the website cannot know who dialled; it needs the AI phone receptionist's number (provider number + Apache proxy + phone_lines row), which only the owner can buy and set up.
  - Not tested signed in. tsc 0, 473 lib tests pass.
- Offer to everyone, FIX of round 2, 23 Dec 2026. DEPLOYED 23 Dec 2026 (78b80435, owner: "Haan, deploy karo"; live check: all sites 200, bridge files unchanged). Not tested on a signed-in account. Fault (found by the "Shubhora web site" session, confirmed in the code): the place reached was one number for every message and the list wrapped round, so with 200 customers the second send reached 50 new people and 100 a second time, and the screen said "50 left" for ever; a second send could also run beside the first. Now src/lib/offer-round.ts (`planOffer`, pure, 8 tests in offer-round.test.mjs for 100 / 200 / 400 customers): the place is kept per message (`owner_prefs.crm.offerRound` = key of the words, how many reached, busy until); the same words go on to the next 150 and stop at the end ("Every customer already got this message"); new words start from the first customer; a send while the last is still going out is refused with the minutes to wait; if the place cannot be saved nothing is sent. `blast` no longer wraps. The old `crm.offerNext` is ignored. tsc 0, 481 lib tests pass; not tried on a real account.
- Super app round 3, 23 Dec 2026 (owner's decisions the same day). DEPLOYED 23 Dec 2026 (efd4b6b5, owner: "Haan, deploy karo"; live check: all sites 200, /poster/mobile/settings 200, /api/mobile/online-pay 401 without login, /api/mb/pay 404 on an empty body, bridge files of other sessions unchanged). Checks: tsc 0, eslint 0 errors, lib tests 481, bridge 62; the three new bill designs were looked at in a test copy (sample GST bill, A5). NOT tested on a signed-in account; the Razorpay part was never run against Razorpay (no keys here).
  (1) Own Razorpay per business — "har user ka apna Razorpay account, hamare account se link nahi": `src/lib/merchant-pay.ts` (Key Secret sealed with AES-256-GCM in `owner_prefs.crm.onlinePay`, key made from SUPABASE_SERVICE_ROLE_KEY — changing that key means every shop connects again), `/api/mobile/online-pay` (owner only: GET / PUT checks the keys with Razorpay / DELETE), Settings → "Online payment" card (`src/components/mobile/online-pay-card.tsx`), the customer's bill link `/mb/<id>` shows "Pay online" (`pay-online.tsx` → `/api/mb/pay` makes a Razorpay Payment Link for the balance → Razorpay sends the customer to `/api/mb/paid`, which ASKS Razorpay whether the link is paid and for this bill, then writes the payment on the bill once and pushes the owner). No webhook: a customer who pays and closes the page before coming back is not written by itself — the owner sees it in Razorpay and uses "Take payment". Bills only; the same keys serve the website's cart since 28 Dec 2026 (built, off, see the top).
  (2) Four bill designs, owner picks one (Settings → "Bill design"): `MsSetup.billStyle` classic / tax / modern / letter (`BILL_STYLES` in `src/lib/mobile.ts`), drawn by `Sheet` in `src/components/mobile/receipt.tsx` on A5 / A4 and on the customer's link; a 58 / 80 mm roll always prints the old slip. With GST on, the three new ones carry both GSTINs, place of supply, HSN, taxable value and tax per line, a rate-wise tax table, total in words, signature line. Still to be shown to the owner's CA.
  (3) One lead per number now also for the company contact form (`/api/contact`), the free Google check (`/api/google-check`, follow-up task points at the old lead) and a website booking (`/api/book/[username]`, tag "booking") — `mergeLeadId` in `src/lib/lead-in.ts`. The card chat keeps its own per-conversation key.
  (4) Caption link line: "My digital card" → "Everything about us, in one place" / "हमारी पूरी जानकारी, एक जगह" (bridge/poster-caption.mjs, src/app/poster/page.tsx; the two small labels in bridge/poster-engine.mjs). The owner offered "super app"; not used on a business's own poster because its reader is that business's customer. The Sunday card poster keeps "मेरा डिजिटल कार्ड" (it shows the card itself).
  (5) AI phone receptionist screen: a warning to forward a BUSINESS number only (owner: personal callers must not fill the CRM). The line itself still needs a telephony provider account and number — not set up.
  (6) Who gets "Bills & accounts": owner will decide with the package review; the gate (`shopOpen`) is unchanged.
- Super app round 4, 23 Dec 2026 (after a look at Odoo's 51 apps and its open demo; owner: "Haan, top 3 banao"). DEPLOYED 23 Dec 2026 (8523a050, owner: "Haan, deploy karo"; live check: all sites 200, /poster/mobile/recurring 200, /api/mobile/recurring 401 without login, /api/mb/accept 404 on an empty body, cron 401 without its key). Checks: tsc 0, eslint 0, lib tests 487 (6 new), bridge 62. Nothing run on a signed-in account; the new screens were not opened in a browser.
  (1) Recurring bills — fees, rent, tiffin, a yearly service: `src/lib/recurring.ts` (pure, tested: plan, first / next bill day), `recurring-server.ts` (plans in `owner_prefs.crm.msRecurring`, `runPlans` makes the due bills with client id `rec-<plan>-<day>` so a day is never billed twice, sends each on WhatsApp, pushes the owner), `/api/mobile/recurring`, screen `/poster/mobile/recurring` (tile "Recurring bills" on the Bills home). It runs inside the existing daily cron `/api/cron/mobile-remind` (11:00 IST) — no new server cron. A shop whose plan ran out is skipped. Day of month is 1–28.
  (2) GSTR-1 data for the CA: reports already had the sales register, HSN summary and Tally files; added `gstr1` to `buildMsReport` (B2B bill by bill and rate by rate, B2C summed by place of supply and rate with returns taken off, credit notes of registered customers) and one CSV, `msGstr1Csv`, as a button on Reports → "Share and download" when GST is on. It is the data, not the government's JSON upload file.
  (3) Estimate accepted by the customer: the estimate's link `/mb/<id>` has "Accept this estimate" (`accept-estimate.tsx` → `/api/mb/accept`): the estimate becomes a bill as the shop's own "Make the bill" does (client id `est-<id>`, so twice = the same bill), the owner gets a push, and the customer lands on the bill where the UPI QR / "Pay online" is. An estimate with an IMEI item is not accepted online (the shop must pick the phone). There is no switch to turn this off.
- Super app round 5 — "More tools", 23 Dec 2026 (owner, after the full list of Odoo's 51 apps: "Jo nahi hain, woh bhi bana do"). DEPLOYED 23 Dec 2026 (6d8900c8, owner: "Haan, dono karo") and migration 0121 RUN the same day (Supabase SQL editor, "biz records ready"). Live check: all sites 200, /poster/biz and /poster/biz/ticket 200, /api/biz 401 without login, /f/<paid username>/ticket 200 with its form, 404 for an unpaid account, a wrong id and a tool that is not public. No record was made; nothing tested signed in. Checks: tsc 0, eslint 0 errors, lib tests 493 (6 new in biz.test.mjs), bridge 62. No screen was opened in a browser; nothing run against the database.
  ONE engine for thirteen small tools, so they all look and work the same: `src/lib/biz.ts` is the list (`BIZ_APPS`: kind, names, note, statuses, fields; pure, tested) — a new tool is a new entry there and nothing else. Table `biz_records` (`supabase/migrations/0121_biz_records.sql`, additive, RLS on with no policy = server only). API `/api/biz` (owner's records; gate = `shopOpen`, a running plan). Screens `/poster/biz` (tiles in three groups; Home tile "More tools") and `/poster/biz/[kind]` (list, form made from the fields, status, search, WhatsApp, copy link, answers under a record, salary slip print).
  The tools: Complaints (ticket), Events (+ registrations), Feedback forms (+ answers), Courses (+ students), Rentals, Leave, Duty roster, Salary slips (simple: no PF / ESI), Hiring (+ applicants), Projects & tasks, Approvals, Notes & how-to, Documents (a list with links and expiry dates — no file upload).
  Customer side: `/f/<username>/ticket` and `/f/<username>/<event|survey|course|job>/<id>` (`src/app/f/...`, `src/components/biz/public-form.tsx`) post to `/api/f` — public, same-origin, rate-limited, honeypot; only the fields marked `pub` are read; the person also lands in Customers (one lead per number, src `tool-<kind>`) and the owner gets a push. An event with seats refuses when full.
  NOT built, and why: Email marketing and SMS marketing (each needs a paid sending provider; SMS in India also needs DLT registration — owner's decision), e-Sign (a legally valid signature needs an Aadhaar eSign provider), Blog (belongs inside the website editor — its own piece of work), Team chat (staff already use WhatsApp).
- 23 Dec 2026 (owner: "haan, poster ke samay wala sudhaar bana do"): a timed posting run that starts before its own India time posts
  nothing (bridge/post-slot.mjs, used by bridge/social-autopost.mjs). PM2 starts every job once when it restarts itself; on 23 Dec the
  server's nightly update did that at 10:04 AM and the 1 PM and 7 PM runs ran then (0 accounts had picked those times, so nothing went
  out). A late start still posts, last_auto_post keeps it to one a day; `--now` posts by hand before the time. 5 tests, one of them
  checks that ecosystem.config.cjs and the slot times agree. DEPLOYED 23 Dec 2026 (owner: "haan, deploy karo"); on the server the check
  gives "wait" for 1 PM and 7 PM at 10:04 AM. Not yet seen in a real restart.
- 23 Dec 2026: "Bills & accounts" and "More tools" are also in the computer sidebar (Quick open, `src/components/poster/nav.tsx`) — the owner did not find the tools on a computer because Home's grid "Everything in your app" is far down the page. DEPLOYED 23 Dec 2026 (6bf4b7fd, owner: "Haan, deploy karo"; live check: all sites 200, the new names are in the shipped code).
- Super app round 6 — the Odoo items we only half had, 23 Dec 2026 (owner: "jo adhoore hain woh poore karo"). DEPLOYED 23 Dec 2026 (e856d145, owner: "Haan, deploy karo"; live check: all sites 200, /poster/mobile/ledger and the three new tool screens 200, /api/mobile/ledger 401 without login). Checks: tsc 0, eslint clean, lib tests 497. No screen opened in a browser; nothing run signed in. No migration.
  Built: (1) three more entries in `BIZ_APPS` — Staff records (Employees), Timesheet (hours x rate), Tables & kitchen orders (restaurant; `print: true` prints a kitchen slip from `/poster/biz/table`). (2) Customer account / khaata: `src/lib/ledger.ts` (pure, tested), `/api/mobile/ledger?phone=` (right "reports"), `/poster/mobile/ledger` (WhatsApp, print, Excel), tile on Bills & accounts. (3) "Profit & loss (for CA)" file on Reports (`msPnlCsv`; amounts are numbers so a loss is not written as text).
  NOT built, each needs the owner's decision first: online checkout for the website cart (it changes every customer website's order sheet, and the bill must take prices from the server, not from the browser; built on 28 Dec 2026, see the top); auto-debit subscriptions (Razorpay Subscriptions on the shop's own account); long custom marketing flows; the phone receptionist's telephony number; a balance sheet (needs opening capital, assets and loans, which the app does not hold).
- "All tools" screen — step 1 of the UI roadmap, 23 Dec 2026 (owner: every feature must be seen, with the NUMBER of tools and a line on what each does). DEPLOYED 23 Dec 2026 (58b507d7, owner: "Haan, deploy karo"; live check: all sites 200, /poster/tools 200). Checks: tsc 0, eslint clean, lib tests 499; opened in the test copy at phone width (count, groups, cards, search all right). Not seen signed in.
  `src/lib/tool-catalog.ts` is the ONE list of every tool (7 groups, 56 tools on 23 Dec; the small tools come from `BIZ_APPS` by themselves) — `TOOL_COUNT` is its length, never typed by hand. A new screen = a new line there. Screen `/poster/tools` (count, group chips, search, one card per tool with a one-line benefit). Doors: sidebar "All tools · N" (first in Quick open) and "See all N tools" on Home's grid.
  Roadmap still to do, in the owner's order: 2 Home (count strip under the website card, grid higher, a few words under each tile) · 3 sidebar in groups with counts, one language · 4 locked tools shown greyed with "what it does" · 5 the same page on the public site. The owner's "any 2 tools, the rest free" offer is ONLY an idea (owner, 23 Dec: "soch rahe hain, abhi kuch nahi karna") — do not build or price it.
- UI roadmap step 2 — Home, 23 Dec 2026 (owner: "Haan, step 2 banao"). DEPLOYED 23 Dec 2026 (189aed7f, owner: "Haan, deploy karo"; live check: all sites 200, the new words are in the shipped code). Checks: tsc 0, eslint clean; the grid opened in the test copy at phone width, English and Hindi. Home itself was not opened signed in, and not at computer width.
  `QuickGrid` (`src/components/poster/home-parts.tsx`) now sits right under the day's four actions (it was the last thing on Home), is headed "N tools in your app" + "See all", and every door is a row with a few words on what it does; the last cell says "+ N more tools" (N = TOOL_COUNT minus the doors shown) and opens /poster/tools. Two columns on a phone, three from xl.
- UI roadmap steps 3, 4 and 5 together, 23 Dec 2026 (owner: "ek baar poora bana lo phir ek saath deploy karo" — build every step, ONE deploy). DEPLOYED 23 Dec 2026 (168d5ac7, owner: "Haan, deploy karo"; live check: all sites 200, /poster/tools and /all-tools 200, /features shows the button, the sitemap has the page). Checks: tsc 0, eslint clean, lib tests 500. Seen in the test copy at computer width, not logged in: the sidebar groups (open / close), /poster/tools, the public page. NOT seen: the locks (they need a logged-in account without a plan), anything signed in.
  Step 3 — sidebar (`src/components/poster/nav.tsx`): below the five tabs, "All tools · N", then the seven groups of `TOOL_GROUPS` each with its count; a group opens on a click and the group of the open screen opens by itself (`toolAt`); My plan / Settings / Franchise panel stay at the foot. The trade group lists only the shop modules the account has. The old flat "Quick open" list is gone.
  Step 4 — locks (`/poster/tools`): an account with no running plan and no Mobile shop add-on (`usePlan().plan === "free"` and not `useShopModules().mobile`, the client's reading of `shopOpen`) sees the tools of `needsPlan` (Bills & accounts and the small tools) greyed with "In a plan"; a tap opens a sheet with what the tool does and a button to /poster/plan; a strip on top counts them. Nothing about who gets what was changed — the gate is still `shopOpen` on the server.
  Step 5 — public page `/all-tools` (`src/app/(marketing)/all-tools/page.tsx`, in the sitemap, linked from /features). NOT `/tools`: that address belongs to `(dashboard)/tools`.
- Blog and Referral, 23 Dec 2026 (owner: "Blog aur Referral bhi bana do"). DEPLOYED 23 Dec 2026 (4940f5ff, owner: "Haan, deploy karo"; live check: all sites 200, /poster/biz/blog and /refer 200, /blog/<username> 200, unknown name 404, /all-tools says 58 tools).
  FOUND AFTER THE DEPLOY (the "Shubhora web site" session): on a business's own domain /blog now shows an empty "No articles yet" page where it used to show the site's own "blog" page or the card (seen live on astroauragurukul.com/blog and jaidevrajwal.com/blog). FIXED in bd83a05a, DEPLOYED with fe5d5bef (live: both domains' /blog show the website again, a wrong /blog/<id> there answers 307 to "/"): `ownBlogShows` (lib/biz.ts) — the blog page shows the tool's blog only once an article is published; until then it renders `CardPageView slug="blog"` with the card's metadata, exactly as before; a wrong /blog/<id> on such a domain goes to "/" in place of the platform's 404. Test added (502). Checks: tsc 0, eslint clean, lib tests 501. NOT opened in a browser (the public pages need real records, which the test copy does not have) and nothing run signed in. No migration (both use `biz_records`).
  Both are entries in `BIZ_APPS`, so they are on "All tools" (58 tools) and in the sidebar by themselves.
  Referral ("Refer & earn", kind `refer` + hidden `refer_join`): the owner makes an offer (reward for the one who brings, reward for the friend, rules) and shares `/f/<username>/refer/<id>`. A customer who joins gets a link of their own (`?by=<their record id>`, shown with WhatsApp / copy in `public-form.tsx`); a friend who joins from it is saved with `data.by` / `data.byName` — `/api/f` keeps `by` only when that record is of the same offer and not the person's own number. Under the offer the owner sees every person, who brought them, a green "brought N", and marks Bought / Reward given. Each one also lands in Customers ("— brought by X"). The reward itself is given by hand: nothing is taken off a bill by itself.
  Blog (kind `blog`): title, article (up to 12,000 letters; an empty line = new paragraph, "## " = heading), photo link, date; Draft / Published. Public, open to search engines: `/blog/<username>` and `/blog/<username>/<id>` (`src/app/blog/...`, `src/lib/blog-server.ts`, BlogPosting JSON-LD). On the business's OWN domain `proxy.ts` sends `/blog` and `/blog/<id>` there (header `x-blog-own`, so links stay on that domain) — before this `/blog` on such a domain showed the card.
  Not built: a "Blog" link in the website's own menu / footer (website editor work), the blog in the site's sitemap, AI writing of articles (it spends credits — the owner's decision), photo upload (a link only).
- Whole-app review, 23 Dec 2026 (owner: "poora UI review karo as a senior developer… har cheez ka ek sense ho… tools ko neeche rakhiye… kya saare apps interlinked hain"). DEPLOYED 23 Dec 2026 (fe5d5bef, owner: "Haan, deploy karo"; live check: all sites 200, bridge files unchanged, /all-tools shows the new names). Checks: tsc 0, eslint clean, lib tests 503. Seen in the test copy, not logged in: the phone's bar with Tools · 58, the new group order on the All tools screen and in the sidebar. NOT seen: everything that needs a login (the customer's Bill / Khaata buttons, the name suggestions, the prefilled bill).
  Applied — menu and names: (1) the phone's bottom bar has "Tools" with the count, before "Me" (`nav.tsx` `phoneTabs`; a tool's own screen lights it; labels go a size down at six tabs). (2) Groups in the order of a shop's day: Posters & videos, Customers & sales, Bills & accounts, Website & card, Made for your trade, Your team, Your office. (3) BUG fixed: "WhatsApp AI assistant" pointed at /poster/leads, which sends you to Customers — it is /poster/leads?tab=wa now. (4) Plain names in the one list: Customers (no "CRM"), Teach my AI, Answers to approve, Automatic messages, Show up on Google, Run an ad, Month plan, Card & website, Repeat bills, Work hours; Home says "Open Customers". (5) Blog sits with the website, AI Manager with the team. (6) No two tools share an icon in a confusing way (test allows three repeats).
  Applied — data that fills itself: (7) a customer's screen has "Bill" and "Khaata" when Bills & accounts is open on the account (`crm/customer.tsx`), carrying the name and mobile. (8) /poster/mobile/bill takes `?name=&phone=`. (9) Billing's mobile lookup falls back to the name in Customers when the number was never billed (`api/mobile/customer`). (10) Small tools: the Name box suggests Customers (from two letters, `/api/crm/leads?q=`) and, in the team tools, the Staff records; a tap fills name and mobile. (11) "Make bill" on a table order and on any customer-side record that has an amount.
  Found and NOT changed (each needs its own decision or is larger): page titles still differ from the list in places (Social media / Connections / Reports / Settings of the shop); "Business" tab is the partner side and reads like the business tools; Me repeats six tools; billing items and website products are two lists (no import); five separate staff lists (team logins, AI Manager, Staff records, karigars, team members); CRM Sales / Quotations and Bills & accounts are two billing systems; salary paid does not become an expense; a record added by hand in a small tool does not reach Customers; shop settings ask again for phone, address, GST and UPI that the card has; no logo on the bill; website order cannot become a bill; Home does not show today's sale / udhaar / low stock.
- Bills & accounts — the logo on the bill and shop settings that fill themselves, 23 Dec 2026 (owner, in the "Shubhora web site" session: "bill पर logo और settings वाले छोटे काम शुरू करो"). DEPLOYED 23 Dec 2026 (8b1cf2de, owner: "Haan, deploy karo"; live check: all sites 200, /poster/mobile/settings 200, /api/mobile/setup 401 without a login, an unknown bill link 404). Checks: tsc 0, eslint clean, lib tests 505. Seen in the test copy: each of the four designs (classic, tax, modern, letter) on a sheet, with a logo and without — without one the bill is as before. NOT seen: a real account's logo, the settings screen (it needs a login), a thermal slip on paper.
  Logo: `MsSetup.logo` is the picture of the account's card (`data.site.logoUrl` ONLY — `cardLogo`, lib/mobile.ts; the card's photo is never used, it may be a face, so an account with no logo prints as before; `billLogo` lets only a safe https address through and never Shubhora's own art). It is read in `msSetup()` (`accountCard`), never typed and never stored — `cleanMsSetup` always empties it — so the print and the customer's link (/mb) carry the same one. `showLogo` (stored, on unless turned off) is the owner's switch in Settings → On the bill, with a small preview. `saveMsSetup` now drops the memo in place of caching the cleaned copy.
  Settings: GET /api/mobile/setup also returns `account` (phone, address, GSTIN, UPI of the card) to a login that may change settings; the page fills only the EMPTY boxes (`fillSetup`, lib/mobile.ts) and says which, and nothing is saved until Save — so existing bills do not change by themselves. A typed box is never touched; GST is not switched on by a filled GSTIN.
  Not in this: salary into expenses, the "Business" tab's name, joining the product lists and the staff lists (the owner has not decided).
- The review's larger gaps, 23 Dec 2026 (owner: "Baaki badi kamiyan bhi bana do"). DEPLOYED 23 Dec 2026 (120f1c0a, owner: "Haan, deploy karo"; live check: all sites 200, /poster/mobile/items 200, /api/biz 401 without a login). Checks: tsc 0, eslint clean, lib tests 507. NOT opened in a browser: every part needs a login. No migration.
  (1) Salary → Expenses: a salary slip marked "Paid" writes its amount once into `ms_expenses` (category salary; the expense id is kept on the slip as `data.expenseId`), so the profit report sees it; back to "To pay" removes that expense (`api/biz` PATCH, `salaryExpense` in lib/biz.ts). Slips that were already Paid before this are NOT back-filled.
  (2) A customer-side record added by hand in a small tool also lands in Customers (`linkCustomerPhone`, one person per mobile) — a form's answer already did.
  (3) Website products → billing items: Items & stock has "Bring in my website's products"; names that are not items yet are added with their price, stock 0, nothing existing changed (`api/mobile/items` action `import_products`, `productAsItem`). The two lists are still two lists: a later price change on one side does not move the other.
  (4) Staff: `GET /api/biz?kind=staff` also returns `people` — Staff records joined with the team logins (`crm_agents`), one line per name (`mergePeople`); the name box of the team tools offers them. AI Manager's people, karigars and team members are still their own lists.
  (5) Home: `ShopToday` — udhaar to collect and items running low, for an account with Bills & accounts open; nothing when both are zero.
  (6) The partner tab is "Earn / कमाई" (was "Business", which read like the business tools).
  NOT built, and why: one bill system out of CRM Sales / Quotations and Bills & accounts (two sets of saved money records — which one stays is the owner's call, and it needs a data move); a website order as a bill (the order is only a line of text on the customer today); one single staff table; the tools repeated on "Me"; page titles that still differ from the list.
- Feature comparison with the matching Odoo apps, round 1, 23 Dec 2026 (owner: "Odoo mein 1 by 1 open karke check karo, saare features list banao… nahi hai to add karo… ek saath"). DEPLOYED 23 Dec 2026 (f8292ade, owner: "Haan, deploy karo"; live check: all sites 200, /poster/biz/asset and /salary 200, /poster/mobile/bills 200, /all-tools says 59 tools). Checks: tsc 0, eslint clean, lib tests 509. NOT opened in a browser (all of it sits behind a login). No migration. Three read-only passes read Odoo's public feature pages (a few 404: Barcode, Repairs, Attendances, To-do, Field Service — those lists came from memory) and checked each feature in our code; our own versions, nothing of Odoo's text or design.
  Added to the small tools (`lib/biz.ts`): Complaints — type, product / bill no, visit address and time, parts used, service charge (so "Make bill" shows), customer's rating, status "Waiting for a part"; Staff records — birthday, job type, timing, weekly off, paid leave a year, things given, left on; Salary — days worked, PF / ESI cut (in `salaryNet` and on the slip); Leave — half day, casual, festival; Hiring — people needed, place, apply by; applicants — resume link, salary expected, interview date, my note, stages Interview and Joined; Rentals — quantity, rent per day / hour / month, ID taken, returned on, late fee, status "Deposit returned"; Tasks — urgency, customer, steps, status "On hold"; Approvals — type, bill / photo link; Documents — number, belongs to; Notes — photo / video link, status "Important"; Table orders — dine-in / parcel / delivery. NEW tool "Machines & vehicles" (`asset`, 59 tools now). A new status is always appended — the first status is what a new record and an open public form mean.
  Added to every small tool's screen: a month filter, the count / money total / "N late" of the list (`listTotals`), "Download list (CSV)" (`listCsv`, formula-safe), WhatsApp opening with ready words for a salary slip, a complaint's status, a rental due back, a duty (`waWords`); under an event / form / course / job: "Download names (CSV)" and "Copy numbers".
  One tap in place of typing (`addMany` on the tool's screen): Salary slips — "Make this month's slips for all staff" from Staff records, skipping who already has one (`slipsToMake`); Duty roster — "Copy last week's duties to this week" (`copyWeek`); an applicant at "Joined" — "Add to staff".
  Blog article: Share on WhatsApp / Facebook, and "More articles" under it. Bills: udhaar by age — up to 30 days, 31–60, older (`dueAgeing`); the new-bill screen takes the buyer's GSTIN and a pay-by date (the API already saved both).
  STILL MISSING against Odoo, useful to a shop, in the order to build (each was sized by the passes):
    no migration — the GST split of a purchase (the purchases file has totals only); a staff-facing link for approvals; the dates of Home's "Dates coming up" card also sent as a message by cron (it only shows on Home today); win-back message for quiet customers; offer to a segment; AI writing a blog article (spends credits); an item picker on the table order link, and one QR per table that fills the table number; a website-orders view.
    needs a migration — stock change history with damage and purchase return; supplier ledger with payments; wholesale price; opening / counted cash at day close; expense receipt photo; units (kg / metre); attendance in / out times; real file upload for documents.
    changes what live customer websites show (owner's yes each) — coupon code, delivery charge and minimum order, sold-out mark, blog link in the site footer, pop-up offer, online payment at checkout.
    left out as not for a small shop — multi-currency, multi-company, analytic accounts, bank feeds, e-invoice, visual workflow builder, kiosks, Gantt, 360 appraisals, e-signature, forum, wishlist / compare.
- Feature comparison with Odoo, round 2, 24 Dec 2026 (owner: "Haan, agla round"). DEPLOYED 24 Dec 2026 (eb8ed47d, owner: "Haan, deploy karo"; live check: all sites 200, bill / purchase / reports pages 200, /api/biz?soon=1 and /api/mobile/bills?from= 401 without a login). Checks: tsc 0, eslint clean, lib tests 513. NOT opened in a browser (all behind a login). No migration; no message is sent to anyone.
  Counter: "Hold this bill, serve the next customer" on the new-bill screen — up to 10 held bills, on that phone only (`holdBill` / `readHeld`, local storage key `ms_hold_v1`; items, customer, discount and notes are kept — not payments or exchange); a held bill opens only when no bill is open. Udhaar limit for one customer in Bill settings (`MsSetup.creditLimit`, paise, 0 = none): the bill screen shows a red warning when the customer already owes more (`overLimit`) — it warns, it does not block.
  Lists as files: Bills — From / To dates (`/api/mobile/bills?from=&to=`, India days, newest 200) and "Download (CSV)" (`billsCsvRows`); Expenses — "Download this month (CSV)" (`expensesCsvRows`); Reports — "Slow stock (not sold in these days)" CSV (`slowStock`: in stock, none sold in the picked period, matched by name).
  Purchase: supplier's GSTIN box (the API already saved it); in Order mode "Add all N low-stock items" fills the order with a suggested number (`lowToOrder`: up to twice the low mark, else 1); the Low stock list links there.
  Home: "Dates coming up" card (`DatesSoon`, `/api/biz?soon=1`, `comingUp`): the next 7 days and up to 30 days late — document valid until, machine service / warranty / insurance, rental due back, task, complaint, event, interview. Finished records are left out. One extra request on Home for every signed-in account; it shows nothing when there is nothing.
- Feature comparison with Odoo, round 3, 24 Dec 2026 (owner: "Haan, agla round"). DEPLOYED 24 Dec 2026 (aa43c9b4, owner: "Haan, deploy karo"; live check: all sites 200, leave / survey / expenses / recurring / items pages 200; a public feedback form was NOT opened — none known to test with). Checks: tsc 0, eslint clean, lib tests 516. NOT opened in a browser. No migration; no message is sent to anyone.
  Feedback forms: a question line ending "(1-5)" is answered with stars, one ending "[Yes / No]" with a tap on a choice (`askOf`; the public form at /f/… draws them — a form already live changes only if a line of it ends that way); under a form, the average of the stars and the count of each choice (`surveySummary`). Free-text questions are as before.
  Leave: a box "Off today" and "Paid leave left this year" for each person who has "Paid leave a year" in Staff records (`leaveSummary`: approved leave only; without-pay not counted; a half day with no number = 0.5).
  Expenses: "Repeat from last month" lists last month's expenses with an "Add" button each (same head, amount, mode and note, dated today).
  Repeat bills: "Last day" on a plan (`RecurPlan.until`; `duePlans` makes no bill after it — the plan stays in the list, switched on, and simply stops).
  Items: "Bring in items from a CSV file" (`itemsFromCsv` on the phone, `/api/mobile/items` action `import_csv`): columns in any order — Name, Price, MRP, Cost, Stock, Barcode, Brand, GST, HSN, Low stock; up to 500 rows; a name or barcode already in the shop is skipped; every row comes in as a plain (non-serial) item with its stock in the main shop. An amount with a comma must be in quotes in the file, or the comma splits it.
- Feature comparison with Odoo, round 4, 24 Dec 2026 (owner: "Baaki bina database wale kaam bhi bana do"). DEPLOYED 24 Dec 2026 (1b1f7d11, owner: "Haan, deploy karo"; live check: all sites 200, table / leave / purchase pages 200, a leave link of an unknown username 404; no real leave or table link was opened). Checks: tsc 0, eslint 0 errors, lib tests 518. NOT opened in a browser. No migration; no message is sent to a customer.
  Leave has its own link now (`ownPublic`, "Copy the link for your staff"): a staff member opens /f/<username>/leave and asks for leave; it lands as "Waiting" and the owner gets the usual push. No mobile is asked, so no Customer is made. Anyone who has the link can write to it — it can only ask, never approve.
  Table orders have their own link and a QR ("Show the QR for tables", made on the phone with the `qrcode` package): the guest writes the table number, the order and a note; it lands as "Ordered". One QR for the whole place — the guest types the table number. No price, no payment.
  Event page: "Add to my calendar" (Google Calendar, all-day, `calendarLink`) and "See it on the map" when a place is written.
  Purchase: "Download purchases (CSV)" for those who may see cost — date, supplier, GSTIN, bill no, items, total, paid, still to pay.
  NOT built of the no-migration list, and why: win-back message, offer to a segment and date reminders as messages (they send WhatsApp to customers — owner's yes each); AI writing a blog article (spends credits).
- Website orders in Customers, 24 Dec 2026 (owner: "Customers ki screen mein tag ka filter… karo"). DEPLOYED 24 Dec 2026 (705c04bf, owner: "Haan, deploy karo"; live check: all sites 200, /poster/crm?tag=order 200, /all-tools says 60 tools and shows "Website orders"). Checks: tsc 0, eslint clean, lib tests 518. NOT opened in a browser. The Customers list (`components/crm/list.tsx`) reads `?tag=` from the address once on opening and has a chip "🛒 Website orders" (tag `order`, set by `/api/shop/order`); All tools has "Website orders" → `/poster/crm?tag=order` (60 tools). The API already filtered by tag; nothing on the server changed.
- Repair estimate approved on the customer's link, 24 Dec 2026 (owner: "Repair ka estimate link par manzoor karna bana do"). DEPLOYED 24 Dec 2026 (47800cfb, owner: "Haan, deploy karo"; live check: all sites 200, an unknown /mr link 404, /api/mr/answer with a bad id 404; no real job link was opened). Checks: tsc 0, eslint clean, lib tests 519. NOT opened in a browser. No migration.
  The customer's repair page /mr/<id>?t=<token> (it existed: the "Track it" link of the job's WhatsApp message) now asks "Estimate ₹X — shall we repair it?" with "Yes, repair it" / "No, do not repair" (`components/mobile/estimate-answer.tsx` → POST `/api/mr/answer`, public, token is the key, same-origin, 6 tries in 10 minutes). Shown only while an estimate is written and the job is Received / Repairing / Waiting (`canAnswerEstimate`).
  The answer is one line of the job's timeline (`events`, by "Customer") — no new column — and the shop gets a push; the job's status does NOT change by itself, the shop decides. It counts only for the estimate it was given for (`estimateAnswer` matches the amount): when the shop changes the estimate, the customer is asked again. The customer may change the answer while the job is still open. The shop's job screen shows "✅ customer approved" / "❌ customer said no" beside the estimate. The repairs list shows "✅ OK" / "❌ No" on an open job (owner: "Repairs ki list mein bhi nishaan laga do"; that part is NOT deployed).
- CRM compared with Odoo CRM, round 1, 24 Dec 2026 (owner: "crm ko oddo se compair karo", then "sab banao"). DEPLOYED 24 Dec 2026 (b3f38b43, owner: "Haan, deploy karo"; live check: all sites 200, /poster/crm 200, an unknown /q link 404, /api/q/answer with a bad key 404, /api/crm/targets 401 without login). Checks: tsc 0, eslint 0 errors, lib tests 523. NOT opened in a browser. No migration. A read-only pass fetched odoo.com/app/crm-features and checked 51 features in our code: about 25 there, 17 partly, 9 missing.
  Built (6 of the 10 worth building): (1) why a customer was lost is a pick list of six reasons + own words (`LOST_REASONS` in crm/shared.tsx; English text is saved so the Lost report counts them together); (2) the pipeline moves a customer to another stage — drag a card to another column on a desktop, or the card's "Move to" list (`Pipeline onMove`, `moveStage` in crm/list.tsx → PATCH /api/crm/lead; "Converted" asks first because that stage sends the thank-you with the review link, as it always did); (3) a quotation has the customer's own page /q/<id>?k=<key> (`lib/quote-link.ts`: the key is an HMAC of the id with LINK_SECRET / the service key — the table has no token column) with Accept / No (`/api/q/answer`, public, same-origin, 6 tries in 10 minutes); the answer is a line of the customer's timeline (lead_events kind "quote") and a push to the shop — the quotation's status does NOT change, the shop presses Accepted itself (that makes the sale); the link goes in the quotation's WhatsApp message and has a "Copy customer's link" button; (4) Targets shows "likely to come, by stage" (`likelyPaise`: interested 30%, follow-up 40%, visit fixed 60%, visit done 75% of the deal value); (6) the lead hook keeps utm_campaign / campaign as a tag "ad:<name>" (`campaignTag`); (7) Calendar has a month grid with a dot and count on days that have tasks (`monthGrid`, `countByDay`).
  STILL TO BUILD of that list: (5b) HIDING a stage (renaming is built, see the next note); (8) a files list on the customer — a quotation's PDF is already on the customer's Sales tab, and chat files cannot be listed because `wa_messages` keeps no file address (needs a migration); (9) assignment by source or city — needs a migration (the rule is a SQL trigger); (10) "when the stage becomes X, send this WhatsApp / make this task" — sends messages to customers, owner's yes. Left out as not for a small shop: email gateway and templates, lead mining, GeoIP, cohort analysis, per-team pipelines, several contacts per company, SMS (needs DLT), two-way Google Calendar.
- CRM stage names, 24 Dec 2026 (owner: "sab banao"). DEPLOYED 24 Dec 2026 (b3f38b43, owner: "Haan, deploy karo"; live check: all sites 200, /poster/crm 200, an unknown /q link 404, /api/q/answer with a bad key 404, /api/crm/targets 401 without login). Checks: tsc 0, eslint 0 errors, lib tests 524. NOT opened in a browser. No migration. The owner can give each of the eight stages their own name (CRM → Settings → "Stage names", `StageNames` in crm/settings.tsx; kept in `owner_prefs.crm.stage_names`, cleaned by `cleanStageNames`, 18 letters). ONLY the name drawn changes — the stage key, reports, follow-ups and automatic messages are untouched. The names are put in place when the workspace loads (`applyStageNames` in crm/i18n.ts mutates `STAGE_LABEL`; `stageName()` for the stage pill and the pipeline). The old CRM sheet inside crm.tsx (three places) and the bridge's own messages still use the app's names. A stage cannot be hidden.
- **WhatsApp follow-up now stops (owner, 24 Dec 2026). DEPLOYED 24 Dec 2026 (70b5755a + 93cb7925, owner: "हाँ, deploy करो"); on the first run 366 Wellwa and 45 other old follow-ups were closed, none sent.** It used to go weekly for ever after 3 messages. Rules: `bridge/followup-rules.mjs` (+ tests), used by `bridge/index.mjs`: 3 messages then the end; the weekly one only when `botFollow.weekly === true`, 4 times (unset is now OFF for every account); a no in Hindi / Hinglish / English is remembered for good ("stop" entries are no longer deleted after 60 days); "ok" / "thanks" does not restart the count; CRM won / converted / lost / opted_out / team ends it; anything over 3 days late is dropped, also while the AI is off (this closes Wellwa's 366 old ones, none sent). AI replies themselves are unchanged. Wellwa (@Next_Level) WhatsApp 7410995599 is linked since 24 Dec, its AI replies are off on purpose.
- AI Manager, technicians by city, 24 Dec 2026 (owner: "technician add ka option bana do jo auto us city ka service and installation ja sake"). DEPLOYED 24 Dec 2026 (e620b2d3, owner: "हाँ, deploy करो") and migration `0123_ai_manager_technicians.sql` RUN the same day (SQL editor, "technicians ready", 5 columns); the card is seen on the live screen signed in (without the migration the new card and boxes are hidden and nothing else changes: `round8`). A person has `cities` and `jobs_only` (outside technician: jobs only, no attendance, evening question or department's daily work). A job = a `mgr_tasks` row with `city` set, kind install / service / complaint: `giveJob` gives it to `pickTech` (city spellings in `CITY_SAME`, fewest open jobs), else it waits with person_id null and customer care (`desk`: support, else sales, else service people, else the owner) is asked to find one; `giveWaiting` sends it as soon as someone covers the city (person saved, WhatsApp, every cron run). No time given = tomorrow 7 pm, so it is chased. Customer care, sales and the owner can also write jobs and technicians on WhatsApp (`saidJobs`; the same job said twice in a day is one job). Stuck or late: customer care hears. Removing a technician puts their open jobs back to waiting. Telling the customer who is coming is a tick on the form, off by default. Screen: `src/components/poster/manager-jobs.tsx`. Checked: `ai-manager-jobs.test.mjs` (5), the whole flow on a fake database and WhatsApp (17 checks), the card at phone width; NOT on real WhatsApp, and the real AI has not read such a message yet. Wellwa's account has Nitin Rajput (Office, Sales) and Nitin Yadav (spare parts, purchase, stock, dispatch, accounts); manager still off.
- CRM, the three real gaps against Odoo CRM, 24 Dec 2026 (owner: "Teeno asli kamiyan bhi bana do"). DEPLOYED 24 Dec 2026 (6a0eabd6, owner: "haan, deploy karo"; live pages checked, not signed in); migration 0122 RUN 24 Dec 2026 (owner: "0122 chala do"; SQL editor, column, rule and trigger seen; no real lead has gone through a rule yet). Checks: tsc 0, eslint 0 errors, lib tests 527. NOT opened in a browser. The code is safe BEFORE the migration (the new column is read and written apart from every other lead query), but the close day and the lead rules only work after it.
  (a) A deal's "should close by" day: `leads.close_on` (migration `0122_crm_close_assign.sql`), a date box under Deal value on the customer's Details; Targets shows "to close this month" and how many are past their day (`closingThisMonth`). It is NOT in `PRO_COLS` on purpose: `leadFull` and PATCH /api/crm/lead read/write it with their own small request, the targets route with its own query.
  (b) Who gets a new lead: CRM → Settings → "Who gets a new lead" (`AssignRules`; shown to the owner when at least one team member has joined) → `owner_prefs.crm.assign_rules` [{ source, city, agent }], cleaned by `cleanAssignRules` (20 rules). The rule is applied in SQL by the new `crm_new_lead_after` in 0122 (source: the word is inside the lead's source; city: the same name; first rule wins; no rule fits → round-robin as before). `assignFor` in lib/crm-forecast.ts is the same check for the test.
  (c) "When the stage changes": CRM → Settings (`StageRules`) → `owner_prefs.crm.stage_rules` { stage: { text, task, days } }. `lib/crm-stage-rules.ts` `runStageRule` runs from PATCH /api/crm/lead when ONE customer's stage is changed by hand (pipeline, customer screen) — NOT from /api/crm/bulk. The WhatsApp goes from the shop's linked number by `sendCustomer` (never to an opted-out customer), {name} and {business} are filled, and a line is written on the timeline (sent / NOT sent). The task is a call task after N days (0 = in an hour). Nothing is set by default; saving a message asks the owner to confirm. "Converted" still sends the review thank-you as before — a rule there would be a second message.
  The Settings save for the old switches no longer sends stage_names / stage_rules / assign_rules back (it would have put an old copy over a newer one).
- CRM, after the first signed-in look in a browser (owner: "CRM ke naye kaam browser mein test karke dikhao", then "Haan, Settings mein"), 24 Dec 2026. DEPLOYED 24 Dec 2026 (7ef7c603, owner: "Haan, deploy karo"; live check: all sites 200, bridge untouched; seen signed in: the three boxes are in Settings under Automations and gone from Reports, the pipeline page is not wider than the window — the "wider" look was mostly the page scrollbar going away on a short list). Checks: tsc 0, eslint 0 errors. Seen working live on the owner's own entry in @Radhe_Radhe (put back after): the pipeline's "Move to" (New → Interested → Lost → New), the lost-reason chips, the close day saved and read back (so 0122 works), "to close this month" in Targets, the month calendar, and the three new boxes opening. NOT tried: the quotation link (it sends a WhatsApp and uses a quotation number), a stage rule, saving stage names or lead rules, dragging a card with the mouse. Two things found and changed here: (1) "Stage names", "When the stage changes" and "Who gets a new lead" were drawn under Reports — the notes above and the owner were told Settings; they are now in `SettingsSection`, under Automations (`AssignRules` takes no prop now); (2) the pipeline made the whole page wider (the top buttons slid right) — its row of columns now has `contain: inline-size`.
- AI Manager as the "general manager" (GM), phase 1 (owner, 24 Dec 2026: "sab kuch dekhe, na keval report de balki better kaise kar sakte hain soche; jo khud kar sakta hai khud kare, jo team se karwa sakta hai team se karwaye, aur jis cheez ki zarurat ho uski permission le", for the complete app and every kind of business; then "sabse zyada product kaun sa bik raha hai, kyon bik raha hai, kam kyon bik raha hai, uski sale kaise badha sakte hain"). DEPLOYED 24 Dec 2026 (047f2be2, with the note below; owner: "Haan, deploy karo"; live check: all sites 200, the new route `/api/manager/gm` answers 401 without login, bridge untouched). Migration 0128 is RUN (SQL editor, the same evening, result `ok`; seen there: the four gm_ tables, row level security on, one select policy each). The whole list (12 areas, 15 apps, phases 1 to 8), the rules and what phase 1 does are in `docs/ai-manager-gm.md`: read that first. New: `supabase/migrations/0128_ai_manager_gm.sql` (four tables of its own: `gm_settings`, `gm_goals`, `gm_days`, `gm_proposals`; additive), `src/lib/gm-calc.ts` (the rules and the words), `src/lib/gm-server.ts` (reads two months of bills, CRM sales, leads, stock, unpaid bills, ads and website visits; keeps a daily record; once a day works out what sells and why, what sells less and why and what to do, where leads come from and why they fell, how the goals stand; keeps its advice and does the owner's yes), `src/app/api/manager/gm/route.ts`, `src/components/poster/manager-gm.tsx` (on the AI Manager's Today tab: "My advice: your yes or no", "Your goals", "What sells, and why", "Where leads come from", "What became of my advice", "How far I may go"). Small hooks in `src/lib/ai-manager.ts`: `gmRun` in the 15-minute run after `giveFound`; `readOwner` understands "1 haan / 2 nahi" (`{"type":"advice"}`); `answerOwner` gets the findings (`gmFacts`); the night report gets the goals and how much advice waits (`gmReportLines`); `away` is exported. A yes becomes work for the right person (marketing, purchase / stores, sales), or the owner's own work (`mgr_self`) when there is nobody, or one of the AI Manager's own switches; no money is spent and no customer is written to in this phase. Until 0128 has run every part does nothing and the screen shows nothing. Limits: five new pieces of advice a day, none while ten wait, gone after 14 days; one WhatsApp message a day to the owner with three at most, never in the owner's quiet hours; "give team work without asking" is off until the owner turns it on. Checks: tsc 0, eslint 0, the whole test suite 579 / 579 (30 new: the rules, and the whole flow against a stand-in for the database). Seen in a browser ONLY with made-up data (a temporary stand-in route, removed): both languages at phone width, yes, no, adding a goal, the switches, "check now". Seen on real data after the deploy, signed in as @Radhe_Radhe (view only, nothing pressed): opening AI Manager → Today ran the first check by itself (the screen does that when the last check is older than 12 hours) and it wrote one `gm_settings` row and 61 `gm_days` rows; the screen showed "Your goals", "What is selling, and why" (no bill in 60 days in that account, and it says so), "Where your leads come from" with that account's real counts by source, and "Advice on WhatsApp is off"; no advice was made there (0 `gm_proposals`). NOT seen yet on real data: an account that has bills (what sells and why), a piece of advice with its yes / no, a goal, the daily check run by the cron (the first is 25 Dec 2026 from the morning hour, for every account whose AI Manager is on), the real WhatsApp advice (its switch is off everywhere). After the migration and the deploy, to check signed in: AI Manager → Today shows the new cards; "Check my records now"; add a goal; the first WhatsApp advice goes the next morning, only to an account whose AI Manager is on. Found on the way, not changed: `giveFound` cuts `findWork` to 15 before the insert that skips duplicates, so with many low-stock items the payments and deliveries may never be given that month.
- AI Manager, after the main session's note on the GM commit above (24 Dec 2026). DEPLOYED with it on 24 Dec 2026 (047f2be2); 0128 is run. It changes two things said in the note above. (1) Anything new that sends starts OFF (the owner's rule: the AI Manager is live for real people at Wellwa, so new sending goes on one switch at a time, on a yes): the GM's "Write my advice to me on WhatsApp too" now defaults to off (`LIMITS.brief`, and only a plain `true` turns it on), and with it off the night report says nothing of the goals or of advice that waits. So after the deploy and the migration NO new WhatsApp message goes anywhere until an owner turns that switch on; "Give team work without asking" was off already. (2) The work the AI Manager finds by itself (`giveFound`, `src/lib/ai-manager.ts`) is fixed: before, the first 15 found were tried on every run, so once those were given nothing behind them went out (13 low-stock items kept payments and deliveries waiting all month). Now the refs given this month are read from `mgr_tasks` in the database (the loaded list keeps finished work for a week only), the kinds take turns (new leads, follow-ups, deliveries, installations, payments, low stock), and a day has a limit of 20 for the business and 6 for one person (`foundInTurn`, `planFound`, `FOUND_A_DAY`, `FOUND_A_PERSON` in `src/lib/ai-manager-biz-calc.ts`). This CHANGES what staff get under switches the owner already turned on: work that was held back starts to go out, a few a day. Also: a supplier order, a price / offer / discount and ad money are said to be the owner's in every piece of work the GM hands out, and its "restock" step is now only "ask the supplier's rate" (the owner's rule: it asks first for spending above Rs 10,000, a customer discount, a leave, a supplier order); an item under its own low mark is left to the "stock" switch when that is on, so the same rate is not asked twice; the screen says whether the WhatsApp advice is on or off. Checks: tsc 0, eslint 0, the whole suite 580 / 580, `npx tsx scripts/test-ai-manager-biz.ts` ALL PASS (the new rule is tested there). After the deploy: the new read of what was given (`ref=not.is.null`) and every records query of the GM were sent to the real database with the public key, for syntax and column names (a wrong column answers 400 before the permission check; these answered 200 or "permission denied"), so the queries are right. NOT seen yet: `giveFound` giving real work under the new rule. It runs only from the morning hour to 20:00, so its first real run is 25 Dec 2026 in the morning: at Wellwa (all four switches on) held-back work can reach the two staff then, at most 6 each and 20 for the business in a day. Left as it was: `findWork` chases only the five biggest unpaid bills a month.
- AI Manager as the general manager, phase 2, "tell the manager, it does it" (owner, 24 Dec 2026: "Haan, phase 2 banao"), built 25 Dec 2026. DEPLOYED 25 Dec 2026 (d01272ef; owner: "Haan, deploy karo"; live check: all sites 200, `/api/manager/tell` answers 401 without login, bridge untouched); migration 0129 (`gm_commands`, additive) is RUN the same morning (seen there: row level security on, one select policy, 0 rows). One box to write or speak in, on AI Manager → Today and behind a round button at the bottom left of every screen (owners only): a question is answered from the records; a piece of work comes back as a card that says what will change and is done only on the owner's yes, through the app's own API as the owner; 16 kinds (website, price, product, bill-book item, stock, poster, lead, lead stage / note / follow-up, bill / estimate, money received, team work, own reminder); what it cannot do gets a button to the screen. Before 0129 the route says not ready, the old Ask box stays and the button does not show, so the deploy alone changes nothing a customer sees. Details and what is not in it: `docs/ai-manager-gm.md`, "Phase 2 as built". Checked: type check, lint, the whole test suite (38 new tests), the screen in a browser with a stand-in route (phone and computer width), the AI instruction on another model with 24 sentences. Seen live after the deploy, signed in as @Radhe_Radhe (view only, only sentences that make no record): the box shows on AI Manager → Today; a question ("How many leads came this week?") was answered with that account's real counts; "mera phone number badal do" got the button to Setup; "product ka daam badha do" got a question back. NOT tried yet on real data: any card with its yes (a price, a bill, a poster, a website change, a lead), taking one back, and the round button on a phone; these need the owner's own account. Seen in passing: the answer to a question came in Hindi on an English screen (`answerOwner` uses the account's language, not the screen's).
- AI Manager box, the mic rebuilt (owner, 25 Dec 2026, after the first try live: Hindi spoken on an English screen came out as English nonsense; "jab tak bole sun ke type karta rahe, chup ho jaye to chalta rahe, type kuch na kare"). `manager-tell.tsx`: the mic stays on until it is tapped again (red, pulsing, a stop square), the words show in the box while they are spoken, a silence types nothing and the mic starts itself again, nothing is sent by itself; the language spoken is the owner's own choice (Hindi first, English beside it while listening, remembered on the device), no longer the screen's; typing while it listens is kept. It lets go by itself after 3 minutes with no word. On an Android phone each sentence is heard by itself and the mic starts again (Chrome there repeats words when left listening in one go), and it lets go after three silences in a row. Checked: type check, lint, and in a browser with a stand-in for speech (words while spoken, kept after a silence, went on after it). NOT tried: a real voice, and a phone. DEPLOYED 25 Dec 2026 (156957b4; owner: "Haan, deploy karo"; live check: all sites 200, the new mic words are in the shipped code, bridge untouched). If Hindi is still heard badly, the next step is a speech service on the server, which costs money per use: ask the owner first.
- AI Manager, phase 3 (owner, 25 Dec 2026: "phase 3 to 8 are pending… build all, then one deploy"): the business file. AI Manager → Today shows "What I know about your business" (how much it knows, what is still missing with why, papers near their date); "Tell me" starts the sentence in the manager's box, and the new kind of work `biz_set` (address, timings, about, Maps link, GST, UPI, WhatsApp number, Instagram, Facebook, YouTube, since, areas) writes it on the owner's yes and takes it to the website. The sign-up walk is not changed; reading a photo of a paper is not built (needs a private bucket). Full note: `docs/ai-manager-gm.md` → "Phase 3 as built". No migration. NOT deployed (waits for phases 4 to 8, then one deploy).
- AI Manager, phase 4 (25 Dec 2026): eyes on the rest of the business. AI Manager → Today shows "Today's three" (the three things that matter most, with why and a tap to the place), "Around the business" (expenses, suppliers, repairs, orders in work, complaints, website orders, follow-ups, bookings, Google, posting, the team's work, each with a red / amber / green dot) and "The last 7 days" against the 7 before. It only reads, stores nothing, sends nothing; the manager's answers get the same facts. Full note: `docs/ai-manager-gm.md` → "Phase 4 as built". No migration. NOT deployed (waits for phases 5 to 8, then one deploy).
- AI Manager, phase 5 (25 Dec 2026): its own channels, by telling. Four new kinds of work in "tell the manager": post today's poster to the connected Facebook / Instagram / Google (not twice to one place), answer the reviews and comments without a reply (three at a time, each reply on the card), a written update on the Google profile, and a blog article written and kept as a draft. A card first, the yes, then the app's own routes; none can be taken back. SEO fixes and a catalogue are not built (no route / no catalogue in the app). Full note: `docs/ai-manager-gm.md` → "Phase 5 as built". No migration. NOT deployed; no real post or reply was made in testing.
- AI Manager, phase 6 (25 Dec 2026): money and customers, only on the owner's yes. Four more kinds of work in "tell the manager": pause / start / change the budget of an ad that exists (a new ad is not made), an offer for the coming posters, a payment reminder to one customer or everyone who owes (from the shop's WhatsApp, or a button when it is not linked), and a purchase order written to a supplier (nothing is sent or paid; can be cancelled). Full note: `docs/ai-manager-gm.md` → "Phase 6 as built". No migration. NOT deployed; no ad was touched and no reminder sent in testing.
- AI Manager, phase 7 (25 Dec 2026): the team, as the manager sees it. AI Manager → People now opens with: work and hands (each person's 30 days; "short of hands" only from recorded work, with a link to Jobs), customer chats left without any answer for over 2 hours, open complaints in both registers, and one list of the people across the AI Manager, the app logins and the staff register with who is missing where. Plus one new kind of work by telling: a customer's complaint written into the register. Reads only; no migration. Full note: `docs/ai-manager-gm.md` → "Phase 7 as built". NOT deployed.
- AI Manager, phase 8 (25 Dec 2026): what it has learned. AI Manager → Today, under the business file: "Business health" (0 to 100 from five parts, with what pulls it down), "What my work brought" (30 days of advice and work counted; for a yes that was measured, before and after, never as a cause, no rupees claimed) and "Nearby businesses on Google" (the weekly Google reports, newest against oldest). Reads only, stores nothing; no migration. Full note: `docs/ai-manager-gm.md` → "Phase 8 as built". NOT deployed. Phases 3 to 8 now wait for ONE deploy on the owner's yes; none needs a migration.
- DEPLOYED 25 Dec 2026 (deploy 44, owner: "Haan, deploy karo"): AI Manager phases 3 to 8 are LIVE at b6b5ac3d (BUILD_ID 16aBEBMwgGCYHiR_q-nX-). No migration. Checked live: every site 200, the editor without chunk errors, the bridge files unchanged, the four new routes (`/api/manager/eyes`, `file`, `crew`, `learn`) answer 401 without a login, the new words are in the shipped code. NOT seen signed in: the owner's Chrome was logged out of Shubhora at the time, so no new screen was looked at on real data and no card had its yes. First things to look at when signed in: AI Manager → Today (today's three, around the business, the last 7 days, the business file, business health) and → People ("The team, as I see it"); then one harmless card (a to-do, or the business timings).
- First test on real data, 25 Dec 2026 (owner logged in as @Next_Level and asked for a full test): AI Manager → Today and → People read correctly (today's three, around the business, the week, the business file 12 of 27, health 77, the team view, the one list). The box could NOT be tested: the AI provider answers 402 "Your prepayment credits are depleted" (Google AI Studio account; seen in the app log for posters too), so every sentence got "I did not follow". The owner has to add balance in Google AI Studio; nothing in the code can. Two fixes from this test, NOT deployed: (1) when the AI gives no answer at all the box now says so instead of "I did not follow"; (2) "short of hands, think about one more person" is no longer said when not one piece of work was marked done in 30 days (Wellwa: 13 of 24 late, 0 done): it now says the team is not answering.
- DEPLOYED 25 Dec 2026 (deploy 45, owner: "Haan, deploy karo"): f29b2e76 is live (the two fixes above). The owner recharged the Google AI account and asked for a full test on @Next_Level. Seen in the box on real data: a to-do (card, yes, written); a complaint by telling (card, yes, written, taken back); the timings (card, yes, changed, taken back); "reviews ka jawab de do" (found one Instagram comment, wrote a reply, card; declined); "aaj ka poster post kar do" (card with Facebook + Instagram, "already gone to Google today" said; the owner pressed yes in their own tab and it went to both); "ad rok do" → no ad running; "sab udhaar walon ko yaad bhejo" → no customer owes; a question answered with the new facts. Not tried: a Google update, a blog draft, an offer, a purchase order (Wellwa has no bill-book items), a payment reminder that really sends, an ad change. After this test, NOT deployed: the manager's answers no longer carry the health score (it came out 85 against the screen's 77, because the answer side cannot read the business file), and "Timings is changed." reads "Timings: changed.". Owner, same day: making a NEW ad by telling is on hold until the ads work is done; everything else that was left out is to be built (sign-up as a chat, papers from a photo, customer complaints to customer care, score history, one-tap list fix, SEO fixes, a catalogue).
- AI Manager, the seven things that were left out (owner, 25 Dec 2026: "ये सब करो … कोई कंजूसी नहीं"; making a NEW ad by telling stays on hold until the ads work is done). Needs migration 0130 (a private storage bucket, biz-docs; additive). Details in docs/ai-manager-gm.md, "The seven left-outs".
  1. Health score history: the day's score is kept on gm_days.state.health (by the screen, and once a day from 9 am by the daily run for accounts with the AI Manager on); Today shows the line over the days, the change against a week and a month ago, and a straight-line forecast once there are seven kept days over ten or more. The manager's answers now carry the SAME score as the screen (the business details are read with the service key when there is no owner token: loadCardInputs).
  2. People list, one tap: a person on the staff register but not in the AI Manager (or the other way, or a login in no list) gets a button; first tap says what will happen, the second adds them through the existing routes (/api/manager person_add, /api/biz staff). Nothing is sent on adding.
  3. Customer complaints to customer care: src/lib/care-alert.ts. A new switch in AI Manager → Settings → "How far I may go" ("Send a customer's complaint to customer care, not to me"), OFF by default for everyone, Wellwa included. On: a complaint or "I want to talk to a person" from the WhatsApp bot goes to the people of the Customer Support department (from the AI Manager's own number); a complaint is also written as complaint work (4 hours, then the usual reminders and the owner hears) and, with a running plan, in the complaints register. Orders and bookings still go to the owner. Switch off, AI Manager off, nobody in Customer Support, or a failed send → the owner gets it exactly as before. The bot's prompt now starts a complaint's alert with the word COMPLAINT (same tag, so the linked-device bridge needs no change; bridge/index.mjs is NOT touched, so on a linked-device number the owner's silent "message yourself" note still appears).
  4. SEO: "Google ke liye website theek karo" is told work (seo_fix): fills the empty city / type of business / areas from Setup and, by the AI, an empty Google title and description (checked for length, must name the business); never writes over anything, never writes the About; card first, undo for 24 h.
  5. Catalogue: a public page /c/<username>/catalogue (and /catalogue on an own domain) from the website's own products, with "Ask on WhatsApp" on each and Print / Save PDF; in the sitemap; "catalogue bhejo" to the manager gives the link. A card with its own page named "catalogue", or with no products, shows what it showed before.
  6. Papers from a photo: Documents → "Add from a photo or PDF". The file goes to the PRIVATE bucket biz-docs (never the public one), the AI reads what the paper is, its number, valid-until and whose it is (an Aadhaar number is kept as its last four digits), a document is written and the form opens for the owner to check. "Open the paper" makes a five-minute link. A document can also get a file attached later. /api/biz PATCH keeps the file on re-save; DELETE removes the file too.
  7. Sign-up as a chat: /poster/hello (first button on /poster/welcome for a fresh account; the form stays under it and for all later edits). One question at a time, typed or spoken: business name, what it does, city; shows what it understood with the kinds of business to pick from (never guessed); saves only on yes to the same places the form writes, then opens Make. The account form itself (/signup: mobile, password) is unchanged: a password is never taken in a chat.
  DEPLOYED 25 Dec 2026 as deploy 46 (e1951500), migration 0130 run. Live test found the paper upload failing (the file's type was sent twice, once as JSON); fixed in the next commit (paper upload fix).
  Deploy 47 (291afa66, run by the parent session on the owner's "हाँ, deploy करो") put the paper upload fix live. Seen live on @Next_Level with a made-up paper: kept, read right (title, type, number, valid until, whose), the form saved with the file still attached, "Open the paper" made a signed link, the public path of the same file is refused, and Remove took the document away. Also seen live after deploy 46: the catalogue page, "Catalogue bhejo" and the SEO card in the box (answered No), the care switch (off), /poster/hello reading an answer. Not seen: a real complaint going to customer care (switch off), a whole new account through the chat, the one-tap people fix pressed, the score line (needs a second day).
  Checked: tsc, eslint, 679 tests. NOT seen in a browser before the deploy (the local preview cannot reach the database); to be tested on the live site after the deploy.
- The ten-name list is built: (a) to (e) are all done above. Left: the owner has not yet confirmed the new screens signed in, with Save.

## 21 Dec 2026 — ONE gallery for every website and the card (albums = programs, search, state, YouTube) — DEPLOYED and pushed
Owner: "politician program wise, state wise update kar sake, search ho, video YouTube link se — pehle banaya tha par miss ho jata hai,
is baar aisa karo ki dobara miss na ho". The Premium designs had lost the search (only the old Standard site had it); names were cut
at 40 letters (jaidevrajwal.com: "Digital India Launching On July 1 in New"); no place / state / date; 60 photos+videos in all.
- `components/gallery-browser.tsx` (rules `lib/gallery-programs.ts`) is THE gallery: Premium Gallery page + stored gallery page,
  Standard site, phone card. Search, state / year / videos chips, album cards newest first, album page with its own #p- link + Share,
  YouTube played in place, show more. Loose photos with no album keep the design's own wall.
- Album details (`GalleryAlbum` on the gallery block: place, state, date, line, cover); names 100 letters; 300 photos + 100 videos.
  `/api/card/photos` actions album / album-remove / cover; album words translated.
- Editors: own entry "Gallery: photos & videos" (website + card editor, `SitePhotos part="gallery"`); "Banners & photos" is the rest.
- Guard: `src/lib/gallery-programs.test.mjs` (10 tests) runs in `deploy.sh` before the build. Rule written in docs/website-framework.md.
- Checked live: jaidevrajwal.com/gallery (search "jammu" → 1 album, album link opens it, viewer); @Next_Level made a test album
  (Rewari, Haryana, 20 Dec 2026 + a YouTube video) → card, chips, video plays on the site → test album and video removed again.
- Left for the owners: old album names cut at 40 stay cut (only the owner can write the rest); place / state / date are empty until
  each owner fills them in Gallery.
- Later the same day (owner: "galary me banner nahi show ho raha … beech me space … text half screen me … footer bhi dekh lo"):
  a photo page (the Gallery, a page that opens with its gallery: `opensWithPhotos`) shows its photo at the top on the letters-only
  designs (`headKindDrawn(..., photoPage)`, the editor's Banner panel uses the same rule); no empty band under the moving line
  (`.mh.mh[data-kind=type]`); a heading over 44 letters reads across the page a size down (`.adv-head.is-long`); Share sits under
  the last section. Footer: a logo that is a mark gets the name beside it (`.ft-id[data-mark]`), 3 or fewer social links show
  their names, "Powered by" in plain words, page links in balanced columns, the app band lines up with the footer.
  Rajwal's own page still has a generic story section under the gallery (his data, view-only: not touched).
- Same day, astroauragurukul.com (owner: "banner bhi top menu ke niche daba hua hai"; "Testimonials ka page add kiya tha, but it not
  show on header menu"): a banner photo the photo check calls a poster (site.photoKinds) is drawn whole (heroModel / HeroSlides set
  `photo.whole`; site-smart.tsx HeroPhoto: contained over a blurred copy, no zoom; on a phone the poster sits at the top, the words
  under it). The Testimonials page was empty (one empty About section), so it was not on the site or its menu: the editor's page strip
  under the preview (preview/site/view.tsx) now marks such a page "· empty" / "· hidden" and a tap opens it to fill (or Header & menu).
  On a computer the owner's slide words still sit over the poster's own printed words: the owner chose to keep it so (21 Dec 2026, "Keep as is") — do not offer to hide them again.
- Same day, later (owner on astroauragurukul.com, "sirf is site ke liye nahi, sabhi ke liye") — DEPLOYED and pushed (the owner said "haan, deploy karo" after the app's
  permission check had refused the deploy command twice). Live astroauragurukul.com checked: pop-up whole, bright sides, button clear.
  1. Notice pop-up (notice-view.tsx): its picture is shown whole (was a fixed 288px strip, top line cut), the box is a little
     narrower (22rem) and never taller than the screen — the picture shrinks, the words and button stay.
  2. A poster banner's side fill is bright, in the poster's own colours ("dono side blurring dikhe jisse ki wo khali na lage"):
     `.hero-ph-bd` brightness .86 on a computer; on a phone it stays dark (.5), the words sit on it.
  3. A lone button ("View all courses") keeps clear of the wave / edge of a tinted section under it (page-more.tsx `.gb-lonebtn`
     gets `--edge` more room below).
  4. Banner words are dragged with the mouse in the editor's window: preview/site/banner-move.ts puts a "✥ Drag words" handle on the
     banner in view; a drag shows the places the design can draw (9 over a full photo, 2 where photo and words swap) and the drop
     posts "preview-banner-spot"; the editor's `pageAct.spot` keeps it as that sliding banner's own side / place (or the one
     banner's) — the same setting as the Banner panel. A place, never a pixel (lib/site-banner.ts `bannerSpotAt`).
  5. A search box on top of the website editor (`EditorFind`, lib/editor-search.ts `editorSearch` + `EDITOR_WORDS`): "logo",
     "colour", "रंग", "popup", "phone" … opens that part. A new editor part needs its words there (editor-search.test.mjs fails otherwise).
  6. "Editor says 16:9, the site must fit 16:9": the computer banner is one screen tall, about 21:9, so a 16:9 picture can never fill
     it without a cut. Now a WEBSITE banner (sitebanner, slide:N) keeps its own shape between 16:9 and 21:9 on upload
     (`siteBannerRatio`; it was always cut to 16:9) and the editor states the size that fills a computer: 1600 × 686 px (21:9)
     (`SITE_BANNER_SIZE`), with "16:9 works too: a poster is shown whole, with soft sides". The phone card's banner stays 16:9.
  Checked on the local server (1280×665, 1280×460, phone): pop-up whole and inside the screen; button 25px clear of the wave; a real
  mouse drag posted {slide 2, left, bottom} and the words drew there. NOT seen with a login: the search box and the size line in
  the editor (covered by tsc, eslint and the tests only).
- 22 Dec 2026 (owner on astroauragurukul.com: "maine review likha, lekin site par kahin nazar nahi aa raha"): a review written in the
  app (poster_testimonials) reached the card only when the website was first built, so the reviews section kept its placeholder.
  Now api/poster/testimonials (save, approve, delete) writes the approved reviews into the owner's cards' reviews block
  (lib/review-sync.ts `withAppReviews`, items carry `rid`; the owner's own and Google's lines stay; review-sync-server.ts).
  A review saved BEFORE this fix shows after it is saved once more (Edit → Save) or any other review is saved.
  DEPLOYED 22 Dec 2026 (owner: "haan, deploy karo"). Not yet seen on a real site: it needs a review saved from a logged-in account.
- 22 Dec 2026, overnight review of every page of astroauragurukul.com (owner: "har page ka lookup dekhna … jo galtiyan hain sahi
  karo … professional look", with leave to build and deploy without asking). Fixed in the software, for every site:
  (1) an inner page whose top photo is a printed poster (site.photoKinds, or a post on the Updates page) shows the poster WHOLE beside
  the title over a soft blurred copy of itself — the title no longer runs over the poster's own words (page-parts.tsx Masthead,
  `data-poster`, `.mh-whole`); on a phone the whole poster is drawn above the title only when the owner chose it for that page.
  A page's own top photo (CardPage.head.photo) is now in the photo check (site-quality.ts bannerPhotos), so it is marked the next
  time the editor is opened — until then such a page looks as before (Astroaura: Courses and About Trainer).
  (2) About photos that are posters are drawn whole (about.tsx / abouts.tsx `data-poster`).
  (3) the home list of services: a row with no photo shows the item's first letter on a soft tile (not an empty hole), and the count
  uses the trade's word ("4 courses", not "4 services") (catalog.tsx PriceListInner).
  (4) a video section: heading left, film right on a wide screen (it was 675px tall on a laptop) (page-more.tsx `.gb-vid`).
  (5) a form section is as wide as its neighbours, and the WhatsApp / call number sits under its heading on a wide screen
  (page-more.tsx FormSide, `.gb-form-ways`).
  (6) a whole poster banner on a phone: the banner is as tall as the poster plus its words (no long dark empty band); a height the
  owner set stays (site-smart.tsx).
  (7) the story template writes "an online …" (card-text.ts).
  Checked locally at 1280×665 and 375×812 (Contact, Updates, Home); tsc, eslint clean; 55 tests pass.
  NOT changed (the customer's own words, for the owner to fix in the editor): "Classes at Video/Live", "Classes are held at online",
  "Ask which batch timing at our suits you", "is a Online coaching centre .", the About ticks "Home service / Tohana & nearby /
  Fair prices / Expert team", the empty Testimonials page, and a page named "shubhora" inside the customer's card.
  Editor: not opened (the owner's tab holds an unsaved draft and a second editor tab shares its preview storage).
  DEPLOYED 22 Dec 2026 (3ce17273) and seen live at 1280×665 and 375×812: Contact and Updates tops, "4 courses" with letter tiles,
  the film 683×384 beside its heading, the number beside the form, the phone banner 594px tall (was about 700).
- 23 Dec 2026 (owner: "jo baaki hai wo bhi update kar do"): (a) the wrong sentences on astroauragurukul.com were corrected in the
  editor and saved (live): "Live online classes on video", "Ask which batch timing suits you.", "Classes are held online, Monday to
  Saturday.", "…is an online coaching centre.", "…master chart analysis, call us…", and the About points are now "Flexible learning
  from home / Learn from anywhere / Expert guidance & certification" (words from the customer's own posters). (b) Courses and Gallery
  tops show the new whole-poster look (the photo check ran when the editor was opened); phone checked on Courses, Contact, Updates,
  Gallery. (c) the editor's search box was tried live ("popup" → Announcement bar, "रंग" → Colours & fonts).
  (d) editor top bar: "Undo save" / "View site" are icons below 1536px so Save stays on the one row at 1280px
  (poster/website/edit/page.tsx) — DEPLOYED 23 Dec 2026 (owner: "haan, deploy karo") and seen in the live editor at 1280px: one row.
  Still open: the empty Testimonials page and the "shubhora" page inside that card (the customer's); the drag handle was not dragged live.
- 23 Dec 2026 (owner, on jaidevrajwal.com: "jo album pehle bani thi wo pehle hi hai … nayi wali sabse upar dikhni chahiye, ek option
  lagaiye"): the gallery of albums shows the NEWEST album and photo first by default; a switch in the Gallery panel ("Newest first /
  Oldest first", components/poster/site-photos.tsx) turns it back. Stored as `order: "old"` on the gallery block (lib/types.ts), set by
  POST /api/card/photos { action: "order", oldFirst }. lib/gallery-programs.ts programsOf(items, albums, oldFirst): albums with a date
  still go by their date (newest date first, before the undated ones); undated albums, the photos inside every album and the loose
  photos are newest-added first. The panel lists them the same way. A plain photo wall with no album and no video is unchanged (its
  tap-to-change slots go by position). tsc, eslint clean; gallery tests 12 pass. DEPLOYED 22 Dec 2026 (owner: "haan, deploy karo")
  and seen live on jaidevrajwal.com/gallery (Wellwa, Jammu, Business Meeting, Digital India: newest first). The panel switch was not
  tried live. That deploy lost its SSH connection twice: during the .next upload (new files under the old running app, so pages broke
  with ChunkLoadError until it was finished) and again during npm ci. Finished by hand: BUILD_ID on the server matched and node_modules
  was complete, then only the steps of deploy.sh after npm ci were run. After any EXIT=255: check the live site at once.
  Set-up "Who is it for?" (My business / Shubhora / Both): the owner asked to bring the page back "for everyone"; today it is the box
  on top of the "Your website" screen (24 Oct 2026 merge), shown when the account has a partner ID. Screenshot given to the owner
  (work/signup-who-is-it-for.jpg, untracked). The owner's test account (@TusharYadav395) has no partner ID, so by the 17 Oct 2026 rule
  it does not see the box. Asked what a non-partner should get, the owner said "pehle jaisa rahne do": NOTHING CHANGED, do not re-offer.
- 22 Dec 2026 (owner: "edit itna easy … simple, khachpach nahi, classic … naya banda bhi kar paaye", then "haan, shuru karo" for parts 2, 3, 4 of
  the list): the menu list of the Header panel is rebuilt (components/poster/menu-list.tsx): one plain row a line, hold ⠿ to drag
  (arrow keys too), a tap on the row opens its actions in words, and ONE "+ Add to menu": new page / link to another website / a part
  of the home page. A link or part is a menu line with `url` or `sec` and an id "x-…" (lib/site-header.ts MenuTarget, menuTargets,
  menuOps add / drag / retarget / drop). Headers get them as extra entries of resolveMenu, so every design draws them; the tap is
  handled in one place each: site-adv/index.tsx `open` and site-view.tsx `go` (lib/menu-target.ts). A line to a part that was removed or
  hidden is not drawn. No stored link/part = every header exactly as before. Tests 73 pass, tsc and eslint clean. Tried on a
  temporary local page (removed): drag, link, bad address refused, part, put under / take out, phone menu, basic site, sweets-kitchen
  design (link only). NOT tried: inside the real editor with Save. DEPLOYED 22 Dec 2026 (owner: "haan, deploy karo"), live sites checked.
  Parts 5, 6 and 1: the next notes.
- 22 Dec 2026 (owner: "haan, shuru karo", parts 5 and 6 of the same list): the header can have TWO buttons. `site.header.cta2` (lib/site-header.ts
  HeaderCta, secondCta) is a plainer button to the left of the first; both can also be a link to another website (kind "link", `url`).
  No cta2 = the header exactly as before. The second is not drawn when it repeats the first, when the business lacks what it needs, or
  with "No button". With two buttons a one-row header shows one page less before "More". On a phone they are in the menu. Only the
  standard Premium header has buttons to choose (as before). Header panel: "Buttons" step (CtaPick), long notes shortened or moved
  behind "?". Tests 74 pass, tsc and eslint clean. Tried on a temporary local page (removed): all choices, 6 header designs at 1110 px, the phone menu,
  Hindi panel. NOT tried: the website itself in Hindi with two buttons. DEPLOYED 22 Dec 2026 (owner: "haan, deploy karo"), live sites checked.
- 22 Dec 2026 (owner: "ab editor ki chhoti pehli screen wala kaam shuru karo", part 1, the last of that list): the website editor opens on six big
  names (components/poster/editor-start.tsx: Header, Banner, Pages, Products in the trade's own word, Photos = the gallery, Contact) and
  "More options", which opens the four tabs and their lists exactly as before (`more` in website/edit/page.tsx, kept in sessionStorage
  "ed-more"; "Back to the short screen" returns). The search box and the "% ready" line are on both. The four tabs show as soon as a
  part or section is open. Tried in the real editor on a temporary local page with every /api answer faked (removed): the six names,
  all four tabs, back, 1280 px and 375 px, a Premium and a basic website; and Save after adding a second header button and a
  home-part menu line (the right `header` is sent). NOT tried: signed in on a real account; the screens inside frames (Pages, Contact)
  need a login. DEPLOYED 22 Dec 2026 (owner: "haan, deploy karo"), live pages checked.

## 20 Dec 2026 (later) — poster caption / versions, photoshoot outfits, full editor test — all DEPLOYED and pushed
- **Poster card** (6b82e6a5, 4bc6a795): "Caption और hashtags" box (read / edit / AI rewrite / copy / save on posters.caption —
  /api/poster/caption; the AI also reads the calendar's title / sub / offer / note) and "पुराने versions" (every picture made for the
  day, tap = keep, free — remake action "versions"). Tested live on @JS_Yadav (caption AI not saved).
- **Photoshoot "Clothes on a model"**: who wears it + background (7dca9d67); up to 4 more garments in one go, one front photo + name
  each, same model / background, results labelled per garment, total credits asked first (4bc6a795). The box shows live; NOT run
  with real credits (no garment photo).
- **Editor test (owner: "Poora editor test karo")** on Licure, nothing saved while testing; fixes 0dfba0ba, f35da2fd + the next one:
  banner step-1 note says "above"; About counter says "words"; a logo upload trims plain edges (upload logoTrim) and the Header panel
  offers "Cut empty edges" when a logo has wide margins (Licure's logo trimmed and SAVED on the owner's yes: header logo 40×40 → 120×40;
  "Undo save" brings the old one back); the Home gallery row is named "Photo gallery" / the owner's own heading (every gallery design
  draws its own words, never the block title); a button section has its words + page / link in its sheet; a products / services block
  sheet has a button to the full Products & services panel; the About buttons say what each changes; Save goes dark again when a change
  is taken back by hand (card equals lastSaved); the About "Heading" box says it is often the small line on top.
- Not tested: the editor at phone width (Chrome would not shrink; the built-in browser needs a login).

## 19–20 Dec 2026 — post time, Home speed, spelling check — all DEPLOYED and pushed
- **Post time** (a3a085c1): Social page picker — Facebook / Instagram / Google post at 4 AM (default), 9 AM, 1 PM or 7 PM IST.
  Migration 0120 (`post_slot` on social_accounts + google_accounts, run). `social-autopost.mjs --slot=morning|afternoon|evening`;
  pm2 crons neuraledge-autopost-9 / -13 / -19 (started once on the server with `pm2 start ecosystem.config.cjs --only …` + `pm2 save`;
  deploy.sh does not start new crons). WhatsApp Status always stays in the 4 AM run. Tested live: 9 AM saved, set back to 4 AM.
- **Home speed** (55f96f2b): site/order goes out with the profiles; /api/poster/calendar and /api/poster/addons read in parallel.
  Measured: calendar 1.6 → 1.05 s, addons up to 3.3 → 0.9 s. The rest is distance: the VPS is in Singapore (owner's ping ~270 ms);
  an India (Mumbai) server would be the next big gain — owner's money decision, not raised yet.
- **AI headline spelling check** (poster-engine.mjs closeEnough): now word by word (≤ 4-letter words exactly, nukta ignored). The
  old 85% whole-line match let "वाला आओ" pass for "वाला आरओ". After 2 failed tries the day falls back to a code-drawn design.
- **Photoshoot**: a product's screen is shown lit as in the reference, never a blank black panel.
- **Meta App Review** (20 Dec): Instagram publish counted; `pages_manage_posts` still "0 of 1" — a real post went to the Wellwa Life
  Page on 20 Dec ~10 AM IST (Home → Post on Facebook); Meta counts within 24 h, then Save + Submit (owner wants it submitted).
  Creating a scheduled task that submits by itself was refused — check it when the owner asks. **Play Store**: in review since 18 Dec.

## 18 Dec 2026 — Part 6: Facebook / Instagram Lead Ads forms → CRM — DEPLOYED + migration 0118 run (18 Dec); DORMANT until Meta App Review + env flag; never tried with real Meta
- Off for everyone until `META_LEADS_ENABLED=1` (Super Admin / owner emails see it for testing) AND migration 0118 ran AND Meta approves
  `leads_retrieval` + `pages_manage_metadata` (docs/meta-app-review.md Part 7: dashboard steps, use-case text, Video 4). Existing Facebook
  connect / posting / ads / WhatsApp Cloud unchanged (SCOPES untouched; /api/social/callback only branches on state provider "fbleads").
- CRM → Settings → Lead sources → Facebook card: "Connect Facebook lead forms" (separate login, `META_LEADS_CONFIG_ID` config if set,
  else a scope list) → tick Pages → `POST /{page}/subscribed_apps subscribed_fields=leadgen` → `fb_lead_pages` (one owner per Page).
  Per Page: connected, last lead, last error, Disconnect; failed fetches ("reconnect") + Retry; leads without a phone listed (not created:
  crm_inbound_lead keys on phone). Zapier steps kept as option B.
- `/api/meta/webhook`: GET verify (`META_WEBHOOK_VERIFY_TOKEN`, else `WHATSAPP_VERIFY_TOKEN`); POST HMAC with `META_APP_SECRET` (401 if
  bad), 200 at once, work in `after()`: once per leadgen id (`fb_leadgen_seen`) → Graph lead with the Page token → crm_inbound_lead
  (source "Facebook lead form", tag facebook-lead) → leads.src=facebook_lead, ad_title, email → alertNewLead. Failed ones retried on the
  Page's next webhook or the Retry button.
- Ads: goal "Get leads (form)" (OUTCOME_LEADS, LEAD_GENERATION, ON_AD, a simple FULL_NAME/PHONE/CITY form, SIGN_UP CTA) shown and
  accepted only when the switch is on and the ad's Page is connected for lead forms. Lead-ad results (cost per lead) in "My ads" NOT built.
- Safety (review fixes, 18 Dec): the lead-forms state carries a nonce that must equal an httpOnly cookie (sh_fbl, 15 min) of the
  browser that pressed Connect, and the Supabase cookie login at callback time must be the owner in the state; candidates live 15 min
  and only that owner can tick them. Leads stuck "pending" over 10 min (restart) are re-claimed by the next webhook of the Page / Retry
  (card shows "N leads waiting"); a lead is only ever given to the owner it arrived for (else owner_changed); Disconnect drops the
  owner's pending/failed rows for that Page.
- **TODO (not fixed, by choice — do not change live behaviour unasked):** the NORMAL Facebook/Instagram connect (/api/social/connect →
  callback) has the same weakness: its state is only HMAC + 15 min, not bound to the browser, so a dialog link sent to a Page admin
  would land their Pages as candidates in the sender's account. Same fix as above (nonce cookie + logged-in check) when the owner agrees.
- NOT verified: no real Meta call made (no App Review yet); tests src/lib/fb-leads.test.mjs (pure part only).

## 18 Dec 2026 — Part 5: website PREVIEW first, pay later — LIVE: deployed + migration 0117 run (18 Dec); no real preview made yet, never paid for real
- Why: people stop at the payment ("pehle website bana do"). Make screen: first button "See my website free (preview)" (Hindi twin),
  the three order buttons stay below under "Pay and go live now". Shown only while `orderState.previewOk` (never once paid, never twice;
  hidden before 0117 → the old flow exactly).
- `POST /api/site/preview {op:"start"}` → `lib/site-preview-server.ts startPreview`: limits (lib/site-preview.ts): filled form (name +
  business), account ≥ 2 min old, once per account, once per MOBILE LOGIN (p91…@phone only; email logins get no preview; metadata and
  business phones only block; unique index on mobile), once per browser (httpOnly cookie `sh_pvd`), 200 a day in all, 40 per franchise,
  2 per IP. **Real protection needs an OTP at sign-up — NOT built**; these only make a second free preview slow and visible. Then the SAME
  AI build (`/api/card/build {preview:true}`, allowed unpaid only by `takePreviewBuild` — the account's own unbuilt row, 3 tries). Premium
  extras never run for a preview. The made website goes to `site_previews.data` (service role only, RLS no policies) — NEVER to cards, so
  /c, custom domains, sitemap, OG, vcf, manifest, IndexNow never see it; the job is claimed, hidden from GET /api/card/build, never
  joined by another POST and never returned (jobView drops a preview job's result) — the content is only drawn at /preview/<token>.
  A preview never made (3 tries used, or 3 days old) is "failed": the normal Pay buttons with a short note.
- `/preview/<token>` (+ `/<page>`): same SiteView renderer, noindex meta + X-Robots-Tag (next.config), fixed top/bottom bars "Preview — goes
  live after payment · Pay and go live", diagonal PREVIEW. 7 days; then "Preview ended — pay to make it live" (kept 30 more days).
  `/preview/<token>/pay` opens the payment with no login (an open package link, else a new own one at list price).
- Order page stage `preview` (lib/site-order.ts): open / copy / WhatsApp the link, days left, Pay Standard / Premium. Card & Website shows it too.
- Pay → `settleRequest` → `applyPackage` → `makePreviewLive`: the preview is the live website at once (no 24 h hold), tellSiteLive,
  paid_at. Premium's design then runs from the order page (premiumPending → start) — needs the owner to open the app once. Package links
  made by admin / franchise (`[pkg:…]` note, ≥ list price) now apply the package like a self order (seller_id kept). Admin → Websites →
  "Previews" tab (franchise-scoped): mobile, plan, made, days left, reminders, paid; Copy preview link; "Payment link" (admin/franchise link).
- Reminders: `/api/cron/site-preview` + scripts/site-preview.sh, deploy.sh cron :25 hourly; notify type `site_preview`; 1 day, 4 days,
  6 days ("ends today / tomorrow" by the IST end date), 10:00–19:00 IST, 3 max, never after payment, never to demo or "(ignore)" accounts;
  Hindi for a hi / hinglish account, else English (isHindiLang).
- Also: `searchListed` no longer lists a Premium website still in its first-day wait. Tests: src/lib/site-preview.test.mjs.
- NOT verified: no browser run, no database run, no real payment. To go live: run migration 0117, deploy (cron line is in deploy.sh).

## 18 Dec 2026 — CRM Part 4: automatic follow-up sequence LIVE: deployed + migration 0116 run (18 Dec); default OFF, no account has switched it on; never tried on real WhatsApp
- CRM → Settings → "Auto follow-up" (owner, own CRM only): on/off + up to 5 steps (day after start + text; fill-ins {name}
  {business} {phone} {site} {card} {checklink} {price}). Defaults days 1/3/7/14, English or Hindi by the app language; a Shubhora
  sales CRM (seller card or `sales_teams.crm_owner_id`) gets Google-check / our work / price / last check-in, a shop gets shop ones.
  Saved in `owner_prefs.crm.followup` (no migration for settings). Off for everyone until the owner switches it on.
- Start ONLY if the lead wrote first (wa_messages in) or a call logged connected / call_back; never opted out, not-interested,
  personal/team, blocked list, won/lost, hidden number, last message a STOP (STOP_RE in lib/crm-followup.ts, Hindi too; now also
  used by wa-cloud, which opts out even with the account switched off). Bridge follow-up enabled (GET /followups; offline = assume
  on) → anyone who EVER wrote in is never started, and a running row stops when they write (bridge_ai). Cron picks up leads touched in the last 3 days (trigger within 3 days); hooks: wa-cloud inbound, /api/crm/calls. A stopped row
  never restarts by itself; the lead page line (Stop / Restart) restarts under the same rules.
- Stop: a reply after a send → "Replied to follow-up — call back" task for the holder + push (before the first send a reply only
  moves the start); won/lost/opted out/not interested/blocked; bridge took over. Detected in the cron too (bridge inbound).
- Send: cron `/api/cron/crm-followup` + scripts/crm-followup.sh, deploy.sh cron line at :07/:22/:37/:52; 10:00–19:00 IST; 5 per owner
  per run, 60 per owner per IST day, 20–40 s between sends, ≥20 h between two to one lead. Cloud: step 1 ~20 h after their last message (inside 24 h),
  later steps outside 24 h → WhatsApp task. Re-check of lead / block list / inbound right before each send. Fail → retry next run
  once, then skip; a timeout is never retried (advance, last_error timeout). Lines with an empty fill-in are dropped; a shop with no
  business name sends nothing (held, last_error). Cron: phase 1 checks every owner, phase 2 sends oldest-waiting owner first. Files: lib/crm-followup.ts (+ .test.mjs), lib/crm-followup-server.ts,
  api/crm/followup, components/crm/followup.tsx, migration 0116_crm_followup.sql. Never run against real WhatsApp yet.

## 18 Dec 2026 — Sales team (Admin → My team) LIVE: deployed, migration 0115 run (18 Dec); no real member added yet
- Owner: "start karo". `/admin/team` (franchise login + Super Admin; menu "My team"): telecaller / sales executive / manager by
  name + mobile. No second CRM: a team works in ONE account's member-app CRM (franchise: `owner_user_id`, else its first panel
  login; Shubhora: the Super Admin who adds the first member — `sales_teams.crm_owner_id`); a member is a `crm_agents` row there and
  opens `/poster/crm?team=<owner id>`. A mobile is NEVER linked by itself (sign-up has no OTP): an account on it is only noted
  (`found_user_id`: at add, by "Check again", or by `notePendingAccount` in /api/account and /api/crm/workspace) and the row shows
  "Account found: <name>, made <date> — Confirm"; only the franchise's Confirm makes the `crm_agents` row. No login is made,
  nothing is sent — the page gives the invite words to copy. Remove / switch off → the CRM row first (a failure is shown and
  nothing is marked), then open leads and tasks go back to unassigned.
- Files: `lib/sales-team.ts` (pure, tests), `lib/sales-team-server.ts`, `lib/sales-team-access.ts` (who sees / changes which team:
  own = write; a parent's sub-franchises and the Super Admin's franchise filter = read-only), `/api/admin/v2/team` (+ `/funnel`).
- Who sold it: member link `/start?f=CODE&s=<member code>` → `sales_attributions` (once, new accounts only); payment links carry
  `payment_requests.seller_id` ("Sold by" in the ₹ link form); Users list shows "by <member>"; incentive per role (flat ₹ / %) and a
  monthly statement on the page — numbers only, franchise_ledger untouched.
- Funnel: CRM stages `visit_fixed`, `visit_done` (every stage list; hi + en); a lead in Visit fixed with a holder and a time → that
  person gets an app notification (`lib/crm-visit.ts`, push only); Funnel tab: leads → called → visit fixed → visit done → paid
  (visits read from the stage-change lines in `lead_events`, so a lead that went on to Won keeps its visit).
- `supabase/migrations/0115_sales_team.sql` — RUN 18 Dec 2026 (SQL editor, "sales team ready").
- tsc, eslint, 423 unit tests pass. NOT opened in a browser, NOT run against the database. Not built: a telecaller handing his own
  lead to an executive himself (the owner / a manager assigns it).

## 6 Dec 2026 — Website modules C (batches, property listing, portfolio) DEPLOYED (ddc16508) on the owner's yes
- Built by 3 agents in parallel, merged here; docs/website-framework.md "Modules C — …". Editor → Settings → Website modules: three
  more switches. Batches (`lib/module-batches.ts`, `mb-`), Property listing from items' Details (`lib/module-property.ts`, `mp-`,
  one-line hook in estate.tsx), Portfolio from gallery albums (`lib/module-portfolio.ts`, `mf-`; only each project's cover is left
  off the home page's own photo sections — flow.tsx / content.ts / proof.tsx).
- Bench quick, 59 shops: engine / phone / computer 100; the 6 new mod-* shops 100. 319 unit tests pass.
- Checked live on the demo account (not saved): the sheet shows all three; a batch draws the week grid, the row and "Join this
  batch"; Property / Portfolio explain what to fill when nothing qualifies. Wording fix after that (1 batch / 1 item) committed, not
  deployed. Not checked live: Join → booking sheet, a real property / album card.

## 5 Dec 2026, late night (2) — demo-account test; brochure + Google sheet fixes DEPLOYED (267e3d28) on the owner's yes
- Tested signed in as the demo Saree Store (sunita-sharma): brochure / standee PDFs (200, real PDFs, 1–3 s), modules sheet (cart "+ Add" →
  stepper → order bar; turned back off, not saved), Google sync sheet (account not connected → now a "Connect Google" button).
- Fixed: numbered steps / "How we work|How to shop" blocks and sample products were printed in the brochure and sent to Google as
  Services (`isStepsBlock` / `isStepItem` in seo.ts). Checked live: schema and brochure clean.
- Kit inbox: 6 drafts waiting — the owner decides (my advice: approve stay-faq, dining-questions, bridal-boutique-proof; reject
  sweet-delights, gallery-showcase, motors-gallery-highlight). Not testable here: real Google sync, IG/FB carousel publish.

## 5 Dec 2026, late night — switches ON + area-pages fix DEPLOYED (194c5219) on the owner's yes
- Server `.env.production.local`: REVIEW_STARS, AREA_PAGES, SITE_LEGAL, SITE_ALERTS, GOOGLE_SYNC = 1 (owner: "aap inko on kariye").
  Crons: /etc/cron.d/shubhora-site-alerts (05:00 UTC), shubhora-google-rating (03:30 UTC).
- Area pages: "All India", "Online", "Worldwide"… are never an area (`isRealPlace`). Checked live: /c/mamta-s-wedding-zone/in/all-india
  and /c/dr-js-yadav/in/online → 404; no card area page in the sitemap now (the 88 /in/ entries left are the city directory).
- Still OFF: CUSTOMER_CONFIRM (auto WhatsApp from the owner's number = ban risk) — only on the owner's explicit word.
- Review stars: none live yet — need ≥2 real rated reviews on a site.

## 5 Dec 2026, night — rounds 6–7 DEPLOYED (63aa0f53) on the owner's yes
* Checked live: all sites 200, no error page; /poster/numbers, /poster/share open; area pages 404 and legal pages unchanged while
  their switches are off; the new admin / cron / owner APIs answer 401 without sign-in.
* Signed in on @Radhe_Radhe (looked, clicked nothing that saves): My numbers shows 345 visits / 35 taps / 4 leads for 7 days; the
  Share screen has Brochure + Standee A5 / A4; Editor → Settings has Booking hours, Sync from Google and Website modules.
* Found live: 86% of button taps fell in "Other" (real names like item-ask-, cat-enquire, dk-float, cta-join, vcard). Fixed in
  3d7f0a40 (+ "Saved contact / shared" and "Join / sign up" rows, tests) — committed, pushed, **NOT deployed yet**.

## 5 Dec 2026, evening — rounds 6–7 MERGED (137ba9b0), NOT deployed
* Four branches merged here (owner-numbers, google-round6, reach-legal, modules-b); conflicts only in docs/website-framework.md and
  one editor import/row (both sides kept). tsc clean, 314 unit tests, quick bench 53 TEST shops 100 / 100 / 100 (6 new mod-* shops 100).
  Seen on a phone width in the mirror: the order cart (Kitchen, Hindi) → sheet → WhatsApp text "… × 1 — ₹549 / kg, कुल ₹549";
  the quote form (interior); the team section (clinic).
* What came in, and its switch (all OFF unless noted):
  - My numbers `/poster/numbers` (visits, sources, buttons, bookings, leads; Today / 7 / 30 days) — no switch; Home's card links it.
    Site alerts to the owner on WhatsApp: `SITE_ALERTS=1` + a daily cron for `/api/cron/site-alerts` (not installed).
    Optional SQL `supabase/migrations/0105_owner_numbers.sql` (faster counts; not applied).
  - Google: review stars `REVIEW_STARS=1`; area pages `/c/<name>/in/<area>` `AREA_PAGES=1`; "Sync from Google" in Editor → Settings
    (no switch, owner's tap); daily rating refresh `GOOGLE_SYNC=1` + cron `/api/cron/google-rating` (not installed).
  - Legal pages `/privacy` `/terms` `/refund` per site + footer links `SITE_LEGAL=1`; brochure + QR standee PDFs on the Share screen
    (no switch); customer WhatsApp confirmation after a booking / enquiry `CUSTOMER_CONFIRM=1` — risk: messages a number that never
    wrote to the business; keep off unless the owner accepts that.
  - Website modules (Editor → Settings → "Website modules", the owner's own choice, no switch): order cart → WhatsApp, quote request,
    packages, team.
* Not seen signed in: the numbers page, the modules editor sheet, the sync sheet, the Share screen PDFs. Not run: any Google call,
  a real PDF, the alerts cron.

## 5 Dec 2026, afternoon — "complete all now"
* Door picture fix a1803168 DEPLOYED and seen live.
* Kit inbox cleared: "Customer Reviews" approved (bench 100), "Electric Vehicles" rejected (a fixed English EV line that would be
  wrong on other motors shops). Now 3 approved, 3 rejected.
* Server env now also has KIT_BUILD_DRAFTS=1 and KIT_MONTHLY_DRAFTS=1 (`/opt/neuraledge/app/.env.production.local`); cron
  `/etc/cron.d/shubhora-kit-monthly` (2nd of each month 10:00 IST → scripts/kit-monthly.sh, log /var/log/shubhora-kit-monthly.log).
  Run once by hand: 6 drafts made (motors, general, sweets, bridal, dining, stay), waiting in the Kit inbox for their bench + ✓/✕.
* Rounds 6–7 of docs/website-framework.md started in parallel (four agents, own branches, not merged): google-round6 (review stars,
  area pages, Google Business sync), owner-numbers (/poster/numbers, alerts), modules-b (menu/cart → WhatsApp, quote, packages,
  team), reach-legal (privacy/terms/refund pages, brochure + QR standee PDFs, more site languages, customer confirmation).
* Admin 2-step verification is still not set: only the owner can do it (needs their authenticator app).

## 5 Dec 2026 — Home: week numbers, pictures on the doors, posters beside ideas, calendar grid first — DEPLOYED (c85f1e88)
* Website card on Home: visits today / this week / button taps from `card_events` (owner's own rows) under the all-time count; the
  poster and website doors carry today's poster and the banner photo; "Your next posts" shows the poster made for each day; the
  calendar opens as the month grid on a wide screen and remembers the choice. Seen live on @Radhe_Radhe: 28 today, 322 this week,
  21 taps; calendar opened on the grid.
* The first door pictures were a full-width band that cut a text poster and put the icon on its words: changed to a whole thumbnail
  beside the icon in a1803168 — committed and pushed, **NOT deployed yet** (waits for the owner's yes).

## 1 Dec 2026, 16:20 IST — home redesign + booking hours DEPLOYED (9ef11036) on the owner's yes
* **App home (/poster) redesigned** after a read-only look at the competitor Scalio (scalio.app; notes in docs/scalio-review.md):
  greeting; a named card "Your website & card" (Live, the address, "Opened N times so far", Share / Copy / Open); "What do you want to
  do today?" with four doors carrying the day's numbers (HomeActions in components/poster/home-parts.tsx); "Today's work" is one calm
  line when nothing waits. **The view count was always 0**: lib/cloud.ts fetchMyCards read `data.views` (a stale copy) — it now reads
  the `cards.views` column. Seen live on the owner's view of @Akhilesh488: "Opened 49 times so far", "1 waiting for you today".
* **Booking hours**: Editor → Settings → "Booking hours" (components/poster/booking-hours.tsx, lib/site-booking.ts, `site.booking`):
  on/off, days, from–to, 30 / 60 min, days ahead, closed dates; the booking API and BookTime follow it; nothing set = 9 am–8 pm every
  day as before. 8 unit tests. NOT opened signed in yet. The WhatsApp desk's own booking slots (bridge/shop-desk.mjs) still ignore it.
* Also in this deploy: a one-or-two-row timings block on an inner page gets "Ask on WhatsApp"; Tailwind reads src/ only.
* **Local speed**: reading the project through /mnt/c had become very slow. Use the preview config **next-dev-mirror**
  (scripts/bench/mirror.sh keeps a run-only copy in ~/wellwa-bench-mirror on the Linux disk; never edit or deploy from it). Full bench
  there: 47 TEST shops, 554 pages, 100 / 100 / 100 (about 25 min with the bench tab kept in front); results land in the mirror's
  work/bench/results.
* After the deploy: all live sites 200, booking API answers, WhatsApp still connected (no 405 since the fix; old 405 lines remain in
  the log from before).

## 1 Dec 2026, 14:50 IST — two live fixes DEPLOYED (1e893394) on the owner's yes
* **WhatsApp link was down for everyone** (owner: "whatsapp connection ka code and bar code check kar le"). From 1 Dec WhatsApp
  refused every socket with 405 (21,000+ closes in the bridge log that morning): no QR, no link code, the four linked numbers
  reconnecting only now and then. Cause: the WhatsApp Web version built into Baileys 7.0.0-rc14 was retired. Fix in
  bridge/index.mjs: `currentWaVersion()` reads the current version from WhatsApp Web (`fetchLatestWaWebVersion`, kept 6 h, library
  default as fallback) and passes it as `version`; after a 405 the wait grows 2.5 s → 60 s and the log prints 1 line in 20.
  Proved on the server before the fix (built-in 3/3 → 405, current 3/3 → QR) and after the deploy: the bridge restarted, all four
  tenants "connected as …" on the first try, 0 × 405 since, `/status` connected on ports 8801–8803, and the dashboard's WhatsApp page
  shows a QR again. NOT tried: the link CODE ("On this phone") — it needs a real phone number. If 405 ever returns, look for
  "[wa] WhatsApp Web version" in `pm2 logs neuraledge-bridge` and consider updating the baileys package.
* **"Know more" on the Shubhora strip** opened the same website on a Premium site (`/c/<name>/shubhora` → home): the advanced
  renderer does not know the hidden Shubhora page. site-view.tsx now lets the basic page draw that one address. Checked live on
  /c/aarvion/shubhora: title "Shubhora – Akhilesh", the plans page, no broken photo.
* This deploy's local build was slow (Tailwind 37–45 s on this machine; the whole deploy took ~17 min). The local dev server still
  times out on globals.css — the bench could not run locally today.

## 1 Dec 2026, afternoon — finishing batch DEPLOYED (8d9b5968); kit switches ON on the server
* Owner: "जो बनानी है वो सब स्टार्ट करो और फाइनल टेस्ट भी करो … जो बटन ऑन करने हैं करो". Built by three agents, merged here:
  looks (🎨) for the six family designs (lib/design-parts.ts; Kitchen/Practice/Campus/Desk/Address/Profile: banner 3 looks + main list
  2–3 looks), Phase 7 round 3 (build-time draft "as new" `KIT_BUILD_DRAFTS`, drafts on inner pages via recipe `place`, monthly
  drafting `/api/cron/kit-monthly` + Kit inbox button, carriers in the inbox), a booking button that falls back to WhatsApp / call when
  no hour is free (lib/book-action.ts), and the first-time two questions style + tone (lib/site-taste.ts; choose screen, build form,
  Edit → Design → "Style & tone").
* Server env (`/opt/neuraledge/app/.env.production.local`, chmod 600): KIT_SECTIONS=1, KIT_OWNER_DRAFTS=1, KIT_AUTO_SECTIONS=1,
  KIT_USAGE_ORDER=1. Still OFF: KIT_BUILD_DRAFTS, KIT_MONTHLY_DRAFTS (+ cron line not installed, see docs/kit-grows.md),
  NEXT_PUBLIC_BOOK_OWNER_OFF.
* Tested live: Kit inbox AI drafts (4 made, server bench ran, all 100; 2 approved — sweets "Fresh Sweets & Bakery", motors "Showroom
  Visit"; 2 rejected), editor "More sections" → Add → Save showed it on the TEST site, "Ask AI" made a real 4-scooter section, Drop and
  Hide removed both and the TEST site was saved clean. After the last deploy: every site in the sitemap + demo1 + jai-dev-rajwal 200,
  no error page; booking API answers free hours; the choose screen shows the two questions; editor bars fine on the TEST site.
* NOT tested live: the six designs' new looks on a page (no site of those families to test on; the local dev server's Tailwind step
  took 37–45 s and timed out, so the local bench could not run after the merges — 251 unit tests + 47-shop card build passed), the
  booking WhatsApp fallback on a phone, answering the two questions. Chrome's admin session had switched to a real owner
  (@Akhilesh486), so nothing was clicked there.
* Cleanup done: all agent worktrees and their merged branches removed (.claude/worktrees was 3.8 GB).

## 1 Dec 2026, late morning — Phase 7 round 2 DEPLOYED (6542fc18) on the owner's yes; all its switches still off
* Checked live after the deploy: every site in the sitemap + demo1 + jai-dev-rajwal → 200, no error page; `/preview/kit-draft` 200;
  `/api/site/kit-sections` 401 and `/api/admin/v2/kit-drafts` 401 without sign-in; `/api/site/kit-draft` → `{ on: false }`.
* Checked signed in (Chrome, TEST site @TestClaude, now on a Premium design): the bar shows "✏️ Edit ◀ 🎨 Look ▶"; ▶ changed the
  banner's look, Undo brought it back, nothing saved; that Undo was recorded — Kit inbox → Weak looks says "1 look events read"
  (one TEST event in kit_look_events).
* NOT checked: an AI draft (Kit inbox "Ask the AI" — left for the owner, it calls the AI), so the draft bench on the server's
  browser has not run yet; "More sections" in the editor (needs an approved draft and KIT_SECTIONS=1).

## 1 Dec 2026, morning — edit bar fix LIVE (7f78e70a); Phase 7 round 2 MERGED at fc846706 (deployed later that morning, see above)
* Live: the on-page edit bar is drawn at its on-screen size whatever the window's scale (owner: "black patti me icon clear nahi
  hai") — "✏️ Edit ▲ ▼ 👁 Hide ◀ 🎨 Look ▶". Checked signed in on the TEST site (Chrome, @TestClaude): move, hide, show, typing in
  place, 🪄, ➕, pages strip, Undo; Super Admin → Kit inbox and Website quality open; migration 0103 is applied (owner ran it).
* Round 2 (three agents, branches kit-r2-usage / kit-r2-editor / kit-r2-gate, merged): look events recorded from the editor
  (`/api/site/look-event`, lib/look-events.ts), "Weak looks" in the Kit inbox, a bench per draft (`/preview/kit-draft`,
  lib/kit-bench*.ts; approve needs a pass or an override), approved recipes offered to fitting shops (`/api/site/kit-sections`,
  lib/kit-fit.ts, kit-approved-server.ts), every design draws `site.drafts` (site-adv/draft-host.tsx), the editor's bar / typing /
  "More sections" / "Ask AI" for drafted sections (lib/site-drafts.ts, components/poster/kit-sections.tsx, `/api/site/kit-draft`).
* Switches, all OFF unless set in the server env: `KIT_USAGE_ORDER=1` (designs ordered by usage), `KIT_SECTIONS=1` (owners may add
  approved sections), `KIT_AUTO_SECTIONS=1` (a new website gets one), `KIT_OWNER_DRAFTS=1` (owner's "Ask AI" box),
  `NEXT_PUBLIC_KIT_EXAMPLES=1` (example recipes in the editor). `KIT_BENCH=0` turns the automatic draft check off.
* Checked: tsc, eslint, 195 unit tests, quick bench 41 TEST shops 100 / 100 / 100 (drafts on a library, a whole-page and a basic
  site, phone width, in each design's own colours). NOT checked: any of it signed in, the draft bench on the server's browser, any
  AI call. Optional SQL (not applied): `supabase/migrations/0104_kit_usage_view.sql` — only makes the usage counts cheaper.

## DEPLOYED AGAIN 1 Dec 2026, night (owner asleep: "कंप्लीट करके डिप्लॉय करके और अपने से टेस्ट करके … सही कर देना"): up to 091612c3 is LIVE
* Adds Phase 7 round 1 (branch phase7-kit-grows merged: recipes `src/lib/kit-recipe.ts`, renderer `site-adv/draft.tsx`, usage scores
  `kit-usage.ts`, Super Admin → Kit inbox `/admin/kit-drafts`; plan in docs/kit-grows.md). 60 unit tests pass. Two bench shops carry
  drafted sections (draft-gym, draft-kirana): drawn right at 390 px, no overflow.
* OWNER MUST APPLY `supabase/migrations/0103_kit_grows.sql` (tables kit_drafts, kit_look_events) — not applied; until then the inbox
  shows "Not set up yet" with two example recipes. No card carries `site.drafts` yet, so no live website changed.
* Checked live after this deploy (phone width): every site in the sitemap (mamta-s-wedding-zone, vipin-thakkar + its 5 pages,
  sunita-sharma, bhagwan-pratap-chhablani, dr-js-yadav, test-claude-ignore), demo1, jai-dev-rajwal, /, /login, /signup, /templates,
  /poster/site/choose → 200, no error page, no broken photo, no sideways scroll, no console error. The Showroom's test-ride buttons now
  wear their black fill on vipin-thakkar. Admin APIs 401 without sign-in; bench pages 404.
* Still NOT checked (needs a sign-in): the editor's on-page bar, a real new build wearing a new family design, the Kit inbox and
  Website quality pages signed in, the quality gate's first run on the server, any AI call (slot-ai, kit drafts).
* Known small thing: bench shop draft-gym (library design "the yoga studio") has one thin section — an older library section, not
  the drafted ones.

## DEPLOYED 1 Dec 2026 (owner: "डिजाइन अपने आप लग जाए और डिप्लॉय हो जाए"): everything up to 8500677f is LIVE
* Phases 1–6 + Phase 3 (quality gate, branch claude/quality-gate-d6a6aa merged at 8500677f; 11 tests) + on-page editor rounds 1–6.
* By the owner's choice the six new whole-page designs are the FIRST design of a new website of their trades (advanced route:
  `fixed[0]`). Existing websites keep their saved design. The owner has not looked at each design yet — expect taste changes.
* Checked live after the deploy: /, /login, /templates, /c/mamta-s-wedding-zone (bridal store), /c/jai-dev-rajwal, /c/demo1 → 200, no
  console errors, no broken photos; /api/bench and /preview/bench → 404; /api/admin/v2/site-quality → 401 without sign-in.
* NOT checked live: the signed-in editor's on-page bar (needs the owner's login), a real new build with a new design, the quality
  gate's first run on the server (watch `pm2 logs` for "[quality]"; `QUALITY_GATE=0` in the server env turns it off).
* Phase 7 round 1 (recipes, generic renderer, usage scores, Super Admin inbox) is being built by an agent on branch
  `phase7-kit-grows` (worktree .claude/worktrees/agent-a9a30b28be4d866b0) — not merged, not deployed; its migration is a file only.

## STATUS 30 Nov 2026 evening (history: written before the 1 Dec deploy)
* Phase 1 (bench fixes) 16b0eff8 · Phase 2 slots eb6a17a5 … a72bcdee (editable 91%) · On-page editor round 1 (section bar ✏️ ↑ ↓ 👁 +
  hidden strip) 3e8f9c79 · round 2 (type the owner's words on the page, lib/slot-target.ts) e70f93a7 · rounds 3–6 (photo, 🪄 AI,
  🎨 looks, ➕ add / pages strip, versions say what changed) d3b41861 … 96b9ba4e · Phase 5 (three different designs, no copy of a
  neighbour) 9d0e9530 · photo repeats c8741dbf, 3dc30097 (bench: engine 100, editable 91%).
* Phase 6 (1 Dec 2026): six new whole-page designs, one per family — Kitchen (food) d3fb7d10, then Practice / Campus / Desk /
  Address / Profile merged at ceac2651 (see the roadmap's Phase 6 notes). Quick bench 37 shops: 100 / 100 / 100. NOT deployed; the
  owner has not seen the looks yet. Agent worktrees under .claude/worktrees and branches care-family, campus-learning, services-desk,
  estate-family, profile-family are merged and can be removed.
* Phase 7 round 1 (1 Dec 2026, branch `phase7-kit-grows`, NOT merged): "the kit grows" — drafted sections as recipes + one renderer,
  usage scores, Super Admin → Kit inbox, migration file 0103 (not applied). Plan and what is left: docs/kit-grows.md.
* Phase 3 (quality gate on every real site) was built in a separate session on branch `claude/quality-gate-d6a6aa` (a081095c, rebased
  on eb6a17a5, 11 tests) — NOT merged here; merge only on the owner's word.
* Not checked inside the real signed-in editor (the local app uses the live database; no test account was made): rounds 1–2 were
  checked with a harness standing in for the editor. Check them in the editor before any deploy.
* The WSL dev server does not see edits from the Windows side: restart it (preview_stop / preview_start) before every bench run.

## NEXT (30 Nov 2026): edit on the page itself — plan: **docs/on-page-editor.md** (rounds 1–2 built, see above)
GoDaddy, Canva and Shopify editors tried on free test sites (nothing published or bought). Six rounds: section bar on the page,
tap-to-edit slots, one-slot AI, Look swipe, ➕ add / page strip, named versions + editability test. Two questions open.

## NEXT BIG PIECE OF WORK (29 Nov 2026): one website framework for every business
Plan only, nothing built: **docs/website-framework.md** — content / modules / designs kept apart, eight design families,
an editor that matches the page (draft / publish, undo, Site score), photos, Google, owner's numbers, in eight rounds.
Waiting on the owner: the top 3–4 trades.
**Round 1 DEPLOYED 29 Nov 2026 18:25 UTC** on the owner's yes, after the owner ran migration **0102**. First build stopped on a
stale `.next/dev/types/validator.ts` (dev-server cache; nothing uploaded) — removed `.next/dev`, second run ✓. Live: /api/health,
Vipin's site and the editor 200; /api/card/versions 401 without sign-in; in the editor (admin view of @VipinThakkar) the clock
button opens "Earlier versions" with "No earlier version yet" (so the table exists), status reads "Live on the website ✓", the
health line shows "Next: Timings & address is empty". A real restore not tried yet.
**Round 3 DEPLOYED 30 Nov 2026** on the owner's yes. Live check in Vipin's editor: the photo check ran by itself and the health
line said "2 banner photos are a printed poster / ad"; his live banner then showed the one clean photo on all three slides →
fixed in round 4.
**Round 4 DEPLOYED 30 Nov 2026** on the owner's yes. Live: Vipin's banner is ONE slide (the clean showroom photo), not the same
photo three times; every Showroom section carries data-sec; /c/vipin-thakkar/p-chitraka-active-star opens in the shop layout with
"PRODUCTS", ₹1,21,000, "Book a test ride" and Compare. (The clean photo itself is a showroom wall full of signboards — the
detector calls it a photo; a better photo from Vipin is the real fix.)
**Whole-page designs: hide / order — DEPLOYED 30 Nov 2026** on the owner's yes. Live in Vipin's editor (admin view): the list is
the Showroom's own nine rows; tapping the eye on "Quick actions" took it out of the preview at once ("Draft · not on the website
yet"), Undo brought it back ("Live on the website ✓", Save greyed) — nothing was saved. (Owner: "edit options proper kaam kar rahe hain puri
site pe jaise doosri sites par?" → "yes").** The Showroom and the bridal store draw their own home pages; the editor showed the
older designs' block list there, whose eye / ↑↓ changed nothing. Now:
- Data: spec.parts.hide / parts.order (site-advanced.ts SHOWROOM_SECTIONS quick·models·why·gallery·reviews·visit·faq·talk;
  STORE_SECTIONS cats·occasions·arrived·budgets·trial·reviews·bestsellers·about; showroomOrder(parts, list) = the owner's order,
  then any unnamed section in its first order; cleanParts keeps an empty hide list so un-hiding reaches the server). Saved with
  Save through advancedLook.parts like the header / banner / models looks.
- Pages: showroom.tsx Home and store1.tsx Home draw their sections from that order, hidden ones left out (the banner stays first).
  store1 Home's sections were split into a named map (same JSX).
- Editor (storeDesign, Home page): the list is the design's own sections, each with ↑↓, eye and ✏️ (opens its words screen:
  SHOWROOM_SECTION_LABELS[k][2]); the banner row on top.
- Tests 14/14. Checked locally on Vipin's card: Showroom with quick + faq hidden and a new order; the bridal store (couture
  house) in its first order and with bestsellers / about moved up and trial hidden. NOT checked: the logged-in editor list.
**Round 4 contents:** most of "editor match" already existed (✏️ on every section of the
preview opens its part — preview/site/view.tsx; eye show/hide on every Home section; AI write for the banner). Added / fixed:
- Banner slides (site-quality.ts bannerSlides): a poster slide is dropped while a clean slide is left; all posters → ONE slide with
  the clean photo. Never the same photo on every slide.
- The photo cache (site.photoKinds) is kept out of the editor's Undo snapshot (it lit Undo up on load) and kept by Undo.
- Showroom sections carry data-sec (hero, cta, services, trust, gallery, proof, visit, faq); view.tsx treats data-sec="hero" as the
  top; edit-status.ts partFor maps a tapped part by its sec (services → Products, trust → details, gallery → Photos, proof →
  Reviews, visit → Address & hours, cta → name & number, faq → Text) whatever its heading says.
- A vehicle dealer's product page uses the shop layout (modeOf: auto/bike/car/ev/showroom/motor trades or an EV name) — no more
  "SERVICES 01" over a scooter; the shop layout now has "Compare with…" too (round 2 had put it in the offer layout only).
- priceOf: an MRP alone is the price (it read "Price on request" in the shop layout).
- Tests 13/13. Checked locally on Vipin's card: ✏️ targets for all 9 parts, the scooter page in shop layout with ₹1,21,000,
  colours, test ride, EMI, savings, compare.
**Round 3 contents:**
- Poster / flyer in the banner: src/lib/media/photo-kind.ts (one Gemini vision call per photo → photo | poster | cutout), POST
  /api/site/photo-check (owner; ≤6 new photos a call, 10 calls/h) stores card.site.photoKinds {url: kind} for the banner slides,
  hero photo, cover and the first 4 gallery photos (src/lib/site-quality.ts bannerPhotos). The website editor calls it once on
  load when a photo is unknown and folds the answers into its copy (no Save, no dirty). Showroom hero: a poster slide shows a
  clean photo instead (cleanBannerPhoto: a known photograph first, else one not known to be a poster). Health line: the poster
  banner is the FIRST note ("Fix" opens the banner). The other designs' heroes do not use photoKinds yet.
- Studio photo in the editor: components/editor/studio-photo.tsx beside a product's photos in block-editor — the Products page's
  tool (api/card/product-photo, 1 credit, owner's tap only), on a photo already saved to the owner's storage; the result goes
  first, the original stays second.
- Light / crop / size on upload already existed (api/poster/upload: rotate, resize, gentle normalise / saturation / sharpen) —
  nothing added.
- Tests: card-versions.test.mjs +1 (banner photos). NOT checked: the detector itself — the local .env.local has no
  GEMINI_API_KEY (the server has); photos download fine. To verify after deploy: open Vipin's editor once, then his site's
  banner should show a non-poster photo and the health line "A banner photo is a printed poster".
**Round 2 DEPLOYED 30 Nov 2026** on the owner's "haan, deploy karo" (dev cache cleared first; build ✓, health ✓). Live: Vipin's
site 200 with "Book a test ride" and the booking CSS in the page; GET /api/book/vipin-thakkar → 7 days and 12 free hours;
a POST from another origin → 403. A real booking end to end (Bookings tab row, owner alert) still to be tried with a test name.
**Round 2 contents:**
- Booking a time on the website: `src/app/api/book/[username]/route.ts` (public GET free hours / POST a booking; same-origin,
  rate limit, honeypot). Slots = src/lib/booking-slots.ts (the WhatsApp desk's rule: 9 am–8 pm IST hourly, 1 per hour, 7 days,
  today from the next hour). A POST writes a CRM lead + a `bookings` row (source "website" — the column has no check, the type
  now allows it; Bookings tab label "booked on the website") and tells the owner (alertNewLead). The customer is NOT messaged
  (ban risk): the "Booked ✓" screen offers "Confirm on WhatsApp" with a ready line they send themself. UI:
  src/components/site-adv/book-time.tsx (BookTime + BOOK_CSS, in every advanced render's CSS). Showroom: a dealer's hero /
  model card / end band "Test ride" open it. Product page: BookBtn for a vehicle dealer (test ride), a "book" trade or a service;
  the old day/time chips (WhatsApp text only) are hidden where BookBtn shows. No UPI advance (no way to verify a payment yet).
- Money tools on the product page (src/lib/emi.ts): "EMI from ₹…/month" (≥ ₹15,000; 20 % down, 48 months, 12 %) with a calculator
  (down %, 12–60 months), and for an EV business "Saves ₹…/month" over petrol (km a day slider). Both labelled as estimates.
- Compare: "Compare with…" on the product page (both layouts): price, colours, every spec row side by side.
- Variant picker: colours are buttons; a pick shows its photo first (ItemVariant.photo = which photo, chosen in the block editor),
  its own price, and its name in the enquiry.
- Tests: src/lib/booking-slots.test.mjs (4) + card-versions (5). Checked locally on Vipin's card (sample colours): booking sheet
  reads real free hours from the database (NOT submitted — the card is real), colour pick → price ₹1,24,000, EMI from ₹2,549 /
  ₹3,215 at 36 months, saves ₹1,880, compare table with real specs. NOT checked: a real booking end to end, the owner alert,
  the Bookings tab row. Seen in passing, not changed: Vipin's model pages use the "offer" layout, whose kicker reads
  "SERVICES 01" for a scooter.
**Round 1 contents:**
- Versions: `supabase/migrations/0102_card_versions.sql` — table card_versions + BEFORE UPDATE trigger on cards that stores the
  OLD data whenever `data` changes (every writer at once: publishCard, /api/site/status, AI, cron, admin); a burst of saves keeps
  one version (2-minute window), 40 per card. `GET/POST /api/card/versions` lists / restores (src/lib/card-versions.ts
  restoreData keeps the link, readyAt / advancedReadyAt / liveToldAt and an expired Premium's advancedOn:false). Website editor
  top bar: a clock button "Earlier versions" (src/components/poster/version-history.tsx). Before the migration runs the sheet
  says so and nothing breaks.
- Draft / publish: the website editor already held every change (its own and the embedded screens') until Save; only its words
  changed: "Draft · not on the website yet" / "Live on the website ✓". No separate draft store was built.
- Item fields: ProductItem.variants ({name, color?, price?}, up to 8) — edited in components/editor/block-editor.tsx
  ("Colours / sizes it comes in"), drawn as chips on the product page (site-adv/product.tsx Variants) and swatches on a
  Showroom model card. syncProductsToCard keeps them (it spreads the old item). Specs existed already.
- Site score: the editor's existing health line ("N% ready · N to fix") now also counts siteDepth (src/lib/site-quality.ts:
  full address / map link, prices on products, ≥3 real reviews, ≥4 photos, hours, about ≥25 words) and shows "Next: …" with
  a Fix button on the closed line. Tests: src/lib/card-versions.test.mjs (5). Checked locally: swatches and product-page
  chips on Vipin's card with sample colours. NOT checked: the logged-in editor (versions button, Next line), a real restore.

## NOW: the project runs on the Windows laptop (28 Nov 2026) — read this before "Where things are"
- Machine: Windows laptop `nitin-omnibook`, Ubuntu (WSL), Node 22 (nvm). The Mac no longer deploys (its server key was removed).
- **The real project is now `C:\Projects\wellwa-cards`** (WSL: `/mnt/c/Projects/wellwa-cards`; owner's call, 28 Nov 2026).
  `~/wellwa-cards` (Ubuntu) and `D:\wellwa-cards` are old copies — no work and no deploys from them. Branch `claude/dreamy-faraday-0864zl`.
  Deploy, only after the owner's yes: `wsl -e bash -lc "cd /mnt/c/Projects/wellwa-cards && bash deploy.sh"`, then commit and push.
  deploy.sh builds locally, so the folder needs `npm ci` once and the owner's own copy of `.env.local` (see CLAUDE.md).
  Keys: server `~/.ssh/neuraledge_vps` (comment omnibook-deploy-2), GitHub `~/.ssh/id_ed25519`. Never print or copy keys or `.env.local`.
- Owner rules in force: reply in short Hindi/Hinglish; list → discuss → build ("go"); production changes and deploys only with the
  owner's yes; never type passwords, never spend money or start ads, no fake reviews or leads, never message unknown real numbers
  (test name "TEST Claude (ignore)", phone 1234567890); Radhe Radhe title is never changed; Demo1, Pratik, Rajwal (card jai-dev-rajwal)
  are view-only; Codex never touches .env, keys, auth, payment, supabase.
- pm2 `neuraledge-webhooks` and `neuraledge-broadcast` show hundreds of "restarts": that is their every-minute cron (ecosystem.config.cjs
  `cron(..., "* * * * *")`), one count per run — not a crash. Healthy = exit 0 and an empty error log (empty since 4 Nov 2026; the
  3–4 Nov lines were two Supabase connect timeouts). Checked 28 Nov 2026.
- deploy.sh health check (28 Nov 2026): homepage and /api/health are asked up to 12 times, 10 s apart (each try ≤10 s), because the app
  is slow to answer right after its restart; a single 30 s try had failed a healthy deploy.
- Read-only server checks: `ssh -i ~/.ssh/neuraledge_vps root@148.72.247.91 'bash -s' < work/radhe-check.sh` (also radhe-data.sh, radhe-setting.sh).

### Open on 28 Nov 2026
1. Deployed 28 Nov: model cards (site-import.ts modelCardsFromHtml) — HTML comments stripped, 4000-char card window, a picture
   repeated on half the cards is never the model's, an icon/badge/star/logo-named picture is kept when its path carries the model's
   own words (brand words — in the site address or in every name — do not count). Also: a dealer's brand site gives no gallery
   (chitrakaev.com shows a landmark per dealer town); product cut-out PNGs go on white, not black; photo-focus.ts centres a
   line-up on a plain background (only Vipin's banner triggers it among 40+ test pictures).
2. Deployed 28 Nov: dealer import takes the brand site's products in full (owner:
   "dealer hai to main website se saari image kyo nahi"). src/lib/dealer-brand.ts — the AI (Gemini flash-lite, ~₹1 a dealer) reads
   each model page beside its catalogue photo (spec sheet, colours, variant price/MRP, its pictures; template copies naming another
   model and lorem/impossible specs left out) and looks at every big picture of the pages read (product / lineup / closeup kept;
   places, people, stock, posters, graphics, plain grounds not). site-import.ts dealerEnrich → storeSiteMedia "dealer": up to 6
   photos a product, the brand's banners (line-up first, then each model's studio banner) as cover + sliding banners (no AI banner
   painted for those), product pictures as the gallery. Product gallery on the card shows up to 6 photos (was 3).
   scripts/dealer-refresh.ts refills an existing dealer card (its header says how to bundle and run it; alias @/lib/admin-guard to
   src/lib/service.ts when bundling). eslint + tsc OK.
   Vipin Thakkar (vipin-thakkar) refilled 28 Nov with it: 5 models × 6 photos, MRP ₹1,21,000 on Active Star, colours, 5 banner
   slides, 6 gallery pictures, theme #069046 (Chitraka green). Backups on the server: /root/vipin-backup-2026-11-28T05-02-03-092Z,
   /root/dealer-backup-vipin-thakkar-2026-11-28T07-35-14-776Z. Brand logo is only 117×75 on chitrakaev.com (nothing bigger there).
   Still open: his own showroom photo (ask him); 0 credits (never pay).
2b. Test dealer, 28 Nov (read-only runs of scripts/dealer-refresh.ts, nothing written). Deployed: bare-list AI answer read, one
   picture under two spellings seen once. Deployed 28 Nov too: no model found by the rules → the AI lists the models
   from the page's words / links / pictures (dealer-brand.ts modelsFromPage; okinawascooters.com 0 → 9 models); pages answering
   every address with the same body read once; biggest srcset + Shopify `width=180` → 1200 (crompton/kent galleries 0 → 12); price
   rows never in specs. Results: chitrakaev 5 models/6 banners/12 pictures; okinawa 9/6/12; crompton 12/1/12 with MRP + specs;
   kent 12/0/12 (few specs — its model pages are thin); amul nothing taken (a poster, rightly); kineticgreen empty JS shell;
   amperevehicles.com answers 403 to the server, heroelectric.in does not answer — nothing to read there.
   Full end-to-end test: the owner gives the "TEST Claude (ignore)" account a plan from the admin panel (owner, 28 Nov: never write
   a plan into the DB directly); then run a dealer build on it.
2c. TEST Claude dealer (account b1269c12…, card test-claude-ignore; plan given by the owner from admin, till 28 Dec): built 28 Nov
   from okinawascooters.com, Jaipur — 9 models with MRP, specs, colours, 3–6 photos each, 3 brand banner slides, gallery 5, Okinawa
   logo, no AI picture painted. Website held till 29 Nov 10:11 (site-order hold), then the hourly job makes it live and tells the owner.
   Deployed 28 Nov: notify.ts sends no WhatsApp to a test account — "(ignore)" in the profile or card name ONLY (owner: a name
   starting "Test" may be a real customer, e.g. "Testy Foods"); TEST Claude's card is "TEST Claude (ignore)", so it is covered —
   its number 7234567890 may be a stranger's. Also deployed: dealer's brand name fills the trade's empty "Brands" line on set-up
   (onboard page); near-duplicate banners kept once (dropLookalikes); dealer AI calls retried once.
   Every test account must carry "(ignore)" in its name, or it WILL get WhatsApp messages.
3. Deployed 27 Nov: Photo library "Make by AI" on a dealer card draws the brand's real models (ai-image.ts slotImage products refs).
4. To discuss with the owner: WhatsApp support line (AI answers + tickets, safe auto-fixes, a daily Claude review, owner-approved deploys).
5. Older: Radhe_Radhe join link `?leg=R` test on WhatsApp; NOTIFY_WA_USER decision; Google check WhatsApp test; server Node 20 → 22;
   Cloud API buttons untested.
7. Shubhora partner menu, editable (DEPLOYED 28 Nov 2026 on the owner's "haan, deploy karo"; owner: "setting sab sites ke liye same,
   partner change kare to uska lage"). Checked live: /api/chat/niteen shows the 7 chips, bridge restarted clean. Migration 0100 run
   by the owner the same day (column live, value {} = built-in menu); Super Admin's Menu page loads without the notice and its Save
   turns on after an edit (checked in Chrome, nothing saved). The numbered menu was already live for all 19 partner cards (ai_v2 = "shubhora" since 26 Sep). Now 7 options
   (owner's list): 1 Website + V-Card · 2 Growth Plan · 3 Custom software · 4 WhatsApp AI 24×7 · 5 CRM · 6 Direct Selling Plan ·
   7 talk to a person (partner alerted; card chat asks the number). A number answers with fixed text (no AI) + "0 = मेनू"; another
   number after a fixed answer still works; "0" brings the menu back; free text → AI. Partner programme off → no 6, person = 6.
   Text and the PDF / video links: bridge/shubhora-menu.mjs (built-in) → Super Admin → Shubhora AI → "Menu and links"
   (platform_settings.shubhora_menu, migration **0100**, owner runs it BEFORE deploy) → a partner's own change per item / link
   (card.botMenu, AI Training → "मेरा मेनू", "Shubhora वाला वापस"). Bridge reads it on its 5-minute refresh; card chat at once.
   Single services in the facts and the menu (owner chose the example prices): WhatsApp AI ₹1,499, CRM ₹999, posters + auto-post
   ₹1,499, Google reviews ₹699 a month; Growth Plan ₹2,999 = all + broadcasts + monthly report.
   29 Nov 2026 (DEPLOYED the same day on the owner's "haan, deploy karo"; live: app + bridge restarted 07:02 UTC on the new
   code, all 4 numbers reconnected, /api/health 200, /api/shubhora/menu {} = built-in, editor words in the build; the
   logged-in editors not opened live yet): (a) FIX — owner's test: a "Hi" on a chat that had started earlier got an
   AI answer, so 1–6 all went to the AI, which wrote its own text without the plan video and PDF. Now a bare number (1–9, ६,
   6️⃣) is the menu choice unless our last message asked a question (shubhora-agent.mjs step 5). (b) Menu shaping, partner
   (AI Training → मेरा मेनू) and Super Admin alike, one shared editor src/components/menu-builder.tsx: rename / rewrite /
   take out ("Bring back") / add (ids "c…", 9 shown at most, added before "talk to a person") / ↑↓ reorder options; links
   renamed, switched On/Off (a switched-off link's lines leave every answer), added (keys "x…", used as {xab12}; a PDF goes as
   [MEDIA]); "+ link" chips insert a link into an answer. Stored as layers (bridge/shubhora-menu.mjs cleanMenuConfig: items
   .hidden, extra, order, linkNames, linkOff, extraLinks; edit helpers editItemText / editItemHidden / addItem / moveItem /
   editLink / addLink / removeLink). Tests 41/41. Editor checked locally on a temporary page (not the logged-in screens).
   Not changed: a returning chat's "Hi" still continues the talk (no menu) — the owner was asked, no answer yet.
   AI Training rebuilt as six steps (29 Nov 2026, DEPLOYED the same day on the owner's "haan, deploy karo"; live: app + bridge
   restarted 07:49 UTC on the new code, 4 numbers reconnected, /api/health /google-check /poster/ai 200, page words in the
   build; the logged-in page, a photo upload and the WhatsApp test send still to be tried by the owner; owner: "naye user ko guide karne ki zaroorat na pade… final
   list" → "haan, go"). src/app/poster/ai/page.tsx: a status strip (WhatsApp linked / AI on, "N of 6 set") and steps 1 Link
   WhatsApp (+ AI on/off, AiSwitch) → 2 First message → 3 What the AI knows and sends → 4 Later messages → 5 How the AI talks →
   6 When it stays quiet; then "Try your AI" and Report. One step open at a time, "Next: step N" at the foot, bodies stay mounted.
   Same steps for a partner and for any other business; a partner sees only what bridge/shubhora-agent.mjs really follows:
   step 2 = the menu editor (welcome line + photo, options, own "talk to a person" line, test on own WhatsApp, partner switch);
   step 5 = language (hi / mirror / en), manner, AI's name, never-say (now read by the agent: botRules.lang, ownRules());
   orders, prices, discount, payment, night are hidden for partners. Others: step 2 = AI / own message (+ photo,
   botFollow.welcome.imageUrl) / number menu. Repeats removed: language only in step 5 (tone chips lost their two language chips),
   "night" moved beside "shop closed" (AiNight), AI switch in step 1, Shubhora's links in step 3 under the owner's own files
   (MenuBuilder show="links"; "+ name" chips in step 2 offer both). Photos: "Add a photo" in a menu answer uploads and inserts a
   "[MEDIA] url" line (thumbnails shown). Saving: a tap (chip / switch) saves at once, typed words wait for Save (useRules.tap);
   the later-messages box still has one Save for its chips. New menu option 7 "आपको Shubhora क्यों चाहिए?" with {check} =
   shubhora.com/google-check?by=<card> ("talk to a person" is now 8; number words go up to 9). ai-messages.tsx takes
   part="first" | "later". Tests 42/42. Checked locally on a temporary copy of the page with a sample card (partner and
   other business): steps, auto-open, contents per kind. NOT checked: the real logged-in page, uploads, the WhatsApp test send.
   Test note (DEPLOYED 29 Nov 2026 08:33 UTC on the owner's "haan, deploy karo"): the owner's menu test went to the linked
   number's own "Message yourself" chat (no notification); the bridge now returns `to` and both test buttons say "…70333 वाले
   WhatsApp में Message yourself chat खोलें" (poster-client sentToMeNote). Live: app + bridge restarted, 4 numbers back.
   Customer's own language for a partner (DEPLOYED 29 Nov 2026 08:53 UTC on the owner's "haan, deploy karo"; live: app + bridge
   restarted on the new code, 4 numbers back, the chip's words in the build; not yet tried with a real Gujarati chat; owner: "as per user feed language ka option nahi hai"): step 5
   chip "Customer की भाषा में (गुजराती, मराठी, English…)" = botRules.lang "mirror"; the agent answers in the script the
   customer writes (gu, mr, pa, bn, ta, te, kn, ml, or, hi) or English for real English sentences, a short "ok" keeps the
   chat's language; Roman Hindi → Hindi. Fixed menu texts exist in hi / en only: other languages get the AI's own words.
   Kept apart from the 08:33 deploy with git stash while it uploaded, then brought back.
8. Single services sold alone (DEPLOYED 28 Nov 2026 on the owner's "ha karo", after the owner ran migration **0101** — columns,
   payment_requests.service and svc_ledger checked live; pages 200, no new app errors). Migration 0101: profiles.svc_{wa_ai,crm,posters,google}_until, payment_requests kind 'service' + `service`, svc_ledger, apply_service();
   the billing guard now also covers 0087's package / package_until (users could write those from the app before).
   Prices: src/lib/single-services.ts (not src/lib/services.ts — that is the /solutions catalogue). Rule everywhere: a plan covers all;
   else the service's paid end + 7 grace days. Server: src/lib/single-services-server.ts (serviceExpiry); bridge jobs:
   bridge/single-services.mjs (+ test). Gates changed: WhatsApp AI (/api/wa → X-Shubhora-Ai-Until; Cloud API AI now needs a plan or
   wa_ai — 0 accounts affected), CRM sending (/api/crm/send, sendCustomer, crm-reminders; inbox / workspace show the WhatsApp state for
   crm or wa_ai), review ask (crm or google), posters (posterQuota(…, { posters: true }) only on today / video / carousel /
   social accounts; website, banner, card build still need a real plan), 4 AM auto-post + prerender, Google auto-post and review
   replies (now need a plan or google — 0 accounts were using them without one). Broadcasts and the monthly report stay plan-only.
   Selling: Admin → "₹ link" → Single service (any amount), and My plan → "Take one service alone" (list price, own request →
   /pay/<code>). Client: usePlan().services (calendar, Create). Every new read is its own request, so before 0101 runs nothing
   changes. NO partner BV for single services (reportPaidToPartner not called) until the owner gives BV per service — the partner
   panel (separate app) must learn it too. Franchise commission still applies. A WhatsApp AI buyer's worker picks the AI up the next
   time the app asks /api/wa (any screen's status bar). tsc, eslint, 59 bridge tests pass; not run against live Razorpay; no
   `next build` run here (deploy.sh builds).
   tsc, eslint, bridge tests (57) pass; the admin and AI Training screens were not opened in a browser.
8b. Website "Install app" button, as near one tap as each phone allows (DEPLOYED 29 Nov 2026 10:16 UTC on the owner's "haan, deploy
   karo"; live: /api/health 200, Vipin's site 200, its manifest unchanged on shubhora.com (scope /c/vipin-thakkar), the new code in
   the build; the own-domain manifest was not checked live — no own-domain Premium site known at hand; owner: "button dabane par
   direct app install honi chahiye — Android aur iPhone alag, koshish karo one tap"). src/components/site-adv/install-app.tsx:
   Android Chrome: the browser's install box; a tap before Chrome has it ready waits up to 4 s, then a picture guide (⋮ → Install).
   Android inside WhatsApp / Instagram / Facebook: one tap opens the page in Chrome (intent://…;package=com.android.chrome;
   browser_fallback_url) with ?install=1, which shows a bottom bar "बस एक tap और" — two taps in all. iPhone Safari: Apple has no
   install API — three picture steps at the top and a bobbing arrow to Share at the bottom. iPhone inside WhatsApp: "Safari में
   खोलें" (x-safari-https://, iOS 17+) + copy link. Counted on the site's clicks: adv-install-tap-<env>, -open-chrome,
   -open-safari, -done. Manifest (app/c/[username]/manifest.webmanifest): on a business's own domain id / scope / start_url are "/"
   so the app opens the domain, not /c/<username>. Checked locally on a temporary page in a 390 px frame with faked phone user
   agents (iPhone, iPhone-WhatsApp, Android, Android-WhatsApp, return bar). NOT checked on real phones: the Chrome intent,
   x-safari-https, and the real install box.
9. Website quality pass (DEPLOYED 28 Nov 2026 on the owner's "haan, deploy karo"; live check: Vipin's site no longer shows "Trusted by
   many customers", the repeated "Why choose us" or "Genuine parts, bill given"; 5 pages 200, no new app errors; the pre-live check
   runs with the hourly site-live cron, not triggered by hand; owner: "duplicate si website… dekhte hi kahe wah"; owner keeps stock photos —
   "user baad me change kar leta hai"). Review of live sites (Vipin, Pratik, demo saree) + code: shared stock pool, filler points,
   repeated sections, AI told to write "general words true of any good <trade>", no check before go-live. Done:
   - Stock pool per trade 12 → 30 (bridge/stock-art.mjs ensureCardMedia `want`; a finished 12-pool is served while it refills, meta
     `wanted`); builds wait for 12, not the whole pool (card/build).
   - src/lib/site-points.ts: hollow points ("Trusted by many customers", "Best quality") never drawn; weak ones ("On-time service",
     "<city> & nearby") only when a list has < 3 real points; near-repeats ("Genuine parts" ≈ "Original spares") once per PAGE —
     site-adv content.ts (about ticks) + page-more Block highlights (pagePointsOnce, keyed per list so a re-render keeps its answer).
     A list left with < 2 points is not drawn (Vipin's "Why choose us" repeated the about's ticks — gone). Saved cards are untouched.
   - card-ai.ts prompt: about §2 from this business's facts (no "any good <trade>" filler), promise 4-6 concrete points, CTA must match
     the headline; card-compose tops promise up to 4 (was 6) and skips seeds that repeat a point.
   - Pic: a photo that fails retries the original once, then hides (no broken icon); site-adv video gets a poster (own → stock
     "-poster.jpg" → first photo) and "#t=0.5" (no black box).
   - src/lib/site-qa.ts + cron/site-live: websites still in their 24 h wait are checked hourly (deleted photos, sample products /
     reviews, the trade's stock headline, filler-only lists, thin about); Super Admins get one system_alert per site and wait time.
     Never holds a site back.
   Speed: one load of Vipin's site had photos at 15–48 s; later loads and server tests were 0.4–2.6 s (sharp resizes in 5–8 ms) —
   not reproduced, not changed. Live log: some cards point at deleted storage photos (owner 2d12905f…) — the QA alert names them.
   NOT done: hand-made premium designs per trade family (8–10) — a design job to do with the owner, screen by screen.
   Checked: tsc, eslint, 59 bridge tests; Vipin's site on a local dev server (filler gone, repeated section gone).
10. Hand-made premium designs, first one: "The Showroom" (DEPLOYED 28 Nov 2026 on the owner's "haan, deploy karo"; live check: 6 pages
   200, Showroom code in the build, no new app errors; the choose screen was not opened as a motors owner; owner's reference: Ather).
   Vipin's live site put on the Showroom the same day (owner: "haan, laga do"): backup /root/card-backup-vipin-thakkar-2026-11-28T17-19-22-100Z.json
   (his old design was "Electric Performance Spotlight"); only site.advanced / advancedOn / designChosenAt written. Checked live: Showroom
   drawn, 5 models, no broken photos. Seen there: the WhatsApp float sat over the card chat's "Ask" button — moved above it when
   the chat is on the page (showroom.tsx CSS); deployed the same day and checked live on desktop (no overlap). Phone not checked.
   src/components/site-adv/showroom.tsx — a whole-page design (own header, home, footer; other pages keep AdvPageBody in its
   shell), picked when spec.seed contains "|fix:<group>-showroom" (isShowroom, hooked in site-adv/index.tsx like store1). Hero:
   model name + one line + full-width banner slides; quick actions (test ride / call / directions / prices); models as big cards
   (first one large, contain on white; a slogan shared by every model is hidden; price, else MRP); "Why" from facts + cleaned points;
   showroom photo strip; reviews (real only); visit card; FAQ; dark closing band. Motors wording when categoryKey is auto/bike/ev….
   Reviewed on Vipin's real card in a local preview (desktop in Chrome, phone in the pane); review page for the owner:
   https://claude.ai/artifact/QuwEWAXG27UTFS9reFneGV. Owner said "haan, jodo" (28 Nov 2026): FIXED.motors = ["motors-showroom"]
   (site-advanced-archetypes.ts; slate light, Space Grotesk/DM Sans). fillDesigns writes only the fixed designs a card lacks and,
   when a trade has fewer than 12 fixed ones, fills the rest from the library; the choose screen and the editor's layout mixer show
   fixed first, then library (bridal, with 12, still shows only its own). A NEW motors website's first design (card/advanced
   {first:true}, quiet apply, admin sites-to-new) is the Showroom, since they take the first fixed one. Existing motors sites keep
   their live design; the Showroom appears in their 12 the next time the choose screen fills. The editor treats it like the bridal
   store (fixed layout, no section mixer). Checked: fixedSpecs on Vipin's card → 1 Showroom spec; bridal 12 unchanged; clinic 0.
   Local preview: .claude/launch.json "next-dev-wsl"; edits made from Windows are NOT picked up by the WSL dev server — restart it.
   Showroom section designs (29 Nov 2026, DEPLOYED the same day on the owner's "haan, deploy karo" — first try stopped at the source
   rsync (io timeout, nothing changed on the server), second run ✓; live: /c/vipin-thakkar 200 drawn as data-hd="float"
   data-hero="stage" (his look unchanged), new CSS and editor words in the build; the editor panel not yet opened live; owner: "purane design par nahi lautna, isi design ko edit wale option ke
   saath perfect match karo"): spec.parts = { header: float|bar|center, hero: stage|cover|split, models: feature|grid|rail }
   (lib/site-advanced.ts SHOWROOM_PARTS / cleanParts; first id = the original look). Editor → "Section designs" now opens for the
   Showroom with three rows of sketched choices (showroomPicker, ShowroomSketch); saved through advancedLook.parts
   (api/site/status → site-server.ts). showroom.tsx reads it as data-hd / data-hero and the Models look. Checked locally on Vipin's
   card: desktop screenshots of all looks, phone measured (no sideways scroll). The editor panel itself was not opened locally (needs login).
6. Server keys — DONE (28 Nov 2026). /root/.ssh/authorized_keys now holds exactly two keys: omnibook-deploy-2 (this laptop, deploys)
   and tusharydv@Mac.lan (owner: keep). Removed: jsrao@JSRAOs-Air.lan (backup authorized_keys.bak-2026-11-28) and codex-wellwa-deploy
   (owner's "haan hatao"; backup authorized_keys.bak-2026-11-28T11-46-56). A fresh login from omnibook was checked after each removal.
   Password login is off in effect (`sshd -T` → passwordauthentication no; 00-shubhora-hardening.conf wins), though sshd_config and
   50-cloud-init.conf still say `yes`.

## The owner and how to talk
- Owner: Shubhora (Wellwa Life), writes Hinglish; **reply in Devanagari Hindi** with everyday Hinglish words
  (प्राइस, डिलीवरी, डिटेल्स), brand/model/app names in English letters. Short, practical, no pure Hindi.
- The owner is not a developer. Give commands ready to paste. The Mac user is **not a sudoer**.
- **Every text in the app: short and simple** (owner, 24 Oct 2026: "customer badi mahabharat nahi padhta"). One short line, not a
  paragraph; ticks instead of explanations; no "how it works" essays on a screen. Applies to every new screen and every change.
- **Ask for the least data that works** (owner, 24 Oct 2026: "jitana kam se kaam chal sake utana kam data lena chahiye"). If the AI
  can work it out (buyers, about text) or it can be added later (offer, GST, timings), it is not asked in set-up.
- **Show every change on screen at once** (owner, 24 Oct 2026: "jo change kar raha hai usko sath ke sath dikhana chahiye"). Wherever
  the owner picks a colour, font, banner, text or photo, a live preview on the same screen updates as they tap — no Save-then-open.
- **The flow, start to finish** (owner, 24 Oct 2026: "ek step complete ho to next jiski jarurat hai wo hi aaye"). Set-up: About you →
  Website? → Your business → About your trade → Make (Free / Standard). After the build: Design → Colours → Link → Ready (a 4-step bar on
  each). Then "Website पूरी करें" (/poster/site/next, lib/site-finish.ts): Products → Photos & banner → Map & timings → UPI & social →
  Reviews → Google, one step on screen, ✓ when the card shows it, "बाद में" to skip, "हो गया, आगे" on list pages. Products are NOT in set-up.
- **Every page: a premium, professional look** (owner, 24 Oct 2026: "sabhi page ka look premium chahiye", "professional look banao").
  Rounded cards with a soft shadow, a gradient head where it fits, big clear tiles, compact fields. A form screen fits one phone
  screen with no scroll where possible. Optional fields stay closed behind a tick box and open only when ticked
  (e.g. "WhatsApp number अलग है", "एक और number जोड़ें" on About you).
- **Set-up: "Who is this website for?" is part of the website screen** (owner, 24 Oct 2026: "dono page ko mila kar ek"). Partners see
  three chips (My business / Shubhora / Both) on top of "Do you have a website?"; Shubhora hides the website rows. The old "promote"
  step key is always skipped and redirects to "site".
- **Set-up is 4 screens + Make** (owner, 24 Oct 2026: "minimum steps, easy steps"): About you → Website → Your business (logo, name,
  work, city, address, map pin) → About your trade (taps; ticks open hours/delivery and since/post/degree) → Save → Make.
  "Where & when" and "About & logo" are `later` (edit screens only); the AI writes the About in the background (Next on Your
  business, one more try on Save). The sub domain is not asked in set-up: the "Select your domain" screen (`DomainPick`,
  components/poster/domain-pick.tsx, after Colours and fonts, before Congratulations) offers the two free links, a typed one, and the own domain inline.

## Where things are
- Repo on the Mac: `/Users/jsrao/Desktop/Wellwa Life/wellwa-cards`
- Branch: `claude/dreamy-faraday-0864zl` (all work lives here; `main` is behind). Always commit and push here.
- Deploy (from the Mac):
  `cd "/Users/jsrao/Desktop/Wellwa Life/wellwa-cards" && git pull origin claude/dreamy-faraday-0864zl && bash deploy.sh`
  deploy.sh rsyncs to the server, builds, restarts pm2 `neuraledge-app`, restarts the WhatsApp bridge
  (`neuraledge-bridge`) when `bridge/` changed, installs cron jobs (`/etc/cron.d`).
- Server: `root@148.72.247.91`, app at `/opt/neuraledge/app`, env in its own `.env.local` (never synced).
  Logs: `pm2 logs neuraledge-app`, `pm2 logs neuraledge-bridge`.
- Live site: https://shubhora.com. Supabase: migrations in `supabase/migrations/` (0001–0067 all run by the owner).
- Local dev: `npx next dev -p 3103` (stop with `fuser -k 3103/tcp`). Checks: `npx tsc --noEmit -p .`,
  `npx eslint <files>`, `node --check bridge/index.mjs`, full `npx next build` before a risky deploy.
  Mock walk: `scripts/trade-check/setup-walk.mjs` with fake Supabase env.

## Stack in one paragraph
Next.js 16 App Router + TypeScript + Tailwind. Supabase (auth admin API, PostgREST via `restAsService` /
`restAsUser` in `src/lib/supabase-rest.ts`, storage bucket `media`). Gemini via `geminiComplete` (`src/lib/gemini.ts`),
Gemini Live for phone. Two WhatsApp paths: **Cloud API** multi-tenant webhook (`src/app/api/whatsapp/webhook/route.ts`
→ `src/lib/wa-cloud.ts`; Shubhora's own number → `src/lib/wa-onboard.ts`) and the **linked-device bridge** (Baileys,
`bridge/index.mjs`, pm2 `neuraledge-bridge`). Shared AI prompt: `src/lib/wa-ai.ts` (`buildSystem`), language rules
in `src/lib/ai-training.ts` (`replyLanguage`, `languageLock`, `HINDI_STYLE`).

## What was built in Oct 2026 (all pushed; owner deploys)
- WhatsApp → website bot (`src/lib/wa-onboard.ts`, docs/whatsapp-onboard.md). Needs owner setup: Shubhora Cloud
  API number connected in CRM → Integrations, server env `WA_ONBOARD_OWNER_ID=<that account's uuid>`.
- AI salesman: `[[ORDER: {...}]]` tag → lead + booking + owner notify + UPI/WhatsApp/Call buttons
  (`src/app/api/chat/[username]/route.ts`, `src/components/card-chat.tsx`, `src/lib/wa-cloud.ts`).
- Bookings + reminders (`src/lib/bookings.ts`, `bookings-server.ts`, `/api/bookings`, cron
  `/api/cron/booking-reminders` every 15 min, UI `src/components/poster/bookings.tsx`).
- Weekly WhatsApp report (cron Mon 04:00 UTC), follow-up engine, review collector (`src/lib/customer-send.ts`),
  festival wishes (`src/lib/festivals.ts`, cron 03:30 UTC), offer-to-everyone, city directory (`/in/...`).
- Starter ₹999 plan (`SaasTier = starter|growth|pro`, migration 0066).
- One-button Cloud API connect = Meta Embedded Signup (`src/app/api/wa-cloud/embedded/route.ts`; how it works since 26 Dec 2026:
  docs/whatsapp-embedded.md). Set up in Super Admin → Platform settings, not in the env; customers need App Review.
- AI phone receptionist (`bridge/phone-worker.mjs`, pm2 `neuraledge-phone` via `ecosystem.config.cjs`,
  docs/phone-receptionist.md). Needs Exotel number + Apache `ProxyPass /phone/stream ws://127.0.0.1:8790/stream`
  + `phone_lines` row. Not yet set up by the owner.
- Admin: change a user's login mobile, search users by mobile.
- Bot "own website" + bot files (brochure photos, PDFs, YouTube demo link) on Create → Card & Website
  (`src/components/poster/bot-site-box.tsx`; `card.botSite`, `card.botFiles` in `src/lib/types.ts`).
  Bot sends the owner's site (alkafresh.in for the 8708275430 account), never the card page, when set.
- Language policy: Hindi (Devanagari, Hinglish words) for every customer until they ask for another language.
- Demo video: `botFiles` kind `link`; shared on demo talk (`ensureDemoLink` in wa-ai.ts, `ensureDemo` in bridge).

## Open items (owner's list)
1. Deploy the latest commits (last pushed: cba0af2) and test per the checklist the owner has.
2. Owner setups above: Shubhora Cloud API number + `WA_ONBOARD_OWNER_ID`; Embedded Signup; Exotel phone line.
3. "Owner-style training" of the bot — owner said do this LAST ("training baad me").
4. Offered, not decided: "AI से बात करो" WebRTC voice button on the card (voice without Exotel).
5. **CRM Pro (owner, 21 Oct 2026: "professional CRM — direct call, sab kuch wahi se").** Spec in `docs/crm-pro.md`. **Phase 1 is built
   (22 Oct 2026, not yet deployed/tested live):** `/poster/crm` (Today · Customers · Calendar · Reports · Settings; the bottom tab points
   here, `/poster/leads` keeps Bookings/Phone/WhatsApp/Teach bot), `src/components/crm/{i18n,shared,call,tasks,customer,list,today,settings}.tsx`,
   `src/lib/crm-pro.ts`, routes `/api/crm/{today,leads,lead/[id],tasks,calls,automations,workspace}`, migration **0068** (owner must run it
   BEFORE deploying: leads columns, crm_tasks, crm_calls, triggers, backfill of follow-ups into tasks), `bridge/crm-reminders.mjs` now
   reminds per task. Tap-to-call: `tel:` + outcome sheet on return (sessionStorage `akp-crm-pending-call`); call list; follow-up = task
   (`leads.next_follow_up` mirrors the earliest open task by trigger). **Phase 2 is built too (22 Oct 2026, same status):** Exotel click-to-call
   (`/api/crm/call`, callback `/api/phone/status?k=CRON_KEY`, `bridge/call-recordings.mjs` hourly via pm2; needs EXOTEL_SID / EXOTEL_API_KEY /
   EXOTEL_API_TOKEN / EXOTEL_SUBDOMAIN in server env and a `phone_lines` row with `outbound=true`, `caller_id` — until then the app dials with tel:),
   desktop two-pane Customers, bulk actions (`/api/crm/bulk`: assign / stage / tag / WhatsApp to a selection), Automations (owner_prefs.crm:
   auto task on new lead + round-robin as DB triggers in **migration 0069**, birthday/anniversary wish + "going cold" nudge + daily 8 pm summary
   via `/api/cron/crm-daily` → `scripts/crm-daily.sh`, cron.d written by deploy.sh), Reports v2 (`/api/crm/reports`). Owner runs 0068 then 0069,
   then deploys, then `pm2 start ecosystem.config.cjs --only neuraledge-recordings && pm2 save` on the server. **Phase 3 built (22 Oct 2026):** migration **0070**
   (crm_sales, crm_quotes, crm_next_quote_number, crm_merge_leads), `src/lib/crm-pro3.ts`, routes `/api/crm/{duplicates,merge,sales,quotes,products,leaderboard}`,
   `src/components/crm/sales.tsx` (customer Sales tab: new sale — Won asks "what was sold", quotation → A4 PDF via `htmlToPdf` in render-page.ts on the
   server's Chromium → sent on WhatsApp through /api/crm/send; Accepted makes the sale), Settings → duplicates merge + phone-contacts import (Contact Picker,
   Android), Reports → leaderboard. Left from the spec: saved segments, scheduled WhatsApp tasks, Meta Lead Ads direct, Android dialer-role call log.
6. Meta App Review (docs/meta-app-review.md): 7 of 11 permissions complete on 21 Oct 2026; pending = Meta's test-call data (24 h),
   screencast Video 2 for the three comment permissions, a `metareview` test login, Submit. FB + Instagram auto-reply was switched OFF
   on 21 Oct for the recording — switch it ON again after Video 2. Details in docs/crm-pro.md section 11.
7. Own domain fully automatic — LATER (owner, 24 Oct 2026: "baad me karege"). Today DomainConnect detects the DNS host and shows
   its steps; the owner adds 2 records, then SSL + go-live are automatic. Options discussed: (a) buy the domain inside the app via a
   domain reseller (100% automatic, margin; owner to choose the reseller and the price), (b) the Domain Connect standard / a paid
   aggregator for existing domains at big registrars, (c) never ask users for registrar passwords or API keys.

## Code review, night of 22 Oct 2026
Full review (CRM, money/auth/admin, WhatsApp/AI/bridge, public site, member app, workers). ~45 bugs fixed; tsc, eslint, bridge tests and a
production build pass. Owner must run two new migrations in Supabase (both safe to re-run): **0071_crm_fixes.sql** (merge keeps an empty
last-message date instead of 1970) and **0072_payment_safety.sql** (apply_saas_payment locks before its replay check; unique purchase ref
in credit_ledger). New bridge file `bridge/url-guard.mjs` (server-side fetches refuse private hosts). Left open on purpose: unsigned Cloud
webhooks for manual accounts without app_secret; automated bridge sends mute the bot 15 min; festival-wish cron too slow for 150/owner;
chat route may join two visitors' leads (needs a conversation id).

## Advanced website (Rs 5,999)
Owner's new segment (15-16 Oct 2026): an AI review of the finished site, redesigned with a layout different for every business.
- Flags (server env, both default off; documented in `src/lib/advanced-access.ts`): `ADVANCED_SITE_OPEN=1` = reviewers use it
  free; `ADVANCED_SITE_SELL=1` = the Rs 5,999 order may be created. Without SELL the order POST answers 503 `advanced_closed`
  (owner flips it after reviewing the feature; never charge for something half-built).
- Files: `src/lib/advanced-access.ts` (price, `isAdvancedAllowed`, `grantAdvanced`), `src/app/api/poster/pay/advanced/route.ts`
  (GET status; POST {} order; POST {orderId,paymentId,signature} verify). Feature files: `src/app/api/card/advanced/`,
  `src/components/site-adv/`, `src/lib/site-advanced*.ts`.
- Flow: order amount fixed server side (599900 paise, notes user_id + product `advanced-site`) → Razorpay checkout → verify HMAC,
  re-fetch the order, check user/amount/product, then auth `user_metadata.advanced_site = {paid, paymentId, at, triesLeft:3}`.
  Idempotent: an already-paid account is not re-granted. A zero-delta `credit_ledger` row (reason `advanced-site`, ref paymentId) is the audit.
- Unverified: no live Razorpay run (order, signature, metadata write via admin PUT merge); `triesLeft` is set but decrementing is
  the redesign route's job; no client checkout UI for this product yet; ledger insert untested against RLS/constraints.

### The advanced website is a whole website (16 Oct 2026)
Owner's test of the first version: "looks nice but you made only ONE page; make it perfect and COMPLETE". It is now a multi-page site
that replaces the blueprint on EVERY page of a card with a valid `site.advanced` (not only home).
- Pages: Home (sections in `spec.order`, each in the variant the spec names), the catalogue (Products / Menu / Services / Packages,
  named per trade by `catalogLabel`; search, category chips, price sort, four item-card layouts), an item's own page at `/p-<slug>`
  (products AND services; three layouts chosen from the item: shop, dish, offer), About, Gallery, Contact (big number, enquiry form that
  is a real lead, map card, live timings), Updates when the card has posters, and the card's other pages (FAQ, admissions, custom) drawn block by block.
  About and Gallery are added at request time when the card has the material but no such page (`withAdvancedPages`); each item also gets a
  hidden stub page (`advancedItemStubs`, pass its slugs as `unlisted`) so every item opens without a reload.
- Shell (`nav.tsx`): announcement + offer strips, header that condenses on scroll (layout picked from the spec seed), full-screen menu on
  phones, progress hairline, breadcrumbs, phone action bar, footer variant, chat/popups/Shubhora strip. Motion (`motion.tsx`) is CSS first,
  starts from the finished look, so reduced motion / no-JS / print show the finished page.
- Files: `src/lib/site-advanced.ts` (spec, `activeAdvanced`, `withAdvancedPages`, `advancedItems`, `findAdvancedItem`, `advancedItemStubs`,
  `pageRole`, `livePages`), `site-advanced-archetypes.ts` (327 archetypes / 34 trade groups, `specFromSeed`), `site-advanced-ai.ts` (the redesign
  engine; unchanged by the multi-page work). Renderer `src/components/site-adv/`: `index.tsx` (AdvancedSite, home composition), `pages.tsx`
  (routeOf + AdvPageBody), `nav.tsx`, `theme.ts` (palettes, 12 font pairings, shape language), `motion.tsx`, `registry.ts` (variant ids
  -> components; never rename or reorder an id, stored specs name them), `shared.tsx`, `content.ts`, home variants (`heroes`, `abouts`, `about`,
  `basics`, `catalog`, `proof`, `proof-more`, `close`), page files (`page-catalog`, `page-more`, `page-parts`, `product`, `contactpage`).
- Hooks: `src/components/site-view.tsx` renders `AdvancedSite` whenever `activeAdvanced(card.site, username)` is set, passing `page={active}`;
  public route `src/app/c/[username]/render.tsx` (`loadCard` adds the About/Gallery pages, `itemAt` resolves a service as well as a product,
  a phone gets the website not the card when advanced); `/preview/site` (`view.tsx`) does the same from localStorage and takes `?page=<slug>`.
- Flags: `site.advancedOn === false` shows the basic site (both designs stay stored); no flag = on. Server env flags are above (OPEN / SELL).
  Basic renderer and the six basic blueprints are untouched and still render (checked 16 Oct 2026).
- QA: `node scripts/check-advanced.mjs` (5,800 checks: garbage specs, 40 fake cards, registry ids, archetype library, SSR of 28 pages, AA
  contrast of every palette). Visual: put a full card (a trade template + `specFromSeed(card)` as `site.advanced`) in localStorage and open
  `/preview/site?k=<key>&page=<slug>&lang=hi|en&shot=1` at 1440x900 and 390x844 with puppeteer-core and Chrome.
- Known gaps: (1) [fixed 16 Oct 2026] `src/app/sitemap.ts` now lists the About/Gallery pages and every product AND service page of an advanced card. (2) The public `/c/<username>` route was not exercised
  end to end (the dev DB has no advanced card; routing, item lookup and the advancedOn flag were checked on the same functions in Node and
  the page itself through /preview/site). (3) Photos are what the card holds: trade-template sample photos are generic stock and often do
  not match the trade (a water purifier site showing a jeweller's shop) until the owner uploads real ones; the layout does not hide that.
  (4) Hindi: the card's own text (names, descriptions, page labels) is translated by `/api/translate/<username>`, which a preview or demo
  user does not have (404), so those lines stay English in the preview; all fixed UI text is bilingual. (5) Tap targets: a few secondary text links are under 44px on phones (the breadcrumb "Home" / "होम" is 18px wide, a footer "Visit" 26px, item-title links inside cards that also have a larger arrow button). (6) The redesign is still
  closed by default (flags above); no live Razorpay run.

## Flexible payments (1 Nov 2026)
Owner: "payment Standard package se alag ho sakti hai — admin / franchise payment link banaye; user khud bhi advance / booking de paaye, admin
ko kuch na bhejna pade". Migration **0079** (`payment_requests`, `advance_ledger`, `apply_flex_plan(N months)`, `use_advance_for_plan`,
`advance_balance`; tested on local Postgres). `lib/payments.ts` (shape, labels, link) + `lib/payments-server.ts` (create / settle / balance).
- A request = kind `plan` (tier growth|premium × months, ANY amount) | `advance` (money kept on the account) | `custom` (recorded only), with a
  link `/pay/<code>` (`app/pay/[code]`, must be logged in as that account). `/api/pay/[code]` GET/POST order+verify; Razorpay notes `flex=<code>`;
  the webhook settles `payment.captured` with that note if verify never came. settleRequest: claim by unique payment_id → apply (plan: rpc +
  grantAdvanced for premium + partner BV; advance: ledger) → franchiseEarning → notify. Idempotent ("replayed").
- Admin v2: right `payments.request` (franchise role has it, scope applies) → `/admin/payments` (list, New link with user search, cancel) and
  "₹ link" on each Users row (`components/admin/payment-request.tsx`: plan / advance / custom, list price shown with % off).
- User: plan page `FlexPayments` — requests waiting (pay here), advance balance (+ "Standard N months" from balance when enough, rpc
  use_advance_for_plan), "Pay a different amount" (own advance request, ₹100+). Premium cannot be taken from balance (its first month is a mandate).
- Not run against live Razorpay yet (no real money through the new routes). Needs 0079 in Supabase before deploy.

## The app on a computer (1 Nov 2026)
Owner: "desktop par website ki tarah khule, mobile par app ki tarah". Below 1024px nothing changed (phone column, bottom tab bar). At lg:
`components/poster/nav.tsx` draws a 260px sidebar (logo, the five sections, Quick open, and the account foot = the phone's round account
button: settings, plan, connections, share links, language, log out); `app/poster/layout.tsx` + `globals.css .app-shell` turn the column into
a 1040px page beside it, scoped with `:has(.app-side)` (the start screen keeps the phone column); `[data-topmenu]` is hidden at lg; fixed bars
carry `.app-bar` (follow the page column) / `.app-bar-up` (drop to the foot) / `.app-pin` (demo pill). Two-column pages at lg: Home (poster
right, sticky), Card & Website (boxes in two columns), Website edit (preview left tall via `--pv-h`, controls right), Premium page (design left,
controls right; the frame scales to the measured box height), Create (3 tiles a row). Other screens are the phone layout at page width — if
one reads badly on a computer, give it its own lg layout the same way.

## Advanced features (add-on modules, 30-31 Oct 2026)
Modules customised for one kind of business and paid separately (`src/lib/addons.ts`: ADDONS — Orders · Silai first; `addons-server.ts`:
flags in auth `app_metadata.addons`, `premiumActive`, `fitsBusiness`, `addonGate`; Super Admin → Users → "🧵 Orders" toggle). The box
(`components/poster/advanced-features.tsx`, on Card & Website and Settings) is shown to EVERY account whose business fits (owner, 31 Oct 2026:
Standard and Premium both see it); three states per module: ON → open; Premium but off → "ask the price" (WhatsApp) + guide; not Premium →
"Upgrade to Premium" (→ /poster/site/advanced) + guide + price. Using a module still needs the flag ON (addonGate). Guide: `/help/orders`.
Premium page (`/poster/site/advanced`): fold "Font · top of the page · corners" under the three designs, sent as `tweak` with accept.
`AdvancedEntry` on the congratulations screen turns into the loud "Make my Premium website now" when Premium is paid and no design exists.

## Orders · Silai — easier counter (1 Nov 2026)
Owner: "aur easy aur professional". `src/lib/jobs.ts`: `JobSetup.dueDays` (usual delivery time, default 7; `ItemType.days` per item; `daysFor`),
`isLate / isDueToday / isPending / balanceOf / fmtDay / isoPlus`. New order: mobile first → `/api/jobs/measurements?phone=` also answers
`customer` (name, orders, last, pendingPaise) → name autofills; photos of the cloth per item (`JobPhotos` in orders-common, `uploadImage(…,"wide")`,
saved in `job_orders.photos`, only the uploader's own media); the date starts at the shop's days (item days win until set by hand). List: tabs
Today (due today + late, red) · In work (steps as sub-chips) · Ready · Payment due · Delivered · All, a 3–4 tile "today" strip, late first
(`/api/jobs?view=today|pending`, counts today/late/pending/pendingPaise). Job card: photos, "Print tag", hand-over asks for the balance first
(`PATCH status delivered + collect` → payment event then the move), a reminder when delivered with money still due. `/poster/orders/slip?ids=…`:
printable tag / full slip per job (measurement on it). Setup: usual days (shop + per item).
Undo (owner, 1 Nov 2026 "galat ho jaye to"): a cancelled job can be deleted (`DELETE /api/jobs/[id]`, "cancel" right) or brought back
("edit"); a payment is reversed with a minus line (`PATCH undo {event_id}`, "money"); a note / cloth line is removed ("edit" or its writer);
a karigar is edited / deleted when no job is with them (`DELETE /api/jobs/karigars?id=`); a measurement not on any job is deleted
(`DELETE /api/jobs/measurements?id=`). Speed: flags / setup / names / shop name are remembered in-process (one pm2 app process), see jobs-server.ts.

## Brand + Month plan v2 (2 Nov 2026)
Owner, after looking at a content app (Scalio) from inside: "copy nahi karna, us se best banana hai" — chose "brand setup + month plan" in one go.
Migration **0083** (`poster_calendar.brief jsonb`, day kinds + tip / trust / about) must run before deploy.
- `lib/brand-plan.ts` (isomorphic): TONES, FOCUS, DAY_KINDS + KIND_TEXT, DayBrief + cleanBrief, palette presets, `brandReady`.
- Brand lives on the poster profile: `layout.accent / palette / tone / audience / usps` (+ name, tagline, lang, category, city, logo);
  photos in `card_facts.photos`. `/api/poster/brand` GET (`?suggest=1`: logo colour + AI tone / audience / USPs / tagline, only fills
  empty fields) and POST. `cleanLayout` in /api/poster/profiles keeps tone / audience / palette. Page `/poster/brand/setup` (website
  "Read" via /api/site/peek, logo, colours, tone, language, customers, why-us, photos, live preview tile; "Plan my month").
- `lib/content-plan.ts`: `brandSnapshot`, `suggestBrand`, `draftMonth` (two parallel gemini calls, one per half month; every posting
  day gets overrides.title / sub / custom for the POSTER + brief caption / hashtags / hook / why; festivals from the engine's occasions;
  only the owner's products and offers — nothing invented; anything the AI misses falls back to the old weekly mix), `redraftDay`.
- `/api/poster/calendar`: actions `plan` (8/day), `post` (owner edits words / kind / product / style / voice / music; clears that day's
  stored caption), `redo` (new idea with the owner's hint, 60/day); GET returns brief + the month's posters + planReady.
- The plan reaches the output: Signature posters now draw `layout.title / sub` (engine); the file name carries a hash of the day's words
  (changed words = new poster); the caption writer takes the day's brief as written (+ phone / card-link footer) and the brand's tone /
  audience otherwise — in the 4 AM auto-post (`prepareDay`, reads without `brief` until 0083 runs) and the app's posting (`ensurePosterCaption`).
- Free accounts may preview the first three planned posts (`/api/poster/today?preview=1&sample=1`, watermarked, never saved or posted).
- `/poster/calendar` rewritten: brand strip, plan card (focus chips, posts a week), stats, "Next 3 posts" previews, list + calendar grid,
  post sheet (real poster preview, heading, line, offer line, caption with copy, hashtags, why, New idea, style / voice / music), offers.
  Create → Poster door: new "Month plan" text + "My brand". Rendered with mocked APIs; the live AI plan was not run here.

## Ads v2 — Facebook / Instagram ads made perfect (1 Nov 2026)
Owner: "ad chalne wale part ko perfect aur professional banao; payment ka option kya rahega Meta ka?" Decision (owner said "jo best lage wo karo"):
**the money for ads goes to Facebook from the user's OWN ad account** (UPI prepaid or card in Meta's Payment settings) — Shubhora never holds ad
money, never pays Meta for a user, no GST-on-ad-spend headache. "Shubhora managed ads" (we run it from our account, the user pays us through the
advance wallet / a payment link) is Batch 2, a Premium service, NOT built. Pieces (migration **0082** must run before deploy):
- `lib/ads-shared.ts`: `billingUrl / managerUrl / NEW_AD_ACCOUNT_URL`, `adStateOf` (running · scheduled · review · rejected · paused · ended · issue),
  `friendlyAdError` (Meta error → plain Hindi/English + what to do), `costPer`, `startAtFor(day)` (10:00 IST). `lib/ads-image.ts`: `fitAdImage`
  — the poster is CONTAINED over a blurred copy in 1:1 (feeds/auto) or 9:16 (stories) with sharp; nothing is cropped. `social-server.uploadAdImage`
  takes a Buffer too.
- `lib/ads-server.ts`: `createAd` schedules (`startAt` ≥ 5 min ahead, else now + 10 min; PAUSED unless startNow), uses the fitted picture,
  returns start/end; `updateCampaign` (daily budget / end time PATCH on the ad set) → `/api/ads/update`; `liveCampaigns(.., preset)` also reads
  the ad set's budget + dates and `ad_review_feedback`. `/api/ads/accounts` adds `hasFunding`, `billingUrl`, `newAccountUrl`; `/api/ads/create`
  gates on the plan (free: one ad to try; 402 after) and saves the v2 columns.
- `lib/ads-sync.ts` + `/api/cron/ads-sync` (`scripts/ads-sync.sh hourly|daily`; deploy.sh writes /etc/cron.d/shubhora-ads-sync: `35 * * * *` and
  `30 14 * * *` UTC = 8 pm IST): every open campaign is read from Meta hourly; the row keeps status / reason / spend / results; the owner is told
  ONCE per turn (`ad_update` notify, ref `ad:live|rejected|ending|ended:<row>`): went live · not approved (+ Meta's reason) · ends tomorrow · ended
  (numbers + run again); the daily one sums today's spend per running ad. Gone from Meta → `ended_at` after a day. Log `/var/log/shubhora-ads-sync.log`.
- `bridge/index.mjs` `markAdLead`: a WhatsApp message that arrives from an ad (ctwa context) tags the lead `facebook-ad`, `src facebook_ad`,
  `leads.ad_title`; the CRM list shows "📣 From Facebook ad".
- Page `app/poster/ads/page.tsx` (desktop two columns, sticky "Your ad" summary): payment card when the account has no funding (3 steps + "Open
  Payment settings" + "Check again"), "make an ad account" steps when there is none, schedule chips (today / tomorrow / pick a day), placement
  ratio preview, friendly errors; My ads: totals strip, state badges, "Why Facebook stopped it" box, per-result cost, Pause/Start, "Money / days"
  edit (budget + extend end), "Run again" (prefills the wizard from the old row). Rendered locally with mocked APIs (Playwright), not run against
  Meta live: **ads_management / ads_read App Review is still pending** (owner's task, docs/meta-app-review.md) — until approved only the app's
  testers/admins can really create ads.

## Website waiting time (31 Oct 2026)
Owner: "user ko lagna chahiye ki kaam mein time lagta hai — 24–48 hr, customised 1 week, 24 hr baad auto". `src/lib/site-ready.ts`: a website made for
the FIRST time (card/build publish, `site.readyAt = now + 24h`) and the FIRST Premium design (`site.advancedReadyAt`, accept in /api/card/advanced; the
same moment as the website's when that one is still waiting) show to visitors only from that moment — `publicCard()` in `/c/[username]/render.tsx`
(enabled=false / advancedOn=false for the visitor's copy; `?view=site` too). The card is live at once; in-app previews (/preview/site) are not held;
improve / rebuild / later designs are not held. Hourly cron `/api/cron/site-live` (scripts/site-live.sh, deploy.sh writes /etc/cron.d/shubhora-site-live)
clears the fields and sends "your website is live" (push + WhatsApp, `website_ready`). Screens: congratulations (build), Card & Website strip, Premium done,
AdvancedEntry; Advanced features say "within 7 days". A DEMO account (user_metadata.is_demo) is never held (build page + accept route, `site-ready-server.ts`). The copy says "Shubhora is preparing it", never "our team is working" (nobody is).

## Plans and pricing (owner's structure, 16 Oct 2026)
Owner's words: Free = the digital card only; Standard Rs 2,999 a month; Premium Rs 5,999 for the FIRST month only, then Rs 2,999 a month;
Custom Solutions (any software or automation, price on request). Never write Rs 5,999 as if it were monthly.
- **Names.** "Growth" is now **Standard** in everything a customer sees (the internal tier key stays `"growth"`: DB, `SaasTier`, `saas:growth`).
  Starter (Rs 999) is no longer sold anywhere: no screen offers it, `/api/billing/order` refuses starter/pro unless the account is already on that plan
  (renewal). Pro (Rs 4,999) is hidden from new customers; running subscribers keep their plan. Source of truth for the wording: `src/app/(marketing)/pricing/page.tsx`
  and `src/lib/billing.ts` (`SAAS_PLANS`, `PREMIUM*`, `PRO_CUSTOM`).
- **Premium = one autopay.** `createAutopay(owner, premium)` (`src/lib/autopay.ts`) makes a Razorpay subscription on the Standard plan with an
  add-on of Rs 3,000, so the first debit is Rs 5,999 and every later one Rs 2,999. `notes.premium = "1"`. `applyAutopayCharge` accepts amount
  2,999 or (premium and 5,999) and the first Premium debit calls `grantAdvanced` (auth `app_metadata.advanced_site = {paid, paymentId, at, triesLeft}`).
  Verify route: `/api/billing/autopay/verify`; webhook: `/api/billing/webhook` (reads `notes.premium`). The checkout page showed "Payable now Rs 5,999,
  recurring Rs 2,999" for a test subscription (16 Oct 2026); no real money was run through the app's own flow yet.
- **Standard to Premium** (a running mandate): pays only the Rs 3,000 difference, one time, through `/api/poster/pay/advanced` (price decided on the server by
  `advancedPriceFor`; `notes.growth = "1"` on that order). `SubscribeButton premium` sends such a customer to `/poster/site/advanced`.
  Anyone without a running plan gets `402 premium_subscribe` from that route and must take the Premium subscription.
- **Razorpay plan name.** The checkout shows the Razorpay plan's name: a new plan "Shubhora Standard" (`notes.key = shubhora-standard-299900`) is made on first use;
  mandates on the old "Shubhora Growth" plan keep working (`isOurMonthlyPlan` accepts both).
- **Premium website keeps for one year** after the Premium payment even if the plan is stopped, and as long as Standard/Pro runs (`advancedWithinYear`,
  `standardRunning`, `isAdvancedAllowed` in `src/lib/advanced-access.ts`). Daily cron `scripts/advanced-expiry.sh` (deploy.sh writes
  `/etc/cron.d/shubhora-advanced-expiry`) calls `/api/cron/advanced-expiry`, which sets `site.advancedOn = false` when neither holds: the basic website and the card
  keep working, the Premium design stays stored. Accounts that never paid (reviewed while `ADVANCED_SITE_OPEN` was on) are left alone.
- **When a plan stops:** the card and the basic website keep working; every plan-gated feature (posters, social, ads, WhatsApp AI, CRM sending) is off by the
  existing plan checks. The owner's rule: "card and website stay, everything else stops".
- **A failed Premium build** costs nothing: `spendAdvancedTry` is only called for a finished design, so the customer simply runs it again (owner's rule: try again).
- **Free = card only (new accounts).** `src/lib/site-access.ts` (`hasPaidPlan`, `newWebsiteBlocked`) gates `/api/site/status`, `/template`, `/generate`, `/api/card/build`
  (a free build comes back with the website off) and the public `?view=site`. Existing free sites that are already on keep rendering. The card builder opens on the
  Card tab with a "Get a website with Standard" strip. Not run against a real free account yet: test with a fresh account.
- **Start with a plan:** the first-run Home (`src/app/poster/page.tsx`) offers "Start with Standard / Premium"; signup keeps `?plan=` and lands on
  `/poster/start-plan`, which opens the payment by itself and then the card set-up.
- **Manual payment links (Razorpay)** were made by hand for a party on 16 Oct 2026 (a subscription with the add-on, and a Rs 5,999 one-time payment link). They are NOT
  linked to a Shubhora account: after such a payment, open that person's Premium by hand (admin PUT of `app_metadata.advanced_site`, see `grantAdvanced`).
- **Env.** `ADVANCED_SITE_SELL=1` is on (sales open); `ADVANCED_SITE_OPEN` was removed (no free access). Gemini billing must be on for the Premium design (review, layout, copy).
- **Name clash fixed:** the card builder's old "Premium" (paid designs, banner) now says Standard / AI banner.
- **Standard "up to 5 pages"** is wording only: no code limit yet.

## Standard website QA (16 Oct 2026)
All 28 trades were looked at in 3 looks each, desktop and phone, with a Hindi pass (about 400 shots across the two nights). The six looks, palettes, hero focus
per stock banner (`BANNER_FOCUS` in `src/lib/site-hero.ts`), tap targets and Hindi fixes are in. Auto and footwear open in strong colours now (`tradeStyle`,
`src/lib/site-recipes.ts`). Scripts: `scripts/trade-check/` (shot.mjs, look-shots.mjs, run.cjs, sweep.mjs). Known: sample photos in templates are generic stock; auto/footwear
cards made before 16 Oct would keep a grey palette (none existed in the DB when checked).

## Video made simple (20 Oct 2026)
Owner: "video wala part bahut mushkil hai — bilkul simple, jo koi bhi bana sake". The simple screens are the doors; every old choice is one link away.
- `/poster/videos` = two buttons (Reel free, Video ad 20 credits). The old hub with all four kinds is `/poster/videos/all` ("more ways").
- `/poster/reel` = pick the kind (tip / offer / why us / festival), tap Make; everything else is chosen. Old Reel Maker = `/poster/reel/pro`.
- `/poster/video` = pick the product, tap Make: 10 s, Reel size, template tier, product photo, one price (adCredits(10)), idem key.
  Old wizard = `/poster/video/pro`; `?credits=1`, `?testimonial=`, and a photoshoot seed (`akp-ad-seed`) are forwarded there.
- `src/components/poster/back-bar.tsx`: `/poster/video` has its own Back; `/poster/video/pro` → `/poster/video`.
- Not run against the live API yet (no dev DB with products here): first test = make one free Reel and one 20-credit ad on the owner's account.

## Rules for commits
- Branch `claude/dreamy-faraday-0864zl` only. Clear messages. No model names in code or commits.
- Keep comments in the codebase's voice (why, dated owner decisions), no hype.


## Admin v2 (31 Oct 2026) — one professional admin panel
Owner: "professional admin panel, jugaad nahi; super admin, staff admin, franchise". Built as a new shell over the existing pages.
- **Login**: `/admin/login` — the app's own Supabase login (e-mail / mobile + password) + TOTP 2-step (Supabase MFA; **the owner must
  switch TOTP on in Supabase → Authentication → Multi-factor**). Password-unlock is gone from the UI; `SUPER_ADMIN_PASSWORD` stays only as a
  break-glass x-admin-key (logged as "Emergency password"). The owner e-mails (lib/owner-emails.ts) are seeded as Super Admin on first use.
- **Rights & roles**: `src/lib/admin-rights.ts` (26 rights, roles super_admin/admin/support/sales/content/franchise/custom, MENU by right).
  Server: `src/lib/admin-v2.ts` — `identify()`, `requireAdmin(req, right, {sensitive})`, `audit()`, `getSettings()`; `adminAllowed()` (legacy
  routes) now also accepts super_admin/admin logins. New routes under `/api/admin/v2/*` (me, staff, audit, dashboard, franchises, settings,
  search, system). Legacy users routes check rights + franchise scope + write audit lines.
- **Franchises**: `franchises`, `profiles.franchise_id`, `franchise_ledger`, `payouts` (migration **0078**). Sign-up link `/start?f=CODE`
  (→ `/api/account` `franchise`). Commission on every verified payment (`franchiseEarning()` in billing/verify, autopay, pay/advanced):
  first payment % / renewal % per franchise (defaults in Platform settings) — always on the amount WITHOUT GST (owner, 1 Nov 2026:
  `net = paise / 1.18`; `base_paise` in the ledger is the net amount and the note shows the working). Payout: request → approve → paid (UTR) → ledger line.
  A franchise login = admin_users row with role franchise + franchise_id: same panel, only its users (`scopeOf` / `userInScope`).
  **Become a franchise** (owner, 1 Nov 2026 "professional tarika"): `/franchise` (marketing page + `FranchiseApplyForm`, offer / steps / FAQ
  from `src/lib/franchise-apply.ts`) → `POST /api/franchise/apply` (same-origin, rate-limited, honeypot, one open application per mobile per
  30 days) → `franchise_applications` (migration **0080**) + push/WhatsApp to every Super Admin. Admin → Franchises → **Applications** tab
  (`components/admin/franchise-applications.tsx`, `/api/admin/v2/franchise-applications` GET/PATCH/POST): notes, contacted, reject, or
  **Approve** = franchise row + Franchise-role login + welcome message (login, sign-up link, commission) to send on WhatsApp. The applicant
  sets the panel password IN THE FORM (owner: "generate wala hata do"): kept as a bcrypt hash (`bcryptjs`, migration **0081**
  `password_hash`, `has_account`), the login is created with GoTrue admin `password_hash` and the hash is wiped; a mobile that already has a
  Shubhora account keeps its own password (`has_account`). Manual "Create login" on a franchise page: the admin types the first password
  (`/api/admin/v2/staff` POST `password`). Bell alert counts new applications. Link in the footer and a CTA on /pricing.
  **Delete a franchise**: `DELETE /api/admin/v2/franchises/[id]` (manage, sensitive) — typed-code confirm on the franchise page; ledger and
  payouts cascade, users stay (franchise_id null), its logins are switched off; audit keeps the row.
  **No partner programme for franchises** (owner, 1 Nov 2026 "franchise mein MLM nahi"): a user under a franchise is a CONSUMER whatever link
  they came by (`/api/account` forces kind consumer when `franchiseOf()`), Admin cannot "Make partner ID" for them (kind route), and the
  franchise's own panel shows no Partner ID column / views / stats (`meFr` in admin/users).
- **Pages**: dashboard (real counts + server health), Staff & roles, Audit log, Franchises (+ Payouts tab), franchise detail, My earnings
  (franchise), Platform settings, System health, Security (2-step, password, log out everywhere). Old partner-panel staff page →
  `/admin/partner-staff`. Shared UI: `src/components/admin/ui.tsx`.
- **Owner to do**: run 0078; enable TOTP in Supabase; log in at /admin/login with the owner account; set up 2-step; then Settings → require
  2-step for everyone. Left for later phases: Users page redesign (notes, timeline), billing/invoices, support tickets, reports, feature flags.

## Website plan after the card (2 Nov 2026)
Owner: "make my website dabane ke baad payment ka option aaye — aapka card ban gaya hai, website ke liye plan select kare; payment ke baad
confirm aur 24–48 hr ka page". Make screen (card/build, free account with no website = `freeMake`): ONE box "Make my website" (+ small "Only my
free card for now"). It builds the free card as before; on its preview the plan sheet opens by itself (`components/poster/website-plan.tsx`
`WebsitePlanSheet`: "Your card is ready" + Standard / Premium + Razorpay via `SubscribeButton` `onPaid`; "Not now" keeps the free card). The same
sheet opens from the preview's "Choose a plan for the website" and the finished screen's "Get my website". Paid → state `paid` → `PaidReceipt`
(plan, amount, payment id, date, 3 steps) → "Make my website now" builds the website (subscribed) → design / colours / link → finished screen,
where `SiteProgress` shows Payment ✓ → being made (readyText) → Live (WhatsApp). The wait itself is lib/site-ready.ts (24 h auto, above).
Rendered locally (sheet en/hi, receipt); no live Razorpay run.
- Same day: the free build's waiting screen says "Your card is being made". **Trade questions pre-ticked**: `lookupBusiness` asks the listing
  for short `facts` and a second text call (`tradeAnswersFrom`) maps them to the trade's chip options (`answers`, exact option names, only what
  is stated, cap MAX_TRADE_ANSWERS); /api/site/peek passes them; onboard `prefill` adds them to unanswered questions when the trade is the one
  they were made for. **One colour**: /api/card/build starts the website from the default poster profile's `layout.accent` (the set-up's
  "Your posters' look"; not on a write-again asking a new look), and every publish sends the website's colour back to the posters
  (`syncPosterColour` → /api/poster/brand).
- **Home** (same day, vs a content app's "Ideas for you" that sells each idea for a credit): `components/poster/next-posts.tsx` — `NextPosts`
  (the month plan's next 4 posts from /api/poster/calendar, this month + next near its end; none → "Plan your month's posts — free") under
  FinishBar, and `FreePosterPreview`: a free account's "Today's poster" is the real watermarked sample (today?preview=1&sample=1) + "Get a poster
  every day — Standard", replacing the "Daily posters are part of Standard" note. Rendered with mocks (390 / 1440, with and without a plan).

## Websites in admin: Live now / Pause (2 Nov 2026)
Owner: "auto after 24 hr live, sath me admin me Live ka option; pehle live karna ho to Live dabao; pause karni ho to admin se pause".
Super Admin → People → **Websites** (`app/admin/websites`, right users.view; actions users.edit; franchise scope applied) lists websites
waiting (site.readyAt / advancedReadyAt ahead), paused, and made live in the last 7 days. API `/api/admin/v2/websites` (GET list; POST
{id, action: live|pause|resume}, audited `website.*`). **Live now** clears the waiting fields, sets liveToldAt and sends the same "your
website is live" message as the cron (`lib/site-live-server.ts tellSiteLive`, shared). **Pause** = column `cards.site_paused` (migration
**0085**, a trigger lets only the service role change it — the app's publish rewrites `data` and would drop a field there);
`fetchCloudCard` reads it (`select *`, works before 0085) into `site.paused`, `publicCard` then shows the card; the cron skips paused rows.
The owner's own app does not show "paused" yet.
- **Calendar / plan fixes** (same day, seen live): the "Next 3 posts" previews load by themselves (one after another); Save in a day's sheet
  makes that day's preview again with the new words; the planner may not name a weekday other than the date's own (`rightWeekday` swaps a
  wrong Monday…Sunday / सोमवार…रविवार / मंडे…संडे) and does not write the business name in the words (a Hindi caption had half-transliterated it).
- **Add many → Product photos** (instead of importing Instagram, which does not give its photos): up to 12 photos from the phone, each one
  product; /api/poster/products/import mode `photos` (Gemini names each from the picture, price only if printed), /bulk keeps the owner's own
  photo (`photo`, own media only) and looks for no stock picture for it. Rendered with mocks; the live AI naming was not run.
- **Reel from the month plan** (same day, vs a video agent that asks 4 chat questions and charges ~21 credits for 10 s): /poster/reel shows
  "From your month plan — one tap" (the next 3 planned days' hooks); a tap fills the kind (`REEL_OF` maps plan kinds), the product and the
  words (hook + the caption's first line). `/poster/reel?date=YYYY-MM-DD` opens with that day filled; the month plan's day sheet has
  "Make a Reel of this". Rendered with mocks.

## Start screen + review fixes (2 Nov 2026, evening)
- **No plan wall at the start** (owner: "ye page starting me dikh raha hai — make my website ke baad aana tha"): `/poster` for a free account with
  no profile (and for a visitor) shows the free start screen ("Make your website and digital card in 5 minutes" → set-up); the plans come
  after "Make my website" (WebsitePlanSheet). `firstRun()` always returns a screen now.
- A senior review of the day's commits found, and these are fixed: the free sample left the CLEAN poster on disk at the sample's address
  minus "-sample" (now: engine `nameOnly` → look for the marked copy; else draw, mark, delete the clean file; the 12/day limit counts only
  real drawings, after the allowed-day check); SSRF in the Maps link reader (exact Google hosts, every redirect hop checked; same strict
  hosts in site-role `socialDetour`); the site-live cron now reads `cards.site_paused` and skips paused rows; the plan sheet's receipt lost
  its details (onDone after onPaid) and showed "Payment confirmed" for an "already" answer (SubscribeButton `onAlready`; a still-pending
  mandate says so); a Maps / Instagram read filled the form for a dealer / example answer (now own business only; dealer / example get
  "paste the website link"; stale replies ignored; YouTube no longer blocks Next); `rightWeekday` only fixes a lone plain weekday in the
  heading / line / idea (never offers, ranges, "every", captions); calendar auto-previews only in the current month; a day whose words
  change and has not gone out loses its `posters` row (shares = 0) so the app and the 4 AM post draw it again; reel `?date=` and the
  website→poster colour use the business chosen in the app; the colour sent back to posters is the owner's hex (no darkening drift);
  Admin → Websites asks a franchise's own cards directly; `expandMap` survives a "%" in the place name.
- Known, left: "Live now" rewrites the card's whole `data` (a publish at the same second could be overwritten); deleting and re-publishing a
  card clears its pause (the trigger guards UPDATE only).
- **Month plan day sheet, better than a content app's post dialog** (it charges credits to "change photos and recreate"): Download +
  Share under the poster; **Photo for this day** (`overrides.photo`, own media only; Signature draws it as the hero — engine
  `layout.photo`, name hash includes it; /api/poster/today and the 4 AM post (`social-autopost.mjs dayProf`) pass it; kept through
  "New idea" and "Plan again"); Copy for hashtags; **Activity** — what went out per account and what failed, in plain words with
  "Connect" (`/api/poster/calendar` GET `activity` from `social_posts`; failed posts now carry their `poster_id`); list / grid show
  Posted ✓ or Not posted ⚠. A paid plan with no account posting by itself (or one needing reconnecting) gets a banner to
  /poster/connect (`channels`). "Plan again" also drops the unposted, unshared poster rows of the replanned days (the 4 AM post
  reused the old picture under the new caption). Free sample: the Signature 1:1 cut and spec beside the clean file are deleted too.
- Card & Website with no card: "Make my website & card" (the card is free).
- **After the card, professionally** (owner, 2 Nov 2026 late: "ek line — your V-Card is ready, view; fir continue website, Standard aur
  Premium, dono me kya kya hai, select kare to payment"): Card & Website for a free account with no website = "Your V-Card is ready"
  (link + Copy, View, WhatsApp, Edit) and one "Continue to your website" → **/poster/site/plans** (`WebsitePlans`: the card line with
  View, then Standard and Premium side by side with their full lists, each with its own "Choose … — ₹…" Razorpay button, "Not now";
  paid → `PaidReceipt` → /poster/card/build?make=1). The build screen's sheet is the same view as a full-screen overlay. The dark price
  box at the bottom of Card & Website is gone (a free account whose website is on gets one "See plans" line). The Shubhora partner card's
  banner (`/art/shubhora/hero.jpg`) gets its words in CardView: "Free Digital Card + Website", Card · Website · AI replies 24×7 (hi/en).
- **Free = the card only, for EVERY account** (owner, 2 Nov 2026: "free me website nahi banegi, kisi ki bhi"): the public page opens the
  website only on a paid plan (or a white-label brand) — `render.tsx siteAllowed = (!expired || brand)`, also for the default view; a
  partner's Shubhora page and free websites made earlier now show the card. App: Card & Website / build treat every free account as
  card-only (`noSite = !paid`, `freeMake = !subscribed`), Share links has no Website row on free, the Shubhora strip says "Make your own
  digital card — FREE".
- **Scalio study, round 3** (owner: "depth me jaakar study karo"): its My Business (website, identity, category, voice, photos, colours,
  video outros, language), Posts Planner (35-day strategy paragraph, 8 content styles, 30% carousels / 70% stills, publish mode),
  Fashion Studio (model photoshoot + marketplace photo pack for Myntra / Flipkart / Amazon / Ajio / Meesho). Built from it: the month
  plan writes a **two-line strategy** (draftMonth `strategy`, kept in `layout.planNotes[YYYY-MM]`, last 3; cleanLayout keeps it; shown on
  the calendar), and **Photoshoot downloads in marketplace sizes** (1:1 2000×2000, 3:4 1500×2000, on white, drawn in the browser).
  Not built yet: reusable video outros.
- **Carousel posts** (owner: "1 karo", 2 Nov 2026): a day of the month plan can be a carousel — `brief.format = "carousel"` +
  `brief.slides [{h, t}]` (2–5; `cleanSlides`, `isCarousel` in brand-plan.ts; no migration). The AI plan makes 1–2 a week (tip / trust /
  review / story days); the day sheet has "Carousel post" (toggle, slide editor, "Write slides with AI" = `redo` with `carousel: true`).
  Drawn by `bridge/carousel.mjs` (SVG + sharp, poster fonts, the brand colour, ₹0): cover with the heading, one slide per step, an
  ending with name / number / link; 1080×1350; `renderCarouselDay` in poster-engine names them `<profile>-<date>-car-<hash>-<k>.jpg`.
  `/api/poster/carousel?profile&date` → slide URLs (free = first three plan days, "SAMPLE" band drawn in, 8 drawings a day).
  4 AM post: Facebook / Instagram publish the carousel (`publishCarousel`: IG child containers → CAROUSEL → media_publish; FB
  unpublished photos → /feed attached_media); WhatsApp keeps the single poster. **Also fixed**: Facebook / Instagram with the weekly
  plan (`runPlan`) now follow the month plan when there is one — its poster / carousel and caption on the plan's days, nothing on a
  "no post" day, the day marked done, posts filed under the poster (Activity). Not tested live: real IG/FB carousel publishing.
- Set-up trade screen "Your posters' look" (`BrandQuick`) is one line now — colour dot, tone, language, "Change" opens the choices
  (owner, 3 Nov 2026: "chhota kar do"). Still chosen by itself from the logo / trade, nothing asked.
- Card (owner, 3 Nov 2026, Licure/Alkafresh card): the product slider shows a photo whole over a blurred copy of itself in a square
  frame (a wide machine photo sat between two white bands in the 4:5 frame); a square avatar tile (logo) has padding, so a wide
  wordmark no longer touches the tile's edges.
- public/deck/*.png|jpg: mockup images for the Shubhora sales deck in Canva (sample business 'Gupta Sweets'; photos from public/art/tpl/sweets, Pexels). Canva imports them from shubhora.com/deck/… (3 Nov 2026).

## 25 Dec 2026: Reel from the owner's own words and photos, ElevenLabs voices: DEPLOYED (deploy 50, b684b659) (owner: "sabse pehla photo se reel … 11 Labs ki voice … text editable … image ko ek ko replace kar paye")
- /poster/reel step 1: "I will write" (words are never changed, cut into scenes) or "AI writes"; several photos at once; a scene without a photo gets an AI picture (1 credit) or a free clip.
  Step 2: a card for each scene — words editable, picture replaced one by one (own photo, clip, gallery, AI with a wish), scene added / removed. Going back to step 1 and forward keeps words and pictures.
- Price: 1 credit a second as before (10 / 15 / 20 / 30, now from the number of words) + 1 for each AI picture that is in the reel. A picture tried and not used is free (24 tries per 30 minutes).
- Voices: six ElevenLabs voices (src/lib/reel-voices.ts, bridge/eleven.mjs, samples public/voices/el-*.mp3). Key ELEVENLABS_API_KEY from .env, which deploy.sh uploads. Two lines at a time (limit 3).
  When ElevenLabs fails on any line, ALL lines are read by the spare Gemini voice: one reel, one voice.
- An upright photo (9:16) fills the frame without dark corners; any other shape stays whole on a soft copy of itself. A long line keeps its picture until it is said (was cut at 6.5 s).
- `input.own_words` on the job: "Edit" opens such a reel as own words. The hidden presenter (PRESENTER_ON = false) has no "talk here" button on the new scene card; add it when the talking person comes back.
- Tested on a local copy with a pretend database: the real worker, real ElevenLabs voice, real music; edit, AI picture, a failed AI picture, blank and long lines, refund, ElevenLabs down halfway.
  NOT tested: real Gemini words and pictures in this new flow (they were pretend answers), real stock clips, a real phone.
- Live after deploy 50: pages 200, the server's worker says elevenlabs:yes, both WhatsApp numbers connected. No real reel was made on the live app yet.
- **WRONG in b684b659 / deploy 50, corrected in 4b57c7c2 (deploy 51):** when my lines were separated from another session's uncommitted ones, `git apply --unidiff-zero` put the ElevenLabs branch of
  ttsLine inside another `if`, and an import in stock-reel.mjs was left out. Live effect: a reel with an "el-" voice is read by the Gemini voice "warm"; the rest of the reel is right. The local trial ran the working
  files, not the committed ones, so it did not show. To commit part of a file: put the other lines back in a copy, then check THAT copy (eslint no-undef + diff both ways), never patch without context.

## 25 Dec 2026: Better photo reels: DEPLOYED (deploy 51, 4b57c7c2) (owner, on the first sample: "perfect hai ya kuchh kamiyan hain?" → "haan, theek karo")
- bridge/photo-move.mjs (pure, 4 tests): every scene moves a different way (in / out, middle / upper part) until its last frame; the logo's corner is chosen once for the whole reel and each scene's words take the
  calmest of four heights, so they keep off the product's screen and printed name. Only photos the owner put in; stock clips, "AI at the end" pictures and presenter scenes look as before.
- A photo that is not upright is shown whole on the scene card and in the reel, larger than before. "Fill the screen with this photo" + a slider (scene.focus 0..1) shows the chosen part instead. An automatic
  choice was tried and dropped: it showed the plants and not the machine.
- The next picture is in place when its line begins (0.35 s earlier; not in presenter reels). End card 3 s when no closing line is spoken (was 3.5).
- Tested on the local copy with the real worker and voice. The local .env.local has no Gemini key, so AI pictures were not made through the app; the sample's three pictures came from Canva's AI (owner's account).
- First real reel on the live app after deploy 51 (@Next_Level, 23 credits, voice Anika, 3 AI pictures, 21 s, about 2 minutes to make): done, and no ElevenLabs failure in the worker's log. The sound itself was not listened to by Claude.

## 25 Dec 2026: Two faults the real reel showed: DEPLOYED (deploy 52)
- AI pictures for a scene came back with a blank band glued under the photo (3 of 3). The prompt asked for a calm bottom quarter; it now asks for one photograph from edge to edge (reel-maker route, action "picture").
  Extra words typed in the wish box on the live app removed the cut line (3 of 3); the new prompt itself has not been run (no Gemini key locally).
- The end card cut a long business name at 28 letters ("Wellwa Life India Private Li"): up to 40 letters are now written smaller. Names up to 28 letters draw exactly as before (same image). bridge/ad-engine.mjs, so also for the other videos' end card.

## 25 Dec 2026 (evening): Reel failure fixed, AI polishes the owner's words, phone and website on the last page are switches: DEPLOYED (deploy 52, 2b1ee53b)
- **Why the owner's 6-picture reel failed (job 5c2f23ff, credits returned by itself):** the last step opened all scenes in one ffmpeg; it passed the server's 900 MB limit and was killed. Measured on a computer held to 2 cores:
  1040 MB for 6 pictures, 856 for 5. bridge/reel-join.mjs (4 tests) joins at most 3 clips at a time; a whole 6-picture reel now peaks at 618 MB. Do not put all clips into one filter graph again.
- **Own words are polished by default** (reel-maker, action "plan" with own_text): spelling, dictation mistakes, rambling → short spoken lines. polishProblem() (reel-script.ts, tested) refuses an answer that loses or invents a number or changes
  the length a lot; two tries, then the owner's own words are used and the screen says so. "Keep my words" / "Polish with AI" on the check step (request field exact). More than 70 words: the AI brings it down to 30 seconds.
  This replaces "not one word is changed" of the same day.
- **Last page:** src/components/poster/reel-end-card.tsx: mobile number and website, both OFF until switched on; the switch is remembered on that phone (localStorage reel.endcard), what was typed per business. Neither on: logo and name alone in the middle, without the
  "Call / WhatsApp" button. Other videos keep their card (plainEnd is set by the reel only).
- Tested on the local copy with the real worker and voice and a pretend Gemini: the real AI's polishing has NOT been seen yet, only that its answer is checked and used.
- After deploy 52 the real AI was asked on the live app (owner's own text, nothing charged, 13 s): names and spelling corrected ("subhora" → "shubhora"), 6 lines → 5. No reel of 6 pictures has been made on the server since the fix.
- DEPLOYED (deploy 53, 4578ccf2): the call to act goes to the last line and no sentence is cut over two scenes (prompt); a reel opened with "Edit" also has "Polish with AI".

## 25 Dec 2026 (night): Product video repaired after the owner's own video: DEPLOYED (deploy 54, 3c9beba2)
- Black box: a see-through PNG saved as JPEG turns black. New bridge/photo-cut.mjs (tests beside it) cuts light AND black backdrops; a photo that cannot be cut is shown as a card with round corners; a black backdrop shown whole (also in reels) turns white. A night photo is left alone. All uploads now fill white before a JPEG is written. Photos already saved in black stay as they are in storage.
- Product in every scene, the closing one too; whole and above the moving words. Company name up to 60 letters on two lines. Words and logo are a still layer over the moving picture (they were zoomed and cut).
- The free 3-second opening had been left out on the server without a word (ffmpeg passed 900 MB): every still is now given once and scenes are joined by reel-join. Peak seen on 2 cores: 670 MB (was over 900).
- Words: the product's own benefits and offer go to the AI, one line must say something true of THIS product; no "number on screen" when nothing is shown. speakable() cut a last "पर" from lines without a number: fixed.
- Screen: number / website switches for the last page (shared with the reel, off by default) and "Keep my words" after the polish. Pro video's screen is unchanged.
- Seen only on a local trial (pretend Gemini, real ElevenLabs voice, a borrowed kitchen picture); no real video made on the server since the deploy. AI-filmed first seconds: not started, needs the owner's yes for the cost.
- The first real video after deploy 54 showed three faults: DEPLOYED (deploy 55, 1a368252); seen live: "My reels (2)" with 2 made + 2 not made, the logo is back in the saved choice. No new video made after it. (1) Opened straight at step 2 (refresh or Edit) the video was made without its logo: the choice is kept in the draft, and read again when it is missing. (2) A three-line headline stood on the machine's tap: the words now fit above the product. (3) "My reels (4)" / "My videos" counted the ones that failed: only made ones are counted (owner, 25 Dec 2026).
- A filmed opening for a product video, hidden: DEPLOYED (deploy 56), never used yet: the sample needs the owner's yes for 20 credits. A product-video job may carry `hookShot: {frame, prompt}` (bridge/hook-shot.mjs, src/lib/media/hook-shot.ts): Gemini Omni 1.2 Flash films 3 seconds at 720p from that first picture and they go in front of the video; anything that goes wrong → our own opening, the video is still made. There is NO button: only the owner's own accounts may send the field (src/lib/owner-test.ts — owner email, Super Admin, @JS_Yadav, @Next_Level; the lead forms read the same list now), everybody else's is dropped. Only the tall video is filmed. Why hidden and why at all: the owner said yes to one sample (26 Dec 2026), and the Gemini key lives only on the server (the key on this computer is empty, Google answers 403), so the sample can only be made on the live site. The length now goes as `response_format.duration` ("3s") for this clip; Google's guide says a clip without the field is 10 seconds when the words give no length, and every second is paid (720p ≈ $0.07 a second). Pro video still sends no field (omniI2V without `exact`): look at what its clips are billed before anybody sells it. Tested with a pretend model: the clip is joined in front (peak memory 632 MB of 900), a refusal → our own opening, another account's field is dropped, the owner's test account's is kept. Not tested: the real model. The sample's first picture (the real Aura Maxx photo on a kitchen wall, its hose over a glass; the wall is from Canva's AI) is in the session's scratchpad, not in the project.

## 26 Dec 2026: WhatsApp official API, for our own number and for customers: DEPLOYED (deploy 56, f0074e94) (owner: "मुझे व्हाट्सएप ऑफिशियल एपीआई लेनी है … अभी मुझे जस्ट एपीआई स्टार्ट करनी है")
- Everything about it: **docs/whatsapp-embedded.md** (rewritten). Migration **0131** (closes the token table for browsers) RUN 26 Dec 2026; checked: a login and anon can no longer read it, the server can. No number was connected on the live site that day.
- Our own number needs no Meta review. Customers' numbers do (App Review, two permissions). WhatsApp gets its OWN Meta app, so the review of the app "Shubhora" is not disturbed.
- New: Super Admin → Platform settings → "WhatsApp API (official)" (App ID, secret, Configuration ID, a switch for all customers; the webhook is set by itself). The one-button connect speaks Meta's version 5, keeps a WhatsApp Business app number on its phone, and shows only on the owner's own accounts until the switch is on.
- Changed for numbers already on the API: Graph v26.0, a PIN box, news from Meta (account taken off / back), messages typed on the phone, people who hide their number. New API numbers start with the AI off. With nothing set up the screens are as before, except new price words and a form that no longer runs off a phone's edge.
- An account with a QR line AND an API number: a customer is answered on the line they last wrote to.
- Tested with a pretend Meta only (56 checks + the screens); live: both screens open, the webhook answers and refuses a wrong token. Waiting: the owner's steps at Meta (`work/_review/whatsapp-api/steps.md`).
- The rest (Facebook / Instagram posting, ads, lead forms) moved to v26.0 the same day: see the next section.
- **Deploy 56 took in another session's half-done files.** deploy.sh uploads the folder as it is on disk, not the commit, and another session edited 8 files while it ran (it had been asked to wait). They were put back to f0074e94 on the server minutes later, before any job used them; the compiled app was built before the edits. After every deploy compare the WHOLE server copy with the commit: `git archive <commit> src bridge public scripts supabase package.json | tar -x -C <empty folder>`, then `rsync -rcni <folder>/ <server>:/opt/neuraledge/app/` must list nothing.

## 26 Dec 2026: Facebook, Instagram, ads and lead forms on Graph v26.0: DEPLOYED (deploy 57, 5022fec3). No migration
- Why: Meta ends v21.0 on 21 Jan 2027. The number now lives in two files only: `src/lib/meta-version.ts` (app) and `bridge/meta-version.mjs` (jobs); `src/lib/meta-version.test.mjs` fails when they differ or a version is written elsewhere. WhatsApp keeps its own (`WA_GRAPH_VERSION`).
- **ADS END SOONER than the rest**: about a year per version (v21 to v24 are over since 10 Nov 2026, v25 ends 23 Feb 2027). Before deploy 57 ads ran on an ended version; not yet checked with a real ad. **Look at the version again by June 2027.** Before a new number, read the changelog AND the reference page of each thing we read.
- Changed with it, because Meta ended them:
  - Report: `post_impressions_unique` is over on every version (mid 2026), so "Facebook reach" showed 0; it now asks `post_total_media_view_unique`. Meta's page also names the permission `read_insights`, which we do not ask for: reach may stay 0. Do not add a permission while App Review runs.
  - Ads: "people a day" (`estimate_dau`) is blank since 27 Oct 2026 with nothing in its place; the line was already hidden, its code is gone. The size of the audience stays.
  - Reviews inbox: Meta's reference says Page recommendations (`/{page}/ratings`) are not given from v22 on (error 12), nothing in their place; the page of that address does not say so. We still ask; when Meta refuses, the comments show and the owner is not told to reconnect. **Facebook Page reviews may therefore disappear from the inbox** (and would on 21 Jan 2027 anyway). The App Review text of `pages_read_user_content` speaks of them.
- To know: since v24 Meta may spend up to 75% over the daily budget on one day (a week never passes 7 days' budget). The ad screens say "never more than this a day": the words are not changed.
- Tested only against a pretend Meta without internet (44 steps: login windows, connect, picture / carousel / reel / story to a Page and to Instagram from the app and from the jobs, auto-reply, ads new / list / budget / start / pause, lead form connect → lead in the CRM → disconnect). **Never yet on the real Meta.** After the deploy look at: one real post, the ads list, one new PAUSED ad.
- Seen on the way, NOT changed: (1) social-plan.mjs `igPublish` asks Instagram "is it ready?" with a GET that has a body, which Node refuses, so the job never waits for the answer: a reel or video story that needs more than about 24 seconds fails. (2) robots.txt closes `/api` to everyone, and Meta's guide says hosted videos are refused when its robot (`facebookexternalhit`) is shut out; our story videos are at /api/poster/img. (3) `src/lib/social-server-1.ts` is an old copy that nothing imports and still says v21.0.

## 26 Dec 2026: WhatsApp official API works on the real Meta; review request in draft (no code change)
- New Meta app "Shubhora Connect"; IDs and what was tested: docs/whatsapp-embedded.md. Sending and receiving confirmed by the owner on the phone.
- SUBMITTED to Meta on 26 Dec 2026 (owner's yes): "Review in progress", most take up to 20 days; it cannot be edited now. Do not change the password of `metareview` or remove that account until Meta answers. After approval: publish the app, connect a real number, then turn on "Every customer may connect their number". The messaging video was recorded with WhatsApp Web of 8708275430 (logged out again after it). Videos: work/_review/whatsapp-api/ (not in git).
- DEPLOYED (deploy 58, 7f16b2aa; server compared with the commit: 0 differ; all three seen live): (1) the login `metareview` sees "Connect with Facebook" (WhatsApp only; src/lib/owner-test.ts), for Meta's reviewer, because the owner wants no real business in the reviewer's login; the owner made that account on 26 Dec 2026. (2) The two round corner buttons in /poster step aside while a CRM reply is being written ("Share screen" lay over Send). (3) Privacy page: WhatsApp chats go to Google Gemini when the AI is used.

## 26 Dec 2026 (evening): the launch batch — repairs, safety, the caring partner (list: docs/LAUNCH-PLAN.md)
Built by eight agents plus the main session; checks: tsc clean, 858 lib tests + 133 bridge tests pass. What each part is, in short:
- WhatsApp AI (bridge/index.mjs): every picture/video/file is downloaded through url-guard first (no inner addresses); a customer message skipped during the holder's 15 minutes is answered after it; "stop" marks `leads.opted_out`; a per-chat switch (tag `ai-off`, button in the CRM chat "I will answer myself / Give it back to the AI"); an AI reply is dropped when the holder wrote meanwhile; AI outage goes to the platform owners, not to the customer's owner with "ai.studio".
- Alerts open today's screens (src/lib/app-path.ts in notify.ts); website orders open /poster/crm?tag=order.
- Money: plain pro/team and the old poster plans are refused by the order routes; a paid order that was not given is finished by a retry and by the webhook (order fetched from Razorpay; `payment-apply.ts`, `payment-alert.ts` → `[payment] PAID_NOT_GIVEN`, audit `error.payment.*`); refunds/disputes only alert. OWNER MUST tick in Razorpay: payment.captured, order.paid, refund.*, payment.dispute.* (scripts/set-razorpay-webhook.sh prints the list).
- Owner decisions, 26 Dec 2026: no referral free days (only who invited whom is noted); a franchise cannot make a plan/service link below the list price; an account without a plan MAY post by hand to Facebook/Instagram/Google and answer a review by hand (AI review draft and Boost stay paid).
- Security: call-recordings sends the Exotel login only to Exotel's recording host (`EXOTEL_RECORDING_HOSTS` adds one); crm-webhooks posts only to public https, no redirects; phone stream key `PHONE_STREAM_KEY` (OFF until set, steps in the agent note: Exotel address `?k=`); Exotel status callback signed (`?ck=`; old `?k=` accepted until 30 Dec 2026); /api/wa proxy passes only known send fields; new file names carry 128 random bits; join codes are 8 letters. Migrations 0134 (plan_rates RLS, profile guard +4 columns, join-code tries) and 0134b (staff rules: ONLY after its 8-step test list). Open: link previews in the bridge fetch any link in a text; POST /config has no key allow-list; card JSON with botKnowledge is still public (design in LAUNCH-PLAN H).
- Jobs: a slow send answers 202 "pending" and is never sent twice (manager.mjs, customer-send.ts `sendVia`); monthly report once a month by a mark; booking reminders and IndiaMART pulls are not lost; autopost resumable; no new worker when memory is low (`WA_MIN_FREE_MB`, `WA_MAX_WORKERS`); deploy.sh writes every cron file (new: trial-reminders, domains, daily-summary, site-alerts, google-rating, kit-monthly, watchman, reminders every minute) and prints `!!` when a job is already started from another place; `job_runs` (0133) + /api/cron/watchman tell the platform owners when a job stops.
- Account: /poster/account/delete (own account, password asked), /poster/account/password, stop autopay on My plan, forgot page bilingual. Storage files and the bridge tenant folder of a deleted account are NOT removed yet.
- New user: free preview wording, waiting screen for a too-new account, order confirmation, start-plan no longer opens payment by itself, sign-up/login bilingual, preview cap per IP 25.
- Shell: error pages, not-found, /api/client-error, poster/loading.tsx (delete it if navigation feels wrong), "No internet" bar, /poster/guide list, empty states.
- Caring partner: 0132 (`mgr_self` times/days/until/kind, rings), `partner-calc.ts`, `partner-server.ts` `ringDue` every minute (/api/cron/reminders), replies done / 10 minutes / skip, name of the manager (`limits.mgr_name`) and how much it speaks (`limits.speak` off/less/normal/more), screen `manager-partner.tsx` on Today. Mind: gemini.ts `think` + model pick, daily AI spend per account (`AI_DAY_LIMIT` ₹3, table 0136), friend talk `partner-talk.ts` with memory the owner can see and delete, `sale_down` proposal. Go-live order: 0132 before the every-minute cron line.
- NOT tested anywhere live at the time of this note: everything above (unit tests only).
- DEPLOYED 26 Dec 2026 (deploy 59, 6ed65c1b; server compared with the commit: 0 differ). The first try stopped at the build (crm.tsx pulled server code in through crm-pro.ts; the tag now lives in src/lib/ai-off-tag.ts). Migrations 0132, 0133, 0134, 0136 RUN on live (0134b NOT run: needs its test list). Cron: `shubhora-reminders` (every minute) and `shubhora-watchman` written; trial-reminders, domains and daily-summary are still started from root's crontab (curl lines), so deploy.sh left them alone.
- SEEN LIVE as @Next_Level: partner card on Today, a test reminder rang on the screen at its exact minute and "Done" closed it; rename of the manager saves (the page heading did not follow the name yet); friend talk in the Tell box answered warmly in Hindi and knew the open reminder; per-chat "I will answer myself / Give it back to the AI" switches both ways (on the test customer 8708275430); /poster/account/delete refuses a partner ID with a team (as designed), /poster/account/password, /poster/guide, not-found page, My plan in order; reminders and watchman routes answer 2xx.
- NOT seen live: a reminder on WhatsApp or as a phone notification, replies "1/2/3" on WhatsApp, a real payment through the new webhook path, account deletion of a throwaway account, sign-up as a new user, the offline bar, recordings/webhooks under the new guards, a slow send answering 202.

## 26 Dec 2026 (night): launch batch 2 — one set-up page, simpler Home, who answers, next steps
- Set-up page `/poster/setup/all` (src/lib/setup-all.ts, read-only /api/setup/state): every setting as a line with its state and one button, "Ready for customers: N of M" and the next step; reached from Me, the account menus and All tools. The old step list /poster/setup stays.
- Home of an account with nothing made (src/lib/home-mode.ts, home-empty.tsx): one card "See your website free" and the steps; every other account sees the old Home. A partner login with no card, plan or order also gets it.
- One floating button (float-dock.tsx, src/lib/float-dock.ts): on a phone one pill "Help" above the tab bar with AI Manager / Help / Share my screen / Finish set-up; the two round buttons and the phone's "Finish setup" bar are gone. The manager's own name is used in the page heading, the on/off line and the Tell box (manager-name.ts).
- Who answers (bridge/answer-mode.mjs, /api/wa/who-answers, who-answers.tsx on /poster/ai): AI / me / AI first then us; unset = the old switch, and nothing switches an AI on by itself. "AI first, then us" hands over on `[[HUMAN]]`, `[[UNKNOWN: …]]` or "talk to a person": tag `ai-off`, one alert. "Nobody answered in N minutes" (OFF by default; push to the owner only). "Stop all automatic sending" = owner_prefs.crm.stopAll, obeyed by follow-ups, wishes, reminders to customers, review asks, broadcast, the morning Status; a message typed by hand and a booking/order confirmation still go (`sendCustomer(..., { byHand: true })`). NOT obeying yet: the AI Manager's own messages to customers, udhaar reminders (mobile-server.ts), recurring bills. The AI now says "I will check" instead of guessing (prompt change for every account whose AI is on).
- Next steps after a bill, a staff member, a video, a website, a post; one confirm sheet (confirm-sheet.tsx) on the deletes; text 12 px and buttons 40 px in Customers and Bills; pinch-zoom allowed (maximumScale 5); support line with hours taken from the grievance page (owner to confirm).
- The official-API line (wa-cloud.ts) has none of who-answers / stop-all yet: build before that line opens.
- DEPLOYED 26 Dec 2026 (deploy 60, 0499ed5d; server = commit, 0 differ). Seen live: /poster/setup/all as @Next_Level ("9 of 10", next step Bills and payments); the empty Home (one card + steps) and the single "Help" pill with its sheet at 375 px in the metareview login; the owner's Home unchanged; customer care's AI still `enabled:false`. Found: the who-answers cards sat inside the collapsed step 1 of /poster/ai, so a linked account never saw them — moved above the steps (next deploy).
- DEPLOYED 26 Dec 2026 (deploy 61, 2f3295fd; server = commit, 0 differ, every page's assets good). Two tries before it broke in the upload of .next (rsync "Broken pipe" / timeout from this computer's network); between them two pages had one bad asset each, because deploy.sh copies .next in place. WORTH DOING: upload to .next.new and swap, so a broken upload never touches the running site. Seen live: the who-answers cards on /poster/ai, "I and my staff answer" ticked for Wellwa (AI still off).
- STILL OPEN before "all is OK": docs/FINAL-TEST.md has not been run part by part; the items under "NOT seen live" above; on desktop the floating stack sits over the "Ask…" button of /poster/ai; stop-all is not obeyed by the AI Manager's own customer messages, udhaar reminders and recurring bills; 0134b not run; owner must tick the Razorpay webhook events and confirm support hours (Mon–Sat 10–6 is shown).

## 26 Dec 2026 (21:20): customer domains answered 500 for a while — cause and what not to do
- Deploy 62 (e9cfd0f7: answers as buttons on the reminder notification) is live. After it the app was restarted with `next start -p 3001 -H 127.0.0.1` (to close port 3001 from outside). From then on every customer's own domain answered "Internal Server Error": the proxy's rewrite went out as `https://localhost:3001/...` ("Failed to proxy … wrong version number"). shubhora.com itself kept working, so a check of shubhora.com alone does not show it.
- Undone on the server and in ecosystem.config.cjs (plain `-p 3001`). NEVER add `-H` to the start line. Port 3001 is therefore still open from outside: close it in the server's firewall instead, and check customer domains right after.
- Meta approved AND published the app "Shubhora Connect" on 26 Dec 2026. "Every customer may connect their number" is still off; first a real new number from @JS_Yadav (/whatsapp → Business API → Connect with Facebook).

## 26 Dec 2026, night: one set of plans everywhere (owner: "हाँ, बदल दो")
- My plan, /poster/start-plan, the lock sheet, the Home card, Settings, the texts of the API, Terms and Refund now say what the Pricing page says:
  Website Standard 2,999 a year, Website Premium 5,999 a year, Growth Plan 2,999 a month. The internal tier key stays `growth`; only its label changed.
- The old monthly Premium (5,999 first month) is no longer sold: /api/billing/autopay refuses `premium: true`, the admin and franchise form no longer
  offers it. Links and mandates made before still work (payments-server, autopay.ts keep the code).
- Growth running: "Upgrade to Website Premium" 3,000 one time stays (/poster/site/advanced). Website Standard owner: the same upgrade by WhatsApp message.
- Left as it was, the owner decides: a running Growth Plan still switches a website on (Pricing says it needs a website plan); the partner pages
  /poster/business/plan and /subscription still name "Standard / Premium" (the earning plan); the Refund page has no rule for a yearly website.

## 26 Dec 2026, late night: Connections on Home (owner: "होम पे कनेक्शन का ऑप्शन नहीं दिख रहा")
- `src/components/poster/home-connections.tsx`, under the first steps on Home: WhatsApp, Facebook, Instagram, Google with Connected /
  Connect again / Connect, each opening its own screen. All four connected = one thin line. Not on the empty Home of a brand-new account.
- The rule is `src/lib/conn-state.ts` (test beside it): an answer that did not come shows "Open", never "Connect".
- A number on the official API counts as connected here and on /poster/connect (`useChannels` reads /api/wa-cloud/account when no QR).
- One name everywhere: "Connections" (was "Connect apps" on Home and in All tools).

## 26 Dec 2026, late night: Home made shorter (owner's four notes on screenshots)
- Blue box (`HomeHeader`): small; Website | Card choice, and Share / Copy / Open follow it (`withView`). Free or no website = card only.
- "Today's work" sits right under it.
- The thirteen tiles are now `home-shortcuts.tsx`: five main ones + "Add shortcut" (any tool, at most 12, order kept). Rule
  `src/lib/home-tools.ts` with a test; kept on the account in user_metadata.home_tools. Nothing kept = the main five.
- 7 steps finished: "See or change the steps" opens the list again; /poster/setup keeps the list after they are done.
- Set-up bar at 1024-1300px went under the sidebar: `.app-bar` is never wider than the page column (globals.css).

## 26 Dec 2026, 11:30 pm: left menu names; website and card counted apart
- Sidebar: AI Manager and Connections are main items after Customers. A screen that is a main item is lit there only. "Jewellery & tailoring"
  is left out of the sidebar when My Shop is there (still in All tools).
- Groups renamed: WhatsApp & customers, Card & Website, Jewellery & tailoring, Staff & salary (was "Your team", mixed up with the partner
  team), Office & set-up. Tools: Auto-post, AI Training, Automations, Add staff, Manage card & website. "Business" = "Earn"; /poster/settings = "Settings".
- `trackView(username, "card" | "site")` writes which one was opened into card_events.target; older rows are empty. The blue box on Home
  shows each one's own numbers ("since 27 Dec" for the first week) and "Both: N" for the all-time count, which was never split.

## 26 Dec 2026, midnight: the final Home (owner: "sab kuch home par ho bhi aur bheed bhi na lage, top me kya aur uske baad kya")
- Order (`src/app/poster/page.tsx`): 1 blue box, website / card link · 2 Today's work with the reminders · (new owner: the 7 steps) ·
  3 today's poster · 4 shortcuts · 5 next posts · 6 Your set-up · no plan: the plan. Phone = one column in this order; computer = poster and
  next posts on the right. Two columns are `display: contents` on a phone, `order-N` gives the order.
- Blue box: Share, Copy, QR (new, opens in place), Edit; Open is beside the link. A partner's team is its last line with "Join link"
  (the black bar is gone; owner, same night). Nothing for an account that is not a partner.
- Reminders (`home-reminders.tsx`, rule `src/lib/home-remind.ts` with a test): one list for what was six cards — expired logins, dates,
  notifications, logo, old photos, udhaar, low stock. Red first, three lines, then "See all"; red is never hidden.
- Your set-up (`home-connections.tsx` HomeSetup): Connections, website %, 7 steps as lines. The open 7 steps of a new owner stand higher.
- Poster box: Share, then Edit · Post to · More (`PosterCard compact`). The history page keeps the long layout.
- Next posts start from tomorrow (three). Gone from Home: the four big doors (each had a double), the Share Links box (its links are in the
  blue box, "Join link", the round share button and /poster/share), the persona line. Removed files / parts: home-nudges.tsx, PushHome,
  HomeActions, DatesSoon, ShopToday.

## 27 Dec 2026: Set-up on Home; the Me / Settings page put in order (owner: "Set-up Home par bhi ho, chhota sa", "Me ke poore page par proper set-up")
- `src/lib/use-setup.ts` reads where the set-up stands, once for all: the Set-up page (/poster/setup/all), Home and Settings show the same
  "9 of 10". `setup-row.tsx` is the line; it is the first line of Home's set-up box and of the same box on Settings. On Home it reads 1.2 s
  after the rest. What could not be read = no number.
- /poster/more = /poster/settings: every card is now a thin line in one of eight boxes, in this order on a phone: you and your card link ·
  Set-up, Connections, Automations · Plan and credits · Your business · Share and earn · Your work · App and help · Login. Computer: two columns.
- Gone from that page, still elsewhere: the credit packs (on /poster/credits), the three guide links (/poster/guide), "Setup checklist"
  (/poster/setup, linked at the foot of the Set-up page), the black Business card (a line "Earn").
- Plan name there: website package + Growth Plan (`src/lib/site-package.ts`, also used by the sidebar). A paid website read "Free" before.
- The floating "Finish setup" bar is not drawn on Settings: two counts of one thing.

## 27 Dec 2026, night: search, My plan, Credits, and "Me" only about the person
- Find anything (`src/lib/find-anything.ts`, `components/poster/find-anything.tsx`): one search over every tool, setting and page, in Hindi,
  English and spoken words. On a phone: the round button at the top and the line in Shortcuts; on a computer: the top of the sidebar; the All
  tools screen uses it too. A new page = one line in PAGES, or a tool in tool-catalog.ts (67 now).
- Set-up page: missing lines added (logo, name on posters, web address, products, customer list, Automations, plan). They carry no `step`, so
  "9 of 10" did not change. `?go=<key>` opens the page at that line.
- My plan (`app/poster/plan`, rules `lib/my-plan.ts`): four boxes: what you have · credits · plans · payments. `?go=credits` opens at the
  credits. Home has "209 credits · + Add" (`credits-pill.tsx`). Credits page: balance, packs, every entry by month (`lib/credit-ledger.ts`).
- Me (/poster/more = /poster/settings), owner: "Me ka matlab my self": photo, name, username, partner ID, mobile, WhatsApp, email, address ·
  KYC and bank (partner accounts only) · plan, password, language, log out. `lib/me-page.test.mjs` fails if an app screen is put back there.
- Where the rest went: Set-up, Connections, Automations and Help = Home's set-up box; Past posters and All my work = under Home's poster;
  install app and support = Help (/poster/guide); card link and Join link = Home's blue box; Earn = its tab; modules = My Shop; the old
  dashboard = foot of All tools (computer). Sidebar: "Settings" is now "Set-up". The avatar menu says "My profile" and "Help".
- Visits on Home (`lib/visit-window.ts`): on 27 Dec only "4 today"; until 2 Jan "since 27 Dec" from midnight; then "this week". A day skipped in the
  calendar is a calm line with "Change", not a red error.

## 27 Dec 2026, night (2): Create = only making things; AI writer; "CRM"; small corner icons
- Create (`app/poster/create/page.tsx`, list in `lib/create-list.ts` with a test): a box "What do you want to make?" (one line, six beginnings)
  that opens the poster (`/poster/idea?idea=`), the reel (`/poster/reel?about=`) or only a text; then 15 tools in four groups with their
  prices. Gone from there: Card & Website, website edit, AI Training, My products, Connections, Logo and brand, Auto-post (all in Set-up / All tools).
  The logo maker is left out on purpose (owner, 22 Sep 2026). `?door=` addresses open the same screen.
- AI writer (`/poster/write`, `api/poster/write`, `lib/write-text.ts`): caption, WhatsApp message, product, reply to a review, notice, job. Free,
  15 an hour and 40 a day for an account; nothing is saved or sent. 68 tools now.
- "Customers" is called "CRM" in the menus, shortcuts and directions (owner); the sidebar and All tools also say "customers / ग्राहक".
- Computer: the two corner buttons are 32px icons in the page's empty side margin; the name comes out under the mouse.
- Sidebar: one lit item. A tool that is open is lit in its own group, not in the main menu too.

## 27 Dec 2026, night (3): the CRM redesigned, its menu on top; "Me" is the photo at the top corner on a phone
- CRM (`app/poster/crm/page.tsx`), owner: "ye jo menu hai ye top me karo, CRM ko bhi redesign karo". One bar across the top: Today · Customers ·
  Calendar · Reports · Settings. "Dial a number" and "Add customer" stand beside the title.
- Where one is, is in the address (`lib/crm-place.ts`, tested): `?s=customers&lead=<id>&tag=<tag>`, Today's list `&t=due|unread|fresh|…`. An opened
  customer is a history entry, so the phone's own Back closes it and the list is where it was. Old links (`?lead=`, `?tag=order`, `?team=`, `?fbleads=`) work.
- With 56rem of page (a 1280px screen) an open customer stands beside the list; below that it has the whole screen.
- One line for a customer everywhere: `components/crm/lead-line.tsx`. Today shows ONE list at a time; the counts are the buttons; the call order and
  the "who first" points are as before. Customers: daily chips in sight, the rest in groups under Filter; a change reads all open pages again.
- Customer: one card on top, five buttons (six with Bills) and "More"; the last call first; Chat / Activity / Details / Sales as tabs. The chat scrolls only its own box.
- Calendar: the month with arrows, the day beside it. Settings: four boxes of thin lines (`components/crm/settings-parts.tsx`); saving is unchanged.
- Me: the photo at the top right of every page on a phone (on Home at the left with the name) opens /poster/more; the bottom bar has one item fewer
  (`nav.tsx` phoneTabs). No photo yet = initials with a small camera. The menu that opened from the photo is gone (all its lines stand on Me, Home and
  the bottom bar). Me and Settings have a Back row on a phone only. The computer's sidebar is as before.

## 27 Dec 2026, night (4): the AI Manager is a big popup you talk to; its set-up and its work are pages of their own
- Owner: "AI Manager par tap karte hi neeche se popup, poori screen se thoda hi chhota; neeche mic, dabane se wo sune aur jawab de, likha bhi
  aur awaaz mein bhi; setup alag page; website edit bolo aur wo khud na kare to peeche website khol de, popup chhota karke kaam kar paayen".
- Three places (`lib/manager-place.ts`, tested; old `?tab=` and `?ring=` addresses still land right): `/poster/manager` = the talk (a popup, no
  page of its own: opened straight it is Home with the popup over it), `/poster/manager/desk` = Today, Work, People, Money,
  `/poster/manager/setup` = its name, how much it speaks, its number, times, what it looks after (six steps until it is switched on).
- The popup (`components/poster/manager-dock.tsx`, inside: `manager-tell.tsx`): from below on a phone with the page seen in a strip at the top; at the
  right edge on a computer, the page beside it stays usable. Arrow, the strip, a pull down or the phone's Back make it small; the pill at the bottom
  right brings the same talk back, its cross ends it. Any link to /poster/manager opens it over the screen one is on.
- What it does not do itself opens behind it: replies carry `open: true` (`gm-tell-server.ts`, kinds "cannot" and the new "open": "website editor
  kholo"), `underHref()` decides. A screen on which something was typed is never changed like that: only a link is given.
- Voice: `use-mic.ts` (listens until tapped again, a silence sends nothing: owner's rule of 25 Dec), `use-voice-out.ts` + `lib/voice-text.ts` (the
  phone's own voices, free; on by default, "Voice on / off" is remembered; no Hindi voice on the device = written only, and it says so).
  A spoken "haan" never does the work: only the button on the card does. Leaving or making it small stops the voice and the mic.
- The pill on a phone has two halves now: "AI" opens the popup at once, "Help" the small sheet.
- Not tested: a real phone's mic, voice and pull-down; iPhone.

## 27 Dec 2026, morning: business health on Home; the left menu can be put away; stop switch, API number and safer deploy
Owner: "business health score bhi home par hona chahiye, short me, click karne par complete open" and "left menu hide karna ho to kar sake, reopen
karna ho to kar sake, taaki poori screen par CRM achhe se open ho".
- **Health on Home** (`components/poster/health.tsx`): one row in the "Today's work" box (the score in a ring, how many things to improve, See), read
  1.2 s after Home itself and kept 15 minutes; no score = no row. A tap opens all of it: five parts, what pulls it down with a **Fix** link each
  (`pulls[].href` in gm-learn-calc.ts), the score over the days. The desk page draws the same `HealthFull`.
- **Left menu** (`components/poster/side-toggle.tsx`): the button beside the logo hides it, the ☰ at the top left corner brings it back; kept on this
  computer (localStorage `shubhora.side`), set as `html[data-side="0"]` before the page is drawn (app/layout.tsx). Widths are four variables in globals.css
  (--side, --page, --edge, --bar): a page may be 1360px then, the CRM, calendar and website editor 1760px (`data-wide`, desktop-width.tsx).
  Phones have no left menu: unchanged. The staff login has the same button.
- **"Stop all automatic sending"** now also holds the daily payment reminders, the AI Manager's own reminder to a party, and the sending of recurring bills (the bill
  is still made); broadcasts on the API number leave out people who said they are not interested. What a person sends by hand goes.
- **"Who answers" and the official API number** (`lib/api-answer.ts`): one tap sets both numbers; an account with only the API number has the choice too; "AI
  first, then us" works on the API line (the AI steps aside when a person is asked for or it does not know; tag "ai-off"). An order no longer wipes a customer's tags.
- **AI balance** (`lib/ai-health.ts`, watchman): the platform owners are told when Gemini refuses every call (balance empty, key refused).
- **deploy.sh**: the new release is put together in `.next.new` and changes places with the live one at the restart; `npm ci` only when the packages changed;
  when the new release does not answer in two minutes the one before comes back by itself (the bad one stays as `.next.bad`).
- Not tested: a real hand-over on the API number (no customer has one yet), an empty Gemini balance for real, a staff login's menu button.

## 27 Dec 2026 (evening): it remembers the talk, small work without asking, every app's set-up on Home, typed once = filled everywhere
- **The talk is kept** (`lib/mgr-talk.ts`, table `mgr_talk`, migration 0137): the last 20 lines of 30 days go to the AI with each new sentence, in the
  app; on WhatsApp the last 10 messages of 24 hours. A line with a password, PIN, code or card number is never kept. "Forget everything" clears it too.
- **Small work without asking** (`lib/gm-own-calc.ts` mayDo; AI Manager → Setup): reminders and notes, a stock count up to N pieces, a price up to N %,
  work for the team; at most N a day. Every switch is OFF until the owner turns it on. Everything else (money, bills, discounts, supplier orders,
  ads, messages to customers, posts, the website) asks as before. What it did shows on a card with "take back".
- **Set-up box on Home**: AI Training and Lead sources are seen; "More" opens Automations, Integrations and small tiles for the settings of every app.
  They are the lines of `lib/setup-all.ts` (new group "apps"), so a new app's settings are added there once. Deep links: `/poster/crm?s=settings&open=sources`,
  `&open=integrations`, `/poster/website/edit?open=booking`, `/poster/mobile/settings#online-pay`.
- **Typed once** (`lib/account-facts.ts`, `account-facts-calc.ts`): one reader of what the account knows (card links and blocks, business details, default
  profile). Bill and jewellery settings fill their empty boxes from it (the bill settings read fields the card never had, so this had never worked);
  a shop that never saved them prints the number, address and UPI of its PUBLIC card; the CRM quotation has them too. An address, GSTIN or UPI typed first in the bill
  book is kept with the account. A new name, logo or city on "Logo and brand" / "Name and photo" goes to the website and business details where the OLD value
  stood. Never by itself: GST on/off, bill numbers, branches, other profiles, the login number. A whole GSTIN now decides its state code.
- Booking hours offer "Same as my shop's opening hours" when those are plain.
- **Price list for the AI Manager** (`lib/shop-facts.ts`, `shop-facts-calc.ts`): seen on the live account, it said a product's price was "not entered" though it
  stood on the website, because its records held sales and stock only. The website's products and the bill book's items now stand first in the data of `answerOwner`.

## 27 Dec 2026 (night): second security review closed before the launch
- **DEPLOYED** (9fef35c6). **Migration 0141 has RUN on live, 27 Dec 2026** (`0141_owner_guards.sql`; on another database run it AFTER the app of the same commit is live, because `/api/domains` now writes `verified` with the server's
  key). Every signed-in account can write to its tables past the app; now the database itself refuses: the end of the free trial, package note, ID and
  referral code (`profiles`), a domain on somebody else's website or marked as checked by its owner (`card_domains`), a card or product under a foreign
  brand, a customer moved to another account or work hung on another account's customer. A changed password ends the logins of ChatGPT and Claude.
  A later guard of `profiles` must start from the list in THIS file. Looked for on the live data before it: no sign of misuse in customers, domains, products.
- **Google / Facebook login** (`lib/oauth-back.ts`): the browser that pressed Connect goes on as before (cookie `sh_oa`); another browser (the phone app can come
  back in the phone's own browser) sees the Shubhora account's name and answers "Yes, mine" first. So nobody can send an owner a login link and get their profile.
- Wrong logins: 100 in 15 minutes for one address, besides 10 for one name. ChatGPT / Claude: codes go only to their own two login pages; a signed-out
  owner coming from there no longer lands on Home. A rule that looks on the internet counts in the same thirty a day.
- Website languages: product groups, service groups and the city are translated too; one card may ask the AI 12 times a day, 900 lines at a time.
- Known and left: visits can be counted by a script (`card_events` takes them from everybody); 0134b (narrow staff rules) waits for its own test list.

## 27 Dec 2026 (late): the final test signed in, in @Next_Level (the owner allowed it)
- Results are in `docs/FINAL-TEST.md`. Three faults repaired: an accepted quotation makes its sale at the quotation's own total (discount and GST; it took only
  the items' sum) — `createSale(…, agreed)`; after a part's own Save the editor's ↶ no longer lights up for nothing (`refresh()` starts the history afresh and
  keeps what the server has as "saved"); an earlier version brought back also puts "About your business" back in the set-up form (`api/card/versions`).
- **DEPLOYED** (43fafb87), all three seen working on live; the TEST customer, product and bookings are removed, the website and the form are as before.
  In the commit after it, waiting for the next deploy: ↶ is dark after an earlier version is brought back (`load()` starts the history afresh).
- Owner, the same evening ("haan, jod do"): "This month's sales", the per-person lines and the leaderboard of the CRM count the bills of Bills & accounts too
  (`lib/crm-billed.ts`, `soldSince`). A customer who is in both is one sale: one bill stands for one CRM sale, by mobile number, else by name and amount;
  the bill's amount counts and the CRM's person keeps the credit. Returns come off, cancelled bills and estimates never count.
- Left behind on purpose, bills are never deleted: estimate ME/2026-27/3 and the cancelled bill MB/2026-27/2, both for "TEST Claude A".

## 29 Dec 2026 (night, 2): the Long video speaks with the ElevenLabs voices too
The owner wants the launch promo made by the app itself with the paid ElevenLabs voices. `/api/media/explainer` now accepts the six `el-*` keys of `reel-voices.ts` beside the Gemini styles (bridge/media-worker.mjs `ttsLine` already routed them), and the Long video screen lists them first. Nothing else changed.

## 30 Dec 2026: one Set-up, in order, with a start and a finish. LIVE 30 Dec 2026, 02:10 IST (726a396e, with the sticker repair e048e0ad)
Seen live in @Next_Level (look only): 23 of 42 done, 13 parts, next step Google Maps link, no console error. The stickers shown there are the OLD pictures: the owner presses "Make the stickers again (free)" to get the repaired ones; Share / Save as PNG not pressed yet.
Owner: "one place, systematic: what first, what then; the AI Manager should help to fill it; easy to understand; and when everything is
filled in that one place, everything starts." The three lists are one now (docs/SETUP-PLAN.md has the thinking):
- **The registry** `src/lib/setup-all.ts`: 14 headings (12 numbered steps, then "settings you change any time"), every line with why, what to keep at
  hand and minutes. EVERY line that can be done counts. "Set-up complete" only when none is open; with lines put aside "Complete · 3 not now".
  What could not be read is said as such and is never called done. A line for an add-on the account does not have is not shown.
- **The page** `/poster/setup/all`: how far · "Do this now" (the ONE next step, opened) · all parts in order · settings. Address, map link, timings, about
  and UPI are typed right there (`/api/setup/fill` → `setup-fill-server.ts`, the same checks and places as telling the AI Manager; the website follows
  through `setup-fill-client.ts`). "Not now" per line or per heading is kept in `owner_prefs.crm.setupSkip`: every phone and the AI Manager agree.
  At the finish it lists what runs by itself. `/poster/setup` (the old 8 steps) only opens this page.
- **The AI Manager**: "Fill with AI" / "Take me through my set-up" = one step at a time (why, what to keep ready, how to say it), buttons "Tell it now",
  "Done, next step", "Not now". These fixed sentences ask NO AI (`setupSaid` in gm-guide.ts), so they cost nothing. Many details in one breath
  (up to 12 `biz_set`) come as cards with one "Yes, keep all".
- **Home**: an account under 30 days sees the next step as a card (`SetupNow`); older ones have the line in the set-up box. The seven steps of 25 Dec
  (`first-steps.*`, `/api/first-steps`) are removed; its `first_steps` in user_metadata is simply not read any more.
- Tests: setup-all, setup-fill, gm-guide, gm-tell-calc, gm-tell-server. Looked at in Hindi and English at 390 px and 1366 px with a pretend shop.
- Not seen yet: a real new account; the numbers of a real shop (each line's "done" is read from its own record).

## 30 Dec 2026 (02:20): Stickers repaired; why an English brand shows Hindi. BUILT, NOT YET DEPLOYED
Owner (four screenshots, brand language = English): "ye kuch part hindi me kyo hai? WhatsApp sticker bhi sahi nahi ban rahe, share karte hain to format web ban raha hai".
- **Stickers, three faults in the drawing** (src/lib/stickers.ts): (1) the size went by letter count alone, so "Appointment" and "Thank you" ran out of both sides: `fontSize` now also keeps the row inside 336 px (`rowUnits`: Devanagari marks above/below count nothing); (2) the shop's name was drawn at y 446, on the white edge under the bubble (white on white, only the tops showed): now y 412, inside, sized to fit, and `footName` drops "Private Limited / Pvt Ltd / LLP" ("Wellwa Life India"); (3) ready-made lines were Hindi-English for everybody: `fallbackLines(group, count, lang)` has an English set for an English brand.
- **Share / Save of ONE sticker is now a PNG picture** (page.tsx `asPng`, drawn in the browser). A .webp file opens in a browser tab on a computer. The pack (zip) keeps WebP: that is what WhatsApp's sticker tray needs. The grey square in the owner's screenshot is WhatsApp Desktop's own view: the file's corner is see-through (alpha 0, measured).
- A REAL WhatsApp sticker (in the tray) only comes through the pack; one file sent in a chat is a picture. Told the owner.
- Checks: sticker tests 8 of 8, eslint clean, tsc 0; six stickers drawn here and looked at (this PC has no Baloo / Devanagari font, so the Hindi rows showed as boxes HERE; the server has the fonts — look at a Hindi sticker after the deploy).
- **Why Hindi on an English brand, found in code, not repaired:** brand suggestions (`suggestBrand`) and the month plan (`planPrompt`) do write in the brand's language, but only when they are written. "Who are your customers", "Why people pick you", December's plan and its posters were written while the language was Hindi; changing the language rewrites nothing (AI suggest fills only empty boxes). Not built: a "write these again in English" button on the brand screen, and re-planning the posts not yet sent.
- **Set-up must mean "nothing is left to do" (owner, 30 Dec 2026):** the full plan and the inventory of what every tool needs are in docs/SETUP-PLAN.md. NOTHING BUILT. Found on the way: three set-up lists that do not agree, and only 10 of the 40 lines count. The owner decides three points (section 5) before the build.

## 30 Dec 2026 (01:45): a downloaded video is named after its title. LIVE 96d328cf (30 Dec 2026); storage gives the title name, Hindi too; player menu off on the Long video screen (5 of 5 players); Save not pressed
Owner: the v2 promo is fine, but the download was called "explainer-dc489dbe-…-wide". Our Download button already named the file (long-video.mp4, checked on the storage answer); that name came from the PLAYER's own menu, which saves under the storage name. Now: fileNameFrom(title, fallback) in poster-client.ts names downloads after the title or product on Long video, Video from your words, Product/Pro video (video-maker) and Reel, and every player on the video screens has controlsList=nodownload so only our button saves. eslint clean, tsc 0. NOT seen in the browser; a Hindi title as a download name is not tried against the storage.

## 30 Dec 2026 (01:30): Stop is closed once paid work starts, every video tool. LIVE 96d328cf (30 Dec 2026); not tried with a real video being made
Owner, looking at a Long video at shot 24 of 29 with a Stop button: "बीच में अगर वो स्टॉप कर देता है तो उसको क्रेडिट वापस चला जाएगा। इधर तो लॉस हो गया". True: the Long video engine never wrote `spent_credits`, so Stop returned all 30 credits after the voice and every picture were bought. The owner wanted no Stop anywhere; agreed rule (owner said yes): Stop stays until the first paid call, then it is gone.
- **Rule in one place:** `src/lib/media/stop-rule.ts` (`stopLocked`, `stopStuck`, 20 minutes).
- **Server:** `/api/media/jobs` GET adds `locked: true` to a running job whose spend is recorded; DELETE answers 409 for it. A paid job silent for 20 minutes may still be stopped and gets EVERYTHING back (our fault). An EDIT of a finished Long video keeps its old rule (Stop open, edit credits back); the edit refund now subtracts `costOriginal` because `spent_credits` holds the first making's price.
- **Engines:** the spend is recorded before the first paid call, the VOICE included: Long video (`H.markSpent`, handed in by the worker; skipped on edits), Reel (`processJob`), Product/Pro/Video from your words (`processAd`, three voice places). Stock reel already did (file of another session, untouched). Jingle has no Stop.
- **Screens:** Long video, Video from your words, Pro video (/poster/video/pro), Product video (video-maker), Reel: no Stop button when `locked`, a line instead.
- Checks: eslint clean, tsc 0, 223 bridge tests. NOT seen in the browser, NOT tried with a real video. The 20-minute way out rests on engines touching `updated_at` while they work; a ten-minute Long video's final encode was not timed against it.
- **Second promo render (job dc489dbe, 30 credits, same input):** every paragraph's voice and first picture start within 0.02 s; frames at 10.4 / 92.4 / 172.7 s (inside the breath) show no subtitle, at 11.9 and 94.0 s the lit word is the word being spoken. The LAST paragraph is spoken over the ending card with no subtitle (as before). Not listened to. File: work/promo/shubhora-promo-30dec-v2.mp4 (untracked).

## 30 Dec 2026 (00:50): WHY the subtitles never matched the voice in a Long video. LIVE bc3f9f2f (30 Dec 2026), SEEN on a real render (job dc489dbe)
Owner after watching job 67c73ca5: "वॉइस टेक्स्ट अभी भी मैच नहीं हो रहा वॉइस के साथ".
- **Measured, not guessed.** Inside one paragraph the ElevenLabs word times are right (they sit within 0.1 s of the real silences in vo-N.wav, all 13 checked). On the film's clock they were wrong: `paraStart` and the voice (`adelay`) counted a 1.5 s breath (GAP) after every paragraph, but the shot files were joined with no breath. So everything SEEN (pictures, headings, burned subtitles) ran 1.5 s further ahead with each paragraph: at 10.4 s the film already showed "कभी वेबसाइट…" while the voice was still silent; by the last paragraph about 18 s, and the last frame stood frozen for those 18 s. The film's length looked right because the sound was padded to `total`; QC only compares lengths. In the code since the first commit, so every Long video with more than one paragraph had it.
- **Repair** (bridge/explainer-engine.mjs, timeline block): the last shot of each paragraph gets `+ GAPe` seconds before the frames are counted; `paraStart` is then just the sum of frames. Own-voice films have no breath and are unchanged. 223 bridge tests pass. NOT seen on a real render yet: the next render must be checked at a paragraph change (frame during the breath must show no new subtitle).
- **Still open, owner:** "इंग्लिश वर्ड यूज हो रहे हैं वॉइस के अंदर… टैग को इंक्लूड कर रहा है". I cannot listen. What the files say: 408 words timed for 408 written; no stretch of sound that the written words do not explain (every gap over 0.3 s between words is real silence), so a tag read aloud is unlikely. Not ruled out: the digits "80", "1", "2" being read in English, and the text's own English words (बिज़नेस, वेबसाइट, एसईओ…). Asked the owner for the place and the word.
- QC should compare the picture stream's own length with the sound's, not the container's. Not done.

## 30 Dec 2026 (00:05): the promo video from the owner's NEW text is made; two screen faults found on the way, LIVE 208eb5f9
- **The video**: job 67c73ca5 on @Next_Level, Long video, the owner's new 408-word Hindi text (12 paragraphs, all Devanagari), Auto-tag (27 tags, words unchanged), voice **Monika** (the owner changed it from Raju in the same tab, and confirmed), Natural, Inspiring music, subtitles, Wide, Shubhora logo, ending line shubhora.com, no photos. 177 s, 1920x1080, 41.7 MB, 30 credits (29 left), pictures about Rs 91. Copy: work/promo/shubhora-promo-30dec.mp4 (not committed).
- **Proof nothing extra was spoken**: 13 lines "timed by the voice engine" add up to 408 words = the text; no paragraph was recorded again; "heard 13 of 13". QC line: black=0, silent=false, length 176.9/176.9. Frames looked at: 1.5 s title, 24 s, 70 s, 131 s, 166 s ending card (logo on top, shubhora.com). NOT listened to with sound by me. On the ending card the small corner logo is still there beside the big one.
- 15 of 18 pictures passed the check, 5 kept as "best of the rejected"; "[order] review failed for shots 10-19" (bad JSON from the reviewer) happened again, orders used as planned.
- **Fault 1** (owner: "final make dabane par screen kahan aa gayi?"): after Make the page scrolled to its bottom = the OLDEST video. Now to the top, the "being made" banner (Long video and Video from your words). 6b2d0d59.
- **Fault 2**: a logo upload that failed wrote its error under Pictures (shared `photoErr`) and it stayed after a later upload worked. Now `logoErr`, on the Logo tab, cleared on the next try. Why the owner's own upload failed is not known. 6eebe631.
- Two people in one tab: the owner and I were both driving the same Chrome tab; that is how the voice changed. Tell the owner before driving their open tab.

## 29 Dec 2026 (night, 12): Pro video and Brand jingle really made; Jingle + Stickers were closed to everyone. LIVE 23d039d8
Owner said yes to one of each on @Next_Level (119 credits before, 59 after).
- **Pro video works**: job 75a5bb25, Aura Plus, 10 s, Hindi, 50 credits, done in about 3 minutes. Filmed by Veo ("film 0 ok (full)", "veo sound used as the bed"); frames looked at 2.5 s, 5.5 s and 8.8 s: the machine close up, water into a glass, the end card with company name, logo and phone. NOT listened to with sound.
- **Brand jingle works now**: 11.9 s mp3, 10 credits, listed under My jingles. NOT listened to.
- **The fault**: `shopBrand()` in src/lib/shop-brand-server.ts sorted poster_profiles by `updated_at`, a column the table does not have, so the read failed and /api/poster/jingle and /api/poster/stickers answered "Make your business profile first" to EVERY shop since they were built. Now `order=is_default.desc,created_at.asc` like the other eleven reads. Seen live after the deploy: the Jingle screen with AI lines, voices, music; the Stickers screen with ten lines (stickers themselves not made).
- The worker's start line says `kling:no`: that flag is the old Replicate key, not fal.

## 29 Dec 2026 (night, 11): the video tools reviewed, doubles removed. LIVE e5b87ec1 (seen at desktop width: the one Video list, the old address going there, Video from your words opening on the words, the box on Reel and Product video; not at phone width). Owner the same evening: fal has $25 again, so "fal balance EMPTY" below was true only until about 13:36 UTC
Owner: "ये जितने भी ऑप्शन है वो जस्टिफाई है ना… उसमें भी कुछ खोखरापंती है? … कंफ्यूजन बिल्कुल नहीं चाहिए… देखिए सारे काम कर रहे हैं या नहीं".
What the review found (29 Dec, @Next_Level's last ten jobs + the code + the media log):
- **Seen working:** Reel (3 done; 1 failed 25 Dec, the memory fault repaired that day), Product video (2 done), Long video (3 done).
- **Not seen working by me:** Pro video (filmed by Veo on the Gemini key; its Kling spare is on fal, whose balance is EMPTY: "User is locked. Exhausted balance") and Brand jingle. Neither was run: both cost credits and provider money.
- **Hollow:** Presenter (fal only, balance empty, and the lips did not move on 18 Dec). It was still offered inside Video from your words.
- **Doubled:** inside Video from your words, "Long video" = the Long video screen and "Realistic" = Pro video; and there were two lists of videos (/poster/videos with three, /poster/videos/all with four, both different from All tools with six).
- fal empty also means: no Whisper listening for subtitles. With an ElevenLabs voice the word times come from ElevenLabs; with the Gemini spare voice, or the owner's own recording, subtitles fall back to the letter count.
What changed:
- `text-video/page.tsx`: opens straight on the short ad (kind "template"); no kind chooser, no "Change"; one line points to Long video and Pro video. The realistic / presenter / long branches are still in the file but nothing opens them (KINDS comment).
- `/poster/videos` rewritten: one grid of the six from `VIDEO_ABOUT` / `VIDEO_ORDER` + a "pick" line each; `/poster/videos/all` is a `redirect()`.
- `video-about.tsx` words text and `tool-catalog.ts` lines for Video from your words and Long video (1–10 minutes, was "5–10") say the same.
- Raised card shadow on every card of Reel, Product/Pro video, Jingle. They were NOT rebuilt into tabs like the Long video: they already walk Choose, Check, Making, Ready.

## 29 Dec 2026 (night, 10): Gemini as the spare voice everywhere; "what is this video" on every video screen. LIVE b5aeee24 (seen: Pro video, Video from your words, Long video, Jingle; the box on Reel / Product / Pro now stands on every step, that part NOT YET DEPLOYED; the spare voice has not been seen failing over for real)
- **Spare voice** (owner: "11 लैब कनेक्ट नहीं हो पाता या फंड नहीं होता तो जेमिनी कनेक्ट हो जाए… सभी में"): `ttsLine()` in bridge/media-worker.mjs catches an ElevenLabs failure, reads the line with `spareVoice(voice)` (eleven.mjs: Anika→warmf, Raju→warm, Riya→mature, Viraj→clear, Monika→calm, Ranga→deep) and sends every "el-…" line to Gemini for the next ten minutes (`elevenDownUntil`), so one video is not half and half. The Reel gets `ttsLine` with `{ spare: false }` and keeps its own rule (failure thrown, every line read again). This replaces "ElevenLabs only" for the Long video: with the spare voice there are no word timings from the voice engine and no audio tags (tags are stripped), subtitles then come from the listening step or the letter count. The log says `[tts] ElevenLabs failed (…) → Gemini voice "…" for 10 minutes`; the screen does not say it yet.
- **`src/components/poster/video-about.tsx`** — `VIDEO_ABOUT` (reel, product, pro, words, long, jingle): what it is, best for, length and cost (numbers from ad-pricing.ts), plus "The difference" on Product and Pro, and "Compare with the other videos" which opens all six with links. `<VideoAbout kind=… hi=… />` stands at the top of Reel, Product video, Pro video (step 1 only), Video from your words, Long video and Brand jingle.
- Product video vs Pro video, in the box's words: Product = your photo with motion, cheap and fast; Pro = the AI films real scenes, costly and slow, looks like a TV ad.

## 29 Dec 2026 (night, 9): the other video screens get the Long video's options. LIVE b5aeee24
Owner: "जो वीडियो वाले सेक्शन पे ऑप्शंस आपने डाले क्या वो वीडियो बनाने में सारे हैं… नहीं है तो उसके अकॉर्डिंग बनाओ". What each screen had, and what changed:
- **Reel** (`poster/reel`): already had ElevenLabs voices with samples, music, subtitles, logo picker, last page with logo, draft, tracking. Unchanged.
- **Product video / Pro video** (`components/poster/video-maker.tsx`): had only the old Gemini voices. Now the six ElevenLabs voices first (default Anika; the AI's man/woman suggestion picks Raju/Anika), the old ones under "more…". `/api/media/ad` used to turn an "el-…" key into "warm"; it now accepts EL_KEYS.
- **Video from your words** (`poster/text-video`): voices are the six ElevenLabs ones with tap-to-hear ("bright" was never a real voice); music is a tick box + style; subtitles a tick box for the short kinds too (`captions: "off"`); logo: show / use a different one / broken file says so; the draft is kept per login (`textvideo.draft` in DRAFTS); a "being made" banner; raised card. Its "Long video" choice now opens /poster/explainer, so there is ONE long-video screen (the long branch of this file is no longer reachable from the chooser).
- Words box (Long video and Video from your words): says the voice speaks exactly what is written, word for word (owner: "जो लिखोगे वही वॉइस में आएगा ताकि कंफ्यूजन ना हो").
- NOT done on the short videos: voice direction tags, "how it speaks", ending-card line of one's own (they keep the phone/website end card), tabs. Brand jingle is a tune, none of this applies.

## 29 Dec 2026 (night, 8): All tools — twelve headings instead of seven. LIVE (af5b0de4, seen in the browser at desktop width)
Owner, with six screenshots of /poster/tools: "कई सारे टूल्स मिक्स अप हो रखे हैं… जो हेडर है उसी से रिलेटेड टूल्स उसमें होने चाहिए… पहले कौन सा, दूसरा कौन सा".
- `src/lib/tool-catalog.ts` TOOL_GROUPS, same 81 tools, new keys in this order: make (Brand, posters & photos, 9) · video (Videos & sound, 6) · marketing (Marketing & ads, 6) · customers (Customers & CRM, 5) · ai (AI helpers, 6) · bills (Bills & payments, 9) · stock (Stock & purchases, 3) · accounts (Accounts, GST & CA, 6) · site (Card & Website, 9) · trade (For your trade, 7) · team (Staff & salary, 8) · office (Office & set-up, 7).
- What moved: logo tools first in make; videos and the jingle to video; Auto-post, ad, share links, reviews, refer & earn, marketing report to marketing; AI Manager, WhatsApp AI, Phone AI, AI Training, Answers to approve, Live browser to ai; items, expiry, purchases to stock; expenses, reports, GST, e-invoice, books, loan to accounts; repair jobs, tables, courses, events, rentals to trade; staff leaderboard to team; website orders and blog stay in site.
- Inside a heading: what is set up first, then daily use, then lists and reports. A small tool (BIZ_APPS) is placed by its kind with `B("kind")`; a NEW one with no place shows under Office by itself (`REST`) — give it its heading in `PLACED` and the list.
- The sidebar (`nav.tsx`) now opens the heading that holds the open tool, and only then a heading's home screen (Stock and Accounts live under /poster/mobile too, which is Bills' home).
- Everything that reads the groups follows by itself: /poster/tools, the public /all-tools, the AI Manager's tool list and "what is under X".
- Long video draft: now `ownKey("explainer.draft")` (in DRAFTS of lib/local-reset.ts), so another login on the same phone never sees it. The first key `sh-longvideo-draft-v1` is no longer read.
- Tests: tool-catalog, gm-guide, gm-tell-calc, local-reset updated. Still failing in `node --test src/lib/*.test.mjs` and NOT from this work: "what left Create is still in All tools" (/poster/site is not in the catalogue at HEAD either), gm-server quiet hours, live-browser "no key = off" x2, and local-reset names `gm-voice-name` of use-voice-out.ts.

## 29 Dec 2026 (night, 7): Long video page — raised tabs. LIVE (af5b0de4, seen in the browser at desktop width)
Owner after seeing the five-part page: "टैब्स टाइप बनाइए, उभरा हुआ लगे… सिंपल पेज पे कुछ छाप दिया हो, ऐसा लगता है".
- The five parts are tabs now (`TABS`, state `tab`): Words, Voice, Pictures, Sound, Logo. The bar is sunk, the chosen tab is lifted with a shadow; each part is a raised card (`RAISED`) with a numbered gradient badge, a one-line hint and Back / Next. Parts not chosen stay mounted (`hidden`), so nothing typed is lost. A words error opens tab 1, a voice error tab 2. The Make card stays under every tab.
- @Next_Level's own logo file answers 400 (lost in the 18 Dec media loss): the page now shows "No logo" plus "This logo file could not be opened…", and sends no logo. For the Shubhora promo a Shubhora logo has to be uploaded in the Logo tab.
- Seen once, not repeated: a reload of /poster/explainer landed on /poster/videos; the next reload opened the page with the draft. Cause not found.

## 29 Dec 2026 (night, 6): Long video — the voice read our own instructions aloud; page rebuilt in five parts. LIVE (e096d0da, 29 Dec night; page seen live: Auto-tag placed 24 tags in 12 of 12 paragraphs, draft came back after a reload)
The third promo render (ef72995c) had 14 seconds of "English voice" in paragraph 2 and subtitles that drifted. The owner also asked for: tags visible inside the text and optional, music as a tick box, a logo of the owner's choice (a video may be about anything, not only the signed-in business), an ending card (logo on top, one line under it, the last sentence spoken over it), nothing lost on refresh or a dropped connection, and a professional layout after looking at ElevenLabs and one other video app.
- **ROOT CAUSE 1** — `TAG_RE` in bridge/eleven.mjs is global; `hasTags()` used `.test()` on it, which leaves `lastIndex` behind, so the next `matchAll()` started in the middle of the paragraph and missed the first tags. "[thoughtful]" then went into the Devanagari rewrite as an English word. Fix: `tagRe()` gives a fresh pattern to every use; `hasTags` uses a non-global copy. Test: "the tag pattern carries no state".
- **ROOT CAUSE 2** — bridge/tts-script.mjs put its retry note ("Your last answer still contained Latin letters…") AFTER the line, so the model transliterated the note and the voice spoke it. Fix: instructions first, the line last under a marked heading; an answer with far more words than the line, or with the note's own words in it, is refused.
- **Also** — a whole-line rewrite changed "चाहे" to "चाहिए". `nativeLatinRuns()` now rewrites only the Roman runs of a line that is already in its own script; ttsLine uses it for ElevenLabs. The engine counts the words the voice engine reports: more than 1.25× the written words + 4 → the paragraph is recorded again without direction, and the job fails rather than ship a voice that says things nobody wrote.
- **Pictures** — one picture per 10 s at most (was 14), 9 pictures a minute (was 7), a list sentence is cut at its commas for its pictures (splitSentences maxChars 140); planner: a list line shows the FIRST thing its own words name, with an example for each (website, poster, call, bill, stock, restaurant, clinic, salon, jewellery, tailoring), neighbours show different things; a screen may show what KIND of thing it is, never readable words. `firstJson()` reads the first JSON object of the order review (ten orders went unreviewed on a trailing object).
- **Opening title** — 0.66 of the font size per Latin letter (0.55 let the title run edge to edge).
- **Ending card** — `inp.endCard` + `inp.endLine`: the last sentence's shots become a card with the logo large and centred and the line under it (`slide(..., { logoTop: true })`); the old silent logo-only closing card is not added then.
- **Voice** — `inp.voiceMood` expressive / natural / steady = ElevenLabs stability 0.3 / 0.5 / 0.7 (ttsLine's 7th argument). `inp.autoTags === false` now also ignores tags typed in the text. Palette pauses are `[short pause]` / `[long pause]` (what ElevenLabs' own Auto-tag writes).
- **Page** (`src/app/poster/explainer/page.tsx`), five numbered parts: 1 What the video says (title, words box that grows, tags shown coloured INSIDE the text, tick "Direct the voice", buttons Auto-tag / Remove all / Add one by hand); 2 Voice (language, six ElevenLabs voices with samples, how it speaks, own recording); 3 Pictures (own photos optional, the shop's product photos are OFFERED, no longer put in by themselves); 4 Music (tick + style), Subtitles (tick), Shape; 5 Logo and ending (which business, show logo tick, use a different logo, ending card tick + line). Then a one-line summary of what will be made, the cost and Make (disabled while a video is being made). A banner at the top shows the video being made and says it carries on at our end; a second one says "No internet" when the list cannot be fetched. Everything filled in is kept in localStorage (`sh-longvideo-draft-v1`).
- **New route** `POST /api/media/explainer/tags` — Auto-tag for the screen: strips old tags, runs bridge/auto-tags.mjs per paragraph, free.
- Checks: `node --test bridge/*.test.mjs` 223/223, tsc 0 errors, eslint clean. NOT yet seen in a browser or in a render.
- Known, not done: the route accepts only en/hi/hinglish though the screen lists 12 languages; the Text video screen still lists the old voice names.

## 29 Dec 2026 (night, 5): Long video — audio tags are AUTO, and the voice is ElevenLabs only. LIVE (86bd7a5c)
The owner showed ElevenLabs' own "Auto-tag" button ("मैनुअल कैसे लगाऊं, गलत हो जाएगा, ऑटो होना चाहिए") and said the videos must not use the Gemini voices.
- **Auto-tag** — `bridge/auto-tags.mjs autoTag(paragraph)`: Gemini 3.5-flash-lite adds a few tags from `AUTO_TAGS` (thoughtful, short pause, long pause, excited, serious, curious, warm, confident, emotional, sighs, whispers, happy). `acceptTagged` uses the answer only when, with the tags taken out, it is the paragraph word for word, every tag is on the list, and there are not more than about one a sentence; otherwise the paragraph is spoken as typed. The engine runs it per paragraph (`explainer-engine.mjs`, log line "auto-tag: N of M paragraphs directed") when the voice is el-*, `inp.autoTags !== false`, there is no own recording, it is not an edit re-render, and the owner typed no tag by hand.
- **Screen** — under the voices: "Direction for the voice": **Auto — the AI decides** (default) / **I will place them** (the palette of night 4 appears only then). Route passes `autoTags`.
- **ElevenLabs only** — the Long video screen lists only the six ElevenLabs voices (default Raju). The route accepts only el-* keys; an older key (the Text video screen and the AI Manager still send warm/warmf/calm…) becomes Anika for a woman's voice, Raju otherwise. The reel and the ad builder are untouched.
- Checks: `node --test bridge/audio-tags.test.mjs bridge/eleven.test.mjs` 10/10, tsc 0 errors, eslint clean.

## 29 Dec 2026 (night, 4): Long video — ElevenLabs times the words, audio tags, voice samples, people-at-their-job pictures, centred title. LIVE (691f1d07)
The owner watched the second promo render and asked for: no app screenshots, AI pictures that follow the voice, subtitles that follow the voice, the ElevenLabs voices with their "audio tags" (pause, thoughtful, emotional) as a setting on the site, and the opening title centred and on one line. fal.ai was topped up ($25, pay-as-you-go, auto top-up off) for the whisper fallback and the presenter clips.
- **Words on the clock from the voice itself** — `bridge/eleven.mjs` `elevenPcm(…, { withWords: true })` calls `/with-timestamps` and returns `{ pcm, words }` (`wordsFromAlignment` turns the per-character alignment into words, tag characters skipped). `media-worker.mjs ttsLine` writes `<wav>.words.json` beside every ElevenLabs line; `explainer-engine.mjs` moves those times onto the trimmed file's clock (`headSilence` in explainer-beats.mjs measures what trimSilence cut) and saves `vo-N.words.json`, which `transcribeWords` (voice-align.mjs) now reads BEFORE asking for a fal key. So with an el-* voice the subtitles are exact and fal is never called; Gemini voices still go to fal whisper (or the letter-count spread when fal is down).
- **Audio tags** — `src/lib/reel-voices.ts AUDIO_TAGS` (9: two pauses as `<break time="…s" />`, thoughtful, excited, emotional, serious, curious, whispers, sighs). The Long video screen shows them under the voice chips when an ElevenLabs voice is picked; a tap drops the tag at the cursor in the words box. `eleven.mjs TAG_RE / stripTags / hasTags / keepTags`: `keepTags` runs the Devanagari rewrite (`nativeScript`) only on the words between tags, so Gemini never turns "[thoughtful]" into syllables; the engine strips tags from every paragraph before pictures, headings, subtitles and the saved paragraphs, and gives the voice the paragraph as typed; Gemini voices get the stripped text; `ad-pricing.ts explainerMinutes` does not count tags as words. Tests: `bridge/audio-tags.test.mjs` (also checks the screen's palette matches TAG_RE and that ad-pricing carries the same pattern).
- **Hear every voice** — tapping a voice chip on the Long video screen plays `/voices/<key>.mp3` (Volume2 / Square icon). The fourth Gemini chip was "bright", a key no engine knows (the route silently fell back to Warm): it is now Clear (Puck), which has a sample.
- **Picture planner** (`bridge/shotlist.mjs buildPrompt`): a line that names a kind of worker (designer, accountant, receptionist, CA, staff…) shows THAT person absorbed in that work with the trade's tools in frame, frame person/hands — never "object" (the second render drew a receipt printer for "designer, accountant, receptionist"). A line that promises the software does the work shows the result in the owner's world, not an abstract screen.
- **Opening title** (`explainer-engine.mjs slide`): on a card with no photo the heading is centred (text-anchor middle, the accent rule centred too) and shrinks step by step (to 70% of its size at most) until it fits one line, so "Shubhora — 80+ tools, 1 AI Manager" no longer breaks after "1 AI".
- Checks: `node --test bridge/audio-tags.test.mjs bridge/eleven.test.mjs` 8/8, `node --check` on the six bridge files, `npx tsc --noEmit -p .` 0 errors, eslint clean on the three TS files.
- Next (owner's plan): the owner updates the script text, then ONE render with an el-* voice and no screenshots (≈30 credits + ≈₹60 of AI pictures); every mistake of the making goes into docs/FINAL-TEST.md.

## 29 Dec 2026 (night, 3): first Long video of the launch promo — two faults found and fixed
The owner's 3-minute Hindi script was rendered as a Long video in @Next_Level (job 6e721c4c, 139 s, 40.6 MB, voice el-raju, 11 app screenshots uploaded). Two faults, both in `bridge/explainer-engine.mjs`:
- Subtitles showed every second word twice ("पोस्टर पोस्टर रील रील लिए"): when the voice cannot be listened to, words are spread by letter count in pairs, and the cue text took `c.words[0]` for both words of a pair. Now `c.words[c.hi]`.
- Of 11 uploaded photos only 1 was shown: the planner alone decided where a "photo" line goes. Now uploaded photos are given lines — one per photo, up to 60% of the lines, spread evenly, never a "text" line — before pictures are ordered. Photos run in upload order.
Why the voice could not be listened to: fal answered 403 "Exhausted balance" for all 8 paragraphs ("heard 0 of 8") — the owner's fal account needs a top-up; until then subtitles are spread by letter count, not by the spoken word.
