import "server-only";
// Filing GSTR-1 and GSTR-3B from the app (owner, 28 Dec 2026), step by step: connect with an OTP → send the figures → hold them against
// what the portal shows → the owner's clear yes and a second OTP → filed, with the ARN. Which provider is behind it: lib/gst-provider.ts
// (OFF without its keys). The figures and the comparison: lib/gst-filing.ts. Called only by /api/mobile/gst/filing.
//
// What must hold:
//  · only the signed-in owner of the account, only for the GSTIN in their settings, only by their own tap and OTP. No staff login, no
//    schedule, no AI Manager comes here (checked in the route);
//  · the GST portal's password is never asked. OTPs and the PAN are passed on, never kept, never logged. The provider's session is kept
//    sealed and never goes to a browser;
//  · the figures are always made here from the books, never taken from the browser;
//  · no return is filed twice: one row per GSTIN + return + month, and only the request that turns "ready" into "filing" may file. When no
//    clear answer comes the row stays "unsure" until the portal's own list of filed returns says yes or no. A filed row is closed.
import crypto from "node:crypto";
import { cleanPan, compare1, compare3b, due3b, errorSay, isCompany, isPaid, lock3b, type Due3b, type Fix, type R1, type R3b, type ReturnKind, type ReturnState, type Same } from "@/lib/gst-filing";
import { gstProvider, type Answer, type FiledNote, type GstProvider } from "@/lib/gst-provider";
import type { Say } from "@/lib/gst";
import { istDay } from "@/lib/jewellery-server";
import { seal, unseal } from "@/lib/merchant-pay";
import { restAsService } from "@/lib/poster-server";

const now = () => new Date().toISOString();
const before = (ms: number) => new Date(Date.now() - ms).toISOString();
const older = (at: string | null, ms: number) => !!at && Date.now() - Date.parse(at) > ms;
const say = (en: string, hi: string): Say => ({ en, hi });
type Raw = Record<string, unknown>;
export type Done = { ok: true; row?: ReturnRow; note?: Say } | { ok: false; say: Say; status: number };
const no = (en: string, hi: string, status = 400): Done => ({ ok: false, say: say(en, hi), status });
const OFF = () => no("Direct filing is not switched on yet.", "सीधे return भरना अभी चालू नहीं है।", 409);
const CONNECT = () => no("Connect with the GST portal first, with an OTP.", "पहले OTP से GST portal से जोड़ें।", 409);
const LATER = () => no("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502);
const MISSING = () => no("Send the figures first.", "पहले आँकड़े भेजें।", 409);
/** An answer that was not a yes, in plain words. No answer at all has its own. */
const heard = (a: { code: string; message: string }): Say => (a.code === "NET" || a.code === "?" || /^HTTP5/.test(a.code) ? say("The GST portal did not answer. Try again after some time.", "GST portal ने जवाब नहीं दिया। थोड़ी देर बाद कोशिश करें।")
  : a.code === "PROVIDER" ? say("The filing service is not available now. Please tell Shubhora support.", "Return भरने वाली service अभी नहीं चल रही। कृपया Shubhora support को बताएँ।") : errorSay(a.code, a.message));

/* ---------------- the connection of a GSTIN ---------------- */

type Link = { gstin: string; username: string; test: boolean; session: string | null; session_until: string | null; otp_at: string | null; otp_day: string | null; otp_count: number };
/** The secrets helper's own name for this part (lib/merchant-pay.ts). */
const SEAL = "gst-filing";
const linkOf = async (o: string) => (await restAsService<Link[]>(`ms_gst_links?owner_id=eq.${o}&select=gstin,username,test,session,session_until,otp_at,otp_day,otp_count`)).data?.[0] ?? null;
const patchLink = (o: string, patch: Partial<Link>) => restAsService(`ms_gst_links?owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...patch, updated_at: now() }) });
const live = (l: Link | null, gstin: string, test: boolean) => !!l?.session && l.gstin === gstin && l.test === test && !!l.session_until && Date.parse(l.session_until) > Date.now() + 60_000;
async function sessionOf(o: string, gstin: string, p: GstProvider): Promise<string | null> { const l = await linkOf(o); return l?.session && live(l, gstin, p.test) ? unseal(l.session, SEAL) : null; }
/** The connection ended on the other side: forget it here too, so that the page asks for a new OTP. */
async function heardBy<T>(o: string, a: Answer<T>): Promise<Answer<T>> { if (!a.ok && a.code === "SESSION") await patchLink(o, { session: null, session_until: null }); return a; }
/** OTPs go to a real person's phone: half a minute between two, so many in a day, and only the request that moves the time on may ask. */
const OTPS_A_DAY = 15;
async function mayAskOtp(o: string, l: Link | null): Promise<Done | null> {
  const day = istDay(), n = l?.otp_day === day ? l.otp_count : 0;
  if (n >= OTPS_A_DAY) return no("Too many OTPs were asked for today. Try again tomorrow, or file on the GST portal.", "आज बहुत बार OTP माँगा गया। कल फिर कोशिश करें, या GST portal पर भरें।", 429);
  const r = await restAsService<{ owner_id: string }[]>(`ms_gst_links?owner_id=eq.${o}&or=(otp_at.is.null,otp_at.lt.${before(30_000)})&select=owner_id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ otp_at: now(), otp_day: day, otp_count: n + 1 }) });
  return r.ok && r.data?.length === 1 ? null : no("An OTP was asked for just now. Wait half a minute.", "OTP अभी-अभी माँगा गया है। आधा मिनट रुकें।", 429);
}

