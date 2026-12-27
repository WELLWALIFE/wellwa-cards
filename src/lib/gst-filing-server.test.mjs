// Run: node --test src/lib/gst-filing-server.test.mjs
// Filing GSTR-1 and GSTR-3B, from the page's route down to the provider: connect, send, compare, file, ARN, and everything that must not
// happen. The database and the GST system are stand-ins (the shapes are the ones in the provider's public documentation); nothing leaves
// this computer, and all names, numbers and keys are made up. A real provider is only seen when there is an account.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const KEYS = { GST_FILING_PROVIDER: "sandbox", GST_FILING_URL: "https://api.sandbox.co.in", GST_FILING_KEY: "key_live_madeup", GST_FILING_SECRET: "madeup-secret" };

/* ---------------- a database that knows the filters of PostgREST, and the rules of migration 0143 ---------------- */

const SQL = fs.readFileSync(new URL("../../supabase/migrations/0143_gst.sql", import.meta.url), "utf8");
const colsOf = (t) => [...SQL.split(`create table if not exists public.${t} (`)[1].split("\n);")[0].matchAll(/^ {2}([a-z0-9_]+) (uuid|text|jsonb|boolean|date|integer|timestamptz)/gm)].map((m) => m[1]);
const COLS = { ms_gst_links: colsOf("ms_gst_links"), ms_gst_returns: colsOf("ms_gst_returns") }, STATES = [...SQL.match(/state in \(([^)]+)\)/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
const BLANK = { ms_gst_links: { username: "", test: false, session: null, session_until: null, otp_at: null, otp_day: null, otp_count: 0 }, ms_gst_returns: { test: false, state: "new", nil: false, step: "", ref: "", sent: null, hash: "", rows: null, seen: "", due: null, errors: null, sent_at: null, tried_at: null, ack: "", arn: "", filed_on: null, filed_by_name: "" } };
let db, seq = 0, noTable = false, down = "";
/** Times come back the way the database writes them ("+00:00"), so that a "+" lost in an address would be seen. */
const kept = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && /^\d{4}-\d\d-\d\dT.*Z$/.test(v) ? v.replace("Z", "+00:00") : v]));
const cut = (s) => { const out = []; let depth = 0, at = ""; for (const c of s) { if (c === "(") depth += 1; if (c === ")") depth -= 1; if (c === "," && !depth) { out.push(at); at = ""; } else at += c; } return [...out, at]; };
const num = (v) => (/^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : NaN), cmp = (a, b) => (Number.isNaN(num(a)) || Number.isNaN(num(b)) ? a.localeCompare(b) : num(a) - num(b));
function holds(v, e) {
  if (e.startsWith("not.")) return !holds(v, e.slice(4));
  const i = e.indexOf("."), op = e.slice(0, i), arg = e.slice(i + 1), s = v === null || v === undefined ? null : String(v);
  if (op === "is") return arg === "null" ? s === null : s === arg; if (s === null) return false; if (op === "in") return arg.slice(1, -1).split(",").includes(s);
  const c = cmp(s, arg); return { eq: c === 0, neq: c !== 0, lt: c < 0, lte: c <= 0, gt: c > 0, gte: c >= 0 }[op];
}
const logic = (r, s, all) => cut(s)[all ? "every" : "some"]((p) => (p.startsWith("and(") ? logic(r, p.slice(4, -1), true) : p.startsWith("or(") ? logic(r, p.slice(3, -1), false) : holds(r[p.slice(0, p.indexOf("."))], p.slice(p.indexOf(".") + 1))));
function rest(u, method, init) {
  const out = (s, b) => new Response(b === null ? null : JSON.stringify(b), { status: s }), t = u.pathname.split("/").pop(), rows = db[t]; if (t === down) return out(503, { message: "busy" }); if (!rows) return out(200, []);
  if (noTable && t.startsWith("ms_gst_") && t !== "ms_gst_months") return out(404, { message: "no such table" });
  const hit = rows.filter((r) => [...u.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict"].includes(k)).every(([k, e]) => (k === "or" ? logic(r, e.slice(1, -1), false) : k.includes("->") || holds(r[k], e)))), body = init.body ? JSON.parse(init.body) : null, prefer = String(init.headers?.Prefer);
  if (body && COLS[t]) { for (const k of Object.keys(body)) assert.ok(COLS[t].includes(k), `${t}.${k} is not in the migration`); if (body.state) assert.ok(STATES.includes(body.state), body.state); }
  if (method === "GET") return out(200, structuredClone(hit.slice(Number(u.searchParams.get("offset") ?? 0))));
  if (method === "POST") {
    const same = rows.find((r) => (t === "ms_gst_returns" ? ["gstin", "kind", "month", "test"].every((k) => r[k] === body[k]) : r.owner_id === body.owner_id && (t !== "ms_gst_months" || r.month === body.month)));
    if (same && prefer.includes("merge-duplicates")) { Object.assign(same, kept(structuredClone(body))); return out(201, null); }
    if (same) return prefer.includes("ignore-duplicates") ? out(201, null) : out(409, {});
    rows.push(kept({ id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, ...BLANK[t], updated_at: new Date().toISOString(), ...body })); return out(201, null);
  }
  // The trigger of the migration: a filed return is closed.
  if (t === "ms_gst_returns") for (const r of hit) if (r.state === "filed" && Object.keys(body).some((k) => !["arn", "filed_on", "updated_at"].includes(k) && JSON.stringify(body[k]) !== JSON.stringify(r[k]))) return out(400, { message: "This return is filed and cannot be changed" });
  for (const r of hit) Object.assign(r, kept(structuredClone(body)));
  return out(200, prefer.includes("representation") ? structuredClone(hit) : null);
}

/* ---------------- a GST system ---------------- */

const BASE = "/gst/compliance/tax-payer", sum = (rows, k) => rows.reduce((a, r) => a + (r[k] ?? 0), 0), dets = (list) => list.flatMap((i) => i.itms.map((x) => x.itm_det));
let gst;
/** The summary, added up from the file that was sent and not from our own totals. */
function summary(j) {
  const inv = (l, k) => (l ?? []).flatMap((c) => c[k]), sec = (sec_nm, n, rows) => (n ? [{ sec_nm, chksum: "x", ttl_rec: n, ttl_tax: sum(rows, "txval"), ttl_igst: sum(rows, "iamt"), ttl_cgst: sum(rows, "camt"), ttl_sgst: sum(rows, "samt"), ttl_cess: 0, ttl_val: 0 }] : []);
  const b2b = inv(j.b2b, "inv"), b2cl = inv(j.b2cl, "inv"), cdnr = inv(j.cdnr, "nt"), hsn = [...(j.hsn?.hsn_b2b ?? []), ...(j.hsn?.hsn_b2c ?? [])], docs = (j.doc_issue?.doc_det ?? []).flatMap((d) => d.docs);
  return [...sec("B2B", b2b.length, dets(b2b)), ...sec("B2CL", b2cl.length, dets(b2cl)), ...sec("B2CS", (j.b2cs ?? []).length, j.b2cs ?? []), ...sec("CDNR", cdnr.length, dets(cdnr)), ...sec("CDNUR", (j.cdnur ?? []).length, dets(j.cdnur ?? [])), ...sec("HSN", hsn.length, hsn),
    ...(j.nil ? [{ sec_nm: "NIL", ttl_nilsup_amt: sum(j.nil.inv, "nil_amt"), ttl_expt_amt: 0, ttl_ngsup_amt: 0 }] : []), ...(docs.length ? [{ sec_nm: "DOC_ISSUE", ttl_doc_issued: sum(docs, "totnum"), net_doc_issued: sum(docs, "net_issue"), ttl_doc_cancelled: sum(docs, "cancel") }] : [])];
}
/** What the portal fills into GSTR-3B from the filed GSTR-1. */
function auto() {
  const j = gst.gstr1 ?? {}, plus = [...dets((j.b2b ?? []).flatMap((c) => c.inv)), ...dets((j.b2cl ?? []).flatMap((c) => c.inv)), ...(j.b2cs ?? [])], less = [...dets((j.cdnr ?? []).flatMap((c) => c.nt)), ...dets(j.cdnur ?? [])], a = Object.fromEntries(["txval", "iamt", "camt", "samt"].map((k) => [k, sum(plus, k) - sum(less, k)]));
  const far = [...(j.b2cl ?? []).map((c) => ({ pos: c.pos, txval: sum(dets(c.inv), "txval"), iamt: sum(dets(c.inv), "iamt") })), ...(j.b2cs ?? []).filter((r) => r.sply_ty === "INTER").map((r) => ({ pos: r.pos, txval: r.txval, iamt: r.iamt }))];
  return { r3bautopop: { r3bgendt: "14-12-2026", r1fildt: "11-12-2026", r2bgendt: "14-12-2026", liabitc: { sup_details: { osup_3_1a: { subtotal: { ...a, csamt: 0 } }, osup_3_1c: { subtotal: { txval: sum(j.nil?.inv ?? [], "nil_amt") } } }, inter_sup: { osup_unreg_3_2: { subtotal: far.length ? far : [{ pos: "", txval: 0, iamt: 0 }] } }, elgitc: { itc4a5: { subtotal: { iamt: 0, camt: gst.credit, samt: gst.credit, csamt: 0 } } } } } };
}
const Z = { tx: 0, intr: 0, fee: 0 };
/** As on the portal: the whole tax of the return stands there as open until it is paid, by credit and the rest in money. */
function payment(j) {
  const HEADS = { igst: "iamt", cgst: "camt", sgst: "samt" }, own = j.sup_details.osup_det, rcm = j.sup_details.isup_rev ?? {}, credit = j.itc_elg.itc_net, zero = { igst: Z, cgst: Z, sgst: Z };
  const tax = (from) => Object.fromEntries(Object.entries(HEADS).map(([h, k]) => [h, { ...Z, tx: from[k] ?? 0 }])), lines = (a, b) => [{ trans_typ: 30002, tran_desc: "Other than Reverse Charge", liab_ldg_id: 77, ...a, cess: Z }, { trans_typ: 30003, tran_desc: "Reverse Charge and supplies made u/s 9(5)", liab_ldg_id: 78, ...b, cess: Z }];
  const used = (k) => Math.min(own[k] ?? 0, Math.max(0, credit[k] ?? 0)), rest = (k) => (own[k] ?? 0) - used(k);
  return { net_tax_pay: lines(tax(own), tax(rcm)), tx_py: gst.paid ? lines(zero, zero) : lines(tax(own), tax(rcm)), pditc: { trans_typ: 30002, liab_ldg_id: 77, ...(gst.paid ? { i_pdi: used("iamt"), c_pdc: used("camt"), s_pds: used("samt") } : {}) },
    pdcash: gst.paid ? [{ trans_typ: 30002, liab_ldg_id: 77, ipd: rest("iamt"), cpd: rest("camt"), spd: rest("samt") }, { trans_typ: 30003, liab_ldg_id: 78, ipd: rcm.iamt ?? 0, cpd: rcm.camt ?? 0, spd: rcm.samt ?? 0 }] : [] };
}
async function portal(u, method, init) {
  const h = init.headers, q = u.searchParams, body = init.body ? JSON.parse(init.body) : null, out = (s, b) => new Response(JSON.stringify(b), { status: s }), ok = (data) => out(200, { code: 200, transaction_id: "t1", data: { status_cd: "1", ...data } }), bad = (error_cd, message) => out(200, { code: 200, data: { status_cd: "0", error: { error_cd, message } } });
  const path = u.pathname.replace(BASE, ""), name = path.replace("/2026/11", "").replace(/^\/(gstrs\/)?/, ""); gst.calls.push(`${method} ${name}`); gst.bodies.push(body);
  assert.equal(h["x-api-key"], KEYS.GST_FILING_KEY); assert.equal(h["x-api-version"], "1.0.0"); assert.equal(init.redirect, "error");
  const over = gst.trip[name]; if (Array.isArray(over)) return bad(...over);
  if (path === "/authenticate") return h["x-api-secret"] === KEYS.GST_FILING_SECRET ? out(200, { code: 200, data: { access_token: "own-pass" } }) : out(403, { code: 403, message: "Invalid secret" });
  if (path === "/otp" || path === "/otp/verify") {
    assert.equal(h["x-source"], "primary"); if (h.authorization !== "own-pass") return out(401, { code: 401, message: "Token expired" });
    if (body.username !== "sample.user") return bad("AUTH4032", "Invalid user"); if (path === "/otp") return ok({});
    return q.get("otp") === "111111" ? ok({ access_token: "tax-pass", session_expiry: Date.now() + 6 * 3600_000, token_expiry: Date.now() + 6 * 3600_000 }) : bad("AUTH4033", "Invalid session");
  }
  if (h.authorization !== "tax-pass" || gst.over) return bad("AUTH403", "Invalid Session");
  const trip = gst.trip[name]; if (trip === "lost before") throw new Error("socket hang up");
  const answer = () => {
    if (trip && !String(trip).startsWith("lost")) return Array.isArray(trip) ? bad(...trip) : out(trip, { code: trip, message: "x" });
    const work = (state = "P", report) => { const reference_id = `ref-${gst.work.size + 1}`; gst.work.set(reference_id, { left: 1, state, report }); return ok({ data: { reference_id } }); };
    if (path === "/logout") return ok({});
    if (path.endsWith("/status")) { const w = gst.work.get(q.get("reference_id")); assert.ok(w); w.left -= 1; return ok({ data: { form_typ: "R1", status_cd: w.left >= 0 ? "REC" : w.state, ...(w.left < 0 && w.report ? { error_report: w.report } : {}) } }); }
    if (path.endsWith("/track")) return ok({ data: { EFiledlist: gst.filed.filter((f) => f.gstr === q.get("return_type")).map((f) => f.row) } });
    if (path === "/evc/otp") { assert.deepEqual(Object.keys(body), ["pan"]); return body.pan === "AAAPA0001A" ? ok({}) : bad("OTP0010", "PAN is not of an authorised signatory"); }
    const kind = path.includes("gstr-3b") ? "gstr3b" : "gstr1", gstr = q.get("gstr") ?? (kind === "gstr3b" ? "gstr-3b" : "gstr-1"), filed = gst.filed.some((f) => f.gstr === gstr);
    if (path.endsWith("/file")) {
      if (filed) return bad("RET00009", "Return is already filed"); if (q.get("otp") !== "222222") return bad("EVC01", "Invalid OTP"); assert.equal(q.get("pan"), "AAAPA0001A");
      if (body.isnil !== "Y" && kind === "gstr3b") { assert.deepEqual(body.tx_pmt.tx_py.map((x) => [x.trans_desc, "tran_desc" in x]), [["Other than reverse charge", false], ["Reverse charge and supplies made u/s 9(5)", false]]); if (!gst.paid) return bad("RT-3BAS1070", "Liability is open"); }
      if (body.isnil !== "Y" && kind === "gstr1") assert.deepEqual(Object.keys(body), ["ret_period", "newSumFlag", "sec_sum", "gstin", "chksum"]);
      gst.filed.push({ gstr, row: { arn: `AA0711260000${gst.filed.length + 1}X`, ret_prd: "112026", mof: "EVC", dof: "11-12-2026", rtntype: kind === "gstr3b" ? "GSTR3B" : "GSTR1", status: "Filed", valid: "Y" } }); return ok({ data: { ack_num: `ACK${gst.filed.length}` } });
    }
    if (path.endsWith("/new-proceed")) { assert.deepEqual(body, { gstin: gst.gstin, ret_period: "112026" }); return filed ? bad("RET00009", "Return is already filed") : work(); }
    if (path.endsWith("/auto-liability-calc")) return gst.filed.some((f) => f.gstr === "gstr-1") ? ok({ data: auto() }) : bad("RT-R3BQ1004", "GSTR-1 is not filed");
    if (method === "POST") { if (filed) return bad("RET00009", "Return is already filed"); if (gst.refuse) return work("PE", gst.refuse); gst[kind] = structuredClone(body); return work(); }
    if (kind === "gstr3b") return gst.gstr3b ? ok({ data: { ...gst.gstr3b, tx_pmt: payment(gst.gstr3b) } }) : bad("RET11416", "No data found");
    return gst.gstr1 || gst.more.length ? ok({ data: { chksum: "c1", gstin: gst.gstin, newSumFlag: true, ret_period: "112026", sec_sum: [...summary(gst.gstr1 ?? {}), ...gst.more] } }) : bad("RET11416", "No data found");
  };
  const a = answer(); if (trip === "lost after") throw new Error("socket hang up"); return a;
}

/* ---------------- the people and their books ---------------- */

const id = (c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`, ME = id("a"), TWIN = id("b"), FIRM = id("c"), HELP = id("d"), CHILD = id("e"), PEOPLE = { me: { id: ME }, twin: { id: TWIN }, firm: { id: FIRM }, help: { id: HELP }, child: { id: CHILD, app_metadata: { staff_owner: ME } } };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), method = init.method ?? "GET", out = (s, b) => new Response(JSON.stringify(b), { status: s });
  if (u.host === "api.sandbox.co.in") return portal(u, method, init);
  assert.equal(u.host, "db.test", url);
  if (u.pathname === "/auth/v1/user") { const p = PEOPLE[String(init.headers.Authorization).replace("Bearer ", "")]; return p ? out(200, p) : out(401, {}); }
  if (u.pathname.startsWith("/auth/")) return out(200, {});
  return rest(u, method, init);
};
const logs = [], said = []; console.error = (...a) => logs.push(a.join(" "));
const J = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const R = await J.import("../app/api/mobile/gst/filing/route.ts"), BOOKS = await J.import("../app/api/mobile/gst/route.ts"), BILL = await J.import("../app/api/mobile/bills/[id]/route.ts"), PAPER = await J.import("../app/api/mobile/papers/[id]/route.ts"), S = await J.import("./gst-filing-server.ts"), G = await J.import("./gst.ts"), M = await J.import("./mobile.ts");
const gstin = (a) => a + G.gstinEnd(a), MINE = gstin("07AAAPA0001A1Z"), CO = gstin("07AAACA0001A1Z"), NEAR = gstin("07BBBBB0002B1Z"), NOV = "2026-11";
let n = 0;
const line = (x = {}) => ({ ...M.cleanLine({ itemId: "", name: "Filter", qty: 1, price: 11800, hsn: "8421" }), gstBp: 1800, ...x });
const bill = (x = {}) => {
  n += 1; const b = { id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`, owner_id: ME, kind: "sale", number: n, fin_year: "2026-27", status: "paid", code: `MB/2026-27/${n}`, customer_name: "Asha", customer_phone: "", customer_gstin: "", customer_state: "", lines: [line()], payments: [], discount_paise: 0, gst_on: true, created_at: "2026-11-10T06:30:00+00:00", balance_paise: 0, ref_bill_id: null, gov: null, ...x };
  const t = M.billTotals(M.billInputOf(b), { gstOn: b.gst_on, stateCode: "07" }); return { ...b, total_paise: t.total, gst_paise: t.gst };
};
const setup = (g) => ({ mobileSetup: { gstOn: true, gstin: g, stateCode: "07" } });
const start = (bills = [bill({ customer_gstin: NEAR, customer_state: "07", lines: [line({ qty: 3 })] }), bill(), bill({ customer_state: "27" }), bill({ lines: [line({ gstBp: 0, price: 5000 })] })], o = {}) => {
  Object.assign(process.env, KEYS); noTable = false; down = ""; logs.length = 0; said.length = 0;
  db = { ms_bills: bills, ms_purchases: [], ms_papers: [], ms_items: [], ms_gst_months: [], ms_gst_links: [], ms_gst_returns: [], owner_prefs: [ME, TWIN].map((owner_id) => ({ owner_id, crm: setup(MINE) })).concat({ owner_id: FIRM, crm: setup(CO) }), profiles: [ME, TWIN, FIRM].map((p) => ({ id: p, full_name: "Sample Owner", plan: "pro", plan_expires_at: null, saas_expires_at: null })), crm_agents: [{ id: id("f"), owner_id: ME, agent_user_id: HELP, role: "manager", name: "Helper", active: true, tasks: null }, { id: id("9"), owner_id: ME, agent_user_id: CHILD, role: "manager", name: "Staff", active: true, tasks: ["accounts", "crm_all"] }] };
  gst = { gstin: MINE, calls: [], bodies: [], gstr1: null, gstr3b: null, more: [], filed: [], work: new Map(), trip: {}, credit: 0, paid: false, over: false, refuse: null, ...o };
};
const ask = async (who, method, body = {}, q = "") => {
  const r = await R[method](new Request(`http://app.test/api/mobile/gst/filing?month=${NOV}${q}`, { method, headers: { authorization: `Bearer ${who}` }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) })), text = await r.text(); said.push(text); return { status: r.status, ...JSON.parse(text) };
};
const post = (body, who = "me") => ask(who, "POST", { month: NOV, ...body }), see = (who = "me", q = "") => ask(who, "GET", {}, q);
/** The next OTP may be asked for only after half a minute: the tests move the clock of the row. */
const later = () => { for (const l of db.ms_gst_links) l.otp_at = "2026-01-01T00:00:00+00:00"; };
const link = async (who = "me") => { assert.equal((await post({ action: "otp", username: "sample.user" }, who)).status, 200); assert.equal((await post({ action: "connect", otp: "111111" }, who)).status, 200); later(); };
/** Sends a return and asks until the GST system is done with it. */
const send = async (kind, o = {}, who = "me") => { let a = await post({ action: "send", kind, ...o }, who), tries = 0; while (a.at?.state === "sending" && tries++ < 8) a = await post({ action: "check", kind }, who); return a; };
const file = (kind, o = {}, who = "me") => post({ action: "file", kind, pan: "AAAPA0001A", otp: "222222", yes: true, ...o }, who);
const files = () => gst.calls.filter((c) => c.endsWith("/file")).length, row = (kind = "gstr1") => db.ms_gst_returns.find((r) => r.kind === kind);

