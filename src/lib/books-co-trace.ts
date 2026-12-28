// What was done to a company's papers, in words, for the history of the books (lib/books-ca.ts, traceSay). Pure. Tested in books-co.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { fyName } from "@/lib/books-assets";
import { CO_SAY, DATE_SAY, MEETS, WAYS, YEAR_SAY, type Meet, type Way } from "@/lib/books-co";

const say = (en: string, hi: string): Say => ({ en, hi }), both = (s: string): Say | null => (s ? say(s, s) : null), str = (v: unknown) => (typeof v === "string" ? v : ""), keys = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
const pick = <T extends Record<string, Say>>(of: T, k: string): Say | null => (Object.hasOwn(of, k) ? of[k as keyof T] : null), num = (v: unknown) => Number(v ?? 0).toLocaleString("en-IN");
const all = (xs: (Say | null)[]): Say | null => { const l = xs.filter((x): x is Say => !!x); return l.length ? say(l.map((x) => x.en).join(" · "), l.map((x) => x.hi).join(" · ")) : null; };
/** null = this is not about a company. */
export function coTrace(what: string, note: string, d: Record<string, unknown>): { title: Say; more: Say | null } | null {
  const isNew = d.new === true, day = str(d.day), y = Number.isInteger(d.year) ? fyName(Number(d.year)) : "";
  switch (what) {
    case "coAbout": return { title: say("Details of the company changed", "Company का ब्योरा बदला"), more: all(keys(d.what).map((k) => pick(CO_SAY, k))) };
    case "coPerson": return { title: isNew ? say(`${note} added to the people of the company`, `${note} को company के लोगों में जोड़ा`) : say(`${note} changed among the people of the company`, `Company के लोगों में ${note} का ब्योरा बदला`), more: null };
    case "coShares": { const way = pick(WAYS, str(d.way) as Way); return { title: say(`Shares ${isNew ? "written down" : "changed"}: ${num(d.n)}`, `Share ${isNew ? "लिखे" : "बदले"}: ${num(d.n)}`), more: all([way, both(note), both(day)]) }; }
    case "coMeeting": { const m = pick(MEETS, str(d.kind) as Meet) ?? both(str(d.kind)) ?? say("Meeting", "Meeting"); return { title: d.held ? say(`${m.en} ${note}: written down as held`, `${m.hi} ${note}: हो चुकी लिखी`) : say(`${m.en} ${note} ${isNew ? "planned" : "changed"}`, `${m.hi} ${note} ${isNew ? "तय की" : "बदली"}`), more: both(day) }; }
    case "coOff": { const k = str(d.kind), m = pick(MEETS, k); return { title: k === "person" ? say(`${note} taken off the people of the company`, `${note} को company के लोगों से हटाया`) : k === "shares" ? say(`Shares taken off the register: ${num(d.n)}`, `Share register से हटाए: ${num(d.n)}`) : say(`${m?.en ?? "Meeting"} ${note} taken off the list`, `${m?.hi ?? "Meeting"} ${note} list से हटाई`), more: both(day) }; }
    case "coYear": { const n = keys(d.ask).length; return { title: say(`Company papers of ${y}: answers changed`, `${y} के company के काग़ज़: जवाब बदले`), more: all([n ? say(`${n} ${n === 1 ? "question" : "questions"}`, `${n} सवाल`) : null, ...keys(d.what).map((k) => pick(YEAR_SAY, k))]) }; }
    case "coDone": case "coOpen": { const s = pick(DATE_SAY, note) ?? say(note, note); return what === "coOpen" ? { title: say(`${s.en}, ${y}: mark “done” taken away`, `${s.hi}, ${y}: “हो गया” का निशान हटाया`), more: null } : { title: d.no ? say(`${s.en}, ${y}: marked as not needed`, `${s.hi}, ${y}: ज़रूरी नहीं लिखा`) : say(`${s.en}, ${y}: marked as done`, `${s.hi}, ${y}: हो चुका लिखा`), more: both([day, str(d.ref)].filter(Boolean).join(" · ")) }; }
  }
  return null;
}
