# Set-up: one list, a start and a finish (plan, 30 Dec 2026)

Owner, 30 Dec 2026: "Set-up is complete when I have nothing left to do. Today I myself do not understand what to fill where,
so how will a new person? Main headings (website, WhatsApp, domain…), each thing with a short why, skippable, a clear start
and a clear finish." The owner said yes the same day: BUILT 30 Dec 2026, what it became is in docs/HANDOFF.md ("one Set-up").
Below is the plan as it was written, and the inventory it rests on (section 1 is how it was BEFORE).

## 1. What is there today (read in code, 30 Dec 2026)

Three lists, which do not agree:
- `/poster/setup/all` (`src/lib/setup-all.ts`, 40 lines, 8 groups). Only TEN count for "Ready for customers"
  (business, mobile, whatsapp, who, training, hours, website, bills, google, posts). 16 lines have a status but are not
  counted; 14 lines have no status at all (profiles, address, sources, integrations, crm, auto, rate, calls, ads, seo,
  language, plan, password, delete). No skip.
- `/poster/setup` (`src/lib/journey.ts`, 8 steps: you, business, card, website, products, poster, social, whatsapp).
- Home's 7 first steps (`src/lib/first-steps.ts`): each can be skipped.

Not on any list, although a tool stops without it: GST on + GSTIN, HSN on items, seller legal name / address / PIN,
own GSP keys (e-invoice, e-way), GST portal username (filing), books' first day and opening balances, bank accounts,
PAN / TAN, CA login, Razorpay account being activated, own domain's DNS state, Search Console code, Meta ad account
and its payment method, "Manage ads" permission, Google review link (kept only on one phone today), official WhatsApp
API number, Phone AI's Twilio / Exotel account, credits, partner KYC.

Helpers to build on: `setupFacts` (`lib/setup-state-server.ts`), `useSetup`, `setupView`; the AI Manager's own
"what is missing" with a one-line why (`lib/gm-file-calc.ts`); the bar "Back to Set-up · Next"
(`components/poster/setup-next-bar.tsx`).

## 2. The rules of the new Set-up

1. ONE list. Home, `/poster/setup`, `/poster/setup/all`, every tool's "do this first" message and the AI Manager read
   the same registry. The other two lists go.
2. EVERY line counts. A line is in one of five states:
   Done (seen in the data, never by a tap alone) · To do · Skipped by the owner (can be opened again) ·
   Not for this account (hidden: no add-on, staff login) · Waits on Shubhora or on a plan (shown, said plainly, not
   held against the owner).
