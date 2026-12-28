// Notice, minutes and consent to a shorter notice for the meetings of a private company, as drafts (docs/ca-books.md, "Company"). Everything
// that is written down for the meeting stands in them; what is missing is a yellow place (lib/doc-blocks.ts) and is listed on the page.
// What each paper has to hold comes from the Companies Act, 2013 and the Secretarial Standards SS-1 and SS-2 (lib/books-law.ts, CO_LAW);
// the words are the app's own. The company's CA or CS reads them, the chairperson signs. Pure. Tested in books-co-papers.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { addDays, daysIn } from "@/lib/books-assets";
import { directorsOn, holdersOn, partSay as share, type Meeting, type Person } from "@/lib/books-co";
import { isSpecialVote, ITEMS, noteOf, resolutionOf, titleOf, type At } from "@/lib/books-co-items";
import { andOf, BY_HAND, clock, clockStop, dirName, draftFoot, fullDay, letterhead, longDay, ordOf, personOf, placeOf, roleOf, signersOf, signLines, yearEnd, type PaperIn } from "@/lib/books-co-words";
import { CO_DAYS } from "@/lib/books-law";
import { daySay } from "@/lib/books-report";
import { gap, orGap, type Block, type Doc } from "@/lib/doc-blocks";

const w = (en: string, hi: string): Say => ({ en, hi });
export const PAPERS = { notice: w("Notice", "Notice"), minutes: w("Minutes", "Minutes"), consent: w("Consent to a shorter notice", "कम दिन के notice पर हाँ") } as const satisfies Record<string, Say>;
export type PaperKind = keyof typeof PAPERS;
const p = (s: string): Block => ({ t: "p", s }), h = (s: string): Block => ({ t: "h", s }), put = (s: string): Block[] => s.split("\n\n").filter(Boolean).map((l) => ({ t: "p", s: l, in: true })), day = (d: string) => (d ? d.split("-").reverse().join("-") : "");
const num = (n: number) => n.toLocaleString("en-IN");

/** A One Person Company with one director decides in writing: no meeting, no notice. */
export const alone = (x: Pick<PaperIn, "co" | "c">, on: string) => x.co.opc && directorsOn(x.c.people, on).length < 2;
/** What a members' meeting is called. */
const called = (m: Meeting) => (m.kind === "agm" ? `${ordOf(m.no)} Annual General Meeting` : `Extraordinary General Meeting${m.no ? ` no. ${m.no}` : ""}`);
/** Days the notice needs: the day it goes out and the day of the meeting do not count. */
export const noticeDays = (m: Pick<Meeting, "kind" | "post">) => (m.kind === "board" ? CO_DAYS.notice : CO_DAYS.members) + (m.post ? CO_DAYS.post : 0);
/** The last day on which the notice can go out and is in time by every reading. */
export const noticeBy = (m: Pick<Meeting, "kind" | "post" | "day">) => addDays(m.day, -noticeDays(m) - 1);
export const isShort = (m: Pick<Meeting, "kind" | "post" | "day" | "sent">) => !!m.sent && m.sent > noticeBy(m);
const before = (x: PaperIn, m: Meeting) => x.c.meetings.filter((o) => o.kind === "board" && o.held && o.day < m.day).at(-1);
const papers = (x: PaperIn, m: Meeting, name: string, blocks: Block[]): Doc => ({ name: `${name} ${day(m.day)}`, head: letterhead(x), blocks, foot: draftFoot(x.today) });

/* ---------------- the Board ---------------- */

