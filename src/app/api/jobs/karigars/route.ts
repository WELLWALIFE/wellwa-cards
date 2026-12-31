// Karigars (outside workers without the app) of a shop (bearer; ?as= / body.as).
//   GET ?month=YYYY-MM → { karigars, ledger, more, month, wages }  ledger: per karigar the pieces / metres given and taken back, and the open
//        jobs they hold. wages (migration 0161 + the "money" right): the piece-rate wage of the month: every job of a karigar that first
//        became ready (or was handed over) in that month, pieces × rate (the job's own rate, else the karigar's usual one).
//   POST { name, phone?, skill?, rate? } → { karigar }          PATCH { id, name?, phone?, skill?, active?, rate? } → { karigar }   (rate: ₹ for one piece)
//   DELETE ?id= → { ok }   (owner, 1 Nov 2026 "galat ho jaye to": only when no open job is with them; past entries keep the name)
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { denied, has, isUuid, jobsCtx, jobsMoreReady, karigarCols } from "@/lib/jobs-server";
import { cleanPhone, todayIso, toPaise, type Karigar } from "@/lib/jobs";
import { finishedIn, firstFinished, isMonth, monthRange, wageRows, type WageJob, type WageRow } from "@/lib/jobs-more";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const txt = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await jobsCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { scope, access } = c;
  const boss = has(access, "assign");
  const [more, kcols] = await Promise.all([jobsMoreReady(), karigarCols()]);
  const month = isMonth(sp.get("month")) ? (sp.get("month") as string) : todayIso().slice(0, 7);
  const [ks, ev, open] = await Promise.all([
    restAsService<Karigar[]>(`job_karigars?owner_id=eq.${scope.ownerId}&select=${kcols}&order=name`),
    !boss ? Promise.resolve({ data: [] }) : restAsService<{ karigar_id: string | null; kind: string; pieces: number | null; meters: number | null }[]>(`job_events?owner_id=eq.${scope.ownerId}&kind=in.(cloth_out,cloth_in)&karigar_id=not.is.null&select=karigar_id,kind,pieces,meters&limit=20000`),
    !boss ? Promise.resolve({ data: [] }) : restAsService<{ karigar_id: string }[]>(`job_orders?owner_id=eq.${scope.ownerId}&status=not.in.(delivered,cancelled,ready)&karigar_id=not.is.null&select=karigar_id&limit=5000`),
  ]);
  const ledger: Record<string, { piecesOut: number; piecesIn: number; metersOut: number; metersIn: number; openJobs: number }> = {};
  const row = (id: string) => (ledger[id] ??= { piecesOut: 0, piecesIn: 0, metersOut: 0, metersIn: 0, openJobs: 0 });
  for (const e of list(ev as { data: { karigar_id: string | null; kind: string; pieces: number | null; meters: number | null }[] | null })) {
    if (!e.karigar_id) continue;
    const r = row(e.karigar_id);
    if (e.kind === "cloth_out") { r.piecesOut += e.pieces || 0; r.metersOut += Number(e.meters) || 0; }
    else { r.piecesIn += e.pieces || 0; r.metersIn += Number(e.meters) || 0; }
  }
  for (const j of list(open as { data: { karigar_id: string }[] | null })) row(j.karigar_id).openJobs += 1;
  // The month's piece-rate wage: for those who see money, once the rate columns exist.
  const money = has(access, "money");
  let wages: WageRow[] | null = null;
  if (more && boss && money) {
    const { start, end } = monthRange(month);
    const o = scope.ownerId, fin = "kind=eq.status&status=in.(ready,delivered)&select=job_id,at";
    const inMonth = list(await restAsService<{ job_id: string; at: string }[]>(`job_events?owner_id=eq.${o}&${fin}&at=gte.${start}&at=lt.${end}&limit=20000`));
    const ids = [...new Set(inMonth.map((e) => e.job_id))].slice(0, 2000);
    const jobs: WageJob[] = [];
    const before: { job_id: string; at: string }[] = [];
    // In hundreds, so the address of the request stays short.
    for (let i = 0; i < ids.length; i += 100) {
      const part = ids.slice(i, i + 100).join(",");
      const [ev, js] = await Promise.all([
        restAsService<{ job_id: string; at: string }[]>(`job_events?owner_id=eq.${o}&${fin}&job_id=in.(${part})&at=lt.${start}&limit=5000`),
        restAsService<(WageJob & { status: string })[]>(`job_orders?owner_id=eq.${o}&id=in.(${part})&karigar_id=not.is.null&status=in.(ready,delivered)&select=id,number,item,work,qty,karigar_id,karigar_rate_paise,status`),
      ]);
      before.push(...list(ev)); jobs.push(...list(js));
    }
    // A job that was ready in an earlier month and only handed over in this one was counted then.
    const counted = new Set(finishedIn(firstFinished([...before, ...inMonth]), start, end));
    wages = wageRows(jobs.filter((j) => counted.has(j.id)), list(ks));
  }
  return NextResponse.json({ karigars: list(ks).map((k) => (money ? k : { ...k, ...(k.rate_paise !== undefined ? { rate_paise: 0 } : {}) })), ledger, more: more && money, month, wages });
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const c = await jobsCtx(request, typeof b.as === "string" ? b.as : null); if (!c.ok) return c.res;
  const { scope, access } = c;
  if (!has(access, "assign")) return denied("add karigars");
  const name = txt(b.name, 60);
  if (!name) return NextResponse.json({ error: "Write the karigar's name." }, { status: 400 });
  const more = (await jobsMoreReady()) && has(access, "money");
  const r = await restAsService<Karigar[]>(`job_karigars?select=${await karigarCols()}`, {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ owner_id: scope.ownerId, name, phone: cleanPhone(b.phone), skill: txt(b.skill, 60), ...(more && "rate" in b ? { rate_paise: toPaise(b.rate) } : {}) }),
  });
  const k = list(r)[0];
  if (!k) return NextResponse.json({ error: /job_karigars/.test(r.text) ? "Orders are not set up yet — run migration 0076 in Supabase." : "Could not save. Please try again." }, { status: 502 });
  return NextResponse.json({ karigar: k });
}

