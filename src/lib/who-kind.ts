// Who the person is, from their kind of work (owner, 27 Dec 2026: "maan lo main politician hoon, to kya ye sawaal mere liye perfect hai?").
// A leader, a singer or a student is never asked about "your shop / business"; a temple is asked for the temple's name. The set-up by
// talking (lib/setup-chat.ts) and the form (app/poster/onboard) both read it, so the same work gives the same questions.
// Isomorphic: no 'use client', no 'server-only'.
import { categoryOf } from "@/lib/poster-categories";

export type Role = "business" | "professional" | "agent" | "personal";
export type Reach = "local" | "india" | "online";
/** business: a shop or company · practice: a doctor, CA, lawyer (own name, or a clinic's) · agent: works with a company ·
 *  leader / person / student: their own name is the name · org: a temple, an NGO, a samaj. */
export type Who = "business" | "practice" | "agent" | "leader" | "person" | "student" | "org";

const ORGS = /^(ngo|samaj|temple|housing|union|club)$/;
const LEADERS = /^(political|mla)$/;
/** Professional kinds that are a person and not an office: the job, the art or the sport is theirs alone. */
const PEOPLE = /^(employee|govt|army|influencer|honoured|sports|singer|artist|writer|speaker|craftartist|anchor|journalist|freelancer)$/;

/** The kind of card a trade gets (from the form, 24 Oct 2026). */
export function roleOf(catKey: string): Role {
  const c = categoryOf(catKey);
  if (/^(mlm|distributor|sales|agent|insurance|finance|realestate)$/.test(catKey)) return "agent";
  if (!c) return "business";
  if (ORGS.test(catKey)) return "business";   // a temple, an NGO, a samaj: the organisation's own name leads, like a shop's
  if (c.persona === "professional") return "professional";
  if (c.persona === "personal" || c.persona === "student" || c.persona === "community") return "personal";
  return "business";
}
/** How far the service goes (owner, 23 Sep 2026). */
export const reachOf = (role: Role, catKey: string): Reach =>
  role === "agent" || /^(courier|transport|manufacturer|wholesale|cleanprod|distributor|textile|pharma|agri)$/.test(catKey) ? "india"
    : /^(it|influencer|astro|freelancer|writer)$/.test(catKey) ? "online" : /^(honoured|singer|artist|speaker|guru|anchor|journalist|sports)$/.test(catKey) ? "india" : "local";

export function whoOf(catKey: string | null | undefined): Who {
  const k = catKey ?? "", c = categoryOf(k);
  if (!c || k === "other") return "business";
  if (ORGS.test(k)) return "org";
  if (LEADERS.test(k)) return "leader";
  if (c.persona === "student") return "student";
  const r = roleOf(k);
  return r === "personal" || PEOPLE.test(k) ? "person" : r === "professional" ? "practice" : r === "agent" ? "agent" : "business";
}
/** Their own name is the name: no business name is asked. */
export const ownName = (catKey: string | null | undefined) => ["leader", "person", "student"].includes(whoOf(catKey));
/** Nothing is sold here: the set-up never says "shop", "business" or "dealer". */
export const notTrade = (catKey: string | null | undefined) => ownName(catKey) || whoOf(catKey) === "org";
