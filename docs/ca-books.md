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

## The pages

- `/poster/mobile/books` **Overview**: what has to be put right, cash and banks, who owes what, the year so far. Every figure opens its account.
- `/poster/mobile/books/ledger` any account with its running balance; `?view=day` the day book; without an account all accounts (trial balance).
- `/poster/mobile/books/entry` one entry with its two sides; its bank account or its head can be put right. New: money in, money out, cash ↔ bank,
  journal. A customer's money is written on the open bills, a supplier's on the purchases, an expense into Expenses.
- `/poster/mobile/books/bank` **Bank** (step 2, below).
- `/poster/mobile/books/dues` suppliers with open bills and days of credit, cheques with a date, salaries and loans.
- `/poster/mobile/books/setup` the first day, bank accounts, loans, machines, partners, own accounts, PAN and TAN.

### Bank

The owner downloads the account statement from the bank's site as Excel or CSV and adds the file. The app finds the columns by their headings and
by what stands under them (no list of banks); it checks every printed balance against the one before it and says which days are missing. When the
headings are not known, the owner says once which column is what. A PDF or a photo is refused with the reason: one wrong digit would go into
the books unseen. The file itself is not kept, only its lines. A line that is here already is never added again, however the files overlap.

- **To settle**: each line with what it most likely is: a payment that is in the books already (by amount, day, reference and name; several
  payments that came as one sum, a card machine's sum less its charges), a cheque that was written down, money that went out and came back, or
  something new (bank charges, interest, cash, an EMI split into interest and loan, an open bill, or "like the last time"). One tap confirms one
  line, one tap all clear ones. "Something else": a new entry, a payment of the books, or leave it out. A choice by hand is remembered for the
  next line of that kind (by the UPI address, else the words of the bank).
- What is confirmed is **written where the app keeps such money**: a customer's payment on the bill, a supplier's on the purchase, an expense into
  Expenses, the rest as an entry. A line whose entry is cancelled later stands under To settle again.
- **Done**: what each line is; "Take back" undoes exactly what the line wrote.
- **Compare** (bank reconciliation): books − not seen at the bank yet + lines still open + lines left out + written on a later day + lines missing
  in the statements + difference on the first day = the bank's own balance, on any day. The opening balance can be taken from the bank there.
- **Files**: the statements read in; one read in by mistake can be removed while none of its lines is settled.

Not done on purpose: GST inside bank charges is not taken as credit (it needs the bank's GST invoice); a salary paid by bank is first marked as
paid on the slip, then the line finds it.

Who may open them: the owner; a person of the shop with the rights "reports" and "cost price" may look; with "expenses" also write.

## Code

`src/lib/books.ts` (engine) with `books-accounts.ts` (accounts), `books-assets.ts` (loans, depreciation, years), `books-stock.ts` (stock on a day),
`books-statements.ts`, `books-setup.ts` (what may be saved), `sheet-read.ts` (CSV, XLS, XLSX and what banks call Excel), `books-bank-read.ts` (a
statement's columns and lines), `books-bank.ts` (proposals, reconciliation), `books-bank-view.ts`, `books-bank-server.ts`, `books-view.ts` and `books-words.ts` (as the screens show it), `books-law.ts` (**every
rate, limit, form number and date of law, with its source**), `books-server.ts` and `books-money.ts` (database), `src/app/api/mobile/books/`.
Tests: `src/lib/books*.test.mjs` on a made-up shop (`books-sample.mjs`) and a database in memory made from the migrations (`books-db.mjs`).

## What was checked, and what was not

Checked: every entry and every trial balance adds up to zero in paise; the GST of the books equals the GST page's; the profit equals the present
profit report, or the difference is explained line by line; the server finds the same books in a real Postgres made from the migrations
(0144 run twice there); every button writes once. The pages were looked at in phone and computer width, Hindi and English, with a made-up shop.

Bank: 23 layouts of made-up statements (separate columns, one amount with Dr/Cr, minus signs, two-digit years, balances with Cr, old and new
Excel, web pages named .xls); real workbooks of other kinds were read and compared with an independent reader. On six made-up shops with 2,123
lines 83% were called clear and every one of these was right. Reading in twice, at the same moment too, adds nothing; two taps write once; taking
everything back leaves the same balances as before (also in a real Postgres).

**Not** tested: with a real shop's data or on the live site; the migration on the real database; **a real bank's own statement file** (none was
at hand: the layouts are made after what banks are known to give).

Known limits: money given back on a repair job empties the job's list of payments, so that advance also leaves the books on the day it came.
A payment to a supplier written with one tap on a purchase has no way of payment: the page asks for it.
