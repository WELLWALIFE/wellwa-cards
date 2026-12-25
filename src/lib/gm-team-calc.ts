// The AI Manager and the team (phase 7, docs/ai-manager-gm.md): ONE list of the people out of the app's four lists, whether the team has
// more work than hands, customer chats nobody answered, and both complaint registers side by side. Rules and words only: the reading is
// in gm-team-server.ts. A list that could not be read is null and is left out, never counted as empty. No figure is invented.
export type Say = { en: string; hi: string };
export type Level = "act" | "watch" | "ok";
export type TeamRaw = {
  now: number;
  /** AI Manager people (they get work and check-ins on WhatsApp). */
  people: { id: string; name: string; phone: string | null; role?: string | null }[] | null;
  /** Logins and CRM helpers (crm_agents): `tasks` not null = has a staff login. */
  agents: { name: string | null; phone: string | null; tasks: string[] | null }[] | null;
  /** The staff register (the HR tool): salary, leave, attendance. */
  register: { person: string | null; phone: string | null; title?: string | null }[] | null;
  /** The team's work of the last 30 days and whatever is still open. */
  tasks: { person_id: string | null; status: string; due_at: string | null; done_at: string | null; created_at: string; kind: string | null }[] | null;
  /** Customer WhatsApp messages of the last 7 days, any order. */
  chats: { phone: string; direction: string; sent_at: string }[] | null;
  /** Open complaints in the complaints register. */
  tickets: number | null;
};
/** post: their role or post, from whichever list has one. fix: the list this person can be added to with one tap, to close the gap. */
export type Member = { key: string; name: string; phone: string; post: string; manager: boolean; login: boolean; crm: boolean; register: boolean; gap: Say | null; fix: "manager" | "register" | null };
export type Load = { id: string; name: string; given: number; done: number; late: number; open: number; heavy: boolean };
export type Team = {
  members: Member[]; gaps: number; lists: number;
  load: Load[]; demand: { level: Level; en: string; hi: string; hire: boolean } | null;
  chats: { level: Level; waiting: number; oldestHours: number; en: string; hi: string } | null;
  complaints: { level: Level; register: number | null; work: number | null; en: string; hi: string } | null;
};

const HOUR = 3600_000, DAY = 24 * HOUR;
export const last10 = (v: string | null | undefined) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };
const clean = (v: string | null | undefined) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** One row per person, matched on the mobile's last ten digits. A row without a number cannot be matched and stands alone. */
export function oneList(r: TeamRaw): { members: Member[]; lists: number } {
  const by = new Map<string, Member>();
  let lone = 0, lists = 0;
  const put = (name: string, phoneRaw: string | null, mark: "manager" | "login" | "crm" | "register", post = "") => {
    const phone = last10(phoneRaw), key = phone || `none-${++lone}`;
    const m: Member = by.get(key) ?? { key, name: "", phone, post: "", manager: false, login: false, crm: false, register: false, gap: null, fix: null };
    m[mark] = true; if (!m.name && name) m.name = name; if (!m.post && post) m.post = post;
    by.set(key, m);
  };
  if (r.people) { lists += 1; for (const p of r.people) put(clean(p.name), p.phone, "manager", clean(p.role)); }
  if (r.agents) { lists += 1; for (const a of r.agents) put(clean(a.name), a.phone, a.tasks ? "login" : "crm"); }
  if (r.register) { lists += 1; for (const s of r.register) put(clean(s.person), s.phone, "register", clean(s.title)); }
  const members = [...by.values()];
  for (const m of members) {
    // A gap is only said when BOTH lists were read: a list that was not read proves nothing.
    if (!m.phone) m.gap = { en: "No mobile number here, so I cannot match this person across the lists.", hi: "यहाँ मोबाइल नंबर नहीं है, इसलिए इन्हें बाकी सूचियों से मिला नहीं सकता।" };
    else if (r.people && r.register && m.register && !m.manager) m.gap = { en: "On the staff register, but not in the AI Manager: gets no work or check-in on WhatsApp.", hi: "स्टाफ़ रजिस्टर में हैं, पर AI Manager में नहीं: इन्हें WhatsApp पर काम या हाज़िरी का सवाल नहीं जाता।" };

    else if (r.people && r.register && m.manager && !m.register) m.gap = { en: "In the AI Manager, but not on the staff register: no salary, leave or attendance record.", hi: "AI Manager में हैं, पर स्टाफ़ रजिस्टर में नहीं: वेतन, छुट्टी या हाज़िरी का रिकॉर्ड नहीं है।" };
    else if (r.people && r.agents && m.login && !m.manager && !m.register) m.gap = { en: "Has a login to the app, but is in no staff list.", hi: "ऐप का लॉगिन है, पर किसी स्टाफ़ सूची में नहीं हैं।" };
    // A login without a place in any staff list is closed the same way: into the AI Manager first (the register is the owner's HR record).
    m.fix = !m.phone || m.name.length < 2 ? null : r.people && !m.manager && (m.register || m.login) ? "manager" : r.people && r.register && m.manager && !m.register ? "register" : null;
    if (!m.gap) m.fix = null;
  }
  members.sort((a, b) => Number(!!b.gap) - Number(!!a.gap) || (a.name || "~").localeCompare(b.name || "~"));
  return { members, lists };
}

