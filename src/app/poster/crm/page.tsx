"use client";
// CRM Pro (owner's call, 21 Oct 2026 — docs/crm-pro.md): Today · Customers · Calendar · Reports · Settings, a customer's
// screen with everything on it, tap-to-call with the outcome sheet, the call list. The old CRM's sheets (quick replies,
// team, menu bot, integrations, import) live on under Settings; /poster/leads keeps Bookings / Phone / WhatsApp / Teach bot.
//
// Redesigned 27 Dec 2026 (owner: "ye menu top me karo, CRM ko bhi redesign karo"): the five parts are one bar across the top, no column
// at the left. Dial and Add stand beside the title. On a computer an open customer stands beside the list (the list keeps its place, its
// filter and its search); on a phone the customer has the whole screen and Back returns to the same spot. Where one is, is in the
// address (lib/crm-place.ts).
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, CalendarDays, ListTodo, LoaderCircle, Phone, Settings, UserPlus, Users, type LucideIcon } from "lucide-react";
import { isLoggedIn } from "@/lib/poster-client";
import { useCrmT } from "@/components/crm/i18n";
import { Shell, loadWorkspace, type Workspace, type LeadPro, type CrmShell } from "@/components/crm/shared";
import { CallReturnWatcher, CallOutcomeSheet, CallList, CloudCallSheet, DialSheet, UnloggedCalls, dial, type CallListItem, type PendingCall } from "@/components/crm/call";
import { TodayScreen } from "@/components/crm/today";
import { isStaffHere } from "@/lib/staff-client";
import { CustomersList } from "@/components/crm/list";
import { CustomerScreen } from "@/components/crm/customer";
import { CalendarSection } from "@/components/crm/tasks";
import { SettingsSection, ReportsSection } from "@/components/crm/settings";
import { AddLead, type Ctx } from "@/components/crm/crm";
import { AppHelp } from "@/components/poster/field-help";
import { HELP_CRM } from "@/lib/help-texts";
import { crmHref, crmPlace, type Section } from "@/lib/crm-place";

const WS_KEY = "akp-crm-ws";
let loggedCb: (() => void) | null = null;   // what to do once the call outcome is saved (the call list moves on)
/** Where the list stood when a customer was opened, to come back to. */
const spot = (() => { let y = 0; return { keep: (v: number) => { y = v; }, get: () => y }; })();
const here = () => crmPlace(new URLSearchParams(window.location.search));

function CrmPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const L = useCrmT();
  const { section, lead: customer, tag, tab } = crmPlace(sp);
  const [ready, setReady] = useState(false);
  // ?team=<owner id> (sales team invite, owner 18 Dec 2026): opens straight in that team's CRM and remembers it.
  const [as, setAs] = useState<string | null>(() => { try { const t = sp.get("team"); if (t && /^[0-9a-f-]{36}$/i.test(t)) { localStorage.setItem(WS_KEY, t); return t; } return localStorage.getItem(WS_KEY); } catch { return null; } });
  const [ws, setWs] = useState<Workspace | null>(null);
  const [wsErr, setWsErr] = useState("");
  const [callList, setCallList] = useState<CallListItem[] | null>(null);
  const [desktopCall, setDesktopCall] = useState<PendingCall | null>(null);
  const [cloudCall, setCloudCall] = useState<Pick<LeadPro, "id" | "name" | "phone" | "status"> | null>(null);
  const [tick, setTick] = useState(0);
  const [dialOpen, setDialOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const pane = useRef<HTMLDivElement>(null);

  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(`/poster/crm${window.location.search}`)}`); return; } setReady(true); })(); }, [router]);
  const loadWs = useCallback(async () => {
    const w = await loadWorkspace(as);
    if (!w) { if (as) { setAs(null); try { localStorage.removeItem(WS_KEY); } catch { /* ignore */ } return; } setWsErr(L.failed); return; }
    setWs(w); setWsErr("");
  }, [as, L.failed]);
  useEffect(() => { if (ready) loadWs(); }, [ready, loadWs]);

  /** Open a customer: a new entry in the history, so Back (the arrow here or the phone's own) closes it. From one customer to the next
   *  (the list beside it) the entry is replaced: Back still means the list. */
  const openCustomer = useCallback((id: string) => {
    const now = here(), url = crmHref(now.section, { lead: id, tag: now.tag, tab: now.tab });
    if (now.lead) { window.history.replaceState({ crmLead: !!window.history.state?.crmLead }, "", url); return; }
    spot.keep(window.scrollY);
    window.history.pushState({ crmLead: true }, "", url);
  }, []);
  const closeCustomer = useCallback(() => {
    if (window.history.state?.crmLead) { window.history.back(); return; }
    const now = here(); window.history.replaceState({}, "", crmHref(now.section, { tag: now.tag, tab: now.tab }));   // came from a link: nothing to go back to
  }, []);
  const goSection = (k: Section) => { spot.keep(0); setCallList(null); window.history.replaceState({}, "", crmHref(k)); window.scrollTo({ top: 0 }); };
  // A customer opened: from its top (and its line in view in the list beside it). Closed: the lists read again, back at the old place.
  const wasOpen = useRef(customer);
  useEffect(() => {
    const was = wasOpen.current; wasOpen.current = customer;
    if (was && !customer) { setTick((t) => t + 1); const y = spot.get(); requestAnimationFrame(() => window.scrollTo({ top: y })); return; }
    if (!customer) return;
    if (was !== customer) window.scrollTo({ top: 0 });
    const box = pane.current, row = was ? null : box?.querySelector<HTMLElement>(`[data-lead="${CSS.escape(customer)}"]`);
    if (box && row && box.scrollHeight > box.clientHeight) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 80;
  }, [customer]);

  const ctx = useMemo<Ctx>(() => (ws ? { as: ws.ownerId === ws.me ? null : ws.ownerId, role: ws.role, me: ws.me, agents: ws.agents, upi: ws.upi, payee: ws.payee } : { as: null, role: "owner", me: "", agents: [] }), [ws]);
  const hasLine = !!ws?.line, askOutcome = ws?.prefs?.ask_outcome ?? true;
  const startCall = useCallback((lead: Pick<LeadPro, "id" | "name" | "phone" | "status">, onLogged?: () => void) => {
    loggedCb = onLogged ?? null;
    // Phase 2: a tenant with an outbound Shubhora number calls through Exotel (works from a laptop too; recorded).
    if (hasLine) { setCloudCall(lead); return; }
    if (!askOutcome) { window.location.href = `tel:${lead.phone}`; return; }
    dial(lead, setDesktopCall);
  }, [hasLine, askOutcome]);
  const notifyLogged = useCallback(() => { const f = loggedCb; loggedCb = null; f?.(); setTick((t) => t + 1); }, []);
  const shell = useMemo<CrmShell | null>(() => ws ? {
    ws, ctx, L, as: ws.ownerId === ws.me ? null : ws.ownerId,
    openId: customer,
    openCustomer,
    startCall,
    reload: () => setTick((t) => t + 1),
    version: tick,
    notifyLogged,
  } : null, [ws, ctx, L, tick, customer, openCustomer, startCall, notifyLogged]);

  const switchWs = (id: string | null) => { setAs(id); setWs(null); goSection("today"); try { if (id) localStorage.setItem(WS_KEY, id); else localStorage.removeItem(WS_KEY); } catch { /* ignore */ } };
  if (!ready || (!ws && !wsErr)) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (!ws || !shell) return <div className="space-y-3 py-16 text-center"><p className="text-sm text-danger">{wsErr}</p><button type="button" onClick={loadWs} className="rounded-xl border border-border px-4 py-2 text-sm">↻</button></div>;
  const firstName = ((isStaffHere() && ws.agents.find((a) => a.id === ws.me)?.name) || ws.business || "").split(/\s+/)[0] || "";
  const sections: [Section, string, LucideIcon][] = [["today", L.today, ListTodo], ["customers", L.customers, Users], ["calendar", L.calendar, CalendarDays], ["reports", L.reports, BarChart3], ["settings", L.settings, Settings]];
  const callThese = (leads: LeadPro[]) => setCallList(leads.map((lead) => ({ lead, why: lead.ai_next || lead.ai_intent || "" })));
  /** A customer or the call list has the whole phone screen; beside a list (a computer) the title and the bar stay. */
  const full = !!customer || !!callList;
  const canAdd = ctx.role !== "agent";

  return (
    <Shell.Provider value={shell}>
      <div className="@container"><div className="space-y-3">
        <header className={`items-center gap-2 ${full ? "hidden @4xl:flex" : "flex"}`}>
          <h1 className="min-w-0 flex-1 text-xl font-bold text-ink">CRM</h1>
          {/* A number from WhatsApp or a message: dial or paste it, find the customer or add them, and call — saved in the CRM (owner, 23 Oct 2026). */}
          <button type="button" onClick={() => setDialOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-sm font-semibold text-ink active:scale-95"><Phone className="h-4 w-4 text-brand" /> {L.hi ? "Number dial करें" : "Dial a number"}</button>
          {canAdd && <button type="button" onClick={() => setAdding(true)} aria-label={L.addLead} className="grad-brand inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white active:scale-95"><UserPlus className="h-4 w-4" /><span className="hidden @lg:inline">{L.addLead}</span></button>}
        </header>
        <nav aria-label="CRM" className={`grid-cols-5 gap-1 rounded-2xl border border-border bg-surface p-1 shadow-card lg:sticky lg:top-3 lg:z-20 ${full ? "hidden @4xl:grid" : "grid"}`}>
          {sections.map(([k, t, I]) => (
            <button key={k} type="button" onClick={() => goSection(k)} aria-current={section === k ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[11px] font-semibold transition @2xl:min-h-11 @2xl:flex-row @2xl:gap-2 @2xl:text-sm ${section === k ? "grad-brand text-white" : "text-muted hover:bg-surface2 hover:text-ink"}`}>
              <I className="h-[18px] w-[18px] shrink-0" /><span className="max-w-full truncate">{t}</span>
            </button>
          ))}
        </nav>
        {(ws.teams.length > 0 || as) && (
          <div className={`gap-1.5 overflow-x-auto text-xs [scrollbar-width:none] ${full ? "hidden @4xl:flex" : "flex"}`}>
            <button type="button" onClick={() => switchWs(null)} className={`min-h-9 shrink-0 rounded-full border px-3 font-semibold ${!as ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"}`}>{L.hi ? "मेरा CRM" : "My CRM"}</button>
            {ws.teams.map((t) => <button key={t.owner_id} type="button" onClick={() => switchWs(t.owner_id)} className={`min-h-9 shrink-0 rounded-full border px-3 font-semibold ${as === t.owner_id ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"}`}><Users className="mr-1 inline h-3 w-3" />{t.owner_name} · {t.role}</button>)}
            <AppHelp e={HELP_CRM.teamView} className="self-center" />
          </div>
        )}
        <div className={customer ? "@4xl:grid @4xl:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] @4xl:items-start @4xl:gap-4" : ""}>
          {/* Kept while a customer is open (hidden on a phone), so the filter, the search and the place in the list are not lost. */}
          <div ref={pane} className={customer ? "hidden @4xl:sticky @4xl:top-[5.25rem] @4xl:block @4xl:max-h-[calc(100dvh-6.25rem)] @4xl:overflow-y-auto @4xl:[scrollbar-width:thin]" : ""}>
            <div className="@container"><div className="space-y-3">
              {/* Every call whose "what happened" was missed, to fill in later. */}
              {!callList && (section === "today" || section === "customers") && <UnloggedCalls />}
              {callList ? <CallList items={callList} onExit={() => setCallList(null)} />
                : section === "today" ? <TodayScreen key={tab ?? ""} firstName={firstName} startTab={tab} onCallList={setCallList} onAdd={canAdd ? () => setAdding(true) : undefined} />
                : section === "customers" ? <CustomersList key={tag} onCallThese={callThese} />
                : section === "calendar" ? <CalendarSection />
                : section === "reports" ? <ReportsSection />
                : <SettingsSection onChanged={loadWs} />}
            </div></div>
          </div>
          {customer && <div className="@container min-w-0"><CustomerScreen key={customer} id={customer} onBack={closeCustomer} /></div>}
        </div>
      </div></div>
      <CallReturnWatcher />
      {dialOpen && <DialSheet onClose={() => setDialOpen(false)} />}
      {adding && <AddLead ctx={ctx} onClose={() => setAdding(false)} onAdded={(l) => { setAdding(false); shell.reload(); openCustomer(l.id); }} />}
      {desktopCall && <CallOutcomeSheet pending={desktopCall} dialHint onSaved={shell.notifyLogged} onClose={() => setDesktopCall(null)} />}
      {cloudCall && <CloudCallSheet lead={cloudCall} onFallback={() => { const l = cloudCall; setCloudCall(null); dial(l, setDesktopCall); }} onClose={() => setCloudCall(null)} />}
    </Shell.Provider>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><CrmPage /></Suspense>;
}
