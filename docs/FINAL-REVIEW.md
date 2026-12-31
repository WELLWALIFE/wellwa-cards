# Final review before launch (30 Dec 2026)

Owner: "final review: test everything with dummy data, review every page, what to remove, what to add, how to make it easier."

How it was done: 284 pages counted (167 in the owner's app). Five readers read the code by area; a live walk with dummy data was
done in @Next_Level (item, bill, part payment, payment, collect, cancel, expense, remove). Paths are under `src/`.
**Checked by me** = I saw it live or opened the line myself. The rest is a reader's finding from the code, not yet checked.

Nothing here is built. The owner picks; then one build, one deploy.

## What the live walk showed (checked by me)

- Item added, bill MB/2026-27/7 made: total ₹4,800, GST inside ₹732.20, received ₹3,000, udhaar ₹1,800: all right.
- ₹800 taken later: udhaar became ₹1,000. Cancel with a reason: stock went back from 10 to 12.
- Expense saved and removed (the remove asks first).
- On a computer, Tab from "Customer name" does not go to "Mobile": the small "?" buttons take the key first. Slow for counter billing.
- A saved bill has no "Change": only Cancel and Return.
- "Collect today" said "1 more owe (not due today)": wrong English, and no way to see who that one is.
- The first-open card says "1. Customer's name and mobile" but the screen starts with the item search.
- Left in the account: the item "TEST Mixer grinder" (items cannot be deleted, only switched off) and the cancelled bill no. 7.

## A. Broken or risky: repair before launch

1. **Quantity is a whole number and an item has no unit** (kg, metre, litre, dozen). `lib/mobile.ts:394`. 0.5 kg or 2.5 m cannot be
   billed: kirana, cloth, hardware, sweets are shut out. *Checked by me.*
2. **A line typed by hand is always 18% GST, no HSN.** `app/poster/mobile/bill/page.tsx:335`. Wrong tax for 5% / 12% goods. *Checked.*
3. **A lead cannot be deleted or archived.** `app/api/crm/lead/route.ts` has only add and change. The set-up's own "Test lead (delete
   me)" cannot be deleted. *Checked.*
4. **Messages to many people on one tap, no "are you sure":** CRM bulk send (up to 200), "Remind everyone" on udhaar
   (`mobile/bills/page.tsx:90`, *checked*), "Ask everyone now" to staff, "AI calls this customer", Converted from the customer screen.
5. **The Idea poster page sends a signed-out user to `/poster/login`, which does not exist.** `app/poster/idea/page.tsx:37`. *Checked.*
6. **Library opens the wrong maker** for product / pro / words videos (all go to Reel). `app/api/poster/library/route.ts:29`. *Checked.*
7. **Logo maker takes 2 credits from the second set with no price shown.** `app/api/poster/brand-kit/route.ts:152`. *Checked.*
8. **Paid actions that can skip the confirm:** Idea poster when the balance has not loaded; long-video remake.
9. **"Should be in drawer" is wrong** when a supplier is paid in cash, and there is no opening cash.
10. **A saved purchase cannot be corrected or cancelled.** Wrong stock and supplier dues stay.
11. **Jewellery:** a repair marked Delivered loses its unpaid balance; no undo for a wrong girvi payment or scheme instalment;
    "Other charges" has no box; a long bill is lost on Back.
12. **Set-up's two SEO lines open the wrong page**, and "Get Premium" on the SEO page is a dead end.
13. **Own domain has three screens with three different rules** (free / Growth / not-free).
14. **Changing the website link kills the old one at once**, no confirm, no redirect: printed QR codes break.
15. **A 13th work photo is dropped but shown as added.** `app/poster/photos/page.tsx:91`. *Checked.*
16. **Words for developers shown to shop owners:** "migration 0106" (`manager/desk/page.tsx:135`, *checked*), "No music files on
    this machine", "(by the worker)".
17. **English only** in a Hindi app: "Could not load / No internet" on ~45 pages, the Add lead and Import sheets, the long video and
    words video screens, the lock screen "Unlock", editor confirms, the link the WhatsApp bot sends, payment modes in jewellery.
