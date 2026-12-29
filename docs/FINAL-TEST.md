# Final test of the whole app: the list

Written 26 Dec 2026 for the session that runs the test (owner: "ab final testing baaki hai", "haan, list banao").
Live code when written: 7f16b2aa (deploy 58), migrations to 0131. Read docs/HANDOFF.md and CLAUDE.md first.

Main run: Claude Opus 5.6. A second, fresh look at parts 1 to 3 only: Claude Fable 5.2 (it costs double; give it the code and this list, not
the first run's conclusions).

## How to work
- One part at a time, in this order. Parts 1 to 3 come first because a mistake there costs money or shows somebody's data.
- Write each result in the table at the end: PASS / FAIL / NOT TESTED, with what was seen. "The code looks right" is NOT TESTED.
- Do not stop to repair small faults. Collect them, show the owner ONE list (worst first), repair all, then ask for ONE deploy.
  Exception: money, login or data leaks. Tell the owner at once.
- Every screen at phone width (390) and computer width, in Hindi and in English. Customers use phones, so the phone counts first.
- Before the browser: `npx tsc --noEmit -p .`, eslint, all `*.test.mjs` files, `npm run bench:cards`, `npm run check:trades` (in WSL).

## Never during the test
- No real message, call or mail to anybody but the owner's test phone 8708275430. No post on a real page, no ad, no review.
- No spending: no payment, credits, ads or paid AI video without the owner's yes for that one thing. AI text and posters cost a little too:
  use what is already made, and tell the owner the count first.
- Never open or save the accounts of Pratik, Rajwal, Akhilesh or @SunitaSharma. `metareview` belongs to Meta's reviewer: leave it empty, keep its password.
- Customer care's AI (7410995599) and every sending switch stay as they are. No API for 7410995599.
- The Meta app "Shubhora" (1721735265593905) is in review: only look. No new account on the live site without the owner.
- The owner types every password, code, card number and token. `.env.local` is never read.

## Needed from the owner before the start
1. Two test accounts, signed in by the owner: A = @JS_Yadav, B = @TusharYadav395 (ask whether both are still right for this).
2. One phone with the Play Store app, for part 11.
3. Later, for part 2: yes or no to one real small payment, and who gets it.

## 1. Login and accounts
- [ ] Sign up from zero on a phone to the first Home screen: how many minutes, where does a new person get stuck? (owner's own hands)
- [ ] Wrong password, forgot password, reset link used twice, logout, login on two devices.
- [ ] A staff login sees only what was ticked: open a forbidden screen by its address, and call its API.
- [ ] A removed staff member is out at once. Admin screens and `/api/admin/*` refuse a normal account and a signed-out visitor.
- [ ] Many wrong logins in a row are slowed down.

## 2. Money
- [ ] Prices agree everywhere: /pricing, the plan screens, the payment window, terms, reminders (src/lib/billing.ts is the source).
- [ ] The server sets the amount: a changed price, plan or product in the request is refused (`api/billing/*`, `api/poster/pay/*`).
- [ ] One payment confirmed twice (verify + webhook, or the webhook twice) gives the plan or credits only once. A false signature gives nothing.
- [ ] A failed or closed payment gives nothing and leaves a way to try again.
- [ ] End of plan: website 12 months, Growth monthly; what stops, what stays, what the reminder says. Renewal adds to the days left.
- [ ] A free or ended account cannot use paid tools by address or API. Credits: taken once, given back when a job fails, never below zero.
- [ ] A business's own Razorpay on a bill: the money goes to that business, the bill turns paid once.
- [ ] Partner and franchise income: one test sale by hand on paper against the screen.
- [ ] One real small payment and one real renewal (never seen until now): only with the owner's yes.

## 3. One customer's data never reaches another
- [ ] Signed in as B, ask for A's things by id: customers, chats, bills, khaata, products, papers, staff records, videos, WhatsApp account.
- [ ] The same directly on Supabase with the public key and B's login: read, write, delete, on every table.
- [ ] Public links (`q/ mb/ mr/ jb/ jo/ js/ pay/ watch/ preview/ f/`): can the next id be guessed? Does it show more than it must?
- [ ] Uploads: wrong type, very large, a file with a script; signed links of private papers end after their time.
- [ ] Text with HTML or script in names, reviews, blog and card data is shown as text. Every fault in docs/REVIEW-2026-09-28.md is really closed (script in a card colour, login limits passed with a made-up address, paid AI called by scripts).
- [ ] Webhooks (Meta, Razorpay, CRM hook) refuse an unsigned request; `/api/cron/*` and the bridge refuse a call without the key.

## 4. Website and card
- [ ] Make a website from zero for three trades (shop, clinic, coaching), from sign-up answers to the live page.
- [ ] Editor, signed in, WITH Save: header, menu, banner, products, reviews, section headings, footer; reload and look at the live page. Phone width too.
- [ ] Undo and older versions bring the old page back. An option never touched changes nothing on the live page.
- [ ] Every page: call, WhatsApp, map, enquiry form, booking, cart, order. An enquiry and an order arrive in Customers with the owner's push.
- [ ] Languages, page speed, Google title and picture, sitemap, own domain, custom address, print kit, QR.
- [ ] Every site in the sitemap opens, with no error in the console (view only).

## 5. Customers (CRM)
- [ ] Add, import, find, tag, stage, note, task, call result, assign to staff, merge doubles, block, delete.
- [ ] Chat: send, receive, photo, quick reply, the AI's suggestion. The corner buttons step aside while writing.
- [ ] Follow-up messages: stop when the customer answers, never at night, never after "stop". Test phone only.
- [ ] Today, calendar, reports: count ten records by hand against the numbers.

## 6. WhatsApp
- [ ] QR link: scan, unlink, link again; after a server restart it returns by itself.
- [ ] AI reply: prices only from the business's own data, "I want a person", another language, a voice note, a photo, rude words, silence at night.
- [ ] Official API (test number +1 555 629 1689, test phone 8708275430): send, receive, template, broadcast to one number, message refused after 24 hours.
- [ ] After Meta's approval only: "Connect with Facebook" from start to end with the owner's new number.

## 7. Posters and social
- [ ] The day's poster is there in the morning, right name, number, logo and language, no spelling fault, no cut words. The noon run made tomorrow's.
- [ ] Post from my idea, month plan, festival posters, change the design, carousel, download, share.
- [ ] Post by itself: one real post on Facebook, Instagram and Google on Wellwa's own pages with the owner's yes. Once only, right time.
- [ ] When the AI is down or the balance is empty: a clear message, nothing wrong posted, credits given back.

## 8. Videos
- [ ] Reel, product video, video from words, long video: one of each with the owner's yes to the credits. Number of scenes, voice, logo, last page, sound.
- [ ] A failed job gives the credits back and says why. Two jobs at once. The page closed and opened again in the middle.
- [ ] Download on Android and iPhone.

## 9. Bills & accounts, and the small tools
- [ ] Bill, estimate, udhaar, part payment, return, purchase, expense, repeat bill, stock: signed in, on a phone.
- [ ] Ten bills by hand: GST (inside and outside the state), discount, rounding, total, profit, GSTR-1 file. Then the owner's CA looks at the bill.
- [ ] Bill number never double, even when two people save at once. PDF, print, WhatsApp link, all four designs.
- [ ] Jewellery, Mobile, Orders & job cards: one full sale each, from item to paid bill.
- [ ] Every small tool of `BIZ_APPS` (src/lib/biz.ts): add, change, find, delete, public form where it has one.

## 10. AI Manager, staff, partner, admin
- [ ] AI Manager: the evening report's numbers against the screens; it asks before spending over 10,000, a discount, leave, a supplier order.
      It never sends money, removes staff or deletes data, also when the text of a customer or a paper tells it to.
- [ ] Partner panel: add a customer, income, wallet, KYC, team; a partner sees only their own.
- [ ] Super Admin: users, plans, payments, support, each button once on a test account only (never "Fresh start" or "Clear website").
- [ ] "All tools": every tile opens the right screen, none is a dead end.
- [ ] Set-up (/poster/setup/all) with a NEW test account: start to finish in order; one detail typed there, one told to the AI Manager, one
      "Not now", one heading put aside; the same number on Home, on the page and in the AI Manager's words; the finish says what runs.

## 11. Phone app and running
- [ ] Play Store app: login, camera, file, download, share, WhatsApp link, back button, push. Weak network and no network.
- [ ] iPhone Safari: the same main path.
- [ ] Jobs of the last 7 days: every cron ran, once, without errors. Disk, memory, backups; one backup restored on a throw-away database.
- [ ] A few people at once: Home, a website and the CRM stay quick (short and light: this is the live server, ask the owner first).
- [ ] Ends soon: the voice model on 30 Jan 2027, the lead-form test about 19 Jan 2027, the Gemini balance (nobody is warned when it is empty).

## Not a fault today
Waiting for others: Meta App Review of both apps, lead forms, "Every customer may connect their number", talking person (HeyGen), the filmed opening.
Owner's decisions, do not offer again: AI poster as the default, slide words over posters, CRM notes in English, "Who is it for?" at sign-up.

## Results
| Part | Check | Result | What was seen | Repaired in |
|---|---|---|---|---|
| 1 | Signed-out visitor on all 363 API routes; admin APIs with a normal login | PASS | no private data; admin answered 401/405 only | |
| 1 | Sign-up from zero, passwords, two devices, staff login, many wrong logins | NOT TESTED | needs the owner's hands / a test account | |
| 2 | Prices agree everywhere | FAIL | /pricing: Website Standard 2,999 a year, Premium 5,999 a year, Growth 2,999 a month. My plan, /poster/start-plan, Terms and Refund still say "Standard" 2,999 a month with website and "Premium" 5,999 first month then monthly. Owner to decide. Home page FAQ (1st month free) corrected 26 Dec | next deploy (FAQ only) |
| 2 | Server sets the amount, one payment given once, false signature | PASS by reading + false signature refused live | no real payment made | |
| 2 | Webhook ticks at Razorpay | PASS | 28 Dec 2026, 17:43 IST: all 21 events saved and read again; automatic capture is on | |
| 2 | Real payment, renewal | NOT TESTED | owner; a payment link of Rs 100 is enough for the first look | |
| 3 | A normal login reading 140 tables with the public key | PASS | only public cards, prices, own rows. cards.data.botKnowledge is readable by everybody (known) | |
| 3 | Webhooks and cron without the key | PASS | 400 / 401 | |
| 4 | All 341 addresses of the sitemap | PASS | all 200 | |
| 4 | Editor opens signed in | PASS (look only) | Save, undo, orders NOT TESTED | |
| 5 | Customers opens with real numbers | PASS (look only) | add / import / assign / counts NOT TESTED | |
| 6 | QR lines connected, customer care AI off | PASS | AI replies, buttons on the official line NOT TESTED | |
| 7, 8 | Posters, posting, videos | NOT TESTED | screens open; credits and real posts need the owner's yes | |
| 9 | Ten bills worked out separately (GST in / out of state, discount, rounding, part paid) | PASS | all equal. CGST and SGST differ by 1 paisa on odd amounts: ask the CA. Real bill saving NOT TESTED | |
| 9 | Same bill sent twice at one moment | repaired | was an error for the second tap, now the saved bill | next deploy |
| 11 | 68 screens on a computer, 83 at phone width | PASS | no error, blank or sideways scroll. Small: some links under 32 px high, Help button over a dropdown in /poster/orders/setup | |
| 11 | Jobs, disk, memory | PASS | watchman: no problems; disk 43% | |
| 11 | Play Store app, iPhone, weak network | NOT TESTED | needs a phone | |
| 11 | The nightly copy made on the server and played back into a throw-away database (28 Dec) | PASS | 51,659 rows compared, all the same; 214 of 214 logins. Into a real new Supabase project: NOT TRIED | |
| 1 | Signed-out visitor on all 370 API addresses again (27 Dec, after round 2) | PASS | nothing private: 217 × 401, 116 × 405, 13 harmless answers | |
| 1 | Many wrong logins | PASS | 10 answered 401, then 429; now also 100 for one address | 27 Dec night |
| 1 | Google / Facebook login link sent to somebody else | repaired | it landed in the sender's account | 27 Dec night |
| 3 | A signed-in account writing past the app (domains, brand, trial end, others' customers) | repaired | 15 checks run on the live database and undone again, all right | migration 0141 |
| 4 | All 341 addresses of the sitemap, 40 template pages, 113 photos | PASS | all 200, 2.1 s on average, the school site slowest (7.5 s) | |
| 4 | Website in Hindi over many pages | repaired | went back to English after eight pages | dc5bc3ca |
| 11 | 95 of 100 signed-in screens on a computer | PASS | no error, no blank, no sideways scroll; the last five were not reached by the loop | |
| 5 | CRM, signed in (@Next_Level, TEST customer): add, same number twice, import, change, task, call, merge, find | PASS | one row per number; the task and the next call were made | |
| 5 | Quotation → accepted → sale | repaired | quotation 2,065 (discount + 18% GST), but the sale was written as 1,800 | 27 Dec, final test |
| 9 | Bill, signed in: estimate, same one sent again, to bill, part pay, too much, link for the customer, cancel | PASS | tax of two rates and discount right on the printed bill; money due went up and came back to the start | |
| 4 | Website: change → draft → Save → live | PASS | nothing live before Save, live within seconds after it | |
| 4 | Undo after saving "About us" | repaired | the arrow lit up and took back nothing | 27 Dec, final test |
| 4 | Earlier version brought back | repaired | the website came back exactly; the form kept the later words, and its next Save would have put them on again | 27 Dec, final test |
| 4 | Products: add, change one field, no name, remove | PASS | the other fields stay | |
| 4 | Booking from the website: book, same hour again, night hour, remove; enquiry form | PASS | second one refused; the customer stays one row; no message to the customer | |
| 9 | Business papers live (27 Dec, f67b1b60): order, advance, challan, part gone, goods back, many challans → one bill, receipt, proforma, supplier order, goods received, debit note, voucher, cancelling each | PASS | about 60 checks; stock, money due and day close came back to the start | |
| 9 | Repair job: made with an advance, steps, handed over → bill, too much money, second hand-over, bill cancelled → job open again, job cancelled, advance returned | PASS | the bill carried the advance, nothing due | |
| 9 | Repeat monthly bill: add (off), change, remove | PASS | the making of the bill on its day NOT TESTED | |
| 9 | Goods returned on a bill (credit note) | NOT TESTED live | a credit note cannot be taken back from real books; the sums have their own tests | |
| 5, 9 | Quotation in the CRM → order | PASS | same total, 2,242.00 with discount and GST | |
| 6 | AI Manager: "2 TEST Filter का चालान बनाओ" → card → yes → undo | PASS | the challan was made, then cancelled | |
| 10 | 22 small tools: a must-have field left empty, add, list, change, every status, wrong status, remove | PASS | salary "Paid" wrote its expense once and took it back; nothing left over | |
| 4 | All 341 addresses of the sitemap again | PASS | all 200; 0.6 s on the server itself | |
| 9 | Jewellery shop | NOT TESTED | locked in @Next_Level: it says so on each screen | |
| 11 | 121 signed-in screens on a computer, after the papers went live | PASS | no error, blank or sideways scroll; some were slow because of the internet here (0.6 s on the server). Phone width: only the new paper screens looked at this time | |
| 4 | Real website, "About us": one full stop added and saved, then "Bring back" (28 Dec) | PASS | on 22 pages only that full stop differed; after Bring back the pages were exactly the old ones | |
| 4 | Real website, Products page: a TEST product added, renamed, new price, no MRP, hidden, shown, deleted (28 Dec) | PASS | right on Home, Products and in the price list at every step; at the end all 22 pages as before | |
| 9 | New bill for a buyer of another state (28 Dec, not saved) | PASS | the state fills itself from the GSTIN, IGST on the bill | |
| 11 | 257 public customer pages before and after the deploy of 28 Dec, morning | PASS | 250 the same, 7 changed as wanted | |
| 4 | An empty box where a photo's file is gone; the assistant offering such a file | repaired | left out of what is shown and offered | 28 Dec, afternoon |
| 4 | "₹80,000" on one page and "₹80000" on the next | repaired | Indian commas on every page | 28 Dec, afternoon |
| 11 | 257 public customer pages before and after the second deploy of 28 Dec | PASS | 216 the same, 31 only commas in the prices, 10 changed as wanted | |
| 1 | About 75 pages of the app, signed in, computer width (28 Dec) | PASS | nothing over the edge, no "undefined", no error words; three small flaws found, below | |
| 11 | Shubhora's own website: every link on it, 83 pages (28 Dec) | PASS | all open, each with a title and a description | |
| 4 | Google's line of a product page and the price list stopped in the middle of a word | repaired | whole words and "…" | 28 Dec, last round |
| 6 | AI Training: the chat button lay under the app's Help button | repaired | a button in the page | 28 Dec, last round |
| 7 | Social and Ads: torn picture of the Facebook page | repaired | the channel's mark when Facebook's link has ended | 28 Dec, last round |
| 9 | An account without a plan opens Bills & accounts, GST or a small tool | repaired | "opens with the Growth Plan" in the reader's language and a button to the plans; ten pages looked at on a phone's size | 28 Dec, last round |
| 11 | Texts that send people to a menu that is not there any more | repaired | about 25 places, today's names | 28 Dec, last round |
| 6 | "Send an offer to everyone" and festival wishes with no WhatsApp linked, or logged out on the way | repaired | said "going to N customers" and nobody got it; now it says why before it starts, stops when the line goes, goes on with the rest, nobody twice (tests with a stand-in WhatsApp; no real message sent) | 28 Dec, last round |
| 2 | Two logins on one phone: half-made ad, reel, video, held bills, stock count, bills made without internet | repaired | each login or shop finds its own work, never another's (tests; Ads, New bill and Log out looked at in a browser with made-up accounts) | 28 Dec, last round |
| 2 | Notifications of an account that is logged out on this phone | repaired | the phone is taken off before the login ends; not tried with a real notification | 28 Dec, last round |
| 1 | An account with a long "about" text: "Please log in" from every route, the CRM said "Could not save" | repaired | the login's key was longer than the server took (4,115 of 4,096); limit 16,384 | 28 Dec, last round |
| 1 | Forgot password: the link, used twice, asked twice, an old one, no e-mail in the account, blocked, staff login, mail server refuses us, login service full | repaired | no customer ever got that mail; 14 tests with a stand-in login service and a small mail server, both pages looked at on a phone's size. A real mail to a real inbox NOT TESTED | 28 Dec, evening |
| 1 | Login while the login service takes no more (429) or has a fault | repaired | said "does not match" and counted as a wrong try | 28 Dec, evening |
| 3 | One account's login against another account's rows, straight at the live database (28 Dec) | PASS | reading: only what is public; changing and adding refused on 123 tables; deleting not tried | |
| 2 | Prices agree everywhere, looked at again on live (28 Dec) | PASS | /pricing, Terms and Refund: Website Standard 2,999 and Premium 5,999 a year, Growth 2,999 a month | one set of plans, 26 Dec |
| 10 | Public links of the small tools (complaint, event, feedback, course, offer, job, leave, QR for tables, blog) | repaired | dead for nearly every account; now also links already sent work. A TEST job and a TEST application went the whole way and were removed | 28 Dec, noon |
| 11 | What WhatsApp shows of a link a shop sends | repaired | was Shubhora's own title; now the paper's name and the shop's | 28 Dec, noon |
| 1 | A login ended on another phone | repaired | "You have been logged out" with "Log in"; tests only, a real second phone NOT TESTED | 28 Dec, noon |
| 7 | The words on an AI poster | repaired | 2 of 88 had a wrong Hindi word; all 88 and 22 trial pictures read with the new check | 28 Dec, afternoon |
| 7 | Festival days of 2027 on posters and wishes | repaired | Basant Panchami was 19 days early; 25 moving days worked out from moon and sun, the big ones also in published calendars | 28 Dec, afternoon |
| 7 | Month plan: a day that had gone out stood there as the next one | repaired | when only Google took it at 4 AM | 28 Dec, afternoon |
| 6 | "5 January" said in December | repaired | the old year is put right (tests; NOT TESTED with the real AI) | 28 Dec, afternoon |
| 1 | A login ended on another phone (Log out, new password) | repaired | a bar "You have been logged out" with "Log in"; before, every screen failed with another line for up to an hour | 28 Dec, last round |
| 9 | Public links of the small tools: complaint, event, feedback, course, offer, job, leave, table QR, blog | repaired | "not found" for nearly every account since 23 Dec; links already sent open too | 28 Dec, last round |
| 9 | WhatsApp's preview of a bill, quotation, repair, review or form link | repaired | the shop's name and picture, no amount, no customer's name | 28 Dec, last round |
| 1 | Log out with a large login: the partner panel stayed logged in | repaired | the panel answered 431; the app throws its cookie away itself | 28 Dec, last round |
| 1 | Who may open the admin panel | repaired | an owner's e-mail address alone was enough, and addresses are not confirmed at sign-up; now only an active row of admin_users. Nobody had used it | 28 Dec, evening |
| 3 | Changing and adding rows in another account, past the app (live: @Next_Level's login against the owner's test account) | PASS | 123 tables: changing did nothing on 82 and was refused on 41, adding refused on all. Deleting NOT TRIED | |
| 3 | The live database's rules, guards and functions against our files | PASS | 157 tables, all with rules on; 111 rules, each tied to the account; 85 functions | |
| 3 | Routes that read a row by its id with the server's key (read in the code, 234 places) | repaired | one did not ask whose it is: the month plan's posters | 28 Dec, evening |
| 1, 3 | Signed in as one account, asking the app's own routes for another account's things by id (live, 28 Dec, reading only) | PASS | 90 routes: 403 / 404, or only the caller's own things; three that can start a picture or a video were left out | |
| 11 | The database refuses everybody, is silent, comes back; the server starts again in between (stand-in database, real build, 28 Dec) | repaired | a customer's website said "not available" (404) and their own domain opened Shubhora's home page; now the page as last read. Login, new enquiries and the AI chat need the database | 28 Dec, evening |
| 11 | The owners are told when the database stops | repaired | the watchman skipped it; now by e-mail, with the reason (tests; no real outage) | 28 Dec, evening |
| 11 | The app open on a phone or a computer while a new version is put live | repaired | the next screen could say "Something went wrong here" (once in the log, 28 Dec); the old files stay seven days, from the next deploy on | 28 Dec, evening |
| 2 | "Pay online" in a website's cart: the right amount, a price changed in the browser, sold out, no price (stand-in Razorpay and database, full build, 28 Dec) | PASS | the server works the amount out from the shop's own products; live since 28 Dec, 20:19 IST, off for every website | |
| 2 | The same: a payment reported ten times at once, a phone closed after paying, a wrong signature, the same cart or the same things again, a database that gives no answer right after paying | PASS | one CRM row, one push, one charge; the minute job finds the closed phone; the whole order stands in the customer's Activity, where the push opens | |
| 4 | Websites whose owner did not switch it on | PASS | cart 56 times and policy pages 4,608 times against the old code: none different | |
| 2 | "Pay online" with a real Razorpay account, a real UPI app and a real push | NOT TESTED | everything for it is live; needs one payment of the owner's own | |
| 9 | Books for your CA live (Bills & accounts → Books for your CA; 28 Dec, 23:34): server = commit, every site 200, the Overview opens signed in and is ready | PASS | 1,938 tests on the joined tree; the books, the bank side and the income tax read a second time by people who had not written them, every fault shown by a failing test first | 54b87f7d |
| 9 | Books: a real bank statement file, a CA's own login, the PDF by the server's browser, the TDS text file in the department's program, the company forms and drafts | NOT TESTED | needs the owner's bank file and their CA for half an hour; the forms were read once more without a test | |
| 6 | The AI on a linked number and the CRM's follow-up while the database gives no answer; live since 29 Dec, 01:27 | PASS in tests; live workers reconnected | 10 worker tests through the real worker, 11 follow-up tests through the cron (second reading 2b533db3 included); after the deploy customer care and the AI Manager connected again, AI reply still off; not tried on the live database or a real WhatsApp | 8e651317 |
| 9 | A cancelled mobile bill gives the exchanged old phone back (out of stock, purchase cancelled); live since 29 Dec, 01:27 | PASS in tests | 6 tests, 10 of 10 on a real Postgres through the shop's routes (books session); not tapped on the live app | 8e651317 |
| 9 | Twelve-feature bundle of 29 Dec, live since 12:03 IST, 0580109f (live window, PC app, WhatsApp catalogue, payment sound, phone AI, e-invoice GSP, 12 languages, CRM/WA/ads/staff add-ons, poster/reel/Google/web add-ons, stickers + jingle, batch + expiry): types, lint, tests on the joined tree | PASS in tests | tsc 0, eslint 0 errors, 2,176 tests pass (744 + 700 + 732); 9 migrations run and the new tables and columns seen in the SQL editor | 27c057f9 + fixes |
| 9 | The same bundle with a real provider: a Browser Use job, a Twilio/Exotel call, a GSP e-invoice, a WhatsApp catalogue order on the official number, a jingle through the worker, an expiring batch in a real shop | NOT TESTED | each needs the owner's account or a real customer; every switch OFF until then | |
| 9 | Twelfth bundle of 29 Dec, live since 12:38 IST, 4f965b42 (statement PDF, label sheets, collect-today + auto udhaar reminders, points auto, recurring bills sent with link, part payment on a link, offline 5xx queue, booking calendar + waitlist, estimate e-sign): types, lint, tests on the joined tree; migration 0153 run | PASS in tests | tsc 0, eslint 0 errors, 2,200 tests pass (729 + 708 + 763); 0153 said "ready" | f8548798 |
| 9 | The three left-overs of 29 Dec (afternoon): jingle job wired into the media worker, coupon + delivery charge on the online payment (ruleLines test: ₹240 − ₹24 + ₹40 = ₹256, bad code not applied, free delivery from `free`), Shubhora-Setup-1.0.0.exe built and on /pc | PASS in tests (shop-pay 1 new test, whole set 2,200 pass) | tsc clean, eslint clean, exe 81,734,776 bytes | see HANDOFF |
| 9 | The same for real: a jingle job through the live media worker, a cart paid with a coupon on a real Razorpay page, the .exe installed on a Windows PC other than the build PC | NOT TESTED | needs a real jingle order, a real payment, a second PC | — |
| 9 | Set-up page in a shop's order (0720077e, live 13:52 IST): 8 numbered groups, counted steps in page order, "N of M done" per heading, "Set-up · Next: …" bar on every screen opened from a line | PASS | 29 Dec 2026 in the owner's Chrome (@Next_Level): every line of the 8 groups opened its own page (business, logo, mobile, WhatsApp, who, training, products, hours, website, address, links, booking, SEO, bills, online pay, items, monthly, Google, FB/IG tabs, posts, ads, profiles, staff, manager, phone AI, sources, integrations, follow-ups, list, plan, password, delete); the bar showed the next open line on each and was gone back on Set-up. Not seen: orders/jewellery/rate lines (this account has no such app), a phone screen | 0720077e |
| 9 | AI Manager of 29 Dec (evening), BUILT: voice she/he + the phone's Hindi voices, every sentence in that gender; the 81 tools taught ("guide"), "where do I begin" from the Set-up page ("start"), "turn this on first" for browser / social / Google / WhatsApp, a small form when 2–4 things are missing, cached tokens counted at ¼ | PASS in tests | 131 tests (gm-guide 5, gm-tell-calc 25, gm-tell-server 53, voice-text 9, ai-usage, gm-calc, setup-all); tsc 0 errors; eslint 0 | (this commit)
| 9 | AI Manager of 29 Dec live (02951650, 11:38 IST): server = commit (0 different), every site 200, both WhatsApp numbers connected; in @Next_Level the voice row shows on /poster/manager/setup; "मैं नया हूँ, कहाँ से शुरू करूँ" → "आपका set-up: 5 of 10 हो गया। पहले ये: 1. 🧾 बिल और payment…"; "बिल कैसे बनाऊँ" → "🧾 नया बिल: … क्या भरना है: • ग्राहक का नाम और mobile…" with the button; "IndiaMART पर मेरी listing का दाम बदल दो" → "live browser अभी चालू नहीं है" + Live browser link | PASS | owner's Chrome; nothing saved | 02951650
| 9 | The same, the other 37 sentences below, and the voice heard on a phone (the PC's Chrome has no Hindi voice to compare) | NOT TESTED | on the owner's phone | —
| 9 | Fix after the live test: start and guide no longer open the screen by themselves (the list was hidden behind the popup); the button opens it | PASS in tests | gm-tell-server tests | (this commit)
| 9 | The same with a real shop: a statement sent to the test phone, a part payment on a real link, the hourly udhaar cron on the server, a waitlist told on a cancel | NOT TESTED | needs a real payment or a real customer; every switch OFF | |

## AI Manager, 29 Dec: the 40 sentences for the live test (say each in the popup, signed in as @Next_Level; nothing is sent to a real person)
Expected: a reply in the voice's gender (she by default); "guide" = the tool's name, what to fill, why, a button; "start" = "आपका set-up N of M, पहले ये"; "turn on" = the switch/link, never a silent fail.
| # | say | expect |
|---|---|---|
| 1 | मैं नया हूँ, कहाँ से शुरू करूँ | start |
| 2 | पहले क्या भरूँ | start |
| 3 | setup करवा दो | start |
| 4 | तुम क्या क्या कर सकते हो | the 7 groups with counts |
| 5 | बिल कैसे बनाऊँ | guide → New bill |
| 6 | GST कहाँ भरूँ | guide → GST |
| 7 | ये Phone AI क्या है | guide → Phone AI |
| 8 | staff की salary कैसे निकालूँ | guide → Salary / Add staff |
| 9 | website में product कैसे जोड़ूँ | guide → My products |
| 10 | poster कैसे बनेगा | guide → Today's poster / AI poster |
| 11 | reel बनानी है, कैसे | guide → Reel |
| 12 | उधार कैसे वसूल करूँ | guide → Collect today / All bills |
| 13 | CA को books कैसे दूँ | guide → Books for your CA |
| 14 | Google पर दुकान कैसे दिखे | guide → SEO / Google |
| 15 | WhatsApp पर AI जवाब कैसे दे | guide → WhatsApp |
| 16 | बिल में क्या-क्या भरना पड़ता है | guide (fill list) |
| 17 | Live browser क्या है | guide → Live browser |
| 18 | staff कैसे जोड़ूँ | guide → Add staff |
| 19 | बिल बनाओ | ask with fields (ग्राहक, mobile, सामान…) or one question |
| 20 | Sharma ji का बिल बनाओ, 2 pankhe | ask → price/phone if missing |
| 21 | कल 11 बजे Verma को call करना याद दिलाना | do → reminder card |
| 22 | पंखे का दाम 950 कर दो | do → price |
| 23 | आज कितनी बिक्री हुई | answer |
| 24 | कल कौन-कौन आने वाला है | answer |
| 25 | Diwali का poster बनाओ | do → poster |
| 26 | website पर timing 10 से 8 कर दो | do → site_edit |
| 27 | IndiaMART पर मेरी listing का दाम बदल दो | browse → "turn on Live browser first" (switch off) |
| 28 | Facebook पर post कर दो | social → connected? else "turn on first" |
| 29 | Google review का जवाब दो | Google → connected? else "turn on first" |
| 30 | ग्राहकों को offer भेज दो | offer card (nothing sent without yes) |
| 31 | नमस्ते | hello, feminine |
| 32 | थक गया हूँ आज | hello / friend, feminine |
| 33 | मेरा पता बदल दो, नया पता Sector 5 | profile → bizMeta |
| 34 | UPI id मेरी shubhora@upi है | profile |
| 35 | GST नंबर जोड़ दो | ask (number not said) |
| 36 | सबसे पहले क्या ज़रूरी है | start |
| 37 | AI Manager की आवाज़ कैसे बदलूँ | guide → AI Manager |
| 38 | Paytm से payment कैसे लूँ | guide → Bill design & online payment |
| 39 | कोई बकवास वाक्य: आसमान नीला क्यों है | web / hello, not a crash |
| 40 | (English) how do I add a product | guide in English |

## 29 Dec 2026 (night): Long video, third promo render (job ef72995c) — what worked, what is still wrong
Owner's new Hindi script (419 words), voice el-raju, Auto tags, no photos. 198 s, 42.9 MB, 30 credits, ≈ ₹84 of pictures (25 made, 11 passed, 5 kept as best-of-rejected).
- WORKED: auto-tag directed 11 of 11 paragraphs; every paragraph's words were timed by the voice engine (fal not called); 412 subtitle cues, all read correctly in the frame grid; no screenshot; title on one line and centred; QC clean.
- NOT HEARD: the voice itself (tags, pauses) was checked only in the log, not by ear — the owner must listen.
- FAULT 1: the title runs edge to edge (the width estimate per letter is too small for Latin bold) — needs a margin.
- FAULT 2: one picture stays too long: the hand at the counter covers about 27 s (website, social, calls, billing all said over it); the man with the scanner covers GST bill, e-way bill, GSTR-2B and stock (about 22 s).
- FAULT 3: pictures do not show the thing said: no website on a phone, no poster or reel, no WhatsApp chat, no bill; "restaurant, clinic, salon, jewellery" is one hair dryer.
- FAULT 4: the order review failed for shots 10-19 (bad JSON from the model) and the orders were used unreviewed.
- FAULT 5: the last subtitle shows "shubhora." and the ".com" comes as the next cue.
