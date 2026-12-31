// The CRM's import box: pasted cells (or a CSV / Excel file read into the same text) become customers. Which column is the name, the
// mobile, the note is guessed here; when the guess is not sure the sheet asks, and the answer comes back as a ColMap.
// Pure, tested in crm-import.test.mjs.

export type ImportRow = { name: string; phone: string; city: string; tags: string[]; note: string };
/** The place of each column, counted from 0; -1 = there is none. */
export type ColMap = { name: number; phone: number; city: number; tags: number; note: number };
export type Guess = { map: ColMap; hasHeader: boolean; /** false = ask the person which column is which */ sure: boolean; cols: number };

const digits = (s: string) => s.replace(/\D/g, "");
const isPhone = (s: string | undefined) => { const n = digits(s ?? "").length; return n >= 10 && n <= 15; };
const HEAD = { name: /name|naam|नाम|customer|ग्राहक/, phone: /phone|mobile|number|whatsapp|contact|मोबाइल|नंबर|फ़ोन|फोन/, city: /city|area|location|शहर/, tags: /tag|product|interest/, note: /note|message|remark|comment|नोट/ };

/** The text as a table. Tabs when the first line has one (a paste from Excel), else commas with "quoted, cells". */
export function splitTable(text: string): string[][] {
  const lines = String(text ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const split = (l: string) => (sep === "," ? (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim()).filter((c, i, a) => i < a.length - 1 || c !== "") : l.split("\t").map((c) => c.trim()));
  return lines.map(split);
}

/** Which column is what. A header row is believed; without one the mobile is the column that holds mobile numbers. */
export function guessColumns(table: string[][]): Guess {
  const cols = table.reduce((m, r) => Math.max(m, r.length), 0);
  if (!cols) return { map: { name: 0, phone: 1, city: 2, tags: 3, note: 4 }, hasHeader: false, sure: false, cols: 0 };
  const head = table[0].map((c) => c.toLowerCase());
  // A first row with a mobile number in it is a customer, whatever words stand beside it.
  const hasHeader = !table[0].some(isPhone) && head.some((c) => Object.values(HEAD).some((re) => re.test(c)));
  const body = hasHeader ? table.slice(1) : table;
  const share = (i: number) => (body.length ? body.filter((r) => isPhone(r[i])).length / body.length : 0);
  const byHead = (re: RegExp, not: number[] = []) => (hasHeader ? head.findIndex((c, i) => re.test(c) && !not.includes(i)) : -1);
  let phone = byHead(HEAD.phone);
  const headPhone = phone >= 0;
  if (phone < 0) { let best = 0; phone = -1; for (let i = 0; i < cols; i += 1) { const s = share(i); if (s > best) { best = s; phone = i; } } if (phone < 0) phone = cols > 1 ? 1 : 0; }
  let name = byHead(HEAD.name, [phone]);
  const headName = name >= 0;
  if (name < 0) { name = -1; for (let i = 0; i < cols; i += 1) if (i !== phone && share(i) < 0.2) { name = i; break; } }
  const taken = [phone, name];
  const other = (re: RegExp, fallback: number) => { let i = byHead(re, taken); if (i < 0 && !hasHeader && fallback < cols && !taken.includes(fallback)) i = fallback; if (i >= 0) taken.push(i); return i; };
  const city = other(HEAD.city, 2), tags = other(HEAD.tags, 3), note = other(HEAD.note, 4);
  const others = Array.from({ length: cols }, (_, i) => i).filter((i) => i !== phone && share(i) >= 0.5).length;
  const sure = share(phone) >= 0.5 && others === 0 && (hasHeader ? headPhone && (headName || cols === 1) : cols <= 2);
  return { map: { name, phone, city, tags, note }, hasHeader, sure, cols };
}

/** What to call each column in the chooser: its heading, else what stands in its first row. */
export function columnNames(table: string[][], cols: number): string[] {
  return Array.from({ length: cols }, (_, i) => String(table[0]?.[i] ?? "").slice(0, 24));
}

/** The customers of the table. A row whose mobile column holds no number is still read when another cell of it does. */
export function rowsFrom(table: string[][], map: ColMap, hasHeader: boolean): ImportRow[] {
  const out: ImportRow[] = [], at = (c: string[], i: number) => (i >= 0 ? c[i] ?? "" : "");
  for (const c of hasHeader ? table.slice(1) : table) {
    if (!c.length) continue;
    let phone = at(c, map.phone), name = at(c, map.name);
    if (!/\d{10}/.test(digits(phone))) { const alt = c.find((x) => /\d{10}/.test(digits(x))); if (!alt) continue; phone = alt; if (name === alt) name = ""; }
    out.push({ name, phone, city: at(c, map.city), tags: at(c, map.tags).split(/[;|/]/).map((t) => t.trim()).filter(Boolean), note: at(c, map.note) });
  }
  return out;
}

/** The guess with the person's own choices put over it. A column chosen for one thing is taken away from the others. */
export function withChoice(map: ColMap, pick: Partial<Pick<ColMap, "name" | "phone" | "note">>): ColMap {
  const m = { ...map };
  for (const k of ["phone", "name", "note"] as const) {
    const v = pick[k]; if (v === undefined) continue;
    if (v >= 0) for (const o of Object.keys(m) as (keyof ColMap)[]) if (o !== k && m[o] === v) m[o] = -1;
    m[k] = v;
  }
  return m;
}
