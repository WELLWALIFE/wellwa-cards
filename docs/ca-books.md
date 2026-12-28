# Books for the CA (Bills & accounts → "Books for your CA")

The app keeps the books and prepares everything; the owner's CA checks, corrects, locks and signs. The app never says "audited" or "filed".
Plan it belongs to: `docs/business-360.md`. Tables: `supabase/migrations/0144_books.sql` (on the live database since 28 Dec 2026, 21:37 IST; live since 23:34 IST; where it is not run, every page of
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
| Expense | its account Dr, cash or bank Cr (whatever words its reference has); the head can be changed on the entry |
| Salary slip | salary Dr, staff and PF Cr; the payment when the slip is paid. An advance comes off up to what was earned after the cuts, and only one that the books knew of when the slip was written or paid; the rest of it stays with the worker |
| Loan with EMI, machine with depreciation | by themselves, from what stands in Settings of the books. Money paid back or drawn outside the EMIs counts: the interest runs on what is left, and with nothing left there is no EMI. "Closed on" ends them; so does putting the loan away |
| Old phone taken in exchange | goods Dr, customer Cr. When its bill is cancelled the phone leaves the stock and its purchase is marked cancelled, so the books keep nothing of it (`lib/mobile-exchange.ts`, from 29 Dec 2026; a phone that is sold already stops the cancel, "Return items" pays its value back). A bill cancelled before that day, or one with a debit note or voucher on the purchase: the value is owed to the customer ("Suppliers to pay"), until money is given or the phone goes back with a debit note |
| TDS kept back from a payment | "TDS to deposit" Cr; against it the payment itself went out smaller, or the expense was larger, or the person owes it until the next payment |
| Challan of TDS | "TDS to deposit" Dr, interest and late fee Dr, bank Cr |
| TDS a customer kept back | "TDS others kept back" Dr, customer Cr: the bill is settled with it |
| Closing stock | from the item list, counted back to the day, at cost |

The first day of the books: dues of customers and suppliers of older papers come in by themselves, stock from the item list, GST from the GST
page; cash, bank and the rest are typed once. What is left over is the owner's capital (one owner, HUF); for a firm or a company it is shown as
a difference to be put right.

Every account of the groups Capital and Reserves stands on a line of the balance sheet, the ones made by hand too. Lines are rounded so that both sides still meet; a gap that is
more than rounding is never spread: it stands as "Difference: the two sides do not agree", and "Not final yet" says that it is the app's fault.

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
- `/poster/mobile/books/company` **Company** (step 7, below): only when the business is a private limited company.
- `/poster/mobile/books/ca` **CA** (step 4, below).
- `/poster/mobile/books/setup` the first day, bank accounts, loans, machines, partners, own accounts, name and PAN.

### Bank

The owner downloads the account statement from the bank's site as Excel or CSV and adds the file. The app finds the columns by their headings and
by what stands under them (no list of banks); it checks every printed balance against the one before it and says which days are missing. When the
headings are not known, the owner says once which column is what. A PDF or a photo is refused with the reason: one wrong digit would go into
the books unseen. The file itself is not kept, only its lines. A line that is here already is never added again, however the files overlap.
An Excel set to America that had the file open turns day and month round (1 December becomes 12 January, 13 December stays a text): where the
texts beside the dates prove it, it is put right and said; where all dates only stand on the same day of different months, it is said. A minus in
the column of withdrawals is money that came back, unless the bank prints all of them so.

- **To settle**: each line with what it most likely is: a payment that is in the books already (by amount, day, reference and name; several
  payments that came as one sum, a card machine's sum less its charges), a cheque that was written down, money that went out and came back, or
  something new (bank charges, interest, cash, an EMI split into interest and loan, an open bill, or "like the last time"). One tap confirms one
  line, one tap all clear ones. "Something else": a new entry, a payment of the books, or leave it out. A choice by hand is remembered for the
  next line of that kind (by the UPI address, else the words of the bank).
- **Clear** is only what a bank itself writes: words of its own charges (`FEES` in `books-bank.ts`) with no other word beside them, up to ₹2,000, and
  nothing that was sent to or by somebody. "Labour charges" in a UPI payment, a cash withdrawal with its charge in one sum and the like are asked.
- **A loan paid by hand**: a month's interest is taken once for each loan and calendar month, also when a little is paid every day; the rest lowers the loan.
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
| Goods at the end | the item list counted back to the day: counted goods first in, first out, goods with an IMEI each at its own cost, without the GST taken as credit; or the value counted on 31 March; in a locked month what its lock kept |
| Depreciation | per machine: income-tax rate on the value left, or the years of the Companies Act (`books-law.ts`); it is written on 31 March or on the day of sale, so a running year has none yet |
| Loans within a year / later | from the plan of the EMIs; a loan without EMI as chosen in Settings ("within a year, or whenever they ask" / "later") |
| Micro and small suppliers | from the mark on the supplier (Dues → the supplier → "Micro or small enterprise?") |
| Earnings per share | profit after tax by the average number of shares of the year, from "Company" → "People and shares"; empty until the shares are written there |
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
  written, a purchase with its goods; the entry says so. What a setting would change (an own account, the way "card" goes to a bank) counts from the first open day only. Opening a month
  again needs a reason; it stays in the history.
- **What a lock keeps**, because no paper says it: the worth of the goods at the end of the month, what each salary slip took of an advance, and with the first lock the goods of the first
  morning (they go among the balances of the first day). So a stocktake, a cost or a new item put on the list later changes no locked month: the shortage is a loss after the lock,
  and "Not final yet" names it. Refused in a locked month: cancelling a bill with money on it from before the bill (a line of the bank), removing the payment of a salary slip,
  figures of a slip even when the amount paid out stays the same, an item that turns from goods into a service, an own account that goes into another group, another state of the shop
  (it would turn CGST and SGST into IGST on the old bills), a loan taken back whose EMIs would come again.
- **A month with a filed GST return** was closed for GST before, and stays so. It is not locked for the books by that alone (salary, rent and the bank come later than the
  return); the page says that it is filed and can be locked now. A lock closes it for GST too.
- **File of the year**: one ZIP, written while it is sent: final accounts, every account, cash and bank books, day book, customers and suppliers one by one,
  lists by age, the four sheets of the year end, goods, machines, GST month by month, bank lines with what each one is, registers of sales, purchases, expenses and salaries, the files for Tally,
  months with their ticks, questions, history, the photos added to purchases and expenses, the documents kept in the app, and for a company the folder "11 Company papers"
  (report, notices and minutes as Word files, lists of shareholders and directors, figures for the two yearly forms). What could not be put in is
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

### Company

Only for a private limited company (also a One Person Company, OPC). Six parts, one at a time (`?r=`). All papers are **drafts in English**, as PDF and as Word file; what is still missing is
marked yellow in the paper and named on the page. The app gives nothing to the Registrar, sends nothing and signs nothing.

- **Dates**: what has to be done by which day: Board meetings, the yearly members' meeting (AGM), AOC-4, MGT-7A or MGT-7, ADT-1, DPT-3, MSME-1, PAS-6 (only when the company is not small), KYC of the
  directors, DIR-12 and MGT-14 after a decision, paying out a dividend, and the first steps of a new company. Each with its rule, the days left, the extra time of a circular, and the fee of ₹100 a day once it
  is late. It is done when somebody writes the day and the number of the receipt; that can be taken back. The Overview has one line with the number of late and near ones.
- **People and shares**: directors (DIN, days in office, KYC), shareholders, relatives; first shares, new ones, bonus shares, transfers and buy-back. Who holds how many shares on any day comes from this register; nobody can
  give away more than they have. List of shareholders and directors of any day and the register of movements, as PDF and Excel.
- **Meetings**: Board meeting, AGM, another members' meeting. One chooses what is decided (21 kinds, from "Approve the accounts" and "Loan from a bank" to own words); notice, notes, resolutions and minutes
  come from that, with the names, shares, auditor and figures that stand in the app. It says when the notice has to go out, when there is no quorum, when the consent to a shorter notice is
  needed (its draft is there) and by when the minutes have to be written.
- **Directors' report**: the draft of the year. What only people know is asked once, with the usual answer beside it; the same answers go into the notes to the accounts and into the forms. Every part can be
  replaced by own words.
- **Forms**: the figures for AOC-4 and MGT-7A / MGT-7 in the order of the forms, in full rupees, with a list of what is missing and where it is typed; PDF and Excel. The CA or CS fills in the forms on the site of the Ministry.
- **The company**: CIN, day of incorporation, registered office, shares, work, auditor, whose money the loans are. Typed once, it stands on every paper. At the end: "What your CA or CS should check" (`CO_CHECK`).

For a company the final accounts carry more notes: share capital with who holds it, the eleven ratios with last year and the reason of a large change, the additional regulatory information, dues to micro and small
enterprises. The CA's login may do all of it like the owner; every change stands in the history. A locked month does not stop these papers: they change no figure of the books.
Kept in `ms_books.setup.co` (the company), `ms_book_company` (people, shares, meetings) and `ms_book_years.data.co` (the answers of a year).

| Figure | Where it comes from |
|---|---|
| Days, limits, fee, numbers of the rules | `books-law.ts` only (`CO_LAW`, `CO_DAYS`, `SMALL_CO` …), with the source and the day it was read |
| Last day of a form | the day of the meeting that was held and n − 1 days; no meeting yet: its own last day, marked as a guess |
| Small company or not | paid-up capital and the sales of the year before; a group company never; the CA's own word goes first |
| Accounts in the report and the forms | the final accounts of the books; what was typed for the year before |
| Meetings and who came | the meetings marked as held |
| Pay of a director | the salary slips of the same name, until somebody types the sum |
| Loans by lender | the loans of the books, the lender from the name of the account or as chosen under "The company" |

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
the tax), `books-year-facts.ts` (everything of a year at once), `books-match.ts`, `books-itr.ts`, `books-audit.ts`, `books-year-view.ts`, `books-year-server.ts`, `books-co.ts` (a company, its people, shares and meetings), `books-co-dates.ts`,
`books-co-facts.ts` (what all papers of a year stand on), `books-co-items.ts` (what a meeting decides), `books-co-papers.ts` (notice, minutes, consent), `books-co-asks.ts`, `books-co-report.ts` (directors' report), `books-co-notes.ts` (notes to the
accounts, lists of people), `books-co-forms.ts` (AOC-4, MGT-7A), `books-co-words.ts`, `books-co-trace.ts`, `books-co-view.ts`, `books-co-server.ts`, `doc-blocks.ts` and `doc-write.ts` (a paper of words for screen, PDF and Word), `books-law.ts` (**every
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

Company: with a made-up private company, a One Person Company and one that is not small; days, holdings, earnings per share, attendance and two of the eleven ratios were worked out by hand for the tests; every kind of
decision was written into a notice and into minutes; the same tap twice writes once, two people who answer at the same moment lose nothing; the same in a real Postgres. The Word files (report, notice and minutes) were opened in Word 16 without a repair message. Every
kind of printed sheet of all seven steps was made as a PDF with the PC's Chrome and looked at page by page; the columns now follow the longest number, so that amounts of crores and dates are never cut.

Together with the main branch: on 28 December 2026 this branch was put together with `claude/dreamy-faraday-0864zl` (f7a26b52) in a scratch folder. Types, all 1,784 tests and a production build with
made-up settings go through. In that build 53 pages and tabs were opened in computer width in English and 46 of them in phone width in Hindi: no error, nothing wider than the screen, no Hindi word left in the
English. Excel, Word, Tally and the file of the year came; the text file for TDS rightly asked for the TAN that was not typed; a PDF needs the server's browser, which is not there. Two places need a hand when
merging: the imports of `src/app/api/biz/route.ts` (keep both sides) and `save()` in `src/app/poster/biz/[kind]/page.tsx` (take the main branch's lines).

Engine, after an independent check on 28 December 2026: own accounts of capital and reserves in the balance sheet, salary with a large or a late advance, a loan paid back early, goods and costs put right after a lock,
purchases typed late, an old phone whose bill was cancelled, the month of a slip ("Mayank Nov 2026" had counted as May), a machine first used in a later year, and the ways into a locked month listed above. Each has a
test that fails on the code before. Thirty made-up shops of all five kinds were run through the old and the new code: an advance given in December and 23 old phones of cancelled bills come out differently, as they
should; without these two all 53,089 entries, trial balances, profits, balance sheets, dues and lists of goods are the same to the letter.

**Not** tested: with a real shop's data; **a real bank's own statement file** (none was
at hand: the layouts are made after what banks are known to give); a CA's own sign-in with a real account (the logins of the checks were made up).
The migration 0144 was run on the live database on 28 December 2026, 21:37 IST (17 empty tables, nothing else changed).

**Read a second time (28 December 2026, evening), by two who had not written it.** The bank side: 210a2dbe. The income tax: 03136ce5 (cash for
transport up to ₹35,000 for goods vehicles; PF / ESI and bills of small suppliers of an earlier year added back once, off again in the year they
are paid; TDS paid in after the return's last day; a machine not used by 31 March; the interest and the fee of a late return; this year's loss
from a house; partners' interest without a name; the minimum tax of a company just above a step; sales written by hand; the audit's day of an
LLP; "no audit" as a question for a part year; Schedule AL from ₹1 crore; years before 2025-26 without income tax). The books and the balance
sheet: bdcf3417, joined as 54b87f7d (the paragraph above). All of it live since 28 December 2026, 23:34 IST. Every fault was shown with a failing test first. The company papers: the dates read a second time with
every figure right, the forms and the drafts read once more without a test.
Left open by the second reading of the tax, read in the code and not changed: the word "loss" in s. 58(4) and how a partly paid PF month is split (here
pro rata) are for the CA; the yearly limits of TDS when the books begin in the middle of a year; TDS on property with a stamp value or several buyers;
TDS kept back in March on earlier payments; a partner's salary without a partner's name still counts within the limit; a customer's payment written by
hand is tied to no bill and stays "other" in the turnover; the CA pack of a year before 2025-26 still holds the return and audit sheets
(`books-pack-server.ts`); TDS on buying a machine may count as an expense without TDS (`ofCosts` in `books-disallow.ts`, not proven).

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

For a company the CA or CS has to look at the points under "The company" → "What your CA or CS should check", and above all:

- the words of every draft: they are the app's own, on the words of the Act and of the Secretarial Standards; the company's articles may ask for something else (notice, quorum, proxies). The easier rules
  for private companies hold only when the company has given its accounts and annual return in time;
- the days and years that the texts leave open: whether the day of a meeting counts, from which year the limits of the small company hold (₹10 crore capital, ₹100 crore sales), MGT-8 for a small company with sales of
  ₹50 crore, MGT-7A of an OPC, KYC of directors whose last one is from before April 2025, ADT-1 for the first auditor, PAS-6;
- what the app does not remind of: DIR-12 when only the function of a director changes, PAS-3 for new shares (only a hint, without a day), charges on assets for a loan (CHG-1), stamp duty on share certificates;
- rates of depreciation: a company's own accounts go by the years of use (Schedule II). When a machine stands at the income-tax rates, the page says so under "Not final yet".

A Bill that changes the company law was before Parliament on 28 December 2026: read `CO_LAW` again before a release.

For the owner, once: AOC-4 asks for the place and the internet address of the server that keeps the books of a company, and rule 46(8) wants books that are kept on a computer to be open in India at any time, with a daily copy on a server in India. The audit sheet and the figures for AOC-4 therefore ask where the
server of Shubhora and its daily copy stand. **This has to be answered by the owner once** (then it can be written into both).

Known limits of TDS: salaries are worked out with the new tax regime only; Form 138 of the last quarter has no text file (its layout is not published), only Excel; payments to people
abroad are left to the CA (Form 144); goods sent back are not taken off the amount; the older cash summary of the shop still shows the whole expense when tax was kept back from it.
Certificates (Form 130, 131, 133) are downloaded from the department's site.

What it costs the database: each page reads the shop's papers anew, 27 to 31 questions; for a shop with 473 bills, 104 purchases and 132 expenses 428 KB, about 32 KB packed. Ten times as many papers, about ten times as much.

Known limits: as long as no month is locked, the goods of the first morning are worked back from today's list, so pieces that are missing at a stocktake are missing from the start and are no loss: the list keeps
only today's count, and in the first weeks a shop still types the goods it had before. Whoever wants a shortage to show writes the value of the first day (Settings of the books; best the one of last year's balance sheet) or locks the first month; until then "Not final yet" says so. The day of a
stocktake is not kept either: after a lock its loss counts in the open days as a whole.
The closing stock counts in the profit at the end of a year, not month by month. Opened again, a March whose goods only the lock had written down follows the item list again (a value that was counted and typed stays).
A photo can be added in a locked month, not removed. The bills themselves are not in the ZIP as PDF, only
their links. Money given back on a repair job empties the job's list of payments, so that advance also leaves the books on the day it came.
A payment to a supplier written with one tap on a purchase has no way of payment: the page asks for it.
