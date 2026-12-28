// The accounts of the books, and the words for an entry's parts: what the screens and the engine (lib/books.ts) both need. Pure, small.
// "Tally" beside a group is the group the same account stands in there (lib/books-tally.ts).

export type Say = { en: string; hi: string };
/** A refusal in both languages, in place of what was asked for. */
export const isSay = (v: unknown): v is Say => !!v && typeof v === "object" && "en" in v && "hi" in v && !("kind" in v);

/* ---------------- who keeps the books ---------------- */

export type Entity = "prop" | "firm" | "llp" | "company" | "huf";
export const ENTITIES: { key: Entity; en: string; hi: string }[] = [
  { key: "prop", en: "One owner (proprietorship)", hi: "एक मालिक (proprietorship)" },
  { key: "firm", en: "Partnership firm", hi: "Partnership firm" },
  { key: "llp", en: "LLP", hi: "LLP" },
  { key: "company", en: "Private limited company", hi: "Private limited company" },
  { key: "huf", en: "HUF", hi: "HUF (हिंदू अविभाजित परिवार)" },
];
/** The profit goes to one person's capital, to the partners, or stays in the company. */
export const isOwn = (e: Entity) => e === "prop" || e === "huf";
export const isFirm = (e: Entity) => e === "firm" || e === "llp";

/* ---------------- accounts ---------------- */

export type Side = "asset" | "liability" | "income" | "expense";
export type GroupKey = "cash" | "bank" | "debtors" | "stock" | "given" | "deposits" | "other_assets" | "tax_assets" | "fixed" | "invest"
  | "capital" | "reserves" | "loans" | "creditors" | "payables" | "duties" | "provisions" | "gst" | "suspense"
  | "sales" | "other_income" | "purchases" | "direct" | "staff" | "expenses" | "finance" | "wear" | "tax";
