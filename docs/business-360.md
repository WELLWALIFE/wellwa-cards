# The whole work of a company, day / month / year, against what the app has (27 Dec 2026)

Owner, 27 Dec 2026: one software that automates everything inside any business. Example given: goods are also sold on a challan; a PO must be made too.
"List everything." This is the list. Part 1 (papers) is LIVE since 27 Dec 2026 (f67b1b60, migration 0142; see docs/HANDOFF.md). Of part 2 the GST half is built
(28 Dec 2026, migration 0143: purchase GST, 3B figures, 2B matching, e-way bill and e-invoice as files, filing from the app through a paid provider — off until its keys are there);
its money half and the pack for the CA (part 5) are built on the branch `claude/ca-books-08530f` (28 Dec 2026, migration 0144, docs/ca-books.md), **not merged and not live yet**.
Parts 3, 4 and 6 are not built. The list was made from the code, not from screens.

## There already
Quotation (CRM, PDF) · estimate, accepted by the customer · GST bill, return / credit note, recurring bill, UPI and own Razorpay · udhaar and customer ledger ·
stock, barcode labels, stock count, transfer between branches · purchase and PO (**the PO goes only as WhatsApp text, no PDF paper**) · expenses · profit report,
GSTR-1 CSV, Tally XML · CRM, calls, bookings, complaints, repairs · team work, attendance, leave, duty roster, salary slip, hiring · approvals, documents with expiry, machines.

## Missing
**1 Papers: BUILT.** (Not in it: a separate packing slip; e-way bill is in part 2.) One engine, not ten screens: same party and lines, each paper made from the one before (quotation → order → challan → bill); in Bills & accounts.
Proforma invoice under its own name · sales order (customer's PO number and date, what is still to go) · delivery challan (sale to be billed later, job work, on approval, returnable, branch) ·
many challans → one bill · PO as a numbered PDF with GST, terms, delivery date · goods received note (ordered / came / short / broken) · receipt and payment voucher ·
debit note · packing slip · ship-to address, transporter, vehicle, LR number on bill and challan.
**2 Money and GST.** GST: BUILT (page Bills & accounts → GST, `/poster/mobile/gst`; src/lib/gst*.ts). To pay (GSTR-3B figures), sales (GSTR-1 file), purchases with their GST,
matching with the portal's GSTR-2B file, file the return. E-way bill and e-invoice as a file for the government's site. **Filing from the app needs an account with a GST company**
(written for Sandbox/Quicko; keys `GST_FILING_PROVIDER`, `GST_FILING_URL`, `GST_FILING_KEY`, `GST_FILING_SECRET`), the owner's own OTP each time, and never pays the tax; a company
(Pvt Ltd) can only send its figures from here and signs on the portal with its DSC. Not in it, for the CA: imports, exports and SEZ, advances, ISD, marketplaces, cess, corrections of
earlier months, rules 42/43, interest and late fee. "GSTR-3A" is no return: it is the notice for a late one.
Money: BUILT on the branch named above (page Bills & accounts → "Books for your CA", docs/ca-books.md): cash book and bank book · bank statement import and matching · supplier ledger · TDS ·
cheques with dates · loans and EMI · balance sheet, profit and loss · the CA's login, locks and the file of the year · income tax, ITR figures, tax audit sheet · papers of a private limited company.
**3 Goods and making.** Recipe (raw material → finished goods) and wastage · job work in and out · batch and expiry · rate list per kind of customer (dealer, distributor, retail) ·
comparing suppliers' rates · quality check · warranty card, AMC, serial number of any item.
**4 Team.** Offer, appointment, experience letters · PF / ESI worked out (today typed by hand) · expense claims · field visits with place · sales incentive · things handed to staff.
**5 Dates and month end.** Calendar per kind of firm (GST, TDS, PF, ESI, income tax, ROC, licences), month-end checklist, one pack for the CA. On the branch named above: the dates of TDS, advance tax and
of a company, each on its own page, the months to tick, and the pack; one calendar for all of them is not built. Dates must be checked on the official sites
and by the CA before anybody is reminded of them.
**6 AI Manager** does each of these by telling, always with a card and a yes; nothing goes to a customer or supplier by itself.

## Rules when building
Law points to check with the CA first: challan contents (CGST Rule 55), e-way bill limits by state, e-invoice turnover limit (not confirmed in this study).
A challan moves the stock; the bill made from it must not move it again. A challan, order or proforma is never counted as a sale or in GST.
