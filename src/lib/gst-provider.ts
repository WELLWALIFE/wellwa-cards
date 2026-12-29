import "server-only";
// The GST system can be reached only through a GST Suvidha Provider (GSP), a company the government lets in. This file is the one place
// that knows a provider: what the app needs from it (GstProvider), and the first one written behind that. Another provider = one more
// function in PROVIDERS; nothing else in the app changes. The steps and the locks are in lib/gst-filing-server.ts.
//
// OFF until all four are set on the server. They are read only here, and never printed, logged or sent to a browser:
//   GST_FILING_PROVIDER   which one ("sandbox")
//   GST_FILING_URL        its address: https://api.sandbox.co.in for real returns, https://test-api.sandbox.co.in for tests
//   GST_FILING_KEY        the API key
//   GST_FILING_SECRET     the API secret
//
// "sandbox" = Sandbox by Quicko, written from its public documentation on 28 Dec 2026 (developer.sandbox.co.in: file GSTR-1, file
// GSTR-3B, nil returns, taxpayer session, track returns). It has NOT been tried with an account yet; the tests use a stand-in.
// Its own design carries the OTP and the PAN in the address of two calls, so no address is ever written to a log here.
import crypto from "node:crypto";
import type { ReturnKind } from "@/lib/gst-filing";

export type Answer<T> = { ok: true; data: T } | { ok: false; /** the GST system's own code, or one of ours: SESSION, BUSY, READY, LIMIT, PROVIDER, NET */ code: string; message: string; /** false = no clear answer came: it may have been done all the same */ sure: boolean };
export type Problem = { code: string; message: string; /** the bill number, GSTIN or HSN it is about */ where: string };
export type FiledNote = { arn: string; /** YYYY-MM-DD */ day: string };
type Raw = Record<string, unknown>;

export interface GstProvider {
  /** true = nothing sent through it is a real return */
  test: boolean;
  askOtp(username: string, gstin: string): Promise<Answer<null>>;
  confirmOtp(username: string, gstin: string, otp: string): Promise<Answer<{ session: string; until: number }>>;
  logout(session: string): Promise<void>;
  /** Gives the figures of a return to the GST system, which works on them for a while (`ref` asks how far it is). */
  save(session: string, kind: ReturnKind, month: string, body: unknown): Promise<Answer<{ ref: string }>>;
  status(session: string, month: string, ref: string): Promise<Answer<{ state: "wait" | "done" | "wrong"; problems: Problem[] }>>;
  /** GSTR-1 only: "ready to file", which also makes the summary. Code READY = it already is. */
  proceed(session: string, month: string, gstin: string, nil: boolean): Promise<Answer<{ ref: string }>>;
  /** What the portal holds now: the summary of GSTR-1, or the whole of GSTR-3B. */
  read(session: string, kind: ReturnKind, month: string): Promise<Answer<Raw>>;
  /** What the portal has filled into GSTR-3B by itself. */
  auto3b(session: string, month: string): Promise<Answer<Raw>>;
  /** The OTP that signs the return (EVC), sent by the GST system to the person with this PAN. */
  askEvc(session: string, kind: ReturnKind, pan: string): Promise<Answer<null>>;
  /** seen = what read() gave just before; null for a nil return. */
  file(session: string, kind: ReturnKind, month: string, gstin: string, pan: string, otp: string, seen: Raw | null): Promise<Answer<{ ack: string }>>;
  /** Is this return filed on the portal, from here or from anywhere? null = no. */
  filed(session: string, kind: ReturnKind, month: string): Promise<Answer<FiledNote | null>>;
}
type Env = { url: string; key: string; secret: string };

const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/* ---------------- Sandbox ---------------- */

