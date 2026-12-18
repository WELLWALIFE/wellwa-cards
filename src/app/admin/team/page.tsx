"use client";
// Admin v2 → My team (owner, 18 Dec 2026): a franchise's own telecallers / sales executives; the Super Admin's page shows
// Shubhora's own team and, with the filter, any franchise's team (read-only); a parent franchise sees its sub-franchises' teams
// (read-only). A member works in the team's sales CRM (/poster/crm) with their own Shubhora account — see src/lib/sales-team.ts.
// The API (/api/admin/v2/team) decides what this login may see and change.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Check, Clock, Link2, Pencil, Plus, RefreshCw, Trash2, UserCheck, UserX, Users } from "lucide-react";
import { adminApi, fmtDate } from "@/lib/admin-client";
import { Badge, Btn, Card, CopyBtn, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Stat, Table, Tabs, inputCls, money, td, toast, useConfirm } from "@/components/admin/ui";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_TEAM } from "@/lib/help-texts";
import { FUNNEL_LABEL, FUNNEL_STEPS, SALES_ROLES, SALES_ROLE_LABEL, tenDigits, type Funnel, type Incentives, type SalesRole } from "@/lib/sales-team";

type Fr = { id: string; code: string; name: string };
type Member = {
  id: string; name: string; phone: string; role: SalesRole; role_label: string; code: string; active: boolean; linked: boolean; user_id: string | null;
  /** An account seen on the member's mobile that is not confirmed yet (no access until Confirm). */
  found: { name: string; created_at: string } | null;
  created_at: string; linked_at: string | null; signup_link: string; crm_link: string; invite: string; leads: { all: number; open: number }; sales: number; sales_paise: number;
};
type Line = { id: string; name: string; role: SalesRole; active: boolean; removed: boolean; sales: number; netPaise: number; incentivePaise: number };
type Team = {
  setup: boolean; notice?: string; write: boolean; franchise: Fr | null; own: Fr | null; franchises: Fr[]; month: string;
  crm_owner: { id: string; name: string } | null; incentives: Incentives; members: Member[]; statement: Line[];
};
type FunnelData = { setup: boolean; range: string; rows: { id: string; name: string; role: SalesRole | null; funnel: Funnel }[]; total: Funnel };
type Tab = "members" | "money" | "funnel";

const monthLabel = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); };
const shiftMonth = (ym: string, by: number) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, (m || 1) - 1 + by, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };

export default function TeamPage() {
  const [fr, setFr] = useState("");               // "" = the login's own team (a franchise's own, or Shubhora's)
  const [month, setMonth] = useState("");
  const [tab, setTab] = useState<Tab>("members");
  const [data, setData] = useState<Team | null>(null);
  const [err, setErr] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [edit, setEdit] = useState<Member | null>(null);
  const [made, setMade] = useState<Member | null>(null);
  const [busy, setBusy] = useState("");
  const [confirm, dialog] = useConfirm();
  const qs = `${fr ? `franchise=${fr}&` : ""}${month ? `month=${month}` : ""}`;

  const load = useCallback(async () => {
    const r = await adminApi<Team>(`/api/admin/v2/team?${qs}`);
    if (r.ok) { setData(r.data); setErr(""); } else { setData(null); setErr(r.data.error || "Could not load."); }
  }, [qs]);
  useEffect(() => { void load(); }, [load]);

  async function act(m: Member, json: Record<string, unknown>, done: (d: { freed?: number; state?: string }) => string) {
    setBusy(m.id);
    const r = await adminApi<{ freed?: number; state?: string }>("/api/admin/v2/team", { method: "PATCH", json: { id: m.id, ...json } });
    setBusy("");
    if (r.ok) { toast(done(r.data)); void load(); } else toast(r.data.error || "Could not save.", "err");
  }
  // Confirm (owner's review, 18 Dec 2026): sign-up has no OTP, so an account on the member's mobile is only shown. The franchise
  // looks at whose account it is and confirms — only then the member gets into the CRM.
  async function confirmAccount(m: Member) {
    if (!m.found) return;
    if (!(await confirm({ title: `Is this ${m.name}'s account?`, body: <>Mobile <b>{m.phone}</b> has the Shubhora account <b>{m.found.name}</b>{m.found.created_at ? <>, made {fmtDate(m.found.created_at)}</> : null}. Confirm only if {m.name} made it — after this the account sees {m.role === "manager" ? "every lead of the team" : "the leads you give it"}.</>, ok: "Yes, confirm" }))) return;
    await act(m, { op: "confirm" }, () => `${m.name} is in the team — they can open their leads now.`);
  }
  async function turnOff(m: Member) {
    if (!(await confirm({ title: `Switch ${m.name} off?`, body: `${m.name} stops seeing the team's leads. ${m.leads.open ? `${m.leads.open} open lead${m.leads.open === 1 ? "" : "s"} go back to "unassigned".` : ""} You can switch them on again.`, ok: "Switch off" }))) return;
    await act(m, { active: false }, (d) => (d.freed ? `Switched off. ${d.freed} leads are unassigned now.` : "Switched off."));
  }
  async function remove(m: Member) {
    if (!(await confirm({ title: `Remove ${m.name} from the team?`, body: `${m.leads.open ? `${m.leads.open} open lead${m.leads.open === 1 ? "" : "s"} go back to "unassigned". ` : ""}Their old sales stay in the statements.`, danger: true, ok: "Remove" }))) return;
    setBusy(m.id);
    const r = await adminApi<{ freed?: number }>(`/api/admin/v2/team?id=${m.id}`, { method: "DELETE" });
    setBusy("");
    if (r.ok) { toast(r.data.freed ? `Removed. ${r.data.freed} leads are unassigned now.` : "Removed."); void load(); } else toast(r.data.error || "Could not remove.", "err");
  }

  const write = !!data?.write && data.setup;
  const teamName = data?.franchise ? `${data.franchise.code} · ${data.franchise.name}` : "Shubhora";
  const members = data?.members ?? [];
  const waiting = members.filter((m) => !m.linked).length;
  const toConfirm = members.filter((m) => !m.linked && m.found && m.active).length;
  return (
    <div className="space-y-5">
      {dialog}
      <PageHeader title={<>My team<HelpTip e={HELP_TEAM.page} both /></>} sub="Telecallers and sales executives. Each one logs in with their own mobile and sees only their own leads."
        actions={write ? <Btn variant="primary" icon={Plus} onClick={() => setAddOpen(true)}>Add member</Btn> : undefined} />
      {data && data.franchises.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Team of</span>
          <select className={`${inputCls} w-auto min-w-56`} value={fr} onChange={(e) => { setData(null); setFr(e.target.value); }}>
            <option value="">{data.own ? `${data.own.code} · ${data.own.name} (mine)` : "Shubhora (direct team)"}</option>
            {data.franchises.filter((f) => f.id !== data.own?.id).map((f) => <option key={f.id} value={f.id}>{f.code} · {f.name}</option>)}
          </select>
          {fr && <span className="inline-flex items-center"><Badge tone="warn">Read-only</Badge><HelpTip e={HELP_TEAM.readOnly} both /></span>}
        </div>
      )}
      {err && <ErrorBox>{err}</ErrorBox>}
      {!data && !err && <Spinner />}
      {data && !data.setup && <ErrorBox>{data.notice || "Run migration 0115 in Supabase first (Sales team needs it)."}</ErrorBox>}
      {data && data.setup && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Members" value={members.filter((m) => m.active).length} hint={toConfirm ? `${toConfirm} to confirm` : waiting ? `${waiting} waiting for their account` : "all linked"} icon={Users} />
            <Stat label="Open leads with the team" value={members.reduce((s, m) => s + m.leads.open, 0)} icon={Clock} tone="warn" />
            <Stat label={`Sales · ${monthLabel(data.month)}`} value={members.reduce((s, m) => s + m.sales, 0)} icon={Check} tone="good" />
            <Stat label="Sales amount (without GST)" value={money(data.statement.reduce((s, m) => s + m.netPaise, 0))} icon={BarChart3} tone="violet" />
          </div>
          <CrmOwnerNote data={data} teamName={teamName} />
          <Tabs tabs={[{ key: "members", label: "Members", count: members.length }, { key: "money", label: "Sales & incentive" }, { key: "funnel", label: "Funnel" }]} value={tab} onChange={setTab} />

          {tab === "members" && (members.length === 0
            ? <Empty icon={Users} title="No team member yet" sub={write ? "Add a telecaller or a sales executive with their name and mobile." : "This team has no member."} action={write ? <Btn variant="primary" icon={Plus} onClick={() => setAddOpen(true)}>Add member</Btn> : undefined} />
            : (
              <Card pad={false}>
                <Table head={["Member", "Role", "Account", "Leads (open / all)", `Sales · ${monthLabel(data.month)}`, ""]} minW={860}>
                  {members.map((m) => (
                    <tr key={m.id} className={`hover:bg-surface2/50 ${m.active ? "" : "opacity-60"}`}>
                      <td className={td}><span className="font-semibold">{m.name}</span><span className="block text-xs tabular-nums text-muted">{m.phone}</span></td>
                      <td className={td}><Badge tone={m.role === "manager" ? "violet" : m.role === "sales_executive" ? "brand" : "neutral"}>{m.role_label}</Badge>{!m.active && <span className="ml-1"><Badge tone="warn">Off</Badge></span>}</td>
                      <td className={td}>
                        {m.linked ? <><Badge tone="good" dot>Linked</Badge>{m.user_id && <Link href={`/admin/users/${m.user_id}`} className="ml-2 text-xs text-muted hover:text-brand-ink">open</Link>}<span className="block text-[11px] text-faint">{fmtDate(m.linked_at)}</span></>
                          : m.found ? <>
                            <Badge tone="brand" dot>Account found</Badge><HelpTip e={HELP_TEAM.confirm} both />
                            <span className="block text-xs text-ink"><b>{m.found.name}</b>{m.found.created_at && <span className="text-muted"> · made {fmtDate(m.found.created_at)}</span>}</span>
                            {write && m.active && <Btn size="sm" variant="primary" className="mt-1" loading={busy === m.id} onClick={() => confirmAccount(m)}>Confirm</Btn>}
                          </>
                          : <><Badge tone="warn" dot>Waiting for sign-up</Badge>{write && m.active && <button type="button" disabled={busy === m.id} onClick={() => act(m, { op: "recheck" }, (d) => (d.state === "found" ? "Account found — check the name and press Confirm." : d.state === "owner" ? "That mobile is the team's own CRM account." : "No account on that mobile yet."))} className="ml-2 inline-flex items-center gap-1 text-xs text-muted hover:text-brand-ink"><RefreshCw className="h-3 w-3" />Check again</button>}</>}
                      </td>
                      <td className={`${td} tabular-nums`}>{m.leads.open} / {m.leads.all}</td>
                      <td className={`${td} tabular-nums`}><b>{m.sales}</b>{m.sales > 0 && <span className="ml-2 text-xs text-muted">{money(m.sales_paise)}</span>}</td>
                      <td className={`${td} text-right`}>
                        <span className="inline-flex items-center gap-1">
                          {m.invite && <CopyBtn text={m.invite} label="Invite" />}
                          <CopyBtn text={m.signup_link} label="Sale link" />
                          {write && <>
                            <button type="button" onClick={() => setEdit(m)} className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-ink" title="Change name / role"><Pencil className="h-4 w-4" /></button>
                            {m.active
                              ? <button type="button" disabled={busy === m.id} onClick={() => turnOff(m)} className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-ink" title="Switch off"><UserX className="h-4 w-4" /></button>
                              : <button type="button" disabled={busy === m.id} onClick={() => act(m, { active: true }, () => "Switched on.")} className="rounded-lg p-1.5 text-muted hover:bg-surface2 hover:text-ink" title="Switch on"><UserCheck className="h-4 w-4" /></button>}
                            <button type="button" disabled={busy === m.id} onClick={() => remove(m)} className="rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger" title="Remove"><Trash2 className="h-4 w-4" /></button>
                          </>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </Table>
                <p className="border-t border-border px-4 py-2.5 text-xs text-muted"><HelpTip e={HELP_TEAM.links} className="ml-0 mr-1.5" both /><HelpTip e={HELP_TEAM.offRemove} className="ml-0 mr-1.5" both /><b>Invite</b> copies the words to send the member on WhatsApp yourself. <b>Sale link</b> is the member&apos;s own sign-up link — a customer who signs up with it is counted as that member&apos;s sale.</p>
              </Card>
            ))}

          {tab === "money" && <MoneyTab data={data} write={write} fr={fr} month={data.month} setMonth={(m) => { setData(null); setMonth(m); }} onSaved={load} />}
          {tab === "funnel" && <FunnelTab fr={fr} />}
        </>
      )}
      <AddMember open={addOpen} fr={fr} onClose={() => setAddOpen(false)} onMade={(m) => { setAddOpen(false); setMade(m); void load(); }} />
      <EditMember member={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); }} />
      <Modal open={!!made} title={made?.found ? `${made.name} is added — confirm their account` : `${made?.name ?? ""} is added — waiting for their account`} onClose={() => setMade(null)}
        footer={<>{made && <CopyBtn text={made.invite} label="Copy the message" size="md" />}<Btn variant="primary" onClick={() => setMade(null)}>Done</Btn></>}>
        {made && (
          <div className="space-y-3 text-sm">
            <p className="text-muted">{made.found ? <>The mobile {made.phone} already has the Shubhora account <b className="text-ink">{made.found.name}</b>{made.found.created_at ? `, made ${fmtDate(made.found.created_at)}` : ""}. If that is {made.name}, press <b className="text-ink">Confirm</b> on their row — until then they see nothing.</> : `No Shubhora account on ${made.phone} yet. When they sign up with this number, their row shows "Account found" and you press Confirm — until then they see nothing.`} Send this to {made.name} yourself:</p>
            <pre className="whitespace-pre-wrap rounded-xl border border-border bg-surface2 p-3 text-xs text-ink">{made.invite}</pre>
            <p className="text-xs text-muted">Then give them leads in the sales CRM (Customers → select → Assign, or switch on round-robin in its Settings).</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Whose CRM the team works in — and what to do when there is no account for it yet. */
function CrmOwnerNote({ data, teamName }: { data: Team; teamName: string }) {
  if (!data.crm_owner) return <ErrorBox>{data.franchise ? `${teamName} has no panel login yet, so there is no account whose CRM the team can work in. Create the franchise's login first (Franchises → the franchise → Logins).` : "Log in with your own account (not the emergency password) to start Shubhora's team."}</ErrorBox>;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
      <Link2 className="h-4 w-4 text-muted" />
      <span>Sales CRM: the app account <b>{data.crm_owner.name}</b>.<HelpTip e={HELP_TEAM.crm} both /></span>
      <span className="text-muted">Log in to the app with that account → CRM to add leads and give them to the team. Each member sees only their own.</span>
      {data.write && <a href="/poster/crm" target="_blank" rel="noreferrer" className="font-semibold text-brand-ink hover:underline">Open the CRM</a>}
    </div>
  );
}

function AddMember({ open, fr, onClose, onMade }: { open: boolean; fr: string; onClose: () => void; onMade: (m: Member) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<SalesRole>("telecaller");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    if (!name.trim()) { setErr("Type the member's name."); return; }
    if (!tenDigits(phone)) { setErr("Type a 10-digit mobile number."); return; }
    setSaving(true); setErr("");
    const r = await adminApi<{ member: Member }>("/api/admin/v2/team", { json: { franchise: fr || undefined, name, phone, role } });
    setSaving(false);
    if (!r.ok) { setErr(r.data.error || "Could not add."); return; }
    setName(""); setPhone(""); setRole("telecaller");
    onMade({ ...r.data.member, leads: { all: 0, open: 0 }, sales: 0, sales_paise: 0 });
  }
  return (
    <Modal open={open} title={<>Add a team member<HelpTip e={HELP_TEAM.add} both /></>} sub="They log in with their own mobile. You confirm their account before they see any lead. No password is made here and no message is sent by the app." onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" loading={saving} onClick={save}>Add</Btn></>}>
      <div className="space-y-3">
        <Field label="Name"><input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
        <Field label="Mobile" hint="The number they use (or will use) to log in to Shubhora."><input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" maxLength={14} placeholder="98765 43210" /></Field>
        <Field label={<>Role<HelpTip e={HELP_TEAM.roles} both /></>} hint={role === "manager" ? "A manager sees every lead of the team's CRM." : "Sees only the leads given to them."}>
          <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as SalesRole)}>{SALES_ROLES.map((r) => <option key={r} value={r}>{SALES_ROLE_LABEL[r]}</option>)}</select>
        </Field>
        {err && <ErrorBox>{err}</ErrorBox>}
      </div>
    </Modal>
  );
}

function EditMember({ member, onClose, onSaved }: { member: Member | null; onClose: () => void; onSaved: () => void }) {
  return <Modal open={!!member} title="Change name / role" onClose={onClose}>{member && <EditForm key={member.id} member={member} onClose={onClose} onSaved={onSaved} />}</Modal>;
}
function EditForm({ member, onClose, onSaved }: { member: Member; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(member.name);
  const [role, setRole] = useState<SalesRole>(member.role);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    const r = await adminApi("/api/admin/v2/team", { method: "PATCH", json: { id: member.id, name, role } });
    setSaving(false);
    if (r.ok) { toast("Saved."); onSaved(); } else toast(r.data.error || "Could not save.", "err");
  }
  return (
    <div className="space-y-3">
      <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
      <Field label="Role"><select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as SalesRole)}>{SALES_ROLES.map((r) => <option key={r} value={r}>{SALES_ROLE_LABEL[r]}</option>)}</select></Field>
      <p className="text-xs text-muted">Mobile {member.phone} cannot be changed — remove and add again for a new number.</p>
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" loading={saving} onClick={save}>Save</Btn></div>
    </div>
  );
}

