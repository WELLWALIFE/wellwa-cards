import "server-only";
// The logins the owner gave to ChatGPT or Claude (tables of migration 0140; rules in mcp-calc.ts). Only hashes are kept: whoever reads
// the table cannot use what stands in it. A code works once and for five minutes, an access token for an hour; a refresh token is
// changed at every use, and an old one that turns up again ends the login.
import { createHash, randomBytes } from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { appOf, idDocument, pkceOk, type AskFor, type Scope } from "@/lib/mcp-calc";

const HOUR = 3600_000, CODE_MS = 5 * 60_000, ACCESS_S = 3600, IDLE_MS = 90 * 24 * HOUR, RETRY_MS = 2 * 60_000;
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const fresh = (kind: "c" | "a" | "r") => `sho${kind}_${randomBytes(32).toString("base64url")}`;
const iso = (ms: number) => new Date(ms).toISOString();
const enc = encodeURIComponent;
const list = <T,>(r: { data: T[] | null } | null): T[] => (Array.isArray(r?.data) ? r!.data! : []);
const send = (method: string, body: unknown, prefer = "return=minimal"): RequestInit => ({ method, headers: { Prefer: prefer }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export type Login = { id: string; owner_id: string; client_id: string; app: string; scope: Scope; access_until: string; refresh_was: string; turned_at: string; used_at: string; created_at: string };
export type Tokens = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };
export const appsReady = async (): Promise<boolean> => (await restAsService("app_logins?select=id&limit=1").catch(() => null))?.ok === true;

/** An app that describes itself (DCR). Only return addresses of the known apps are taken. null = refused. */
export async function register(name: unknown, uris: unknown): Promise<{ id: string; redirect_uris: string[]; name: string } | null> {
  const redirect_uris = [...new Set(Array.isArray(uris) ? uris : [])].filter((u): u is string => !!appOf(u)).slice(0, 10);
  if (!redirect_uris.length || redirect_uris.length !== (Array.isArray(uris) ? new Set(uris).size : 0)) return null;
  const c = { id: `shoapp_${randomBytes(16).toString("hex")}`, name: typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 80) : "", redirect_uris };
  return (await restAsService("app_clients", send("POST", c))).ok ? c : null;
}
/** May this client be sent back to this address? Its own description is read where the id is an address (CIMD). */
export async function clientOk(ask: Pick<AskFor, "client_id" | "redirect_uri">): Promise<boolean> {
  const doc = idDocument(ask.client_id);
  if (doc) {
    const j = await fetch(doc, { redirect: "error", signal: AbortSignal.timeout(6000), headers: { Accept: "application/json" }, cache: "no-store" }).then(async (r) => (r.ok ? (JSON.parse((await r.text()).slice(0, 20_000)) as { client_id?: string; redirect_uris?: string[] }) : null)).catch(() => null);
    return !!j && j.client_id === doc && Array.isArray(j.redirect_uris) && j.redirect_uris.includes(ask.redirect_uri);
  }
  if (!/^shoapp_[0-9a-f]{32}$/.test(ask.client_id)) return false;
  const c = list(await restAsService<{ redirect_uris: string[] }[]>(`app_clients?id=eq.${ask.client_id}&select=redirect_uris&limit=1`))[0];
  return !!c && c.redirect_uris.includes(ask.redirect_uri);
}
export async function giveCode(ownerId: string, ask: AskFor, scope: Scope): Promise<string> {
  const code = fresh("c");
  await restAsService(`app_codes?expires_at=lt.${enc(iso(Date.now()))}`, { method: "DELETE" }).catch(() => null);
  const r = await restAsService("app_codes", send("POST", { hash: hash(code), owner_id: ownerId, client_id: ask.client_id, redirect_uri: ask.redirect_uri, challenge: ask.challenge, scope, app: ask.app, expires_at: iso(Date.now() + CODE_MS) }));
  return r.ok ? code : "";
}
const pair = () => { const access = fresh("a"), refresh = fresh("r"), now = Date.now(); return { access, refresh, row: { access_hash: hash(access), access_until: iso(now + ACCESS_S * 1000), refresh_hash: hash(refresh), turned_at: iso(now), used_at: iso(now) } }; };
const told = (p: { access: string; refresh: string }, scope: Scope): Tokens => ({ access_token: p.access, token_type: "Bearer", expires_in: ACCESS_S, refresh_token: p.refresh, scope: scope === "write" ? "read write" : "read" });

