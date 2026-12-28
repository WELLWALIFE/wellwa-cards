# Launch plan: the final list (26 Dec 2026)

Owner, 26 Dec 2026 (evening): "review once more, make the final list, start the work"; a professional app where nothing is scattered,
every screen leads to what is needed next, an ordinary person can run it; the AI Manager must be the friend everybody wants, and the user
can give it another name. "Do not ask me again and again: review, update, deploy, test, then say it is done."
So for this work: build, migrate, deploy and test without asking. Still never without the owner: passwords and codes, `.env.local`,
money and credits, messages to real people (test phone 8708275430 only), new accounts on the live site, other customers' accounts.

How it was reviewed: three readings of the code on the morning of 26 Dec (set-up, AI Manager, who answers a lead), seven more in the
evening (how screens lead to each other, a new user's first day, money, data safety, errors and words, what a professional app has,
jobs that run by themselves), and the live app at phone width on an empty account. (seen) = checked a second time in the code.
Each line gets its state when it is built: DONE (with the commit), PART (what is left), LATER (why).

## A. Broken today
1. "Remind me daily at 9" said on WhatsApp saves no hour; the Tell box cannot repeat (seen: ai-manager.ts:720).
2. An owner without staff cannot switch the AI Manager on from the set-up (seen: ai-manager-setup.ts:14).
3. A customer who writes within 15 minutes of a reply by hand gets no answer and nobody comes back to it (seen: index.mjs:2364, wa-cloud.ts:389).
4. "Stop" on the QR line does not set `opted_out`; wishes and offers can still go (seen).
5. WhatsApp AI off: the bridge sends no follow-ups but tells the CRM that it does (seen: index.mjs:1593, 2877).
6. Closed / night / only new numbers do nothing on an official API number.
7. A repeat enquiry is not shown as new; the assigned staff member is not told of a new lead.
8. Wrong links: set-up's WhatsApp step; the manager's directions for language, password, notifications; "4 AM" text.
9. AI and staff can both answer: check again just before sending; a text from the call screen must quiet the AI.
10. Alerts open the OLD screens: new lead and order → `/leads`, payment → `/settings`, others → `/dashboard`, `/whatsapp` (seen).
11. "How to use" in the computer menu is a 404 (seen: nav.tsx:268; only /poster/guide/[topic] exists).
12. "Website orders" opens Today, not the orders (crm/page.tsx reads only `s`).
13. Two Back buttons on idea, library, credits, seo, numbers, biz.
14. Sent twice: the WhatsApp manager gives up after 20 s while the worker still sends (Status video, festival wishes, AI Manager work),
    and the caller sends again. Monthly report has no "sent" mark and goes again after a restart.
15. Lost: booking reminder stamped even when it failed; IndiaMART enquiry marked seen before it is saved; late-work reminder counted
    when the send failed; a killed 4 AM post run leaves the rest of the accounts without a post.
16. AI balance empty: each CUSTOMER's chat gets "top up at ai.studio". Must go to us, never to a customer.
17. One tap on "Make my Standard website" places an order with no question, then Home always opens the pay page, which has no way back.
18. The free preview: 2 per IP a day (mobile networks share one IP), a 2-minute wait the user must do by hand.
19. Said to be free, but is not: daily posters (402), V-Card. Two different "Standard" at ₹2,999 (website per year, plan per month).
    Welcome says "after you choose a plan" and does not name the free preview.
20. Raw error text of the server shown on screens; "migration 0106", "database step", "webhook", "sync" on the owner's screens.
21. An empty account: "Business health 79 out of 100", "All done for today 🎉".
22. The AI cost table in ai-usage.ts holds old prices (flash-lite is about 3 times dearer than written).

## B. The caring partner
1. Reminders: exact minute, several times a day, chosen weekdays, end date; medicine, food, water, sleep, study, meeting, own.
   They work without the team part being switched on, and on the phone's notification when no WhatsApp is linked.
2. Follow-through: "done / in 10 minutes / skip" by a word or a tap, one more nudge when unanswered, a small record of the week.
3. "How much shall I speak": less / normal / more / off, quiet hours for every sender; a reminder the user set still comes.
4. One morning message and one evening message in place of three to five. Urgent things still come at once.
5. It thinks first: a higher thinking level for the manager's answers and advice, the light one for simple work. A daily cost limit per
   account; when it is reached the answer still comes, from the light model.
6. It talks like a friend: a tired or worried owner gets a warm, short, honest answer, not "I did not understand". It knows the name,
   the day so far and what was said before. Never a diagnosis, never a dose, never a promise that business will grow.
7. Business falling: what fell against earlier weeks, the reason only when the records hold it, three steps, a look again after a week.
   (The daily check of 24 Dec already does much of this: seen on real data and the gaps closed.)
8. Memory of the person: what to call them, routine, goals, what they do not like. They see it and delete it. Never used with customers.
9. Its name: the user gives the manager a name; messages, the screen and the round button use it.
10. Voice: a voice note for reminders and the morning message, on/off. LATER if time is short: it needs a new send path on WhatsApp.
11. LATER, new Android version: a button or the power key opens the mic; an alarm that rings without internet.

## C. Who answers the customer
1. One choice: AI / Me and my staff / AI first and then us. The same on the QR line and the official API line.
2. In every chat: AI off here / give it back to the AI.
3. Nobody answered in X minutes: the assigned person, then the owner; if allowed, the AI answers.
4. One "stop" list that every automatic sender obeys, and one switch "stop all automatic sending".
5. The AI does not know: it says so politely, asks the team, and the customer gets the answer.

