// "More tools" (lib/biz.ts) — the owner's records of one tool (bearer):
//   GET    ?kind=&parent=       → { records, counts (answers per record), username (the card's address: what the public links carry) }
//   POST   { kind, record, parent? }  → { record }
//   PATCH  { id, record } or { id, status } → { record }
//   DELETE ?id=                 → { ok }   (its answers go with it)
// Works on a running plan, like Bills & accounts. Everything through the service role with the owner's id in every query.
import { NextResponse } from "next/server";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { shopOpen } from "@/lib/mobile-server";
import { stopSlip } from "@/lib/books-lock-server";
import { publicCard, publicNameOf } from "@/lib/public-name";
import { SOON_KINDS, comingUp, BIZ, cleanRecord, mergePeople, salaryExpense, salaryNet, type BizRecord } from "@/lib/biz";
import { istDay, linkCustomerPhone } from "@/lib/jewellery-server";

const COLS = "id,owner_id,kind,parent_id,title,person,phone,amount_paise,day,status,data,created_at,updated_at";
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const notReady = (text: string) => /relation|does not exist|schema cache/i.test(text);

async function gate(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return { res: NextResponse.json({ error: "Please log in." }, { status: 401 }) };
  if (!(await shopOpen(me.id))) return { res: NextResponse.json({ error: "This tool opens with the Growth Plan. See My plan.", code: "plan_needed" }, { status: 403 }) };
  return { me };
}

export async function GET(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const sp = new URL(request.url).searchParams;
  // ?soon=1 → the dates coming up across the dated tools (documents, machines, rentals, tasks, complaints, events, interviews).
  if (sp.get("soon")) {
    const rows = await restAsService<BizRecord[]>(`biz_records?owner_id=eq.${g.me.id}&kind=in.(${SOON_KINDS.join(",")})&select=${COLS}&order=created_at.desc&limit=1000`);
    return NextResponse.json({ soon: rows.ok ? comingUp(rows.data ?? [], new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)) : [] });
  }
  const app = BIZ[sp.get("kind") ?? ""]; const parent = sp.get("parent");
  if (!app) return NextResponse.json({ error: "Unknown tool." }, { status: 400 });
  const o = g.me.id;
  const r = await restAsService<BizRecord[]>(`biz_records?owner_id=eq.${o}&kind=eq.${app.kind}${isId(parent) ? `&parent_id=eq.${parent}` : ""}&select=${COLS}&order=created_at.desc&limit=500`);
  if (!r.ok) return NextResponse.json(notReady(r.text) ? { records: [], counts: {}, username: "", ready: false } : { error: "Could not load." }, { status: notReady(r.text) ? 200 : 500 });
  const counts: Record<string, number> = {};
  if (app.child && !parent) {
    const kids = (await restAsService<{ parent_id: string | null }[]>(`biz_records?owner_id=eq.${o}&kind=eq.${app.child}&select=parent_id&limit=5000`)).data ?? [];
    for (const k of kids) if (k.parent_id) counts[k.parent_id] = (counts[k.parent_id] ?? 0) + 1;
  }
  const username = await publicNameOf(o);
  // The staff tool also gives the people of the other staff lists (team logins), so a name box anywhere can offer everyone.
  const people = app.kind === "staff"
    ? mergePeople((r.data ?? []).map((x) => ({ name: x.person || x.title, phone: x.phone })), (await restAsService<{ name: string; phone: string }[]>(`crm_agents?owner_id=eq.${o}&active=is.true&select=name,phone&limit=200`).catch(() => ({ data: null }))).data ?? [])
    : undefined;
  // A salary slip names the employer: the business name on the card, else the person's.
  const card = app.kind === "salary" && username ? (await publicCard(username).catch(() => null))?.data : null;
  const business = String(card?.company || card?.name || "").slice(0, 120);
  return NextResponse.json({ records: r.data ?? [], counts, username, ...(business ? { business } : {}), ready: true, ...(people ? { people } : {}) });
}

