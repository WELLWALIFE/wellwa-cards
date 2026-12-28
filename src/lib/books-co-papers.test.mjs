// The drafts of a company's papers: notice, minutes, consent, written resolutions, the directors' report. Every item a meeting can decide is
// written once with nothing typed (then every hole is a marked place) and once with everything typed (then none is left but place and
// date). The Word file and the page for the PDF say the same words. Every name is invented.
import assert from "node:assert/strict"; import { test } from "node:test"; import { createJiti } from "jiti";
import { makeShop } from "./books-sample.mjs"; import { BORN, calmYear, CIN, CO, coRows, item, MEETINGS, MOVES, newMeet, PEOPLE, unzip, WHO } from "./books-co-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [M, G, B, K, C, I, P, F, Q, RP, W, X, DX, Z] = await Promise.all(["mobile", "gst", "books", "books-stock", "books-co", "books-co-items", "books-co-papers", "books-co-facts", "books-co-asks", "books-co-report", "books-co-words", "doc-blocks", "doc-write", "books-co-dates"].map((f) => jiti.import(`./${f}.ts`)));
const TODAY = "2026-12-28", NAME = "TEST Phones Private Limited", SMALL = Q.asksFor(true), ALL = Q.asksFor(false), badText = /undefined|NaN|\[object|\bnull\b|⟧⟧|⟦⟦/;
const company = (o = {}) => ({ name: NAME, pan: "AAACT1234A", co: { ...CO, ...(o.co ?? {}) }, c: C.companyOf(coRows(o.rows)), today: o.today ?? TODAY, yearOf: () => o.year ?? C.cleanYear({ dividend: 250, ask: { remarks: { a: "no", t: "" } } }), small: () => o.small ?? true });
const textOf = (d) => [...d.head, ...d.blocks.flatMap(X.textsOf)].map(X.plainOf).join("\n"), okDoc = (d, at) => { assert.ok(d, at); const t = textOf(d); assert.doesNotMatch(t, badText, at); assert.doesNotMatch(t, /\baudited\b/i, `${at}: nothing is called audited`); assert.ok(d.name && !/[\\/:*?"<>|]/.test(d.name.replace("/", "-")), `${at}: ${d.name}`); assert.match(d.foot, /read by the company's CA or CS before it is signed/); return t; };
const add = (x, m) => { const id = "00000000-0000-4000-8700-000000000777"; x.c.meetings.push({ ...m, id }); x.c.meetings.sort((a, b) => (a.day < b.day ? -1 : 1)); return x.c.meetings.find((q) => q.id === id); };
const VALUE = { text: "TEST words", long: "TEST facts in a line", paise: "50000000", day: "2026-12-01", num: "9", year: "2025", person: WHO.asha, director: WHO.binod }, full = (k) => Object.fromEntries(I.ITEMS[k].asks.map((a) => [a.k, a.t === "pick" ? a.of[0][0] : VALUE[a.t]])), votes = { prop: WHO.asha, sec: WHO.binod, voted: "all" };

test("every item a meeting can decide: holes are marked when nothing is typed, none are left when everything is", () => {
  for (const kind of ["board", "agm", "egm"]) for (const [k, it] of I.itemsFor(kind)) for (const on of [false, true]) {
    const x = company({ rows: { meetings: MEETINGS.map((q) => ({ ...q, kept: q.kept || "2026-12-15" })) } }), m = add(x, newMeet(kind, kind === "agm" ? "8" : "9/2026-27", "2026-12-20", { sent: "2026-11-20", kept: "2026-12-28", y: kind === "agm" ? 2026 : 0, came: [{ id: WHO.asha, by: "self" }, { id: WHO.binod, by: "self" }], items: [...(kind === "agm" && k !== "adopt" ? [item("adopt", votes)] : []), item(k, on ? { ...full(k), ...votes } : {})] })), at = `${kind} ${k} ${on ? "full" : "empty"}`;
    if (k === "callagm" || k === "audr") add(x, { ...newMeet("agm", "7", "2026-12-24", { y: 2025, held: false }) });
    for (const p of ["notice", "minutes"]) { const d = P.meetingDoc(x, m, p), t = okDoc(d, `${at} ${p}`), gaps = X.gapsOf(d); if (on) assert.deepEqual(gaps, [], `${at} ${p}`); else if (it.asks.some((a) => !["y"].includes(a.k) && a.t !== "director" && a.k !== "adv" && a.k !== "till" && a.k !== "most" && a.k !== "rate" && a.k !== "why")) assert.ok(gaps.length, `${at} ${p}: nothing typed, nothing marked`); if (on && p === "minutes") assert.match(t, /RESOLVED THAT/, at); }
    for (const a of it.asks) { assert.ok(a.say.en && a.say.hi); if (a.t === "pick") assert.ok(a.of.length > 1); } assert.ok(it.say.en && it.say.hi);
  }
  assert.deepEqual(I.itemsFor("egm").map(([k]) => k), ["audok", "spec"]); assert.ok(!I.itemsFor("board").some(([k]) => k === "adopt"));
});

test("own words take the place of a draft; an unknown item breaks nothing", () => {
  const x = company(), m = add(x, newMeet("board", "9/2026-27", "2026-12-20", { items: [item("borrow", {}, "RESOLVED THAT TEST own words."), item("later")] })), t = okDoc(P.meetingDoc(x, m, "minutes"), "own"); assert.match(t, /RESOLVED THAT TEST own words\./); assert.doesNotMatch(t, /sanction letter/);
});

test("the notice of a Board meeting: who, when, where, the agenda with its notes, how to join", () => {
  const x = company(), m = x.c.meetings[1], t = okDoc(P.meetingDoc(x, m, "notice"), "notice"); for (const w of ["Meeting no. 2/2026-27", "Friday, 28 August 2026 at 11:00 a.m. at 1 TEST Road, Delhi 110001", "18 August 2026", "TEST Asha (DIN 01111111), Managing Director", "To note the minutes of meeting no. 1/2026-27 of 20 May 2026", `CIN: ${CIN}`, "7th Annual General Meeting of the company is held on Monday, 28 September 2026", "Report of the Board for the year ended 31 March 2026"]) assert.ok(t.includes(w), w); assert.ok(!t.includes("TEST Dev"), "not a director yet");
  assert.match(okDoc(P.meetingDoc(company({ rows: { meetings: [newMeet("board", "1/2026-27", "2026-12-20", { video: "https://example.com/meet", sent: "2026-12-18", urgent: "" })] } }), { ...newMeet("board", "1/2026-27", "2026-12-20", { video: "https://example.com/meet", sent: "2026-12-18" }), id: "x" }, "notice"), "video"), /How to join: https:\/\/example\.com\/meet[^]*shorter notice because of urgent business: \[why it is urgent\]/);
});

test("the minutes of a Board meeting: present and absent, quorum, the minutes before, votes against", () => {
  const x = company(), m = x.c.meetings.at(-1), t = okDoc(P.meetingDoc(x, m, "minutes"), "minutes"); for (const w of ["Thursday, 10 December 2026", "2 of 3 directors were present", "Leave of absence was granted to TEST Binod", "The minutes of meeting no. 2/2026-27 of 28 August 2026, entered in the minute book on 15 September 2026", "unsecured loan of ₹2,00,000 without interest, to be paid back within three years", "TEST Asha, director", "No director voted against"]) assert.ok(t.includes(w), w);
  assert.deepEqual(X.gapsOf(P.meetingDoc(x, m, "minutes")), ["day of the entry, within 30 days"]); const no = okDoc(P.meetingDoc(x, { ...m, against: "TEST Dev voted against the loan." }, "minutes"), "against"); assert.match(no, /TEST Dev voted against the loan\./); assert.doesNotMatch(no, /No director voted against/);
});

test("the yearly meeting: notice with its notes and the proxy form, minutes with who came for how many shares", () => {
  const x = company(), m = x.c.meetings.find((q) => q.kind === "agm"), n = okDoc(P.meetingDoc(x, m, "notice"), "agm notice"); for (const w of ["Notice of the 7th Annual General Meeting", "consider and adopt the financial statements for the year ended 31 March 2026", "may appoint a proxy", "48 hours", "Proxy form", "Attendance slip"]) assert.ok(n.includes(w), w); assert.doesNotMatch(n, /map of the way/, "everybody belongs to the family of the directors"); assert.doesNotMatch(n, /Special business/);
  assert.match(textOf(P.meetingDoc(company({ rows: { people: { ...PEOPLE, chitra: { ...PEOPLE.chitra, near: false } } } }), m, "notice")), /A map of the way/); const t = okDoc(P.meetingDoc(x, m, "minutes"), "agm minutes"); for (const w of ["2 members were present in person or by representative with 9,000 shares, and 1 by proxy with 1,000 shares, together 100.00 % of all shares", "holds no qualification and no adverse remark", "Proposed by TEST Asha, seconded by TEST Binod. The resolution was carried unanimously.", "Entered in the minute book on 10 October 2026"]) assert.ok(t.includes(w), w);
  assert.match(textOf(P.meetingDoc(company({ year: C.NO_YEAR }), m, "minutes")), /\[whether the report of the auditor holds/, "nobody but the auditor can say it"); const special = add(company(), newMeet("agm", "8", "2027-09-25", { y: 2026, sent: "2027-08-20", held: false, items: [item("spec", { ...full("spec"), vote: "spe" }), item("adopt")] })), s = textOf(P.meetingDoc(company(), special, "notice"));
  assert.ok(s.indexOf("1.\nTo consider and adopt") < s.indexOf("2.\nTEST words. To consider and, if thought fit, to pass this as a special resolution"), "ordinary business first"); assert.match(s, /Statement of facts on the special business[^]*Item 2: TEST words\nTEST facts in a line/);
});

test("the days of a notice and the consent to a shorter one", () => {
  const b = { kind: "board", post: false, day: "2026-12-20" }, a = { kind: "agm", post: false, day: "2026-09-28" }; assert.equal(P.noticeBy(b), "2026-12-12"); assert.equal(P.noticeBy({ ...b, post: true }), "2026-12-10"); assert.equal(P.noticeBy(a), "2026-09-06", "21 clear days: neither the day of sending nor that of the meeting"); assert.equal(P.isShort({ ...a, sent: "2026-09-06" }), false); assert.equal(P.isShort({ ...a, sent: "2026-09-07" }), true); assert.equal(P.isShort({ ...a, sent: "" }), false);
  const x = company(), m = { ...x.c.meetings.find((q) => q.kind === "agm"), sent: "2026-09-20" }; assert.deepEqual(P.papersOf(x, m), ["notice", "consent", "minutes"]); const d = P.meetingDoc(x, m, "consent"); assert.equal(d.blocks.filter((q) => q.t === "title").length, 3, "a page for every member"); assert.match(okDoc(d, "consent"), /I, TEST Chitra, holding 1,000 equity shares, agree under section 101\(1\)[^]*section 136\(1\)/); assert.equal(P.meetingDoc(x, x.c.meetings[0], "consent"), null);
});

test("a One Person Company decides in writing", () => {
  const x = company({ co: { opc: true }, rows: { people: { asha: PEOPLE.asha }, moves: [MOVES[0]], meetings: [newMeet("board", "1/2026-27", "2026-12-01", { here: [WHO.asha], items: [item("accounts", { y: "2025" })] }), newMeet("agm", "7", "2026-12-02", { y: 2025, items: [item("adopt")] })] } }), [b, a] = x.c.meetings;
  assert.deepEqual([P.papersOf(x, b), P.papersOf(x, a)], [["minutes"], ["minutes"]]); assert.match(okDoc(P.meetingDoc(x, b, "minutes"), "opc board"), /Resolution of the only director[^]*section 122\(4\)[^]*TEST Asha \(DIN 01111111\), the only director[^]*signs them on behalf of the Board/); assert.match(okDoc(P.meetingDoc(x, a, "minutes"), "opc member"), /Resolution of the only member[^]*section 122\(3\)/); assert.equal(P.meetingDoc(x, b, "notice"), null); assert.deepEqual(P.checkMeeting(x, b), []);
});

test("what the law would find wrong with a meeting", () => {
  const x = company(), base = x.c.meetings, on = (m, o) => P.checkMeeting(x, { ...m, ...o }).map((s) => { assert.ok(s.en && s.hi && !badText.test(s.en + s.hi), s.en); return s.en; }).join(" | "), agm = base.find((m) => m.kind === "agm"), last = base.at(-1); assert.equal(on(base[0], {}), ""); assert.equal(on(agm, {}), ""); assert.match(on(last, {}), /minute book by 8 January 2027/); assert.match(on(last, { here: [WHO.asha], kept: "2026-12-28" }), /No quorum: 1 came, 2 are needed/);
  assert.match(on(base[0], { sent: "2026-05-18" }), /should have gone out by 12 May 2026/); assert.match(on(agm, { sent: "2026-09-20" }), /95 % of the members/); assert.match(on(agm, { day: "2026-10-02", kept: "" }), /Gandhi Jayanti/); assert.match(on(agm, { time: "19:00" }), /between 9 a\.m\. and 6 p\.m\./); assert.match(on(agm, { place: "TEST Hotel, Goa" }), /same city/); assert.match(on(agm, { came: [{ id: WHO.asha, by: "self" }, { id: WHO.chitra, by: "proxy" }] }), /two members/);
  assert.match(on(agm, { items: [item("spec", { vote: "spe" })] }), /MGT-14 by 27 October 2026/); assert.match(on(last, { held: false, sent: "", items: [] }), /agenda is empty[^]*has to go out by 2 December 2026, or two days earlier by post/); assert.match(on(base[0], { kept: "2026-06-25" }), /later than 30 days/);
});

test("a new meeting starts with what it will most likely decide", () => {
  const x = company(), d = { co: x.co, c: x.c, begin: "2026-04-01" }, keys = (kind, day, y, o = x) => I.agendaFor(kind, day, y, o, (n) => Z.appoints(d, n)).map((i) => i.k); assert.deepEqual(keys("board", "2027-04-20", 0), ["disc", "accounts"], "the first meeting of a year"); assert.deepEqual(keys("board", "2026-12-28", 0), [], "accounts and report of 2025-26 are done");
  const some = company({ rows: { meetings: MEETINGS.slice(0, 1) } }); assert.deepEqual(keys("board", "2026-08-28", 0, some), ["report", "divr", "callagm"], "the accounts are approved, a dividend is written down"); assert.deepEqual(keys("board", "2026-08-28", 0, { ...some, yearOf: () => C.NO_YEAR }), ["report", "callagm"]); assert.deepEqual(keys("agm", "2027-09-25", 2026), ["adopt", "div"]); assert.deepEqual(keys("egm", "2027-01-05", 0), []);
  assert.deepEqual(I.agendaFor("agm", "2029-09-25", 2028, x, (n) => Z.appoints(d, n)).map((i) => i.k), ["adopt", "div", "aud"], "the five years of the auditor end"); const born = "2026-12-01", fresh = company({ co: { born }, rows: { meetings: [], moves: [], people: { asha: { ...PEOPLE.asha, dir: { ...PEOPLE.asha.dir, from: born } } } } }); assert.deepEqual(keys("board", "2026-12-20", 0, fresh), ["start", "disc", "auda", "bankac"], "the very first meeting"); assert.equal(BORN < born, true);
});

/* ---------------- the report ---------------- */

function yearOf(years, o = {}) {
  const shop = makeShop({ M, G }, 33, { entity: "company", begin: "2026-04-01" }), st = K.stockBook(shop.stock), facts = { ...shop.facts, today: "2027-12-01", stockAt: (d) => st.on(d).total }, b = B.buildBooks(facts), co = { ...CO, ...(o.co ?? {}) }, rows = coRows(o.rows), head = { saved: true, setup: facts.setup, prefs: { modes: {}, main: "b1", unknown: "cash", legal: NAME, pan: "", tan: "", place: {}, co }, opening: facts.opening, accounts: facts.accounts, moves: {}, parties: [], years, locks: { to: "", at: {} } };
  const x = { b, facts, st, head, co: rows }, v = F.coFacts(x, "", 2026, { b, accounts: facts.accounts, place: {}, small: () => false, last: {} }); return [v, { name: NAME, pan: "", co, c: C.companyOf(rows), today: "2027-12-01", yearOf: (y) => C.coYearOf(years, y), small: () => v.small.yes }];
}
const kept = (co) => [{ year: 2026, stock_paise: null, stock_by_name: "", stock_at: null, data: { co } }], report = (co, o) => { const [v, x] = yearOf(kept(co), o); return { v, d: RP.reportDoc(v, x), parts: RP.reportParts(v, x) }; };

test("the directors' report: nothing open when all is answered, every question open when nothing is", () => {
  const calm = report(calmYear(SMALL, { signed: "2027-09-01" })), t = okDoc(calm.d, "calm"); assert.deepEqual(X.gapsOf(calm.d), [], "nothing is left open"); for (const w of ["for the year ended 31 March 2027", "trade in phones and their parts", "The Board met 3 times", "TEST Dev (DIN 03333333) was appointed as Additional Director on 1 October 2026", "TEST and Co, Chartered Accountants (firm registration no. 012345N), appointed for the years 2024-25 to 2028-29", "section 134(5)", "TEST Asha\nManaging Director\nDIN 01111111"]) assert.ok(t.includes(w), w);
  assert.ok(t.includes(M.inr ? M.inr(calm.v.profit.after, false) : ""), "the profit of the final accounts"); const open = X.gapsOf(report({}).d); assert.ok(open.length >= 9, open.join(" | ")); const all = report(calmYear(ALL, { small: "no" })).parts.map((p) => p.k); assert.ok(all.length > calm.parts.length + 8, "a company that is not small writes the longer report"); assert.deepEqual(["reserve", "s186", "energy", "risk", "csr", "ifc", "cost", "posh"].filter((k) => !all.includes(k)), []);
  assert.deepEqual(X.gapsOf(report(calmYear(ALL, { small: "no", signed: "2027-09-01" })).d), [], "the longer one too");
});

test("own words replace a part of the report, an answer adds to it, and a contract with a related party brings the annexure", () => {
  const own = report(calmYear(SMALL, { own: { "rep:nature": "TEST first line\n\nTEST second line" } })), part = own.parts.find((p) => p.k === "nature"); assert.deepEqual([part.own, part.blocks.map((b) => b.s)], [true, ["TEST first line", "TEST second line"]]); assert.match(textOf(report(calmYear(SMALL, { ask: { ...calmYear(SMALL).ask, material: { a: "yes", t: "TEST fire in the store in May 2027" } } })).d), /TEST fire in the store in May 2027/); assert.match(textOf(report(calmYear(SMALL, { ask: { ...calmYear(SMALL).ask, material: { a: "yes", t: "" } } })).d), /\[/, "yes without a word is a hole");
  const deal = (arm) => [...MEETINGS.slice(0, 3), newMeet("board", "3/2026-27", "2026-12-10", { items: [item("rpt", { ...full("rpt"), arm })] })], far = textOf(report(calmYear(SMALL), { rows: { meetings: deal("no") } }).d), near = textOf(report(calmYear(SMALL), { rows: { meetings: deal("yes") } }).d); assert.match(far, /Form AOC-2[^]*\[why not at arm's length\]/); assert.match(near, /Form AOC-2/); assert.doesNotMatch(near, /why not at arm/); assert.doesNotMatch(textOf(report(calmYear(SMALL)).d), /Form AOC-2/);
  const money = report(calmYear(SMALL), { co: { loans: { "loan:l1": "director", "loan:l2": "bank" } } }), row = money.d.blocks.filter((b) => b.t === "table").flatMap((b) => b.rows).find((r) => r[0] === "TEST Loan"); assert.ok(row, "the loan of a director is named"); assert.equal(row[4], W.rs(money.v.loans.find((l) => l.key === "loan:l1").now));
});

/* ---------------- the files ---------------- */

/** Opening and closing tags fit, attributes are quoted, no stray sign: enough to find a broken file. */
function wellFormed(xml, at) {
  const open = []; let last = 0; for (const m of xml.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|<\?[^>]*\?>/g)) { const between = xml.slice(last, m.index); assert.doesNotMatch(between, /[<>]|&(?!(amp|lt|gt|quot|apos);)/, `${at}: ${between.slice(0, 80)}`); last = m.index + m[0].length; if (!m[2]) continue; if (m[1]) assert.equal(open.pop(), m[2], `${at}: closes ${m[2]}`); else if (!m[4]) open.push(m[2]); } assert.deepEqual(open, [], at); assert.equal(xml.slice(last).trim(), "", at);
}

test("the Word file: every part is sound, the words are those of the page, what is missing is yellow", () => {
  const nasty = company({ co: { office: 'TEST <b>"Road"</b> & Sons' } }), docs = [P.meetingDoc(nasty, nasty.c.meetings[0], "notice"), P.meetingDoc(nasty, nasty.c.meetings.find((m) => m.kind === "agm"), "notice"), P.meetingDoc(nasty, nasty.c.meetings.at(-1), "minutes"), report({}).d];
  for (const d of docs) {
    const z = unzip(DX.docxOf(d, new Date("2026-12-28T06:00:00Z"))); assert.deepEqual([...z.keys()].sort(), ["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/document.xml", "word/footer1.xml", "word/settings.xml", "word/styles.xml"]); for (const [n, b] of z) wellFormed(b.toString("utf8"), `${d.name} ${n}`);
    const doc = z.get("word/document.xml").toString("utf8"), said = [...doc.matchAll(/<w:t xml:space="preserve">([^<]*)<\/w:t>/g)].map((m) => m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&")).join("|"); for (const b of d.blocks) for (const s of X.textsOf(b)) for (const r of X.runsOf(s)) for (const l of r.s.split("\n")) if (l) assert.ok(said.includes(l), `${d.name}: ${l}`);
    assert.equal((doc.match(/w:val="yellow"/g) ?? []).length >= X.gapsOf(d).length, true); const used = new Set([...doc.matchAll(/<w:pStyle w:val="(\w+)"/g)].map((m) => m[1])), styles = z.get("word/styles.xml").toString("utf8"); for (const s of used) assert.ok(styles.includes(`w:styleId="${s}"`), `style ${s}`); assert.doesNotMatch(doc, /⟦|⟧|\*\*/); assert.match(doc, /<w:keepNext\/><\/w:pPr>(?:(?!<w:p>).)*<\/w:p><w:tbl>/, `${d.name}: the signature keeps its text`);
  }
});

test("the page for the PDF: nothing unescaped, every hole marked", () => {
  const x = company({ co: { office: 'TEST <script>alert(1)</script> & Sons', phone: "" } }), d = P.meetingDoc(x, x.c.meetings[0], "notice"), h = X.docHtml(d); assert.doesNotMatch(h, /<script/); assert.ok(h.includes("TEST &lt;script&gt;alert(1)&lt;/script&gt; &amp; Sons")); assert.match(h, /<mark>phone<\/mark>/); assert.doesNotMatch(h, /⟦|⟧|\*\*|undefined/); assert.deepEqual(X.gapsOf(d), ["phone"], "the place of the signature is written by hand");
  assert.deepEqual(X.runsOf("a **b ⟦c⟧** d"), [{ s: "a " }, { s: "b ", b: true }, { s: "c", gap: true, b: true }, { s: " d" }]); assert.equal(X.plainOf("**x** ⟦y⟧"), "x [y]");
});

test("small words of the papers", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(W.ord), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th"]); assert.equal(W.clock("00:15"), "12:15 a.m."); assert.equal(W.clockStop("11:45"), "11:45 a.m."); assert.match(W.clockStop("", "end"), /end.\.$/); assert.equal(W.clock("12:00"), "12:00 p.m."); assert.equal(W.clock("17:45"), "5:45 p.m."); assert.equal(W.fullDay("2027-09-30"), "Thursday, 30 September 2027"); assert.equal(W.andOf(["a", "b", "c"]), "a, b and c"); assert.equal(W.ordPlus("7", 5), "12th"); assert.equal(X.plainOf(W.ordOf("x")), "[number of the meeting]"); assert.equal(W.rs(2550), "₹25.50"); assert.equal(X.plainOf(W.rs(0)), "[amount]");
});