/* ---------------- the tests ---------------- */

test("without the provider's keys it is off, and the file for the portal is there all the same", async () => {
  for (const k of Object.keys(KEYS)) {
    start(); delete process.env[k]; const v = await see(); assert.equal(v.on, false, k); assert.equal(v.link, null); assert.deepEqual(v.gstr1.stops, []); assert.equal(v.gstr1.at, null);
    for (const b of [{ action: "otp", username: "sample.user" }, { action: "connect", otp: "111111" }, { action: "send", kind: "gstr1" }, { action: "check", kind: "gstr1" }, { action: "fileOtp", kind: "gstr1", pan: "AAAPA0001A" }, { action: "file", kind: "gstr1", pan: "AAAPA0001A", otp: "222222", yes: true }, { action: "look", kind: "gstr1" }]) { const a = await post(b); assert.equal(a.status, 409, b.action); assert.match(a.error, /not switched on/); assert.match(a.hi, /चालू नहीं/); }
    assert.deepEqual(gst.calls, []); assert.deepEqual(db.ms_gst_links, []); assert.deepEqual(db.ms_gst_returns, []);
  }
  start(); process.env.GST_FILING_URL = "http://api.sandbox.co.in"; assert.equal((await see()).on, false, "only https"); process.env.GST_FILING_PROVIDER = "constructor"; assert.equal((await see()).on, false);
  start(); delete process.env.GST_FILING_KEY; const f = await see("me", "&file=gstr1"); assert.equal(f.name, `GSTR1-${MINE}-112026.json`); assert.equal(JSON.parse(f.text).b2b[0].ctin, NEAR);
  start([]); assert.equal((await see("me", "&file=gstr1")).status, 409); start([bill({ lines: [line({ hsn: "" })] })]); assert.equal((await see("me", "&file=gstr1")).status, 409);
  start(); noTable = true; assert.equal((await see()).on, false, "the tables are not there yet");
});

