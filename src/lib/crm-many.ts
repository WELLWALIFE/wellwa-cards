// Things done to many customers of the CRM in one go: deleting a chosen set, and the count shown before a message goes to many.
// Pure, tested in crm-many.test.mjs. The sending itself stays in lib/crm-pro2.ts (bulk) and is not touched here.

/** One call handles this many customers; the screen sends a bigger set in pieces. */
export const MANY_MAX = 200;
const UUID = /^[0-9a-f-]{36}$/i;

/** The ids of a request: real ids only, each once, in the order given. `over` = how many did not fit in one call. */
export function pickIds(raw: unknown, max = MANY_MAX): { ids: string[]; over: number } {
  const all = [...new Set((Array.isArray(raw) ? raw : []).filter((x): x is string => typeof x === "string" && UUID.test(x)))];
  return { ids: all.slice(0, max), over: Math.max(0, all.length - max) };
}
/** A long list cut into pieces of at most `size`. */
export function pieces<T>(list: T[], size = MANY_MAX): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export type ManyRow = { id: string; phone?: string | null; name?: string | null; tags?: string[] | null; opted_out?: boolean | null };
export type SendCount = {
  /** chosen on the screen (real ids) */ chosen: number;
  /** will get the message */ send: number;
  /** asked for no messages: opted out, or marked not interested */ saidNo: number;
  /** no mobile number a message can go to */ noNumber: number;
  /** not in this list any more, or not this person's customer */ notFound: number;
  /** more than one call takes: left for the next time */ over: number;
  /** the first name the test message is filled with ("" = nobody will get it) */ firstName: string;
};
/** A number a message can go to: ten digits, or a full number with its country code (the same rule as lib/customer-send.ts). */
export const sendable = (phone: unknown): boolean => { const d = String(phone ?? "").replace(/\D/g, ""); return d.length === 10 || (d.length >= 11 && d.length <= 15); };
const first = (name: unknown) => String(name ?? "").trim().split(/\s+/)[0] || "";

/** Who gets a message to many, and who is left out and why. `rows` = the chosen customers as the database gave them. */
export function sendCount(raw: unknown, rows: ManyRow[], max = MANY_MAX): SendCount {
  const { ids, over } = pickIds(raw, max), want = new Set(ids);
  const c: SendCount = { chosen: ids.length + over, send: 0, saidNo: 0, noNumber: 0, notFound: 0, over, firstName: "" };
  const seen = new Set<string>();
  for (const r of rows) {
    if (!want.has(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    if (r.opted_out || (r.tags ?? []).includes("not-interested")) c.saidNo += 1;
    else if (!sendable(r.phone)) c.noNumber += 1;
    else { if (!c.send) c.firstName = first(r.name); c.send += 1; }
  }
  c.notFound = ids.length - seen.size;
  return c;
}
/** The message as one customer reads it: {name} = the first name; "ji" does not stand alone when there is no name (as bulk sends it). */
export function fillMany(text: string, name: string): string {
  const f = first(name);
  return String(text ?? "").trim().replace(/\{name\}/g, f).replace(/\s+ji\b/g, f ? " ji" : "");
}

/** A source typed or chosen by hand for a new customer: short, lower case, plain signs only. "" = none given. */
export function cleanSource(v: unknown): string {
  return typeof v === "string" ? v.toLowerCase().replace(/[^\p{L}\p{M}\p{N} &/-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40) : "";
}
