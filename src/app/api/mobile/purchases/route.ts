// Purchases: GET the latest; POST one supplier bill — counted items go up by their qty (and take the new cost), IMEI items get
// one unit per IMEI scanned. An IMEI already in stock is refused before anything is saved.
// Purchase orders (order: true): what you ask a supplier for — saved as 'ordered', no stock moves, sent on WhatsApp by the app.
// When the goods come, the purchase is saved with po_id and the order is marked received. PATCH { action: "cancel", id } drops one.
// gst (optional, lib/gst.ts): the GST on the supplier's bill. Older purchases get it on the GST page (/api/mobile/gst).
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { cleanPhone } from "@/lib/jobs";
import { billTotalOf, cleanPurchaseGst } from "@/lib/gst";
import { cleanPurchaseLine, qtyFor, validImei, type PurchaseLine } from "@/lib/mobile";
import { poMoved, purchasePaper } from "@/lib/papers-server";
import { cleanPays, payMode } from "@/lib/day-close";
import { closeReady } from "@/lib/day-close-server";
import { batchIn, batchQtyAdd, itemsByIds, msCtx, msDenied, msHas, qtyAdd } from "@/lib/mobile-server";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const COLS = "id,supplier_name,supplier_phone,supplier_gstin,bill_no,bill_date,lines,total_paise,paid_paise,notes,created_by_name,created_at,status,store";

export async function GET(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "stock") && !msHas(c.access, "books")) return msDenied("see purchases");
  const own = `ms_purchases?owner_id=eq.${c.scope.ownerId}`;
  const [r, g] = await Promise.all([
    restAsService<Record<string, unknown>[]>(`${own}&select=${COLS}&order=created_at.desc&limit=100`),
    // Its own read: before migration 0143 the column is missing, and the list must not suffer from it.
    restAsService<{ id: string }[]>(`${own}&gst=not.is.null&select=id&order=created_at.desc&limit=100`),
  ]);
  const filled = new Set(list(g).map((x) => x.id));
  return NextResponse.json({ purchases: list(r).map((p) => ({ ...p, has_gst: filled.has(String(p.id)) })), gst_ready: g.ok });
}

/** Money paid to a supplier against one purchase: { id, paise }. `had`: what the screen showed as paid; the same tap again, after its answer
 *  was lost on the way, finds more there and writes nothing. */
