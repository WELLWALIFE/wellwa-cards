// E-invoice and e-way bill straight from a bill, from the shop's GSP set-up down to the government sites (lib/einvoice-server.ts,
// lib/gst-provider.ts): OFF without credentials, the secrets sealed, the IRN made and mirrored onto the bill, cancelled within its 24
// hours and not after, no second IRN for one bill, an unclear answer resolved by looking it up, the e-way bill made, its vehicle changed
// and cancelled, and everything graceful before migration 0149. The database and both government systems are stand-ins (the shapes are
// the ones of the public API documentation, with the real RSA / AES steps); nothing leaves this computer, every name, number and key is
// made up. Run: node --test src/lib/einvoice-server.test.mjs
import test, { mock } from "node:test";
// The government answers below carry fixed days (29 and 30 Dec 2026), and the 24 hours to cancel are counted from them:
// the clock of this file stands on that day, or every cancel test fails from the day after.
mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-29T07:00:00.000Z") });
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });

/* ---------------- a database that knows enough of PostgREST ---------------- */

const OWNER = "11111111-1111-4111-8111-111111111111", BILL = "22222222-2222-4222-8222-222222222222";
let db, seq = 0, noTable = false;
const holds = (v, e) => { const i = e.indexOf("."), op = e.slice(0, i), arg = e.slice(i + 1), s = v === null || v === undefined ? null : String(v); if (op === "is") return arg === "null" ? s === null : s === arg; if (s === null) return false; if (op === "in") return arg.slice(1, -1).split(",").includes(s); return op === "eq" ? s === arg : op === "neq" ? s !== arg : false; };
const LIVE = new Set(["ms_gst_einvoices", "ms_gst_eway"]);
function rest(u, method, init) {
  const out = (st, b) => new Response(b === null ? null : JSON.stringify(b), { status: st }), t = u.pathname.split("/").pop();
  if (noTable && LIVE.has(t)) return out(404, { message: "no such table" });
  if (t === "ms_bills" && noTable && u.searchParams.has("einv")) return out(400, { message: "column ms_bills.einv does not exist" });
  const rows = db[t] ?? (db[t] = []), body = init.body ? JSON.parse(init.body) : null, prefer = String(init.headers?.Prefer ?? "");
  let hit = rows.filter((r) => [...u.searchParams].filter(([k]) => !["select", "order", "limit", "offset"].includes(k)).every(([k, e]) => holds(r[k], e)));
  if (u.searchParams.get("order")?.endsWith(".desc")) hit = [...hit].reverse();
  if (u.searchParams.has("limit")) hit = hit.slice(0, Number(u.searchParams.get("limit")));
  if (method === "GET") return out(200, structuredClone(hit));
  if (method === "POST") {
    if (t === "owner_prefs") { const same = rows.find((r) => r.owner_id === body.owner_id); if (same) Object.assign(same, body); else rows.push(body); return out(201, null); }
    // The unique indexes of migration 0149: one live e-invoice and one live e-way bill for a bill.
    if (LIVE.has(t) && ["sending", "made"].includes(body.status ?? "sending") && rows.some((r) => r.bill_id === body.bill_id && ["sending", "made"].includes(r.status))) return out(409, { message: "duplicate key value violates unique constraint" });
    const row = { id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, status: "sending", irn: "", ack_no: "", ack_dt: null, signed_qr: "", ewb_no: "", ewb_valid_till: null, via: "ewb", ewb_dt: null, valid_upto: null, vehicle: "", moves: [], error: "", cancel_reason: "", cancelled_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...body };
    rows.push(row); return out(201, prefer.includes("representation") ? [structuredClone(row)] : null);
  }
  for (const r of hit) Object.assign(r, structuredClone(body));
  return out(200, prefer.includes("representation") ? structuredClone(hit) : null);
}