18. **Welcome mail says the website is free**; it is a free preview, then paid.

## B. Missing for real work: add

Bills and money
1. Units and part quantities (A1). 2. "Change" on a saved bill (even as cancel + reopen filled). 3. Cash + UPI on one bill.
4. Bill date (yesterday's paper bill). 5. Discount in %. 6. Khaata by name, a list of everyone who owes, "take payment" there, udhaar
without a mobile. 7. Day close: opening cash, counted cash, cash to bank. 8. Reports by customer, by supplier, by payment mode;
Excel; one-tap backup. 9. Second price (wholesale) and "rate + GST". 10. Return and give another item in one step.
11. Stock correction with a reason; delete an item never used.

Customers and team
12. Delete / archive a lead, also many at once. 13. Add lead with follow-up date, source and "give to" in the same sheet.
14. Import from .xlsx with column matching and undo. 15. Before a broadcast: how many get it, how many are skipped, a test to myself.
16. GST invoice of the plan inside the app. 17. Download my data before deleting the account.
18. One report of the month: sale, money in, leads, staff (today it is marketing only).

New user and website
19. Password reset by mobile for an account without e-mail. 20. Delete / replace a website photo; uploads go live at once.
21. Say on the Set-up line that an own domain needs Growth.

Making and posting
22. Post or schedule an idea / offer / festival poster (today only the daily poster can be posted). 23. A door for "Review replies"
and "Google profile" (now tabs 4 and 5 inside Auto-post). 24. Delete for idea posts, photos, jingles, library. 25. Show "you need N
more credits" before the button, not after.

Trades
26. Jeweller: stock-take by tag, old-gold purchase, customer's own gold on an order, customer lookup by mobile, girvi interest per
loan, scheme by weight, stock value and profit reports. 27. Tailor / repair: trial date, urgent, payment mode on the advance,
karigar piece-rate wages, day report, GST bill from a job card, a start for trades other than tailoring.

## C. Remove or merge

1. **Who owes: five places** (home tile, Collect, Khaata, Books dues, Books ledger) → one "Udhaar" page.
2. **Staff: four lists** (Staff logins, AI Manager people, the old CRM join code, More tools staff; a fifth in tailor orders) → one.
3. **Attendance / leave / salary twice** (AI Manager desk and More tools).
4. **Finished videos: five lists** → one "My videos" with delete and post. **History and Library** show the same posters → one.
5. **Video makers:** words-video overlaps the Reel's "I will write"; `video/pro` is a third product-video maker → one "Video" door
   with a clear choice.
6. **Reports: three plus a leaderboard** → one "Reports" door. Two report pages inside Bills both carry the CA files.
7. **Teaching the bot: four places.** **Follow-up settings: two.** **Expenses: two.** **Supplier payment: three.** **PO: two.**
8. **Two SEO pages, three own-domain screens** → one each.
9. **Old pages to delete:** `/poster/card` hub and `/poster/card/looks`, eleven old screens under `/poster/d/*` (only `editor` is
   used), doors `/poster/website`, `/poster/site/next`, `/poster/reel/pro`, `/poster/videos/all`, the dead tab and old inbox in
   `/poster/leads`, the `/poster/biz` index nothing links to.
10. **Wrong place:** Loan readiness in Bills; Phone AI (asks for Twilio keys) in the shop's tool list; Boost inside Auto-post beside
    the Ads tool; the Logo maker (left out of Create as "not good enough" but shown in All tools); partner "Left / Right team" words
    on every shop's Share page; phone-shop words (IMEI) in a general shop.
11. **"Earn" and "Business"** are mixed names for the partner office.

## D. Easier

1. **Bills home: 14 equal tiles → four groups**: Sell, Money, Stock, Reports and CA.
2. **Bill screen:** payment and total right under the items; GSTIN, state, due date, note under "More"; mobile asked once; Tab key
   goes box to box.
3. **Item form: 14 boxes → 4** (name, price, stock, unit), the rest under "More". Import boxes under one button.
4. **Jewellery bill line: 11 boxes → 5**, the rest under "More"; column names in Settings.
5. **Website editor: about 20 parts → hide Sections, Pages and on/off under "Advanced"** for a first-time user.
6. **Sign-up:** language asked once; one "Start" button on Welcome; "Mobile number" first on login, not "Username".
7. **One confirm sheet everywhere** (the browser's own box is still used for ads and in a few lists).
8. **One name per thing** (Long video 5–10 or 1–10 minutes; "Ads Boost" or "Run an ad"; "Brand Kit" or "Logo maker").
9. **After any maker finishes: the same three buttons**: Post now, Share on WhatsApp, Save.
10. **Empty screens say what to tap first** (CRM, Collect, jewellery lists say only "Nothing here").
11. **Books:** for the shopkeeper only cash, bank and dues; the rest in the CA's view.

## Not looked at

Phone width and the Play Store app; printing; real WhatsApp sends; real payment; the Admin's 33 pages; the public website's pages;
Hindi wording itself; the partner office's inner pages; most API routes. The readers read the biggest files (website editor,
onboard, card build) by structure, not line by line.

## Repaired, first batch (30 Dec 2026, not deployed yet)

From part A: 2 (a hand-typed bill line takes its own GST rate: 0, 5, 12, 18, 28), 3 (delete a customer from the CRM: owner or
manager, the number is not blocked; `DELETE /api/crm/lead?id=`), 4 (a confirm before: CRM message to many, many moved to
Converted or Lost, "Remind everyone" on udhaar, "Ask everyone now" to staff, Converted from the customer's screen), 5 (Idea page
door), 6 (Library opens the maker each video came from), 7 (Logo maker says the price and asks; `GET /api/poster/brand-kit`),
8 (Idea poster confirm cannot be skipped any more; the long-video remake is still open), 12 (the two Set-up lines open
`/poster/site/seo`; the dead "Get Premium" is still open), 15 (the 13th photo says it was not added), 16 (developer words),
18 (welcome mail). Also the wrong English on Collect.

Still open from part A: 1 (units and part quantities: needs a database column), 8 (long-video remake), 9, 10, 11, 12 (Get
Premium), 13, 14, 17 (English-only screens). "AI calls this customer" was left as it is: the sheet already asks for the purpose.

## Repaired, second batch (30 Dec 2026, not deployed yet)

- 8: the long-video remake asks before it spends. 12: "Get Premium" on the SEO page opens `/poster/site/advanced`.
- 10: a purchase typed wrong can be cancelled (`PATCH /api/mobile/purchases { action: "cancel_received" }`): its stock goes out
  again, IMEI pieces still in stock are removed, a purchase whose IMEI pieces are sold is refused. Not seen live. Known gap: a
  batch that was merged into an older batch of the same number is not reduced (only the item's whole count is).
- 11 (jewellery): a repair handed over with money left asks first and its balance can be taken afterwards; girvi asks before the
  pieces go back, before a notice, before a loan is given; a box for "Other charges" on the bill line; removing a purity or an
  item type asks first. Still open: undo of a wrong girvi payment or scheme instalment, the leave warning on a long bill.
- 14: changing the website link asks first and names what breaks. No redirect from the old link (needs a table of old names).
- 17: "Could not load / No internet" speak Hindi on 52 screens (`lib/say.ts`: `noLoad()`, `noNet()`); the lock screen's button and
  reason too. Still English: the long-video and words-video screens, the Add lead and Import sheets, the editor's confirms, the
  link the WhatsApp bot sends, payment mode names in jewellery.

Left for a build of their own:
- 1, units and part quantities (kg, metre, litre): stock counts are whole numbers in four tables and three database functions, and
  271 lines in 35 files work with the quantity (bills, returns, batches, stock value, GST files). It needs a design the owner agrees
  to and a day of careful work with tests; it was not squeezed in.
- 9, the cash drawer: a supplier payment keeps no "cash or bank", and there is no opening cash. Both need a new column; to go with
  the units migration.
- 13, own domain: three screens, three rules. Which plan gets an own domain is the owner's decision (the server now lets every
  paid plan connect one; two screens say Growth only; the card page shows the box to everybody).

## Added, first batch of part B (30 Dec 2026, not deployed yet)

- B3: two ways of paying on one bill ("Two ways / udhaar": Cash + UPI; fully paid needs no mobile).
- B4: bill date, up to 60 days back (`bill_day`; the bill number is still the next one; the money is counted on that day).
- B5: bill discount in rupees or percent (the ₹ / % button).
- B2: "Change" on a saved sale bill: it is cancelled and a new bill opens with the same customer and lines (`lib/mobile-again.ts`).
  Money received on the old bill has to be entered again; a bill with returned items or in a filed GST month is refused as before.
- B6 (part): the khaata page lists everyone who owes, with name search; tap opens the account. Still missing: taking a payment
  on the account itself, udhaar without a mobile.
- B13 (part): "Add customer" has a call-back date and speaks Hindi. Source and "give to" are still set after saving.

None of this was seen live. The three e-way bill tests in `einvoice-server.test.mjs` fail since 30 Dec: their dates are fixed
to 29 and 30 Dec 2026 in the test itself. Not caused by this work; the test needs dates that move.

## Added, second batch of part B (31 Dec 2026, not deployed yet)

- B6: "Take payment" on the khaata page. The money goes on the customer's open bills, the oldest first, one payment per bill.
  Udhaar without a mobile is still not possible.
- B8 (part): Reports has "Who bought most" (customer by customer, with what is still to come) and a customer-wise file.
  Purchases has "Bought from each supplier". Money by payment way was there already. One-tap backup is not built.
- B13: "Add customer" also has "Give to" when the shop has a team. Source is still fixed.
- The three e-way bill tests: the clock of `einvoice-server.test.mjs` now stands on 29 Dec 2026, the day its answers carry.

Left out on purpose: delete in the library (it removes stored files; after the media loss of 18 Dec it needs its own careful build),
stock correction with a reason (needs a new column).

## Added, third batch of part B (31 Dec 2026, not deployed yet)

- B23: two doors in All tools, under Marketing: "Review replies" (`/poster/social?tab=reviews`) and "Google profile"
  (`/poster/social?tab=google`). The tool count goes from 81 to 83.
- B10 (part): a return bill has "Give another item (new bill, same customer)". It is two bills, not one step.
- B15 was there already since the first repairs: the bulk send asks with the number of customers. A test to myself is not built.

## Added, fourth batch of part B (31 Dec 2026, not deployed yet)

- B14 (part): the CRM import box takes an Excel file (.xlsx, .xls). `api/crm/lead/file` reads it with `lib/sheet-read.ts` and
  gives the rows back to the box (`lib/lead-file.ts`); nothing is saved until Import. Column matching by hand and undo are not built.
- B18 (part): the month report (`/poster/report`, and its WhatsApp text) shows sale and money received on the bills of those days.
  Staff figures are not in it.

## Units and part quantities (A1 / B1), built 31 Dec 2026, not deployed, migration 0158 not run

- `supabase/migrations/0158_units.sql`: `ms_items.unit` (a government unit code, '' = pieces); the counts of `ms_items`,
  `ms_store_qty`, `ms_batches` become numeric(14,3); the three "add to the count" functions take numeric.
- `lib/mobile.ts`: `ITEM_UNITS`, `isLoose` (KGS, GMS, LTR, MTR, SQF, SQM, QTL, TON), `qtyFor`, `q3`, `qtyText`. A bill line and a
  purchase line carry `unit` only when the item has one. A line amount is rounded to whole paise.
- The server takes the unit from the item, never from what was sent (`trueLines`, purchases, transfer, adjust, stock-take).
- Without the migration nothing changes: `unitReady()` probes the column, and every item stays in pieces.
- Screens: item form "Sold by", new bill, purchase, return, stock-take, transfer, receipt ("1.5 kg"), GST files (unit of the line).
- Not done: an item that keeps batches cannot be sold in parts; a free-typed line is whole; repair parts, website orders and the
  AI Manager's bills are whole; the CSV import of items has no unit column. Nothing of it was seen live.
- Tests: `lib/mobile-units.test.mjs`.

## Day close, the cash drawer (A9 / B7), built 31 Dec 2026, not deployed, migration 0159 not run

- `supabase/migrations/0159_day_close.sql`: table `ms_day_close` (one row for a shop's day) and `ms_purchases.pays`
  ([{ day, paise, mode }]: how a supplier was paid).
- `lib/day-close.ts` (maths, tested in `day-close.test.mjs`), `lib/day-close-server.ts` (`closeReady`, `dayFacts`),
  `app/api/mobile/close/route.ts`, screen `/poster/mobile/close` ("Day close", in All tools under Accounts, 84 tools).
- Should be in the drawer = morning cash + cash in - cash expenses - cash to suppliers - cash put in the bank. The morning cash
  comes from the last closed day. A day can be closed or corrected up to 7 days back. Needs the "reports" right.
- Purchase screen: "Paid by" (cash, UPI, bank, card) when a supplier is paid, at the purchase and later. A payment voucher
  to a supplier already had its mode and is counted too.
- Without the migration: the page says it is being switched on, and purchases save as before (no mode kept).
- Not done: one drawer for the whole shop (a login tied to a branch cannot close); cash put in the bank is not written in
  the CA books as an entry; supplier payments noted before the migration have no mode and count for nothing; the old
  "Should be in drawer" tile on Expenses is unchanged (it links to Day close). Nothing of it was seen live.

## The rest of part B in one batch (31 Dec 2026): migrations 0160 + 0161
Built together, one deploy. Not built is listed at the end.
- **Shop (B6, B9, B11, migration 0160):** a wholesale price on an item (`ms_items.price2_paise`) and a "Wholesale rates" tick on the new bill;
  a reason with every corrected count, kept in `ms_stock_log` and listed under the count box; delete an item that was never used
  (`DELETE /api/mobile/items`; an item on a bill, purchase, paper, transfer or with IMEIs stays); udhaar with only a name, listed on the khaata
  page under "Udhaar without a mobile number". Ready probe `moreReady()`.
- **Download my data (B17):** four Excel files (customers, bills, items, expenses) on the delete-account page; `GET /api/account/export`, owner only.
- **CRM (B12 to B15):** delete many leads (`POST /api/crm/lead/delete`, 200 a call), where a lead came from when added by hand, Excel import
  with column choosing and "Undo this import" (two hours), a count before a message to many and "Send a test to myself first", team lines in the month report.
- **Job cards (B27, migration 0161):** tailor: urgent, trial date, how the advance was paid, a day report (`/poster/orders/report`), wages by the
  piece per karigar. Repair: urgent, "Bank" as a mode, the customer's GSTIN on the delivery bill.
- **Jeweller (B26, A11):** old customer shown by mobile on bill and order, stock value and profit cards on Reports, undo of the last girvi payment or
  scheme instalment (owner, same day, with a reason), interest figures per loan, stock-take by tag (`/poster/jewellery/stock/take`, changes no stock),
  the customer's own gold on an order. No migration.
- **Others:** "You need N more credits" before the tap on idea, jingle, photoshoot and reel (B25); "Money by payment mode" on the shop's Reports (B8).
  Website photos (B20) already had Replace and Remove.
- **Not built, on purpose:** GST invoice of the plan (16: numbering is the CA's and owner's call), password reset by mobile (19: needs OTP sending),
  own-domain line (21: owner's rule awaited), posting or scheduling offer and festival posters (22), delete in library and history (24), one-tap backup,
  "rate + GST", old-gold purchase voucher, scheme by weight, GST bill from a tailor job, day report and wages for repair, bulk send above 200.

## Part C, merge and remove (31 Dec 2026): the owner said yes to all eleven. No table, API route or stored file was removed; old addresses redirect.
- **C1 Udhaar:** one page `/poster/mobile/ledger` ("Udhaar"), menu on top: Ask today (the Collect screen), Everyone who owes, Bill by bill.
  `/poster/mobile/collect` redirects there. Books ledger stays (double entry, a different thing), with a link.
- **C2 Staff:** `/poster/staff` is the one place to add a person (`?add=work|orders|crm`). The other lists are different tables (login, AI Manager
  person, HR record, karigar): none merged; their add-forms became a link where nothing is lost. The old CRM join code is still used: kept.
- **C3 Attendance, leave, salary:** the AI Manager desk is the one place. More tools leave / salary / roster stay (leave link, PF slip, roster) with a pointer line.
- **C4 Videos and posters:** new `/poster/videos/mine` (My videos: play, share, save; no delete, no posting). `/poster/history` redirects to
  `/poster/library?tab=poster` (a staff login still gets the old list). The makers keep their own working lists, each with a link.
- **C5 Video door:** `/poster/videos` asks six plain questions. `/poster/text-video` and `/poster/video/pro` left the door and the menus; their URLs work.
  Gap: own words of 30 to 60 seconds are only on the old URL.
- **C6 Reports:** one short menu on top of the four report pages; the CA and Tally files are only in Books now (a login with "reports" but not "cost" lost them).
- **C7:** bot teaching in `/poster/ai` (`/poster/learn` redirects). Follow-up settings are two engines: not merged, each points to the other.
  PO was already one. Expenses and supplier payment: kept (each form has what the others lack), one link added.
- **C8:** SEO in `/poster/site/seo` (`/poster/seo` redirects); own domain in `/poster/site/link`. That page's own "Growth only" line went: the server
  rule (any paid plan) decides as before. The owner's plan rule is still open.
- **C9:** `/poster/card/looks`, ten old `/poster/d/*` screens, `/poster/biz` index, the old inbox and dead tab of `/poster/leads` now redirect.
  `/poster/card` hub KEPT: still linked and holds three things found nowhere else.
- **C10:** logo maker out of All tools; the small Boost inside Auto-post is a link to Ads; Left / Right words on Share only for a partner;
  the IMEI line on labels only in a phone shop. Loan readiness and Phone AI were already moved.
- **C11:** the phone app's tab says "Earn" like everywhere else.
- **Left for later:** second copies inside `components/editor/card-editor.tsx` (bot, own address, Google panel), `TeamSheet` add-agent box in the CRM,
  `CrmInbox` without a caller, trade reports behind the Reports door, raising the 60-video limit of the library route.

## Part D, easier (31 Dec 2026): all eleven. Nothing removed; rarely used boxes are one tap behind.
- **D1 Bills home:** four headings (Sell, Money, Stock, Reports and CA), same tiles and rights.
- **D2 Bill screen:** items, payment, total, customer, then "More" (GSTIN, state, bill date, due date, note; opens by itself when one is filled), then Save.
  Tab skips the − / + steppers and the "?" tips (`components/field-tip.tsx`). Customer boxes now come AFTER the total.
- **D3 Item form:** name, price, count, unit first; thirteen boxes under "More" (open for a phone or when one is filled). CSV and website products under "Bring in items".
- **D4 Jewellery bill line:** Purity, Rate, Gross wt, Wastage, Making first; seven under "More". Column names in Settings NOT built (`cleanJwSetup` drops unknown keys).
- **D5 Website editor:** the ten names, then one closed "Advanced" (Sections, Pages). Two unsaved-change asks in the editor are still the browser's box.
- **D6:** the AI Manager talk (`/poster/hello`) no longer asks the language again; Welcome has one Start button; login's first box is "Mobile number".
- **D7:** about ninety browser confirms and alerts are the app's sheet now (shop, jewellery, orders, CRM, ads, admin, old dashboard). Left: 15 admin `prompt()` boxes
  that ask for text, the two editor asks above. Admin alerts became toasts (they go away by themselves).
- **D8:** ads tool = "Run an ad" (the menu's name), AI logo page = "Logo and tagline maker", long video = 1 to 10 minutes everywhere.
- **D9:** `components/poster/done-buttons.tsx`: Post now, Share on WhatsApp, Save after reel, product video, poster, long video, words video. No "Post now" on jingle,
  photoshoot, idea post, calendar poster (no way to post those today). On the poster card the Facebook / Instagram buttons are one tap behind "Post now".
- **D10:** empty lists say what to tap: CRM customers, sales tab, biz lists, WhatsApp templates, six jewellery screens, items, repairs.
- **D11 Books:** Overview, Bank, Dues; the rest behind "For your CA" (open for a CA login).
