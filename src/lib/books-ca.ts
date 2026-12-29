// The owner and the CA over the same books (docs/ca-books.md): questions on an entry with their answers, and in words what was done to the
// books as a whole. Pure; reading and writing is lib/books-ca-server.ts. Tested in books-ca.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { fyName } from "@/lib/books-assets";
import { endOf, isMonthKey, monthSay } from "@/lib/books-locks";
import { checkOf } from "@/lib/books-checklist";
import { coTrace } from "@/lib/books-co-trace";
import { TAX_SAY } from "@/lib/books-tax-in";
import type { About } from "@/lib/books-view";
import { inr } from "@/lib/jewellery";

/** Who has to do something now. */
export type Turn = "owner" | "ca" | "done";
export type Reply = { at: string; by: string; ca: boolean; text: string };
export type Note = { id: string; /** the entry it is about, "" = the books as a whole */ entry: string; title: string; day: string | null; text: string; by: string; ca: boolean; turn: Turn; replies: Reply[]; doneBy: string; doneAt: string | null; at: string };
export type NoteView = Note & { /** the entry as it stands today; null = it is gone, or the question is about the whole */ now: About | null };
/** Who asks or answers waits for the other side then. */
export const turnAfter = (ca: boolean): Turn => (ca ? "owner" : "ca");
/** The questions this side has to look at. */
export const turnOf = (ca: boolean): Turn => (ca ? "ca" : "owner");
export const cleanText = (v: unknown) => String(v ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 1000);
export const MOST_REPLIES = 60;

/* ---------------- what was done ---------------- */