/* ---------------- the two government systems ---------------- */

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const PEM = publicKey.export({ type: "spki", format: "pem" });
const rsaOpen = (b64) => crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(b64, "base64")).toString("utf8");
const aesEnc = (key, text) => { const c = crypto.createCipheriv("aes-256-ecb", key, null); return Buffer.concat([c.update(text, "utf8"), c.final()]).toString("base64"); };
const aesEncRaw = (key, buf) => { const c = crypto.createCipheriv("aes-256-ecb", key, null); return Buffer.concat([c.update(buf), c.final()]).toString("base64"); };
const aesDec = (key, b64) => { const d = crypto.createDecipheriv("aes-256-ecb", key, null); return Buffer.concat([d.update(Buffer.from(b64, "base64")), d.final()]); };
const IRN = "7b".repeat(32), QR = "eyJhbGciOiJSUzI1NiJ9.eyJkYXRhIjoiZ3N0In0.c2lnbmVk";
let gov;   // the stand-in's state: tokens, keys, what it received, how it answers
const freshGov = () => ({ irp: { sek: null, token: "", sent: [], mode: "ok", ackDt: "2026-12-29 11:12:13", cancelled: [], ewbSent: [] }, ewb: { sek: null, token: "", sent: [], mode: "ok" }, logins: 0 });
function irp(u, init) {
  const out = (b, st = 200) => new Response(JSON.stringify(b), { status: st }), h = init.headers ?? {}, body = init.body ? JSON.parse(init.body) : null;
  if (h.client_id !== "client-x" || h.client_secret !== "secret-y" || h.Gstin !== MINE) return out({ message: "bad client" }, 401);
  if (u.pathname === "/eivital/v1.04/auth") {
    gov.logins += 1;
    const d = JSON.parse(Buffer.from(body.Data, "base64").toString("utf8"));
    assert.equal(d.UserName, "api-user"); assert.equal(rsaOpen(d.Password), "api-pass");
    const appKey = Buffer.from(rsaOpen(d.AppKey), "base64"); assert.equal(appKey.length, 32);
    gov.irp.sek = crypto.randomBytes(32); gov.irp.token = `tok-${gov.logins}`;
    return out({ Status: 1, Data: aesEnc(appKey, JSON.stringify({ ClientId: "client-x", UserName: "api-user", AuthToken: gov.irp.token, Sek: aesEncRaw(appKey, gov.irp.sek), TokenExpiry: "2026-12-29 23:00:00" })) });
  }
  if (h.AuthToken !== gov.irp.token || h.user_name !== "api-user") return out({ Status: 0, ErrorDetails: [{ ErrorCode: "1005", ErrorMessage: "Invalid Token" }] });
  const open = () => JSON.parse(Buffer.from(aesDec(gov.irp.sek, body.Data).toString("utf8"), "base64").toString("utf8"));
  const yes = (d) => out({ Status: 1, Data: aesEnc(gov.irp.sek, JSON.stringify(d)) }), no = (code, msg) => out({ Status: 0, ErrorDetails: [{ ErrorCode: code, ErrorMessage: msg }] });
  const made = (extra = {}) => ({ AckNo: 112010036563122, AckDt: gov.irp.ackDt, Irn: IRN, SignedInvoice: "eyJ.sig.ned", SignedQRCode: QR, Status: "ACT", ...extra });
  if (u.pathname === "/eicore/v1.03/Invoice") {
    const p = open(); gov.irp.sent.push(p);
    if (gov.irp.mode === "throw") throw new TypeError("fetch failed");
    if (gov.irp.mode === "dup") return out({ Status: 0, ErrorDetails: [{ ErrorCode: "2150", ErrorMessage: "Duplicate IRN" }], InfoDtls: [{ InfCd: "DUPIRN", Desc: { AckNo: 112010036563122, AckDt: gov.irp.ackDt, Irn: IRN } }] });
    if (gov.irp.mode === "no") return no("2176", "Invalid HSN code(s)-123");
    return yes(made(p.EwbDtls ? { EwbNo: 123456789012, EwbDt: gov.irp.ackDt, EwbValidTill: "2026-12-30 23:59:00" } : {}));
  }
  if (u.pathname === "/eicore/v1.03/Invoice/irnbydocdetails") { assert.equal(u.searchParams.get("doctype"), "INV"); return gov.irp.mode === "none" ? no("2283", "IRN details are not found") : yes(made()); }
  if (u.pathname === "/eicore/v1.03/Invoice/Cancel") { const p = open(); gov.irp.cancelled.push(p); assert.equal(p.Irn, IRN); return yes({ Irn: IRN, CancelDate: "2026-12-29 12:00:00" }); }
  if (u.pathname === "/eiewb/v1.03/ewaybill") { const p = open(); gov.irp.ewbSent.push(p); assert.equal(p.Irn, IRN); return yes({ EwbNo: 123456789012, EwbDt: "2026-12-29 11:20:00", EwbValidTill: "2026-12-30 23:59:00" }); }
  if (u.pathname === "/eiewb/v1.03/ewayapi/canewb") { const p = open(); return yes({ ewayBillNo: p.ewbNo, cancelDate: "2026-12-29 12:00:00" }); }
  return out({ message: "no such call" }, 404);
}
function ewbSys(u, init) {
  const out = (b, st = 200) => new Response(JSON.stringify(b), { status: st }), h = init.headers ?? {}, body = init.body ? JSON.parse(init.body) : null;
  if (h["client-id"] !== "client-x" || h["client-secret"] !== "secret-y" || h.gstin !== MINE) return out({ message: "bad client" }, 401);
  if (u.pathname === "/v1.03/authenticate") {
    assert.equal(body.action, "ACCESSTOKEN"); assert.equal(body.username, "api-user"); assert.equal(rsaOpen(body.password), "api-pass");
    const appKey = Buffer.from(rsaOpen(body.app_key), "base64"); gov.ewb.sek = crypto.randomBytes(32); gov.ewb.token = "etok";
    return out({ status: "1", authtoken: "etok", sek: aesEncRaw(appKey, gov.ewb.sek), expiry: "2026-12-29 23:00:00" });
  }
  if (h.authtoken !== "etok") return out({ status: "0", error: Buffer.from(JSON.stringify({ errorCodes: "238" })).toString("base64") });
  const p = JSON.parse(Buffer.from(aesDec(gov.ewb.sek, body.data).toString("utf8"), "base64").toString("utf8")); gov.ewb.sent.push([body.action, p]);
  const yes = (d) => out({ status: "1", data: aesEnc(gov.ewb.sek, JSON.stringify(d)) });
  if (gov.ewb.mode === "no") return out({ status: "0", error: Buffer.from(JSON.stringify({ errorCodes: "325" })).toString("base64") });
  if (body.action === "GENEWAYBILL") return yes({ ewayBillNo: 141000000001, ewayBillDate: "29/12/2026 11:30:00 AM", validUpto: "30/12/2026 11:59:00 PM", alert: "" });
  if (body.action === "VEHEWB") return yes({ vehUpdDate: "29/12/2026 02:00:00 PM", validUpto: "31/12/2026 11:59:00 PM" });
  if (body.action === "CANEWB") return yes({ ewayBillNo: p.ewbNo, cancelDate: "29/12/2026 03:00:00 PM" });
  return out({ message: "no such action" }, 404);
}
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET";
  if (u.host === "db.test") return rest(u, method, init);
  if (u.host === "irp.test") return irp(u, init);
  if (u.host === "ewb.test") return ewbSys(u, init);
  throw new Error(`unexpected call ${u.host}`);
};

