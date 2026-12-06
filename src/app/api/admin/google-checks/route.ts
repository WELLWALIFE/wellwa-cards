// Super Admin → Google checks (owner, 25 Nov 2026: "admin me lead ka option kaha hai?"): every free Google check that was run, and
// every lead it brought (the visitor's number) with the card that got it. Read only.
// The funnel (owner, 26 Nov 2026: "hamara maksad hai wo hamare saath jude"): checks → leads → joined (an account with the lead's
// mobile) → paying (a plan running now), for the last 30 days and per partner card. Joined is matched by mobile number only.
import { NextResponse } from "next/server";
import { adminAllowed } from "@/lib/admin-guard";
import { restAsService } from "@/lib/poster-server";
import { getAdminSupabase } from "@/lib/supabase/admin";

type Check = { created_at: string; name: string; city: string; score: number; phone: string | null; query: string | null; user_id: string | null; checker?: { name?: string; tester?: boolean } | null };
/** One team member (owner, 6 Dec 2026: "kisne kitni baar test kiya, taaki hum team ko dekh paayein"): checks they ran for customers
 *  (the "checking for a customer" tick, counted by their number) and reports they sent to customers ("Sent by:" in the lead). */
type Tester = { name: string; phone: string; today: number; week: number; month: number; sent: number; last: string; account: boolean };
const dayIST = (d: string | number) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
type Lead = { created_at: string; name: string; phone: string; message: string; card_id: string };
type Prof = { id: string; plan: string | null; plan_expires_at: string | null; saas_expires_at: string | null; poster_plan_expires_at: string | null };
const last10 = (v: string | null | undefined) => String(v ?? "").replace(/\D/g, "").slice(-10);
const live = (d: string | null) => !!d && new Date(d).getTime() > Date.now();

export async function GET(request: Request) {
  if (!(await adminAllowed(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const list = <T,>(x: unknown) => (Array.isArray(x) ? (x as T[]) : []);
  // The Monday check of connected businesses (lib/google-health) is kept in the same table: not a visitor's check.
  const checks = list<Check>((await restAsService<Check[]>("google_checks?query=neq.weekly%20health&select=created_at,name,city,score,phone,query,user_id,checker:report-%3Echecker&order=created_at.desc&limit=3000")).data);
  const leads = list<Lead>((await restAsService<Lead[]>("leads?src=eq.google-check&select=created_at,name,phone,message,card_id&order=created_at.desc&limit=500")).data);
  const ids = [...new Set(leads.map((l) => l.card_id).filter(Boolean))];
  const cards = ids.length ? list<{ id: string; username: string }>((await restAsService<{ id: string; username: string }[]>(`cards?id=in.(${ids.join(",")})&select=id,username`)).data) : [];
  const nameOf = new Map(cards.map((c) => [c.id, c.username]));

  // Accounts by mobile: the sign-in phone (or the phone-login address) and the poster profile's number.
  const byPhone = new Map<string, string>();
  const admin = getAdminSupabase();
  if (admin) {
    for (let page = 1; page <= 10; page++) {
      const { data } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      const users = data?.users ?? [];
      for (const u of users) { const m = last10(u.phone) || (/^p?\d{10,13}@phone\./.test(u.email ?? "") ? last10(u.email) : ""); if (m.length === 10) byPhone.set(m, u.id); }
      if (users.length < 1000) break;
    }
  }
  for (const pp of list<{ user_id: string; phone: string | null }>((await restAsService("poster_profiles?select=user_id,phone&limit=10000")).data)) {
    const m = last10(pp.phone); if (m.length === 10 && !byPhone.has(m)) byPhone.set(m, pp.user_id);
  }
  const joinedIds = [...new Set(leads.map((l) => byPhone.get(last10(l.phone))).filter((x): x is string => !!x))];
  const profs = joinedIds.length ? list<Prof>((await restAsService(`profiles?id=in.(${joinedIds.join(",")})&select=id,plan,plan_expires_at,saas_expires_at,poster_plan_expires_at`)).data) : [];
  const paying = new Set(profs.filter((p) => (["pro", "team"].includes(p.plan ?? "") && (!p.plan_expires_at || live(p.plan_expires_at))) || live(p.saas_expires_at) || live(p.poster_plan_expires_at)).map((p) => p.id));

  const rows = leads.map((l) => { const uid = byPhone.get(last10(l.phone)); return { ...l, card: nameOf.get(l.card_id) ?? "", stage: uid ? (paying.has(uid) ? "paying" : "joined") : "lead" }; });
  const since = Date.now() - 30 * 86_400_000;
  const recent = rows.filter((l) => new Date(l.created_at).getTime() >= since);
  const funnel = {
    checks: checks.filter((c) => new Date(c.created_at).getTime() >= since).length,
    leads: recent.length,
    joined: recent.filter((l) => l.stage !== "lead").length,
    paying: recent.filter((l) => l.stage === "paying").length,
  };
  const per = new Map<string, { card: string; leads: number; joined: number; paying: number }>();
  for (const l of recent) { const k = l.card || "—"; const x = per.get(k) ?? { card: k, leads: 0, joined: 0, paying: 0 }; x.leads++; if (l.stage !== "lead") x.joined++; if (l.stage === "paying") x.paying++; per.set(k, x); }
  // The team: checks run for a customer, per number (today in India time, 7 and 30 days), and reports sent from each.
  const team = new Map<string, Tester>();
  const today = dayIST(Date.now()), week = Date.now() - 7 * 86_400_000;
  const member = (phone: string, name: string) => { const k = last10(phone); if (k.length !== 10) return null; const t = team.get(k) ?? { name: name || "—", phone: k, today: 0, week: 0, month: 0, sent: 0, last: "", account: false }; team.set(k, t); return t; };
  for (const c of checks) {
    if (!c.checker?.tester) continue;
    const t = member(c.phone ?? "", c.checker.name ?? ""); if (!t) continue;
    const at = new Date(c.created_at).getTime();
    if (at < since) continue;
    t.month++; if (at >= week) t.week++; if (dayIST(c.created_at) === today) t.today++;
    if (!t.last || c.created_at > t.last) t.last = c.created_at;
    if (c.user_id) t.account = true;
  }
  for (const l of leads) {
    const m = /^Sent by: (.*) · ([\d+]+)$/m.exec(l.message ?? ""); if (!m || new Date(l.created_at).getTime() < since) continue;
    const t = member(m[2], m[1] === "—" ? "" : m[1]); if (t) t.sent++;
  }
  const byTester = [...team.values()].sort((a, b) => b.today - a.today || b.week - a.week || b.month - a.month);
  return NextResponse.json({ checks: checks.slice(0, 200), leads: rows.slice(0, 200), funnel, byCard: [...per.values()].sort((a, b) => b.leads - a.leads), byTester });
}
