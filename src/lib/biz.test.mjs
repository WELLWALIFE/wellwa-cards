// Run: node --test src/lib/biz.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const B = await jiti.import("./biz.ts");

test("every tool is well formed: a unique kind, statuses, a first box, and its answers' kind exists", () => {
  const kinds = B.BIZ_APPS.map((a) => a.kind);
  assert.equal(new Set(kinds).size, kinds.length);
  for (const a of B.BIZ_APPS) {
    assert.ok(a.statuses.length >= 1, a.kind);
    assert.ok(a.fields.some((f) => f.col === "title" || f.col === "person"), a.kind);
    assert.equal(new Set(a.fields.map((f) => f.key)).size, a.fields.length, a.kind);
    if (a.child) { assert.ok(B.BIZ[a.child]?.hidden, a.kind); assert.ok(B.BIZ[a.child].fields.some((f) => f.pub), a.kind); assert.ok(a.pubEn && a.pubHi, a.kind); }
    if (a.ownPublic) assert.ok(a.fields.some((f) => f.pub), a.kind);
    if (!a.hidden) assert.ok(a.noteEn && a.noteHi, a.kind);
  }
});
test("a complaint: columns and data are filled, money and phone are made clean", () => {
  const r = B.cleanRecord(B.BIZ.ticket, { person: " Ravi  Kumar ", phone: "+91 98765-43210", title: "AC not cooling", detail: "Since\n\n\n\nMonday", priority: "urgent", status: "working" });
  assert.equal(r.ok, true);
  assert.deepEqual([r.rec.person, r.rec.phone, r.rec.title, r.rec.status, r.rec.data.priority, r.rec.data.detail], ["Ravi Kumar", "+919876543210", "AC not cooling", "working", "urgent", "Since\n\nMonday"]);
});
test("a needed box left empty, a wrong mobile, a wrong date and words in a link box are refused in plain words, in both languages", () => {
  assert.match(B.cleanRecord(B.BIZ.ticket, { person: "A", phone: "9876543210" }).error, /Problem/);
  assert.match(B.cleanRecord(B.BIZ.ticket, { person: "A", phone: "12345", title: "x" }).error, /10-digit/);
  assert.match(B.cleanRecord(B.BIZ.event, { title: "Camp", day: "23-12-2026" }).error, /date/);
  assert.match(B.cleanRecord(B.BIZ.doc, { title: "Licence", link: "in the cupboard" }).error, /https/);
  assert.equal(B.cleanRecord(B.BIZ.doc, { title: "Licence", link: "drive.google.com/x" }).rec.data.link, "https://drive.google.com/x");
  for (const app of B.BIZ_APPS) for (const f of app.fields.filter((x) => x.req)) {
    const all = Object.fromEntries(app.fields.map((x) => [x.key, x.type === "date" ? "2026-12-28" : x.type === "phone" ? "9876543210" : x.type === "select" ? x.opts[0][0] : x.type === "link" ? "https://a.in/x" : "5"]));
    const r = B.cleanRecord(app, { ...all, [f.key]: "" });
    assert.equal(r.ok, false, `${app.kind}.${f.key}`); assert.match(r.hi, /[ऀ-ॿ]/); assert.ok(r.error.length < 60 && r.hi.length < 60, `too long: ${r.error}`);
  }
});
test("the public forms (28 Dec 2026): an answer without a name, a resume that is not a link, a link box that can never run anything", () => {
  assert.equal(B.cleanRecord(B.BIZ.survey_ans, { answers: "Good" }, { pub: true }).ok, true);
  const cv = (resume) => B.cleanRecord(B.BIZ.candidate, { person: "Ravi", phone: "9876543210", resume }, { pub: true }).rec.data.resume;
  assert.equal(cv("I will send it on WhatsApp"), "I will send it on WhatsApp"); assert.equal(cv("ravi@gmail.com"), "ravi@gmail.com"); assert.equal(cv("drive.google.com/r"), "https://drive.google.com/r");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "https://a.in/x y"]) assert.equal(B.opens(cv(bad)), false, bad);
  assert.equal(B.opens(cv("https://drive.google.com/r")), true);
});
test("WhatsApp to an applicant opens with the job's name, and with the day of the interview once it is set", () => {
  const k = { title: "", person: "Ravi", status: "new", day: null, data: {} };
  assert.equal(B.waWords(B.BIZ.candidate, k, false, "Shop helper"), 'Hello Ravi, you applied for "Shop helper".');
  for (const status of ["new", "called", "interview"]) assert.match(B.waWords(B.BIZ.candidate, { ...k, status, day: "2026-12-30" }, true, "Shop helper"), /«Shop helper».*interview 30 Dec 2026 को/, status);
  const over = B.BIZ.candidate.statuses.map((s) => s[0]).filter((s) => !/interview/.test(B.waWords(B.BIZ.candidate, { ...k, status: s, day: "2026-12-30" }, false, "Shop helper")));
  assert.deepEqual(over, ["chosen", "no", "joined"], "after the decision the old day is not named");
  assert.equal(B.waWords(B.BIZ.event_reg, k, false, "Camp"), "", "the others just open the chat");
});
test("a customer's form reads only the public boxes and cannot set the status", () => {
  const r = B.cleanRecord(B.BIZ.ticket, { person: "A", phone: "9876543210", title: "Leak", staff: "Hacker", status: "done", fix: "x" }, { pub: true });
  assert.equal(r.ok, true); assert.equal(r.rec.status, "open"); assert.equal(r.rec.data.staff, undefined); assert.equal(r.rec.data.fix, undefined);
});
test("money is kept in paise and comes back in rupees on the form; salary to pay is worked out", () => {
  const r = B.cleanRecord(B.BIZ.salary, { person: "Mohan", title: "December 2026", basic: "12,000", overtime: "850.50", cut: "500", advance: "2000" });
  assert.equal(r.ok, true); assert.equal(r.rec.data.basic, 1200000); assert.equal(r.rec.data.overtime, 85050);
  assert.equal(B.salaryNet(r.rec.data), 1200000 + 85050 - 50000 - 200000);
  assert.equal(B.formOf(B.BIZ.salary, r.rec).basic, "12000"); assert.equal(B.formOf(B.BIZ.salary, r.rec).allow, "");
  const e = B.cleanRecord(B.BIZ.event, { title: "Camp", day: "2026-12-28", fee: "200" });
  assert.equal(e.rec.amount_paise, 20000); assert.equal(B.formOf(B.BIZ.event, e.rec).fee, "200");
});
test("a feedback form's questions are its lines", () => {
  assert.deepEqual(B.questionsOf({ data: { questions: "How was it?\n\n  Would you come again? \n" } }), ["How was it?", "Would you come again?"]);
});