test("test keys say so, and never stand in the way of the real return", async () => {
  start(); process.env.GST_FILING_KEY = "key_test_madeup"; assert.equal((await see()).test, true); start(); process.env.GST_FILING_URL = "https://test-api.sandbox.co.in"; assert.equal((await see()).test, true); start(); assert.equal((await see()).test, false);
  db.ms_gst_returns.push({ id: "t", owner_id: TWIN, gstin: MINE, kind: "gstr1", month: NOV, ...BLANK.ms_gst_returns, test: true, state: "filed" }); await link(); assert.equal((await send("gstr1")).at.state, "ready");
});

test("only the signed-in owner files; a team member or a staff login may look", async () => {
  start(); await link(); await send("gstr1"); const before = gst.calls.length;
  for (const who of ["help", "child"]) {
    for (const action of ["otp", "connect", "disconnect", "send", "check", "fileOtp", "file", "look"]) { const a = await post({ action, as: ME, kind: "gstr1", username: "sample.user", pan: "AAAPA0001A", otp: "222222", yes: true }, who); assert.equal(a.status, 403, `${who} ${action}`); assert.match(a.error, /Only the owner/); }
    const v = await see(who, `&as=${ME}`); assert.equal(v.status, 200, who); assert.equal(v.owner, false); assert.equal(v.link, null); assert.equal(v.pan, ""); assert.equal(v.gstr1.at.state, "ready");
  }
  assert.equal((await post({ action: "send", kind: "gstr1" }, "nobody")).status, 401); assert.equal((await post({ action: "send", kind: "gstr1", as: ME }, "twin")).status, 403);
  assert.equal(gst.calls.length, before);
});