export async function PATCH(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  if (!msHas(c.access, "stock") || !msHas(c.access, "cost")) return msDenied("pay suppliers");
  const o = c.scope.ownerId;
  const id = typeof b.id === "string" && /^[0-9a-f-]{36}$/i.test(b.id) ? b.id : "";
  if (b.action === "cancel") {
    const r = await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${id || "00000000-0000-0000-0000-000000000000"}&owner_id=eq.${o}&status=eq.ordered&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "cancelled" }) });
    if (list(r).length) await poMoved(o, id, "cancelled");
    return list(r).length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  // A purchase typed wrong (quantity, cost, supplier): taken back whole. The stock it added goes out again, it leaves the supplier's
  // dues, the GST purchase list and the books (all of them read status = received). Type it again the right way.
  if (b.action === "cancel_received") {
    type Got = { id: string; lines: PurchaseLine[]; notes: string; store: string | null };
    const cur = id ? list(await restAsService<Got[]>(`ms_purchases?id=eq.${id}&owner_id=eq.${o}&status=eq.received&select=id,lines,notes,store&limit=1`))[0] : undefined;
    if (!cur) return NextResponse.json({ error: "Purchase not found.", hi: "यह ख़रीद नहीं मिली।" }, { status: 404 });
    // Phones of this purchase that are sold already cannot leave the stock.
    const units = list(await restAsService<{ id: string; status: string }[]>(`ms_units?owner_id=eq.${o}&purchase_id=eq.${cur.id}&select=id,status&limit=5000`));
    const gone = units.filter((u) => u.status !== "in_stock").length;
    if (gone) return NextResponse.json({ error: `${gone} piece(s) of this purchase with an IMEI or serial are sold or out of stock already, so it cannot be cancelled.`, hi: `इस ख़रीद के ${gone} IMEI / serial वाले piece बिक चुके हैं या stock में नहीं हैं, इसलिए यह cancel नहीं हो सकती।` }, { status: 409 });
    const why = txt(b.reason, 120);
    // The status moves first, and only the tap that moved it takes the stock back: a second tap finds nothing to move.
    const moved = list(await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${cur.id}&owner_id=eq.${o}&status=eq.received&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "cancelled", notes: `${cur.notes ? `${cur.notes} · ` : ""}Cancelled${why ? `: ${why}` : ""} (${c.access.name})`.slice(0, 600) }) }));
    if (!moved.length) return NextResponse.json({ error: "Purchase not found.", hi: "यह ख़रीद नहीं मिली।" }, { status: 404 });
    if (units.length) await restAsService(`ms_units?owner_id=eq.${o}&purchase_id=eq.${cur.id}&status=eq.in_stock`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
    const batches = list(await restAsService<{ id: string; item_id: string; qty: number }[]>(`ms_batches?owner_id=eq.${o}&purchase_id=eq.${cur.id}&select=id,item_id,qty&limit=500`).catch(() => ({ data: null })));
    for (const l of cur.lines ?? []) {
      if (l.imeis?.length || !(l.qty > 0)) continue;
      await qtyAdd(o, l.itemId, -l.qty, undefined, cur.store || "");
      const bt = batches.find((x) => x.item_id === l.itemId);
      if (bt) await batchQtyAdd(o, bt.id, -Math.min(bt.qty, l.qty)).catch((e) => console.error("[mobile] batch back", e));
    }
    return NextResponse.json({ ok: true });
  }
  // How it was paid (cash, UPI, bank) is kept once migration 0159 has run: a cash payment then leaves the day's drawer.
  const modes = await closeReady();
  const row = id ? list(await restAsService<{ id: string; total_paise: number; paid_paise: number; notes: string; pays?: unknown }[]>(`ms_purchases?id=eq.${id}&owner_id=eq.${o}&select=id,total_paise,paid_paise,notes${modes ? ",pays" : ""}&limit=1`))[0] : null;
  if (!row) return NextResponse.json({ error: "Purchase not found." }, { status: 404 });
  const paise = Math.round(Number(b.paise) || 0);
  const due = row.total_paise - row.paid_paise;
  if (typeof b.had === "number" && b.had !== row.paid_paise) { const p = `₹${Math.round(row.paid_paise / 100).toLocaleString("en-IN")}`; return NextResponse.json({ error: `${p} is noted as paid on this purchase by now. Look at the list again.`, hi: `इस खरीद पर अब तक ${p} दिया हुआ लिखा है। सूची दोबारा देखें।` }, { status: 409 }); }
  if (paise <= 0 || paise > due) return NextResponse.json({ error: `Type an amount up to ₹${Math.round(due / 100).toLocaleString("en-IN")}.` }, { status: 400 });
  const day = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const r = await restAsService(`ms_purchases?id=eq.${row.id}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ paid_paise: row.paid_paise + paise, notes: `${row.notes ? `${row.notes} · ` : ""}Paid ₹${Math.round(paise / 100)} on ${day} (${c.access.name})`.slice(-2000), ...(modes ? { pays: [...cleanPays(row.pays), { day, paise, mode: payMode(b.mode) }] } : {}) }) });
  return r.ok ? NextResponse.json({ ok: true, paid_paise: row.paid_paise + paise }) : NextResponse.json({ error: "Could not save." }, { status: 500 });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, access, setup } = c;
  if (!msHas(access, "stock")) return msDenied("add purchases");
  const o = scope.ownerId;
  const order = b.order === true;
  const asked = typeof b.store === "string" ? b.store : "";
  const store = access.store || (setup.stores.some((s) => s.id === asked) ? asked : "");
  const poId = !order && typeof b.po_id === "string" && /^[0-9a-f-]{36}$/i.test(b.po_id) ? b.po_id : "";
  const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 200).map(cleanPurchaseLine).filter((l): l is PurchaseLine => !!l);
  if (!lines.length) return NextResponse.json({ error: "Add at least one item with its quantity." }, { status: 400 });
  const items = await itemsByIds(o, lines.map((l) => l.itemId));
  const all: string[] = [];
  for (const l of lines) {
    const it = items.find((i) => i.id === l.itemId);
    if (!it) return NextResponse.json({ error: "An item on this purchase was not found." }, { status: 400 });
    l.name = it.name;
    // The unit is the item's own, never the one sent: parts only for an item sold in parts.
    if (it.unit) l.unit = it.unit; else delete l.unit;
    if (!l.imeis.length) { l.qty = qtyFor(it.unit, l.qty); if (!(l.qty > 0)) return NextResponse.json({ error: `Type how many of ${it.name} came.` }, { status: 400 }); }
    // A batch rides only on a counted item that keeps batches; an order has none yet (the batch comes with the goods).
    if (order || !it.track_batch || it.serial) delete l.batch;
    if (order) { l.imeis = []; continue; }   // an order is only names and numbers; IMEIs come with the goods
    if (it.serial) {
      if (!l.imeis.length) return NextResponse.json({ error: `Scan the IMEIs of ${it.name}.` }, { status: 400 });
      const bad = it.kind === "phone" ? l.imeis.find((x) => /^\d{15}$/.test(x) && !validImei(x)) : undefined;
      if (bad) return NextResponse.json({ error: `Check this IMEI, a digit looks wrong: ${bad}` }, { status: 400 });
      const dup = l.imeis.find((x) => all.includes(x));
      if (dup) return NextResponse.json({ error: `IMEI ${dup} is on this purchase twice.` }, { status: 400 });
      all.push(...l.imeis);
    } else l.imeis = [];
  }
  if (all.length) {
    const had = list(await restAsService<{ imei1: string }[]>(`ms_units?owner_id=eq.${o}&imei1=in.(${all.join(",")})&select=imei1&limit=5`));
    if (had.length) return NextResponse.json({ error: `IMEI ${had[0].imei1} is already in your stock.` }, { status: 400 });
  }
  // Costs typed without GST: the supplier is owed the tax on top, so the bill's total (and what is still to pay) has it.
  const gst = !order && msHas(access, "cost") ? cleanPurchaseGst(b.gst) : null;
  const total = billTotalOf(lines.reduce((a, l) => a + Math.round(l.qty * l.cost), 0), gst);
  // Goods of an order: the order row itself becomes the purchase (so it is not counted twice).
  const po = poId ? list(await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${poId}&owner_id=eq.${o}&status=eq.ordered&select=id&limit=1`))[0] : undefined;
  // The order row is about to become the purchase: its paper keeps what was ordered, for the goods received note.
  if (po) await purchasePaper(scope, setup, access, po.id, "po").catch(() => undefined);
  const paidNow = order ? 0 : Math.max(0, Math.min(total, Math.round(Number(b.paid_paise) || 0)));
  const pays = paidNow > 0 && (await closeReady()) ? { pays: [{ day: new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10), paise: paidNow, mode: payMode(b.paid_mode) }] } : {};
  const r = await restAsService<{ id: string }[]>(po ? `ms_purchases?id=eq.${po.id}&owner_id=eq.${o}&select=id` : "ms_purchases?select=id", { method: po ? "PATCH" : "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
    owner_id: o, supplier_name: txt(b.supplier_name, 80), supplier_phone: cleanPhone(b.supplier_phone), supplier_gstin: txt(b.supplier_gstin, 15).toUpperCase(),
    bill_no: txt(b.bill_no, 40), bill_date: typeof b.bill_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.bill_date) ? b.bill_date : null,
    lines, total_paise: total, paid_paise: paidNow, ...pays, notes: [txt(b.notes, 300), po ? `Ordered earlier, goods received (${access.name})` : ""].filter(Boolean).join(" · "),
    status: order ? "ordered" : "received", store,
    created_by: scope.userId, created_by_name: access.name, ...(po ? { created_at: new Date().toISOString() } : {}),
  }) });
  const pid = list(r)[0]?.id;
  if (!pid) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  if (po) await poMoved(o, po.id, "done");
  if (order) return NextResponse.json({ ok: true, id: pid, total_paise: total, order: true });
  for (const l of lines) {
    if (l.imeis.length) {
      await restAsService("ms_units", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(l.imeis.map((x) => ({ owner_id: o, item_id: l.itemId, imei1: x, cost_paise: l.cost, purchase_id: pid, store }))) });
      if (l.cost) await restAsService(`ms_items?id=eq.${l.itemId}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ cost_paise: l.cost, updated_at: new Date().toISOString() }) });
    } else {
      await qtyAdd(o, l.itemId, l.qty, l.cost || undefined, store);
      // An item that keeps batches: these pieces are a batch of their own (with whatever was typed of number, dates and MRP), so the
      // bill can take the batch that expires first and the expiring list can see it. The item's count above is the whole stock, as before.
      const it = items.find((i) => i.id === l.itemId);
      if (it?.track_batch) await batchIn(o, l.itemId, { batch_no: l.batch?.batch_no ?? "", mfg_date: l.batch?.mfg_date || null, expiry_date: l.batch?.expiry_date || null, qty: l.qty, cost: l.cost, mrp: l.batch?.mrp ?? 0 }, pid).catch((e) => console.error("[mobile] batch in", e));
    }
  }
  // The purchase is safe already; its tax details are written after it.
  const saved = gst ? (await restAsService(`ms_purchases?id=eq.${pid}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ gst }) })).ok : true;
  return NextResponse.json({ ok: true, id: pid, total_paise: total, gst_saved: saved });
}
