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
