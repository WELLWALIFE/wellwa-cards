// AI Manager is three places (owner, 27 Dec 2026: "tap karte hi neeche se bada popup … setup alag page"):
//   /poster/manager        talk to it: a big popup over the screen the owner is on (components/poster/manager-dock.tsx)
//   /poster/manager/desk   the work, the team, the money (Today, Work, People, Money)
//   /poster/manager/setup  its name, its number, its times and what it looks after
// Which of them an address belongs to, so every older link and notification still lands right. No 'use client'. Test: manager-place.test.mjs.

export const MGR_TALK = "/poster/manager", MGR_DESK = "/poster/manager/desk", MGR_SETUP = "/poster/manager/setup", MGR_PLAN = "/poster/manager/plan";
export const DESK_TABS = ["today", "work", "people", "money"] as const;
export type DeskTab = (typeof DESK_TABS)[number];
export const deskTab = (v: string | null | undefined): DeskTab => (DESK_TABS as readonly string[]).includes(v ?? "") ? (v as DeskTab) : "today";
export const deskHref = (tab: DeskTab = "today") => (tab === "today" ? MGR_DESK : `${MGR_DESK}?tab=${tab}`);

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** "" = the talk itself. The old one-page addresses: ?tab=work … and ?ring=<id>&do=done (a reminder's notification). */
export function managerPlace(q: Query): string {
  const ring = one(q.ring), tab = one(q.tab), does = one(q.do);
  if (ring) return `${MGR_DESK}?ring=${encodeURIComponent(ring)}${does ? `&do=${encodeURIComponent(does)}` : ""}`;
  if (tab === "settings") return MGR_SETUP;
  if ((DESK_TABS as readonly string[]).includes(tab)) return deskHref(tab as DeskTab);
  return "";
}

/** How many things wait for the owner's own answer: leave to allow, cities with no technician, a number that clashes. */
export function needsCount(d: { leaves?: { status: string }[]; tasks?: { status: string; city?: string | null; person_id?: string | null }[]; people?: { active: boolean; phone: string }[]; settings?: { line_phone?: string } }): number {
  const line = d.settings?.line_phone;
  const leave = (d.leaves ?? []).filter((l) => l.status === "pending").length;
  const alone = (d.tasks ?? []).some((t) => (t.status === "open" || t.status === "stuck") && !!t.city && !t.person_id);
  return leave + (alone ? 1 : 0) + (line && (d.people ?? []).some((p) => p.active && p.phone === line) ? 1 : 0);
}

type Said = { kind: string; link?: { href: string }; open?: boolean; rows?: unknown[]; notes?: { link?: { href: string } }[] };
/** The screen an answer sends the owner to because the manager did not do it itself: it is opened under the popup without a tap.
 *  "" = nothing is opened. A plan or credits page is never opened by itself: that is only a link. */
export function underHref(r: Said): string {
  const one = r.kind === "text" ? (r.open ? r.link : undefined) : r.kind === "cards" && !r.rows?.length && r.notes?.length === 1 ? r.notes[0].link : undefined;
  const href = one?.href ?? "";
  return /^\/poster(\/|\?|$)/.test(href) && !/^\/poster\/(plan|credits)(\/|\?|$)/.test(href) ? href : "";
}