type CodeRow = { owner_id: string; client_id: string; redirect_uri: string; challenge: string; scope: Scope; app: string; expires_at: string };
/** The code is taken out of the table as it is read, so it can be used once only, also by a wrong try. */
export async function codeToTokens(code: string, clientId: string, redirect: string, verifier: unknown): Promise<Tokens | null> {
  if (!/^shoc_[\w-]{43}$/.test(code)) return null;
  const c = list(await restAsService<CodeRow[]>(`app_codes?hash=eq.${hash(code)}`, { method: "DELETE", headers: { Prefer: "return=representation" } }))[0];
  if (!c || Date.parse(c.expires_at) < Date.now() || c.client_id !== clientId || c.redirect_uri !== redirect || !pkceOk(verifier, c.challenge)) return null;
  const p = pair();
  // One login per app: connecting again takes the place of the old one.
  await restAsService(`app_logins?owner_id=eq.${c.owner_id}&app=eq.${enc(c.app)}`, { method: "DELETE" });
  const r = await restAsService("app_logins", send("POST", { owner_id: c.owner_id, client_id: c.client_id, app: c.app, scope: c.scope, ...p.row }));
  return r.ok ? told(p, c.scope) : null;
}
export async function refreshTokens(refresh: string, clientId: string): Promise<Tokens | null> {
  if (!/^shor_[\w-]{43}$/.test(refresh)) return null;
  const h = hash(refresh), p = pair(), back = "return=representation", alive = `&client_id=eq.${enc(clientId)}&used_at=gt.${enc(iso(Date.now() - IDLE_MS))}`;
  const now = list(await restAsService<Login[]>(`app_logins?refresh_hash=eq.${h}${alive}`, send("PATCH", { ...p.row, refresh_was: h }, back)))[0];
  if (now) return told(p, now.scope);
  const old = list(await restAsService<Login[]>(`app_logins?refresh_was=eq.${h}&select=*&limit=1`))[0];
  if (!old) return null;
  // The answer to the last turn may have been lost on the way: within two minutes the same one is taken once more.
  if (old.client_id === clientId && Date.now() - Date.parse(old.turned_at) < RETRY_MS) {
    const again = list(await restAsService<Login[]>(`app_logins?id=eq.${old.id}&refresh_was=eq.${h}`, send("PATCH", { ...p.row, turned_at: old.turned_at }, back)))[0];
    return again ? told(p, again.scope) : null;
  }
  await restAsService(`app_logins?id=eq.${old.id}`, { method: "DELETE" });
  return null;
}
export async function loginOf(authorization: string | null): Promise<Login | null> {
  const t = /^Bearer (shoa_[\w-]{43})$/i.exec(authorization ?? "")?.[1];
  if (!t) return null;
  const x = list(await restAsService<Login[]>(`app_logins?access_hash=eq.${hash(t)}&access_until=gt.${enc(iso(Date.now()))}&select=*&limit=1`))[0];
  if (x && Date.now() - Date.parse(x.used_at) > 10 * 60_000) void restAsService(`app_logins?id=eq.${x.id}`, send("PATCH", { used_at: iso(Date.now()) })).catch(() => null);
  return x ?? null;
}
export const loginsOf = async (ownerId: string) => list(await restAsService<Login[]>(`app_logins?owner_id=eq.${ownerId}&select=id,app,scope,used_at,created_at&order=created_at.desc&limit=20`)).map((x) => ({ id: x.id, app: x.app, scope: x.scope, used_at: x.used_at, created_at: x.created_at }));
export const endLogin = async (ownerId: string, id: string): Promise<boolean> => (await restAsService(`app_logins?id=eq.${id}&owner_id=eq.${ownerId}`, { method: "DELETE" })).ok;
/** The app says it no longer needs its login (either token). */
export async function revoke(token: string): Promise<void> {
  if (/^sho[ar]_[\w-]{43}$/.test(token)) await restAsService(`app_logins?${token.startsWith("shoa_") ? "access_hash" : "refresh_hash"}=eq.${hash(token)}`, { method: "DELETE" });
}