test("connecting: user name, OTP, and what is kept", async () => {
  start(); assert.equal((await post({ action: "send", kind: "gstr1" })).status, 409, "not connected");
  assert.equal((await post({ action: "otp", username: "a b" })).status, 400); assert.equal((await post({ action: "connect", otp: "111111" })).status, 409, "no OTP was asked for"); assert.deepEqual(gst.calls, []);
  const wrong = await post({ action: "otp", username: "someone" }); assert.equal(wrong.status, 409); assert.match(wrong.error, /does not know this user name/);
  assert.equal((await post({ action: "otp", username: "sample.user" })).status, 429, "half a minute"); later(); assert.equal((await post({ action: "otp", username: "sample.user" })).status, 200);
  const no = await post({ action: "connect", otp: "999999" }); assert.equal(no.status, 409); assert.match(no.error, /OTP was not accepted/); assert.equal((await see()).link.until, null);
  gst.trip = { "otp/verify": ["AUTH403", "Maximum session allowed for user with this GSP account exceeded"] }; assert.match((await post({ action: "connect", otp: "111111" })).error, /Too many connections/); gst.trip = {};
  assert.equal((await post({ action: "connect", otp: "12" })).status, 400); assert.equal((await post({ action: "connect", otp: "111111" })).status, 200);
  const v = await see(); assert.equal(v.link.username, "sample.user"); assert.ok(Date.parse(v.link.until) > Date.now()); assert.equal(v.pan, "AAAPA0001A");
  const l = db.ms_gst_links[0]; assert.ok(l.session && !l.session.includes("tax-pass")); assert.equal(JSON.stringify(db).includes("111111"), false);
  l.otp_count = 15; later(); assert.equal((await post({ action: "otp", username: "sample.user" })).status, 429, "the day's number is used up"); l.otp_day = "2026-01-01"; assert.equal((await post({ action: "otp", username: "sample.user" })).status, 200); assert.equal(l.otp_count, 1); assert.equal(l.session, null, "a new OTP ends the old connection");
  start(); await link(); assert.equal((await post({ action: "disconnect" })).status, 200); assert.equal(db.ms_gst_links[0].session, null); assert.ok(gst.calls.includes("POST logout"));
  start(); await link(); db.ms_gst_links[0].gstin = CO; assert.equal((await see()).link, null, "the GSTIN in the settings was changed"); assert.equal((await post({ action: "send", kind: "gstr1" })).status, 409);
});

