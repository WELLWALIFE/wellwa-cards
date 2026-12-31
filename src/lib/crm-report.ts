// The team's part of the month report: for each person of the team, the new customers given to them and the bills they made in
// these days. Pure, tested in crm-report.test.mjs; read by lib/report-server.ts.

export type StaffLine = { name: string; /** new customers of these days that are given to this person */ leads: number; /** bills this person made in these days */ bills: number };

export function staffLines(team: { agent_user_id: string | null; name?: string | null; phone?: string | null }[], leads: { assigned_to?: string | null }[], bills: { created_by?: string | null }[], max = 12): StaffLine[] {
  const tally = (ids: (string | null | undefined)[]) => { const m = new Map<string, number>(); for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1); return m; };
  const L = tally(leads.map((l) => l.assigned_to)), B = tally(bills.map((b) => b.created_by)), seen = new Set<string>();
  const out: StaffLine[] = [];
  for (const t of team) {
    const id = t.agent_user_id; if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ name: String(t.name || t.phone || "").trim().slice(0, 40) || "Team", leads: L.get(id) ?? 0, bills: B.get(id) ?? 0 });
  }
  return out.sort((a, b) => b.leads + b.bills - (a.leads + a.bills)).slice(0, max);
}

/** One line for the report sent on WhatsApp: "Ravi 5 leads, 3 bills · Sita 2 leads, 0 bills". "" = no team. */
export function staffText(staff: StaffLine[] | undefined, hi: boolean, max = 5): string {
  return (staff ?? []).slice(0, max).map((s) => (hi ? `${s.name}: ${s.leads} leads, ${s.bills} बिल` : `${s.name}: ${s.leads} leads, ${s.bills} bills`)).join(" · ");
}