/** Each person's last 30 days: given, done, late (missed, or open past its time), still open. */
export function loadOf(r: TeamRaw): Load[] {
  if (!r.people || !r.tasks) return [];
  const since = r.now - 30 * DAY;
  return r.people.map((p) => {
    const mine = r.tasks!.filter((t) => t.person_id === p.id), month = mine.filter((t) => Date.parse(t.created_at) >= since);
    const openNow = mine.filter((t) => t.status === "open" || t.status === "stuck");
    const late = month.filter((t) => t.status === "missed" || ((t.status === "open" || t.status === "stuck") && t.due_at && Date.parse(t.due_at) < r.now)).length;
    const given = month.length, done = month.filter((t) => t.status === "done").length;
    return { id: p.id, name: clean(p.name), given, done, late, open: openNow.length, heavy: openNow.length >= 8 || (given >= 5 && late / given >= 0.4) };
  }).sort((a, b) => Number(b.heavy) - Number(a.heavy) || b.late - a.late || b.given - a.given);
}

/** More work than hands? Said only from the recorded work; with little on record it says it cannot tell. */
export function demandOf(load: Load[]): Team["demand"] {
  if (!load.length) return null;
  const given = load.reduce((a, l) => a + l.given, 0), late = load.reduce((a, l) => a + l.late, 0), heavy = load.filter((l) => l.heavy);
  if (given < 10) return { level: "ok", hire: false, en: `Only ${given} ${plural(given, "piece", "pieces")} of work went through me in 30 days: too little to say whether you need more hands.`, hi: `30 दिन में सिर्फ़ ${given} काम मेरे ज़रिए गए: इतने से नहीं कह सकता कि और लोग चाहिए या नहीं।` };
  const pct = Math.round((late / given) * 100), done = load.reduce((a, l) => a + l.done, 0);
  // Nothing marked done at all is not a shortage of hands: nobody is answering, and one more person would not answer either.
  if (pct >= 30 && done === 0) return { level: "act", hire: false,
    en: `${late} of ${given} pieces of work ran late in 30 days (${pct}%) and not one was marked done. That is not a shortage of hands: the team is not answering me. Speak to them first.`,
    hi: `30 दिन में ${given} में से ${late} काम देर से हुए (${pct}%) और एक भी पूरा नहीं लिखा गया। यह हाथों की कमी नहीं है: टीम मुझे जवाब नहीं दे रही। पहले उनसे बात करें।` };
  if (pct >= 30 && heavy.length * 2 >= load.length) return { level: "act", hire: true,
    en: `${late} of ${given} pieces of work ran late in 30 days (${pct}%), and ${heavy.length} of ${load.length} ${plural(load.length, "person is", "people are")} overloaded. The team looks short of hands: think about one more person.`,
    hi: `30 दिन में ${given} में से ${late} काम देर से हुए (${pct}%), और ${load.length} में से ${heavy.length} लोगों पर ज़्यादा बोझ है। टीम में हाथ कम लग रहे हैं: एक और व्यक्ति रखने पर सोचें।` };
  if (heavy.length) return { level: "watch", hire: false,
    en: `${heavy.map((l) => l.name).slice(0, 3).join(", ")} ${plural(heavy.length, "is", "are")} overloaded while others are not: move some work across before hiring.`,
    hi: `${heavy.map((l) => l.name).slice(0, 3).join(", ")} पर ज़्यादा बोझ है जबकि बाकियों पर नहीं: नया व्यक्ति रखने से पहले काम बाँटकर देखें।` };
  return { level: "ok", hire: false, en: `${given} pieces of work in 30 days, ${late} late (${pct}%). The team is keeping up.`, hi: `30 दिन में ${given} काम, ${late} देर से (${pct}%)। टीम काम सँभाल रही है।` };
}

