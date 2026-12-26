# Launch plan: the caring partner, one set-up page, nothing left unanswered

Owner, 26 Dec 2026: build these first, test every one, report, and only when all is OK start recommending the app to people.
Order: build (one deploy at the end, on the owner's yes) → docs/FINAL-TEST.md → launch. Findings below come from reading the code on 26 Dec 2026
(HEAD 403552c6); lines marked (seen) were checked a second time in the code, the rest is one reading and must be confirmed before a change.

## What the owner wants
A manager that feels like a partner who truly wishes you well. It knows the business and the person, thinks before it speaks, speaks at the right
moment and not too often, remembers, follows through, tells the truth when business falls and says what to do next, and does the work itself where
it is allowed to. The user decides how much it speaks: less, normal, more, off.
Honest: it never promises that business will grow, never invents a number, never plays a person. It says it is an AI when asked.
Medicine: only what the user typed or said, never a dose or advice.

## A. Broken today (first)
1. "Remind me daily at 9" said on WhatsApp saves no hour, so nothing comes at 9 (seen: ai-manager.ts:669, 720). The Tell box cannot repeat at all.
2. An owner without staff cannot switch the AI Manager on from the set-up (seen: ai-manager-setup.ts:14, manager-setup.tsx:48,120).
3. A customer who writes within 15 minutes of a reply by hand gets no answer, and nobody comes back to it (seen: index.mjs:2364; wa-cloud.ts:389).
4. "Stop" on the QR line does not set `opted_out`; festival wishes and offers to everyone can still go (seen: index.mjs only reads it).
5. WhatsApp AI off: the bridge sends no follow-ups but tells the CRM that it does, so nobody follows up (seen: index.mjs:1593, 2877).
6. Closed / night / only new numbers do nothing on an official API number.
7. An enquiry from an existing customer (IndiaMART, hook, Facebook) is not shown as new; the assigned staff member is not told of a new lead.
8. Links that lead to the wrong screen (set-up's WhatsApp step; the manager's directions for language, password, notifications). "4 AM" text.
9. AI and staff can both answer: check again just before sending; a text from the call screen must quiet the AI.

## B. The caring partner
1. Reminders: exact minute, several times a day, chosen weekdays, end date; medicine, food, water, sleep, college, meeting, custom.
2. Follow-through: "done / in 10 minutes / skip" by a word or a tap, one more nudge when unanswered, a small record of the week.
3. "How much shall I speak": less / normal / more / off, per topic (me, business, team, customers), quiet hours for every sender; a reminder the user
   set for a time still comes.
4. One morning message and one evening message in place of three to five from separate senders. Urgent things still come at once.
5. It thinks first: looks at the facts, the cause, two or three ways, their cost and risk, then gives one answer with the reason. Stronger model with
   thinking for the manager's advice and for hard customer questions; the light model for simple ones. A cost limit per account, measured before the deploy.
6. Business falling: sales, leads, repeat customers and payments against earlier weeks; says what fell, the likely reason, three steps, does what it may
   after a yes, and looks again after a week whether it helped.
7. Memory of the person: name, family words they choose, routine, goal, what they do not like. They can see and delete it. Never used in customer chats.
8. Voice: a voice note on WhatsApp for reminders and the morning message, on/off.
9. Works without a second number.
10. Later, new Android version: a button or the power key opens the mic; an alarm that rings without internet.

## C. Who answers the customer
1. One choice: AI / Me and my staff / AI first and then us. For all, per source (WhatsApp, website, IndiaMART, Facebook), and in office hours or not.
2. In every chat a switch: AI on / off here, "give it back to the AI".
3. Nobody answered in X minutes: the assigned person, then the owner; if allowed, the AI answers.
4. One "stop" list that every automatic sender obeys.
5. The AI does not know: it says so politely, asks the team, and the customer gets the answer.

## D. One set-up page
One page with everything, each line with its state (on, off, not finished) and a button:
business · numbers (customer care, owner, manager) · who answers · AI training and prices · hours (once, used everywhere) · staff and who does what ·
follow-ups · posts · website · bills and payments · Google, Facebook, Instagram · AI Manager and how much it speaks · notifications · language · password.
Old places stay; both read the same switch. On top: "ready for customers: 7 of 10" and the next step only.

## E. Before many people come
1. Backup outside the server of WhatsApp logins, posters and partner data, one restore tried. Needs the owner: a storage account.
2. A watchman: tells the owner when the server, WhatsApp, AI balance, jobs or disk are in trouble. Nothing like it runs today.
3. A friendly page with "try again" when a screen breaks (no error.tsx in src/app), and the fault is written down for us.
4. Room: 3.6 GB memory, 2 CPUs; each QR WhatsApp takes about 60 to 70 MB. Measure how many fit, then decide on a bigger server.
5. Delete my account inside the app (not found in /poster; Play Store asks for it).
6. Support: where a new user asks, who answers, in what time.
7. First day of a new user: from download to the first real use with little typing.

## F. So simple that anybody can run it (owner, 26 Dec 2026)
1. Every feature in one order, by what the person wants to do: customers, sell and bill, posts and videos, website, team, set-up. The same names everywhere.
2. One screen, one job, one big button; the rest under "More options". Plain words, Hindi and English, no technical word.
3. Home shows only today's work and the next step. Tools of other trades step back, but stay in "All tools".
4. Nothing to search for: say it or type it ("make a bill") and the right screen opens.
5. Every empty screen says what it is for and how to begin; every mistake says what to do now.
6. The test: a person who has never seen the app does ten daily jobs alone on a phone; where they stop, we repair.

## Order of work
Step 1: A. Step 2: C and D together. Step 3: B1 to B9. Step 4: F over every screen. Step 5: E. Then one deploy, docs/FINAL-TEST.md, repairs, launch.
Each step: unit tests, a run against pretend services, both languages, phone and computer width, and a line in docs/HANDOFF.md.