/** Part 2: the month's sales per member and the incentive the team's own rule gives. Numbers only — no money moves here. */
function MoneyTab({ data, write, fr, month, setMonth, onSaved }: { data: Team; write: boolean; fr: string; month: string; setMonth: (m: string) => void; onSaved: () => void }) {
  const [inc, setInc] = useState<Incentives>(data.incentives);
  const [saving, setSaving] = useState(false);
  const set = (r: SalesRole, patch: Partial<Incentives[SalesRole]>) => setInc((v) => ({ ...v, [r]: { ...v[r], ...patch } }));
  async function save() {
    setSaving(true);
    const r = await adminApi("/api/admin/v2/team", { method: "PATCH", json: { franchise: fr || undefined, incentives: inc } });
    setSaving(false);
    if (r.ok) { toast("Saved."); onSaved(); } else toast(r.data.error || "Could not save.", "err");
  }
  const total = data.statement.reduce((s, l) => ({ sales: s.sales + l.sales, net: s.net + l.netPaise, inc: s.inc + l.incentivePaise }), { sales: 0, net: 0, inc: 0 });
  return (
    <div className="space-y-4">
      <Card title={<>Incentive per sale<HelpTip e={HELP_TEAM.incentive} both /></>} sub="What you pay your own team member for a sale. It only makes the statement below — Shubhora pays nothing from it and your commission does not change.">
        <div className="grid gap-3 sm:grid-cols-3">
          {SALES_ROLES.map((r) => (
            <Field key={r} label={SALES_ROLE_LABEL[r]}>
              <div className="flex gap-2">
                <select disabled={!write} className={`${inputCls} w-28`} value={inc[r].type} onChange={(e) => set(r, { type: e.target.value === "pct" ? "pct" : "flat", value: 0 })}><option value="flat">₹ flat</option><option value="pct">% of sale</option></select>
                <input disabled={!write} className={inputCls} inputMode="decimal" value={inc[r].value ? (inc[r].type === "pct" ? inc[r].value : inc[r].value / 100) : ""} placeholder="0"
                  onChange={(e) => { const n = Number(e.target.value.replace(/[^\d.]/g, "")); set(r, { value: Number.isFinite(n) ? (inc[r].type === "pct" ? Math.min(100, n) : Math.round(n * 100)) : 0 }); }} />
              </div>
            </Field>
          ))}
        </div>
        {write && <div className="mt-3 flex justify-end"><Btn variant="primary" loading={saving} onClick={save}>Save</Btn></div>}
      </Card>
      <Card pad={false} title={<>Statement · {monthLabel(month)}<HelpTip e={HELP_TEAM.statement} both /></>} sub="A sale = a paid payment of a customer the member signed up (their Sale link), or a payment link made in the member's name. Amounts are without GST."
        actions={<span className="inline-flex gap-1"><Btn size="sm" onClick={() => setMonth(shiftMonth(month, -1))}>← Earlier</Btn><Btn size="sm" onClick={() => setMonth(shiftMonth(month, 1))}>Later →</Btn></span>}>
        {data.statement.length === 0 ? <div className="px-4 pb-4"><Empty title="No member" /></div> : (
          <Table head={["Member", "Role", "Sales", "Amount", "Incentive"]} minW={620}>
            {data.statement.map((l) => (
              <tr key={l.id} className="hover:bg-surface2/50">
                <td className={td}><span className="font-semibold">{l.name}</span>{l.removed && <span className="ml-2"><Badge>removed</Badge></span>}</td>
                <td className={`${td} text-muted`}>{SALES_ROLE_LABEL[l.role]}</td>
                <td className={`${td} tabular-nums`}>{l.sales}</td>
                <td className={`${td} tabular-nums`}>{money(l.netPaise)}</td>
                <td className={`${td} font-semibold tabular-nums`}>{money(l.incentivePaise)}</td>
              </tr>
            ))}
            <tr className="bg-surface2/60 font-semibold"><td className={td}>Total</td><td className={td} /><td className={`${td} tabular-nums`}>{total.sales}</td><td className={`${td} tabular-nums`}>{money(total.net)}</td><td className={`${td} tabular-nums`}>{money(total.inc)}</td></tr>
          </Table>
        )}
      </Card>
    </div>
  );
}