function boardNotice(x: At, m: Meeting): Doc {
  const all = directorsOn(x.c.people, m.day), last = before(x, m); let n = 0;
  return papers(x, m, `Notice Board meeting ${m.no}`, [
    { t: "title", s: "Notice of a meeting of the Board of Directors", sub: `Meeting no. ${orGap(m.no, "number")}` }, p(`Day of the notice: ${longDay(m.sent, "day on which the notice goes out")}`), p("To every director of the company:"), ...(all.length ? all.map((d, i): Block => ({ t: "n", no: `${i + 1}.`, s: `${dirName(d)}${d.dir ? `, ${roleOf(d)}` : ""}` })) : [p(gap("names of the directors"))]),
    p(`Notice is given that meeting no. ${orGap(m.no, "number")} of the Board of Directors of ${x.name} will be held on ${fullDay(m.day)} at ${clock(m.time)} at ${placeOf(x, m)}. The agenda with its notes is enclosed.`),
    p(`A director may also take part by video. Whoever wants to, says so before the meeting by phone (${orGap(x.co.phone, "phone")}) or e-mail (${orGap(x.co.email, "e-mail")})${m.video ? `. How to join: ${m.video}` : "; the link will then be sent"}.`),
    ...(isShort(m) ? [p(`This meeting is called at shorter notice because of urgent business: ${orGap(m.urgent, "why it is urgent")}.`)] : []), p("By order of the Board"), { t: "signs", who: [signLines(signersOf(x, m.day)[0], [`Place: ${BY_HAND}`])] }, { t: "break" },
    { t: "title", s: "Agenda with notes", sub: `Meeting no. ${orGap(m.no, "number")} of the Board on ${longDay(m.day)}` }, h(`${++n}. Leave of absence`), p("To grant leave of absence to directors who ask for it."), ...(last ? [h(`${++n}. Minutes of the last meeting`), p(`To note the minutes of meeting no. ${last.no} of ${longDay(last.day)}.`)] : []),
    ...m.items.flatMap((i): Block[] => { const note = noteOf(i, x); return [h(`${++n}. ${titleOf(i, x)}`), ...(note ? [p(note)] : []), p("Draft of the resolution:"), ...put(resolutionOf(i, x))]; }), ...(m.items.length ? [] : [p(gap("items of the agenda"))]),
  ]);
}
const presence = (rows: [Person | undefined, string][]): Block => ({ t: "table", cols: [{ s: "Name", w: 34 }, { s: "DIN", w: 18 }, { s: "Function", w: 26 }, { s: "", w: 22 }], rows: rows.map(([q, say]) => [q?.name ?? gap("name"), q?.dir ? orGap(q.dir.din, "DIN") : "", q ? roleOf(q) : "", say]) });

function boardMinutes(x: At, m: Meeting): Doc {
  const all = directorsOn(x.c.people, m.day), here = all.filter((d) => m.here.includes(d.id)), away = all.filter((d) => !m.here.includes(d.id)), last = before(x, m), chair = personOf(x.c, m.chair); let n = 0;
  if (alone(x, m.day)) return papers(x, m, "Resolution of the only director", [
    { t: "title", s: "Resolution of the only director" }, p(`Under section 122(4) of the Companies Act, 2013 I, ${dirName(all[0])}, the only director of ${x.name}, decide:`), ...m.items.flatMap((i): Block[] => [h(`${++n}. ${titleOf(i, x)}`), ...put(resolutionOf(i, x))]), ...(m.items.length ? [] : [p(gap("what is decided"))]),
    p(`Entered in the minute book, signed and dated on ${longDay(m.kept, "day on which it is entered and signed")}. That day counts as the day of the meeting.`), { t: "signs", who: [signLines(all[0])] },
  ]);
  return papers(x, m, `Minutes Board meeting ${m.no}`, [
    { t: "title", s: `Minutes of meeting no. ${orGap(m.no, "number")} of the Board of Directors`, sub: `held on ${fullDay(m.day)} at ${placeOf(x, m)}` }, p(`The meeting began at ${clock(m.time)} and ended at ${clockStop(m.end, "time of the end")}`), p("Directors present:"), presence([...here].sort((a, b) => Number(b.id === m.chair) - Number(a.id === m.chair)).map((d) => [d, d.id === m.chair ? "in the chair" : ""])), ...(m.guests ? [p(`In attendance: ${m.guests}`)] : []),
    h(`${++n}. Chair and quorum`), p(`${chair?.name ?? gap("who was in the chair")} took the chair. ${here.length || gap("how many")} of ${all.length} directors were present, and the chairperson declared that the quorum was complete.`), h(`${++n}. Leave of absence`), p(away.length ? `Leave of absence was granted to ${andOf(away.map((d) => d.name))} at their request.` : "No director was absent."),
    ...(last ? [h(`${++n}. Minutes of the last meeting`), p(`The minutes of meeting no. ${last.no} of ${longDay(last.day)}, entered in the minute book on ${longDay(last.kept, "day of the entry")}, were placed before the Board and noted.`)] : []),
    ...m.items.flatMap((i): Block[] => [h(`${++n}. ${titleOf(i, x)}`), p("The Board discussed this item and resolved:"), ...put(resolutionOf(i, x))]), h(`${++n}. Votes`), p(m.against ? m.against : "No director voted against a resolution or abstained."), h(`${++n}. End of the meeting`), p(`There was no other business. The meeting ended at ${clockStop(m.end, "time of the end")}`),
    p(`Entered in the minute book on ${longDay(m.kept, "day of the entry, within 30 days")}.`), { t: "signs", who: [[...signLines(chair), "Chairperson", `Place: ${BY_HAND}`, `Date: ${BY_HAND}`]] },
  ]);
}