test("the later tools: a restaurant table order keeps its lines, a staff record and a timesheet entry are worked out right", () => {
  const t = B.cleanRecord(B.BIZ.table, { title: "Table 4", items: "2 Paneer\n4 Naan", amount: "560" });
  assert.equal(t.ok, true); assert.equal(t.rec.status, "new"); assert.equal(t.rec.amount_paise, 56000); assert.equal(t.rec.data.items, "2 Paneer\n4 Naan");
  assert.equal(B.BIZ.table.print, true);
  assert.equal(B.cleanRecord(B.BIZ.staff, { person: "Sunil", phone: "98765 43210", salary: "15000" }).rec.amount_paise, 1500000);
  const h = B.cleanRecord(B.BIZ.timesheet, { person: "Sunil", day: "2026-12-23", title: "Sharma ji site", hours: "6", rate: "150" });
  assert.equal(h.ok, true); assert.equal(B.timesheetWorth(h.rec.data), 90000);
  assert.equal(B.cleanRecord(B.BIZ.timesheet, { person: "Sunil", title: "x", hours: "6" }).ok, false);   // no date
});

test("blog and referral: a long article is kept whole and read as blocks; a referral join takes only what the customer may type", () => {
  const long = "## Why\n" + "word ".repeat(1500);
  const b = B.cleanRecord(B.BIZ.blog, { title: "Tips", body: long, status: "live" });
  assert.equal(b.ok, true); assert.equal(b.rec.status, "live"); assert.ok(String(b.rec.data.body).length > 3000);
  assert.deepEqual(B.blogBlocks("## A heading\nfirst line\nsecond\n\nnext para"), [{ h: true, text: "A heading" }, { h: false, text: "first line\nsecond" }, { h: false, text: "next para" }]);
  assert.equal(B.blogSummary("## H\none two three four", 9), "one two…"); assert.equal(B.blogSummary("short"), "short");
  const j = B.cleanRecord(B.BIZ.refer_join, { person: "Asha", phone: "9876543210", byName: "hacker", status: "given" }, { pub: true });
  assert.equal(j.ok, true); assert.equal(j.rec.status, "new"); assert.equal(j.rec.data.byName, undefined);
  assert.equal(B.BIZ.refer.child, "refer_join");
});