test("GSTR-1 from the first figure to the ARN", async () => {
  start(); await link(); assert.equal((await post({ action: "check", kind: "gstr1" })).status, 409, "nothing sent yet");
  const a = await post({ action: "send", kind: "gstr1" }); assert.equal(a.at.state, "sending"); assert.equal(gst.gstr1.b2b[0].inv[0].val, 354); assert.equal(files(), 0);
  assert.match((await post({ action: "send", kind: "gstr1" })).error, /being sent/); assert.equal((await post({ action: "check", kind: "gstr1" })).at.state, "sending");
  let c, k = 0; do c = await post({ action: "check", kind: "gstr1" }); while (c.at.state === "sending" && k++ < 6);
  assert.equal(c.at.state, "ready"); assert.deepEqual(c.at.rows.map((r) => [r.no, r.ok]), [["4A", true], ["7", true], ["8", true], ["12", true], ["13", true]]); assert.deepEqual(c.at.rows[0].ours, { count: 1, taxable: 30000, igst: 0, cgst: 2700, sgst: 2700 });
  assert.equal(gst.calls.filter((x) => x.endsWith("/new-proceed")).length, 1);
  assert.equal((await post({ action: "fileOtp", kind: "gstr1", pan: "123" })).status, 400); const pan = await post({ action: "fileOtp", kind: "gstr1", pan: "AAAPZ9999Z" }); assert.equal(pan.status, 409); assert.match(pan.error, /authorised signatory/);
  later(); assert.equal((await post({ action: "fileOtp", kind: "gstr1", pan: "aaapa0001a" })).status, 200);
  assert.equal((await file("gstr1", { yes: undefined })).status, 400); assert.equal((await file("gstr1", { otp: "" })).status, 400); assert.equal(files(), 0);
  const no = await file("gstr1", { otp: "333333" }); assert.equal(no.status, 409); assert.match(no.error, /OTP was not accepted/); assert.equal(row().state, "ready"); assert.equal(gst.filed.length, 0);
  const done = await file("gstr1"); assert.equal(done.status, 200); assert.equal(done.at.state, "filed"); assert.equal(done.at.arn, "AA07112600001X"); assert.equal(done.at.ack, "ACK1"); assert.equal(done.at.filed_on, "2026-12-11"); assert.equal(done.at.filed_by_name, "Sample Owner");
  // Closed: not sent again, not filed again, and the kept figures stay when the books move on.
  for (const act of ["send", "file"]) { const x = act === "send" ? await post({ action: act, kind: "gstr1" }) : await file("gstr1"); assert.equal(x.status, 409); assert.match(x.error, /already filed/); } assert.equal(files(), 2); assert.equal((await post({ action: "fileOtp", kind: "gstr1", pan: "AAAPA0001A" })).status, 409);
  assert.equal((await see()).gstr1.at.changed, false); db.ms_bills.push(bill()); const v = await see(); assert.equal(v.gstr1.at.changed, true); assert.equal(v.gstr1.at.state, "filed"); assert.equal(v.gstr1.at.rows[1].ours.taxable, 20000);
  assert.deepEqual(await S.closedMonths(ME), { gstr1: [NOV], gstr3b: [], unsure: [] }); assert.deepEqual(await S.closedMonths(TWIN), { gstr1: [], gstr3b: [], unsure: [] });
});

test("two taps, one return", async () => {
  start(); await link(); await send("gstr1");
  const two = await Promise.all([file("gstr1"), file("gstr1"), file("gstr1")]); assert.equal(files(), 1); assert.equal(gst.filed.length, 1); assert.equal(two.filter((x) => x.status === 200 && x.at.state === "filed").length, 1); for (const x of two.filter((y) => y.status !== 200)) assert.match(x.error, /being filed|already filed/);
});

test("the answer got lost: never filed a second time by guessing", async () => {
  start(); await link(); await send("gstr1"); gst.trip = { "gstr-1/file": "lost after" };                    // it was filed, but nobody told us
  const a = await file("gstr1"); assert.equal(a.at.state, "filed", "the portal's own list is asked at once"); assert.ok(a.at.arn);
  start(); await link(); await send("gstr1"); gst.trip = { "gstr-1/file": "lost before" }; const b = await file("gstr1"); assert.equal(b.status, 200); assert.equal(b.at.state, "unsure"); assert.match(b.note.en, /Do not file again/);
  gst.trip = {}; for (const x of [await file("gstr1"), await post({ action: "send", kind: "gstr1" }), await post({ action: "fileOtp", kind: "gstr1", pan: "AAAPA0001A" })]) { assert.equal(x.status, 409); assert.match(x.error, /not known yet/); } assert.equal(files(), 1);
  const soon = await post({ action: "look", kind: "gstr1" }); assert.equal(soon.at.state, "unsure"); assert.match(soon.note.en, /ten minutes/);
  row().tried_at = new Date(Date.now() - 700_000).toISOString().replace("Z", "+00:00"); gst.trip = { track: 503 }; assert.equal((await post({ action: "look", kind: "gstr1" })).status, 409); assert.equal(row().state, "unsure", "no clear answer, no way out");
  gst.trip = {}; const free = await post({ action: "look", kind: "gstr1" }); assert.equal(free.at.state, "ready"); assert.equal((await file("gstr1")).at.state, "filed"); assert.equal(gst.filed.length, 1);
  // The server stopped in the middle: the row stands at "filing" and goes the same way.
  start(); await link(); await send("gstr1"); Object.assign(row(), { state: "filing", tried_at: new Date().toISOString().replace("Z", "+00:00") }); assert.match((await file("gstr1")).error, /being filed/); gst.filed.push({ gstr: "gstr-1", row: { arn: "AA0711260009X", ret_prd: "112026", dof: "12-12-2026", rtntype: "GSTR1", status: "Filed" } });
  const back = await post({ action: "look", kind: "gstr1" }); assert.equal(back.at.state, "filed"); assert.equal(back.at.arn, "AA0711260009X"); assert.equal(back.at.filed_on, "2026-12-12"); assert.equal(back.at.filed_by_name, "Sample Owner");
});

