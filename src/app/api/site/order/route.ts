// The website order (lib/site-order.ts).
//   GET  (bearer) → where the order stands: { stage, pkg, wanted, until, readyAt, hasCard, receipt }
//   POST (bearer) { op: "change", note } → "Not happy? Tell us": the request goes to Shubhora and the franchise (the first is free)
//   POST (bearer) { op: "live" }  → a made website waiting out its 24–48 hours goes live now (the owner finishes the rest himself)
//   POST (bearer) { op: "start" } → a paid order whose website is not made yet: the build starts on the server (once — a running one is
//                                   joined) and finishes by itself. Called by the thank-you page; safe to call again.
import { NextResponse } from "next/server";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { franchiseOf, notifyFranchise } from "@/lib/franchise-server";
import { notify } from "@/lib/notify";
import { grantAdvanced, readAdvancedMeta } from "@/lib/advanced-access";
import { rateLimited } from "@/lib/api-security";
import { currentJob } from "@/lib/card-jobs";
import { finishOrder, orderState } from "@/lib/site-order-server";
import { makePreviewLive } from "@/lib/site-preview-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json(await orderState(me.id));
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { op?: string; note?: string; go?: boolean };
  // "Not happy? Tell us" (owner, 14 Nov 2026): what the owner wants changed goes to Shubhora and to their franchise. The first is free;
  // after that the work is quoted (Customise). Kept on the card (site.changeAsks), so the team sees it on the account.
  if (b.op === "change") {
    const note = String(b.note ?? "").trim().slice(0, 600);
    if (note.length < 5) return NextResponse.json({ error: "Write in a line or two what you want changed." }, { status: 400 });
    if (rateLimited(`site-change:${me.id}`, 3, 24 * 60 * 60_000)) return NextResponse.json({ error: "Your request is already with our team. We will contact you." }, { status: 429 });
    const row = await myCard(me.id);
    if (!row?.data.site) return NextResponse.json({ error: "Your website is not made yet." }, { status: 400 });
    const site = row.data.site as NonNullable<typeof row.data.site> & { changeAsks?: { at: string; note: string }[] };
    const asks = [...(site.changeAsks ?? []), { at: new Date().toISOString(), note }].slice(-10);
    const w = await restAsService(`cards?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: { ...row.data, site: { ...site, changeAsks: asks } } }) });
    if (!w.ok) return NextResponse.json({ error: "Could not send it now. Please try again." }, { status: 500 });
    const free = asks.length === 1;
    const n = { title: free ? "Website change asked (free)" : "Website change asked (to be quoted)", body: `${row.data.company || row.data.name} · /${row.username}: ${note}`.slice(0, 300), ref: `site-change:${row.id}:${asks.length}` };
    const fr = await franchiseOf(me.id).catch(() => null);
    if (fr) await notifyFranchise(fr, n);
    const admins = (await restAsService<{ id: string }[]>("admin_users?franchise_id=is.null&active=is.true&select=id&limit=20")).data;
    await Promise.all((Array.isArray(admins) ? admins : []).map((a) => notify(a.id, "franchise_update", { ...n, path: "/admin/websites" }).catch(() => undefined)));
    return NextResponse.json({ ok: true, free, count: asks.length });
  }
  // "I want it now" (owner, 16 Dec 2026: the owner needs the website today and finishes what is left himself): a made website that
  // waits out its 24–48 hours goes live at once — the same as Super Admin → Websites → Live now, for the owner's own card only.
  // One paused by Shubhora stays paused.
  if (b.op === "live") {
    const row = await myCard(me.id);
    const site = row?.data.site as (Record<string, unknown> & { enabled?: boolean; readyAt?: string; advancedReadyAt?: string }) | undefined;
    if (!row || !site?.enabled) return NextResponse.json({ error: "Your website is not made yet." }, { status: 400 });
    const st = await orderState(me.id);
    if (st.paused) return NextResponse.json({ error: "Shubhora has put your website on hold. Please write to support." }, { status: 409 });
    if (!site.readyAt && !site.advancedReadyAt) return NextResponse.json({ ok: true, live: true });
    const next = { ...site, liveToldAt: new Date().toISOString() };
    delete next.readyAt; delete next.advancedReadyAt;
    const w = await restAsService(`cards?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: { ...row.data, site: next } }) });
    if (!w.ok) return NextResponse.json({ error: "Could not do it now. Please try again." }, { status: 500 });
    console.log("[site-order] owner made it live now", me.id, row.username);
    return NextResponse.json({ ok: true, live: true });
  }
  if (b.op !== "start") return NextResponse.json({ error: "unknown op" }, { status: 400 });
  const st = await orderState(me.id);
  const origin = `http://127.0.0.1:${process.env.PORT || 3001}`;
  // The website is made but a Premium order's design is missing: that step is started again (a running one is joined by the route).
  if (st.premiumPending && !rateLimited(`site-order-adv:${me.id}`, 3, 60 * 60_000)) {
    if (!(await readAdvancedMeta(me.id))?.paid) await grantAdvanced(me.id, "package").catch(() => false);
    const a = await fetch(`${origin}/api/card/advanced`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` }, body: JSON.stringify({ mode: "apply", quiet: true }) }).catch(() => null);
    if (!a || !a.ok) console.log("[site-order] premium design not started", me.id, a?.status);
    return NextResponse.json({ ok: true, ...st });
  }
  // The website is the template they confirmed: the AI writes better words for it now (no banners, no new design). Two tries a day.
  if (st.wordsPending && !rateLimited(`site-words:${me.id}`, 2, 24 * 60 * 60_000)) {
    const r = await fetch(`${origin}/api/card/build`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` }, body: JSON.stringify({ async: true, order: true, words: true, facts: {} }) }).catch(() => null);
    if (!r || !r.ok) console.log("[site-order] words not started", me.id, r?.status);
    return NextResponse.json({ ok: true, ...st, wordsPending: false });
  }
  if (st.stage !== "queued") return NextResponse.json({ ok: true, ...st });
  // A Fresh start the owner has not walked yet: never built from the old answers (lib/fresh-start.ts).
  if (st.review) return NextResponse.json({ ok: true, ...st });
  // Paid, and a free preview was made before (Part 5; e.g. a package set by hand, or the payment's own step failed): that website goes
  // live now instead of a second build.
  const pv = await makePreviewLive(me.id).catch(() => "failed");
  if (pv === "live" || pv === "had-site") return NextResponse.json({ ok: true, ...(await orderState(me.id)), finish: `preview-${pv}` });
  // After a Fresh start the website is made only by the review screen's own Make button (go: true), never by a page opening.
  if (st.fresh && b.go !== true) return NextResponse.json({ ok: true, ...st });
  // A build that just failed is not hammered: the next try waits ten minutes (and three starts an hour at most).
  const last = await currentJob(me.id).catch(() => null);
  if (last?.state === "failed" && last.endedAt && Date.now() - last.endedAt < 10 * 60_000) return NextResponse.json({ ok: true, ...st });
  // A build that FINISHED but was never saved as this order's website: the Make screen had started it and this route only joined it,
  // so its end told the phone instead of finishing the order — the order then sat "queued" with a made website nobody saved (first
  // rebuild after an Admin clear, 14 Dec 2026). Finished from that result now, not built (and paid for) a second time.
  if (last?.state === "done" && !last.claimed && (last.result as { card?: unknown } | undefined)?.card && last.endedAt && Date.now() - last.endedAt < 6 * 60 * 60_000) {
    const premiumNext = (body: object = { mode: "apply", quiet: true }) => fetch(`${origin}/api/card/advanced`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` }, body: JSON.stringify(body) }).then(() => undefined);
    const why = await finishOrder(last, premiumNext);
    return NextResponse.json({ ok: true, ...(await orderState(me.id)), finish: why });
  }
  if (rateLimited(`site-order:${me.id}`, 3, 60 * 60_000)) return NextResponse.json({ ok: true, ...st });
  const r = await fetch(`${origin}/api/card/build`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` }, body: JSON.stringify({ async: true, order: true, facts: {} }) }).catch(() => null);
  if (!r || !r.ok) console.log("[site-order] build not started", me.id, r?.status);
  return NextResponse.json({ ok: true, ...(await orderState(me.id)) });
}