export async function POST(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const b = (await request.json().catch(() => null)) as { kind?: string; record?: unknown; parent?: unknown } | null;
  const app = BIZ[b?.kind ?? ""];
  if (!app) return NextResponse.json({ error: "Unknown tool." }, { status: 400 });
  const c = cleanRecord(app, b?.record);
  if (!c.ok) return NextResponse.json({ error: c.error, hi: c.hi }, { status: 400 });
  const o = g.me.id;
  if (isId(b?.parent) && !(await restAsService<{ id: string }[]>(`biz_records?id=eq.${b.parent}&owner_id=eq.${o}&select=id&limit=1`)).data?.[0]) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const r = await restAsService<BizRecord[]>(`biz_records?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...c.rec, owner_id: o, kind: app.kind, parent_id: isId(b?.parent) ? b.parent : null }) });
  if (!r.ok || !r.data?.[0]) return NextResponse.json({ error: notReady(r.text) ? "This tool is being set up. Please try again in a little while." : "Could not save. Please try again." }, { status: 500 });
  // A record of a customer added by hand also lands in Customers (a form's answer already does): one person per mobile number.
  const saved = r.data[0];
  if (app.group === "customers" && saved.phone) await linkCustomerPhone(o, saved.phone, saved.person || "", `${app.emoji} ${app.oneEn}: ${saved.title || saved.person}`.slice(0, 300), null).catch(() => undefined);
  return NextResponse.json({ record: saved });
}

export async function PATCH(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const b = (await request.json().catch(() => null)) as { id?: unknown; record?: unknown; status?: unknown } | null;
  if (!isId(b?.id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const o = g.me.id;
  const old = (await restAsService<BizRecord[]>(`biz_records?id=eq.${b.id}&owner_id=eq.${o}&select=${COLS}&limit=1`)).data?.[0];
  const app = old ? BIZ[old.kind] : undefined;
  if (!old || !app) return NextResponse.json({ error: "Not found." }, { status: 404 });
  let patch: Record<string, unknown>;
  if (b.record) {
    const c = cleanRecord(app, b.record); if (!c.ok) return NextResponse.json({ error: c.error, hi: c.hi }, { status: 400 });
    // What the form does not show stays with the record when it is saved again: a document's own file (api/biz/paper), the expense a paid salary
    // slip wrote (without it "To pay" and "Paid" once more made a second expense), who brought a person to a referral offer.
    const boxes = new Set(app.fields.map((f) => f.key));
    patch = { ...c.rec, data: { ...Object.fromEntries(Object.entries(old.data ?? {}).filter(([k]) => !boxes.has(k))), ...c.rec.data } };
  }
  else if (app.statuses.some((s) => s[0] === b.status)) patch = { status: b.status };
  else return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  // A salary of a month that is locked in the books stays as it is; one of an open month may still be paid (docs/ca-books.md).
  if (old.kind === "salary") { const stop = await stopSlip(o, old, { ...old, ...(patch as Partial<BizRecord>) }); if (stop) return stop; }
  const r = await restAsService<BizRecord[]>(`biz_records?id=eq.${old.id}&owner_id=eq.${o}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
  if (!r.ok || !r.data?.[0]) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  let rec = r.data[0];
  // Salary: "Paid" writes the amount into Expenses once (the id is kept on the slip); back to "To pay" takes that expense out again.
  if (rec.kind === "salary" && rec.status !== old.status) {
    const expId = typeof rec.data?.expenseId === "string" ? rec.data.expenseId : "";
    const keep = async (data: Record<string, unknown>) => { const u = await restAsService<BizRecord[]>(`biz_records?id=eq.${rec.id}&owner_id=eq.${o}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ data }) }); if (u.ok && u.data?.[0]) rec = u.data[0]; };
    if (rec.status === "paid" && !expId) {
      const row = salaryExpense(rec, istDay());
      if (row) {
        const e = await restAsService<{ id: string }[]>("ms_expenses?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...row, owner_id: o, store: "", created_by: o, created_by_name: "Salary slip" }) }).catch(() => null);
        const id = e?.ok && Array.isArray(e.data) ? e.data[0]?.id : undefined;
        if (id) await keep({ ...rec.data, expenseId: id });
      }
    } else if (rec.status !== "paid" && expId && isId(expId)) {
      await restAsService(`ms_expenses?id=eq.${expId}&owner_id=eq.${o}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => undefined);
      const { expenseId: _gone, ...rest } = rec.data as Record<string, unknown>; void _gone;
      await keep(rest);
    }
  } else if (rec.kind === "salary" && rec.status === "paid" && isId(rec.data?.expenseId) && salaryNet(rec.data) !== salaryNet(old.data)) {
    // A paid slip whose amount was put right: its expense says the same amount.
    const row = salaryExpense(rec, istDay());
    if (row) await restAsService(`ms_expenses?id=eq.${rec.data.expenseId}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ amount_paise: row.amount_paise, note: row.note }) }).catch(() => undefined);
  }
  return NextResponse.json({ record: rec });
}

export async function DELETE(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const id = new URL(request.url).searchParams.get("id");
  if (!isId(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const slip = (await restAsService<BizRecord[]>(`biz_records?id=eq.${id}&owner_id=eq.${g.me.id}&kind=eq.salary&select=${COLS}&limit=1`).catch(() => null))?.data?.[0];
  if (slip) { const stop = await stopSlip(g.me.id, slip, null); if (stop) return stop; }
  // A document's own file goes with it (the private store, api/biz/paper).
  const file = (await restAsService<{ data: Record<string, unknown> | null }[]>(`biz_records?id=eq.${id}&owner_id=eq.${g.me.id}&kind=eq.doc&select=data&limit=1`).catch(() => null))?.data?.[0]?.data?.file;
  const r = await restAsService(`biz_records?id=eq.${id}&owner_id=eq.${g.me.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (r.ok && typeof file === "string" && file.startsWith(`${g.me.id}/`) && !file.includes("..")) await fetch(`${SUPA_URL}/storage/v1/object/biz-docs/${file}`, { method: "DELETE", headers: serviceHeaders() }).catch(() => null);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Could not remove. Please try again." }, { status: 500 });
}
