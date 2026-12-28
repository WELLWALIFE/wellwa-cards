// What the books do not know and the income tax asks for (docs/ca-books.md): about the owner, the firm or the company, for one financial
// year. The owner or the CA types it on the page "Year end"; it stands in ms_book_years.data.tax. Everything else on the year-end sheets
// is worked out from the books. Pure. Money in paise. Tested in books-income.test.mjs.
import { isDay } from "@/lib/books-assets";

/** Income of the owner that is not in the books: salary, rent of a house, interest, anything else. As it is taxed, after what the law lets off. */
export const OTHER_KINDS = ["salary", "house", "interest", "other"] as const;
export type OtherKind = (typeof OTHER_KINDS)[number];
export type TaxLine = { what: string; p: number };
export type TaxIn = {
  /** a person: "" = the new regime, which the law takes when nobody says otherwise */ regime: "" | "old";
  /** a resident person of 60 to 79, or 80 and more */ age: "" | "60" | "80"; /** not resident in India */ abroad: boolean;
  /** trade: shop, workshop, maker, service · prof: a profession the law names · agent: commission or agency */ work: "" | "trade" | "prof" | "agent";
  /** the income is declared by the presumptive scheme, not by the books */ presume: boolean; /** and it was so in one of the five years before */ used: boolean;
  /** a company: how it is taxed */ rate: "" | "co25" | "co30" | "co22" | "co15";
  /** one of the things that close the short return ITR-4 is there */ long: boolean;
  /** the owner's own other income, and what the old regime lets off (80C and so on) */ other: (TaxLine & { k: OtherKind })[]; off: number;
  /** brought forward from earlier years: business loss, depreciation that found no income */ loss: number; wear: number;
  /** plus: added to the income, minus: taken off */ adj: TaxLine[];
  /** value left of a block on the first day of the year, by the last return (lib/books-blocks.ts) */ blocks: Record<string, number>;
  /** profit from 1 April until the books began in the app */ early: number;
  /** what the owner expects as profit of the whole year; null = worked out from the months so far */ expect: number | null;
  /** tax cut from the owner's other income; tax paid that is not in the books */ cut: number; paid: { day: string; p: number }[];
  /** TDS and TCS by Form 168 (old 26AS); null = nobody has looked */ form168: number | null;
  /** payments of tax in this year that belong to the year before (entries of the books) */ before: string[];
  /** cash payments the CA lets pass under rule 26 (6DD), by their key */ free: string[];
  /** the day the return was given */ filed: string;
};
export const NO_TAX_IN: TaxIn = { regime: "", age: "", abroad: false, work: "", presume: false, used: false, rate: "", long: false, other: [], off: 0, loss: 0, wear: 0, adj: [], blocks: {}, early: 0, expect: null, cut: 0, paid: [], form168: null, before: [], free: [], filed: "" };

const MOST = 1e13;
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const any = (v: unknown) => { const n = Math.round(Number(v)); return typeof v === "number" && Number.isFinite(n) && Math.abs(n) <= MOST ? n || 0 : null; };
const amount = (v: unknown) => Math.max(0, any(v) ?? 0), words = (v: unknown, n = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const one = <T extends string>(v: unknown, of: readonly T[]): T | "" => of.find((x) => x === v) ?? "";
const list = (v: unknown, most: number) => (Array.isArray(v) ? v : []).slice(0, most), keys = (v: unknown, most: number) => [...new Set(list(v, most).filter((k): k is string => typeof k === "string" && k.length > 0 && k.length <= 160))];
/** Only what can be meant: nothing below zero where that makes no sense, no unknown words. */
export function cleanTaxIn(v: unknown): TaxIn {
  const x = obj(v), line = (r: unknown): TaxLine => ({ what: words(obj(r).what), p: any(obj(r).p) ?? 0 });
  return {
    regime: one(x.regime, ["old"]), age: one(x.age, ["60", "80"]), abroad: x.abroad === true, work: one(x.work, ["trade", "prof", "agent"]), presume: x.presume === true, used: x.used === true, rate: one(x.rate, ["co25", "co30", "co22", "co15"]), long: x.long === true,
    other: list(x.other, 30).map((r) => ({ ...line(r), k: one(obj(r).k, OTHER_KINDS) || ("other" as const) })).filter((r) => r.p), off: amount(x.off), loss: amount(x.loss), wear: amount(x.wear), adj: list(x.adj, 60).map(line).filter((r) => r.p),
    blocks: Object.fromEntries(Object.entries(obj(x.blocks)).filter(([k, p]) => /^[a-z]{2,12}\d{1,4}$/.test(k) && any(p) !== null).slice(0, 20).map(([k, p]) => [k, amount(p)])),
    early: any(x.early) ?? 0, expect: any(x.expect), cut: amount(x.cut), paid: list(x.paid, 40).map((r) => ({ day: String(obj(r).day ?? ""), p: amount(obj(r).p) })).filter((r) => isDay(r.day) && r.p > 0).sort((a, z) => (a.day < z.day ? -1 : 1)),
    form168: any(x.form168) === null ? null : amount(x.form168), before: keys(x.before, 60), free: keys(x.free, 500), filed: isDay(x.filed) ? x.filed : "",
  };
}
/** The name of a field, for the page and for the history. */
export const TAX_SAY: Record<keyof TaxIn, { en: string; hi: string }> = {
  regime: { en: "New or old regime", hi: "नई या पुरानी व्यवस्था" }, age: { en: "Age", hi: "उम्र" }, abroad: { en: "Lives abroad", hi: "विदेश में रहते हैं" }, work: { en: "Kind of work", hi: "काम का प्रकार" }, presume: { en: "Presumptive scheme", hi: "Presumptive तरीक़ा" }, used: { en: "Presumptive scheme in earlier years", hi: "पिछले सालों में presumptive तरीक़ा" },
  rate: { en: "Rate of the company", hi: "Company की दर" }, long: { en: "Things that close ITR-4", hi: "ITR-4 को रोकने वाली बातें" }, other: { en: "Other income", hi: "दूसरी कमाई" }, off: { en: "Deductions", hi: "छूट" }, loss: { en: "Loss brought forward", hi: "पिछला नुक़सान" }, wear: { en: "Depreciation brought forward", hi: "पिछली घिसावट" }, adj: { en: "Added or taken off", hi: "जोड़ा या घटाया" },
  blocks: { en: "Machines by the last return", hi: "पिछली return में मशीन, गाड़ी" }, early: { en: "Profit before the books began", hi: "हिसाब शुरू होने से पहले का मुनाफ़ा" }, expect: { en: "Expected profit", hi: "मुनाफ़े का अंदाज़ा" }, cut: { en: "TDS outside the business", hi: "कारोबार से बाहर का TDS" }, paid: { en: "Tax paid outside the books", hi: "हिसाब से बाहर भरा tax" }, form168: { en: "TDS by the tax portal", hi: "Tax portal पर दिखा TDS" },
  before: { en: "Tax of the year before", hi: "पिछले साल का tax" }, free: { en: "Cash payments let pass", hi: "मान लिए गए नक़द payment" }, filed: { en: "Day of the return", hi: "Return की तारीख़" },
};
/** Which fields are not the same. */
export const changedIn = (a: TaxIn, b: TaxIn) => (Object.keys(TAX_SAY) as (keyof TaxIn)[]).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
/** What was typed for a year; nothing typed is the same as an empty page. */
export const taxInOf = (years: { year: number; data: Record<string, unknown> }[], y: number): TaxIn => cleanTaxIn(years.find((r) => r.year === y)?.data.tax);
