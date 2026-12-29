import "server-only";
// E-invoice (IRN + signed QR) and e-way bill straight from a bill (owner, 29 Dec 2026) — the database side and the steps. The rules are
// in lib/einvoice.ts and lib/eway.ts, the site in lib/gst-provider.ts (einvProvider), the address and transport of a bill in
// lib/gst-files.ts / lib/gst-server.ts (ms_bills.gov). Called only by /api/mobile/gst/einvoice.
//
// What must hold:
//  · OFF until the shop's own GSP credentials are whole (owner_prefs.crm.msGsp). The owner types them once; the client secret and the
//    password are kept sealed (AES-256-GCM, lib/merchant-pay.ts) and never go back to a browser or into a log;
//  · a bill gets one live IRN and one live e-way bill at a time (unique indexes of migration 0149): two taps make one;
//  · when no clear answer comes, nothing is tried again by itself: the row says "unsure" and "Look it up" asks the site;
//  · what came back is mirrored into ms_bills.gov.num (the bill prints it) and ms_bills.einv (GSTR-1 shows it as filled in by the portal);
//  · before migration 0149 the tables are missing (404): every step answers "off", the files work as before.
import { cancelIrnPayload, irnChecks, irnPayload, istDayOf, mayCancelIrn, numOfIrn, numWithoutIrn, okCancelReason, readIrnBack, sumsWrong, type IrnBack } from "@/lib/einvoice";
import { cancelEwbPayload, cleanVehicle, ewbByIrnPayload, ewbChecks, ewbNeeded, ewbPayload, mayCancelEwb, numOfEwb, numWithoutEwb, okEwbCancelReason, readEwbBack, readVehicleBack, vehicleMissing, vehiclePayload, type VehicleChange } from "@/lib/eway";
import { cleanGov, type Gov, type GovNum } from "@/lib/gst-files";
import { einvProvider, EINV_PROVIDER_NAMES, type Answer, type EinvProvider, type GspCreds } from "@/lib/gst-provider";
import { type GovSource } from "@/lib/gst-server";
import type { Say } from "@/lib/gst";
import { seal, unseal } from "@/lib/merchant-pay";
import { restAsService } from "@/lib/poster-server";
import { changeCrm, readCrm, type Crm } from "@/lib/shop-settings";

type Raw = Record<string, unknown>;
const now = () => new Date().toISOString();
const say = (en: string, hi: string): Say => ({ en, hi });
export type Done<T = undefined> = { ok: true; data: T; note?: Say } | { ok: false; say: Say; status: number; /** what is missing, in plain words */ missing?: Say[] };
const no = <T,>(en: string, hi: string, status = 400): Done<T> => ({ ok: false, say: say(en, hi), status });
const OFF = <T,>() => no<T>("Direct e-invoicing is not switched on for this shop. Fill in your GSP in GST → E-invoice set-up.", "इस दुकान के लिए सीधा e-invoice अभी चालू नहीं है। GST → E-invoice set-up में अपना GSP भरें।", 409);
const LATER = <T,>() => no<T>("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502);
const NOT_YET = <T,>() => no<T>("This is being switched on. The files work as before.", "यह चालू किया जा रहा है। Files पहले की तरह चल रही हैं।", 503);
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);
/** An answer that was not a yes, in plain words. */
export function heard(a: { code: string; message: string }): Say {
  if (a.code === "NET" || a.code === "?" || /^HTTP5/.test(a.code)) return say("The government site did not answer. Try again after some time.", "सरकारी site ने जवाब नहीं दिया। थोड़ी देर बाद कोशिश करें।");
  if (a.code === "LOGIN") return say(`The site did not accept your API user name, password or GSP keys${a.message ? ` (${a.message})` : ""}. Check them in GST → E-invoice set-up.`, `Site ने आपका API user name, password या GSP की keys नहीं मानीं${a.message ? ` (${a.message})` : ""}। GST → E-invoice set-up में देखें।`);
  if (a.code === "KEY") return say("The site's public key in your set-up is not a key. Paste it again from the GSP's page.", "Set-up में डाली site की public key सही नहीं है। GSP के page से दोबारा paste करें।");
  if (a.code === "PROVIDER") return say("Your GSP refused the call (its keys, or the address). Check the set-up, or ask the GSP.", "आपके GSP ने call नहीं ली (उसकी keys, या address)। Set-up देखें, या GSP से पूछें।");
  if (a.code === "LIMIT") return say("Too many calls just now. Wait a minute.", "अभी बहुत calls हो गईं। एक मिनट रुकें।");
  return say(`The site said no${a.code !== "?" ? ` (${a.code})` : ""}${a.message ? `: ${a.message}` : "."}`, `Site ने मना किया${a.code !== "?" ? ` (${a.code})` : ""}${a.message ? `: ${a.message}` : "।"}`);
}

