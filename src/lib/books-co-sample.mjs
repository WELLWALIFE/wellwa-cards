// For the tests of the company's papers only: a made-up private company with three shareholders, two directors, a third who came later, its
// shares and its meetings. Every name and number is invented. Used by books-co.test.mjs and the tests beside it; no page reads this file.
import { inflateRawSync } from "node:zlib";
const id = (n) => `00000000-0000-4000-8700-${String(n).padStart(12, "0")}`;
export const WHO = { asha: id(1), binod: id(2), chitra: id(3), dev: id(4) }, NONE = id(99);
export const CIN = "U46632DL2019PTC123456", BORN = "2019-07-15";
/** What the owner typed about the company: everything a paper can ask for. */
export const CO = {
  opc: false, group: false, cin: CIN, born: BORN, office: "1 TEST Road, Delhi 110001", email: "office@example.com", phone: "90000 00000", site: "", face: 1000, auth: 1_00_00_000_00, work: "trade in phones and their parts", nic: "46632", makes: false,
  auditor: { firm: "TEST and Co", frn: "012345N", pan: "AAAFT1234A", by: "TEST Auditor", mno: "123456", email: "ca@example.com", address: "2 TEST Road, Delhi 110001", from: 2024, years: 5 }, loans: { "loan:l1": "bank", "loan:l2": "nbfc" },
};
const office = (o) => ({ din: "", role: "dir", from: BORN, to: "", why: "", kyc: "", dinDay: "", ...o }), person = (name, o = {}) => ({ name, father: "TEST Father", pan: "", address: "3 TEST Lane, Delhi 110002", email: "", phone: "", gender: "", kind: "person", promoter: false, near: false, dir: null, ...o });
export const PEOPLE = {
  asha: person("TEST Asha", { pan: "AAAPA1111A", gender: "f", promoter: true, dir: office({ din: "01111111", role: "md", kyc: "2025-09-10" }) }), binod: person("TEST Binod", { pan: "AAAPB2222B", gender: "m", promoter: true, dir: office({ din: "02222222", kyc: "2023-09-01" }) }),
  chitra: person("TEST Chitra", { pan: "AAAPC3333C", gender: "f", near: true }), dev: person("TEST Dev", { pan: "AAAPD4444D", gender: "m", dir: office({ din: "03333333", role: "add", from: "2026-10-01", dinDay: "2025-12-01" }) }),
};
const move = (day, way, from, to, n, price = 0) => ({ day, way, from, to, n, price, note: "" });
export const MOVES = [move(BORN, "first", "", WHO.asha, 6000, 1000), move(BORN, "first", "", WHO.binod, 4000, 1000), move("2026-08-01", "transfer", WHO.binod, WHO.chitra, 1000, 2500), move("2026-11-01", "issue", "", WHO.chitra, 500, 5000)];
export const item = (k, f = {}, text = "") => ({ k, f, text });
const meet = (kind, no, day, o = {}) => ({ kind, no, day, time: "11:00", end: "11:45", place: "", video: "", sent: "", post: false, urgent: "", y: 0, items: [], held: true, chair: WHO.asha, here: [WHO.asha, WHO.binod], came: [], auditor: false, guests: "", against: "", kept: "", ...o });
export const MEETINGS = [
  meet("board", "1/2026-27", "2026-05-20", { sent: "2026-05-10", kept: "2026-06-10", items: [item("disc"), item("accounts", { y: "2025", s: WHO.asha, t: WHO.binod })] }),
  meet("board", "2/2026-27", "2026-08-28", { sent: "2026-08-18", kept: "2026-09-15", items: [item("report", { y: "2025" }), item("callagm", { y: "2025" })] }),
  meet("agm", "7", "2026-09-28", { sent: "2026-09-04", kept: "2026-10-10", y: 2025, auditor: true, came: [{ id: WHO.asha, by: "self" }, { id: WHO.binod, by: "self" }, { id: WHO.chitra, by: "proxy" }], items: [item("adopt", { prop: WHO.asha, sec: WHO.binod, voted: "all" })] }),
  meet("board", "3/2026-27", "2026-12-10", { sent: "2026-12-01", kept: "", here: [WHO.asha, WHO.dev], items: [item("dirloan", { who: WHO.asha, sum: "20000000", terms: "within three years" })] }),
];
/** As the database hands them over. */
export const coRows = ({ people = PEOPLE, moves = MOVES, meetings = MEETINGS } = {}) => [
  ...Object.entries(people).map(([k, p], i) => ({ id: WHO[k] ?? id(50 + i), kind: "person", day: null, data: p, created_at: `2026-04-01T00:00:${String(i).padStart(2, "0")}Z` })), ...moves.map(({ day, ...data }, i) => ({ id: id(200 + i), kind: "shares", day, data, created_at: `2026-04-01T00:01:${String(i).padStart(2, "0")}Z` })),
  ...meetings.map(({ day, ...data }, i) => ({ id: id(300 + i), kind: "meeting", day, data, created_at: `2026-04-01T00:02:${String(i).padStart(2, "0")}Z` })),
];
export const newMeet = meet;
/** A year in which nothing special happened, every question answered. `asks`: the keys and usual answers of lib/books-co-asks.ts. */
export const calmYear = (asks, o = {}) => ({ ask: Object.fromEntries(asks.map((a) => [a.k, { a: a.calm ?? (["posh", "comply"].includes(a.k) ? "yes" : "no"), t: "" }])), own: {}, done: {}, pay: {}, dividend: 0, staff: { f: 2, m: 3, t: 0 }, harass: { got: 0, done: 0, open: 0 }, small: "", audit: "", signed: "", ...o });
/** The files in a ZIP (a Word file is one). */
export function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), n = buf.readUInt16LE(end + 10); let at = buf.readUInt32LE(end + 16); const out = new Map();
  for (let i = 0; i < n; i++) { const way = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), len = buf.readUInt16LE(at + 28), from = buf.readUInt32LE(at + 42), name = buf.toString("utf8", at + 46, at + 46 + len), start = from + 30 + buf.readUInt16LE(from + 26) + buf.readUInt16LE(from + 28), raw = buf.subarray(start, start + size); out.set(name, way ? inflateRawSync(raw) : raw); at += 46 + len + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32); }
  return out;
}