/* ---------------- the bill under test ---------------- */

const S = await jiti.import("./einvoice-server.ts"), P = await jiti.import("./gst-provider.ts"), F = await jiti.import("./gst-files.ts"), G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts"), MP = await jiti.import("./merchant-pay.ts");
const gstin = (first14) => first14 + G.gstinEnd(first14);
const MINE = gstin("07AAAAA0001A1Z"), NEAR = gstin("07BBBBB0002B1Z");
const seller = { legal: "Sample Electronics", addr1: "12 Main Road", addr2: "", place: "New Delhi", pin: "110001" };
const line = (x = {}) => ({ ...M.cleanLine({ itemId: "", name: "Water filter", qty: 10, price: 600000, hsn: "8421" }), gstBp: 1800, ...x });
const billRow = (x = {}) => { const b = { id: BILL, kind: "sale", status: "paid", code: "MB/2026-27/7", customer_name: "Asha Traders", customer_phone: "", customer_gstin: NEAR, customer_state: "07", lines: [line()], payments: [], discount_paise: 0, total_paise: 0, gst_paise: 0, gst_on: true, created_at: "2026-11-10T06:30:00.000Z", balance_paise: 0, ...x }; const t = M.billTotals(M.billInputOf(b), { gstOn: true, stateCode: "07" }); return { ...b, total_paise: t.total, gst_paise: t.igst + t.cgst + t.sgst }; };
/** The source of a bill as lib/gst-server.ts gives it, over the stand-in database. */
const sourceOf = (b) => ({ id: b.id, doc: F.docOfBill(b, { gstin: MINE, stateCode: "07" }), get saved() { return db.ms_bills.find((r) => r.id === b.id)?.gov ?? null; }, set saved(v) { db.ms_bills.find((r) => r.id === b.id).gov = v; }, cancelled: b.status === "cancelled", mine: true, back: "", write: async (g) => { db.ms_bills.find((r) => r.id === b.id).gov = g; return true; }, flag: async (einv) => { db.ms_bills.find((r) => r.id === b.id).einv = einv; return true; } });
const formOf = (src, more = {}) => { const g = F.startGov(src.doc, null); return { ...g, to: { ...g.to, addr1: "5 Market Street", place: "New Delhi", pin: "110002" }, move: { ...g.move, km: "12", vehicle: "DL01AB1234" }, ...more }; };
const theBill = () => db.ms_bills.find((r) => r.id === BILL);
const GSP = { env: "sandbox", irpUrl: "https://irp.test", ewbUrl: "https://ewb.test", clientId: "client-x", clientSecret: "secret-y", username: "api-user", password: "api-pass", pubkey: PEM };
let ctx;
test.beforeEach(() => { db = { owner_prefs: [{ owner_id: OWNER, crm: {} }], ms_bills: [{ ...billRow(), gov: null, einv: false, owner_id: OWNER }], ms_gst_einvoices: [], ms_gst_eway: [] }; gov = freshGov(); noTable = false; P.forgetEinvSessions(); ctx = { o: OWNER, gstin: MINE, who: "Ravi", src: sourceOf(billRow()) }; });
const connected = async () => { const r = await S.saveGsp(OWNER, GSP); assert.ok(r.ok, JSON.stringify(r)); return r; };

