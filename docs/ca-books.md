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
| TDS kept back from a payment | "TDS to deposit" Cr; against it the payment itself went out smaller, or the expense was larger, or the person owes it until the next payment |
| Challan of TDS | "TDS to deposit" Dr, interest and late fee Dr, bank Cr |
| TDS a customer kept back | "TDS others kept back" Dr, customer Cr: the bill is settled with it |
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
- `/poster/mobile/books/reports` **Reports** (step 3, below).
- `/poster/mobile/books/dues` suppliers with open bills, days of credit and the mark "micro or small enterprise" (then the law's 15 or at most 45 days count), cheques with a date,
  salaries and loans.
- `/poster/mobile/books/tds` **TDS** (step 5, below).
- `/poster/mobile/books/year` **Year end** (step 6, below).
- `/poster/mobile/books/ca` **CA** (step 4, below).
- `/poster/mobile/books/setup` the first day, bank accounts, loans, machines, partners, own accounts, PAN.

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

### Reports

One list; `?r=` opens one report, for a year (1 April to 31 March) and up to a day of it.

- **Profit and loss** and **Balance sheet**, last year beside this year, in whole rupees. A company has every line of Schedule III, Division I of the
  Companies Act (empty lines only when asked for on the screen, always in the PDF); one owner, HUF, firm and LLP have the formats of the ICAI's
  guidance notes, with only the lines that carry a figure. A line opens into its accounts, an account into its entries. An account that belongs on
  another line can be put there; this is kept, for the PDF and Excel too. "Not final yet" says what stops the figures from being the last ones: the
  year still runs, money not sorted, opening balances that do not agree, cash below zero, a partner without a share.
- **Why this is not the profit of the profit report**: every reason with its amount, to the paisa.
- **Last year's figures** are asked once, for the year before the books in the app, to stand beside the first year.
- **Cash book, bank book, any account, day book, trial balance** are the pages of `/ledger`; each has PDF and Excel for the days chosen there.
- **Customers and suppliers by age** (from the bill's date; money without a bill's name goes to the oldest bill), **goods at cost**, **machines and
  depreciation**. After 31 March the value of the goods can be written as they were counted: balance sheet, profit and the next year then use it.
- **Files for Tally**: 1. the accounts with the opening balances of the year, 2. the entries of the chosen days, every customer and supplier as an
  account of its own. The older file with sales only (Reports of the shop) is as it was.

| Figure | Where it comes from |
|---|---|
| Goods at the end | the item list counted back to the day: counted goods first in, first out, goods with an IMEI each at its own cost, without the GST taken as credit; or the value counted on 31 March |
| Depreciation | per machine: income-tax rate on the value left, or the years of the Companies Act (`books-law.ts`); it is written on 31 March or on the day of sale, so a running year has none yet |
| Loans within a year / later | from the plan of the EMIs; a loan without EMI as chosen in Settings ("within a year, or whenever they ask" / "later") |
| Micro and small suppliers | from the mark on the supplier (Dues → the supplier → "Micro or small enterprise?") |
| Earnings per share | empty until the shares are entered (company step) |
| Money the owner of a company took out | a short-term loan given by the company, never less capital: the CA has to look at it |

The files are in English. The PDF of a year has the balance sheet, profit and loss, note 1 (how the accounts are made), the notes, depreciation and
both lists by age; under both statements are empty places for the signatures of the business and of the CA. For a company the amounts stand in
hundreds (thousands or lakhs can be chosen), for others in whole rupees; Excel has every amount to the paisa. Rounded figures still add up: the
rest goes to the largest lines, never into the profit or the opening capital.

### CA

The owner gives the CA a login on the page "Add staff" (`/poster/staff`) with the one tick "The CA's work" (the button here opens that form with the tick set),
or the CA joins with the shop's code and gets the right "Books". Such a login sees all of the books and the papers behind them, and nothing else
of the shop: no billing, no price list, no messages. It writes only four things: questions, journal entries marked "CA", ticks and locks, and
the details of the year for the income tax (with the ticks on cash payments and on tax of the year before); each of them stands in the history.

- **Questions**: on an entry (at its foot) or in general. Who has to answer next stands on the card; "Settled" closes it; a question of the CA is closed by
  the CA. The owner sees the number of open ones in the one line of Bills & accounts and on the Overview of the books.
- **Months**: for each month what is still to be put right, open bank lines, open questions, the state of its GST return, who ticked it and whether something
  changed since then. Locking a month locks all months before it; the last month of a year locks the year. Only months that are over can be locked, by the
  owner or by the CA; the page says what is still open, and locks all the same when told to.
- **After a lock** nothing of those months can be changed any more, on any page of the shop: bills, returns, payments, purchases, expenses, vouchers, repair jobs, salary slips, bank
  lines, settings of the books and the GST figures typed by hand. A paper written later with a date of a locked month keeps its date and counts on the day it was
  written; the entry says so. What a setting would change (an own account, the way "card" goes to a bank) counts from the first open day only. Opening a month
  again needs a reason; it stays in the history.
- **A month with a filed GST return** was closed for GST before, and stays so. It is not locked for the books by that alone (salary, rent and the bank come later than the
  return); the page says that it is filed and can be locked now. A lock closes it for GST too.
- **File of the year**: one ZIP, written while it is sent: final accounts, every account, cash and bank books, day book, customers and suppliers one by one,
  lists by age, the four sheets of the year end, goods, machines, GST month by month, bank lines with what each one is, registers of sales, purchases, expenses and salaries, the files for Tally,
  months with their ticks, questions, history, the photos added to purchases and expenses, and the documents kept in the app. What could not be put in is
  named in `NOT IN HERE.txt`.
- **What was changed**: ticks, locks, opened months, accounts and first-day balances that were changed, by whom and when.

Photos: on a past purchase, on an expense and on every entry a photo or PDF can be kept (8 MB each, 12 on one entry); they are in the private store and open
for five minutes at a time.

### TDS

For payments from 1 April 2026 (Income-tax Act, 2025, tax year 2026-27). The app looks at every purchase, expense, entry by hand, partner's salary and
salary slip, and says when tax has to be kept back. It deposits nothing and files nothing. One list at a time:

- **To do**: what is late or waiting, in the order in which it has to be done: TAN or PAN missing, last year's sales (asked only when they decide something),
  what to deposit with its last day and the interest until today, statements to file, whose tax is to be kept back and how much, money paid for rent, work or fees
  without saying to whom, salaries with TDS, what changed after it was written. Every line can be finished where it stands. The Overview has one line with the number.
- **How the tax was kept back** is asked, because only the owner knows it: "I paid less" (the payment in the bank was smaller), "what is written is what I paid after TDS" (the real
  bill was larger), "it comes off the next payment", "no tax, but it is reported" (Form 121, nil certificate, transporter with ten or fewer lorries), "there is no TDS on this" with
  a reason. For a purchase the tax goes on the supplier's open bill. "Take it back" undoes exactly that.
- **Register**: every row with rate, PAN, code of the form, challan. TDS by hand and TCS taken from a buyer can be added; what customers kept back stands on top.
- **Challans**: one deposit for one or more months of the same form, companies apart; tax, interest, late fee, BSR code and challan number; the bank is written with it. A deposit
  that is in the books already (from the bank statement) is only told whose tax it was.
- **Quarters**: each statement (Form 138 salaries, 140 residents, 143 TCS) with its figures, last day, late fee and what is still missing; PDF, Excel, and a **text file** by the
  official layout. "Mark as filed" with the token number can be tapped by the owner or the CA; after that its rows are closed, and a later change of the books is shown.
- **People**: PAN, one person / company / firm, what they are usually paid for, lower rate by certificate, lives abroad, up to ten lorries; "always goes to this person" for an expense.
- **Your details**: TAN, PAN, who signs, address. Below it the points the CA has to check (`TDS_CHECK`).

"Money in" from a customer has the field "TDS the customer kept back": the bill is settled with both. The page of a payment has the link "TDS on this payment".

| Figure | Where it comes from |
|---|---|
| Limits, rates, codes, last days, interest, late fee | `books-law.ts` only, with the source and the day it was read |
| Whether a single owner or HUF has to keep back tax | sales of the year before: from the books, or typed; below the limit only Form 141 (high rent, very large contracts, property) |
| Amount the tax is counted on | the payment without the GST that stands separately on the bill; each payment once, also the earlier ones of the year when the yearly limit is passed |
| Tax of one row | rounded up to the whole rupee |
| Interest | 1 % a month for keeping back late, 1.5 % a month for depositing late, every calendar month touched, on the tax cut down to whole hundreds |
| Salary | the year's salary as it stands and will go on, new tax regime with the standard deduction, less what was kept back, by the months that are left |

### Year end

Five parts, one at a time (`?r=`), for a year of the books; each has PDF and Excel. The app files nothing and never says that something is audited.

- **What does not agree**: sales, GST and credit of the books beside the GST page, month by month; with a GSTR-2B file every rupee of the difference has its reason (not entered,
  not in the file yet, another month, another amount, no credit taken); months without a 2B file or without a filed GSTR-3B; each bank beside its statement; TDS and TCS of
  others beside Form 168 (the figure is typed); what the TDS page, the overview and the final accounts still ask for. Every line leads to its place. What agrees is said too.
- **Income tax**: from the profit in the books to the taxable income and the tax, line by line with the section: paid in cash above ₹10,000, dues to the State that are not paid, the
  workers' PF paid late, micro and small suppliers paid late, expenses without TDS, fines, depreciation at the rates of the income tax by block, partners' interest and pay up to the
  limit, losses of earlier years, other income. The other regime, and the presumptive scheme, stand beside it. Advance tax with its four dates, what is missing and the interest. While
  the year runs it is an estimate: the figures so far go on in the same way, or the profit that the owner expects is typed. The owner or the CA ticks a cash payment that the CA lets pass, and a payment of
  tax that belongs to the year before. Cash payments for which nobody wrote how they were paid stand at the end and are not counted.
- **ITR figures**: which form it is and why; the balance sheet and the profit and loss by the items of that form, each item with the accounts behind it; the items of the short form
  (ITR-4) when the presumptive scheme is chosen; the disallowed amounts of "Part A, Other information".
- **Tax audit**: whether one is needed and by which rule (sales, share of cash, profit below the presumptive one), and every clause of the form (Form 26, Part D; for 2025-26 Form 3CD): found in
  the books, nothing found, or for the CA and the owner to say. With its tables.
- **Details**: what the books cannot know: kind of work, regime, presumptive scheme, other income, losses brought forward, amounts to add or take off, values of the last depreciation
  chart, TDS by Form 168, tax paid outside the books, the day the return was filed. Typed once by the owner or the CA. It stays open after a lock, because the return comes later.

| Figure | Where it comes from |
|---|---|
| Rates, slabs, limits, sections, dates, clauses, items of the forms | `books-law.ts` only, with the source and the day it was read |
| Profit | the profit and loss of the books |
| Paid in cash | entries that went out of "cash" for a cost, by person and day; GST that came back is not part of the cost |
| Micro and small suppliers | bills open on 31 March past the law's day (15 days, or as agreed, at most 45), only of suppliers with the mark |
| Expenses without TDS | rows of the TDS page that are still open after the last day of the return, 30 % of them |
| Depreciation | blocks from the machines and furniture of the books; the value of 1 April typed from the last return goes first |
| Advance tax paid | entries on "Advance income tax paid", and payments typed under Details |

### Who may open them

Who may open them: the owner; a CA login; a person of the shop with the rights "reports" and "cost price" may look; with "expenses" also write.

## Code

`src/lib/books.ts` (engine) with `books-accounts.ts` (accounts), `books-assets.ts` (loans, depreciation, years), `books-stock.ts` (stock on a day),
`books-statements.ts`, `books-final.ts` (balance sheet and profit and loss in the official layouts), `books-ages.ts` (dues by age),
`books-report.ts` (every list as one table: the screen, the PDF and Excel are drawn from it), `books-print.ts` (PDF and Excel), `books-tally.ts`,
`books-file-server.ts`, `books-locks.ts`, `books-months.ts`, `books-ca.ts` (locks, what a month looks like, questions and history), `books-lock-server.ts` (the guard
that the other pages of the shop ask), `books-ca-server.ts`, `books-paper-server.ts` (photos), `books-pack.ts`, `books-pack-server.ts`, `zip-stream.ts` (the file of the year), `books-setup.ts` (what may be saved), `sheet-read.ts` (CSV, XLS, XLSX and what banks call Excel), `books-bank-read.ts` (a
statement's columns and lines), `books-bank.ts` (proposals, reconciliation), `books-bank-view.ts`, `books-bank-server.ts`, `books-view.ts` and `books-words.ts` (as the screens show it), `books-tds.ts` (whom TDS applies to, how much, rows, deposits, statements), `books-tds-dates.ts`, `books-tds-book.ts` (TDS in the
double entry), `books-tds-file.ts` (Excel, PDF and the text file), `books-tds-view.ts`, `books-tds-server.ts`, `books-tax.ts` (income tax of a year), `books-tax-in.ts` (what is typed for a year), `books-disallow.ts`, `books-blocks.ts`, `books-turnover.ts`, `books-income.ts`, `books-advance.ts` (from the profit to
the tax), `books-year-facts.ts` (everything of a year at once), `books-match.ts`, `books-itr.ts`, `books-audit.ts`, `books-year-view.ts`, `books-year-server.ts`, `books-law.ts` (**every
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

Statements: on made-up businesses of all five kinds and in every unit both sides of the balance sheet agree, every line is the sum of its accounts,
this year's start is last year's end, and the profit in the capital is the one at the foot of the profit and loss. The Excel files were read back;
the PDFs of a proprietor and a company were printed with Chrome and read page by page.

CA: with both kinds of login; a locked month was tried from every page that can change it; three answers to one question at the same moment all stay; the same in a
real Postgres. The ZIP was opened with two programs (Windows' own among them), its sums compared with the books and with the GST page.

TDS: on whole made-up shops with a deduction on every payment watched the register is the account, every entry adds up to zero and taking everything back leaves
the books as they were; three taps at the same moment write one row, two on a deposit one challan; the same in a real Postgres. The text file was held against the published
layout field by field.

Year end: on made-up businesses of all five kinds the items of the return are the final accounts to the rupee, the GST of every month is the one of the GST page to the paisa, and
every difference has its reason; taxes, instalments, interest, block values and limits were worked out by hand for the tests; the CA and the owner ticking at the same moment write once; the same in a
real Postgres. The PDFs were printed with Chrome and looked at.

**Not** tested: with a real shop's data or on the live site; the migration on the real database; **a real bank's own statement file** (none was
at hand: the layouts are made after what banks are known to give).

**The text file for the TDS statement in the department's own checking program (FVU 1.2)**: it is made after the official layout of 22 July 2026, but the program was not run;
the CA checks it there before filing. The Excel file has the same figures for typing them into the department's return program.

**The PDF through the app's own route** (the document was printed with the PC's Chrome; on the server the same function as for the print kit does it).
**The files for Tally in a real Tally**: they follow Tally's own samples, but how Tally reads the sign of an opening balance is not said there; try them
in a new, empty company first.

The owner's CA has to look at: the line each account stands on, depreciation (the rate or the years chosen for each machine), the goods' value on 31 March,
money taken out of a company, provisions that the app cannot know (gratuity, deferred tax, doubtful debts), and note 1.

For TDS the CA has to look at the ten points under "Your details" → "What your CA should check"; the rates rest on the Act and the Rules, some readings on two private sources only.

For the income tax the CA has to look at everything on "Year end" before a return is filed, above all: which account stands on which item of the form (the app's own reading; the forms for the
income of 2026-27 are not out yet, so the item numbers are those of the forms for 2025-26); suppliers who only trade, for whom it is not settled whether the rule for micro and small enterprises holds;
whether a low profit needs an audit in 2026-27 (the page puts it as a question); additional depreciation of makers, brought-forward losses and capital gains, which are only taken over as typed.

For the owner: rule 46(8) wants books that are kept on a computer to be open in India at any time, with a daily copy on a server in India. The audit sheet therefore asks where the
server of Shubhora and its daily copy stand. **This has to be answered by the owner once** (then it can be written into the sheet).

Known limits of TDS: salaries are worked out with the new tax regime only; Form 138 of the last quarter has no text file (its layout is not published), only Excel; payments to people
abroad are left to the CA (Form 144); goods sent back are not taken off the amount; the older cash summary of the shop still shows the whole expense when tax was kept back from it.
Certificates (Form 130, 131, 133) are downloaded from the department's site.

Known limits: the closing stock counts in the profit at the end of a year, not month by month. The value of the goods that a lock of March keeps stays as typed after the month
is opened again (it can be set back to the item list under Reports). A photo can be added in a locked month, not removed. The bills themselves are not in the ZIP as PDF, only
their links. Money given back on a repair job empties the job's list of payments, so that advance also leaves the books on the day it came.
A payment to a supplier written with one tap on a purchase has no way of payment: the page asks for it.