export async function askOtp(o: string, gstin: string, name: unknown): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const username = String(name ?? "").trim();
  if (!/^[A-Za-z0-9._@-]{3,50}$/.test(username)) return no("Write the user name you use on the GST portal. Never write its password here.", "GST portal वाला अपना user name लिखें। उसका password यहाँ कभी न लिखें।");
  const had = await linkOf(o);
  if (had) { const wait = await mayAskOtp(o, had); if (wait) return wait; if (!(await patchLink(o, { gstin, username, test: p.test, session: null, session_until: null })).ok) return LATER(); }
  else if (!(await restAsService("ms_gst_links", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: o, gstin, username, test: p.test, otp_at: now(), otp_day: istDay(), otp_count: 1 }) })).ok) return LATER();
  const a = await p.askOtp(username, gstin);
  return a.ok ? { ok: true } : { ok: false, say: heard(a), status: 409 };
}
export async function connect(o: string, gstin: string, code: unknown): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const otp = String(code ?? "").trim(), l = await linkOf(o);
  if (!/^\d{4,8}$/.test(otp)) return no("Write the OTP that came on your mobile and e-mail.", "मोबाइल और e-mail पर आया OTP लिखें।");
  if (!l || l.gstin !== gstin || l.test !== p.test) return no("Ask for the OTP again.", "OTP दोबारा माँगें।", 409);
  const a = await p.confirmOtp(l.username, gstin, otp);
  if (!a.ok) return a.code === "SESSION" || /otp/i.test(a.message) ? no("This OTP was not accepted. Ask for a new one.", "यह OTP नहीं माना गया। नया OTP माँगें।", 409) : { ok: false, say: heard(a), status: 409 };
  const session = seal(a.data.session, SEAL);
  return session && (await patchLink(o, { session, session_until: new Date(a.data.until).toISOString() })).ok ? { ok: true } : LATER();
}
export async function disconnect(o: string): Promise<Done> {
  const p = gstProvider(), l = await linkOf(o), session = l?.session ? unseal(l.session, SEAL) : null;
  if (p && session && l?.test === p.test) await p.logout(session).catch(() => undefined);
  return !l || (await patchLink(o, { session: null, session_until: null })).ok ? { ok: true } : LATER();
}

/* ---------------- one return ---------------- */