const BASE = "/gst/compliance/tax-payer", GSTR: Record<ReturnKind, string> = { gstr1: "gstr-1", gstr3b: "gstr-3b" }, FORM: Record<ReturnKind, string> = { gstr1: "GSTR1", gstr3b: "GSTR3B" };
/** The connection of the taxpayer is over, or was never good. */
const LOST = /^AUTH(403|4033|4037|4042)$/;
/** Trouble inside the GST system: whatever was asked may still have been done. */
const TROUBLE = /^(TEC|GEN5)/;
const when = (month: string) => `${month.slice(0, 4)}/${Number(month.slice(5))}`;
const period = (month: string) => `${month.slice(5)}${month.slice(0, 4)}`;

/** Every message in an error report, with the bill, GSTIN, HSN or state it stands beside. */
function problemsOf(report: unknown): Problem[] {
  const out: Problem[] = [];
  const walk = (v: unknown, where: string) => {
    if (out.length >= 50) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, where); return; }
    const o = obj(v), inner = [o.inv, o.nt, o.data].flatMap((l) => (Array.isArray(l) ? l.map((x) => str(obj(x).inum) || str(obj(x).nt_num) || str(obj(x).hsn_sc)) : [])).filter(Boolean);
    const here = str(o.inum) || str(o.nt_num) || inner.slice(0, 3).join(", ") || str(o.hsn_sc) || str(o.ctin) || (o.pos ? `POS ${str(o.pos)}` : "") || where;
    if (o.error_cd || o.error_msg) out.push({ code: str(o.error_cd), message: str(o.error_msg), where: here });
    else for (const x of Object.values(o)) if (x && typeof x === "object") walk(x, here);
  };
  walk(report, ""); return out;
}
/** In the return that is read the words of a payment line are "tran_desc", with a big C; the return that is filed wants "trans_desc". */
function forFiling(seen: Raw): Raw {
  const pay = obj(seen.tx_pmt);
  const line = (v: unknown) => { const { tran_desc, ...rest } = obj(v); return tran_desc === undefined ? rest : { ...rest, trans_desc: str(tran_desc).replace(/^Other than Reverse Charge/, "Other than reverse charge").replace(/^Reverse Charge/, "Reverse charge") }; };
  return { ...seen, tx_pmt: { ...pay, ...Object.fromEntries(["net_tax_pay", "tx_py", "adjnegliab", "pdnls"].filter((k) => Array.isArray(pay[k])).map((k) => [k, (pay[k] as unknown[]).map(line)])) } };
}

