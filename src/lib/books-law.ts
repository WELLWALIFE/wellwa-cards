// The law behind the books (docs/ca-books.md): every rate, limit, form number and date the CA portion uses stands in this ONE file, with
// the page it was read on and the day it was read. Nothing of law is written anywhere else. "official" = the government's own text was
// read; "two" = the official page could not be read by a program, two independent sources say the same: the CA checks it. What could not
// be confirmed either way is not here. When a Finance Act or a notification changes something, it is changed here and nowhere else.
import type { Say } from "@/lib/books-accounts";

export type LawSource = { title: string; url: string; /** the day it was read */ read: string; how: "official" | "two" };
export const LAW = {
  itRules: { title: "Income-tax Rules, 2026 (G.S.R. 198(E), 20 March 2026), rule 25 and Appendix I", url: "https://egazette.gov.in/WriteReadData/2026/271092.pdf", read: "2026-12-28", how: "official" },
  itAct: { title: "Income-tax Act, 2025 (30 of 2025), section 33", url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf", read: "2026-12-28", how: "official" },
} satisfies Record<string, LawSource>;

/* ---------------- wear of machines, furniture, vehicles ---------------- */

/** `bp`: the income-tax rate on the value left (Appendix I). `life`: years of use by Schedule II of the Companies Act. */
export type AssetClass = Say & { key: string; bp: number; life: number };
export const ASSET_CLASSES: AssetClass[] = [
  { key: "computer", en: "Computer, laptop, printer, software", hi: "Computer, laptop, printer, software", bp: 4000, life: 3 },
  { key: "furniture", en: "Furniture, counter, racks, electrical fittings", hi: "Furniture, counter, rack, बिजली की fitting", bp: 1000, life: 10 },
  { key: "office", en: "Phone, AC, CCTV, fridge and other shop equipment", hi: "फ़ोन, AC, CCTV, fridge और दुकान का बाक़ी सामान", bp: 1500, life: 5 },
  { key: "machine", en: "Machinery and tools", hi: "मशीन और औज़ार", bp: 1500, life: 15 },
  { key: "car", en: "Car", hi: "Car", bp: 1500, life: 8 },
  { key: "bike", en: "Scooter, motorcycle", hi: "Scooter, motorcycle", bp: 1500, life: 10 },
  { key: "electric", en: "Electric scooter, car or loader", hi: "Electric scooter, car या loader", bp: 4000, life: 8 },
  { key: "hire", en: "Taxi, bus or lorry given on hire", hi: "किराये पर चलने वाली taxi, bus या truck", bp: 3000, life: 6 },
  { key: "building", en: "Shop, office or godown building", hi: "दुकान, office या godown की building", bp: 1000, life: 60 },
  { key: "factory", en: "Factory building, or any without an RCC frame", hi: "Factory की building, या जो RCC की न हो", bp: 1000, life: 30 },
  { key: "home", en: "Building for living in", hi: "रहने की building", bp: 500, life: 60 },
];
/** Used for fewer days than this in the year it was bought: half the year's rate (section 33(4) of the Act). */
export const HALF_BELOW_DAYS = 180;