export type TraceRow = { id: string; at: string; by_name: string; ca: boolean; what: string; month: string; note: string; data: Record<string, unknown> };
const say = (en: string, hi: string): Say => ({ en, hi }), rs = (v: unknown) => (typeof v === "number" ? inr(v, true) : ""), span = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "string");
const NATURE: Record<string, Say> = { prop: say("one owner", "एक मालिक"), firm: say("partnership firm", "साझेदारी firm"), llp: say("LLP", "LLP"), company: say("company", "company"), huf: say("HUF", "HUF") };
/** "April 2026 to June 2026" for months that were closed or opened together. */
export function monthsSay(months: string[], month: string): Say {
  const ms = months.filter(isMonthKey).sort(), a = monthSay(ms[0] ?? month), z = monthSay(ms.at(-1) ?? month); return ms.length < 2 ? a : say(`${a.en} to ${z.en}`, `${a.hi} से ${z.hi}`);
}
/** One line of the history: what happened, and under it the reason or the figures. */
export function traceSay(t: Pick<TraceRow, "what" | "month" | "note" | "data">): { title: Say; more: Say | null } {
  const d = t.data ?? {}, m = isMonthKey(t.month) ? monthSay(t.month) : say("", ""), ms = isMonthKey(t.month) ? monthsSay(Array.isArray(d.months) ? d.months.map(String) : [], t.month) : m, both = (s: string): Say | null => (s ? say(s, s) : null);
  const from = d.was === null || d.was === undefined ? "" : rs(d.was), to = rs(d.now), change = from && to && from !== to ? say(`${from} → ${to}`, `${from} → ${to}`) : both(to || from);
  switch (t.what) {
    case "check": return { title: say(`${m.en} ticked as checked`, `${m.hi} को जाँचा हुआ लिखा`), more: null };
    case "uncheck": return { title: say(`Tick of ${m.en} taken away`, `${m.hi} की जाँच का निशान हटाया`), more: null };
    case "lock": return { title: say(`${ms.en} locked`, `${ms.hi} का हिसाब lock किया`), more: null };
    case "unlock": return { title: say(`${ms.en} opened again`, `${ms.hi} का हिसाब दोबारा खोला`), more: t.note ? say(`Reason: ${t.note}`, `वजह: ${t.note}`) : null };
    case "begin": {
      const [b0, b1] = span(d.begin) ? d.begin : ["", ""], [e0, e1] = span(d.entity) ? d.entity : ["", ""], bits: Say[] = [];
      if (b0 !== b1) bits.push(say(`First day ${b0} → ${b1}`, `पहला दिन ${b0} → ${b1}`)); if (e0 !== e1 && NATURE[e0] && NATURE[e1]) bits.push(say(`${NATURE[e0].en} → ${NATURE[e1].en}`, `${NATURE[e0].hi} → ${NATURE[e1].hi}`));
      return { title: say("First day or opening balances changed", "पहला दिन या शुरुआती balance बदला"), more: bits.length ? say(bits.map((x) => x.en).join(" · "), bits.map((x) => x.hi).join(" · ")) : null };
    }
    case "account": return { title: d.new ? say(`${t.note} added`, `${t.note} जोड़ा`) : say(`${t.note} changed`, `${t.note} बदला`), more: change };
    case "accountOff": return { title: say(`${t.note} put away`, `${t.note} बंद किया`), more: null };
    case "accountOn": return { title: say(`${t.note} taken back`, `${t.note} वापस चालू किया`), more: null };
    case "opening": return { title: say(`First balance of ${t.note} set by the bank`, `${t.note} का पहला balance bank से मिलाया`), more: change };
    case "move": return { title: say("Account of a payment or an expense changed", "एक payment या ख़र्चे का खाता बदला"), more: both([t.note, typeof d.day === "string" ? d.day : ""].filter(Boolean).join(" · ")) };
    case "stock": return { title: say(`Goods on ${endOf(t.month || "2000-03").slice(0, 4)}-03-31`, `31 मार्च ${endOf(t.month || "2000-03").slice(0, 4)} का माल`), more: d.now === null ? say("Taken from the item list again", "फिर से सामान की list से") : change };
    case "last": return { title: say("Last year's profit and loss typed in", "पिछले साल का profit and loss लिखा"), more: null };
    case "place": return { title: say(`${t.note} put on another line of the statements`, `${t.note} को statement की दूसरी line पर रखा`), more: null };
    case "tdsFiled": return { title: say(`${t.note}, quarter ${d.q} of ${fyName(Number(d.y))}: marked as filed`, `${t.note}, ${fyName(Number(d.y))} का quarter ${d.q}: file हो चुका लिखा`), more: both([d.day, d.token].filter((x): x is string => typeof x === "string" && !!x).join(" · ")) };
    case "tdsOpen": return { title: say(`${t.note}, quarter ${d.q} of ${fyName(Number(d.y))}: mark “filed” taken away`, `${t.note}, ${fyName(Number(d.y))} का quarter ${d.q}: “file हुआ” का निशान हटाया`), more: null };
    case "tax": {
      const y = fyName(Number(d.year)), day = typeof d.day === "string" ? d.day : "", names = (Array.isArray(d.what) ? d.what : []).flatMap((k) => (Object.hasOwn(TAX_SAY, String(k)) ? [TAX_SAY[String(k) as keyof typeof TAX_SAY]] : []));
      if (t.note === "free") return { title: d.on ? say(`Cash payment${day ? ` of ${day}` : ""} let pass for the income tax`, `${day ? `${day} का ` : ""}नक़द payment income tax के लिए मान लिया`) : say(`Cash payment${day ? ` of ${day}` : ""} not let pass any more`, `${day ? `${day} का ` : ""}नक़द payment मानना हटाया`), more: null };
      if (t.note === "before") return { title: d.on ? say(`A payment of tax counted for the year before ${y}`, `Tax का एक payment ${y} से पिछले साल में गिना`) : say(`A payment of tax counted for ${y} again`, `Tax का एक payment फिर ${y} में गिना`), more: null };
      return { title: say(`Income tax details of ${y} changed`, `${y} का income tax वाला ब्योरा बदला`), more: names.length ? say(names.map((n) => n.en).join(" · "), names.map((n) => n.hi).join(" · ")) : null };
    }
    case "checklist": { const q = checkOf(t.note); return { title: say(`Checklist of ${fyName(Number(d.y))}: ${q ? q.say.en : t.note}`, `${fyName(Number(d.y))} की checklist: ${q ? q.say.hi : t.note}`), more: d.a === "yes" ? say("Yes", "हाँ") : d.a === "no" ? say("No", "नहीं") : say("Answer taken away", "जवाब हटाया") }; }
    default: return coTrace(t.what, t.note, d) ?? { title: both(t.what) as Say, more: both(t.note) };
  }
}