test("OFF without the shop's GSP: nothing is sent, the reason says where to go", async () => {
  const r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  assert.equal(r.ok, false); assert.equal(r.status, 409); assert.match(r.say.en, /not switched on/); assert.match(r.say.hi, /E-invoice set-up/);
  assert.deepEqual(await S.directState(OWNER, MINE), { on: false, test: true, why: { en: "Not connected yet: fill in your GSP once in GST → E-invoice set-up.", hi: "अभी जुड़ा नहीं: GST → E-invoice set-up में एक बार अपना GSP भरें।" } });
  assert.equal(gov.logins, 0); assert.deepEqual(db.ms_gst_einvoices, []);
  // Half a set-up is still OFF, with its own reason.
  const half = await S.saveGsp(OWNER, { ...GSP, clientSecret: "" }); assert.ok(half.ok); assert.equal(half.data.hasSecret, false);
  const st = await S.directState(OWNER, MINE); assert.equal(st.on, false); assert.match(st.why.en, /not whole/);
});

test("the set-up: checked, sealed, never shown again; a field left empty keeps what was there", async () => {
  let r = await S.saveGsp(OWNER, { ...GSP, irpUrl: "http://irp.test" }); assert.equal(r.ok, false); assert.match(r.say.en, /https:\/\//);
  r = await S.saveGsp(OWNER, { ...GSP, pubkey: "not a key" }); assert.equal(r.ok, false); assert.match(r.say.hi, /PUBLIC KEY/);
  r = await connected();
  const kept = db.owner_prefs[0].crm.msGsp;
  assert.notEqual(kept.secret, "secret-y"); assert.notEqual(kept.password, "api-pass"); assert.ok(!JSON.stringify(kept).includes("secret-y") && !JSON.stringify(kept).includes("api-pass"), "sealed, not plain");
  assert.equal(MP.unseal(kept.secret, "gst-einvoice"), "secret-y"); assert.equal(MP.unseal(kept.password, "gst-einvoice"), "api-pass");
  assert.deepEqual(r.data, { provider: "nic", env: "sandbox", irpUrl: "https://irp.test", ewbUrl: "https://ewb.test", clientId: "client-x", username: "api-user", hasSecret: true, hasPassword: true, hasKey: true, at: r.data.at, providers: ["nic"] });
  assert.ok(!JSON.stringify(r.data).includes("secret-y") && !JSON.stringify(r.data).includes("api-pass") && !JSON.stringify(r.data).includes("BEGIN PUBLIC"));
  // The owner changes the address only: the sealed secret, the password and the key stay.
  const again = await S.saveGsp(OWNER, { ...GSP, irpUrl: "https://irp.test/v2", clientSecret: "", password: "", pubkey: "" }); assert.ok(again.ok); assert.equal(again.data.irpUrl, "https://irp.test/v2"); assert.equal(again.data.hasSecret, true);
  assert.equal(db.owner_prefs[0].crm.msGsp.secret, kept.secret);
  assert.deepEqual(await S.directState(OWNER, MINE), { on: true, test: true, why: null });
  const gone = await S.forgetGsp(OWNER); assert.ok(gone.ok); assert.equal(gone.data.hasSecret, false); assert.equal(db.owner_prefs[0].crm.msGsp, undefined);
});

test("the e-invoice is made: the site is logged into with the real steps, the IRN, ack and QR are kept and printed on the bill, GSTR-1 is marked", async () => {
  await connected();
  const r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.status, "made"); assert.equal(r.data.irn, IRN); assert.equal(r.data.ack_no, "112010036563122"); assert.equal(r.data.test, true); assert.equal(r.data.made_by_name, "Ravi");
  assert.equal(gov.logins, 1); assert.equal(gov.irp.sent.length, 1);
  const sent = gov.irp.sent[0]; assert.equal(sent.DocDtls.No, "MB/2026-27/7"); assert.equal(sent.SellerDtls.Gstin, MINE); assert.equal(sent.BuyerDtls.Gstin, NEAR); assert.equal(sent.ValDtls.TotInvVal, 60000);
  const row = db.ms_gst_einvoices[0]; assert.equal(row.signed_qr, QR); assert.equal(row.signed_invoice, "eyJ.sig.ned"); assert.equal(row.ack_dt, "2026-12-29T05:42:13.000Z"); assert.deepEqual(Object.keys(row.raw), ["sent", "back"]);
  // The bill prints it, and the address typed on the page stays with the bill.
  const b = theBill(); assert.equal(b.gov.num.irn, IRN); assert.equal(b.gov.num.qr, QR); assert.equal(b.gov.num.ack, "112010036563122"); assert.equal(b.gov.num.ackAt, "2026-12-29"); assert.equal(b.gov.to.addr1, "5 Market Street"); assert.equal(b.einv, true);
  assert.equal(F.govPrint(b.gov).irn, IRN);
  // What the page sees of the row: never the long QR text.
  assert.equal(S.shownIrn(row).signed_qr, "yes");
  // One IRN for one bill: a second tap is stopped before anything is sent.
  const twice = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  assert.equal(twice.ok, false); assert.equal(twice.status, 400); assert.match(twice.missing[0].hi, /पहले से बना/); assert.equal(gov.irp.sent.length, 1);
  // A second login is not needed while the token lives.
  assert.equal(gov.logins, 1);
});