/* ---------------- the members ---------------- */

/** Everybody who may vote belongs to the directors' families: then no route map is asked for. */
const family = (x: PaperIn, m: Meeting) => { const hs = holdersOn(x.c, m.day); return !!hs.length && hs.every((o) => o.p.dir || o.p.near); };
function proxyForm(x: At, m: Meeting): Block[] {
  const line = "______________________________", rows = (xs: string[]) => xs.map((s) => [s, ""]);
  return [{ t: "break" }, { t: "title", s: "Attendance slip", sub: `${called(m)} on ${fullDay(m.day)}` }, { t: "table", cols: [{ s: "", w: 40 }, { s: "", w: 60 }], rows: rows(["Name of the member or proxy", "Folio number", "Number of shares", "Signature"]) }, p("To be handed over at the entrance of the meeting."),
    { t: "break" }, { t: "title", s: "Proxy form", sub: "Form MGT-11, section 105(6) of the Companies Act, 2013 and rule 19(3) of the Management Rules: to be compared with the official form" }, p(`CIN: ${orGap(x.co.cin, "CIN")}\nCompany: ${x.name}\nRegistered office: ${orGap(x.co.office, "address of the registered office")}`), { t: "table", cols: [{ s: "", w: 40 }, { s: "", w: 60 }], rows: rows(["Name of the member", "Registered address", "E-mail", "Folio number or client ID, DP ID"]) },
    p("I / we, the member(s) of ____________ shares of this company, appoint"), ...[1, 2].map((n): Block => ({ t: "n", no: `${n}.`, s: `Name ${line}  Address ${line}\nE-mail ${line}  Signature ${line}${n === 1 ? ", or in their absence" : ""}` })), p(`as my / our proxy to attend and vote (on a poll) for me / us at the ${called(m)} of the company on ${fullDay(m.day)} at ${clock(m.time)} at ${placeOf(x, m)}, and at any adjourned meeting, on these resolutions:`),
    ...m.items.map((i, k): Block => ({ t: "n", no: `${k + 1}.`, s: titleOf(i, x) })), p("Signed on ____________"), { t: "signs", who: [["Signature of the member", "Revenue stamp to be affixed here"], ["Signature of the proxy holder(s)"]] }, { t: "p", s: "This form has to be filled in and reach the registered office at least 48 hours before the meeting begins.", small: true }];
}
function membersNotice(x: At, m: Meeting): Doc {
  const usual = m.items.filter((i) => !ITEMS[i.k]?.special), special = m.items.filter((i) => ITEMS[i.k]?.special); let n = 0, k = 0;
  return papers(x, m, m.kind === "agm" ? `Notice AGM ${m.no}` : "Notice EGM", [
    { t: "title", s: `Notice of the ${called(m)}` }, p(`Day of the notice: ${longDay(m.sent, "day on which the notice goes out")}`), p("To the members, the directors and the auditor of the company"), p(`Notice is given that the ${called(m)} of ${x.name} will be held on ${fullDay(m.day)} at ${clock(m.time)} at ${placeOf(x, m)}.`),
    ...(usual.length || m.kind === "agm" ? [h("Ordinary business"), ...usual.map((i): Block => ({ t: "n", no: `${++n}.`, s: `${titleOf(i, x)}.` })), ...(usual.length ? [] : [p(gap("items of the ordinary business"))])] : []),
    ...(special.length || m.kind === "egm" ? [h("Special business"), ...special.flatMap((i): Block[] => [{ t: "n", no: `${++n}.`, s: `${titleOf(i, x)}. To consider and, if thought fit, to pass this as ${isSpecialVote(i) ? "a special" : "an ordinary"} resolution:` }, ...put(resolutionOf(i, x))]), ...(special.length ? [] : [p(gap("items of the special business"))])] : []),
    h("Notes"), { t: "n", no: `${++k}.`, s: "**A member who may attend and vote may appoint a proxy to attend and vote in the member's place; the proxy need not be a member.** The proxy form has to reach the registered office at least 48 hours before the meeting." }, ...(m.kind === "agm" ? [{ t: "n", no: `${++k}.`, s: `The financial statements for the year ended ${yearEnd(m.y)}, the report of the Board and the report of the auditor go with this notice.` } as Block] : []),
    ...(special.length ? [{ t: "n", no: `${++k}.`, s: "The statement of facts on the special business is enclosed (section 102)." } as Block] : []), ...(family(x, m) ? [] : [{ t: "n", no: `${++k}.`, s: `A map of the way to the place of the meeting is enclosed. Landmark: ${gap("landmark, and the map")}.` } as Block]), ...(isShort(m) ? [{ t: "n", no: `${++k}.`, s: "The meeting is called at shorter notice. The written consent that section 101(1) asks for is on record." } as Block] : []),
    p("By order of the Board"), { t: "signs", who: [signLines(signersOf(x, m.day)[0], [`Place: ${BY_HAND}`])] },
    ...(special.length ? [{ t: "break" } as Block, { t: "title", s: "Statement of facts on the special business", sub: "Section 102 of the Companies Act, 2013" } as Block, ...special.flatMap((i): Block[] => [h(`Item ${m.items.indexOf(i) + 1 + (usual.length - m.items.slice(0, m.items.indexOf(i)).filter((o) => !ITEMS[o.k]?.special).length)}: ${titleOf(i, x)}`), p(noteOf(i, x))])] : []), ...proxyForm({ ...x, m: { ...m, items: [...usual, ...special] } }, { ...m, items: [...usual, ...special] }),
  ]);
}
const VOTED: Record<string, string> = { all: "unanimously", most: "by the majority that the law asks for", poll: "by a poll" };
/** The word of the auditor is read out only where it holds a remark; nobody but the auditor can say so, so it is asked. */
function auditorSaid(x: PaperIn, m: Meeting): string { const a = x.yearOf(m.y).ask.remarks; return a?.a === "no" ? "The report of the auditor holds no qualification and no adverse remark." : a ? `The remarks of the auditor were read out: ${orGap(a.t, "the remarks")}` : gap("whether the report of the auditor holds a qualification or an adverse remark"); }