function sandbox(env: Env): GstProvider {
  let pass: { value: string; until: number } | null = null;
  const head = { "x-api-key": env.key, "x-api-version": "1.0.0" };
  type Ask = { token: string; body?: unknown; query?: Record<string, string>; wait?: number; otp?: boolean; taxpayer?: boolean };
  /** One call. Only its name and the code of the answer go into the log: never the address, the body or a token. */
  async function call(name: string, path: string, x: Ask): Promise<Answer<Raw>> {
    const no = (code: string, message: string, sure: boolean): Answer<Raw> => { console.error("[gst-filing]", name, code); return { ok: false, code, message, sure }; };
    let r: Response, b: Raw;
    try {
      r = await fetch(`${env.url}${path}${x.query ? `?${new URLSearchParams(x.query)}` : ""}`, {
        method: x.body === undefined ? "GET" : "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(x.wait ?? 25_000),
        headers: { ...head, authorization: x.token, ...(x.otp ? { "x-source": "primary" } : {}), ...(x.body === undefined ? {} : { "content-type": "application/json" }) }, ...(x.body === undefined ? {} : { body: JSON.stringify(x.body) }),
      });
      b = obj(await r.json());
    } catch { return no("NET", "", false); }
    const d = obj(b.data), e = obj(d.error);
    if (r.ok && str(d.status_cd) === "1") return { ok: true, data: d };
    // The same code also says that too many connections of this GSTIN are open.
    if (r.ok) { const code = str(e.error_cd) || "?", said = str(e.message); return no(LOST.test(code) ? (/maximum session/i.test(said) ? "BUSY" : "SESSION") : code === "RET00003" ? "READY" : code, said, code !== "?" && !TROUBLE.test(code)); }
    if (r.status === 429) return no("LIMIT", "", true);
    if (r.status >= 500) return no(`HTTP${r.status}`, "", false);
    // The provider's own refusal: a pass that has ended, or the account with the provider itself.
    if (r.status === 401 || r.status === 403) return no(x.taxpayer && (r.status === 401 || /token|session|expire/i.test(str(b.message))) ? "SESSION" : "PROVIDER", "", true);
    return no(`HTTP${r.status}`, str(b.message), true);
  }
  /** The provider's own pass, good for a day; kept in memory only. */
  async function own(): Promise<string | null> {
    if (pass && pass.until > Date.now()) return pass.value;
    try {
      const r = await fetch(`${env.url}/authenticate`, { method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { ...head, "x-api-secret": env.secret } });
      const value = r.ok ? str(obj(obj(await r.json()).data).access_token) : "";
      if (!value) { console.error("[gst-filing] authenticate", r.status); return null; }
      pass = { value, until: Date.now() + 23 * 3600_000 }; return value;
    } catch { console.error("[gst-filing] authenticate NET"); return null; }
  }
  /** The two calls before there is a taxpayer's session. A pass that ended early is made new once. */
  async function asProvider(name: string, path: string, x: Omit<Ask, "token">): Promise<Answer<Raw>> {
    for (let n = 0; n < 2; n++) {
      const token = await own(); if (!token) break;
      const a = await call(name, path, { ...x, token, otp: true });
      if (a.ok || a.code !== "PROVIDER") return a;
      pass = null;
    }
    return { ok: false, code: "PROVIDER", message: "", sure: true };
  }
  const plain = (a: Answer<Raw>): Answer<null> => (a.ok ? { ok: true, data: null } : a);
  const inner = (a: Answer<Raw>): Answer<Raw> => (a.ok ? { ok: true, data: obj(a.data.data) } : a);
  const refOf = (a: Answer<Raw>): Answer<{ ref: string }> => { if (!a.ok) return a; const ref = str(obj(a.data.data).reference_id); return ref ? { ok: true, data: { ref } } : { ok: false, code: "?", message: "", sure: false }; };
  const mine = (name: string, path: string, session: string, x: Omit<Ask, "token"> = {}) => call(name, `${BASE}${path}`, { ...x, token: session, taxpayer: true });

  return {
    test: new URL(env.url).host !== "api.sandbox.co.in" || /^key_test/.test(env.key),
    askOtp: async (username, gstin) => plain(await asProvider("otp", `${BASE}/otp`, { body: { username, gstin } })),
    confirmOtp: async (username, gstin, otp) => {
      const a = await asProvider("otp-verify", `${BASE}/otp/verify`, { body: { username, gstin }, query: { otp } }); if (!a.ok) return a;
      const session = str(a.data.access_token), ends = [a.data.session_expiry, a.data.token_expiry].map(Number).filter((t) => t > Date.now());
      return session ? { ok: true, data: { session, until: ends.length ? Math.min(...ends) : Date.now() + 5 * 3600_000 } } : { ok: false, code: "?", message: "", sure: true };
    },
    logout: async (session) => { await mine("logout", "/logout", session, { body: {}, wait: 8_000 }); },
    save: async (session, kind, month, body) => refOf(await mine(`save ${kind}`, `/gstrs/${GSTR[kind]}/${when(month)}`, session, { body, wait: 45_000 })),
    status: async (session, month, ref) => {
      const a = inner(await mine("status", `/gstrs/${when(month)}/status`, session, { query: { reference_id: ref } })); if (!a.ok) return a;
      const st = str(a.data.status_cd);
      return { ok: true, data: { state: st === "P" ? "done" : st === "PE" || st === "ER" ? "wrong" : "wait", problems: problemsOf(a.data.error_report) } };
    },
    proceed: async (session, month, gstin, nil) => refOf(await mine("proceed", `/gstrs/gstr-1/${when(month)}/new-proceed`, session, { query: { is_nil: nil ? "Y" : "N" }, body: { gstin, ret_period: period(month) } })),
    read: async (session, kind, month) => inner(await mine(`read ${kind}`, `/gstrs/${GSTR[kind]}/${when(month)}`, session, kind === "gstr1" ? { query: { summary_type: "long" } } : {})),
    auto3b: async (session, month) => inner(await mine("auto gstr3b", `/gstrs/gstr-3b/${when(month)}/auto-liability-calc`, session)),
    askEvc: async (session, kind, pan) => plain(await mine("evc", "/evc/otp", session, { query: { gstr: GSTR[kind] }, body: { pan } })),
    file: async (session, kind, month, gstin, pan, otp, seen) => {
      const body = !seen ? { ret_period: period(month), gstin, isnil: "Y" } : kind === "gstr3b" ? forFiling(seen) : { ret_period: seen.ret_period, newSumFlag: seen.newSumFlag, sec_sum: seen.sec_sum, gstin: seen.gstin, chksum: seen.chksum };
      const a = inner(await mine(`file ${kind}`, `/gstrs/${GSTR[kind]}/${when(month)}/file`, session, { query: { pan, otp }, body, wait: 55_000 }));
      return a.ok ? { ok: true, data: { ack: str(a.data.ack_num) } } : a;
    },
    filed: async (session, kind, month) => {
      const a = inner(await mine("track", `/gstrs/${when(month)}/track`, session, { query: { return_type: GSTR[kind] } })); if (!a.ok) return a;
      if (!Array.isArray(a.data.EFiledlist)) return { ok: false, code: "?", message: "", sure: false };
      const hit = a.data.EFiledlist.map(obj).find((x) => str(x.rtntype).toUpperCase().replace(/[^0-9A-Z]/g, "") === FORM[kind] && str(x.ret_prd) === period(month) && /^filed/i.test(str(x.status))), day = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(str(hit?.dof));
      return { ok: true, data: hit ? { arn: str(hit.arn).slice(0, 30), day: day ? `${day[3]}-${day[2]}-${day[1]}` : "" } : null };
    },
  };
}