export async function PATCH(request: Request) {
  const b = await request.json().catch(() => ({}));
  const c = await jobsCtx(request, typeof b.as === "string" ? b.as : null); if (!c.ok) return c.res;
  const { scope, access } = c;
  if (!has(access, "assign")) return denied("change karigars");
  if (!isUuid(b.id)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const patch: Record<string, unknown> = {};
  if ("name" in b && txt(b.name, 60)) patch.name = txt(b.name, 60);
  if ("phone" in b) patch.phone = cleanPhone(b.phone);
  if ("skill" in b) patch.skill = txt(b.skill, 60);
  if ("active" in b) patch.active = b.active !== false;
  if ("rate" in b && (await jobsMoreReady()) && has(access, "money")) patch.rate_paise = toPaise(b.rate);
  const k = list(await restAsService<Karigar[]>(`job_karigars?id=eq.${b.id}&owner_id=eq.${scope.ownerId}&select=${await karigarCols()}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) }))[0];
  if (!k) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 502 });
  return NextResponse.json({ karigar: k });
}

export async function DELETE(request: Request) {
  const p = new URL(request.url).searchParams;
  const c = await jobsCtx(request, p.get("as")); if (!c.ok) return c.res;
  const { scope, access } = c;
  if (!has(access, "assign")) return denied("remove karigars");
  const id = p.get("id");
  if (!isUuid(id)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const open = list(await restAsService<{ number: number }[]>(`job_orders?owner_id=eq.${scope.ownerId}&karigar_id=eq.${id}&status=not.in.(delivered,cancelled)&select=number&limit=5`));
  if (open.length) return NextResponse.json({ error: `${open.length} job${open.length > 1 ? "s are" : " is"} still with this karigar (#${open.map((j) => j.number).join(", #")}). Move or finish them first, or use Stop.` }, { status: 409 });
  // The name on old history lines stays (job_events.karigar is text); the links go null by themselves.
  const r = await restAsService(`job_karigars?id=eq.${id}&owner_id=eq.${scope.ownerId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (!r.ok) return NextResponse.json({ error: "Could not remove. Please try again." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