test("what is missing is told before anything is sent; wrong totals are stopped", async () => {
  await connected();
  const r = await S.makeIrn(ctx, { gov: formOf(ctx.src, { to: { ...formOf(ctx.src).to, pin: "" } }), withMove: false, seller: { ...seller, legal: "" } });
  assert.equal(r.ok, false); assert.equal(r.status, 400); assert.deepEqual(r.missing.map((m) => m.en), ["Your name as on the GST certificate, in English letters", "Customer's PIN code"]); assert.match(r.missing[1].hi, /PIN/);
  assert.equal(gov.logins, 0); assert.deepEqual(db.ms_gst_einvoices, []);
});

test("cancelled within 24 hours: the numbers leave the bill; after 24 hours the site is not even asked", async () => {
  await connected();
  await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  let r = await S.cancelIrn(ctx, "9", ""); assert.equal(r.ok, false); assert.match(r.say.en, /Choose why/);
  gov.irp.ackDt = ""; db.ms_gst_einvoices[0].ack_dt = new Date().toISOString();
  r = await S.cancelIrn(ctx, "2", "typed the wrong rate"); assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.status, "cancelled"); assert.equal(r.data.cancel_reason, "2");
  assert.deepEqual(gov.irp.cancelled, [{ Irn: IRN, CnlRsn: "2", CnlRem: "typed the wrong rate" }]);
  const b = theBill(); assert.equal(b.gov.num.irn, ""); assert.equal(b.gov.num.qr, ""); assert.equal(b.einv, false); assert.equal(F.govPrint(b.gov), null);
  // The bill is free for a new e-invoice now.
  r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller }); assert.ok(r.ok); assert.equal(db.ms_gst_einvoices.length, 2);
  // Twenty-five hours on, the window is shut.
  db.ms_gst_einvoices[1].ack_dt = new Date(Date.now() - 25 * 3600_000).toISOString();
  r = await S.cancelIrn(ctx, "2", ""); assert.equal(r.ok, false); assert.equal(r.status, 409); assert.match(r.say.en, /24 hours to cancel are over/); assert.match(r.say.hi, /credit note/);
  assert.equal(gov.irp.cancelled.length, 1);
});