test("the blog on a business's own domain: only /blog and /blog/<post> are its addresses, and the website's own page stays until an article is published", () => {
  assert.equal(B.ownBlogPath("/blog", "ravi"), "/blog/ravi"); assert.equal(B.ownBlogPath("/blog/", "ravi"), "/blog/ravi");
  assert.equal(B.ownBlogPath("/blog/0F8FAD5B-D9CB-469F-A165-70867728950E", "ravi"), "/blog/ravi/0f8fad5b-d9cb-469f-a165-70867728950e");
  for (const p of ["/blogs", "/blog/abc", "/about", "/blog/x/y", "/"]) assert.equal(B.ownBlogPath(p, "ravi"), "", p);
  assert.equal(B.ownBlogShows(0), "card"); assert.equal(B.ownBlogShows(2), "blog");
});

test("joined-up data: a paid salary is an expense, a website product becomes a billing item, staff from every list is one list", () => {
  const e = B.salaryExpense({ person: "Ravi", title: "December 2026", data: { basic: 1500000, overtime: 50000, advance: 200000 } }, "2026-12-23");
  assert.deepEqual(e, { day: "2026-12-23", amount_paise: 1350000, category: "salary", mode: "cash", note: "Salary: Ravi — December 2026" });
  assert.equal(B.salaryExpense({ person: "Ravi", title: "Dec", data: { basic: 100, cut: 500 } }, "2026-12-23"), null);
  assert.deepEqual(B.productAsItem({ name: "  Silk   saree ", price: "₹1,499 only", mrp: 1999, brand: "Asha" }), { name: "Silk saree", brand: "Asha", price_paise: 149900, mrp_paise: 199900 });
  assert.equal(B.productAsItem({ name: " " }), null); assert.equal(B.productAsItem({ name: "Tea", price: "ask us" }).price_paise, 0);
  assert.deepEqual(B.mergePeople([{ name: "Ravi", phone: "" }, { name: "Sita", phone: "+91 98765 43210" }], [{ name: "ravi ", phone: "9123456780" }, { name: "" }]), [{ name: "Ravi", phone: "9123456780" }, { name: "Sita", phone: "9876543210" }]);
});