export type ReturnRow = {
  id: string; owner_id: string; gstin: string; kind: ReturnKind; month: string; test: boolean; state: ReturnState; nil: boolean; step: "" | "save" | "proceed"; ref: string; sent: Raw | null; hash: string; seen: string;
  rows: Same[] | null; due: Due3b | null; errors: Say[] | null; sent_at: string | null; tried_at: string | null; ack: string; arn: string; filed_on: string | null; filed_by_name: string; updated_at: string;
};
const COLS = "id,owner_id,gstin,kind,month,test,state,nil,step,ref,sent,hash,seen,rows,due,errors,sent_at,tried_at,ack,arn,filed_on,filed_by_name,updated_at";
const print = (v: unknown) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 40);
/** The books this return is made from: another bill, another figure = another print. */
export const hashOf = (r: { nil: boolean; json: Raw }) => print([r.nil, r.json]);
const rowOf = async (gstin: string, kind: ReturnKind, month: string, test: boolean) => { const r = await restAsService<ReturnRow[]>(`ms_gst_returns?gstin=eq.${gstin}&kind=eq.${kind}&month=eq.${month}&test=is.${test}&select=${COLS}`); return r.ok ? r.data?.[0] ?? null : undefined; };
/** Changes the row only while it still is as `where` says. null = somebody else was first (or the database did not answer). */
async function change(id: string, where: string, patch: Partial<ReturnRow>): Promise<ReturnRow | null> {
  const r = await restAsService<ReturnRow[]>(`ms_gst_returns?id=eq.${id}&${where}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: now() }) });
  return r.ok ? r.data?.[0] ?? null : null;
}
/** The row of this return, made on first use. A row of another account with the same GSTIN is never touched. */
async function claim(o: string, gstin: string, kind: ReturnKind, month: string, test: boolean): Promise<ReturnRow | Done> {
  let row = await rowOf(gstin, kind, month, test);
  if (row === null) {
    await restAsService("ms_gst_returns?on_conflict=gstin,kind,month,test", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, gstin, kind, month, test }) });
    row = await rowOf(gstin, kind, month, test);
  }
  if (!row) return LATER();
  return row.owner_id === o ? row : no("This return is being filed from another account with the same GSTIN.", "यह return इसी GSTIN वाले किसी दूसरे account से भरी जा रही है।", 409);
}
const isRow = (x: ReturnRow | Done): x is ReturnRow => "state" in x;
const STANDS: Partial<Record<ReturnState, Say>> = {
  filed: say("This return is already filed. It cannot be changed from here.", "यह return भरी जा चुकी है। यहाँ से बदली नहीं जा सकती।"),
  filing: say("This return is being filed just now.", "यह return अभी भरी जा रही है।"),
  unsure: say("It is not known yet whether this return was filed. Press “Is it filed?” first.", "अभी पता नहीं कि यह return भरी गई या नहीं। पहले “भरी गई क्या?” दबाएँ।"),
  sending: say("The figures are being sent just now. Wait a little.", "आँकड़े अभी भेजे जा रहे हैं। थोड़ा रुकें।"),
};
const stands = (s: ReturnState): Done => ({ ok: false, say: STANDS[s] ?? say("This is not possible now. Open the page again.", "यह अभी नहीं हो सकता। Page दोबारा खोलें।"), status: 409 });
const WAS_FILED = say("This return was already filed on the GST portal.", "यह return GST portal पर पहले ही भरी जा चुकी थी।");
const R1_FIRST = say("GSTR-1 of this month must be filed first. The portal takes the sales of GSTR-3B from it.", "पहले इस महीने की GSTR-1 भरनी होगी। Portal, GSTR-3B की बिक्री उसी से लेता है।");
/** The GST system did not take the figures: its reasons are kept with the row and shown. */
const refuse = async (row: ReturnRow, errors: Say[]): Promise<Done> => { const r = await change(row.id, "state=eq.sending", { state: "refused", step: "", ref: "", errors: errors.slice(0, 20) }); return r ? { ok: true, row: r } : LATER(); };

/** Step 1: the figures go to the GST system. Nothing is filed by this. */
export async function sendReturn(o: string, gstin: string, kind: ReturnKind, month: string, built: { r1: R1; r3: R3b }): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const r = kind === "gstr1" ? built.r1 : built.r3;
  if (r.stops.length) return no("Put right first what is listed under “Before you file”.", "पहले “भरने से पहले” में लिखी बातें ठीक करें।", 409);
  const s = await sessionOf(o, gstin, p); if (!s) return CONNECT();
  const had = await claim(o, gstin, kind, month, p.test); if (!isRow(had)) return had;
  // A sending that hangs for two minutes may be started again; it only writes the same figures once more.
  const row = await change(had.id, `owner_id=eq.${o}&or=(state.in.(new,refused,ready,differs),and(state.eq.sending,updated_at.lt.${before(120_000)}))`, { state: "sending", step: "save", ref: "", nil: r.nil, hash: hashOf(r), sent: null, rows: null, seen: "", due: null, errors: null, sent_at: now() });
  if (!row) { const at = await rowOf(gstin, kind, month, p.test); return at ? stands(at.state) : LATER(); }
  // Filed there already, by the CA for example? Then there is nothing to send.
  const there = await heardBy(o, await p.filed(s, kind, month)); if (!there.ok) return refuse(row, [heard(there)]);
  if (there.data) { const d = await close(row, there.data, ""); return d ? { ok: true, row: d, note: WAS_FILED } : LATER(); }

  let sent: Raw = {}, a: Answer<{ ref: string }>;
  if (kind === "gstr3b") {
    const auto = await heardBy(o, await p.auto3b(s, month)); if (!auto.ok) return refuse(row, [auto.code === "RT-R3BQ1004" ? R1_FIRST : heard(auto)]);
    const l = lock3b(r.json, auto.data); if (!l.r1) return refuse(row, [R1_FIRST]);
    // A month that is nil here must be nil there: credit waiting on the portal is money the owner would lose.
    const idle = !l.rows.some((x) => x.portal);
    if (r.nil ? !idle : !l.ok) { const d = await change(row.id, "state=eq.sending", { state: "differs", step: "", rows: l.rows }); return d ? { ok: true, row: d } : LATER(); }
    if (r.nil) { const d = await change(row.id, "state=eq.sending", { state: "ready", step: "", rows: [], sent }); return d ? { ok: true, row: d } : LATER(); }
    sent = l.json;
    // Its tax is paid there already (by the CA, or after an earlier sending)? Then the portal takes no new figures: they are only compared.
    const held = await heardBy(o, await p.read(s, kind, month)); if (!held.ok && !(held.sure && held.code !== "SESSION")) return refuse(row, [heard(held)]);
    if (held.ok && isPaid(due3b(held.data))) { const d = await change(row.id, "state=eq.sending", { sent }); return d ? hold(o, p, s, d, held) : LATER(); }
    a = await heardBy(o, await p.save(s, kind, month, l.json));
  } else { sent = r.nil ? {} : (built.r1.secs as Raw); a = await heardBy(o, r.nil ? await p.proceed(s, month, gstin, true) : await p.save(s, kind, month, r.json)); }
  if (!a.ok) {
    if (a.code === "READY" && r.nil) { const d = await change(row.id, "state=eq.sending", { sent }); return d ? hold(o, p, s, d) : LATER(); }
    return refuse(row, [heard(a)]);
  }
  const d = await change(row.id, "state=eq.sending", { ref: a.data.ref, step: kind === "gstr1" && r.nil ? "proceed" : "save", sent });
  return d ? { ok: true, row: d } : LATER();
}

/** Reads what the portal holds now and puts it beside what was sent. */
async function hold(o: string, p: GstProvider, s: string, row: ReturnRow, read?: Answer<Raw>): Promise<Done> {
  const got = read ?? await heardBy(o, await p.read(s, row.kind, row.month));
  // A nil month may simply have nothing to read there.
  if (!got.ok && !(row.nil && got.sure && got.code !== "SESSION")) return { ok: false, say: heard(got), status: 409 };
  const back = got.ok ? got.data : {}, sent = row.nil ? {} : row.sent ?? {}, c = row.kind === "gstr1" ? compare1(sent as R1["secs"], back) : compare3b(sent, back), ok = row.nil ? !c.rows.length : c.ok;
  const d = await change(row.id, "state=in.(sending,ready,differs)", { state: ok ? "ready" : "differs", step: "", ref: "", rows: c.rows, seen: seenOf(row.kind, back), due: row.kind === "gstr3b" && !row.nil ? due3b(back) : null, errors: null });
  return d ? { ok: true, row: d } : LATER();
}
/** Only the figures of the return: the payment and the late fee of a GSTR-3B move on by themselves. */
function seenOf(kind: ReturnKind, back: Raw): string {
  if (kind === "gstr3b") return print([back.sup_details, back.inter_sup, back.itc_elg, back.inward_sup]);
  return print((Array.isArray(back.sec_sum) ? (back.sec_sum as Raw[]) : []).map((x) => [x.sec_nm, x.ttl_rec, x.ttl_tax, x.ttl_val, x.ttl_igst, x.ttl_cgst, x.ttl_sgst, x.ttl_cess, x.ttl_nilsup_amt, x.ttl_expt_amt, x.ttl_ngsup_amt, x.ttl_doc_issued, x.net_doc_issued]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
}

/** Step 2: how far the GST system is; when it is done, the comparison. Asked again and again while the page is open. */
export async function checkReturn(o: string, gstin: string, kind: ReturnKind, month: string): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const row = await rowOf(gstin, kind, month, p.test); if (!row || row.owner_id !== o) return MISSING();
  if (row.state !== "sending" && row.state !== "ready" && row.state !== "differs") return { ok: true, row };
  const s = await sessionOf(o, gstin, p); if (!s) return CONNECT();
  // GSTR-3B that differed before anything was sent, or is nil: only sending it again looks at the portal's own figures again.
  if (row.state !== "sending") return row.sent && !(row.nil && kind === "gstr3b") ? hold(o, p, s, row) : { ok: true, row };
  if (!row.ref) return older(row.updated_at, 120_000) ? refuse(row, [say("The figures did not reach the GST portal. Send them again.", "आँकड़े GST portal तक नहीं पहुँचे। दोबारा भेजें।")]) : { ok: true, row };
  const st = await heardBy(o, await p.status(s, month, row.ref)); if (!st.ok) return { ok: false, say: heard(st), status: 409 };
  if (st.data.state === "wait") return { ok: true, row };
  if (st.data.state === "wrong") return refuse(row, st.data.problems.length ? st.data.problems.map((x) => { const e = errorSay(x.code, x.message); return x.where ? say(`${x.where}: ${e.en}`, `${x.where}: ${e.hi}`) : e; }) : [say("The GST portal did not accept the figures, and gave no reason.", "GST portal ने आँकड़े नहीं माने, और कारण नहीं बताया।")]);
  if (kind === "gstr1" && row.step === "save") {
    const g = await heardBy(o, await p.proceed(s, month, gstin, false));
    if (g.ok) { const d = await change(row.id, `state=eq.sending&step=eq.save`, { step: "proceed", ref: g.data.ref }); return { ok: true, row: d ?? row }; }
    if (g.code !== "READY") return refuse(row, [heard(g)]);
  }
  return hold(o, p, s, row);
}

/** What must be true before the second OTP and again before filing. */
function mayFile(gstin: string, row: ReturnRow | null | undefined, o: string): Done | null {
  if (isCompany(gstin)) return no("A company signs its return with a digital signature (DSC), not with an OTP. Your figures are on the GST portal: file there.", "Company अपनी return पर OTP से नहीं, digital signature (DSC) से हस्ताक्षर करती है। आपके आँकड़े GST portal पर हैं: वहीं से भरें।", 409);
  if (!row || row.owner_id !== o) return MISSING();
  if (row.state === "differs") return no("The portal shows other figures than yours, so this cannot be filed from here.", "Portal पर आपके आँकड़ों से अलग आँकड़े हैं, इसलिए यहाँ से नहीं भरी जा सकती।", 409);
  if (row.state !== "ready") return row.state === "new" || row.state === "refused" ? MISSING() : stands(row.state);
  if (row.due && row.due.open > 0) return no("Tax is still to be paid on the GST portal. Pay it there, then press “Compare again”.", "GST portal पर tax भरना बाकी है। वहाँ भरें, फिर “दोबारा मिलाएँ” दबाएँ।", 409);
  return null;
}
const PAN = () => no("Write the PAN of the person who signs your returns (10 letters and digits).", "जो आपकी return पर हस्ताक्षर करते हैं, उनका PAN लिखें (10 अक्षर और अंक)।");

/** Step 3: the OTP that signs. */
export async function askFileOtp(o: string, gstin: string, kind: ReturnKind, month: string, panTyped: unknown): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const row = await rowOf(gstin, kind, month, p.test), stop = mayFile(gstin, row, o); if (stop) return stop;
  const pan = cleanPan(panTyped); if (!pan) return PAN();
  const s = await sessionOf(o, gstin, p); if (!s) return CONNECT();
  const wait = await mayAskOtp(o, await linkOf(o)); if (wait) return wait;
  const a = await heardBy(o, await p.askEvc(s, kind, pan));
  return a.ok ? { ok: true, row: row ?? undefined } : { ok: false, say: heard(a), status: 409 };
}

const ALREADY = /^(AUTH117|RET00009|RT_FIL_02)$/;
/** The portal's own list says it is filed: the ARN and the date it gives are kept, and the row is closed. by = who filed it from here. */
const close = (row: ReturnRow, x: FiledNote, by: string) => change(row.id, "state=neq.filed", { state: "filed", step: "", ref: "", errors: null, arn: x.arn, filed_on: x.day || null, filed_by_name: by });

/** Step 4: filing. `built` is made from the books at this moment. */
export async function fileReturn(o: string, gstin: string, who: string, kind: ReturnKind, month: string, x: { pan: unknown; otp: unknown; yes: unknown }, built: { r1: R1; r3: R3b }): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const row = await rowOf(gstin, kind, month, p.test), stop = mayFile(gstin, row, o); if (stop || !row) return stop ?? MISSING();
  const pan = cleanPan(x.pan), otp = String(x.otp ?? "").trim(), r = kind === "gstr1" ? built.r1 : built.r3;
  if (x.yes !== true) return no("Tick your yes first.", "पहले अपनी हाँ पर निशान लगाएँ।");
  if (!pan) return PAN();
  if (!/^\d{4,8}$/.test(otp)) return no("Write the OTP that came for filing.", "Return भरने के लिए आया OTP लिखें।");
  if (r.stops.length || hashOf(r) !== row.hash) return no("Your bills or purchases have changed since the figures were sent. Send them again.", "आँकड़े भेजने के बाद आपके बिल या ख़रीद बदल गए हैं। दोबारा भेजें।", 409);
  const s = await sessionOf(o, gstin, p); if (!s) return CONNECT();
  // Is it there already? And does the portal still show what the owner said yes to?
  const at = await heardBy(o, await p.filed(s, kind, month)); if (!at.ok) return { ok: false, say: heard(at), status: 409 };
  if (at.data) { const d = await close(row, at.data, ""); return d ? { ok: true, row: d, note: WAS_FILED } : LATER(); }
  let seen: Raw | null = null;
  const moved = () => no("The figures on the portal have changed. Look at them again before you file.", "Portal के आँकड़े बदल गए हैं। भरने से पहले दोबारा देखें।", 409);
  if (row.nil) {
    // Still nothing there? A bill or some credit that came in since means that this month is not nil.
    const got = await heardBy(o, kind === "gstr1" ? await p.read(s, kind, month) : await p.auto3b(s, month));
    if (!got.ok && !(kind === "gstr1" && got.sure && got.code !== "SESSION")) return { ok: false, say: heard(got), status: 409 };
    const there = !got.ok ? [] : (kind === "gstr1" ? compare1({}, got.data) : lock3b(r.json, got.data)).rows.filter((l) => l.portal || !l.ok);
    if (there.length) return (await change(row.id, "state=eq.ready", { state: "differs", rows: there })) ? moved() : LATER();
  } else {
    const got = await heardBy(o, await p.read(s, kind, month)); if (!got.ok) return { ok: false, say: heard(got), status: 409 };
    seen = got.data;
    if (seenOf(kind, seen) !== row.seen || (kind === "gstr3b" && due3b(seen).open > 0)) { const h = await hold(o, p, s, row); return h.ok ? moved() : h; }
  }
  // The lock: of two taps, two phones or two servers only one gets the row from "ready" to "filing".
  const mine = await change(row.id, `state=eq.ready&hash=eq.${row.hash}&seen=eq.${row.seen}`, { state: "filing", tried_at: now() });
  if (!mine) { const n = await rowOf(gstin, kind, month, p.test); return n ? stands(n.state) : LATER(); }
  const a = await heardBy(o, await p.file(s, kind, month, gstin, pan, otp, seen));
  if (a.ok) {
    let d: ReturnRow | null = null;
    for (let n = 0; n < 3 && !d; n++) d = await change(row.id, "state=eq.filing", { state: "filed", step: "", ref: "", errors: null, ack: a.data.ack.slice(0, 40), filed_on: istDay(), filed_by_name: who }).catch(() => null);
    if (!d) { console.error("[gst-filing] filed, but the row was not written", kind, month); return { ok: true, row: mine, note: say("Filed. Press “Is it filed?” to keep the ARN here.", "Return भर दी गई। ARN यहाँ रखने के लिए “भरी गई क्या?” दबाएँ।") }; }
    const f = await p.filed(s, kind, month).catch(() => null), withArn = f?.ok && f.data ? await change(row.id, "state=eq.filed", { arn: f.data.arn, filed_on: f.data.day || istDay() }).catch(() => null) : null;
    return { ok: true, row: withArn ?? d };
  }
  if (a.sure && !ALREADY.test(a.code)) {
    // A clear no (a wrong OTP, for example): nothing was filed, and it can be tried again.
    await change(row.id, "state=eq.filing", { state: "ready" });
    return { ok: false, say: /otp/i.test(a.message) ? say("This OTP was not accepted. Ask for a new one.", "यह OTP नहीं माना गया। नया OTP माँगें।") : heard(a), status: 409 };
  }
  const d = await change(row.id, "state=eq.filing", { state: "unsure" }), f = await p.filed(s, kind, month).catch(() => null);
  if (f?.ok && f.data) { const c = await close(d ?? mine, f.data, who); if (c) return { ok: true, row: c }; }
  return { ok: true, row: d ?? mine, note: say("No clear answer came from the GST portal. Do not file again. Press “Is it filed?” after some minutes.", "GST portal से साफ़ जवाब नहीं आया। दोबारा न भरें। कुछ मिनट बाद “भरी गई क्या?” दबाएँ।") };
}

/** Is it filed on the portal, from here or from anywhere? The only way out of "unsure", and it brings the ARN of a return filed by hand. */
export async function lookFiled(o: string, gstin: string, who: string, kind: ReturnKind, month: string): Promise<Done> {
  const p = gstProvider(); if (!p) return OFF();
  const s = await sessionOf(o, gstin, p); if (!s) return CONNECT();
  const row = await claim(o, gstin, kind, month, p.test); if (!isRow(row)) return row;
  if (row.state === "filed" && row.arn) return { ok: true, row };
  const a = await heardBy(o, await p.filed(s, kind, month)); if (!a.ok) return { ok: false, say: heard(a), status: 409 };
  const tried = row.state === "filing" || row.state === "unsure";
  if (a.data) { const d = row.state === "filed" ? await change(row.id, "state=eq.filed", { arn: a.data.arn, filed_on: a.data.day || row.filed_on }) : await close(row, a.data, tried ? who : ""); return d ? { ok: true, row: d } : LATER(); }
  if (row.state === "filed") return { ok: true, row, note: say("Filed. The portal does not show the ARN yet. Look again after some time.", "भर दी गई। Portal पर ARN अभी नहीं दिख रहा। थोड़ी देर बाद देखें।") };
  if (!tried) return { ok: true, row, note: say("Not filed on the GST portal yet.", "GST portal पर अभी नहीं भरी गई है।") };
  // Ten minutes, so that a filing that is slow over there is not started a second time.
  if (!row.tried_at || !older(row.tried_at, 600_000)) return { ok: true, row, note: say("The portal does not show it as filed yet. Look again ten minutes after you filed.", "Portal पर अभी भरी हुई नहीं दिखती। भरने के दस मिनट बाद दोबारा देखें।") };
  const d = await change(row.id, `state=in.(filing,unsure)&tried_at=eq.${encodeURIComponent(row.tried_at)}`, { state: "ready" });
  return d ? { ok: true, row: d, note: say("It was not filed. You can file it now, with a new OTP.", "यह भरी नहीं गई थी। अब नए OTP से भर सकते हैं।") } : LATER();
}

/* ---------------- for the page and for the rest of the app ---------------- */

/** What the browser may know of a row: not the reference, the fingerprints or what was sent. */
export type ReturnShown = Pick<ReturnRow, "state" | "nil" | "test" | "rows" | "due" | "errors" | "arn" | "ack" | "filed_on" | "filed_by_name" | "sent_at" | "tried_at"> & { /** the books were changed after the figures were sent; left out where the books were not read */ changed?: boolean };
export const shown = (row: ReturnRow, r?: { nil: boolean; json: Raw }): ReturnShown => ({ state: row.state, nil: row.nil, test: row.test, rows: row.rows, due: row.due, errors: row.errors, arn: row.arn, ack: row.ack, filed_on: row.filed_on, filed_by_name: row.filed_by_name, sent_at: row.sent_at, tried_at: row.tried_at, ...(r ? { changed: !!row.hash && row.hash !== hashOf(r) } : {}) });
/** What the page gets (/api/mobile/gst/filing). */
export type FilingSide = { nil: boolean; stops: Fix[]; looks: Fix[]; at: ReturnShown | null };
export type FilingView = {
  month: string; owner: boolean; on: boolean; /** the provider's test keys: nothing real is filed */ test: boolean; /** signs with a digital signature: the last step is on the GST portal */ company: boolean;
  /** the PAN inside one person's own GSTIN */ pan: string; link: FilingState["link"]; gstr1: FilingSide & { secs: R1["secs"] }; gstr3b: FilingSide;
};
export type FilingAnswer = { ok?: true; at?: ReturnShown; note?: Say; error?: string; hi?: string };
export type FilingState = { on: boolean; test: boolean; link: { username: string; until: string | null } | null; gstr1: ReturnRow | null; gstr3b: ReturnRow | null };
/** Where both returns of a month stand. Real rows are shown even when the provider is off; the connection only to the owner. */
export async function filingState(o: string, gstin: string, month: string, owner: boolean): Promise<FilingState> {
  const p = gstProvider(), test = p?.test ?? false;
  const [l, r] = await Promise.all([owner && p ? linkOf(o) : null, restAsService<ReturnRow[]>(`ms_gst_returns?owner_id=eq.${o}&gstin=eq.${gstin}&month=eq.${month}&test=is.${test}&select=${COLS}`)]);
  const rows = r.ok ? r.data ?? [] : [], mine = l && l.gstin === gstin && l.test === test ? l : null;
  return { on: !!p && r.ok, test, link: mine ? { username: mine.username, until: live(mine, gstin, test) ? mine.session_until : null } : null, gstr1: rows.find((x) => x.kind === "gstr1") ?? null, gstr3b: rows.find((x) => x.kind === "gstr3b") ?? null };
}
/** Months whose return is filed, or may be: what is in them is not changed from the app any more. null = it could not be read just now.
 *  Before migration 0143 there is no such table (404), and so no filed month. */
export async function closedMonths(o: string): Promise<(Record<ReturnKind, string[]> & { /** of these it is not known yet: "gstr1 2026-11" */ unsure: string[] }) | null> {
  const r = await restAsService<{ kind: ReturnKind; month: string; state: ReturnState }[]>(`ms_gst_returns?owner_id=eq.${o}&test=is.false&state=in.(filing,unsure,filed)&select=kind,month,state`).catch(() => null);
  if (!r || (!r.ok && r.status !== 404)) return null;
  const rows = r.ok && Array.isArray(r.data) ? r.data : [], of = (k: ReturnKind) => rows.filter((x) => x.kind === k).map((x) => x.month);
  return { gstr1: of("gstr1"), gstr3b: of("gstr3b"), unsure: rows.filter((x) => x.state !== "filed").map((x) => `${x.kind} ${x.month}`) };
}