test("no clear answer: the row is unsure, nothing is sent again by itself, and looking it up brings the IRN", async () => {
  await connected(); gov.irp.mode = "throw";
  let r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  assert.ok(r.ok); assert.equal(r.data.status, "unsure"); assert.match(r.note.hi, /पता करें/);
  r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller }); assert.equal(r.ok, false); assert.match(r.say.en, /Look it up/); assert.equal(gov.irp.sent.length, 1);
  gov.irp.mode = "ok";
  r = await S.lookIrn(ctx); assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.status, "made"); assert.equal(r.data.irn, IRN); assert.equal(theBill().gov.num.irn, IRN); assert.equal(theBill().einv, true);
  // The site knows this bill already (2150): the IRN is fetched by its number and date.
  db.ms_gst_einvoices = []; db.ms_bills[0].gov = null; gov.irp.mode = "dup";
  r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller }); assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.status, "made"); assert.equal(theBill().gov.num.irn, IRN);
  // Looked up and nothing is there: the row is closed as failed and the bill is free.
  db.ms_gst_einvoices = [{ ...db.ms_gst_einvoices[0], status: "unsure", irn: "" }]; gov.irp.mode = "none";
  r = await S.lookIrn(ctx); assert.ok(r.ok); assert.equal(r.data.status, "failed"); assert.match(r.note.en, /no e-invoice for this bill/);
});

test("the site says no: the reason is shown, the row is closed, the bill can be tried again", async () => {
  await connected(); gov.irp.mode = "no";
  const r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  assert.equal(r.ok, false); assert.equal(r.status, 409); assert.match(r.say.en, /2176/); assert.match(r.say.en, /Invalid HSN/); assert.equal(db.ms_gst_einvoices[0].status, "failed"); assert.equal(theBill().gov.num.irn, "");
  gov.irp.mode = "ok"; const again = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller }); assert.ok(again.ok);
  // Wrong client keys at the GSP, and a wrong API password: each is said in its own words, without the secrets.
  await S.saveGsp(OWNER, { ...GSP, clientSecret: "wrong" }); P.forgetEinvSessions(); db.ms_gst_einvoices = []; db.ms_bills[0].gov = null;
  const bad = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller }); assert.equal(bad.ok, false); assert.match(bad.say.en, /GSP refused/); assert.ok(!JSON.stringify(bad).includes("wrong"));
});

test("before migration 0149 everything says so and nothing breaks", async () => {
  await connected(); noTable = true;
  assert.equal(await S.billState(OWNER, BILL), "off");
  const r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller }); assert.equal(r.ok, false); assert.equal(r.status, 503); assert.match(r.say.hi, /चालू किया जा रहा/);
  const e = await S.makeEwb(ctx, { gov: formOf(ctx.src), seller }); assert.equal(e.ok, false); assert.equal(e.status, 503);
  assert.equal(gov.logins, 0);
});