/** Customers whose LAST message is theirs and has stood for over two hours. The team's own numbers are left out. */
export function chatsOf(r: TeamRaw, teamPhones: Set<string>): Team["chats"] {
  if (!r.chats) return null;
  const last = new Map<string, { direction: string; at: number }>();
  for (const m of r.chats) { const k = last10(m.phone), at = Date.parse(m.sent_at); if (!k || teamPhones.has(k) || Number.isNaN(at)) continue; const had = last.get(k); if (!had || at > had.at) last.set(k, { direction: m.direction, at }); }
  if (!last.size) return null;
  const waits = [...last.values()].filter((x) => x.direction === "in" && r.now - x.at > 2 * HOUR).map((x) => r.now - x.at);
  if (!waits.length) return { level: "ok", waiting: 0, oldestHours: 0, en: `${last.size} customer ${plural(last.size, "chat", "chats")} in 7 days; none is waiting for an answer.`, hi: `7 दिन में ${last.size} ग्राहकों की चैट; कोई जवाब के इंतज़ार में नहीं।` };
  const oldest = Math.round(Math.max(...waits) / HOUR), span = oldest >= 48 ? { en: `${Math.round(oldest / 24)} days`, hi: `${Math.round(oldest / 24)} दिन` } : { en: `${oldest} ${plural(oldest, "hour", "hours")}`, hi: `${oldest} घंटे` };
  return { level: waits.length >= 5 || oldest >= 24 ? "act" : "watch", waiting: waits.length, oldestHours: oldest,
    en: `${waits.length} ${plural(waits.length, "customer has", "customers have")} written and got no answer at all, not even an automatic one. The oldest has waited ${span.en}.`,
    hi: `${waits.length} ग्राहकों ने लिखा और कोई जवाब नहीं गया, अपने आप वाला भी नहीं। सबसे पुराना ${span.hi} से इंतज़ार में है।` };
}

/** The two places a complaint can sit: the complaints register, and work given to the team. */
export function complaintsOf(r: TeamRaw): Team["complaints"] {
  const work = r.tasks ? r.tasks.filter((t) => t.kind === "complaint" && (t.status === "open" || t.status === "stuck")).length : null;
  if (r.tickets === null && work === null) return null;
  const a = r.tickets ?? 0, b = work ?? 0;
  if (!a && !b) return { level: "ok", register: r.tickets, work, en: "No complaint is open.", hi: "कोई शिकायत खुली नहीं है।" };
  const parts = { en: [r.tickets !== null ? `${a} in the complaints register` : "", work !== null ? `${b} given to the team as work` : ""].filter(Boolean).join(", "), hi: [r.tickets !== null ? `${a} शिकायत रजिस्टर में` : "", work !== null ? `${b} टीम को काम के रूप में दी हुई` : ""].filter(Boolean).join(", ") };
  return { level: a + b >= 5 ? "act" : "watch", register: r.tickets, work, en: `Open complaints: ${parts.en}.`, hi: `खुली शिकायतें: ${parts.hi}।` };
}

export function teamOf(r: TeamRaw): Team {
  const { members, lists } = oneList(r), load = loadOf(r);
  const teamPhones = new Set(members.map((m) => m.phone).filter(Boolean));
  return { members, lists, gaps: members.filter((m) => m.gap).length, load, demand: demandOf(load), chats: chatsOf(r, teamPhones), complaints: complaintsOf(r) };
}
/** For the AI that answers the owner: only what was seen. */
export function teamFactsOf(t: Team): Record<string, unknown> {
  return { ...(t.members.length ? { team_people: t.members.length, team_list_gaps: t.gaps } : {}), ...(t.demand ? { team_workload: t.demand.en } : {}), ...(t.chats ? { customer_chats: t.chats.en } : {}), ...(t.complaints ? { complaints: t.complaints.en } : {}) };
}