export const GROUPS: Record<GroupKey, Say & { side: Side; /** the group of the same thing in Tally */ tally: string }> = {
  cash: { side: "asset", en: "Cash in hand", hi: "हाथ में नक़द", tally: "Cash-in-Hand" },
  bank: { side: "asset", en: "Bank accounts", hi: "Bank खाते", tally: "Bank Accounts" },
  debtors: { side: "asset", en: "Customers who owe", hi: "ग्राहकों से लेना", tally: "Sundry Debtors" },
  stock: { side: "asset", en: "Stock of goods", hi: "माल का stock", tally: "Stock-in-Hand" },
  given: { side: "asset", en: "Loans and advances given", hi: "दिए हुए advance और उधार", tally: "Loans & Advances (Asset)" },
  deposits: { side: "asset", en: "Security deposits", hi: "Security deposit", tally: "Deposits (Asset)" },
  other_assets: { side: "asset", en: "Other money to come", hi: "बाक़ी आने वाला पैसा", tally: "Current Assets" },
  tax_assets: { side: "asset", en: "Income tax already paid", hi: "पहले से जमा income tax", tally: "Current Assets" },
  fixed: { side: "asset", en: "Machines, furniture, vehicles", hi: "मशीन, furniture, गाड़ी", tally: "Fixed Assets" },
  invest: { side: "asset", en: "Investments", hi: "निवेश", tally: "Investments" },
  capital: { side: "liability", en: "Capital", hi: "पूँजी", tally: "Capital Account" },
  reserves: { side: "liability", en: "Reserves and surplus", hi: "Reserves और surplus", tally: "Reserves & Surplus" },
  loans: { side: "liability", en: "Loans taken", hi: "लिए हुए loan", tally: "Loans (Liability)" },
  creditors: { side: "liability", en: "Suppliers to pay", hi: "सप्लायर को देना", tally: "Sundry Creditors" },
  payables: { side: "liability", en: "Other money to pay", hi: "बाक़ी देना", tally: "Current Liabilities" },
  duties: { side: "liability", en: "TDS, PF and other duties to deposit", hi: "जमा करना: TDS, PF वग़ैरह", tally: "Duties & Taxes" },
  provisions: { side: "liability", en: "Provisions", hi: "Provision", tally: "Provisions" },
  gst: { side: "liability", en: "GST", hi: "GST", tally: "Duties & Taxes" },
  suspense: { side: "liability", en: "To be sorted", hi: "अभी तय नहीं", tally: "Suspense A/c" },
  sales: { side: "income", en: "Sales", hi: "बिक्री", tally: "Sales Accounts" },
  other_income: { side: "income", en: "Other income", hi: "दूसरी कमाई", tally: "Indirect Incomes" },
  purchases: { side: "expense", en: "Purchases", hi: "ख़रीद", tally: "Purchase Accounts" },
  direct: { side: "expense", en: "Direct expenses", hi: "सीधे ख़र्चे", tally: "Direct Expenses" },
  staff: { side: "expense", en: "Staff", hi: "Staff का ख़र्च", tally: "Indirect Expenses" },
  expenses: { side: "expense", en: "Other expenses", hi: "बाक़ी ख़र्चे", tally: "Indirect Expenses" },
  finance: { side: "expense", en: "Interest and bank charges", hi: "ब्याज और bank charge", tally: "Indirect Expenses" },
  wear: { side: "expense", en: "Depreciation", hi: "घिसावट (depreciation)", tally: "Indirect Expenses" },
  tax: { side: "expense", en: "Income tax", hi: "Income tax", tally: "Indirect Expenses" },
};
export type Acc = Say & { key: string; g: GroupKey; /** put away by the owner: stays in old entries, is not offered any more */ off?: true };
export const acc = (key: string, g: GroupKey, en: string, hi: string, active = true): Acc => ({ key, g, en, hi, ...(active ? {} : { off: true as const }) });
/** The accounts every business has. Bank accounts, loans, machines, partners and own accounts come on top (`bank:…`, `loan:…` and so on). */
export const FIXED: Acc[] = [
  acc("cash", "cash", "Cash", "नक़द"),
  acc("customers", "debtors", "Customers", "ग्राहक"), acc("suppliers", "creditors", "Suppliers", "सप्लायर"),
  acc("emi", "other_assets", "Finance company (EMI sales)", "Finance company (EMI वाली बिक्री)"), acc("online", "other_assets", "Online payments on the way", "रास्ते में online payment"),
  acc("other_money", "other_assets", "Received another way", "किसी और तरह मिला पैसा"), acc("prepaid", "other_assets", "Paid in advance (prepaid)", "पहले से चुकाया ख़र्च"),
  acc("staff_adv", "given", "Advance to staff", "Staff को advance"), acc("lent", "given", "Money lent", "दिया हुआ उधार"), acc("deposits", "deposits", "Security deposits given", "दिया हुआ security deposit"),
  acc("tds_rec", "tax_assets", "TDS / TCS cut by others", "दूसरों ने काटा TDS / TCS"), acc("advance_tax", "tax_assets", "Advance income tax paid", "जमा किया advance income tax"),
  acc("invest", "invest", "Investments, fixed deposits", "निवेश, fixed deposit"), acc("stock", "stock", "Stock of goods", "माल का stock"),
  acc("capital", "capital", "Owner's capital", "मालिक की पूँजी"), acc("drawings", "capital", "Taken out by the owner", "मालिक ने निकाला"),
  acc("share_capital", "capital", "Share capital", "Share capital"), acc("premium", "reserves", "Securities premium", "Securities premium"), acc("reserves", "reserves", "Profit kept from earlier years", "पिछले सालों का जमा मुनाफ़ा"),
  acc("loan_other", "loans", "Other loans taken", "बाक़ी लिए हुए loan"),
  acc("salary_pay", "payables", "Salary to pay", "देने की salary"), acc("exp_pay", "payables", "Expenses to pay", "देने बाक़ी ख़र्चे"), acc("audit_pay", "payables", "Audit fee to pay", "देनी बाक़ी audit fee"),
  acc("tds_pay", "duties", "TDS to deposit", "जमा करना TDS"), acc("tcs_pay", "duties", "TCS to deposit", "जमा करना TCS"), acc("pf_pay", "duties", "PF / ESI to deposit", "जमा करना PF / ESI"),
  acc("tax_prov", "provisions", "Provision for income tax", "Income tax का provision"),
  acc("out_igst", "gst", "Output IGST", "बिक्री का IGST"), acc("out_cgst", "gst", "Output CGST", "बिक्री का CGST"), acc("out_sgst", "gst", "Output SGST", "बिक्री का SGST"),
  acc("in_igst", "gst", "Input IGST", "ख़रीद का IGST"), acc("in_cgst", "gst", "Input CGST", "ख़रीद का CGST"), acc("in_sgst", "gst", "Input SGST", "ख़रीद का SGST"),
  acc("rcm_igst", "gst", "Reverse charge IGST", "Reverse charge IGST"), acc("rcm_cgst", "gst", "Reverse charge CGST", "Reverse charge CGST"), acc("rcm_sgst", "gst", "Reverse charge SGST", "Reverse charge SGST"),
  acc("gst_paid", "gst", "GST paid in money", "पैसे से जमा GST"),
  acc("exchange", "suspense", "Old goods taken in exchange", "Exchange में लिया पुराना माल"), acc("suspense", "suspense", "To be sorted (suspense)", "अभी तय नहीं (suspense)"), acc("open_diff", "suspense", "Difference in opening balances", "शुरुआती balance का फ़र्क़"),
  acc("sales", "sales", "Sale of goods", "माल की बिक्री"), acc("services", "sales", "Service and repair income", "Service और repair की कमाई"), acc("sales_ret", "sales", "Goods returned by customers", "ग्राहकों से वापस आया माल"),
  acc("other_income", "other_income", "Other income", "दूसरी कमाई"), acc("interest_in", "other_income", "Interest received", "मिला हुआ ब्याज"), acc("discount_in", "other_income", "Discount received", "मिली हुई छूट"), acc("asset_gain", "other_income", "Gain or loss on things sold", "बेची गई चीज़ पर फ़ायदा या नुक़सान"),
  acc("purchases", "purchases", "Purchase of goods", "माल की ख़रीद"), acc("purchases_ret", "purchases", "Goods sent back to suppliers", "सप्लायर को लौटाया माल"),
  acc("gst_blocked", "purchases", "GST with no credit by law", "GST जिसका credit क़ानून में नहीं"), acc("gst_nogstin", "purchases", "GST without credit: supplier's GSTIN missing", "GST जिसका credit नहीं मिला: सप्लायर का GSTIN नहीं है"),
  acc("stock_change", "purchases", "Change in stock", "Stock में बदलाव"),
  acc("freight", "direct", "Freight on purchases", "ख़रीद का भाड़ा"), acc("outside", "direct", "Outside repair work", "बाहर से करवाया repair"), acc("wages", "direct", "Wages", "मज़दूरी"),
  acc("salary", "staff", "Salary", "तनख़्वाह"), acc("tea", "staff", "Tea and staff welfare", "चाय-नाश्ता, staff का ख़र्च"), acc("pf_own", "staff", "PF / ESI, the shop's share", "PF / ESI, दुकान का हिस्सा"),
  acc("rent", "expenses", "Rent", "किराया"), acc("power", "expenses", "Electricity", "बिजली"), acc("transport", "expenses", "Transport and courier", "भाड़ा और courier"), acc("phone", "expenses", "Phone and internet", "फ़ोन और इंटरनेट"),
  acc("upkeep", "expenses", "Repairs and upkeep", "मरम्मत और रख-रखाव"), acc("ads", "expenses", "Advertising", "प्रचार"), acc("travel", "expenses", "Travel and fuel", "आना-जाना और petrol"), acc("printing", "expenses", "Printing and stationery", "छपाई और stationery"),
  acc("insurance", "expenses", "Insurance", "बीमा"), acc("fees", "expenses", "Professional and legal fees", "CA, वकील और professional fees"), acc("audit_fee", "expenses", "Audit fee", "Audit fee"), acc("licence", "expenses", "Licence, rates and taxes", "Licence, सरकारी fees और tax"),
  acc("commission", "expenses", "Commission paid", "दिया हुआ commission"), acc("discount", "expenses", "Discount and points given", "दी हुई छूट और points"), acc("bad_debts", "expenses", "Money that will not come", "डूबा हुआ पैसा"), acc("fines", "expenses", "Late fees and penalties", "Late fee और जुर्माना"),
  acc("misc", "expenses", "Other expenses", "बाक़ी ख़र्चे"), acc("round_off", "expenses", "Rounding", "Rounding"), acc("partner_salary", "expenses", "Partners' salary", "Partner की तनख़्वाह"),
  acc("interest", "finance", "Interest on loans", "Loan का ब्याज"), acc("charges", "finance", "Bank charges", "Bank charge"), acc("partner_interest", "finance", "Interest on partners' capital", "Partner की पूँजी पर ब्याज"),
  acc("wear", "wear", "Depreciation", "घिसावट (depreciation)"), acc("income_tax", "tax", "Income tax of the year", "इस साल का income tax"),
];
/** Heads of ms_expenses (lib/mobile.ts, EXPENSE_CATS) → accounts of the books. */
export const HEAD_OF: Record<string, string> = { rent: "rent", power: "power", salary: "salary", tea: "tea", transport: "transport", phone: "phone", outside: "outside", shop: "upkeep", ads: "ads", other: "misc" };
export const headOf = (category: string) => HEAD_OF[category] ?? "misc";
/** Accounts with a page for each person or firm inside them. */
export const PARTY_ACCS = ["customers", "suppliers", "salary_pay", "staff_adv"] as const;
export const isPl = (g: GroupKey) => GROUPS[g].side === "income" || GROUPS[g].side === "expense";
export const isMoneyAcc = (key: string) => key === "cash" || key.startsWith("bank:");