/* ---------------- the shop's GSP ---------------- */

const SEAL = "gst-einvoice";
type Kept = { provider: string; env: "sandbox" | "production"; irpUrl: string; ewbUrl: string; clientId: string; secret: string; username: string; password: string; pubkey: string; at: string };
/** What the owner sees of it: never the secret or the password, only that they are there. */
export type GspShown = { provider: string; env: "sandbox" | "production"; irpUrl: string; ewbUrl: string; clientId: string; username: string; hasSecret: boolean; hasPassword: boolean; hasKey: boolean; at: string; providers: string[] };
const okUrl = (u: string) => /^https:\/\/[a-z0-9.-]+(\/[^\s?#]*)?$/i.test(u);
const keptOf = (crm: Crm): Kept | null => { const k = obj(crm.msGsp); return k.provider ? { provider: str(k.provider, 20), env: k.env === "production" ? "production" : "sandbox", irpUrl: str(k.irpUrl, 200), ewbUrl: str(k.ewbUrl, 200), clientId: str(k.clientId, 200), secret: str(k.secret, 2000), username: str(k.username, 100), password: str(k.password, 2000), pubkey: str(k.pubkey, 4000), at: str(k.at, 40) } : null; };
export const gspShown = (crm: Crm | null): GspShown => { const k = crm ? keptOf(crm) : null; return { provider: k?.provider ?? "nic", env: k?.env ?? "sandbox", irpUrl: k?.irpUrl ?? "", ewbUrl: k?.ewbUrl ?? "", clientId: k?.clientId ?? "", username: k?.username ?? "", hasSecret: !!k?.secret, hasPassword: !!k?.password, hasKey: !!k?.pubkey, at: k?.at ?? "", providers: EINV_PROVIDER_NAMES }; };
/** The credentials as the provider wants them; null = not whole (OFF). Never leaves the server. */
function credsOf(crm: Crm | null, gstin: string): GspCreds | null {
  const k = crm ? keptOf(crm) : null; if (!k) return null;
  const clientSecret = k.secret ? unseal(k.secret, SEAL) : null, password = k.password ? unseal(k.password, SEAL) : null;
  if (!clientSecret || !password) return null;
  return { provider: k.provider, irpUrl: k.irpUrl.replace(/\/+$/, ""), ewbUrl: k.ewbUrl.replace(/\/+$/, ""), clientId: k.clientId, clientSecret, username: k.username, password, gstin, pubkey: k.pubkey, test: k.env !== "production" };
}
/** The site of this shop, or null = OFF. */
export async function providerOf(o: string, gstin: string): Promise<EinvProvider | null> { return einvProvider(credsOf(await readCrm(o), gstin)); }
/** On, and is it the sandbox? Read once for a page. */
export async function directState(o: string, gstin: string): Promise<{ on: boolean; test: boolean; why: Say | null }> {
  const crm = await readCrm(o), k = crm ? keptOf(crm) : null, p = einvProvider(credsOf(crm, gstin));
  const why = p ? null : !k ? say("Not connected yet: fill in your GSP once in GST → E-invoice set-up.", "अभी जुड़ा नहीं: GST → E-invoice set-up में एक बार अपना GSP भरें।") : say("The set-up is not whole: open GST → E-invoice set-up and fill in what is missing.", "Set-up पूरा नहीं है: GST → E-invoice set-up खोलकर बाक़ी भरें।");
  return { on: !!p, test: p?.test ?? k?.env !== "production", why };
}

/** The owner's set-up. A field left empty keeps what was there (the secret and the password are never shown, so they are typed only to change them). */
export async function saveGsp(o: string, b: Raw): Promise<Done<GspShown>> {
  const crm = await readCrm(o); if (!crm) return LATER();
  const had = keptOf(crm), provider = str(b.provider, 20) || had?.provider || "nic", env = b.env === "production" ? "production" : "sandbox";
  if (!EINV_PROVIDER_NAMES.includes(provider)) return no("Choose the provider shape from the list.", "List में से provider चुनें।");
  const irpUrl = str(b.irpUrl, 200).replace(/\/+$/, ""), ewbUrl = str(b.ewbUrl, 200).replace(/\/+$/, ""), clientId = str(b.clientId, 200), username = str(b.username, 100), pubkey = String(b.pubkey ?? "").trim().slice(0, 4000);
  if (!okUrl(irpUrl)) return no("The e-invoice address must begin with https:// (your GSP gives it).", "E-invoice का address https:// से शुरू होना चाहिए (आपका GSP देता है)।");
  if (ewbUrl && !okUrl(ewbUrl)) return no("The e-way bill address must begin with https://.", "E-way bill का address https:// से शुरू होना चाहिए।");
  if (!clientId || !username) return no("Write the client id of your GSP and your API user name.", "अपने GSP की client id और अपना API user name लिखें।");
  if (pubkey && !/BEGIN (RSA )?PUBLIC KEY/.test(pubkey)) return no("The public key is the text that begins with -----BEGIN PUBLIC KEY-----.", "Public key वह text है जो -----BEGIN PUBLIC KEY----- से शुरू होता है।");
  const secretTyped = str(b.clientSecret, 500), passTyped = str(b.password, 200);
  const secret = secretTyped ? seal(secretTyped, SEAL) : had?.secret ?? "", password = passTyped ? seal(passTyped, SEAL) : had?.password ?? "";
  if ((secretTyped && !secret) || (passTyped && !password)) return no("Could not save safely. Try again later.", "सुरक्षित save नहीं हो सका। बाद में कोशिश करें।", 502);
  const next: Kept = { provider, env, irpUrl, ewbUrl, clientId, secret: secret ?? "", username, password: password ?? "", pubkey: pubkey || had?.pubkey || "", at: now() };
  const kept = await changeCrm(o, (c) => ({ ...c, msGsp: next }));
  return kept ? { ok: true, data: gspShown(kept) } : LATER();
}
export async function forgetGsp(o: string): Promise<Done<GspShown>> {
  const kept = await changeCrm(o, (c) => { const { msGsp: _, ...rest } = c; void _; return rest; });
  return kept ? { ok: true, data: gspShown(kept) } : LATER();
}

/* ---------------- the rows ---------------- */

export type IrnRow = { id: string; status: "sending" | "made" | "cancelled" | "failed" | "unsure"; test: boolean; irn: string; ack_no: string; ack_dt: string | null; signed_qr: string; ewb_no: string; ewb_valid_till: string | null; error: string; cancel_reason: string; cancelled_at: string | null; made_by_name: string; created_at: string; updated_at: string };
export type EwbRow = { id: string; status: IrnRow["status"]; test: boolean; via: "irn" | "ewb"; ewb_no: string; ewb_dt: string | null; valid_upto: string | null; vehicle: string; distance: number; mode: string; trans_id: string; trans_name: string; moves: Raw[]; error: string; cancel_reason: string; cancelled_at: string | null; made_by_name: string; created_at: string; updated_at: string };
const IRN_COLS = "id,status,test,irn,ack_no,ack_dt,signed_qr,ewb_no,ewb_valid_till,error,cancel_reason,cancelled_at,made_by_name,created_at,updated_at";
const EWB_COLS = "id,status,test,via,ewb_no,ewb_dt,valid_upto,vehicle,distance,mode,trans_id,trans_name,moves,error,cancel_reason,cancelled_at,made_by_name,created_at,updated_at";
/** What a bill has now: its newest e-invoice row and e-way bill row. "off" = migration 0149 is not run yet; null = not read. */
export async function billState(o: string, billId: string): Promise<{ irn: IrnRow | null; ewb: EwbRow | null } | "off" | null> {
  const [a, b] = await Promise.all([
    restAsService<IrnRow[]>(`ms_gst_einvoices?owner_id=eq.${o}&bill_id=eq.${billId}&select=${IRN_COLS}&order=created_at.desc&limit=1`).catch(() => null),
    restAsService<EwbRow[]>(`ms_gst_eway?owner_id=eq.${o}&bill_id=eq.${billId}&select=${EWB_COLS}&order=created_at.desc&limit=1`).catch(() => null),
  ]);
  if (!a || !b) return null;
  if (a.status === 404 || b.status === 404) return "off";
  if (!a.ok || !b.ok) return null;
  return { irn: a.data?.[0] ?? null, ewb: b.data?.[0] ?? null };
}
const live = (r: { status: string } | null) => r?.status === "sending" || r?.status === "made";
async function change<T>(table: string, id: string, where: string, patch: Raw, cols: string): Promise<T | null> {
  const r = await restAsService<T[]>(`${table}?id=eq.${id}&${where}&select=${cols}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: now() }) }).catch(() => null);
  return r?.ok ? r.data?.[0] ?? null : null;
}
/** The one live row of a bill is claimed here: the unique index lets only the first tap through. null = another tap was first, or the
 *  table is missing. */
async function claim<T>(table: string, row: Raw): Promise<T | "off" | null> {
  const r = await restAsService<T[]>(table, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) }).catch(() => null);
  if (!r) return null; if (r.status === 404) return "off";
  return r.ok ? r.data?.[0] ?? null : null;
}
/** The numbers the bill prints: changed only in num, the address and the transport stay. */
async function mirror(src: GovSource, change: (had: GovNum) => GovNum, einv?: boolean): Promise<boolean> {
  const g: Gov = cleanGov(src.saved), ok = await src.write({ ...g, num: change(g.num) });
  if (ok && einv !== undefined) await src.flag(einv).catch(() => false);
  return ok;
}
/** Shown to the page: never the raw answer or the signed invoice (it is long); the QR comes with the bill itself. */
export const shownIrn = (r: IrnRow | null) => (r ? { ...r, signed_qr: r.signed_qr ? "yes" : "" } : null);

/* ---------------- e-invoice ---------------- */

export type Ctx = { o: string; gstin: string; who: string; src: GovSource };
/** The IRN answer kept and mirrored; false = the site said yes but the row could not be written (told, never hidden). */
async function keepIrn(c: Ctx, row: IrnRow, back: IrnBack, raw: Raw, sent?: Raw): Promise<IrnRow | null> {
  const d = await change<IrnRow>("ms_gst_einvoices", row.id, "status=in.(sending,unsure)", { status: "made", irn: back.irn, ack_no: back.ackNo, ack_dt: back.ackDt || null, signed_qr: back.qr, signed_invoice: back.signed, ewb_no: back.ewbNo, ewb_valid_till: back.ewbValidTill || null, error: "", raw: { ...(sent ? { sent } : {}), back: raw } }, IRN_COLS);
  await mirror(c.src, (had) => numOfIrn(back, had), true);
  // The e-way bill made in the same step gets its own row too, so that its vehicle can be changed and it can be cancelled.
  if (back.ewbNo) await claim("ms_gst_eway", { owner_id: c.o, bill_id: c.src.id, gstin: c.gstin, test: row.test, status: "made", via: "irn", ewb_no: back.ewbNo, ewb_dt: back.ewbDt || null, valid_upto: back.ewbValidTill || null, vehicle: cleanGov(c.src.saved).move.vehicle, distance: Number(cleanGov(c.src.saved).move.km) || 0, mode: cleanGov(c.src.saved).move.mode, made_by_name: c.who, raw: { back: raw } });
  return d;
}

/** Make the e-invoice of a bill: the checks, one row, the call, what came back. withMove = the e-way bill in the same step. */
export async function makeIrn(c: Ctx, x: { gov: Gov; withMove: boolean; seller: Parameters<typeof irnPayload>[1] }): Promise<Done<IrnRow>> {
  const p = await providerOf(c.o, c.gstin); if (!p) return OFF();
  const had = await billState(c.o, c.src.id); if (had === "off") return NOT_YET(); if (!had) return LATER();
  if (c.src.cancelled) return no("This bill is cancelled.", "यह बिल रद्द है।", 409);
  const miss = irnChecks(c.src.doc, x.seller, x.gov, live(had.irn) ? { irn: had.irn?.irn || "x" } : null);
  if (had.irn?.status === "unsure") return no("The last try got no clear answer. Press “Look it up” first.", "पिछली बार साफ़ जवाब नहीं आया। पहले “पता करें” दबाएँ।", 409);
  if (miss.length) return { ok: false, status: 400, say: say("Fill in what is missing first.", "पहले जो बाक़ी है वह भरें।"), missing: miss.map((m) => ({ en: m.en, hi: m.hi })) };
  const body = irnPayload(c.src.doc, x.seller, x.gov, x.withMove), wrong = sumsWrong(body);
  if (wrong.length) return no(`The totals of this bill do not add up as the portal wants (${wrong[0]}). Cancel it and make it again.`, `इस बिल के जोड़ portal के हिसाब से नहीं मिलते (${wrong[0]})। इसे रद्द करके दोबारा बनाएँ।`, 409);
  // What was typed (address, HSN, transport) is kept with the bill first, then the row is claimed.
  // The address, HSN and transport typed on the page are kept with the bill; the numbers it holds are never written over from a page.
  const form: Gov = { ...x.gov, num: cleanGov(c.src.saved).num };
  if (!(await c.src.write(form))) return LATER();
  c.src.saved = form;
  const row = await claim<IrnRow>("ms_gst_einvoices", { owner_id: c.o, bill_id: c.src.id, gstin: c.gstin, test: p.test, status: "sending", made_by_name: c.who, raw: { sent: body } });
  if (row === "off") return NOT_YET();
  if (!row) return no("This bill's e-invoice is being made just now. Open the page again in a moment.", "इस बिल का e-invoice अभी बन रहा है। थोड़ी देर में page दोबारा खोलें।", 409);
  const a = await p.irn(body);
  if (a.ok) { const back = readIrnBack(a.data); if (back) { const d = await keepIrn(c, row, back, a.data, body); return d ? { ok: true, data: d } : { ok: true, data: { ...row, status: "made", irn: back.irn }, note: say("Made. The row could not be written: press “Look it up” to keep it here.", "बन गया। Row नहीं लिखी जा सकी: यहाँ रखने के लिए “पता करें” दबाएँ।") }; } }
  // The site knows this bill already (2150): its IRN is fetched by the bill's number and date.
  if (!a.ok && a.code === "2150") { const d = await change<IrnRow>("ms_gst_einvoices", row.id, "status=eq.sending", { status: "unsure", error: "2150" }, IRN_COLS); return d ? lookIrn(c, d) : LATER(); }
  if (!a.ok && !a.sure) { const d = await change<IrnRow>("ms_gst_einvoices", row.id, "status=eq.sending", { status: "unsure", error: a.code }, IRN_COLS); return { ok: true, data: d ?? row, note: say("No clear answer came from the site. Do not make it again: press “Look it up” after a minute.", "Site से साफ़ जवाब नहीं आया। दोबारा न बनाएँ: एक मिनट बाद “पता करें” दबाएँ।") }; }
  const why = a.ok ? say("The site answered, but without an IRN.", "Site ने जवाब दिया, पर IRN नहीं दिया।") : heard(a);
  const d = await change<IrnRow>("ms_gst_einvoices", row.id, "status=eq.sending", { status: "failed", error: `${a.ok ? "?" : a.code} ${a.ok ? "" : a.message}`.trim().slice(0, 500) }, IRN_COLS);
  void d;
  return { ok: false, say: why, status: 409 };
}

/** "Look it up": does the site hold an IRN for this bill? The only way out of "unsure". */
export async function lookIrn(c: Ctx, row?: IrnRow): Promise<Done<IrnRow>> {
  const p = await providerOf(c.o, c.gstin); if (!p) return OFF();
  const had = row ? { irn: row } : await billState(c.o, c.src.id); if (had === "off") return NOT_YET(); if (!had) return LATER();
  const r = had.irn; if (!r || r.status !== "unsure") return r ? { ok: true, data: r } : no("Nothing was sent for this bill yet.", "इस बिल के लिए अभी कुछ भेजा नहीं गया।", 409);
  const a = await p.irnByDoc(c.src.doc.kind === "note" ? "CRN" : "INV", c.src.doc.code.toUpperCase(), c.src.doc.day.split("-").reverse().join("/"));
  if (a.ok) { const back = readIrnBack(a.data); if (back) { const d = await keepIrn(c, r, back, a.data); return d ? { ok: true, data: d } : LATER(); } }
  // 2283: no IRN for this bill → nothing was made, it can be tried again.
  if (!a.ok && (a.code === "2283" || /not found|does not exist|no irn/i.test(a.message))) { const d = await change<IrnRow>("ms_gst_einvoices", r.id, "status=eq.unsure", { status: "failed", error: "none" }, IRN_COLS); return d ? { ok: true, data: d, note: say("The site has no e-invoice for this bill. You can make it now.", "Site पर इस बिल का कोई e-invoice नहीं है। अब बना सकते हैं।") } : LATER(); }
  return { ok: false, say: a.ok ? say("The site answered, but without an IRN. Look again after a minute.", "Site ने जवाब दिया, पर IRN नहीं दिया। एक मिनट बाद फिर देखें।") : heard(a), status: 409 };
}

export async function cancelIrn(c: Ctx, reason: unknown, remark: unknown): Promise<Done<IrnRow>> {
  const p = await providerOf(c.o, c.gstin); if (!p) return OFF();
  const had = await billState(c.o, c.src.id); if (had === "off") return NOT_YET(); if (!had) return LATER();
  const r = had.irn; if (!r || r.status !== "made") return no("This bill has no e-invoice to cancel.", "इस बिल का कोई e-invoice रद्द करने को नहीं है।", 409);
  if (!okCancelReason(reason)) return no("Choose why it is cancelled.", "क्यों रद्द कर रहे हैं, चुनें।");
  const may = mayCancelIrn(r.ack_dt ?? ""); if (!may.ok) return { ok: false, say: may.left, status: 409 };
  if (live(had.ewb) && had.ewb?.via === "irn") return no("Cancel this bill's e-way bill first; the site does not cancel an IRN while its e-way bill is live.", "पहले इस बिल का e-way bill रद्द करें; e-way bill चालू रहते site IRN रद्द नहीं करती।", 409);
  const a = await p.cancelIrn(cancelIrnPayload(r.irn, String(reason), String(remark ?? "")));
  // 2270: it is cancelled there already.
  if (!a.ok && a.code !== "2270") return { ok: false, say: a.sure ? heard(a) : say("No clear answer came. Open the page again in a minute before you try once more.", "साफ़ जवाब नहीं आया। दोबारा कोशिश से पहले एक मिनट बाद page खोलें।"), status: 409 };
  const d = await change<IrnRow>("ms_gst_einvoices", r.id, "status=eq.made", { status: "cancelled", cancel_reason: String(reason), cancel_remark: str(remark, 100), cancelled_at: now() }, IRN_COLS);
  await mirror(c.src, (hadNum) => numWithoutIrn(hadNum, false), false);
  return d ? { ok: true, data: d } : LATER();
}

/* ---------------- e-way bill ---------------- */

async function keepEwb(c: Ctx, row: EwbRow, back: ReturnType<typeof readEwbBack> & object, raw: Raw): Promise<EwbRow | null> {
  const d = await change<EwbRow>("ms_gst_eway", row.id, "status=eq.sending", { status: "made", ewb_no: back.ewbNo, ewb_dt: back.ewbDt || null, valid_upto: back.validUpto || null, error: back.alert, raw: { back: raw } }, EWB_COLS);
  await mirror(c.src, (had) => numOfEwb(back, had));
  return d;
}
/** Make the e-way bill of a bill: through its IRN when it has one, else through the e-way bill system. */
export async function makeEwb(c: Ctx, x: { gov: Gov; seller: Parameters<typeof ewbPayload>[1] }): Promise<Done<EwbRow>> {
  const p = await providerOf(c.o, c.gstin); if (!p) return OFF();
  const had = await billState(c.o, c.src.id); if (had === "off") return NOT_YET(); if (!had) return LATER();
  if (c.src.cancelled) return no("This bill is cancelled.", "यह बिल रद्द है।", 409);
  const miss = ewbChecks(c.src.doc, x.seller, x.gov, live(had.ewb) ? { ewb: had.ewb?.ewb_no || "x" } : null);
  if (miss.length) return { ok: false, status: 400, say: say("Fill in what is missing first.", "पहले जो बाक़ी है वह भरें।"), missing: miss.map((m) => ({ en: m.en, hi: m.hi })) };
  const byIrn = had.irn?.status === "made" ? had.irn.irn : "";
  if (byIrn && x.gov.ship) return no("This bill has an e-invoice, and the goods go to another address: the site takes that e-way bill only by file.", "इस बिल का e-invoice बना है और माल किसी और पते पर जा रहा है: ऐसा e-way bill site सिर्फ़ file से लेती है।", 409);
  // The address, HSN and transport typed on the page are kept with the bill; the numbers it holds are never written over from a page.
  const form: Gov = { ...x.gov, num: cleanGov(c.src.saved).num };
  if (!(await c.src.write(form))) return LATER();
  c.src.saved = form;
  const m = x.gov.move;
  const row = await claim<EwbRow>("ms_gst_eway", { owner_id: c.o, bill_id: c.src.id, gstin: c.gstin, test: p.test, status: "sending", via: byIrn ? "irn" : "ewb", vehicle: m.vehicle, distance: Number(m.km) || 0, mode: m.mode, trans_id: m.transId, trans_name: m.transName, doc_no: m.docNo, doc_dt: m.docDay || null, made_by_name: c.who, raw: { sent: byIrn ? ewbByIrnPayload(byIrn, x.gov) : ewbPayload(c.src.doc, x.seller, x.gov) } });
  if (row === "off") return NOT_YET();
  if (!row) return no("This bill's e-way bill is being made just now. Open the page again in a moment.", "इस बिल का e-way bill अभी बन रहा है। थोड़ी देर में page दोबारा खोलें।", 409);
  const a = byIrn ? await p.ewbByIrn(ewbByIrnPayload(byIrn, x.gov)) : await p.ewb(ewbPayload(c.src.doc, x.seller, x.gov));
  if (a.ok) { const back = readEwbBack(a.data); if (back) { const d = await keepEwb(c, row, back, a.data); return d ? { ok: true, data: d, ...(back.alert ? { note: say(`The site adds: ${back.alert}`, `Site ने साथ में कहा: ${back.alert}`) } : {}) } : { ok: true, data: { ...row, status: "made", ewb_no: back.ewbNo }, note: say("Made, but the row could not be written. Write the number on the file page.", "बन गया, पर row नहीं लिखी जा सकी। नंबर file वाले page पर लिखें।") }; } }
  if (!a.ok && !a.sure) { const d = await change<EwbRow>("ms_gst_eway", row.id, "status=eq.sending", { status: "unsure", error: a.code }, EWB_COLS); return { ok: true, data: d ?? row, note: say("No clear answer came from the site. Look on the e-way bill site before you make it again; if it is there, write its number on the file page.", "Site से साफ़ जवाब नहीं आया। दोबारा बनाने से पहले e-way bill site पर देखें; वहाँ हो तो उसका नंबर file वाले page पर लिखें।") }; }
  const d = await change<EwbRow>("ms_gst_eway", row.id, "status=eq.sending", { status: "failed", error: `${a.ok ? "?" : a.code} ${a.ok ? "" : a.message}`.trim().slice(0, 500) }, EWB_COLS); void d;
  return { ok: false, say: a.ok ? say("The site answered, but without an e-way bill number.", "Site ने जवाब दिया, पर e-way bill का नंबर नहीं दिया।") : heard(a), status: 409 };
}

/** The vehicle changes on the way (or is known only now). Only the e-way bill system does this, for both kinds. */
export async function changeVehicle(c: Ctx, b: Raw): Promise<Done<EwbRow>> {
  const p = await providerOf(c.o, c.gstin); if (!p) return OFF();
  const had = await billState(c.o, c.src.id); if (had === "off") return NOT_YET(); if (!had) return LATER();
  const r = had.ewb; if (!r || r.status !== "made") return no("This bill has no live e-way bill.", "इस बिल का कोई चालू e-way bill नहीं है।", 409);
  const x: VehicleChange = { vehicle: cleanVehicle(b.vehicle), fromPlace: str(b.fromPlace, 50), fromState: str(b.fromState, 2), reason: str(b.reason, 1), remark: str(b.remark, 50), mode: b.mode === "2" || b.mode === "3" || b.mode === "4" ? b.mode : "1", docNo: str(b.docNo, 15), docDay: /^\d{4}-\d{2}-\d{2}$/.test(String(b.docDay)) ? String(b.docDay) : "", big: b.big === true };
  const miss = vehicleMissing(x); if (miss.length) return { ok: false, status: 400, say: say("Fill in what is missing first.", "पहले जो बाक़ी है वह भरें।"), missing: miss.map((m) => ({ en: m.en, hi: m.hi })) };
  const a = await p.vehicle(vehiclePayload(r.ewb_no, x));
  if (!a.ok) return { ok: false, say: a.sure ? heard(a) : say("No clear answer came. Look at the e-way bill on the site before you try again.", "साफ़ जवाब नहीं आया। दोबारा कोशिश से पहले site पर e-way bill देखें।"), status: 409 };
  const back = readVehicleBack(a.data), moves = [...(Array.isArray(r.moves) ? r.moves : []), { at: back.at, vehicle: x.vehicle, from: x.fromPlace, reason: x.reason, remark: x.remark, validUpto: back.validUpto }].slice(-50);
  const d = await change<EwbRow>("ms_gst_eway", r.id, "status=eq.made", { vehicle: x.vehicle, mode: x.mode, doc_no: x.docNo, moves, ...(back.validUpto ? { valid_upto: back.validUpto } : {}) }, EWB_COLS);
  if (back.validUpto) await mirror(c.src, (hadNum) => ({ ...hadNum, ewbTill: istDayOf(back.validUpto) }));
  return d ? { ok: true, data: d } : LATER();
}

export async function cancelEwb(c: Ctx, reason: unknown, remark: unknown): Promise<Done<EwbRow>> {
  const p = await providerOf(c.o, c.gstin); if (!p) return OFF();
  const had = await billState(c.o, c.src.id); if (had === "off") return NOT_YET(); if (!had) return LATER();
  const r = had.ewb; if (!r || r.status !== "made") return no("This bill has no e-way bill to cancel.", "इस बिल का कोई e-way bill रद्द करने को नहीं है।", 409);
  if (!okEwbCancelReason(reason)) return no("Choose why it is cancelled.", "क्यों रद्द कर रहे हैं, चुनें।");
  const may = mayCancelEwb(r.ewb_dt ?? ""); if (!may.ok) return { ok: false, say: may.left, status: 409 };
  const body = cancelEwbPayload(r.ewb_no, String(reason), String(remark ?? "")), a = r.via === "irn" ? await p.cancelEwbByIrn(body) : await p.cancelEwb(body);
  // 312: cancelled there already.
  if (!a.ok && !/^312(,|$)/.test(a.code)) return { ok: false, say: a.sure ? heard(a) : say("No clear answer came. Open the page again in a minute before you try once more.", "साफ़ जवाब नहीं आया। दोबारा कोशिश से पहले एक मिनट बाद page खोलें।"), status: 409 };
  const d = await change<EwbRow>("ms_gst_eway", r.id, "status=eq.made", { status: "cancelled", cancel_reason: String(reason), cancel_remark: str(remark, 50), cancelled_at: now() }, EWB_COLS);
  await mirror(c.src, numWithoutEwb);
  return d ? { ok: true, data: d } : LATER();
}

/** For the file page: the rule, the numbers and what may be done now, all in one. */
export function billSide(doc: GovSource["doc"], gov: Gov, st: { irn: IrnRow | null; ewb: EwbRow | null }) {
  return { need: ewbNeeded(doc, gov), irn: shownIrn(st.irn), ewb: st.ewb, cancelIrnBy: st.irn?.status === "made" ? mayCancelIrn(st.irn.ack_dt ?? "") : null, cancelEwbBy: st.ewb?.status === "made" ? mayCancelEwb(st.ewb.ewb_dt ?? "") : null };
}
export type BillSide = ReturnType<typeof billSide>;
export type { Answer };