function membersMinutes(x: At, m: Meeting): Doc {
  const hs = holdersOn(x.c, m.day), all = hs.reduce((a, o) => a + o.n, 0), came = m.came.flatMap((r) => { const o = hs.find((q) => q.p.id === r.id); return o ? [{ ...o, by: r.by }] : []; }), self = came.filter((r) => r.by !== "proxy"), proxy = came.filter((r) => r.by === "proxy"), sum = (xs: { n: number }[]) => xs.reduce((a, o) => a + o.n, 0), dirs = m.here.flatMap((id) => { const q = personOf(x.c, id); return q ? [q] : []; }), chair = personOf(x.c, m.chair); let n = 0;
  if (x.co.opc) return papers(x, m, "Resolution of the only member", [
    { t: "title", s: "Resolution of the only member" }, p(`I, ${hs[0]?.p.name ?? gap("name of the member")}, the only member of ${x.name}, decide under section 122(3) of the Companies Act, 2013:`), ...m.items.flatMap((i): Block[] => [h(`${++n}. ${titleOf(i, x)}`), ...put(resolutionOf(i, x))]),
    p(`This resolution is communicated to the company and entered in the minute book, signed and dated on ${longDay(m.kept, "day on which it is entered and signed")}. That day counts as the day of the meeting.`), { t: "signs", who: [[hs[0]?.p.name ?? gap("name of the member"), "Only member"]] },
  ]);
  return papers(x, m, m.kind === "agm" ? `Minutes AGM ${m.no}` : "Minutes EGM", [
    { t: "title", s: `Minutes of the ${called(m)}`, sub: `held on ${fullDay(m.day)} at ${placeOf(x, m)}` }, p(`The meeting began at ${clock(m.time)} and ended at ${clockStop(m.end, "time of the end")}`), p(dirs.length ? "Directors present:" : gap("directors who were present")), ...(dirs.length ? [presence(dirs.map((d) => [d, d.id === m.chair ? "in the chair" : ""]))] : []), ...(m.auditor || m.guests ? [p(`In attendance: ${[m.auditor ? "the auditor or their representative" : "", m.guests].filter(Boolean).join("; ")}`)] : []),
    p(came.length ? "Members present:" : gap("members who were present")), ...(came.length ? [{ t: "table", cols: [{ s: "Name", w: 40 }, { s: "Present", w: 24 }, { s: "Shares", w: 18, right: true }, { s: "Part", w: 18, right: true }], rows: came.map((r) => [r.p.name, { self: "in person", rep: "by representative", proxy: "by proxy" }[r.by], num(r.n), share(r.bp)]) } as Block] : []),
    h(`${++n}. Chair and quorum`), p(`${chair?.name ?? gap("who was in the chair")} was chosen to take the chair. ${self.length} ${self.length === 1 ? "member was" : "members were"} present in person or by representative with ${num(sum(self))} shares${proxy.length ? `, and ${proxy.length} by proxy with ${num(sum(proxy))} shares` : ""}, together ${all ? share(Math.round(((sum(self) + sum(proxy)) * 10_000) / all)) : gap("part")} of all shares. The chairperson declared that the quorum was complete.`),
    h(`${++n}. Notice and documents`), p(`The notice of the meeting was taken as read with the consent of the members. The registers and documents that the law names were open for inspection.${m.kind === "agm" ? ` ${auditorSaid(x, m)}` : ""}`),
    ...m.items.flatMap((i): Block[] => [h(`${++n}. ${titleOf(i, x)}`), p(`As ${isSpecialVote(i) ? "a special" : "an ordinary"} resolution:`), ...put(resolutionOf(i, x)), p(`Proposed by ${personOf(x.c, i.f.prop)?.name ?? gap("who proposed it")}, seconded by ${personOf(x.c, i.f.sec)?.name ?? gap("who seconded it")}. The resolution was carried ${VOTED[i.f.voted] ?? gap("unanimously or by which majority")}.`)]), ...(m.items.length ? [] : [p(gap("what was decided"))]),
    h(`${++n}. End of the meeting`), p(`The chairperson thanked the members and closed the meeting at ${clockStop(m.end, "time of the end")}`), p(`Entered in the minute book on ${longDay(m.kept, "day of the entry, within 30 days")}.`), { t: "signs", who: [[...signLines(chair), "Chairperson", `Place: ${BY_HAND}`, `Date: ${BY_HAND}`]] },
  ]);
}
/** One page for every member to sign. */
function consent(x: At, m: Meeting): Doc {
  const hs = holdersOn(x.c, m.day), one = (name: string, n: string, i: number): Block[] => [...(i ? [{ t: "break" } as Block] : []), { t: "title", s: "Consent to a shorter notice" }, p(`I, ${name}, holding ${n} equity shares, agree under section 101(1) of the Companies Act, 2013 that the ${called(m)} of ${x.name} on ${longDay(m.day)} is held at shorter notice${m.kind === "agm" ? ", and under section 136(1) that the financial statements are sent less than 21 days before it" : ""}.`), { t: "signs", who: [[name, "Member", "Date: ______________"]] }];
  return papers(x, m, `Consent shorter notice ${m.kind === "agm" ? "AGM" : "EGM"}`, hs.length ? hs.flatMap((o, i) => one(o.p.name, num(o.n), i)) : one(gap("name of the member"), gap("number of shares"), 0));
}