test("a tool's list: totals and late ones, a CSV that cannot run as a formula, and the words for WhatsApp", () => {
  const T = B.BIZ.ticket;
  const rows = [{ amount_paise: 50000, day: "2026-12-01", status: "open", data: {} }, { amount_paise: 25000, day: "2026-12-30", status: "open", data: {} }, { amount_paise: 0, day: "2026-12-01", status: "done", data: {} }];
  assert.deepEqual(B.listTotals(T, rows, "2026-12-23"), { count: 3, paise: 75000, late: 1 });
  assert.equal(B.listTotals(B.BIZ.salary, [{ amount_paise: 0, day: null, status: "due", data: { basic: 1000000, pf: 120000 } }], "2026-12-23").paise, 880000);
  const csv = B.listCsv(B.BIZ.note, [{ id: "x", owner_id: "o", kind: "note", parent_id: null, title: "=SUM(A1)", person: "", phone: "", amount_paise: 0, day: null, status: "pin", data: { detail: 'say "hi", ok' }, created_at: "2026-12-23T00:00:00Z", updated_at: "" }]);
  assert.ok(csv.split("\r\n")[1].startsWith("'=SUM(A1)")); assert.ok(csv.includes('"say ""hi"", ok"')); assert.ok(csv.includes("Important"));
  assert.equal(B.waWords(T, { title: "AC", status: "waiting", data: {}, day: null }, false), 'Your complaint "AC" — now: Waiting for a part');
  assert.equal(B.waWords(B.BIZ.note, { title: "x", status: "kept", data: {}, day: null }, false), "");
  assert.equal(B.BIZ.ticket.statuses[0][0], "open"); assert.equal(B.BIZ.candidate.statuses[0][0], "new"); assert.equal(B.BIZ.rental.statuses[0][0], "out");   // a new status is never the first
  assert.ok(B.BIZ.asset && !B.BIZ.asset.hidden); for (const a of B.BIZ_APPS) { const cols = a.fields.map((f) => f.col).filter(Boolean); assert.equal(new Set(cols).size, cols.length, a.kind); const keys = a.fields.map((f) => f.key); assert.equal(new Set(keys).size, keys.length, a.kind); }
});

test("made in one tap: a month's salary slips from Staff records, and last week's duties copied to this week", () => {
  const staff = [{ person: "Ravi", phone: "+919876543210", amount_paise: 1500000, status: "working" }, { person: "Sita", phone: "", amount_paise: 0, status: "working" }, { person: "Old", phone: "", amount_paise: 900000, status: "left" }];
  assert.deepEqual(B.slipsToMake(staff, [{ person: "ravi", title: "december 2026" }], "December 2026"), [{ person: "Sita", phone: "", title: "December 2026", basic: "" }]);
  assert.deepEqual(B.slipsToMake(staff, [], "Jan 2027")[0], { person: "Ravi", phone: "9876543210", title: "Jan 2027", basic: "15000" });
  const rows = [{ person: "Ravi", phone: "", day: "2026-12-15", data: { time: "9-6" } }, { person: "Ravi", phone: "", day: "2026-12-22", data: {} }, { person: "Sita", phone: "", day: "2026-12-20", data: {} }, { person: "Sita", phone: "", day: "2026-12-01", data: {} }];
  assert.deepEqual(B.copyWeek(rows, "2026-12-21").map((x) => `${x.person} ${x.day}`), ["Sita 2026-12-27"]);   // Ravi already has the 22nd; the 1st is too old
});

test("dates coming up: the next 7 days and what is late; finished records and far dates are left out", () => {
  const r = (kind, id, day, status, data = {}) => ({ id, kind, title: id, person: "", day, status, data });
  const got = B.comingUp([
    r("doc", "licence", "2026-12-28", "ok"), r("doc", "old", "2026-10-01", "ok"), r("doc", "far", "2027-03-01", "ok"),
    r("asset", "van", "2026-12-20", "ok", { insurance: "2026-12-25", warranty: "2028-01-01" }), r("asset", "sold-van", "2026-12-25", "sold"),
    r("rental", "tent", "2026-12-01", "out", { until: "2026-12-22" }), r("rental", "back", "2026-12-01", "returned", { until: "2026-12-22" }),
    r("task", "paint", "2026-12-24", "done"), r("event", "past-event", "2026-12-20", "open"), r("event", "mela", "2026-12-26", "open"), r("note", "n", "2026-12-25", "kept"),
  ], "2026-12-24");
  assert.deepEqual(got.map((x) => `${x.title}:${x.en}:${x.late ? "late" : "soon"}`), ["van:service due:late", "tent:due back:late", "van:insurance ends:soon", "mela:event:soon", "licence:valid until:soon"]);
  for (const k of B.SOON_KINDS) assert.ok(B.BIZ[k], k);
});