/** Kept by the engine itself: never picked by hand. */
export const OWN_ACCS = ["stock_change", "open_diff"];
/** What the owner adds in the books' settings (table ms_book_accounts). `opening`: on the day the books begin, plus = debit. */
export type BookAccount = { id: string; kind: "bank" | "loan" | "asset" | "partner" | "ledger"; name: string; opening: number | null; data: Record<string, unknown>; active: boolean };
export type PartnerData = { /** share of the profit in basis points */ share: number; pan?: string };
export type BankData = { bank: string; /** last digits, to know it by */ last: string; ifsc?: string; /** cash credit / overdraft */ od?: boolean };

/* ---------------- people and firms ---------------- */

export type PartySide = "c" | "s" | "e";
/** A name as a key: "TEST  Traders." and "test traders" are one. */
export const nameKey = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim().slice(0, 80);
/** An account with a page for each person: customers, suppliers, workers. */
export const sideOf = (accKey: string): PartySide | null => (accKey === "customers" ? "c" : accKey === "suppliers" ? "s" : accKey === "salary_pay" || accKey === "staff_adv" ? "e" : null);
/** Bills without a name or number. */
export const COUNTER = "counter";
/** The page of one entry; from there it goes on to the paper, for those who may open it. */
export const entryPage = (id: string) => `/poster/mobile/books/entry?id=${encodeURIComponent(id)}`;