/* ---------------- e-invoice and e-way bill with the shop's own credentials ---------------- */
// (owner, 29 Dec 2026). These two are not Shubhora's account but the shop's: every GSTIN registers its own API user on einvoice1.gst.gov.in
// under the GSP it chose, and the GSP gives a client id / secret and two addresses (one for the e-invoice system, one for the e-way bill
// system). The shapes below are the government's own (NIC e-invoice API 1.03 with auth 1.04, e-way bill API 1.03), which the GSPs pass
// through unchanged (Sandbox, MasterGST, GSTZen, Vayana, Cygnet, TaxPro, Alankit … each with its own address). Written from the public
// documentation on einv-apisandbox.nic.in and docs.ewaybillgst.gov.in, 29 Dec 2026, and NOT yet tried against a real site: every name on
// the wire is in the table NIC below, so a name the site refuses is changed in one place. The shop's secrets never go to a browser or a log.

export type GspCreds = { provider: string; irpUrl: string; ewbUrl: string; clientId: string; clientSecret: string; username: string; password: string; gstin: string; /** the public key (PEM) the site gives for its sandbox or its production */ pubkey: string; test: boolean };
export interface EinvProvider {
  test: boolean;
  /** Generate IRN. body = the schema 1.1 object (lib/einvoice.ts, irnPayload). Code 2150 = this bill has an IRN already (ask irnByDoc). */
  irn(body: Raw): Promise<Answer<Raw>>;
  /** The IRN of a bill the site already knows, by its number and date (DD/MM/YYYY). */
  irnByDoc(typ: "INV" | "CRN", no: string, dmy: string): Promise<Answer<Raw>>;
  cancelIrn(body: Raw): Promise<Answer<Raw>>;
  /** The e-way bill of a bill that has an IRN, made by the e-invoice system; and cancelled there. */
  ewbByIrn(body: Raw): Promise<Answer<Raw>>;
  cancelEwbByIrn(body: Raw): Promise<Answer<Raw>>;
  /** The e-way bill system on its own (a bill without an IRN): make, change the vehicle, cancel. */
  ewb(body: Raw): Promise<Answer<Raw>>;
  vehicle(body: Raw): Promise<Answer<Raw>>;
  cancelEwb(body: Raw): Promise<Answer<Raw>>;
}