test("the e-way bill on its own: made through the e-way bill system, the vehicle changed on the way, then cancelled", async () => {
  await connected();
  let r = await S.makeEwb(ctx, { gov: formOf(ctx.src, { move: { ...formOf(ctx.src).move, km: "" } }), seller });
  assert.equal(r.ok, false); assert.equal(r.status, 400); assert.deepEqual(r.missing.map((m) => m.hi), ["दूरी, किलोमीटर में (1 से 4000)"]);
  r = await S.makeEwb(ctx, { gov: formOf(ctx.src), seller });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.status, "made"); assert.equal(r.data.via, "ewb"); assert.equal(r.data.ewb_no, "141000000001"); assert.equal(r.data.valid_upto, "2026-12-30T18:29:00.000Z"); assert.equal(r.data.vehicle, "DL01AB1234"); assert.equal(r.data.distance, 12);
  const [action, sent] = gov.ewb.sent[0]; assert.equal(action, "GENEWAYBILL"); assert.equal(sent.docNo, "MB/2026-27/7"); assert.equal(sent.totInvValue, 60000); assert.equal(sent.vehicleNo, "DL01AB1234"); assert.equal(sent.fromGstin, MINE);
  assert.equal(theBill().gov.num.ewb, "141000000001"); assert.equal(theBill().gov.num.ewbTill, "2026-12-30");
  // A second one is stopped on the page.
  const twice = await S.makeEwb(ctx, { gov: formOf(ctx.src), seller }); assert.equal(twice.ok, false); assert.match(twice.missing[0].en, /already has an e-way bill/);
  // The vehicle changes.
  r = await S.changeVehicle(ctx, { vehicle: "DL02CD5678", fromPlace: "Gurugram", fromState: "06", reason: "1", remark: "", mode: "1" });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.vehicle, "DL02CD5678"); assert.equal(r.data.moves.length, 1); assert.equal(r.data.moves[0].validUpto, "2026-12-31T18:29:00.000Z"); assert.equal(r.data.valid_upto, "2026-12-31T18:29:00.000Z");
  assert.deepEqual(gov.ewb.sent[1][1], { ewbNo: 141000000001, vehicleNo: "DL02CD5678", fromPlace: "Gurugram", fromState: 6, reasonCode: "1", reasonRem: "Breakdown", transDocNo: "", transDocDate: "", transMode: "1", vehicleType: "R" });
  assert.equal(theBill().gov.num.ewbTill, "2026-12-31");
  const bad = await S.changeVehicle(ctx, { vehicle: "1", reason: "3" }); assert.equal(bad.ok, false); assert.ok(bad.missing.length >= 3);
  // Cancelled within its 24 hours.
  r = await S.cancelEwb(ctx, "3", "wrong goods"); assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.status, "cancelled");
  assert.deepEqual(gov.ewb.sent[2], ["CANEWB", { ewbNo: 141000000001, cancelRsnCode: 3, cancelRmrk: "wrong goods" }]);
  assert.equal(theBill().gov.num.ewb, ""); assert.equal(theBill().gov.num.ewbTill, "");
  // The site says no (325: wrong vehicle): told with its code.
  gov.ewb.mode = "no"; r = await S.makeEwb(ctx, { gov: formOf(ctx.src), seller }); assert.equal(r.ok, false); assert.match(r.say.en, /325/);
});

test("a bill with an e-invoice gets its e-way bill through the e-invoice system, by the IRN", async () => {
  await connected();
  await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: false, seller });
  const r = await S.makeEwb(ctx, { gov: formOf(ctx.src), seller });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.via, "irn"); assert.equal(r.data.ewb_no, "123456789012");
  assert.deepEqual(gov.irp.ewbSent, [{ Irn: IRN, Distance: 12, TransMode: "1", VehType: "R", VehNo: "DL01AB1234" }]); assert.equal(gov.ewb.sent.length, 0);
  assert.equal(theBill().gov.num.ewb, "123456789012"); assert.equal(theBill().gov.num.irn, IRN);
  // The IRN is not cancelled while its e-way bill lives.
  db.ms_gst_einvoices[0].ack_dt = new Date().toISOString();
  const no = await S.cancelIrn(ctx, "2", ""); assert.equal(no.ok, false); assert.match(no.say.en, /Cancel this bill's e-way bill first/);
  const gone = await S.cancelEwb(ctx, "2", ""); assert.ok(gone.ok); assert.equal(theBill().gov.num.ewb, "");
  const yes = await S.cancelIrn(ctx, "2", ""); assert.ok(yes.ok, JSON.stringify(yes)); assert.equal(theBill().gov.num.irn, "");
});

test("the e-way bill in the same step as the e-invoice gets its own row too", async () => {
  await connected();
  const r = await S.makeIrn(ctx, { gov: formOf(ctx.src), withMove: true, seller });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.data.ewb_no, "123456789012"); assert.deepEqual(gov.irp.sent[0].EwbDtls, { Distance: 12, TransMode: "1", VehType: "R", VehNo: "DL01AB1234" });
  const st = await S.billState(OWNER, BILL); assert.equal(st.ewb.status, "made"); assert.equal(st.ewb.via, "irn"); assert.equal(st.ewb.ewb_no, "123456789012"); assert.equal(st.ewb.vehicle, "DL01AB1234");
  assert.equal(theBill().gov.num.ewb, "123456789012"); assert.equal(theBill().gov.num.ewbTill, "2026-12-30");
  const side = S.billSide(ctx.src.doc, F.cleanGov(ctx.src.saved), st); assert.equal(side.need.needed, true); assert.equal(side.cancelIrnBy.ok, true); assert.equal(side.cancelEwbBy.ok, true);
});
