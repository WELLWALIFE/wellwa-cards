// A private company behind the books: what is typed about it, the share register, the dates of a year, the figures of its papers and forms.
// Dates and shares are checked with sums worked out by hand; the sheets must say what the final accounts say. Every name is invented.
import assert from "node:assert/strict"; import { test } from "node:test"; import { createJiti } from "jiti";
import { makeShop } from "./books-sample.mjs"; import { BORN, calmYear, CIN, CO, coRows, item, MEETINGS, MOVES, newMeet, NONE, PEOPLE, WHO } from "./books-co-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [M, G, B, K, C, D, F, Q, N, O, T, L, H, R] = await Promise.all(["mobile", "gst", "books", "books-stock", "books-co", "books-co-dates", "books-co-facts", "books-co-asks", "books-co-notes", "books-co-forms", "books-co-trace", "books-law", "books-final", "books-report"].map((f) => jiti.import(`./${f}.ts`)));
const TODAY = "2026-12-28", isSay = (v) => typeof v?.en === "string" && typeof v?.hi === "string" && !("name" in v) && !("day" in v), sum = (xs) => xs.reduce((a, x) => a + x, 0), CALM = Q.asksFor(false);
const co = (o = {}) => C.companyOf(coRows(o)), badText = /undefined|NaN|\[object|null/, okSay = (s, at) => assert.ok(s.en && s.hi && !badText.test(s.en + s.hi), `${at}: ${s.en} | ${s.hi}`);

/* ---------------- what is typed ---------------- */

test("the company: what fits stays, what does not is left out; the CIN says the trade, the year and the kind", () => {
  assert.equal(CIN.length, 21); assert.deepEqual(C.cinSays(CIN), { nic: "46632", year: 2019, opc: false }); assert.deepEqual(C.cinSays("U46632DL2022OPC000001"), { nic: "46632", year: 2022, opc: true }); assert.equal(C.cinSays("U46632DL2019PTC12345"), null);
  const x = C.cleanCo({ ...CO, cin: " u46632dl2019ptc123456 ", office: "1 TEST\n Road", loans: { "loan:l1": "bank", "loan:l2": "aunt", "bank:b1": "bank", loan_other: "director" }, auditor: { ...CO.auditor, frn: "012345n", pan: "wrong", from: 1900, years: 9 }, face: -5, rubbish: 1 });
  assert.equal(x.cin, CIN); assert.equal(x.office, "1 TEST Road"); assert.deepEqual(x.loans, { "loan:l1": "bank", loan_other: "director" }); assert.deepEqual([x.auditor.frn, x.auditor.pan, x.auditor.from, x.auditor.years, x.face], ["012345N", "", 0, 0, 0]); assert.ok(!("rubbish" in x));
  assert.deepEqual(C.cleanCo(CO), CO, "clean again changes nothing"); assert.deepEqual(C.cleanCo(null), C.NO_CO); assert.deepEqual(Object.keys(C.CO_SAY).sort(), Object.keys(C.NO_CO).sort(), "every detail has a name for the history");
});

test("people: a director needs a first day, numbers have their form, nothing lies in the future", () => {
  const p = (o, d) => C.cleanPerson({ ...PEOPLE.asha, ...o, ...(d === undefined ? {} : { dir: d === null ? null : { ...PEOPLE.asha.dir, ...d } }) }, TODAY), refused = (v, words) => { assert.ok(isSay(v), JSON.stringify(v)); assert.match(v.en, words); };
  assert.deepEqual(p({}), PEOPLE.asha); refused(p({ name: " " }), /name/); refused(p({ pan: "ABC" }), /PAN/); refused(p({}, { din: "123" }), /DIN/); refused(p({}, { from: "" }), /since when/); refused(p({}, { to: "2018-01-01" }), /before/); refused(p({}, { from: "2027-01-01" }), /to come/);
  assert.equal(p({ kind: "robot", gender: "x" }).kind, "person"); assert.equal(p({}, { to: "", why: "ill" }).dir.why, "", "a reason only with a last day"); assert.equal(p({}, null).dir, null);
  const c = co(); assert.deepEqual(C.directorsOn(c.people, "2026-09-30").map((d) => d.name), ["TEST Asha", "TEST Binod"]); assert.deepEqual(C.directorsOn(c.people, "2026-10-01").map((d) => d.name), ["TEST Asha", "TEST Binod", "TEST Dev"], "the managing director first, an additional one last");
  assert.deepEqual(C.directorsIn(co({ people: { ...PEOPLE, binod: { ...PEOPLE.binod, dir: { ...PEOPLE.binod.dir, to: "2026-04-01" } } } }).people, "2026-04-01", "2027-03-31").map((d) => d.name), ["TEST Asha", "TEST Binod", "TEST Dev"], "in office on the first day only"); assert.equal(C.namedIn(c, WHO.dev), true, "came to a Board meeting"); assert.equal(C.namedIn(C.companyOf(coRows({ meetings: [] })), WHO.dev), false);
  assert.equal(C.namedIn(C.companyOf(coRows({ moves: [], meetings: [newMeet("agm", "7", "2026-09-28", { chair: "", here: [], items: [item("adopt", { prop: WHO.chitra })] })] })), WHO.chitra), true, "who proposed a resolution stays on the list");
});

/* ---------------- shares ---------------- */

test("the share register: who holds how many on any day, and nobody gives away what they do not have", () => {
  const c = co(), on = (d) => Object.fromEntries(C.holdersOn(c, d).map((h) => [h.p.name.slice(5), [h.n, h.bp]]));
  assert.deepEqual(on("2019-07-14"), {}); assert.deepEqual(on("2026-07-31"), { Asha: [6000, 6000], Binod: [4000, 4000] }); assert.deepEqual(on("2026-08-01"), { Asha: [6000, 6000], Binod: [3000, 3000], Chitra: [1000, 1000] }); assert.deepEqual(on("2026-11-01"), { Asha: [6000, 5714], Binod: [3000, 2857], Chitra: [1500, 1429] }); assert.equal(C.totalOn(c.moves, TODAY), 10_500); assert.equal(C.shortOn(c.moves), "");
  const add = (o) => C.cleanMove({ day: "2026-12-01", way: "transfer", from: WHO.binod, to: WHO.asha, n: 100, price: 2000, note: "", ...o }, { people: c.people, moves: c.moves, today: TODAY }), refused = (o, words) => { const r = add(o); assert.ok(isSay(r) && words.test(r.en), JSON.stringify(r)); };
  assert.deepEqual(add({}), { day: "2026-12-01", way: "transfer", from: WHO.binod, to: WHO.asha, n: 100, price: 2000, note: "" }); refused({ n: 3001 }, /not have so many/); assert.ok(!isSay(add({ n: 3000 }))); refused({ day: "2026-07-01", n: 3500 }, /not have so many/); refused({ day: "2019-07-15", n: 4001 }, /not have so many/); assert.ok(!isSay(add({ day: "2019-07-15", n: 3000 })), "on the day the company began, after the first shares");
  refused({ n: 0 }, /how many/); refused({ day: "2027-01-01" }, /to come/); refused({ to: WHO.binod }, /two different/); refused({ to: NONE }, /whose/); refused({ way: "back", n: 5000 }, /not have/); const back = add({ way: "back", n: 500 }); assert.deepEqual([back.from, back.to], [WHO.binod, ""]); const bonus = add({ way: "bonus", price: 999, from: WHO.asha }); assert.deepEqual([bonus.from, bonus.to, bonus.price], ["", WHO.asha, 0], "a bonus share costs nothing and comes from the company");
});

test("shares for the earnings per share: by days, bonus shares from the start of both years", () => {
  const a = (moves, y, till) => C.averageShares(moves, `${y}-04-01`, `${y + 1}-03-31`, till); assert.equal(a(MOVES, 2025), 10_000); assert.equal(a(MOVES, 2026), (10_000 * 365 + 500 * 151) / 365, "500 more for the 151 days from 1 November"); assert.equal(a(MOVES, 2027), 10_500);
  const bonus = [...MOVES, { ...MOVES[3], day: "2027-02-01", way: "bonus", n: 10_500, price: 0 }]; assert.equal(a(bonus, 2026), (10_000 * 365 + 500 * 151) / 365 + 10_500); assert.equal(a(bonus, 2025, "2027-03-31"), 20_500, "last year beside it too"); assert.equal(a(bonus, 2025), 10_000, "but not while the bonus is still to come");
  const back = [...MOVES, { ...MOVES[3], day: "2027-03-31", way: "back", from: WHO.asha, to: "", n: 365 }]; assert.equal(a(back, 2026), (10_000 * 365 + 500 * 151 - 365) / 365); assert.equal(a([], 2026), 0);
  assert.equal(C.averageShares(MOVES, "2026-04-01", TODAY), (10_000 * 272 + 500 * 58) / 272, "a running year until today");
});

/* ---------------- meetings and a year ---------------- */

test("meetings: cleaned, numbered, found by the year they are for", () => {
  const c = co(), ask = { people: c.people, today: TODAY, born: BORN }, m = (o) => C.cleanMeeting({ ...MEETINGS[0], ...o }, ask), refused = (o, words) => { const r = m(o); assert.ok(isSay(r) && words.test(r.en), JSON.stringify(r)); };
  assert.deepEqual(m({}), MEETINGS[0]); refused({ day: "" }, /date/); refused({ day: "2019-07-01" }, /formed after/); refused({ day: "2027-01-10", sent: "", kept: "" }, /still to come/); assert.ok(!isSay(m({ day: "2027-01-10", held: false, sent: "" }))); refused({ sent: "2026-05-21" }, /notice/); refused({ kept: "2026-05-01" }, /after the meeting/); refused({ kept: "2026-12-29" }, /after the meeting/);
  const odd = m({ chair: NONE, here: [WHO.asha, WHO.asha, NONE, "x"], came: [{ id: WHO.chitra, by: "bird" }, { id: WHO.chitra, by: "proxy" }], time: "25:00", items: [{ k: "own", f: { name: "x", "bad key": "y", empty: "" } }, { k: "<b>" }, null] }); assert.deepEqual([odd.chair, odd.here, odd.came, odd.time], ["", [WHO.asha], [{ id: WHO.chitra, by: "self" }], ""]); assert.deepEqual(odd.items, [{ k: "own", f: { name: "x" }, text: "" }]);
  assert.equal(C.nextNo(c, "board", "2026-12-28", BORN, 0), "4/2026-27"); assert.equal(C.nextNo(c, "board", "2027-04-02", BORN, 0), "1/2027-28"); assert.equal(C.nextNo(c, "egm", "2026-12-28", BORN, 0), "1/2026-27"); assert.equal(C.nextNo(c, "agm", "2027-09-20", BORN, 2026), "8"); assert.equal(C.nextNo(c, "agm", "2027-09-20", "", 2026), "", "without the day of incorporation nobody knows");
  assert.equal(C.firstYear("2019-07-15"), 2019); assert.equal(C.firstYear("2027-02-10"), 2027, "formed in February: the first accounts end in March of the next year"); assert.equal(C.firstYear("2027-03-31"), 2027); assert.equal(C.firstYear("2027-04-01"), 2027);
  assert.equal(C.agmOf(c, 2025).no, "7"); assert.equal(C.agmOf(c, 2026), null); assert.equal(C.boardFor(c, "accounts", 2025).no, "1/2026-27"); assert.equal(C.boardFor(c, "accounts", 2026), null); assert.equal(C.heldIn(c, "board", "2026-04-01", "2027-03-31").length, 3);
});

test("a year: only what was touched changes, null takes an answer away, nonsense is left out", () => {
  const one = C.cleanYear({ ask: { nature: { a: "no", t: "" }, "bad key": { a: "no" }, fx: { a: "maybe" } }, own: { "rep:affairs": "TEST words", "ratio:current": " " }, done: { "aoc4:2025": { day: "2026-12-01", ref: "TEST1" }, "dpt3:2025": { no: true, ref: "none" }, x: { day: "1" } }, pay: { [WHO.asha]: { salary: 60_000_00, commission: "x" }, [WHO.dev]: {} }, dividend: 250, staff: { f: 1.6 }, small: "perhaps", audit: "2026-08-20" });
  assert.deepEqual(one, { ask: { nature: { a: "no", t: "" } }, own: { "rep:affairs": "TEST words" }, done: { "aoc4:2025": { day: "2026-12-01", ref: "TEST1" }, "dpt3:2025": { day: "", ref: "none", no: true } }, pay: { [WHO.asha]: { salary: 60_000_00, commission: 0, other: 0 } }, dividend: 250, staff: { f: 2, m: 0, t: 0 }, harass: null, small: "", audit: "2026-08-20", signed: "" });
  const two = C.patchYear(one, { ask: { fx: { a: "yes", t: "TEST" } }, own: { "rep:affairs": null }, staff: null }); assert.deepEqual([two.ask, two.own, two.staff, two.dividend, two.done], [{ nature: { a: "no", t: "" }, fx: { a: "yes", t: "TEST" } }, {}, null, 250, one.done]); assert.deepEqual(C.patchYear(one, null), one); assert.deepEqual(C.coYearOf([], 2026), C.NO_YEAR); assert.deepEqual(Object.keys(C.YEAR_SAY).sort(), Object.keys(C.NO_YEAR).filter((k) => k !== "ask" && k !== "done").sort());
});

/* ---------------- dates ---------------- */

const dates = (o = {}) => ({ co: CO, c: co(), yearOf: () => C.NO_YEAR, begin: "2026-04-01", today: TODAY, small: () => true, loans: () => true, waiting: () => null, ...o }), row = (d, key) => D.datesOf(d).find((r) => r.key === key), done = (y, marks) => (n) => (n === y ? C.cleanYear({ done: marks }) : C.NO_YEAR);

test("the forms after a yearly meeting: the earlier of two readings, more time where a circular gave it, the fee from the day of the Act", () => {
  const held = co({ meetings: [newMeet("agm", "8", "2027-09-30", { y: 2026, items: [item("adopt"), item("aud")] })] }), at = (key, o = {}) => row(dates({ c: held, today: "2027-10-01", ...o }), key);
  assert.deepEqual([at("adt1:2026").due, at("aoc4:2026").due, at("mgt7:2026").due], ["2027-10-14", "2027-10-29", "2027-11-28"]); assert.deepEqual([at("adt1:2026").latest, at("aoc4:2026").latest, at("mgt7:2026").latest], ["2027-10-15", "2027-10-30", "2027-11-29"]); assert.equal(at("aoc4:2026").guess, undefined); assert.match(at("mgt7:2026").say.en, /^MGT-7A/); assert.match(at("mgt7:2026", { small: () => false }).say.en, /^MGT-7:/);
  assert.equal(at("aoc4:2026").go, "r=forms&y=2026&open=aoc4"); const old = at("aoc4:2025"); assert.equal(old.go, undefined, "no figures here for a year before the books"); assert.match(old.sub.en, /2025-26 were not kept here/);
  const late = at("aoc4:2026", { today: "2027-11-08" }); assert.deepEqual([late.state, late.over, late.fee], ["late", 10, 10 * 100_00]); assert.equal(at("adt1:2026", { today: "2027-11-08" }).fee, 0, "the fee of a hundred a day is that of two forms only");
  const paid = at("aoc4:2026", { today: "2027-12-20", yearOf: done(2026, { "aoc4:2026": { day: "2027-11-03", ref: "TESTSRN" } }) }); assert.deepEqual([paid.state, paid.over, paid.fee, paid.done], ["done", 5, 500_00, { day: "2027-11-03", ref: "TESTSRN" }]);
  // The year 2025-26: the meeting was on 28 September 2026, the circular gives time until 31 December and 31 January.
  const now = row(dates(), "aoc4:2025"); assert.deepEqual([now.due, now.more, now.state, now.fee], ["2026-10-27", "2026-12-31", "soon", 0]); const back = row(dates(), "mgt7:2025"); assert.deepEqual([back.due, back.more, back.state], ["2026-11-26", "2027-01-31", "soon"]);
  const after = row(dates({ today: "2027-01-05" }), "aoc4:2025"); assert.deepEqual([after.state, after.over, after.fee], ["late", 70, 7000_00]); const intime = row(dates({ today: "2027-01-05", yearOf: done(2025, { "aoc4:2025": { day: "2026-12-31", ref: "" } }) }), "aoc4:2025"); assert.deepEqual([intime.state, intime.over, intime.fee], ["done", 0, 0]);
});

test("the yearly meeting itself: six months, fifteen from the last one, nine for the first; without it the forms count from its last day", () => {
  assert.equal(D.agmDue(BORN, 2026, "2026-09-28"), "2027-09-30"); assert.equal(D.agmDue(BORN, 2026, "2026-05-02"), "2027-08-01", "fifteen months end earlier"); assert.equal(D.agmDue(BORN, 2019, ""), "2020-12-31"); assert.equal(D.agmDue("2027-02-10", 2027, ""), "2028-12-31");
  const next = row(dates(), "agm:2026"); assert.deepEqual([next.due, next.state, next.go], ["2027-09-30", "later", "r=meet&open=new-agm&y=2026"]); assert.equal(row(dates(), "agm:2025").state, "done"); const f = row(dates(), "aoc4:2026"); assert.deepEqual([f.due, f.guess], ["2027-10-29", true]);
  assert.equal(row(dates(), "adt1:2025"), undefined, "nobody was appointed at that meeting"); assert.equal(row(dates(), "adt1:2026"), undefined, "the five years run on"); assert.ok(row(dates({ co: { ...CO, auditor: C.NO_AUDITOR } }), "adt1:2026"), "not known: shown with its condition");
  const missed = row(dates({ c: co({ meetings: [] }), today: "2026-12-28" }), "agm:2025"); assert.deepEqual([missed.due, missed.state], ["2026-09-30", "late"]);
});

test("a One Person Company: 180 and 240 days from 31 March, no members' meeting, one director needs no Board meeting", () => {
  const alone = co({ people: { asha: PEOPLE.asha }, moves: [MOVES[0]], meetings: [] }), d = dates({ co: { ...CO, opc: true }, c: alone, today: "2027-05-01" }), keys = D.datesOf(d).map((r) => r.key);
  assert.deepEqual([row(d, "aoc4:2026").due, row(d, "mgt7:2026").due], ["2027-09-26", "2027-11-25"]); assert.ok(!keys.some((k) => /^(agm|adt1|board)/.test(k)), keys.join(" ")); assert.ok(D.datesOf(dates({ co: { ...CO, opc: true }, c: co(), today: "2027-05-01" })).some((r) => r.key.startsWith("board:")), "two directors have to meet");
});

test("Board meetings: one in each half of the calendar year, ninety days apart; for a bigger company four a year", () => {
  assert.deepEqual([row(dates(), "board:2026:1").done.day, row(dates(), "board:2026:2").done.day], ["2026-05-20", "2026-08-28"]); const next = row(dates({ today: "2027-01-03" }), "board:2027:1"); assert.equal(next.due, "2027-06-30"); assert.match(next.sub.en, /not before 10 March 2027/, "10 December and ninety days");
  const big = D.datesOf(dates({ small: () => false })).find((r) => r.key.startsWith("board:")); assert.equal(big.key, "board:2026:n4"); assert.equal(big.due, "2026-12-31"); assert.match(big.sub.en, /3 held in 2026, the last on 10 December 2026/); const spring = D.datesOf(dates({ small: () => false, today: "2027-02-01" })).find((r) => r.key.startsWith("board:")); assert.equal(spring.due, "2027-04-09", "120 days after 10 December");
});

test("loans, waiting suppliers, demat shares: off when the books show nothing, never when they do not know", () => {
  assert.equal(row(dates(), "dpt3:2025").due, "2026-06-30"); assert.equal(row(dates(), "dpt3:2025").state, "late"); const none = row(dates({ loans: () => false }), "dpt3:2025"); assert.equal(none.state, "off"); okSay(none.why, "why"); assert.equal(row(dates({ loans: () => null }), "dpt3:2025").state, "late", "not known is not nothing");
  const two = row(dates({ waiting: (d) => (d === "2026-09-30" ? 2 : 0) }), "msme1:2026:1"); assert.deepEqual([two.due, two.state], ["2026-10-31", "late"]); assert.match(two.sub.en, /^2 micro or small suppliers/); assert.equal(row(dates({ waiting: () => 0 }), "msme1:2026:1").state, "off"); assert.equal(row(dates(), "msme1:2026:2").due, "2027-04-30");
  assert.equal(row(dates(), "pas6:2026:1"), undefined, "a small company"); assert.equal(row(dates({ small: () => false }), "pas6:2026:1").due, "2026-11-28"); const off = row(dates({ yearOf: done(2025, { "dpt3:2025": { no: true, ref: "TEST reason" } }) }), "dpt3:2025"); assert.deepEqual([off.state, off.why.en, off.fee], ["off", "TEST reason", 0]);
});

test("directors' KYC every third year; what cannot be told is said, not guessed", () => {
  assert.equal(D.kycDue({ kyc: "2026-01-20", dinDay: "" }), "2028-06-30"); assert.equal(D.kycDue({ kyc: "", dinDay: "2025-12-01" }), "2029-06-30"); assert.equal(D.kycDue({ kyc: "2023-09-01", dinDay: "" }), null); assert.equal(D.kycDue({ kyc: "", dinDay: "" }), null);
  const d = dates(), asha = row(d, `kyc:2028:${WHO.asha}`); assert.deepEqual([asha.due, asha.go], ["2028-06-30", `r=people&open=${WHO.asha}`]); assert.ok(row(d, `kyc:2029:${WHO.dev}`)); assert.deepEqual(D.kycOpen(d).map((p) => p.name), ["TEST Binod"]);
});

test("what a decision brings with it: DIR-12, MGT-14, the dividend within thirty days", () => {
  const dev = row(dates(), `dir12:${WHO.dev}:from`); assert.deepEqual([dev.due, dev.latest, dev.state], ["2026-10-30", "2026-10-31", "late"]); assert.ok(!D.datesOf(dates()).some((r) => r.key.startsWith(`dir12:${WHO.asha}`)), "directors of the first day stand in the papers of the incorporation");
  const left = row(dates({ c: co({ people: { ...PEOPLE, binod: { ...PEOPLE.binod, dir: { ...PEOPLE.binod.dir, to: "2026-12-20", why: "resigned" } } } }) }), `dir12:${WHO.binod}:to`); assert.deepEqual([left.due, left.state], ["2027-01-18", "soon"]);
  const c = co({ meetings: [newMeet("agm", "7", "2026-12-01", { y: 2025, items: [item("adopt"), item("div")] }), newMeet("egm", "1/2026-27", "2026-12-05", { items: [item("spec", { vote: "spe" })] }), newMeet("egm", "2/2026-27", "2026-12-06", { items: [item("spec", { vote: "ord" })] })] }), id = (no) => c.meetings.find((m) => m.no === no).id, d = dates({ c });
  assert.equal(row(d, `pay:${id("7")}`).due, "2026-12-30"); assert.match(row(d, `pay:${id("7")}`).sub.en, /separate bank account by 6 December 2026/); assert.equal(row(d, `mgt14:${id("1/2026-27")}`).due, "2027-01-03"); assert.equal(row(d, `mgt14:${id("2/2026-27")}`), undefined, "an ordinary resolution stays in the company");
});

test("a company formed a moment ago: its first steps, and no year before it", () => {
  const born = "2026-08-10", d = dates({ co: { ...CO, born }, begin: born, c: co({ meetings: [], moves: [], people: { asha: { ...PEOPLE.asha, dir: { ...PEOPLE.asha.dir, from: born } } } }) }), got = Object.fromEntries(D.datesOf(d).map((r) => [r.key, r.due]));
  assert.deepEqual([got.firstboard, got.auditor1, got.cert, got.inc20a, got["agm:2026"]], ["2026-09-08", "2026-09-08", "2026-10-09", "2027-02-05", "2027-12-31"]); assert.ok(!Object.keys(got).some((k) => /:2025/.test(k)), Object.keys(got).join(" ")); assert.equal(D.datesOf({ ...d, today: "2028-01-01" }).some((r) => r.key === "inc20a"), false, "after a year nobody needs them");
});

test("every date has both languages, a rule and a state; late ones stand first", () => {
  const all = [dates(), dates({ small: () => false }), dates({ co: { ...CO, opc: true } }), dates({ co: C.NO_CO, c: C.NO_COMPANY }), dates({ today: "2028-02-01", waiting: () => 3 })], order = ["late", "soon", "later", "off", "done"];
  for (const d of all) { const rows = D.datesOf(d); assert.ok(rows.length > 3); assert.equal(new Set(rows.map((r) => `${r.y} ${r.key}`)).size, rows.length, "a date stands once"); rows.forEach((r, i) => { okSay(r.say, r.key); okSay(r.sub, r.key); assert.ok(r.rule && /^\d{4}-\d\d-\d\d$/.test(r.due), r.key); assert.ok(Object.hasOwn(C.DATE_SAY, r.key.split(":")[0]), `${r.key} has no name for the history`); if (i) assert.ok(order.indexOf(rows[i - 1].state) <= order.indexOf(r.state)); }); const n = D.datesOpen(rows); assert.equal(n.late, rows.filter((r) => r.state === "late").length); }
});

/* ---------------- the figures of a year ---------------- */

const LATER = [...MEETINGS, newMeet("board", "1/2027-28", "2027-04-20", { items: [item("disc")] }), newMeet("board", "2/2027-28", "2027-08-20", { here: [WHO.asha, WHO.binod, WHO.dev], items: [item("accounts", { y: "2026", s: WHO.asha, t: WHO.binod })] }), newMeet("board", "3/2027-28", "2027-09-01", { items: [item("report", { y: "2026", s: WHO.asha, t: WHO.binod })] }), newMeet("agm", "8", "2027-09-25", { y: 2026, items: [item("adopt")] })];
const YEAR26 = calmYear(CALM, { audit: "2027-08-25", signed: "2027-09-01" }), kept = (y, data) => ({ year: y, stock_paise: null, stock_by_name: "", stock_at: null, data: { co: data } });
function company(seed, { today = "2027-12-01", prefs = CO, rows = coRows({ meetings: LATER }), years = [kept(2026, YEAR26), kept(2023, { done: { "adt1:2023": { day: "2024-10-10", ref: "TESTADT1" } } })] } = {}) {
  const shop = makeShop({ M, G }, seed, { entity: "company", begin: "2026-04-01" }), st = K.stockBook(shop.stock), base = { ...shop.facts, today, stockAt: (d) => st.on(d).total }, bare = B.buildBooks(base), rest = B.balOf(B.balancesOn(bare, "2026-04-01"), "open_diff");
  // Ten thousand shares of ten rupees since the start, the rest of the opening balances is profit kept; in November 500 shares more at fifty rupees.
  const issue = { id: "00000000-0000-4000-8800-000000000001", kind: "receipt", code: "R/TEST/1", day: "2026-11-01", lines: [{ acc: "bank:b1", p: 25_000_00 }, { acc: "share_capital", p: -5_000_00 }, { acc: "premium", p: -20_000_00 }], who: "TEST Chitra", about: "", ref: "", ca: false, cancelled: false, created_at: "2026-11-01T06:00:00Z", created_by_name: "TEST", src: "hand" };
  const facts = { ...base, vouchers: [...base.vouchers, issue], opening: [...base.opening, { acc: "share_capital", p: -1_00_000_00 }, { acc: "reserves", p: rest + 1_00_000_00 }] }, b = B.buildBooks(facts), head = { saved: true, setup: facts.setup, prefs: { modes: {}, main: "b1", unknown: "cash", legal: "TEST Phones Private Limited", pan: "AAACT1234A", tan: "", place: {}, co: prefs }, opening: facts.opening, accounts: facts.accounts, moves: {}, parties: [], years, locks: { to: "", at: {} } };
  const x = { b, facts, st, head, co: rows }, c = C.companyOf(rows), final = { b, accounts: facts.accounts, place: {}, small: () => false, last: {}, shares: (f, t, till) => C.averageShares(c.moves, f, t, till) }, paper = { name: "TEST Phones Private Limited", pan: "AAACT1234A", co: prefs, c, today, yearOf: (y) => C.coYearOf(years, y), small: (y) => F.coFacts(x, "", y, final).small.yes }; return { x, final, paper, v: (y = 2026) => F.coFacts(x, "", y, final) };
}
const SEEDS = [31, 32, 33, 34], MADE = SEEDS.map((s) => company(s));
function okTable(t, at) {
  okSay(t.title, `${at} ${t.key}`); okSay(t.sub, `${at} ${t.key}`); for (const n of t.notes) okSay(n, `${at} ${t.key}`); assert.ok(t.rows.length, `${at} ${t.key} is empty`);
  for (const r of t.rows) { assert.ok(r.c.length <= t.cols.length, `${at} ${t.key}: more cells than columns`); for (const c of r.c) { if (typeof c === "number") assert.ok(Number.isFinite(c) && !Object.is(c, -0), `${at} ${t.key}: ${c}`); else if (typeof c === "string") assert.ok(!badText.test(c), `${at} ${t.key}: ${c}`); else if (c) assert.ok(typeof c.en === "string" && typeof c.hi === "string" && !badText.test(c.en + c.hi), `${at} ${t.key}: ${c.en}`); } }
}
const en = (c) => (c && typeof c === "object" ? c.en : c), find = (t, words) => t.rows.find((r) => typeof en(r.c[0]) === "string" && en(r.c[0]).startsWith(words)), of = (s, key) => s.reports.find((r) => r.key === key);

test("the facts of a year: loans, net worth and sales are those of the final accounts and the books", () => {
  for (const [i, k] of MADE.entries()) for (const y of [2026, 2027]) {
    const v = k.v(y), at = `seed ${SEEDS[i]} ${y}`, both = (n) => v.at("lt_loans")[n] + v.at("st_loans")[n]; assert.equal(sum(v.loans.map((l) => l.now)), both("now"), `${at}: loans`); assert.equal(sum(v.loans.map((l) => l.was)), both("was"), `${at}: loans of last year`); assert.equal(sum(v.loans.map((l) => l.soon)), v.at("st_loans").now, at);
    assert.equal(v.worth, v.at("capital").now + v.at("reserves").now); assert.equal(v.profit.before - v.profit.tax, v.profit.after); const foot = [...v.final.pl].reverse().find((r) => r.s === "total"); assert.equal(v.profit.after, foot.now, `${at}: profit`);
    assert.equal(v.capital, 10_500 * 1000); assert.equal(v.booked, y === 2026 ? v.capital : v.capital + 40_000_00, `${at}: the made-up shop took 40,000 rupees of capital in April 2027 that nobody wrote into the register`); assert.equal(v.shares.open, y === 2026 ? 10_000 : 10_500); assert.equal(v.holders.length, 3);
    // Sold goods and services of the bills: the books say the same, but for goods handed over with a repair.
    const acc = (a) => -sum(B.between(k.x.b, v.from, v.to).flatMap((e) => e.lines.filter((l) => l.acc === a).map((l) => l.p))), bills = sum(F.soldBy(k.x.facts, v.from, v.to).map((r) => r.p)); assert.ok(bills > 0); const books = acc("sales") + acc("services") + acc("sales_ret"); assert.ok(Math.abs(bills - books) <= Math.abs(books) * 0.05 + 100_00, `${at}: ${bills} beside ${books}`);
  }
  assert.deepEqual(MADE[0].v().loans.filter((l) => l.key.startsWith("loan:")).map((l) => [l.name.en, l.lender, l.guess]).sort(), [["TEST Loan", "bank", false], ["TEST Van loan", "nbfc", false]]); const open = company(31, { prefs: { ...CO, loans: {} } }).v().loans; assert.deepEqual(open.filter((l) => l.key.startsWith("loan:")).map((l) => [l.lender, l.guess]), [["", true], ["", true]], "a name that says nothing is not guessed");
  assert.equal(F.loansOn(MADE[0].x.b, "2027-03-31"), true); assert.equal(F.loansOn(MADE[0].x.b, "2026-03-30"), null, "before the books"); assert.equal(F.loansOn(MADE[0].x.b, "2028-03-31"), null, "still to come"); assert.equal(F.loansOn(MADE[0].x.b, "2026-03-31"), true, "the evening before the first day");
});

test("small or not: capital and the sales of the year before, a group never, the CA's word before all", () => {
  const s = (o) => F.smallOf({ co: CO, capital: 1_00_000_00, sales: 5e9, own: 0, typed: "", ...o }); assert.equal(s({}).yes, true); assert.equal(s({ capital: L.SMALL_CO.capital }).yes, true, "the limit itself is still small"); assert.equal(s({ capital: L.SMALL_CO.capital + 1 }).yes, false); assert.equal(s({ sales: L.SMALL_CO.sales + 1 }).yes, false); assert.equal(s({ sales: null, own: L.SMALL_CO.sales + 1 }).yes, false); assert.equal(s({ co: { ...CO, group: true } }).yes, false); assert.equal(s({ typed: "no" }).yes, false); assert.equal(s({ typed: "yes", co: { ...CO, group: true } }).yes, true);
  assert.equal(L.SMALL_CO.capital, 10 * 1e9, "ten crore rupees"); assert.equal(L.SMALL_CO.sales, 100 * 1e9, "a hundred crore"); for (const o of [{}, { sales: null }, { typed: "no" }, { co: { ...CO, group: true } }]) okSay(s(o).why, "why");
});

test("pay of a director: from the salary slips of the same name until somebody types it", () => {
  const k = MADE[0], v = k.v(), p = { id: WHO.asha, name: "TEST Asha" }, slip = (month, basic) => ({ id: month, title: `Salary ${month}`, person: "test  asha", phone: "", day: null, status: "paid", data: { basic, allow: 1000_00, overtime: 0, cut: 500_00, pf: 999_00 }, created_at: `${month}-28T10:00:00Z` }), x = { ...k.x, facts: { ...k.x.facts, slips: [slip("2026-05", 20_000_00), slip("2027-03", 30_000_00), slip("2027-04", 90_000_00)] } };
  const got = F.payOf({ ...v, x }, p); assert.deepEqual(got, { salary: 51_000_00, commission: 0, other: 0, slips: true }, "May and March, without April and before PF"); assert.deepEqual(F.payOf({ ...v, x, t: { ...v.t, pay: { [WHO.asha]: { salary: 1, commission: 2, other: 3 } } } }, p), { salary: 1, commission: 2, other: 3, slips: false });
});

test("the eleven ratios, two of them worked out by hand from the balance sheet", () => {
  for (const [i, k] of MADE.entries()) {
    const v = k.v(2027), rs = N.ratiosOf(v, k.final), get = (n) => rs.find((r) => r.k === n), at = (ps, n = "now") => sum(ps.map((p) => v.at(p)[n])); assert.equal(rs.length, 11); const work = at(["c_invest", "stock", "debtors", "cash", "st_adv", "c_other"]) - at(["st_loans", "msme", "payables", "ocl", "st_prov"]), wasWork = at(["c_invest", "stock", "debtors", "cash", "st_adv", "c_other"], "was") - at(["st_loans", "msme", "payables", "ocl", "st_prov"], "was"); assert.deepEqual(rs.filter((r) => r.now === null).map((r) => r.k), [...(v.worth > 0 ? [] : ["debt"]), ...(v.worth + at(["capital", "reserves"], "was") > 0 ? [] : ["equity"]), ...(work + wasWork > 0 ? [] : ["capital"]), "invest"], `seed ${SEEDS[i]}: a dash only where the figure below the line is not above zero`);
    assert.equal(get("current").now, Math.round((at(["c_invest", "stock", "debtors", "cash", "st_adv", "c_other"]) * 100) / at(["st_loans", "msme", "payables", "ocl", "st_prov"]))); if (v.worth > 0) assert.equal(get("debt").now, Math.round((at(["lt_loans", "st_loans"]) * 100) / v.worth)); assert.equal(get("profit").now, Math.round((v.profit.after * 10_000) / v.at("revenue").now)); if (at(["capital", "reserves"], "was") > 0) assert.equal(get("debt").was, Math.round((at(["lt_loans", "st_loans"], "was") * 100) / at(["capital", "reserves"], "was")), "last year from last year's own accounts");
    for (const r of N.moved(rs)) assert.ok(Math.abs(r.change) > 2500); const first = N.ratiosOf(k.v(2026), k.final); assert.ok(first.every((r) => r.was === null && r.change === null), "the first year in the books has nothing beside it");
  }
  assert.equal(N.ratioText({ pct: true }, 1234), "12.34 %"); assert.equal(N.ratioText({ pct: false }, null), "–");
});

test("the notes of a company: numbered on, both languages, and what nobody said is a visible gap", () => {
  for (const k of MADE) for (const y of [2026, 2027]) { const parts = N.companyNotes(k.v(y), k.final, 25); assert.deepEqual(parts.map((p) => /Note (\d+)\./.exec(p.key === "text" ? p.title : p.title.en)?.[1]), ["25", "26", "27", "28", "29"]); for (const p of parts) if (p.key === "text") { assert.equal(p.lines.length, 17); for (const l of p.lines) assert.ok(l && !badText.test(l), l); } else okTable(p, `notes ${y}`); }
  const text = (years) => { const k = company(31, { years }); return N.companyNotes(k.v(), k.final, 2).find((p) => p.key === "text").lines.join("\n"); }; assert.doesNotMatch(text([kept(2026, YEAR26)]), /\[/, "every question answered: nothing open"); assert.match(text([]), /\[/, "nothing answered: open places"); assert.match(text([kept(2026, calmYear(CALM, { ask: { ...YEAR26.ask, benami: { a: "yes", t: "TEST case 7 of 2026" } } }))]), /TEST case 7 of 2026/);
  const shares = (y) => N.companyNotes(MADE[0].v(y), MADE[0].final, 2).find((p) => p.key === "coshares"); assert.ok(!shares(2026).notes.some((n) => /By the share register/.test(n.en))); assert.ok(shares(2027).notes.some((n) => /By the share register the capital is ₹1,05,000, in the books it is ₹1,45,000/.test(n.en)), "register and books apart: said");
  const holders = N.companyNotes(MADE[0].v(), MADE[0].final, 2).find((p) => p.key === "coholders"), asha = holders.rows.filter((r) => r.c[0] === "TEST Asha"); assert.deepEqual(asha[0].c, ["TEST Asha", 6000, "57.14 %", 6000, "60.00 %", null]); assert.equal(asha[1].c[5], "-2.86 %", "the change of a promoter's part");
  const lists = N.listReports({ c: co(), co: CO }, TODAY); lists.forEach((t) => okTable(t, "lists")); assert.equal(lists[0].rows.at(-1).c[5], 10_500); assert.equal(lists[1].rows.length, 3); const reg = N.moveReport({ c: co() }); okTable(reg, "register"); assert.deepEqual(reg.rows.map((r) => r.c[6]), [6000, 10_000, 10_000, 10_500]);
});

/* ---------------- the forms ---------------- */

test("AOC-4: the statements in full rupees, the break-ups add up, and nothing is missing once all is written down", () => {
  for (const [i, k] of MADE.entries()) for (const y of [2026, 2027]) {
    const v = k.v(y), s = O.aoc4Sheets(v, k.paper), at = `seed ${SEEDS[i]} ${y}`; for (const t of s.reports) okTable(t, at); assert.equal(new Set(s.reports.map((t) => t.key)).size, s.reports.length); for (const m of s.missing) { okSay(m.say, at); assert.ok(["about", "people", "meet", "report", "dates"].includes(m.go)); }
    const bs = of(s, "aocb"); assert.deepEqual(bs.rows.map((r) => r.c[1]), v.final.bs.map((r) => r.now)); for (const r of bs.rows) if (typeof r.c[1] === "number") assert.equal(Math.abs(r.c[1] % 100), 0, `${at}: full rupees`); const parts = of(s, "aocc"), from = parts.rows.findIndex((r) => en(r.c[0]) === "Borrowings"), to = parts.rows.findIndex((r) => en(r.c[0]) === "Trade receivables"); assert.equal(sum(parts.rows.slice(from + 1, to).map((r) => r.c[1])), v.at("lt_loans").now + v.at("st_loans").now, `${at}: borrowings`);
    const turn = of(s, "aocd"), sales = find(turn, "Goods traded").c[1] + find(turn, "Services, in India").c[1]; assert.ok(Math.abs(sales - v.at("revenue").now) <= 200, `${at}: turnover ${sales} beside ${v.at("revenue").now}`);
  }
  const k = MADE[0], s = O.aoc4Sheets(k.v(2026), k.paper); assert.deepEqual(s.missing.map((m) => m.say.en), []); const h = of(s, "aoca"), get = (w) => find(h, w).c[1]; assert.equal(get("CIN"), CIN); assert.equal(get("Accounts signed by"), "TEST Asha, Managing Director, DIN 01111111; TEST Binod, Director, DIN 02222222"); assert.equal(get("SRN of form ADT-1"), "TESTADT1"); assert.equal(get("Number of members"), "3"); assert.equal(get("Day of the auditor's report").en, "25 August 2027");
  assert.equal(find(of(s, "aocc"), "At the end").c[1], "10,500"); assert.equal(find(of(s, "aocc"), "Premium").c[1], 500 * 4000, "500 shares, forty rupees above their face value of ten");
});

test("what is missing is on the list with the place where it is typed, and stands in the sheet as open", () => {
  const k = company(31, { prefs: { ...CO, cin: "", auditor: C.NO_AUDITOR, loans: { "loan:l1": "bank" } }, rows: coRows({ meetings: MEETINGS, people: { ...PEOPLE, binod: { ...PEOPLE.binod, dir: { ...PEOPLE.binod.dir, din: "" } } } }), years: [] }), a = O.aoc4Sheets(k.v(), k.paper), m = O.mgt7Sheets(k.v(), k.paper), has = (s, w, go) => assert.ok(s.missing.some((g) => g.say.en.startsWith(w) && g.go === go), `${w} ${go}: ${s.missing.map((g) => g.say.en).join(" | ")}`);
  has(a, "CIN", "about"); has(a, "The yearly members' meeting", "meet"); has(a, "Day of the auditor's report", "report"); has(a, "Who lent: TEST Van loan", "about"); has(a, "Auditor: Firm", "about"); has(m, "DIN of TEST Binod", "people"); has(m, "CIN", "about"); assert.equal(find(of(a, "aoca"), "CIN").c[1].en, "to be filled in"); assert.equal(new Set(a.missing.map((g) => g.say.en)).size, a.missing.length, "each once");
  const less = company(31, { rows: coRows({ meetings: LATER, moves: MOVES.filter((m) => m.way !== "issue") }) }), said = O.aoc4Sheets(less.v(), less.paper).missing; assert.deepEqual(said.map((g) => [g.say.en, g.go]), [["Share capital: ₹1,00,000 by the share register, ₹1,05,000 in the books", "people"]]);
});

test("the annual return: holders, meetings and attendance, counted from the register", () => {
  const k = MADE[0], v = k.v(2026), s = O.mgt7Sheets(v, k.paper); assert.equal(O.returnForm(v), "MGT-7A"); assert.deepEqual(s.missing.map((m) => m.say.en), []); for (const t of s.reports) okTable(t, "mgt7a");
  const p = of(s, "mgtb"), tot = p.rows.filter((r) => en(r.c[0]) === "Together").map((r) => r.c.slice(1)); assert.deepEqual(tot, [[2, 9000, "85.71 %"], [1, 1500, "14.29 %"]]); assert.deepEqual(find(p, "Women").c[1], 2); assert.deepEqual(find(p, "Members who are not").c.slice(1, 3), [1, 0], "Chitra came in the year");
  const m = of(s, "mgtc"), who = (n) => m.rows.find((r) => typeof r.c[0] === "string" && r.c[0].startsWith(n)).c.slice(1).map((c) => en(c)); assert.deepEqual(who("TEST Asha"), [3, "3 (100.00 %)", "Yes"]); assert.deepEqual(who("TEST Binod"), [3, "2 (66.67 %)", "Yes"]); assert.deepEqual(who("TEST Dev"), [1, "1 (100.00 %)", "No"], "in office since October: only the meeting of December counts");
  const agm = m.rows.find((r) => en(r.c[0])?.startsWith("Yearly members' meeting (AGM):")); assert.deepEqual(agm.c.slice(1), [3, 3, "100.00 %"]); const pay = of(s, "mgtd"); assert.deepEqual(pay.rows.map((r) => r.c[6]), [6000, 3000, 0]); assert.equal(of(s, "mgte").rows.at(-1).c[2], 1000, "the transfer of August");
  const big = company(31, { years: [kept(2026, { ...YEAR26, small: "no" })] }); assert.equal(O.returnForm(big.v()), "MGT-7"); const one = company(31, { prefs: { ...CO, opc: true }, rows: coRows({ people: { asha: PEOPLE.asha }, moves: [MOVES[0]], meetings: [] }) }), t = O.mgt7Sheets(one.v(), one.paper); assert.deepEqual(t.reports.map((r) => r.key), ["mgta", "mgtd", "mgte"], "a One Person Company has no meetings and no pattern"); t.reports.forEach((r) => okTable(r, "opc"));
});

/* ---------------- the history ---------------- */

test("what the law leaves open is named for the CA, in both languages", () => {
  assert.ok(L.CO_CHECK.length > 9); for (const c of L.CO_CHECK) { assert.ok(c.en.length > 40 && /[ऀ-ॿ]/.test(c.hi), c.en); assert.doesNotMatch(c.en, /audited|filed/); } assert.equal(new Set(L.CO_CHECK.map((c) => c.en)).size, L.CO_CHECK.length);
});

test("what was done stands in the history in words", () => {
  const all = [["coAbout", "", { what: ["cin", "auditor", "rubbish"] }], ["coPerson", "TEST Asha", { new: true }], ["coPerson", "TEST Asha", {}], ["coShares", "TEST Asha → TEST Dev", { new: true, way: "transfer", n: 1500, day: TODAY }], ["coMeeting", "4/2026-27", { new: true, kind: "board", day: TODAY }], ["coMeeting", "7", { kind: "agm", day: TODAY, held: true }], ["coOff", "TEST Asha", { kind: "person" }], ["coOff", "", { kind: "shares", n: 5, day: TODAY }], ["coOff", "7", { kind: "agm", day: TODAY }], ["coYear", "", { year: 2026, ask: ["nature", "fx"], what: ["dividend"] }], ["coDone", "aoc4", { year: 2025, day: TODAY, ref: "TESTSRN" }], ["coDone", "dpt3", { year: 2025, no: true, ref: "none" }], ["coOpen", "aoc4", { year: 2025 }]];
  for (const [what, note, d] of all) { const s = T.coTrace(what, note, d); okSay(s.title, what); if (s.more) okSay(s.more, what); } assert.equal(T.coTrace("coAbout", "", { what: ["cin", "auditor", "rubbish"] }).more.en, "CIN · Auditor"); assert.equal(T.coTrace("coShares", "A → B", { way: "transfer", n: 1500, day: TODAY }).title.en, "Shares changed: 1,500"); assert.equal(T.coTrace("coYear", "", { year: 2026, ask: ["nature", "fx"], what: ["dividend"] }).more.en, "2 questions · Dividend"); assert.equal(T.coTrace("coDone", "aoc4", { year: 2025, day: TODAY, ref: "TESTSRN" }).title.en, "AOC-4, 2025-26: marked as done"); assert.equal(T.coTrace("lock", "", {}), null);
});

test("the final accounts of a company carry the earnings per share of its register", () => {
  const k = MADE[0], f = H.finalAccounts(k.final, 2026, "2027-03-31", 100), [, pl] = R.finalReports(f, "rupees"), eps = f.pl.find((r) => r.raw); assert.ok(eps && eps.now, "there is a line"); const exact = H.finalAccounts(k.final, 2026, "2027-03-31", 1), foot = [...exact.pl].reverse().find((r) => r.s === "total"); assert.equal(eps.now, Math.round(foot.now / C.averageShares(MOVES, "2026-04-01", "2027-03-31"))); const row = (u) => R.finalReports(H.finalAccounts(k.final, 2026, "2027-03-31", R.UNITS[u].q), u)[1].rows.find((r) => r.c[1].en === "Basic").c[3]; assert.ok(pl.rows.length); assert.equal(row("paise"), eps.now, "a number in Excel"); for (const u of ["rupees", "hundreds", "thousands", "lakhs"]) assert.equal(row(u), R.moneyText(eps.now), `in rupees and paise, never ${u}`);
});
