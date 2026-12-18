// Sales team (owner, 18 Dec 2026): Shubhora's own team and every franchise's team — telecallers and sales executives.
// This file is the shared, pure part (panel + server + tests): roles, the member's code and links, incentive maths, the funnel.
// The server part is src/lib/sales-team-server.ts; tables are in migration 0115.
//
// How a member WORKS (the choice, owner 18 Dec 2026): no second CRM was built. A team has one "sales CRM" — the member-app CRM
// (/poster/crm) of ONE Shubhora account, the team's CRM owner (a franchise: its own login's account; Shubhora: the Super Admin who
// adds the first member). A team member is a crm_agents row in that CRM (migration 0035), so a telecaller opens /poster/crm with
// their own Shubhora account and sees only the leads given to them; a manager sees every lead of that CRM.

export const SALES_ROLES = ["telecaller", "sales_executive", "manager"] as const;
export type SalesRole = (typeof SALES_ROLES)[number];
export const SALES_ROLE_LABEL: Record<SalesRole, string> = { telecaller: "Telecaller", sales_executive: "Sales executive", manager: "Manager" };
export const isSalesRole = (v: unknown): v is SalesRole => (SALES_ROLES as readonly string[]).includes(String(v));
/** What the member is inside the CRM: a manager sees every lead, the others only their own. */
export const crmRoleOf = (r: SalesRole): "agent" | "manager" => (r === "manager" ? "manager" : "agent");

