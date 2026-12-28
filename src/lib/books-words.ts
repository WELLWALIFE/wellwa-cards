// The books (lib/books.ts) in words a shopkeeper reads: what an entry is, what is missing on it. Pure; the screens, the files for Excel
// and the printed statements all use these, so the same entry has the same name everywhere. Tested in books-view.test.mjs.
import { KIND_HI, type Entry, type EntryKind, type Say, type Src, type Warn } from "@/lib/books-accounts";

const say = (en: string, hi: string): Say => ({ en, hi });
/** What happened. `name` gives an account's name; the person stands beside it (Entry.who). */
/** How an entry made by hand keeps its reference when nothing else was written about it. */
const REF = /^Ref\. /;
export function entryTitle(e: Pick<Entry, "src" | "no" | "note" | "kind" | "lines">, name: (acc: string) => Say): Say {
  const no = e.no ? ` ${e.no}` : "";
  switch (e.src) {
    case "bill": return say(`Bill${no}`, `बिल${no}`);
    case "return": return say(`Goods came back${no}`, `माल वापस आया${no}`);
    case "paid": return say(`Payment on bill${no}`, `बिल${no} का पैसा`);
    case "refund": return say(`Money given back${no}`, `पैसा लौटाया${no}`);
    case "advance": return say(`Advance received${no}`, `Advance मिला${no}`);
    case "job": return say(`Advance on repair${no}`, `Repair का advance${no}`);
    case "exchange": return say("Old goods in exchange", "Exchange में पुराना माल");
    case "points": return say(`Points used on bill${no}`, `बिल${no} पर points`);
    case "purchase": return say(`Purchase${no}`, `ख़रीद${no}`);
    case "supplier": return say(`Paid to supplier${no}`, `सप्लायर को दिया${no}`);
    case "debit": return say(`Goods sent back${no}`, `माल लौटाया${no}`);
    case "expense": return e.lines[0] ? name(e.lines[0].acc) : say("Expense", "ख़र्च");
    case "salary": return say(`Salary: ${e.no}`, `Salary: ${e.no}`);
    case "salarypaid": return say(`Salary paid: ${e.no}`, `Salary दी: ${e.no}`);
    case "loan": return say("Loan received", "Loan मिला");
    case "emi": return say(e.note || "EMI", e.note || "EMI");
    case "asset": return say("Bought for the business", "कारोबार के लिए ख़रीदी");
    case "sold": return say("Sold", "बेची");
    case "wear": return say("Depreciation of the year", "साल की घिसावट (depreciation)");
    case "tds": return e.lines.some((l) => l.acc === "tcs_pay") ? say("TCS taken from the buyer", "ग्राहक से लिया TCS") : say("TDS kept back", "काटा हुआ TDS");
    case "tdsgot": return say(`TDS kept back by the customer, bill${no}`, `ग्राहक ने TDS काटा, बिल${no}`);
    case "stock": return say("Goods in the shop at the year's end", "साल के आख़िर में दुकान का माल");
    case "profit": return say("Profit moved to the capital", "मुनाफ़ा पूँजी में गया");
    default: {
      // A reference number alone is no title: then the account it stands on, for cash to bank both sides.
      if (e.note && !REF.test(e.note)) return say(e.note, e.note); const other = e.lines.find((l) => l.acc !== "cash" && !l.acc.startsWith("bank:")), from = e.lines.find((l) => l.p < 0), to = e.lines.find((l) => l.p > 0);
      return other ? name(other.acc) : from && to ? say(`${name(from.acc).en} → ${name(to.acc).en}`, `${name(from.acc).hi} → ${name(to.acc).hi}`) : kindSay(e.kind);
    }
  }
}
export const kindSay = (k: EntryKind): Say => say({ Receipt: "Money in", Payment: "Money out", Contra: "Cash and bank" }[k as string] ?? k, KIND_HI[k]);

export const WARN_SAY: Record<Warn, Say & { /** as a heading over a list of them */ list: Say }> = {
  mode: { en: "How it was paid is not written: it is taken as cash. Choose the right account.", hi: "कैसे दिया गया, लिखा नहीं है: नक़द माना है। सही खाता चुनें।", list: say("Paid to suppliers, but not written how", "सप्लायर को दिया, पर कैसे दिया यह नहीं लिखा") },
  nogst: { en: "The GST on this supplier's bill is not filled in, so the whole amount is a cost.", hi: "सप्लायर के इस बिल का GST नहीं भरा है, इसलिए पूरी रकम ख़र्च में है।", list: say("Purchases without their GST details", "ख़रीद जिनका GST नहीं भरा") },
  nogstin: { en: "There is GST on it, but the supplier's GSTIN is missing: no credit is counted.", hi: "इस पर GST है, पर सप्लायर का GSTIN नहीं है: credit नहीं गिना।", list: say("GST without credit: supplier's GSTIN missing", "GST का credit नहीं मिला: सप्लायर का GSTIN नहीं है") },
  total: { en: "The bill's total and its GST lines do not agree.", hi: "बिल का जोड़ और उसके GST की रकम मेल नहीं खाती।", list: say("Purchases whose total and GST do not agree", "ख़रीद जिनका जोड़ और GST मेल नहीं खाता") },
};
/** Papers that have a page of their own in the app, by the name in an entry's id. */
export const paperOf = (id: string): { what: "bill" | "purchase" | "paper" | "expense" | "job" | "slip" | "voucher" | "loan" | "asset"; id: string } | null => {
  const m = /^(bill|purchase|paper|expense|job|slip|voucher|loan|asset):([0-9a-f-]{36})(?::|$)/i.exec(id); return m ? { what: m[1] as "bill", id: m[2] } : null;
};
export const SRC_LIST: Src[] = ["bill", "return", "paid", "refund", "advance", "job", "exchange", "points", "purchase", "supplier", "debit", "expense", "salary", "salarypaid", "hand", "loan", "emi", "asset", "sold", "wear", "tds", "tdsgot"];
