# The whole work of a company, day / month / year, against what the app has (27 Dec 2026)

Owner, 27 Dec 2026: one software that automates everything inside any business. Example given: goods are also sold on a challan; a PO must be made too.
"List everything." This is the list. Part 1 (papers) is LIVE since 27 Dec 2026 (f67b1b60, migration 0142; see docs/HANDOFF.md); parts 2 to 6 are not built, next is part 2. Checked in the code, not on screens.

## There already
Quotation (CRM, PDF) · estimate, accepted by the customer · GST bill, return / credit note, recurring bill, UPI and own Razorpay · udhaar and customer ledger ·
stock, barcode labels, stock count, transfer between branches · purchase and PO (**the PO goes only as WhatsApp text, no PDF paper**) · expenses · profit report,
GSTR-1 CSV, Tally XML · CRM, calls, bookings, complaints, repairs · team work, attendance, leave, duty roster, salary slip, hiring · approvals, documents with expiry, machines.

## Missing
**1 Papers: BUILT.** (Not in it: a separate packing slip; e-way bill is in part 2.) One engine, not ten screens: same party and lines, each paper made from the one before (quotation → order → challan → bill); in Bills & accounts.
Proforma invoice under its own name · sales order (customer's PO number and date, what is still to go) · delivery challan (sale to be billed later, job work, on approval, returnable, branch) ·
many challans → one bill · PO as a numbered PDF with GST, terms, delivery date · goods received note (ordered / came / short / broken) · receipt and payment voucher ·
debit note · packing slip · ship-to address, transporter, vehicle, LR number on bill and challan.
**2 Money and GST.** Cash book and bank book · bank statement import and matching · supplier ledger · GST paid on purchases, GSTR-3B summary, 2B matching ·
TDS · cheques with dates · loans and EMI · balance sheet for the CA · e-way bill and e-invoice (step 1: a file for the government site; direct needs a paid provider / registration).
**3 Goods and making.** Recipe (raw material → finished goods) and wastage · job work in and out · batch and expiry · rate list per kind of customer (dealer, distributor, retail) ·
comparing suppliers' rates · quality check · warranty card, AMC, serial number of any item.
**4 Team.** Offer, appointment, experience letters · PF / ESI worked out (today typed by hand) · expense claims · field visits with place · sales incentive · things handed to staff.
**5 Dates and month end.** Calendar per kind of firm (GST, TDS, PF, ESI, income tax, ROC, licences), month-end checklist, one pack for the CA. Dates must be checked on the official sites
and by the CA before anybody is reminded of them.
**6 AI Manager** does each of these by telling, always with a card and a yes; nothing goes to a customer or supplier by itself.

## Rules when building
Law points to check with the CA first: challan contents (CGST Rule 55), e-way bill limits by state, e-invoice turnover limit (not confirmed in this study).
A challan moves the stock; the bill made from it must not move it again. A challan, order or proforma is never counted as a sale or in GST.