/** "98765 43210" / "+91 9876543210" / "09876543210" → "9876543210"; "" when it is not an Indian mobile. */
export function tenDigits(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : "";
}
/** The mobile inside the app's login address for a mobile sign-up (p91XXXXXXXXXX@phone.…); "" for an e-mail login. */
export function mobileOfLogin(email: string | null | undefined): string {
  const m = /^p91([6-9]\d{9})@phone\./.exec(String(email ?? "").toLowerCase());
  return m ? m[1] : "";
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** The member's own short code (the s= of their sign-up link). `rand` is passed in so a test can fix it. */
export function newMemberCode(rand: () => number = Math.random): string {
  let c = "";
  for (let i = 0; i < 7; i += 1) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return c;
}
export const cleanMemberCode = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

/** The member's sign-up link: a customer who signs up with it joins the franchise (f=) and is counted as this member's sale (s=). */
export function memberSignupLink(site: string, franchiseCode: string | null, memberCode: string): string {
  const q = [franchiseCode ? `f=${encodeURIComponent(franchiseCode)}` : "", memberCode ? `s=${encodeURIComponent(memberCode)}` : ""].filter(Boolean).join("&");
  return `${site.replace(/\/$/, "")}/start${q ? `?${q}` : ""}`;
}
/** Where the member opens their work: the CRM, already switched to the team's workspace. */
export const memberCrmLink = (site: string, crmOwnerId: string) => `${site.replace(/\/$/, "")}/poster/crm?team=${crmOwnerId}`;

/** The words the franchise sends the new member himself (nothing is sent by the app). */
export function inviteText(o: { name: string; team: string; mobile: string; linked: boolean; site: string; crmOwnerId: string }): string {
  const s = o.site.replace(/\/$/, "");
  const first = o.name.trim().split(/\s+/)[0] || "Hello";
  return o.linked
    ? `${first}, you are now in the ${o.team} sales team on Shubhora.\nLog in with your mobile ${o.mobile} and open your leads here:\n${memberCrmLink(s, o.crmOwnerId)}`
    : `${first}, you are being added to the ${o.team} sales team on Shubhora.\n1. If you have no Shubhora account on ${o.mobile}, make a free one with THIS number: ${s}/signup\n2. Tell me when it is done — I will confirm your account.\n3. After that, open your leads here: ${memberCrmLink(s, o.crmOwnerId)}`;
}

/* ---------------- incentives (part 2) ---------------- */
// What the franchise pays its own member per sale — numbers only. No money moves in the app and Shubhora's commission ledger
// (franchise_ledger) is not touched.
export type IncentiveRule = { type: "flat" | "pct"; value: number };   // flat: paise per sale; pct: percent of the sale without GST
export type Incentives = Record<SalesRole, IncentiveRule>;
export const NO_INCENTIVE: IncentiveRule = { type: "flat", value: 0 };
export function cleanIncentives(v: unknown): Incentives {
  const src = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const one = (x: unknown): IncentiveRule => {
    const o = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
    const n = Number(o.value);
    if (!Number.isFinite(n) || n <= 0) return { ...NO_INCENTIVE };
    return o.type === "pct" ? { type: "pct", value: Math.min(100, Math.round(n * 100) / 100) } : { type: "flat", value: Math.min(10_000_000, Math.round(n)) };
  };
  return { telecaller: one(src.telecaller), sales_executive: one(src.sales_executive), manager: one(src.manager) };
}
/** The incentive for `count` sales worth `netPaise` (without GST) under a rule, in paise. */
export function incentiveFor(rule: IncentiveRule, count: number, netPaise: number): number {
  if (!rule || rule.value <= 0) return 0;
  return rule.type === "pct" ? Math.round((netPaise * rule.value) / 100) : Math.round(rule.value * count);
}

/** One paid payment counted for a member. `ref` is the payment id: the same payment seen in two tables is counted once. */
export type SaleLine = { memberId: string; ref: string; netPaise: number; at: string; userId?: string };
export type MemberSales = { count: number; netPaise: number };
export function salesByMember(lines: SaleLine[]): Map<string, MemberSales> {
  const seen = new Set<string>(), out = new Map<string, MemberSales>();
  for (const l of lines) {
    if (!l.memberId) continue;
    const key = l.ref ? l.ref : `${l.memberId}:${l.at}:${l.netPaise}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const m = out.get(l.memberId) ?? { count: 0, netPaise: 0 };
    m.count += 1; m.netPaise += Math.max(0, Math.round(l.netPaise) || 0);
    out.set(l.memberId, m);
  }
  return out;
}

/** "2026-12" → the month's first moment and the next month's, India time, as ISO strings. A bad value → the month of `now`. */
export function monthBounds(ym: string | null | undefined, now: Date = new Date()): { ym: string; start: string; end: string } {
  let y: number, m: number;
  const hit = /^(\d{4})-(\d{2})$/.exec(String(ym ?? ""));
  if (hit && Number(hit[2]) >= 1 && Number(hit[2]) <= 12) { y = Number(hit[1]); m = Number(hit[2]); }
  else { const ist = new Date(now.getTime() + 330 * 60000); y = ist.getUTCFullYear(); m = ist.getUTCMonth() + 1; }
  const at = (yy: number, mm: number) => new Date(Date.UTC(yy, mm - 1, 1) - 330 * 60000).toISOString();
  return { ym: `${y}-${String(m).padStart(2, "0")}`, start: at(y, m), end: m === 12 ? at(y + 1, 1) : at(y, m + 1) };
}

/* ---------------- funnel (part 3) ---------------- */
export const FUNNEL_STEPS = ["leads", "called", "visit_fixed", "visit_done", "paid"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];
export const FUNNEL_LABEL: Record<FunnelStep, string> = { leads: "Leads", called: "Called", visit_fixed: "Visit fixed", visit_done: "Visit done", paid: "Paid" };
export type Funnel = Record<FunnelStep, number>;
export const emptyFunnel = (): Funnel => ({ leads: 0, called: 0, visit_fixed: 0, visit_done: 0, paid: 0 });
/** Which leads passed through the visit stages, read from their stage-change lines (lead_events kind "status", text
 *  "Stage → visit fixed" / "Stage → visit done" — written by every screen that changes a stage). Done implies fixed. */
export function visitMarks(events: { lead_id: string | null; text: string }[]): { fixed: Set<string>; done: Set<string> } {
  const fixed = new Set<string>(), done = new Set<string>();
  for (const e of events) {
    if (!e.lead_id) continue;
    const t = String(e.text ?? "").toLowerCase().replace(/_/g, " ");
    if (!t.startsWith("stage")) continue;
    if (t.includes("visit done")) { done.add(e.lead_id); fixed.add(e.lead_id); }
    else if (t.includes("visit fixed")) fixed.add(e.lead_id);
  }
  return { fixed, done };
}
/** How far a lead has come ("reached at least"): a paid lead also counts as called. A visit is counted when the lead is in a
 *  visit stage now or passed through one (visitFixed / visitDone from visitMarks), so a lead that went visit fixed → visit done →
 *  won counts once in each, and a sale closed on the phone does not invent a visit. */
export function funnelOf(leads: { status: string; called?: boolean; visitFixed?: boolean; visitDone?: boolean }[]): Funnel {
  const f = emptyFunnel();
  for (const l of leads) {
    const s = l.status === "won" ? "converted" : l.status;
    f.leads += 1;
    const paid = s === "converted";
    const done = s === "visit_done" || !!l.visitDone;
    const fixed = done || s === "visit_fixed" || !!l.visitFixed;
    const called = paid || fixed || !!l.called || (s !== "new" && s !== "");
    if (called) f.called += 1;
    if (fixed) f.visit_fixed += 1;
    if (done) f.visit_done += 1;
    if (paid) f.paid += 1;
  }
  return f;
}
/** today | week (last 7 days) | month (this calendar month), India time → the first moment as ISO. */
export function rangeStart(range: string, now: Date = new Date()): { range: "today" | "week" | "month"; since: string } {
  const ist = new Date(now.getTime() + 330 * 60000);
  const dayStart = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 330 * 60000;
  if (range === "week") return { range: "week", since: new Date(dayStart - 6 * 86400000).toISOString() };
  if (range === "month") return { range: "month", since: monthBounds(null, now).start };
  return { range: "today", since: new Date(dayStart).toISOString() };
}