test("filed on the portal by somebody else", async () => {
  const there = { gstr: "gstr-1", row: { arn: "AA0711260007X", ret_prd: "112026", dof: "10-12-2026", rtntype: "GSTR1", status: "Filed" } };
  start(); await link(); gst.filed.push({ ...there, row: { ...there.row, ret_prd: "102026" } }); assert.equal((await post({ action: "look", kind: "gstr1" })).at.state, "new", "another month does not count"); gst.filed.push(there);
  const a = await send("gstr1"); assert.equal(a.at.state, "filed"); assert.match(a.note.en, /already filed/); assert.equal(a.at.filed_by_name, ""); assert.equal(gst.gstr1, null, "nothing was sent");
  start(); await link(); await send("gstr1"); gst.filed.push({ ...there, row: { ...there.row, dof: "" } }); const b = await file("gstr1"); assert.equal(b.at.state, "filed"); assert.equal(b.at.filed_on, null, "no date is made up"); assert.equal(files(), 0);
});

test("the portal has other figures, or the books moved: not filed", async () => {
  start(); gst.more = [{ sec_nm: "B2BA", ttl_rec: 1, ttl_tax: 500, ttl_cgst: 45, ttl_sgst: 45 }]; await link(); const a = await send("gstr1"); assert.equal(a.at.state, "differs"); assert.match(a.at.rows.at(-1).en, /B2BA/);
  for (const x of [await file("gstr1"), await post({ action: "fileOtp", kind: "gstr1", pan: "AAAPA0001A" })]) { assert.equal(x.status, 409); assert.match(x.error, /other figures/); }
  gst.more = []; assert.equal((await post({ action: "check", kind: "gstr1" })).at.state, "ready", "put right there, compared again");
  gst.gstr1.b2cs[0].txval += 50; const moved = await file("gstr1"); assert.equal(moved.status, 409); assert.match(moved.error, /have changed/); assert.equal(row().state, "differs");
  gst.gstr1.b2cs[0].txval -= 50; await post({ action: "check", kind: "gstr1" }); db.ms_bills.push(bill()); const books = await file("gstr1"); assert.equal(books.status, 409); assert.match(books.error, /Send them again/); assert.equal((await see()).gstr1.at.changed, true);
  assert.equal(files(), 0); assert.equal((await send("gstr1")).at.state, "ready"); assert.equal((await file("gstr1")).at.state, "filed");
});

test("the GST system refuses the figures: its reasons are shown with the bill", async () => {
  start(); gst.refuse = { b2b: [{ ctin: NEAR, error_cd: "RET191113", error_msg: "The GSTIN is invalid", inv: [{ inum: "MB/2026-27/7", idt: "10-11-2026" }] }], hsn: [{ error_cd: "RET191350", error_msg: "HSN is wrong for 9812345678" }] };
  await link(); const a = await send("gstr1"); assert.equal(a.at.state, "refused"); assert.equal(a.at.errors.length, 2); assert.match(a.at.errors[0].en, /^MB\/2026-27\/7: A GSTIN in the bills is wrong/); assert.match(a.at.errors[1].hi, /HSN/); assert.equal(JSON.stringify(a).includes("9812345678"), false);
  assert.equal((await file("gstr1")).status, 409); gst.refuse = null; assert.equal((await send("gstr1")).at.state, "ready");
  start(); gst.trip = { "gstr-1": 503 }; await link(); const b = await send("gstr1"); assert.equal(b.at.state, "refused"); assert.match(b.at.errors[0].en, /did not answer/);
  start(); await link(); await post({ action: "send", kind: "gstr1" }); Object.assign(row(), { ref: "", updated_at: "2026-01-01T00:00:00+00:00" }); assert.equal((await post({ action: "check", kind: "gstr1" })).at.state, "refused", "a sending that broke off");
});

test("what stops a return stops it on the server too", async () => {
  start([bill({ lines: [line({ hsn: "" })] })]); await link(); const a = await post({ action: "send", kind: "gstr1" }); assert.equal(a.status, 409); assert.match(a.error, /Before you file/); assert.equal(gst.gstr1, null);
  const now = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7); for (const month of [now, "2026-13", "", undefined, "2099-01"]) assert.equal((await post({ action: "send", kind: "gstr1", month })).status, 400); assert.equal((await post({ action: "send", kind: "gstr9" })).status, 400);
});

test("a month without business", async () => {
  start([]); await link(); assert.match((await post({ action: "send", kind: "gstr1" })).error, /have changed/, "nil only when the owner says so");
  const a = await send("gstr1", { nil: true }); assert.equal(a.at.state, "ready"); assert.equal(a.at.nil, true); assert.equal(gst.gstr1, null); assert.ok(gst.calls.some((c) => c.endsWith("/new-proceed")));
  const f = await file("gstr1", { nil: true }); assert.equal(f.at.state, "filed"); assert.deepEqual(gst.bodies.at(-2), { ret_period: "112026", gstin: MINE, isnil: "Y" });
  const b = await send("gstr3b", { nil: true }); assert.equal(b.at.state, "ready"); assert.equal(gst.gstr3b, null); assert.equal((await file("gstr3b", { nil: true })).at.state, "filed"); assert.equal(gst.filed.length, 2);
  // A bill or some credit waits on the portal: that month is not nil.
  start([]); gst.more = [{ sec_nm: "B2B", ttl_rec: 1, ttl_tax: 100, ttl_cgst: 9, ttl_sgst: 9 }]; await link(); assert.equal((await send("gstr1", { nil: true })).at.state, "differs");
  start([]); await link(); await send("gstr1", { nil: true }); await file("gstr1", { nil: true }); gst.credit = 90; assert.equal((await send("gstr3b", { nil: true })).at.state, "differs"); gst.credit = 0; assert.equal((await send("gstr3b", { nil: true })).at.state, "ready");
  gst.credit = 90; assert.match((await file("gstr3b", { nil: true })).error, /have changed/); assert.equal(row("gstr3b").state, "differs"); assert.equal(gst.filed.length, 1);
});