3. "Set-up complete" only when no line is To do. With skips it says "Complete · 3 skipped", never plain "Complete".
4. A whole heading can be closed with one answer: "Do you make bills here? Yes / Not now". "Not now" skips its lines.
5. Every line says four things, short: what it is · why (one line: what starts working) · what to keep at hand
   (GST number, the phone with WhatsApp, the domain seller's login) · about how long.
6. A start and a finish: headings are numbered, one big button "Next: …" always goes to the first line still to do,
   and the top shows "12 of 31 done". After the last line: the finish screen with what now runs by itself.
7. Coming from a tool ("Connect WhatsApp first") opens that same line and returns to the tool afterwards.
8. Nothing that sends or charges is switched on by Set-up itself: a switch stays the owner's tap.

## 3. The headings and their lines

(R = the tools under it do not work without it. O = works without, better with. New = no line exists today.)

1. **You and your business** — name, login mobile, email, photo (R) · business name, kind of work, city (R) ·
   address, map, opening hours, About, areas served (O; SEO and the AI's answers use them).
2. **Brand** — logo, colours (O) · language of the posts, tone, who the customers are, why people pick you (O; posters,
   month plan, stickers, jingle read them) · name and photo on posters.
3. **Products or services** — at least one with price (R for bills by item, website cart) · photo on each (R for Pro
   video) · three or more, two reviews (O; Premium website).
4. **Card and website** — card made (R for share links, AI training, bookings, leave / hiring links) · website on ·
   design · photos · booking hours (default 9 to 8) · social links.
5. **Web address and Google search** — own link name · own domain: bought, DNS records added, live (New: status) ·
   SEO details (New: status) · Search Console code (New).
6. **WhatsApp** — number linked by QR (R for AI replies, sending bills, offers, festival wishes, Status) · who answers
   (AI / me) · AI training · keyword replies (O) · official WhatsApp API number (O, New; broadcasts and templates).
7. **Facebook, Instagram, Google** — Facebook Page · Instagram professional account linked to the Page · Google Business
   Profile · auto-post switch and time · Google review link (New; to be kept with the account, not on one phone) ·
   for ads: Meta ad account, payment method on it, "Manage ads" permission (New).
8. **Bills and payment** — shop name, address, phone, terms on the bill · UPI id (payment QR) · bill design, paper,
   number prefix (defaults exist) · own Razorpay keys AND the Razorpay account activated (New: second half) ·
   items with price · repeat bills · reminder days, collection hour (O).
9. **GST, books and CA** — all New — GST on + GSTIN · HSN and GST % on items · legal name, address, PIN (e-invoice) ·
   own GSP keys (e-invoice / e-way; only who needs it) · GST portal username (filing; off until the owner picks a
   provider) · books: first day, cash and bank balance, opening dues and stock, entity, PAN · bank accounts ·
   TAN and signatory (TDS; only who deducts) · company details (companies only) · CA login.
10. **Staff and AI Manager** — staff people and their rights · AI Manager's six steps (its number, owner's number,
    teams, people, what to watch, on) · Phone AI: own Twilio / Exotel account, number, keys, webhooks (New).
11. **CRM** — lead sources · integrations (Google Form, ChatGPT / Claude) · follow-ups (off by default) · automations.
12. **For your trade** — only when Shubhora has switched the add-on on: jewellery settings and today's rate; orders
    and job cards (steps, kinds of work, one test order).
13. **Account and this phone** — notifications · language · plan and credits (New: credits; videos, photoshoot, logo
    sets need them) · password · partner KYC and bank (partners only).
14. **Government papers (guide)** — Udyam, GST registration, FSSAI, Shop Act, trademark: outside the app, from
    `/poster/outside`. Each: "I have it / Not needed / Show me how". O; never blocks "complete".

Videos: no set-up of their own. They need credits (13) and, for Pro video, a product with a photo (3). Said once on
the Videos heading of the tools list, not as a Set-up line.

## 4. Build order (each step finished before the next; ONE deploy at the end)

A. Registry: `setup-all.ts` gets the new headings, about 22 new lines, and on every line: why, keep-at-hand, minutes,
   R / O, which tools need it.
B. Facts: a real status for the 14 lines that have none and for the new ones (`setup-state-server.ts`), from data.
C. Skip, kept with the account (`owner_prefs`), per line and per heading; "open again".
D. The screen: progress, numbered headings that open, "Next", the finish screen. Phone first.
E. One list everywhere: `/poster/setup` and Home's steps read the registry; Home shows ONE line
   ("Set-up: 12 of 31 · next: link WhatsApp").
F. Tools: every "do X first" message opens the same line and comes back.
G. AI Manager: its "what is missing" reads the registry, so "what is left in my set-up?" gets the same answer.
H. Tests of the count and the states, a look at phone width, signed-in test in @Next_Level, then one deploy.

## 5. For the owner to decide

1. Is "Complete · 3 skipped" right, or must a skipped line keep the set-up open?
2. Are the 14 headings and their order right?
3. Government papers: inside Set-up as a guide (as written), or left out?

## 6. Not known when this was written

Whether the GST filing provider keys and migrations 0143, 0147, 0149, 0152, 0154, 0155 are live; which server flags
are on (AD_PIPELINE_V2, live browser); where the WhatsApp link state is stored; the no-card screen of the website
editor; whether Courses, Events and Rentals each need the public link.
