// For the tests of the books only: a database in memory that knows the filters of PostgREST, and takes the columns, the defaults, the
// allowed words and the unique keys of its tables from the project's own migrations. A column that no migration made is an error here as
// it would be there. No page reads this file. const x = standIn(); globalThis.fetch = x.fetch; x.db.ms_bills = [...]
import fs from "node:fs";

const DIR = new URL("../../supabase/migrations/", import.meta.url), TYPE = "uuid|text\\[\\]|text|jsonb|boolean|date|integer|bigint|smallint|numeric|timestamptz";
const cut = (s) => { const out = []; let d = 0, at = "", quo = false; for (const c of s) { if (c === '"') quo = !quo; if (!quo && "([{".includes(c)) d += 1; if (!quo && ")]}".includes(c)) d -= 1; if (c === "," && !d && !quo) { out.push(at); at = ""; } else at += c; } return at ? [...out, at] : out; };
/** "where … and …" of a unique key, as a question to a row. A condition it does not know is an error, so that no key is checked wrongly. */
const only = (s) => { const parts = s.replace(/^\s*where\s+/, "").trim().split(/\s+and\s+/).filter(Boolean).map((p) => { let m; if ((m = /^(\w+) is( not)? null$/.exec(p))) return (r) => ((r[m[1]] ?? null) !== null) === !!m[2]; if ((m = /^(\w+) (<>|=) '([^']*)'$/.exec(p))) return (r) => (r[m[1]] === m[3]) === (m[2] === "="); if ((m = /^(\w+) in \(([^)]+)\)$/.exec(p))) return (r) => m[2].split(",").map((x) => x.trim().replace(/'/g, "")).includes(r[m[1]]); if ((m = /^(\w+) \? '(\w+)'$/.exec(p))) return (r) => !!r[m[1]] && m[2] in r[m[1]]; throw new Error(`unknown condition: ${p}`); }); return (r) => parts.every((f) => f(r)); };
/** What the migrations say of every ms_ table and of biz_records. */
function tables() {
  const out = {}, table = (t) => (out[t] ??= { cols: {}, keys: [], pk: [] });
  for (const f of fs.readdirSync(DIR).filter((n) => /^\d{4}.*\.sql$/.test(n)).sort()) {
    const sql = fs.readFileSync(new URL(f, DIR), "utf8").replace(/--[^\n]*/g, "");
    const col = (t, name, type, rest) => { const def = /default\s+('(?:[^']|'')*'|[a-z_]+\(\)|-?\d+|true|false)/.exec(rest)?.[1] ?? null, words = new RegExp(`\\b${name} in \\(([^)]+)\\)`).exec(rest)?.[1]; table(t).cols[name] = { type, def, words: words ? [...words.matchAll(/'([^']*)'/g)].map((m) => m[1]) : null }; if (/primary key/.test(rest)) { table(t).pk = [name]; table(t).keys.push([name]); } };
    for (const m of sql.matchAll(/create table if not exists public\.(ms_\w+|biz_records) \(([\s\S]*?)\n\);/g)) for (const raw of cut(m[2])) {
      const line = raw.trim(), k = /^(primary key|unique) \(([^)]+)\)/.exec(line), c = new RegExp(`^([a-z0-9_]+)\\s+(${TYPE})\\b([\\s\\S]*)$`).exec(line);
      if (k) { const list = k[2].split(",").map((s) => s.trim()); table(m[1]).keys.push(list); if (k[1] === "primary key") table(m[1]).pk = list; } else if (c) col(m[1], c[1], c[2], c[3]);
    }
    for (const m of sql.matchAll(new RegExp(`alter table public\\.(ms_\\w+|biz_records) add column if not exists ([a-z0-9_]+)\\s+(${TYPE})\\b([^;]*);`, "g"))) col(m[1], m[2], m[3], m[4]);
    for (const m of sql.matchAll(/create unique index if not exists \w+ on public\.(ms_\w+) \(((?:[^()]|\([^()]*\))+)\)([^;]*);/g)) table(m[1]).keys.push(Object.assign(m[2].split(",").map((s) => s.trim().replace(/^\(|\)$|'/g, "")), { only: only(m[3]) }));
    for (const m of sql.matchAll(/alter table public\.(ms_\w+) add constraint \w+\s+check \((\w+) in \(([^)]+)\)\)/g)) if (table(m[1]).cols[m[2]]) table(m[1]).cols[m[2]].words = [...m[3].matchAll(/'([^']*)'/g)].map((x) => x[1]);
  }
  return out;
}
export const TABLES = tables();
const date = (v) => (/^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : NaN);
const cmp = (a, b) => { const x = date(a), y = date(b); if (!Number.isNaN(x) && !Number.isNaN(y)) return x - y; const m = Number(a), n = Number(b); return a !== "" && b !== "" && !Number.isNaN(m) && !Number.isNaN(n) ? m - n : a < b ? -1 : a > b ? 1 : 0; };
const read = (r, name) => { const p = name.split(/->>?/); let v = r[p[0]]; for (const k of p.slice(1)) v = v?.[k]; return v; };
const inside = (a, b) => (b && typeof b === "object" ? (Array.isArray(b) ? Array.isArray(a) && b.every((x) => a.some((y) => inside(y, x))) : !!a && typeof a === "object" && Object.entries(b).every(([k, v]) => inside(a[k], v))) : a === b);
function holds(v, e) {
  if (e.startsWith("not.")) return !holds(v, e.slice(4));
  const i = e.indexOf("."), op = e.slice(0, i), arg = e.slice(i + 1), s = v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (op === "is") return arg === "null" ? s === null : s === arg; if (op === "cs") return inside(v, JSON.parse(arg)); if (s === null) return false;
  if (op === "in") return cut(arg.slice(1, -1)).map((x) => x.replace(/^"|"$/g, "")).includes(s); if (op === "like" || op === "ilike") return new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`, op === "ilike" ? "i" : "").test(s);
  const c = cmp(s, arg), ok = { eq: c === 0, neq: c !== 0, lt: c < 0, lte: c <= 0, gt: c > 0, gte: c >= 0 }[op]; if (ok === undefined) throw new Error(`unknown filter ${e}`); return ok;
}
const logic = (r, s, all) => cut(s)[all ? "every" : "some"]((p) => (p.startsWith("and(") ? logic(r, p.slice(4, -1), true) : p.startsWith("or(") ? logic(r, p.slice(3, -1), false) : holds(read(r, p.slice(0, p.indexOf("."))), p.slice(p.indexOf(".") + 1))));

export function standIn({ people = {}, paths = new Map() } = {}) {
  let seq = 0; const db = {}, off = new Set(), seen = [], /** the private store: path → bytes */ files = new Map(), uuid = () => `00000000-0000-4000-9000-${String(++seq).padStart(12, "0")}`;
  const fresh = (c) => (c.def === null ? null : c.def === "now()" ? new Date().toISOString() : c.def === "gen_random_uuid()" ? uuid() : c.def.startsWith("'") ? (c.type === "jsonb" ? JSON.parse(c.def.slice(1, -1)) : c.type === "text[]" ? [] : c.def.slice(1, -1)) : c.def === "true" || c.def === "false" ? c.def === "true" : Number(c.def));
  const check = (t, body) => { const T = TABLES[t]; if (!T) return; for (const [k, v] of Object.entries(body)) { const c = T.cols[k]; if (!c) throw Object.assign(new Error(`${t}.${k} is in no migration`), { code: "PGRST204" }); if (c.words && !c.words.includes(v)) throw Object.assign(new Error(`${t}.${k} cannot be ${v}`), { code: "23514" }); if (c.type === "uuid" && v !== null && !/^[0-9a-f-]{36}$/i.test(v)) throw Object.assign(new Error(`${t}.${k} is no uuid: ${v}`), { code: "22P02" }); } };
  /** Times come back the way the database writes them. */
  const kept = (t, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && TABLES[t]?.cols[k]?.type === "timestamptz" ? new Date(v).toISOString().replace("Z", "+00:00") : structuredClone(v)]));
  const twin = (t, row, except) => (TABLES[t]?.keys ?? []).find((key) => (!key.only || key.only(row)) && key.every((k) => read(row, k) !== null && read(row, k) !== undefined) && (db[t] ?? []).some((r) => r !== except && (!key.only || key.only(r)) && key.every((k) => String(read(r, k)) === String(read(row, k)))));
  function rest(u, method, init) {
    const out = (status, b) => new Response(b === null ? null : JSON.stringify(b), { status }), t = u.pathname.split("/").pop(), prefer = String(init.headers?.Prefer ?? ""), body = init.body ? JSON.parse(init.body) : null;
    if (off.has(t) || (t.startsWith("ms_") && !TABLES[t] && !u.pathname.includes("/rpc/"))) return out(404, { code: "PGRST205", message: `Could not find the table 'public.${t}' in the schema cache` });
    if (u.pathname.includes("/rpc/")) { if (t === "ms_qty_add") { const i = (db.ms_items ?? []).find((x) => x.id === body.p_item); if (i) i.qty += body.p_delta; } return out(200, null); }
    const rows = (db[t] ??= []), hit = rows.filter((r) => [...u.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict"].includes(k)).every(([k, e]) => (k === "or" ? logic(r, e.slice(1, -1), false) : k === "and" ? logic(r, e.slice(1, -1), true) : holds(read(r, k), e))));
    const sel = u.searchParams.get("select"), want = !sel || sel === "*" || sel.includes("(") ? null : sel.split(",").map((c) => { const [as, path] = c.includes(":") ? c.split(":") : [c.split(/->>?/).pop(), c]; return { as, path, col: path.split("->")[0] }; }), show = (r) => { if (!want) return structuredClone(r); if (TABLES[t]) for (const { col } of want) if (!(col in TABLES[t].cols)) throw Object.assign(new Error(`${t}.${col} is in no migration`), { code: "42703" }); return structuredClone(Object.fromEntries(want.map((c) => [c.as, read(r, c.path) ?? null]))); };
    const answer = (list, status) => out(status, prefer.includes("representation") ? list.map(show) : null);
    if (method === "GET") {
      const by = (u.searchParams.get("order") ?? "").split(",").filter(Boolean).map((x) => x.split(".")), sorted = [...hit].sort((a, b) => { for (const [k, dir] of by) { const x = a[k], y = b[k], c = x === y ? 0 : x === null || x === undefined ? 1 : y === null || y === undefined ? -1 : cmp(String(x), String(y)); if (c) return dir === "desc" ? -c : c; } return 0; }), from = Number(u.searchParams.get("offset") ?? 0);
      return out(200, sorted.slice(from, from + Math.min(1000, Number(u.searchParams.get("limit") ?? 1000))).map(show));
    }
    if (method === "POST") {
      const made = [];
      for (const one of Array.isArray(body) ? body : [body]) {
        check(t, one); const T = TABLES[t], row = { ...(T ? Object.fromEntries(Object.entries(T.cols).map(([k, c]) => [k, fresh(c)])) : { id: uuid() }), ...kept(t, one) }, pk = u.searchParams.get("on_conflict")?.split(",") ?? T?.pk ?? ["id"], same = rows.find((r) => pk.every((k) => String(r[k]) === String(row[k])));
        if (same && prefer.includes("merge-duplicates")) { Object.assign(same, kept(t, one)); made.push(same); continue; } if (same && prefer.includes("ignore-duplicates")) continue;
        const key = twin(t, row); if (key) { if (prefer.includes("ignore-duplicates")) continue; return out(409, { code: "23505", message: `duplicate key value: ${key.join(", ")}` }); } rows.push(row); made.push(row);
      }
      return answer(made, 201);
    }
    if (method === "PATCH") { check(t, body); for (const r of hit) { const next = { ...r, ...kept(t, body) }, key = twin(t, next, r); if (key) return out(409, { code: "23505", message: `duplicate key value: ${key.join(", ")}` }); Object.assign(r, next); } return answer(hit, prefer.includes("representation") ? 200 : 204); }
    if (method === "DELETE") { db[t] = rows.filter((r) => !hit.includes(r)); return answer(hit, prefer.includes("representation") ? 200 : 204); }
    return out(405, {});
  }
  const token = (id) => `x.${Buffer.from(JSON.stringify({ sub: id })).toString("base64url")}.y`;
  const fetch = async (url, init = {}) => {
    const u = new URL(String(url?.url ?? url)), method = (init.method ?? "GET").toUpperCase();
    if (u.host !== "db.test") { seen.push(`OUTSIDE ${u.href}`); return new Response("{}", { status: 503 }); }
    if (u.pathname === "/auth/v1/user") { try { const id = JSON.parse(Buffer.from(String(init.headers.Authorization).slice(7).split(".")[1], "base64url")).sub; return new Response(JSON.stringify({ id, email: `${id.slice(-4)}@test.local`, app_metadata: people[id] ?? {} })); } catch { return new Response("{}", { status: 401 }); } }
    if (u.pathname.startsWith("/auth/v1/admin/users/")) { const id = u.pathname.split("/").pop(); return new Response(JSON.stringify({ id, app_metadata: people[id] ?? {} })); }
    if (u.pathname.startsWith("/storage/v1/object/")) {
      const sign = u.pathname.startsWith("/storage/v1/object/sign/"), key = decodeURIComponent(u.pathname.slice(sign ? 24 : 19)), not = () => new Response(JSON.stringify({ error: "not_found" }), { status: 400 });
      if (sign) return files.has(key) ? new Response(JSON.stringify({ signedURL: `/object/sign/${key}?token=t` })) : not(); if (method === "POST") { files.set(key, Buffer.from(await new Response(init.body).arrayBuffer())); return new Response("{}"); }
      if (method === "DELETE") return files.delete(key) ? new Response("{}") : not(); return files.has(key) ? new Response(files.get(key)) : not();
    }
    if (!u.pathname.startsWith("/rest/v1/")) return new Response("[]"); seen.push(`${method} ${decodeURIComponent(u.pathname.slice(9) + u.search)}`);
    try { return rest(u, method, init); } catch (e) { return new Response(JSON.stringify({ code: e.code ?? "XX000", message: e.message }), { status: 400 }); }
  };
  /** Calls a route the way the app does. `paths`: the real address of a route, for logins whose ticks open only some of them. */
  const call = async (route, method, query, who, body) => { const r = await route[method](new Request(`http://app.test${paths.get(route) ?? "/api"}${query}`, { method, headers: { ...(who ? { Authorization: `Bearer ${token(who)}` } : {}), "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, d: await r.json().catch(() => null) }; };
  return { db, off, seen, files, token, fetch, call, put: (t, rows) => { db[t] = (db[t] ?? []).concat(rows.map((r) => ({ ...(TABLES[t] ? Object.fromEntries(Object.entries(TABLES[t].cols).map(([k, c]) => [k, fresh(c)])) : {}), ...kept(t, r) }))); } };
}
