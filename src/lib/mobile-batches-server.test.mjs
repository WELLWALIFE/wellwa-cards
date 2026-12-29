// node --test src/lib/mobile-batches-server.test.mjs — batches on the server (migration 0147), the database a stand-in: a sale takes the
// batch that expires first and the stock moves per batch; a cancel gives the batch back; a purchase makes or grows a batch; and before the
// migration every call answers as it did without batches.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const at = (p) => new URL(p, import.meta.url).pathname;
const alias = { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") };

const OWNER = "00000000-0000-4000-8000-00000000000a", uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SYRUP = uid(1), COVER = uid(2), B1 = uid(11), B2 = uid(12), B4 = uid(14);
const item = (id, name, track, more = {}) => ({ id, owner_id: OWNER, kind: "part", category: "other", name, brand: "", model: "", variant: "", price_paise: 20000, mrp_paise: 0, cost_paise: 8000, barcode: "", qty: 10, low_qty: 0, fits: [], warranty_months: 0, gst_bp: 1200, hsn: "", serial: false, active: true, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", track_batch: track, ...more });
const batch = (id, no, expiry, qty, cost, created) => ({ id, owner_id: OWNER, item_id: SYRUP, batch_no: no, mfg_date: null, expiry_date: expiry, qty, cost, mrp: 0, purchase_id: null, note: "", created_at: created });
let ready = true, items, batches, calls;
const fresh = () => {
  items = [item(SYRUP, "Syrup", true), item(COVER, "Cover", false)];
  // B4 expired long ago, B2 expires before B1; B2 is the older row.
  batches = [batch(B1, "B1", "2099-06-30", 5, 9000, "2026-03-01T00:00:00Z"), batch(B2, "B2", "2099-01-15", 3, 8500, "2026-02-01T00:00:00Z"), batch(B4, "B4", "2020-12-01", 4, 7000, "2026-01-01T00:00:00Z")];
  calls = [];
};
const inList = (v) => (v && v.startsWith("in.(") ? v.slice(4, -1).split(",") : null);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), t = u.pathname.split("/").pop(), method = init.method ?? "GET", q = u.searchParams, out = (s, b) => new Response(b === null ? null : JSON.stringify(b), { status: s });
  const body = init.body ? JSON.parse(init.body) : null; calls.push({ t, method, q: Object.fromEntries(q), body });
  if (t === "ms_batches" && !ready) return out(404, { code: "42P01", message: 'relation "public.ms_batches" does not exist' });
  if (t === "ms_items" && method === "GET") {
    const ids = inList(q.get("id")) ?? (q.get("id")?.startsWith("eq.") ? [q.get("id").slice(3)] : null), sel = q.get("select") ?? "";
    if (!ready && sel.includes("track_batch")) return out(400, { code: "42703", message: "column ms_items.track_batch does not exist" });
    return out(200, items.filter((i) => !ids || ids.includes(i.id)).map((i) => (sel.includes("track_batch") ? i : Object.fromEntries(Object.entries(i).filter(([k]) => k !== "track_batch")))));
  }
  if (t === "ms_batches" && method === "GET") {
    const ids = inList(q.get("item_id")) ?? (q.get("item_id")?.startsWith("eq.") ? [q.get("item_id").slice(3)] : null), id = q.get("id")?.slice(3), no = q.get("batch_no")?.slice(3), exp = q.get("expiry_date");
    let rows = batches.filter((b) => (!ids || ids.includes(b.item_id)) && (!id || b.id === id) && (no === undefined || b.batch_no === decodeURIComponent(no)) && (!exp || (exp === "is.null" ? b.expiry_date === null : b.expiry_date === exp.slice(3))));
    if (q.get("qty") === "gt.0") rows = rows.filter((b) => b.qty > 0);
    return out(200, rows.sort((a, b) => ((a.expiry_date ?? "9999") < (b.expiry_date ?? "9999") ? -1 : (a.expiry_date ?? "9999") > (b.expiry_date ?? "9999") ? 1 : a.created_at < b.created_at ? -1 : 1)));
  }
  if (t === "ms_batches" && method === "POST") { const b = { ...batch(uid(90 + batches.length), "", null, 0, 0, new Date().toISOString()), ...body }; batches.push(b); return out(201, [{ id: b.id }]); }
  if (t === "ms_batch_qty_add") { const b = batches.find((x) => x.id === body.p_batch); if (b) b.qty += body.p_delta; return out(200, b ? b.qty : null); }
  if (t === "ms_qty_add") { const i = items.find((x) => x.id === body.p_item); if (i) i.qty += body.p_delta; return out(200, null); }
  if (t === "ms_store_qty_add") return out(200, null);
  return out(200, []);
};
const moved = () => calls.filter((c) => c.t === "ms_batch_qty_add").map((c) => [c.body.p_batch, c.body.p_delta]);
const line = (itemId, qty, more = {}) => ({ itemId, name: "", hsn: "", qty, price: 20000, discount: 0, gstBp: 1200, imei: "", unitId: "", warrantyMonths: 0, cost: 0, ...more });
const bill = (lines) => ({ id: uid(50), owner_id: OWNER, kind: "sale", lines, store: "" });

// Two readings of the server module: one with the table there, one without (the "is it there" answer is remembered by the module).
const ms = await createJiti(import.meta.url, { alias, moduleCache: false }).import("@/lib/mobile-server");

test("a sale takes the batch that expires first, splits over batches, and takes the batch's cost; the neighbour without batches is as before", async () => {
  fresh();
  const r = await ms.trueLines(OWNER, [line(SYRUP, 5), line(COVER, 2, { batchId: B1, batchNo: "junk" })], "sale");
  assert.ok("lines" in r, r.error);
  assert.deepEqual(r.lines.map((l) => [l.itemId, l.qty, l.batchId ?? null, l.batchNo ?? null, l.expiry ?? null, l.cost]), [
    [SYRUP, 3, B2, "B2", "2099-01-15", 8500], [SYRUP, 2, B1, "B1", "2099-06-30", 9000], [COVER, 2, null, null, null, 8000]], "B4 is expired and never taken by itself; a batch named on an item without batches is dropped");
  assert.ok(!("batchId" in r.lines[2]) && !("batchNo" in r.lines[2]), "no batch keys at all on the line without batches");
  // An estimate names no batch; a bill made from it picks then.
  const e = await ms.trueLines(OWNER, [line(SYRUP, 5)], "estimate");
  assert.deepEqual(e.lines.map((l) => [l.qty, l.batchId ?? null]), [[5, null]]);
  // More than the dated batches hold: the rest goes with no batch, the bill still saves.
  const o = await ms.trueLines(OWNER, [line(SYRUP, 10)], "sale");
  assert.deepEqual(o.lines.map((l) => [l.qty, l.batchId ?? null]), [[3, B2], [5, B1], [2, null]]);
});

test("a batch picked by hand is kept, an expired one too (that is how it goes back to the supplier); one that is not this item's is refused", async () => {
  fresh();
  const r = await ms.trueLines(OWNER, [line(SYRUP, 2, { batchId: B4 })], "sale");
  assert.deepEqual(r.lines.map((l) => [l.qty, l.batchId, l.batchNo, l.expiry, l.cost]), [[2, B4, "B4", "2020-12-01", 7000]]);
  const w = await ms.trueLines(OWNER, [line(SYRUP, 2, { batchId: uid(77), batchNo: "X9" })], "sale");
  assert.equal(w.error, "Batch X9 of Syrup was not found. Pick the batch again.");
});

test("stock per batch: a sale takes from its batches and the item, a cancel gives both back, a return too", async () => {
  fresh();
  const { lines } = await ms.trueLines(OWNER, [line(SYRUP, 5), line(COVER, 1)], "sale");
  await ms.moveStock(OWNER, bill(lines), -1);
  assert.deepEqual(moved(), [[B2, -3], [B1, -2]]);
  assert.deepEqual(batches.map((b) => b.qty), [5 - 2, 3 - 3, 4]); assert.equal(items[0].qty, 5); assert.equal(items[1].qty, 9);
  assert.equal(calls.filter((c) => c.t === "ms_qty_add").length, 3, "the item's own count moves once per saved line (two of Syrup, one of Cover), as before");
  calls = [];
  await ms.moveStock(OWNER, bill(lines), 1);     // cancelled
  assert.deepEqual(moved(), [[B2, 3], [B1, 2]]); assert.deepEqual(batches.map((b) => b.qty), [5, 3, 4]); assert.equal(items[0].qty, 10);
  // A return bill carries the sold line's batch; its stock comes back to that batch.
  calls = [];
  await ms.moveStock(OWNER, { ...bill([{ ...lines[0], qty: 1 }]), kind: "return" }, 1);
  assert.deepEqual(moved(), [[B2, 1]]); assert.equal(batches[1].qty, 4);
});

test("a purchase: the same batch number and expiry grows the batch on the shelf; a new number is a new batch; nothing before the migration", async () => {
  fresh();
  const same = await ms.batchIn(OWNER, SYRUP, { batch_no: "B2", mfg_date: null, expiry_date: "2099-01-15", qty: 7, cost: 8800, mrp: 0 }, uid(60));
  assert.equal(same, B2); assert.equal(batches[1].qty, 10); assert.deepEqual(moved(), [[B2, 7]]);
  const other = await ms.batchIn(OWNER, SYRUP, { batch_no: "B2", mfg_date: null, expiry_date: "2099-03-01", qty: 2, cost: 8800, mrp: 0 }, uid(60));
  assert.notEqual(other, B2); assert.equal(batches.length, 4); assert.deepEqual(batches[3], { ...batches[3], item_id: SYRUP, batch_no: "B2", expiry_date: "2099-03-01", qty: 2, cost: 8800, purchase_id: uid(60) });
  const blank = await ms.batchIn(OWNER, SYRUP, { batch_no: "", mfg_date: null, expiry_date: null, qty: 1, cost: 8000, mrp: 0 }, null);
  assert.equal(batches.length, 5, "no number: always its own batch"); assert.ok(blank);
  // The expiring list and the item's batches, the soonest expiry first.
  assert.deepEqual((await ms.batchesOf(OWNER, [SYRUP], true)).map((b) => b.batch_no), ["B4", "B2", "B2", "B1", ""]);
});

test("before the migration: items are read without the switch and have no batches, a bill of the same lines is exactly the old one", async () => {
  fresh(); ready = false;
  const old = await createJiti(import.meta.url, { alias, moduleCache: false }).import("@/lib/mobile-server");
  assert.equal(await old.batchReady(), false);
  const got = await old.itemsOf(OWNER);
  assert.deepEqual(got.map((i) => [i.name, i.track_batch]), [["Syrup", false], ["Cover", false]]);
  assert.ok(calls.some((c) => c.t === "ms_items" && !c.q.select.includes("track_batch")), "the item columns of before");
  assert.deepEqual(await old.batchesOf(OWNER, [SYRUP]), []);
  assert.equal(await old.batchIn(OWNER, SYRUP, { batch_no: "B9", mfg_date: null, expiry_date: null, qty: 1, cost: 0, mrp: 0 }, null), null);
  assert.deepEqual(await old.itemFieldsFor({ name: "x", track_batch: true }), { name: "x" }, "no unknown column goes to the table");
  calls = [];
  const r = await old.trueLines(OWNER, [line(SYRUP, 5), line(COVER, 2)], "sale");
  assert.deepEqual(r.lines.map((l) => [l.itemId, l.qty, "batchId" in l, l.cost]), [[SYRUP, 5, false, 8000], [COVER, 2, false, 8000]]);
  await old.moveStock(OWNER, bill(r.lines), -1);
  assert.deepEqual(moved(), []); assert.equal(items[0].qty, 5);
  assert.equal(calls.filter((c) => c.t === "ms_batches").length, 0, "the missing table is asked about once, then left alone");
  ready = true;
});