test("a feedback form that can be counted, and leave at a glance", () => {
  assert.deepEqual(B.askOf("How was the service? (1-5)"), { text: "How was the service?", kind: "stars", opts: ["1", "2", "3", "4", "5"] });
  assert.deepEqual(B.askOf("Come again? [Yes / No, Maybe]").opts, ["Yes", "No", "Maybe"]);
  assert.equal(B.askOf("Anything else?").kind, "text"); assert.equal(B.askOf("(1-5)").kind, "text"); assert.equal(B.askOf("Why [one]").kind, "text");
  const qs = ["Service? (1-5)", "Tell us more", "Again? [Yes / No]"];
  const ans = (s, t, y) => `${qs[0]}\n→ ${s}\n\n${qs[1]}\n→ ${t}\n\n${qs[2]}\n→ ${y}`;
  const sum = B.surveySummary(qs, [ans("5", "good\n\nvery", "Yes"), ans("4", "ok", "Yes"), ans("9", "x", "Perhaps")]);
  assert.deepEqual(sum.map((x) => [x.text, x.n, x.avg]), [["Service?", 2, 4.5], ["Again?", 2, 0]]);
  assert.deepEqual(sum[1].counts, [["Yes", 2], ["No", 0]]);
  const L = (person, day, status, data = {}) => ({ person, day, status, data });
  const got = B.leaveSummary([L("Ravi", "2026-12-23", "approved", { until: "2026-12-25", days: 3 }), L("ravi", "2026-03-02", "approved", { type: "half" }), L("Ravi", "2026-05-01", "approved", { type: "unpaid", days: 4 }), L("Ravi", "2025-12-30", "approved", { days: 2 }), L("Sita", "2026-12-24", "pending", {}), L("Sita", "2026-12-20", "approved", {})],
    [{ person: "Ravi", status: "working", data: { leaves: 12 } }, { person: "Sita", status: "working", data: {} }, { person: "Old", status: "left", data: { leaves: 12 } }], "2026-12-24");
  assert.deepEqual(got, { off: ["Ravi"], rows: [{ name: "Ravi", allowed: 12, used: 3.5, left: 8.5 }] });
});

test("a leave link for staff, and an event into the calendar", () => {
  const L = B.BIZ.leave; assert.equal(L.ownPublic, true); assert.equal(L.statuses[0][0], "pending");
  assert.deepEqual(L.fields.filter((f) => f.pub).map((f) => f.key), ["person", "day", "until", "days", "type", "title"]);
  assert.ok(!L.fields.some((f) => f.type === "phone"));   // no mobile asked, so no Customer is made of a staff member
  const got = B.cleanRecord(L, { person: "Ravi", day: "2026-12-30", title: "Wedding", status: "approved" }, { pub: true });
  assert.ok(got.ok); assert.equal(got.rec.status, "pending");   // the link can only ask, never approve
  const u = new URL(B.calendarLink("Health camp", "2026-12-31", "Main Road, Jaipur", "10 am"));
  assert.equal(u.searchParams.get("dates"), "20261231/20270101"); assert.equal(u.searchParams.get("location"), "Main Road, Jaipur");
  assert.equal(B.calendarLink("x", "soon"), "");
});

test("a table's own order link: the guest writes the table and the order, nothing else", () => {
  const T = B.BIZ.table; assert.equal(T.ownPublic, true); assert.equal(T.statuses[0][0], "new");
  assert.deepEqual(T.fields.filter((f) => f.pub).map((f) => f.key), ["title", "items", "note"]);
  const got = B.cleanRecord(T, { title: "Table 4", items: "2 tea", amount: "999", status: "paid", phone: "9876543210" }, { pub: true });
  assert.ok(got.ok); assert.equal(got.rec.status, "new"); assert.equal(got.rec.amount_paise, 0); assert.equal(got.rec.phone, "");
});