/** The papers a meeting has. A One Person Company decides in writing: no notice. */
export const papersOf = (x: Pick<PaperIn, "co" | "c">, m: Meeting): PaperKind[] => (m.kind === "board" ? (alone(x, m.day) ? ["minutes"] : ["notice", "minutes"]) : x.co.opc ? ["minutes"] : ["notice", ...(isShort(m) ? ["consent" as const] : []), "minutes"]);
export function meetingDoc(x: PaperIn, m: Meeting, what: PaperKind): Doc | null {
  if (!papersOf(x, m).includes(what)) return null; const at: At = { ...x, m };
  return what === "consent" ? consent(at, m) : m.kind === "board" ? (what === "notice" ? boardNotice(at, m) : boardMinutes(at, m)) : what === "notice" ? membersNotice(at, m) : membersMinutes(at, m);
}

/* ---------------- what does not fit ---------------- */

const HOLIDAYS: Record<string, Say> = { "01-26": w("Republic Day", "गणतंत्र दिवस"), "08-15": w("Independence Day", "स्वतंत्रता दिवस"), "10-02": w("Gandhi Jayanti", "गांधी जयंती") };
/** What the law or the standards would find wrong with a meeting as it is written down. */
export function checkMeeting(x: PaperIn, m: Meeting): Say[] {
  const out: Say[] = [], members = m.kind !== "board", all = directorsOn(x.c.people, m.day), here = all.filter((d) => m.here.includes(d.id)).length, need = Math.max(2, Math.ceil(all.length / 3)), solo = alone(x, m.day) || (members && x.co.opc), by = noticeBy(m), en = (d: string) => daySay(d).en, hi = (d: string) => daySay(d).hi;
  if (solo) return m.items.length ? out : [w("Write down what is decided.", "लिखें कि क्या तय हुआ।")];
  if (!m.items.length) out.push(w("The agenda is empty.", "Agenda ख़ाली है।")); if (!all.length) out.push(w("No director was in office on that day. Add them under “People and shares”.", "उस दिन कोई director नहीं था। “लोग और share” में जोड़ें।"));
  if (isShort(m)) out.push(members ? w(`The notice needs ${noticeDays(m)} clear days: it should have gone out by ${en(by)}. A yearly meeting at shorter notice needs the consent of 95 % of the members who may vote; the draft for it is here.`, `Notice के लिए ${noticeDays(m)} पूरे दिन चाहिए: ${hi(by)} तक निकलना था। कम दिन के notice पर 95 % members की लिखित हाँ चाहिए; उसका मसौदा यहीं है।`) : w(`The notice needs ${noticeDays(m)} days: it should have gone out by ${en(by)}. Shorter only for urgent business; then a majority of all directors has to approve what was decided.`, `Notice के लिए ${noticeDays(m)} दिन चाहिए: ${hi(by)} तक निकलना था। कम दिन सिर्फ़ ज़रूरी काम के लिए; तब सभी directors में से ज़्यादातर की मंज़ूरी चाहिए।`));
  else if (!m.sent && !m.held) out.push(w(`The notice has to go out by ${en(by)}${m.post ? "" : ", or two days earlier by post"}.`, `Notice ${hi(by)} तक निकल जाना चाहिए${m.post ? "" : ", डाक से हो तो दो दिन और पहले"}।`));
  if (m.kind === "agm" && HOLIDAYS[m.day.slice(5)]) out.push(w(`${HOLIDAYS[m.day.slice(5)].en} is a national holiday: the yearly meeting cannot be held on it.`, `${HOLIDAYS[m.day.slice(5)].hi} राष्ट्रीय छुट्टी है: उस दिन सालाना meeting नहीं हो सकती।`)); if (m.kind === "agm" && m.time && (m.time < "09:00" || m.time > "18:00")) out.push(w("The yearly meeting begins between 9 a.m. and 6 p.m.", "सालाना meeting सुबह 9 से शाम 6 के बीच शुरू होती है।"));
  if (members && m.place && x.co.office && m.place !== x.co.office) out.push(w("Not at the registered office: it has to be in the same city, town or village, or every member agrees beforehand.", "जगह registered office नहीं है: वह उसी शहर या गाँव में हो, या हर member पहले से हाँ कहे।"));
  if (m.held && !members && m.here.length && here < need) out.push(w(`No quorum: ${here} came, ${need} are needed.`, `Quorum पूरा नहीं: ${here} आए, ${need} चाहिए।`));
  if (m.held && members) { const n = m.came.filter((r) => r.by !== "proxy").length; if (m.came.length && n < 2) out.push(w("No quorum: two members have to be there in person. Proxies do not count.", "Quorum पूरा नहीं: दो members ख़ुद मौजूद हों। Proxy नहीं गिने जाते।")); if (m.items.some(isSpecialVote)) out.push(w(`A special resolution goes to the Registrar in form MGT-14 by ${en(addDays(m.day, CO_DAYS.mgt14 - 1))}.`, `Special resolution form MGT-14 में ${hi(addDays(m.day, CO_DAYS.mgt14 - 1))} तक Registrar को जाता है।`)); }
  if (m.held && !m.kept) out.push(w(`The minutes have to stand in the minute book by ${en(addDays(m.day, CO_DAYS.kept - 1))}.`, `Minutes ${hi(addDays(m.day, CO_DAYS.kept - 1))} तक minute book में लिखे जाने चाहिए।`)); else if (m.kept && daysIn(m.day, m.kept) - 1 > CO_DAYS.kept) out.push(w("The minutes were entered later than 30 days after the meeting.", "Minutes meeting के 30 दिन बाद लिखे गए।"));
  return out;
}