test("GSTR-3B: after GSTR-1, paid on the portal, then filed", async () => {
  start(); db.ms_gst_months.push({ owner_id: ME, month: NOV, docs: [], file: { name: "2b.json" }, file_at: null, file_by: "", opening: {}, basis: "2b" });
  await link(); const early = await send("gstr3b"); assert.equal(early.at.state, "refused"); assert.match(early.at.errors[0].en, /GSTR-1 of this month must be filed first/); assert.equal(gst.gstr3b, null);
  await send("gstr1"); await file("gstr1"); const a = await send("gstr3b"); assert.equal(a.at.state, "ready"); assert.deepEqual(a.at.due, { tax: { igst: 1800, cgst: 3600, sgst: 3600 }, interest: 0, fee: 0, open: 9000 });
  assert.deepEqual(gst.gstr3b.inter_sup.unreg_details, [{ pos: "27", txval: 100, iamt: 18 }]); assert.equal(gst.gstr3b.sup_details.osup_det.txval, 500);
  for (const x of [await post({ action: "fileOtp", kind: "gstr3b", pan: "AAAPA0001A" }), await file("gstr3b")]) { assert.equal(x.status, 409); assert.match(x.error, /still to be paid/); }
  assert.equal(gst.calls.some((c) => /offset|reset/.test(c)), false, "the app neither pays nor clears anything there");
  gst.paid = true; const c = await post({ action: "check", kind: "gstr3b" }); assert.equal(c.at.due.open, 0); later(); assert.equal((await post({ action: "fileOtp", kind: "gstr3b", pan: "AAAPA0001A" })).status, 200);
  const f = await file("gstr3b"); assert.equal(f.at.state, "filed"); assert.ok(f.at.arn); assert.deepEqual(await S.closedMonths(ME), { gstr1: [NOV], gstr3b: [NOV], unsure: [] });
  start(); db.ms_gst_months.push({ owner_id: ME, month: NOV, docs: [], file: {}, file_at: null, file_by: "", opening: {}, basis: "2b" }); await link(); await send("gstr1"); await file("gstr1"); gst.gstr1.b2cs[0].txval += 500; assert.equal((await send("gstr3b")).at.state, "differs", "the locked sales are not ours"); assert.equal(gst.gstr3b, null, "so nothing was sent");
});

test("GSTR-3B whose tax is paid on the portal takes no new figures", async () => {
  const month = () => db.ms_gst_months.push({ owner_id: ME, month: NOV, docs: [], file: {}, file_at: null, file_by: "", opening: {}, basis: "2b" }), sends = () => gst.calls.filter((c) => c === "POST gstr-3b").length;
  start(); month(); await link(); await send("gstr1"); await file("gstr1"); await send("gstr3b"); gst.paid = true; assert.equal(sends(), 1);
  const same = await send("gstr3b"); assert.equal(same.at.state, "ready"); assert.equal(same.at.due.open, 0); assert.equal(sends(), 1, "only compared"); assert.equal((await file("gstr3b")).at.state, "filed");
  // Prepared and paid there by the CA, with other figures than ours: shown, not sent over, not filed from here.
  start(); month(); await link(); await send("gstr1"); await file("gstr1"); await send("gstr3b"); gst.paid = true; gst.gstr3b.itc_elg.itc_avl.find((x) => x.ty === "OTH").camt = 5; db.ms_gst_returns = db.ms_gst_returns.filter((r) => r.kind === "gstr1");
  const other = await send("gstr3b"); assert.equal(other.at.state, "differs"); assert.equal(other.at.due.open, 0); assert.equal(sends(), 1); assert.match((await file("gstr3b")).error, /other figures/); assert.equal(gst.filed.length, 1);
  // Not known whether it is paid: nothing is sent.
  start(); month(); await link(); await send("gstr1"); await file("gstr1"); gst.trip = { "gstr-3b": 503 }; const a = await send("gstr3b"); assert.equal(a.at.state, "refused"); assert.match(a.at.errors[0].en, /did not answer/); assert.equal(sends(), 0);
});

test("a filed month stays as it is in the rest of the app", async () => {
  const filed = (kind, x = {}) => db.ms_gst_returns.push({ id: `f-${kind}`, owner_id: ME, gstin: MINE, kind, month: NOV, ...BLANK.ms_gst_returns, state: "filed", ...x });
  const to = async (route, who, body, path = "") => { const r = await route(new Request("http://app.test/api/x", { method: "POST", headers: { authorization: `Bearer ${who}` }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: path }) }); return { status: r.status, ...(await r.json()) }; };
  const cancel = (b) => to(BILL.PATCH, "me", { action: "cancel", reason: "made twice" }, b.id), books = (body) => to(BOOKS.POST, "me", { month: NOV, ...body });
  const sale = bill(), old = bill({ created_at: "2026-10-31T19:00:00+00:00" }), older = bill({ created_at: "2026-10-31T18:00:00+00:00" }), guess = bill({ kind: "estimate", status: "open" }), job = bill();
  // Nothing filed, the table not there yet, or only the test system: cancelled as always. The database did not answer: nothing is changed.
  start([sale, old, older, guess, job]); down = "ms_gst_returns"; assert.equal((await cancel(sale)).status, 502); assert.equal(sale.status, "paid"); down = "";
  noTable = true; assert.equal((await cancel(sale)).status, 200); assert.equal(sale.status, "cancelled"); Object.assign(sale, { status: "paid" }); noTable = false;
  filed("gstr1", { test: true }); filed("gstr3b"); assert.equal((await cancel(sale)).status, 200); Object.assign(sale, { status: "paid" });
  for (const state of ["filed", "filing", "unsure"]) {
    db.ms_gst_returns = []; filed("gstr1", { state }); const a = await cancel(sale); assert.equal(a.status, 409, state); assert.match(a.error, /Return items/); assert.match(a.hi, /सामान वापसी/); assert.equal(sale.status, "paid");
  }
  assert.equal((await cancel(old)).status, 409, "00:30 on 1 November in India"); assert.equal((await cancel(older)).status, 200, "October is open"); assert.equal((await cancel(guess)).status, 200, "an estimate is in no return");
  db.ms_jobs = [{ id: id("1"), owner_id: ME, bill_id: job.id, events: [] }]; const j = await cancel(job); assert.equal(j.status, 409); assert.match(j.error, /Ask your CA/); assert.equal(j.error.includes("Return items"), false);
  // GSTR-3B: what its credit rests on stays, what is missing may still be written in.
  const gst2 = { kind: "tax", inter: false, with: true, rcm: false, rows: [{ name: "", hsn: "8421", bp: 1800, taxable: 10000, igst: 0, cgst: 900, sgst: 900, credit: true }] }, buy = (c, x) => ({ id: id(c), owner_id: ME, status: "received", supplier_name: "Mill", supplier_gstin: NEAR, bill_no: c, bill_date: "2026-11-05", created_at: "2026-12-02T06:00:00+00:00", total_paise: 11800, paid_paise: 0, lines: [], notes: "", gst: null, ...x });
  const debit = (c, x) => ({ id: id(c), owner_id: ME, kind: "debit", status: "open", code: `DN/${c}`, party_name: "Mill", party_gstin: NEAR, party_phone: "", lines: [], total_paise: 1180, meta: {}, created_at: "2026-11-20T06:00:00+00:00", purchase_id: null, updated_at: "2026-11-20T06:00:00+00:00", ...x });
  const fresh = (kinds) => { start([bill()]); db.ms_purchases = [buy("1", { gst: gst2 }), buy("2"), buy("3", { gst: gst2, bill_date: "2026-10-05" })]; db.ms_papers = [debit("4", { meta: { gst: gst2 } }), debit("5")]; for (const k of kinds) filed(k); };
  const tax = (c, kind = "purchase") => books({ action: "tax", rows: [{ id: id(c), kind, gst: { kind: "none" } }] }), month = { opening: { igst: 1, cgst: 2, sgst: 3 } };
  fresh(["gstr1"]); assert.equal((await tax("1")).status, 200); assert.equal((await books({ action: "month", ...month })).status, 200); assert.equal((await books({ action: "drop" })).status, 200);
  fresh(["gstr1", "gstr3b"]); for (const a of [await tax("1"), await tax("4", "debit"), await books({ action: "month", ...month }), await books({ action: "month", basis: "books" }), await books({ action: "drop" })]) { assert.equal(a.status, 409); assert.match(a.error, /GSTR-3B of this month is filed/); }
  assert.deepEqual(db.ms_purchases[0].gst, gst2); assert.deepEqual(db.ms_gst_months, []);
  assert.equal((await tax("2")).status, 200, "missing details"); assert.equal(db.ms_purchases[1].gst.kind, "none"); assert.equal((await tax("3")).status, 200, "October is open"); assert.equal((await tax("5", "debit")).status, 200);
  const file2b = { action: "file", gstin: MINE, name: "2b.json", docs: [] }; assert.equal((await books(file2b)).status, 200, "a first file, for the matching"); assert.equal((await books(file2b)).status, 409, "the file that is there stays"); assert.equal((await books({ ...file2b, month: "2026-10" })).status, 200); assert.equal((await books({ ...file2b, month: "2026-10" })).status, 200);
  down = "ms_gst_returns"; assert.equal((await tax("3")).status, 502); assert.equal((await books({ action: "drop" })).status, 502); down = "";
  const drop = (c) => to(PAPER.PATCH, "me", { action: "cancel", reason: "wrong" }, id(c)); fresh(["gstr3b"]); const p = await drop("4"); assert.equal(p.status, 409); assert.match(p.hi, /CA/); assert.equal(db.ms_papers[0].status, "open"); assert.equal((await drop("5")).status, 200, "it was in no figure of the return");
  fresh(["gstr1"]); assert.equal((await drop("4")).status, 200);
  const g = await BOOKS.GET(new Request(`http://app.test/api/mobile/gst?month=${NOV}`, { headers: { authorization: "Bearer me" } })); assert.deepEqual((await g.json()).filed, { gstr1: true, gstr3b: false, unsure: [] });
  fresh([]); filed("gstr1"); filed("gstr3b", { state: "unsure" }); filed("gstr1", { month: "2026-10", state: "filing" }); const w = await BOOKS.GET(new Request(`http://app.test/api/mobile/gst?month=${NOV}`, { headers: { authorization: "Bearer me" } })); assert.deepEqual((await w.json()).filed, { gstr1: true, gstr3b: true, unsure: ["gstr3b"] });
});