/* ---------------- entries ---------------- */

export type Line = { acc: string; party?: string; p: number };
export type EntryKind = "Sales" | "Credit Note" | "Purchase" | "Debit Note" | "Receipt" | "Payment" | "Contra" | "Journal";
export const KIND_HI: Record<EntryKind, string> = { Sales: "बिक्री", "Credit Note": "Credit note", Purchase: "ख़रीद", "Debit Note": "Debit note", Receipt: "पैसा आया", Payment: "पैसा गया", Contra: "नक़द ↔ bank", Journal: "Journal" };
export type Src = "bill" | "return" | "paid" | "refund" | "advance" | "job" | "exchange" | "points" | "purchase" | "supplier" | "debit" | "expense" | "salary" | "salarypaid" | "hand" | "loan" | "emi" | "asset" | "sold" | "wear" | "tds" | "tdsgot" | "stock" | "profit";
/** mode: the app does not know how it was paid · nogst: a purchase without its GST details · nogstin: GST, but no supplier's GSTIN, so no
 *  credit · total: the bill's total and its GST lines do not agree */
export type Warn = "mode" | "nogst" | "nogstin" | "total";
export type Entry = {
  /** the paper it comes from: stays the same for ever */ id: string;
  day: string; /** for the order inside a day */ at: string; kind: EntryKind; src: Src; no: string; who: string; note: string; lines: Line[];
  /** the screen of the paper */ href: string; /** how the money moved, as written */ mode?: string; warn?: Warn[]; /** made by the CA */ ca?: boolean;
  /** the day on the paper itself, when it was written after that month was locked and so counts on the day it was written */ late?: string;
};
/** Payments whose cash or bank account can be put right; an expense's head too. */
export const MOVABLE = new Set<Src>(["paid", "refund", "advance", "job", "supplier", "expense", "salarypaid", "emi"]);
export type VoucherKind = "receipt" | "payment" | "contra" | "journal";
export type VoucherLine = Line & { /** the person's name as typed, for one who is on no other paper */ name?: string };