/** Every name on the wire, in one place. */
const NIC = {
  irp: {
    auth: "/eivital/v1.04/auth", irn: "/eicore/v1.03/Invoice", cancel: "/eicore/v1.03/Invoice/Cancel", byDoc: "/eicore/v1.03/Invoice/irnbydocdetails", ewb: "/eiewb/v1.03/ewaybill", cancelEwb: "/eiewb/v1.03/ewayapi/canewb",
    // headers: the GSP's pair, then the shop's
    head: { id: "client_id", secret: "client_secret", gstin: "Gstin", user: "user_name", token: "AuthToken" },
    // the login: user name plain; password and the one-time AES key encrypted with the site's public key (RSA, PKCS#1 v1.5); the whole as base64 JSON in Data
    authBody: { user: "UserName", pass: "Password", appKey: "AppKey", force: "ForceRefreshAccessToken" },
    // every answer: Status 1 = yes; Data = base64 of the AES-256-ECB answer (the login's with the AppKey, the rest with the Sek); ErrorDetails [{ ErrorCode, ErrorMessage }]
    answer: { status: "Status", data: "Data", errors: "ErrorDetails", code: "ErrorCode", message: "ErrorMessage", token: "AuthToken", sek: "Sek", expiry: "TokenExpiry", info: "InfoDtls" },
    // the query of irnByDoc
    byDocQuery: { typ: "doctype", no: "docnum", day: "docdate" },
  },
  ewb: {
    auth: "/v1.03/authenticate", api: "/v1.03/ewayapi", actions: { make: "GENEWAYBILL", vehicle: "VEHEWB", cancel: "CANEWB" },
    head: { id: "client-id", secret: "client-secret", gstin: "gstin", token: "authtoken" },
    authBody: { action: "action", accessToken: "ACCESSTOKEN", user: "username", pass: "password", appKey: "app_key" },
    // every answer: status "1" = yes; data = base64 of the AES-256-ECB answer (with the sek); error = base64 JSON { errorCodes: "123,456" }
    answer: { status: "status", data: "data", error: "error", codes: "errorCodes", token: "authtoken", sek: "sek", expiry: "expiry" },
    body: { action: "action", data: "data" },
  },
} as const;

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const rsa = (pem: string, text: string) => crypto.publicEncrypt({ key: pem, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(text, "utf8")).toString("base64");
const aesEnc = (key: Buffer, text: string) => { const c = crypto.createCipheriv("aes-256-ecb", key, null); return Buffer.concat([c.update(text, "utf8"), c.final()]).toString("base64"); };
const aesDec = (key: Buffer, text: string) => { const d = crypto.createDecipheriv("aes-256-ecb", key, null); return Buffer.concat([d.update(Buffer.from(text, "base64")), d.final()]); };
/** The site's answer: JSON, or base64 of JSON (both are seen). */
function parsed(buf: Buffer): Raw | null {
  const t = buf.toString("utf8");
  for (const s of [t, Buffer.from(t, "base64").toString("utf8")]) { try { const v = JSON.parse(s); if (v && typeof v === "object") return v as Raw; } catch { /* the other way */ } }
  return null;
}
/** "2026-12-29 16:30:00" (India time) → ms; a token is good for about six hours. */
const expiryMs = (v: unknown) => { const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(str(v)); const t = m ? Date.parse(`${m[1]}T${m[2]}+05:30`) : NaN; return Number.isNaN(t) ? Date.now() + 5 * 3600_000 : t; };
type Session = { token: string; sek: Buffer; until: number };
const sessions = new Map<string, Session>();
/** Why a site said no, in one code: its own, or LOGIN (user name / password / client pair), PROVIDER (the GSP), NET, HTTPnnn. */
const LOGIN_CODES = /^(10\d\d|1[0-2]\d)$/;   // e-invoice: 1001–1099 are the login and the client pair; e-way bill: 100–129

function nic(c: GspCreds): EinvProvider {
  const I = NIC.irp, E = NIC.ewb, log = (name: string, code: string) => console.error("[einvoice]", name, code);
  const no = (name: string, code: string, message: string, sure: boolean): Answer<Raw> => { log(name, code); return { ok: false, code, message: message.slice(0, 300), sure } };
  /** One HTTP call; only its name and the code of its answer may reach the log. */
  async function http(name: string, url: string, method: "GET" | "POST", headers: Record<string, string>, body?: unknown): Promise<{ status: number; json: Raw } | Answer<Raw>> {
    try {
      const r = await fetch(url, { method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000), headers: { "content-type": "application/json", ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      if (r.status === 401 || r.status === 403) return no(name, "PROVIDER", "", true);
      if (r.status === 429) return no(name, "LIMIT", "", true);
      if (r.status >= 500) return no(name, `HTTP${r.status}`, "", false);
      const json = obj(await r.json().catch(() => null)); if (!r.ok && !Object.keys(json).length) return no(name, `HTTP${r.status}`, "", true);
      return { status: r.status, json };
    } catch { return no(name, "NET", "", false); }
  }
  const isNo = (x: unknown): x is Answer<Raw> => !!x && typeof x === "object" && "ok" in (x as Raw);

  /* the e-invoice system */
  const irpHead = (s?: Session) => ({ [I.head.id]: c.clientId, [I.head.secret]: c.clientSecret, [I.head.gstin]: c.gstin, ...(s ? { [I.head.user]: c.username, [I.head.token]: s.token } : {}) });
  const irpErrors = (j: Raw) => { const e = Array.isArray(j[I.answer.errors]) ? (j[I.answer.errors] as unknown[]).map(obj) : []; return { code: str(e[0]?.[I.answer.code]) || "?", message: e.map((x) => str(x[I.answer.message])).filter(Boolean).join("; ") }; };
  async function irpLogin(name: string): Promise<Session | Answer<Raw>> {
    const key = `irp|${c.irpUrl}|${c.gstin}|${c.username}`, had = sessions.get(key);
    if (had && had.until > Date.now() + 60_000) return had;
    const appKey = crypto.randomBytes(32);
    let data: string;
    try { data = b64(JSON.stringify({ [I.authBody.user]: c.username, [I.authBody.pass]: rsa(c.pubkey, c.password), [I.authBody.appKey]: rsa(c.pubkey, appKey.toString("base64")), [I.authBody.force]: false })); }
    catch { return no(name, "KEY", "", true); }
    const r = await http(`${name} login`, `${c.irpUrl}${I.auth}`, "POST", irpHead(), { [I.answer.data]: data }); if (isNo(r)) return r;
    if (str(r.json[I.answer.status]) !== "1") { const e = irpErrors(r.json); return no(`${name} login`, LOGIN_CODES.test(e.code) ? "LOGIN" : e.code, e.message, true); }
    let got: Raw | null = null, sek: Buffer | null = null;
    try { got = parsed(aesDec(appKey, str(r.json[I.answer.data]))); sek = got ? aesDec(appKey, str(got[I.answer.sek])) : null; } catch { got = null; }
    if (!got || !sek || sek.length !== 32 || !str(got[I.answer.token])) return no(`${name} login`, "?", "", true);
    const s = { token: str(got[I.answer.token]), sek, until: expiryMs(got[I.answer.expiry]) }; sessions.set(key, s); return s;
  }
  async function irp(name: string, path: string, body?: Raw, query?: Record<string, string>): Promise<Answer<Raw>> {
    for (let n = 0; n < 2; n++) {
      const s = await irpLogin(name); if (isNo(s)) return s;
      const r = await http(name, `${c.irpUrl}${path}${query ? `?${new URLSearchParams(query)}` : ""}`, body === undefined ? "GET" : "POST", irpHead(s), body === undefined ? undefined : { [I.answer.data]: aesEnc(s.sek, b64(JSON.stringify(body))) });
      if (isNo(r)) return r;
      if (str(r.json[I.answer.status]) === "1") { let d: Raw | null = null; try { d = parsed(aesDec(s.sek, str(r.json[I.answer.data]))); } catch { d = null; } return d ? { ok: true, data: d } : no(name, "?", "", false); }
      const e = irpErrors(r.json);
      // 1005: the token is over → log in once more. 2150: this bill has an IRN already (the duplicate's numbers ride along in InfoDtls).
      if (e.code === "1005" && n === 0) { sessions.delete(`irp|${c.irpUrl}|${c.gstin}|${c.username}`); continue; }
      if (e.code === "2150") { const info = Array.isArray(r.json[I.answer.info]) ? (r.json[I.answer.info] as unknown[]).map(obj) : []; return { ok: false, code: "2150", message: JSON.stringify(info.map((x) => x.Desc ?? x)), sure: true }; }
      return no(name, LOGIN_CODES.test(e.code) ? "LOGIN" : e.code, e.message, true);
    }
    return no(name, "SESSION", "", true);
  }

  /* the e-way bill system */
  const ewbHead = (s?: Session) => ({ [E.head.id]: c.clientId, [E.head.secret]: c.clientSecret, [E.head.gstin]: c.gstin, ...(s ? { [E.head.token]: s.token } : {}) });
  const ewbError = (j: Raw) => { let codes = ""; try { codes = str(parsed(Buffer.from(str(j[E.answer.error]), "base64"))?.[E.answer.codes]); } catch { codes = ""; } return codes || str(j[E.answer.error]) || "?"; };
  async function ewbLogin(name: string): Promise<Session | Answer<Raw>> {
    const key = `ewb|${c.ewbUrl}|${c.gstin}|${c.username}`, had = sessions.get(key);
    if (had && had.until > Date.now() + 60_000) return had;
    const appKey = crypto.randomBytes(32);
    let body: Raw;
    try { body = { [E.authBody.action]: E.authBody.accessToken, [E.authBody.user]: c.username, [E.authBody.pass]: rsa(c.pubkey, c.password), [E.authBody.appKey]: rsa(c.pubkey, appKey.toString("base64")) }; }
    catch { return no(name, "KEY", "", true); }
    // The government's own page writes this call as a GET with a body; a GET cannot carry one from here, and the GSPs take a POST.
    const r = await http(`${name} login`, `${c.ewbUrl}${E.auth}`, "POST", ewbHead(), body); if (isNo(r)) return r;
    if (str(r.json[E.answer.status]) !== "1") { const code = ewbError(r.json); return no(`${name} login`, LOGIN_CODES.test(code.split(",")[0]) ? "LOGIN" : code, "", true); }
    let sek: Buffer | null = null; try { sek = aesDec(appKey, str(r.json[E.answer.sek])); } catch { sek = null; }
    if (!sek || sek.length !== 32 || !str(r.json[E.answer.token])) return no(`${name} login`, "?", "", true);
    const s = { token: str(r.json[E.answer.token]), sek, until: expiryMs(r.json[E.answer.expiry]) }; sessions.set(key, s); return s;
  }
  async function ewb(name: string, action: string, body: Raw): Promise<Answer<Raw>> {
    for (let n = 0; n < 2; n++) {
      const s = await ewbLogin(name); if (isNo(s)) return s;
      const r = await http(name, `${c.ewbUrl}${E.api}?${E.body.action}=${action}`, "POST", ewbHead(s), { [E.body.action]: action, [E.body.data]: aesEnc(s.sek, b64(JSON.stringify(body))) });
      if (isNo(r)) return r;
      if (str(r.json[E.answer.status]) === "1") { let d: Raw | null = null; try { d = parsed(aesDec(s.sek, str(r.json[E.answer.data]))); } catch { d = null; } return d ? { ok: true, data: d } : no(name, "?", "", false); }
      const code = ewbError(r.json);
      // 238: the token is over → log in once more.
      if (/^238(,|$)/.test(code) && n === 0) { sessions.delete(`ewb|${c.ewbUrl}|${c.gstin}|${c.username}`); continue; }
      return no(name, LOGIN_CODES.test(code.split(",")[0]) ? "LOGIN" : code, "", true);
    }
    return no(name, "SESSION", "", true);
  }

  return {
    test: c.test,
    irn: (body) => irp("irn", I.irn, body),
    irnByDoc: (typ, docNo, dmy) => irp("irn by doc", I.byDoc, undefined, { [I.byDocQuery.typ]: typ, [I.byDocQuery.no]: docNo, [I.byDocQuery.day]: dmy }),
    cancelIrn: (body) => irp("cancel irn", I.cancel, body),
    ewbByIrn: (body) => irp("ewb by irn", I.ewb, body),
    cancelEwbByIrn: (body) => irp("cancel ewb by irn", I.cancelEwb, body),
    ewb: (body) => ewb("ewb", E.actions.make, body),
    vehicle: (body) => ewb("vehicle", E.actions.vehicle, body),
    cancelEwb: (body) => ewb("cancel ewb", E.actions.cancel, body),
  };
}

const EINV_PROVIDERS: Record<string, (c: GspCreds) => EinvProvider> = { nic };
export const EINV_PROVIDER_NAMES = Object.keys(EINV_PROVIDERS);
/** null = these credentials are not whole: direct e-invoicing is off for this shop. */
export function einvProvider(c: GspCreds | null): EinvProvider | null {
  if (!c || !Object.hasOwn(EINV_PROVIDERS, c.provider) || !/^https:\/\/[a-z0-9.-]+(\/[^\s?#]*)?$/i.test(c.irpUrl) || !c.clientId || !c.clientSecret || !c.username || !c.password || !/^[0-9]{2}[0-9A-Z]{13}$/.test(c.gstin) || !/BEGIN (RSA )?PUBLIC KEY/.test(c.pubkey)) return null;
  return EINV_PROVIDERS[c.provider](c);
}
/** For the tests only: forget every token. */
export const forgetEinvSessions = () => sessions.clear();

/* ---------------- which one, if any ---------------- */

const PROVIDERS: Record<string, (env: Env) => GstProvider> = { sandbox };
let made: { id: string; provider: GstProvider } | null = null;
/** null = direct filing is not switched on. */
export function gstProvider(): GstProvider | null {
  const name = process.env.GST_FILING_PROVIDER ?? "", url = (process.env.GST_FILING_URL ?? "").replace(/\/+$/, ""), key = process.env.GST_FILING_KEY ?? "", secret = process.env.GST_FILING_SECRET ?? "";
  if (!Object.hasOwn(PROVIDERS, name) || !/^https:\/\/[a-z0-9.-]+$/i.test(url) || !key || !secret) return null;
  const id = JSON.stringify([name, url, key, secret]);
  if (made?.id !== id) made = { id, provider: PROVIDERS[name]({ url, key, secret }) };
  return made.provider;
}
