# Books for the CA (Bills & accounts → "Books for your CA")

The app keeps the books and prepares everything; the owner's CA checks, corrects, locks and signs. The app never says "audited" or "filed".
Plan it belongs to: `docs/business-360.md`. Tables: `supabase/migrations/0144_books.sql` (**not run anywhere yet**; until it is, every page of
the books opens with one line, "This page is being switched on", and everything else works as before).

## How the numbers are made

Double entry is worked out **when a page is opened**, from the papers that are already there. Nothing is copied into a ledger table, so a bill
that is changed or cancelled is right in the books at once and nothing is typed twice. Only what the app cannot know is stored: the balances of
the first day, bank accounts, loans, machines and furniture, partners, entries by hand, cheques with a later date.

| In the app | In the books |
|---|---|
| Bill | customer Dr, sales or service income Cr, output GST Cr (by the GST page's own rules), rounding |
| Return (credit note) | the same the other way; money given back separately |
| Money on a bill, advance receipt, repair advance | cash or bank Dr, customer Cr, on the day it came |
| Purchase | goods Dr, GST credit Dr (only with the supplier's GSTIN and GST details), supplier Cr |
| Payment to a supplier | supplier Dr, cash or bank Cr; without a way of payment it is taken as cash and listed under "To put right" |
| Debit note | supplier Dr, purchase return and GST credit Cr |
| Expense | its account Dr, cash or bank Cr; the head can be changed on the entry |
| Salary slip | salary Dr, staff and PF Cr; the payment when the slip is paid |
| Loan with EMI, machine with depreciation | by themselves, from what stands in Settings of the books |
| Closing stock | from the item list, counted back to the day, at cost |

The first day of the books: dues of customers and suppliers of older papers come in by themselves, stock from the item list, GST from the GST
page; cash, bank and the rest are typed once. What is left over is the owner's capital (one owner, HUF); for a firm or a company it is shown as
a difference to be put right.

## The pages (step 1)

- `/poster/mobile/books` **Overview**: what has to be put right, cash and banks, who owes what, the year so far. Every figure opens its account.
- `/poster/mobile/books/ledger` any account with its running balance; `?view=day` the day book; without an account all accounts (trial balance).
- `/poster/mobile/books/entry` one entry with its two sides; its bank account or its head can be put right. New: money in, money out, cash ↔ bank,
  journal. A customer's money is written on the open bills, a supplier's on the purchases, an expense into Expenses.
- `/poster/mobile/books/dues` suppliers with open bills and days of credit, cheques with a date, salaries and loans.
- `/poster/mobile/books/setup` the first day, bank accounts, loans, machines, partners, own accounts, PAN and TAN.

Who may open them: the owner; a person of the shop with the rights "reports" and "cost price" may look; with "expenses" also write.

## Code

`src/lib/books.ts` (engine) with `books-accounts.ts` (accounts), `books-assets.ts` (loans, depreciation, years), `books-stock.ts` (stock on a day),
`books-statements.ts`, `books-setup.ts` (what may be saved), `books-view.ts` and `books-words.ts` (as the screens show it), `books-law.ts` (**every
rate, limit, form number and date of law, with its source**), `books-server.ts` and `books-money.ts` (database), `src/app/api/mobile/books/`.
Tests: `src/lib/books*.test.mjs` on a made-up shop (`books-sample.mjs`) and a database in memory made from the migrations (`books-db.mjs`).

## What was checked, and what was not

Checked: every entry and every trial balance adds up to zero in paise; the GST of the books equals the GST page's; the profit equals the present
profit report, or the difference is explained line by line; the server finds the same books in a real Postgres made from the migrations
(0144 run twice there); every button writes once. The pages were looked at in phone and computer width, Hindi and English, with a made-up shop.

**Not** tested: with a real shop's data or on the live site; the migration on the real database.

Known limits: money given back on a repair job empties the job's list of payments, so that advance also leaves the books on the day it came.
A payment to a supplier written with one tap on a purchase has no way of payment: the page asks for it.