/** Part 3: leads → called → visit fixed → visit done → paid, per member. */
function FunnelTab({ fr }: { fr: string }) {
  const [range, setRange] = useState<"today" | "week" | "month">("today");
  const [d, setD] = useState<FunnelData | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await adminApi<FunnelData>(`/api/admin/v2/team/funnel?range=${range}${fr ? `&franchise=${fr}` : ""}`);
    if (r.ok) { setD(r.data); setErr(""); } else setErr(r.data.error || "Could not load.");
  }, [range, fr]);
  useEffect(() => { void load(); }, [load]);
  const pick = (k: "today" | "week" | "month") => { setD(null); setRange(k); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(["today", "week", "month"] as const).map((k) => <Btn key={k} size="sm" variant={range === k ? "primary" : "secondary"} onClick={() => pick(k)}>{k === "today" ? "Today" : k === "week" ? "7 days" : "This month"}</Btn>)}
        <span className="text-xs text-muted">Leads that came into the sales CRM in this period, and how far each has gone.<HelpTip e={HELP_TEAM.funnel} both /></span>
      </div>
      {err && <ErrorBox>{err}</ErrorBox>}
      {!d && !err ? <Spinner /> : d && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{FUNNEL_STEPS.map((s) => <Stat key={s} label={FUNNEL_LABEL[s]} value={d.total[s]} hint={s !== "leads" && d.total.leads ? `${Math.round((d.total[s] / d.total.leads) * 100)}% of leads` : undefined} tone={s === "paid" ? "good" : "brand"} />)}</div>
          {d.rows.length === 0 ? <Empty icon={BarChart3} title="No lead in this period" /> : (
            <Card pad={false}>
              <Table head={["Member", ...FUNNEL_STEPS.map((s) => FUNNEL_LABEL[s])]} minW={640}>
                {d.rows.map((r) => (
                  <tr key={r.id || "rest"} className="hover:bg-surface2/50">
                    <td className={td}><span className={r.id ? "font-semibold" : "text-muted"}>{r.name}</span>{r.role && <span className="ml-2 text-xs text-muted">{SALES_ROLE_LABEL[r.role]}</span>}</td>
                    {FUNNEL_STEPS.map((s) => <td key={s} className={`${td} tabular-nums`}>{r.funnel[s]}</td>)}
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