test("a company signs on the portal", async () => {
  const own = (b) => ({ ...b, owner_id: FIRM }); start([own(bill()), own(bill())], { gstin: CO }); await link("firm"); const v = await see("firm"); assert.equal(v.company, true); assert.equal(v.pan, "");
  assert.equal((await send("gstr1", {}, "firm")).at.state, "ready"); for (const x of [await post({ action: "fileOtp", kind: "gstr1", pan: "AAACA0001A" }, "firm"), await file("gstr1", {}, "firm")]) { assert.equal(x.status, 409); assert.match(x.error, /digital signature/); } assert.equal(files(), 0);
  gst.filed.push({ gstr: "gstr-1", row: { arn: "AA0711260005X", ret_prd: "112026", dof: "11-12-2026", rtntype: "GSTR1", status: "Filed" } }); const l = await post({ action: "look", kind: "gstr1" }, "firm"); assert.equal(l.at.state, "filed"); assert.equal(l.at.arn, "AA0711260005X");
});

test("the same GSTIN in a second account", async () => {
  start(); await link(); await send("gstr1"); db.ms_bills.push({ ...bill(), owner_id: TWIN }); await link("twin");
  assert.equal((await see("twin")).gstr1.at, null); for (const x of [await post({ action: "send", kind: "gstr1" }, "twin"), await post({ action: "look", kind: "gstr1" }, "twin")]) { assert.equal(x.status, 409); assert.match(x.error, /another account/); }
  assert.equal((await post({ action: "check", kind: "gstr1" }, "twin")).status, 409); assert.equal((await file("gstr1", {}, "twin")).status, 409); assert.equal(files(), 0); assert.equal(row().owner_id, ME);
});

test("the connection ends on the other side", async () => {
  start(); await link(); await send("gstr1"); gst.over = true; const a = await file("gstr1"); assert.equal(a.status, 409); assert.match(a.error, /Connect again/); assert.equal(db.ms_gst_links[0].session, null); assert.equal((await see()).link.until, null); assert.equal(row().state, "ready"); assert.equal(files(), 0);
  // The provider's own pass ran out early: a new one is fetched once, and nobody notices.
  start(); let first = true; const f = globalThis.fetch; globalThis.fetch = (u, i) => { if (String(u).endsWith("/tax-payer/otp") && first) { first = false; return f(u, { ...i, headers: { ...i.headers, authorization: "old" } }); } return f(u, i); };
  assert.equal((await post({ action: "otp", username: "sample.user" })).status, 200); globalThis.fetch = f; assert.equal(gst.calls.filter((c) => c === "POST authenticate").length, 1);
});

test("no OTP, PAN, pass, key or reference in a log, in the database or in an answer", async () => {
  start(); await link(); await send("gstr1"); await post({ action: "fileOtp", kind: "gstr1", pan: "AAAPA0001A" }); await file("gstr1", { otp: "333333" }); gst.trip = { "gstr-1/file": "lost before" }; await file("gstr1"); await see();
  assert.ok(logs.length >= 2); assert.ok(logs.every((l) => /^\[gst-filing\] [a-z0-9 -]+ [A-Z0-9_?-]+$/i.test(l)), logs.join("\n"));
  const kept = JSON.stringify([db.ms_gst_links, db.ms_gst_returns]); for (const s of ["111111", "222222", "333333", "tax-pass", "own-pass", KEYS.GST_FILING_KEY, KEYS.GST_FILING_SECRET, "AAAPA0001A\""]) { assert.equal(logs.join().includes(s), false, s); assert.equal(kept.includes(s), false, s); }
  const seen = said.join("\n"); for (const s of ["111111", "222222", "333333", "tax-pass", "own-pass", "ref-", KEYS.GST_FILING_KEY, KEYS.GST_FILING_SECRET, db.ms_gst_links[0].session, row().hash, row().seen]) assert.equal(seen.includes(s), false, s);
});