## D. One set-up page
Every set-up on one page, each line with its state (on / off / not finished) and one button: business · numbers · who answers ·
AI training and prices · hours · staff · follow-ups · posts · website · bills and payments · Google, Facebook, Instagram ·
AI Manager, its name and how much it speaks · notifications · language · password. Old places stay and read the same switch.
On top "ready for customers: 7 of 10" and the next step only.

## E. Before many people come
1. A page with "try again" when a screen breaks (no error.tsx anywhere), "page not found", words while loading, a bar "you are offline".
2. Delete my account inside the app (Play Store asks for it). Stop autopay button (the API exists, no screen calls it).
   Change password for every account; a password before the login mobile changes.
3. A watchman: every job writes "last done"; we hear when a job is late, WhatsApp workers fall, the AI balance is empty, the disk fills.
4. Every cron line written by deploy.sh on every deploy (seven are missing or were added by hand).
5. Room: a cap on WhatsApp workers by free memory and a plain "busy" beyond it (today the next one risks killing all).
6. Jobs that walk through every account one by one (AI Manager, morning posts, wishes): measured, then widened. LATER: a queue.
7. Backup. Since 28 Dec 2026 a copy of the whole database and the photos is made every night on our own server (docs/BACKUP.md): the database itself stands at Supabase, so that is a second place. Supabase's own backup needs the Pro plan ($25 a month, the owner's payment). A third place needs a storage account: LATER.
8. Support: where a new user asks, and in what time the answer comes, said in the app.

## F. Simple and linked
1. Home for an account with nothing made: one card (see my website free) and the steps; not 17 tiles and 7 cards.
2. The floating buttons (AI Manager, Help, share screen, Finish setup) cover a third of a phone: one place, never over the content.
3. After each job the next one: bill paid → ask for a review, open the customer; staff added → give first work; video made → post it;
   website made → "enquiries come to Customers"; poster posted → what it brought.
4. One menu on phone and computer; the same name for one thing (customer, bill, website, settings).
5. Every empty list says what it is for and has its first button. One app-styled "are you sure" in both languages; the six deletes
   that ask nothing get it.
6. Hindi on the screens where people decide: plan, sign-up, login. Language asked first.
7. Text of 12 px or more and buttons of 40 px in Customers and Bills; zoom allowed.
8. LATER (big, each its own piece of work): one product list for website and bills; one search over everything; a bell with past
   alerts; a 30-day bin for deleted things; short videos.

## G. Money (audit of 26 Dec, nothing was tested live)
1. Two old cheap plans (₹1,199 / ₹1,180 a month, and the ₹199 / ₹499 poster plans) could still be bought by calling the server
   directly, though no screen sells them: such a payment opened everything a full plan opens. → refused.
2. Paid but not given: a payment marked "paid" before the plan or credits were given was never given if that step failed, and the
   customer was still told "Payment received". Renewals, credit packs and the Premium upgrade depended on the phone staying open
   after paying. → giving is retried, the payment company's own message finishes every kind of order, and a failure after money
   was taken alerts the admin.
3. Refunds and disputes changed nothing in the app and nobody was told. → recorded, admin alerted; a person decides.
4. Posting to Facebook / Instagram / Google, AI review replies and Boost had no plan check on the server. → the screens' own rule.
5. Small: a paused video deleted could refund twice; a franchise credit gift was given before it was taken from the giver.
6. DECIDED by the owner on 26 Dec 2026 and built: a franchise login can no longer make a plan or service link below the list price; a referral gives no free days (only who invited whom is noted); an account without a plan may post by hand to Facebook, Instagram and Google (only the automatic daily post is paid).
   with no payment (can be farmed); no GST invoice is made by the app; refunds are by hand.
7. OWNER'S HANDS: in the Razorpay dashboard tick the events listed in scripts/set-razorpay-webhook.sh.

## H. Data safety (audit of 26 Dec, nothing was tested live)
1. Any signed-in account could make its WhatsApp worker open an inner address or a file on the server and receive it as a
   document. → every picture, video and file address is now downloaded under a guard (public hosts only) and sent as bytes.
2. The call-recording copier could send the platform's phone-company login to any address. → that login goes to that company only.
3. A customer's own "webhook" address was called without a check, so it could reach inner ports (log another business's WhatsApp
   out). → checked at send time.
4. The phone AI line accepted anybody. → a signed token (or a switch, if the address is typed by hand in the dashboard).
5. The cron key travelled inside an address given to the phone company. → a derived key for those callbacks only.
6. Database rules: plan rates writable by any login; a user could move their own account under any franchise or brand; the
   6-letter team join code could be guessed; staff rules wider than the ticks. → migration 0134 (staff rules as a second file,
   run only after a test).
7. Private files (recordings, quotations, CRM attachments) sit in the public store with guessable names. → long random names now;
   a private store with short-lived links LATER.
8. A card's whole data, with the AI's training notes, can be read with the public key. → design first; built only if provably safe.
9. Looked solid: cron routes, admin rights, payment signatures, public bill / pay / preview links, uploads, owner filters.

## Order of work
1. A, G, H and E1–E5 (what can hurt a user or us).   2. C and D.   3. B.   4. F.
Then docs/FINAL-TEST.md on the live site, repairs, and the report to the owner. Deploys in a few bundles, each compared with its commit.
Each piece: unit tests, a run against pretend services where it sends, both languages, phone and computer width, a line in docs/HANDOFF.md.
