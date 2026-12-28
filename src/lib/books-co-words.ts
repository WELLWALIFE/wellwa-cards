// Small words for the papers of a company: dates, times, numbers and names as they stand in a notice or a report, in English, because the
// Registrar, the bank and the CA read them. What is not known becomes a yellow place (lib/doc-blocks.ts). Pure.
import { type CoPrefs, type Company, type CoYear, directorsOn, type MeetingIn, type Person, ROLES, type Role } from "@/lib/books-co";
import { gap, orGap } from "@/lib/doc-blocks";
import { inr } from "@/lib/jewellery";

/** What every paper of a company stands on. */
export type PaperIn = { name: string; pan: string; co: CoPrefs; c: Company; today: string; yearOf: (y: number) => CoYear; /** small company (or by the CA's word) in a year */ small: (y: number) => boolean };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const longDay = (d: string, what = "date") => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : gap(what));
export const weekDay = (d: string) => DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()] ?? "";
/** "Thursday, 30 September 2027" */
export const fullDay = (d: string, what = "date") => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${weekDay(d)}, ${longDay(d)}` : gap(what));
export const clock = (t: string, what = "time") => { const m = /^(\d{2}):(\d{2})$/.exec(t); if (!m) return gap(what); const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? "a.m." : "p.m."}`; };
/** The same at the end of a sentence: "a.m." brings its full stop along. */
export const clockStop = (t: string, what = "time") => { const s = clock(t, what); return s.endsWith(".") ? s : `${s}.`; };
/** What is written by hand when a paper is signed. */
export const BY_HAND = "____________________";
export const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** The number of a yearly meeting: "5th". */
export const ordOf = (no: string) => (/^\d{1,3}$/.test(no) && Number(no) > 0 ? ord(Number(no)) : gap("number of the meeting"));
/** "5th" and so many meetings on. */
export const ordPlus = (no: string, more: number) => (/^\d{1,3}$/.test(no) && Number(no) > 0 ? ord(Number(no) + more) : gap("number of that meeting"));
export const andOf = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const rs = (p: number | null | undefined, what = "amount") => (p ? inr(p, p % 100 !== 0) : gap(what));
/** An amount that was typed into an item: paise as text. */
export const rsIn = (v: string | undefined, what = "amount") => rs(Number(v) || 0, what);
export const yearEnd = (y: number) => `31 March ${y + 1}`;

export const personOf = (c: Pick<Company, "people">, id: string | undefined): Person | undefined => c.people.find((p) => p.id === id);
export const roleOf = (p: Person): string => (p.dir ? ROLES[p.dir.role as Role].en : "");
/** "Asha Rao (DIN 01234567)" */
export const dirName = (p: Person | undefined, what = "name of the director") => (p ? `${p.name} (DIN ${orGap(p.dir?.din, `DIN of ${p.name}`)})` : gap(what));
/** The two who sign for the Board: the managing director first; of a One Person Company the only director. */
export function signersOf(x: Pick<PaperIn, "co" | "c">, on: string): Person[] { return directorsOn(x.c.people, on).slice(0, x.co.opc ? 1 : 2); }
export const signLines = (p: Person | undefined, more: string[] = []): string[] => [p ? p.name : gap("name"), ...(p?.dir ? [roleOf(p), `DIN ${orGap(p.dir.din, `DIN of ${p.name}`)}`] : p ? [] : [gap("designation")]), ...more];
export const firmOf = (co: CoPrefs) => (co.auditor.firm ? `${co.auditor.firm}, Chartered Accountants (firm registration no. ${orGap(co.auditor.frn, "firm registration number")})` : gap("name and registration number of the auditor's firm"));
/** The first lines of every paper. */
export const letterhead = (x: Pick<PaperIn, "name" | "co">): string[] => [x.name, `CIN: ${orGap(x.co.cin, "CIN")}`, `Registered office: ${orGap(x.co.office, "address of the registered office")}`, [`E-mail: ${orGap(x.co.email, "e-mail")}`, `Phone: ${orGap(x.co.phone, "phone")}`, x.co.site && `Website: ${x.co.site}`].filter(Boolean).join("   ")];
export const draftFoot = (today: string) => `Draft made in the Shubhora app on ${longDay(today)}. To be read by the company's CA or CS before it is signed.`;
export const placeOf = (x: Pick<PaperIn, "co">, m: Pick<MeetingIn, "place">) => orGap(m.place || x.co.office, "full address");
