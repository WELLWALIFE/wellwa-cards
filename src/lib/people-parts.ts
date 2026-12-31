// One Staff page (final review, part C2 and C3, 31 Dec 2026). The app keeps people in several tables that mean different things: a
// login with ticks (crm_agents), a person the AI Manager writes to and whose attendance, leave and salary it keeps (mgr_people), the
// HR record (biz_records, kind staff), a login's rights inside Orders (the Orders set-up) and a karigar's cloth and piece wages
// (job_karigars). Nothing is merged: /poster/staff is where a person is added, and it names the other parts with a link to each.
// Pure (people-parts.test.mjs).
import { DESIGNATIONS, type StaffTask } from "@/lib/staff";

export const STAFF_PAGE = "/poster/staff";
/** Attendance, leave and salary live once: on the AI Manager's desk, part People (mgr_attendance, mgr_leaves, mgr_pay). */
export const PAY_PAGE = "/poster/manager/desk?tab=people";

export type PeoplePart = { key: "pay" | "register" | "orders" | "karigars"; href: string; emoji: string; en: string; hi: string; noteEn: string; noteHi: string };
/** The other parts of a person's record, in the order an owner needs them. The Orders parts only for a shop that has Orders. */
export function peopleParts(modules: { orders?: boolean }): PeoplePart[] {
  const all: PeoplePart[] = [
    { key: "pay", href: PAY_PAGE, emoji: "🗓️", en: "Attendance, leave and salary", hi: "हाज़िरी, छुट्टी और salary", noteEn: "For everyone with the tick “Work from the AI Manager”: salary, day off, advance and the month's sheet", noteHi: "जिन पर “AI Manager से काम” का tick है: salary, छुट्टी का दिन, advance और महीने का हिसाब" },
    { key: "register", href: "/poster/biz/staff", emoji: "👤", en: "Staff records", hi: "Staff का record", noteEn: "Joining date, address, ID, bank details and who to call in an emergency", noteHi: "Joining की तारीख़, पता, ID, bank और मुसीबत में किसे फ़ोन करें" },
    { key: "orders", href: "/poster/orders/staff", emoji: "🧵", en: "What each one may do in Orders", hi: "Orders में कौन क्या कर सकता है", noteEn: "Measurement, cutting, stitching, delivery, money", noteHi: "नाप, cutting, सिलाई, delivery, पैसा" },
    { key: "karigars", href: "/poster/orders/karigars", emoji: "✂️", en: "Karigars", hi: "कारीगर", noteEn: "Cloth given and taken back, and wages by the piece", noteHi: "दिया और वापस आया कपड़ा, और piece के हिसाब से मज़दूरी" },
  ];
  return all.filter((p) => (p.key !== "orders" && p.key !== "karigars") || !!modules.orders);
}

/** /poster/staff?add=… opens the add form: a ready designation ("ca", "accountant") or one tick ("work", "orders", "crm"). A tick of a
 *  module the shop does not have is not given (its box would not show, so it could not be taken away). null = open nothing. */
export function addStart(param: string | null | undefined, modules: { orders?: boolean; jewellery?: boolean }): { designation: string; tasks: StaffTask[] } | null {
  const p = String(param ?? "").trim().toLowerCase();
  if (!p) return null;
  const d = DESIGNATIONS.find((x) => x.en.toLowerCase() === p);
  if (d) return { designation: d.en, tasks: d.tasks };
  if (p === "work" || p === "crm") return { designation: "", tasks: [p] };
  if (p === "orders") return modules.orders ? { designation: "", tasks: ["orders"] } : { designation: "", tasks: [] };
  return null;
}

const last10 = (v: string | null | undefined) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };
export type Elsewhere = { key: string; name: string; phone: string; post: string };
/** People who are only on the staff register (the HR record): no login, not in the AI Manager, not in the CRM team, and not shown on
 *  the Staff page already (matched on the mobile's last ten digits). A row without a number is kept: it cannot be matched. */
export function onlyOnRegister(members: readonly { key: string; name: string; phone: string; post: string; manager: boolean; login: boolean; crm: boolean; register: boolean }[], shownPhones: readonly string[]): Elsewhere[] {
  const shown = new Set(shownPhones.map(last10).filter(Boolean));
  return members.filter((m) => m.register && !m.manager && !m.login && !m.crm && !(m.phone && shown.has(last10(m.phone))))
    .map((m) => ({ key: m.key, name: m.name, phone: last10(m.phone), post: m.post }));
}

export type OnePlace = { href: string; en: string; hi: string; linkEn: string; linkHi: string };
/** The line on top of a More-tools list that also holds people, attendance, leave or salary (biz_records): where the one place is,
 *  and what this list is still for. Its own records stay and work as before. null = a tool that is not about this. */
export function onePlaceNote(kind: string): OnePlace | null {
  if (kind === "staff") return { href: STAFF_PAGE, linkEn: "Open the Staff page", linkHi: "Staff page खोलें",
    en: "This is each person's paper record. To add a person, give a login or give work, use the Staff page.", hi: "ये हर व्यक्ति का काग़ज़ी record है। नया व्यक्ति जोड़ने, login देने या काम देने के लिए Staff page खोलें।" };
  const pay = { href: PAY_PAGE, linkEn: "Open AI Manager → People", linkHi: "AI Manager → लोग खोलें" };
  if (kind === "leave") return { ...pay, en: "Leave that counts in attendance and salary is given in AI Manager → People. This list is for the link your staff asks on, and the paid leave left in the year.", hi: "जो छुट्टी हाज़िरी और salary में गिनी जाती है, वो AI Manager → लोग में दी जाती है। ये list staff के माँगने वाले लिंक और साल की बची छुट्टी के लिए है।" };
  if (kind === "salary") return { ...pay, en: "The month's salary from attendance, with advance and what was paid, is in AI Manager → People. This list is for a printed slip (with PF / ESI).", hi: "हाज़िरी से बना महीने का हिसाब, advance और दी हुई salary के साथ, AI Manager → लोग में है। ये list छपी हुई slip (PF / ESI के साथ) के लिए है।" };
  if (kind === "shift") return { ...pay, en: "Who came and who did not is marked in AI Manager → People (attendance). This list is the plan of the week.", hi: "कौन आया और कौन नहीं, ये AI Manager → लोग (हाज़िरी) में लगता है। ये list हफ़्ते का plan है।" };
  return null;
}
