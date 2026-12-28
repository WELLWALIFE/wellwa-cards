// Brings something back from a copy that scripts/db-backup.mjs made (docs/BACKUP.md). Rows it never writes by itself: it shows them, or
// writes the SQL that a person reads and runs in the Supabase SQL editor (or with psql on a new project). Photos it puts back with --apply.
//   node scripts/db-restore.mjs                                          which copies there are
//   node scripts/db-restore.mjs 2026-12-29 cards username=wellwalife     the rows of the copy, and which columns are different today
//   node scripts/db-restore.mjs 2026-12-29 cards username=wellwalife --sql > /root/back.sql    the SQL that puts them back over today's
//   node scripts/db-restore.mjs 2026-12-29 --all --sql > /root/all.sql   everything, for a NEW empty project after all migrations
//   node scripts/db-restore.mjs --photos media/poster/<id>  [--apply]    photos that are gone from the storage
//   node scripts/db-restore.mjs --photos media --all        [--apply]    every photo of the copy, for the storage of a new project
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

process.umask(0o077);
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
try { for (const l of fs.readFileSync(path.join(APP, ".env.local"), "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch { /* the settings come from the environment */ }
const SUPA = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY, DIR = env.BACKUP_DIR || "/root/shubhora-backups";
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` }, enc = encodeURIComponent, out = (s) => process.stdout.write(`${s}\n`);
const args = process.argv.slice(2), flag = (f) => args.includes(f), words = args.filter((a) => !a.startsWith("--"));

const rowsIn = (day, table) => readline.createInterface({ input: fs.createReadStream(path.join(DIR, "db", day, `${table}.ndjson.gz`)).pipe(zlib.createGunzip()), crlfDelay: Infinity });
const metaOf = (day) => JSON.parse(fs.readFileSync(path.join(DIR, "db", day, "_meta.json"), "utf8"));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// One helper for this session of the database: it takes the columns the table has today (a new one keeps its default, one that is gone is
// left out, a computed one is not written). "over" = the row of the copy replaces the one that stands there; "keep" = only missing rows.
export const PUT = `create or replace function pg_temp.put(t text, data json, how text default 'keep') returns bigint language plpgsql as $put$
declare cols text; keys text; sets text; n bigint; r regclass := format('public.%I', t)::regclass;
begin
  select string_agg(format('%I', attname), ',' order by attnum) into cols from pg_attribute
   where attrelid = r and attnum > 0 and not attisdropped and attgenerated = '' and attname in (select json_object_keys(data->0));
  select string_agg(format('%I', a.attname), ',') into keys from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey) where i.indrelid = r and i.indisprimary;
  select string_agg(format('%1$I = excluded.%1$I', attname), ',') into sets from pg_attribute
   where attrelid = r and attnum > 0 and not attisdropped and attgenerated = '' and attidentity <> 'a' and attname in (select json_object_keys(data->0))
     and attnum not in (select unnest(i.indkey) from pg_index i where i.indrelid = r and i.indisprimary);
  execute format('insert into public.%I (%s) overriding system value select %s from json_populate_recordset(null::public.%I, $1) on conflict %s', t, cols, cols, t,
    case when how = 'over' and keys is not null and sets is not null then format('(%s) do update set %s', keys, sets) else 'do nothing' end) using data;
  get diagnostics n = row_count;
  return n;
end $put$;`;
/** Rows as a text the database takes letter by letter, whatever stands in them. */
export function quoted(rows) {
  const text = `[${rows.join(",\n")}]`; let tag = "c";
  while (text.includes(`$${tag}$`)) tag += "c";
  return `$${tag}$${text}$${tag}$`;
}
// The logins of a copy have no passwords. They get in again with "Forgot password", with Google, or with a new password from the admin panel.
export const LOGINS = (rows) => `with u as (select value as j from json_array_elements(${quoted(rows)}::json))
insert into auth.users (instance_id, id, aud, role, email, phone, encrypted_password, email_confirmed_at, phone_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', (j->>'id')::uuid, 'authenticated', 'authenticated', nullif(j->>'email', ''), nullif(j->>'phone', ''), '', (j->>'email_confirmed_at')::timestamptz, (j->>'phone_confirmed_at')::timestamptz, (j->>'last_sign_in_at')::timestamptz,
  coalesce(j->'app_metadata', '{}')::jsonb, coalesce(j->'user_metadata', '{}')::jsonb, (j->>'created_at')::timestamptz, (j->>'updated_at')::timestamptz, '', '', '', '' from u on conflict do nothing;
with u as (select value as j from json_array_elements(${quoted(rows)}::json)), i as (select e.value as j from u, json_array_elements(case when json_typeof(u.j->'identities') = 'array' then u.j->'identities' else '[]' end) e)
insert into auth.identities (id, user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
select coalesce((j->>'identity_id')::uuid, gen_random_uuid()), (j->>'user_id')::uuid, j->>'provider', j->>'id', coalesce(j->'identity_data', '{}')::jsonb, (j->>'last_sign_in_at')::timestamptz, (j->>'created_at')::timestamptz, (j->>'updated_at')::timestamptz from i on conflict do nothing;`;
// The whole of a copy is only ever played into a database that has no accounts yet, never over the running one.
export const NEW_ONLY = `do $e$ begin if exists (select 1 from auth.users) or exists (select 1 from public.profiles) then raise exception 'This database has accounts in it. The whole copy is only for a new, empty project.'; end if; end $e$;`;
// Numbers that the database counts up by itself go on after the highest one.
export const COUNTERS = `do $n$ declare r record; m bigint; begin
  for r in select c.relname as t, a.attname as col, pg_get_serial_sequence(format('public.%I', c.relname), a.attname) as s from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and pg_get_serial_sequence(format('public.%I', c.relname), a.attname) is not null loop
    execute format('select max(%I) from public.%I', r.col, r.t) into m;
    if m is not null then perform setval(r.s, m); end if;
  end loop; end $n$;`;

/** Everything as SQL, piece by piece (never the whole database in memory). */
export async function* allSql(day) {
  yield `-- Everything of the copy of ${day}, for a NEW project: first the structure (scripts/db-schema.mjs), then this with psql.
begin;
${NEW_ONLY}
set local session_replication_role = replica;   -- no triggers, no checks between tables while it is filled
${PUT}`;
  for (const t of Object.keys(metaOf(day).tables)) {
    let pack = [], size = 0;
    if (t !== "_auth_users") yield `delete from public."${t}";   -- what the structure's files put in by themselves`;
    const flush = () => { const p = pack; pack = []; size = 0; return t === "_auth_users" ? LOGINS(p) : `select pg_temp.put('${t}', ${quoted(p)});`; };
    for await (const line of rowsIn(day, t)) { if (!line) continue; pack.push(line); size += line.length; if (size > 400_000 || pack.length >= 500) yield flush(); }
    if (pack.length) yield flush();
  }
  yield `${COUNTERS}\ncommit;`;
}

async function main() {
  if (flag("--photos")) return photos(words[0] ?? "", flag("--apply"), flag("--all"));
  const [day, table, ...where] = words;
  if (!day) { for (const d of fs.readdirSync(path.join(DIR, "db")).filter((x) => /^\d{4}-/.test(x)).sort()) { const m = metaOf(d); out(`${d}  ${Object.keys(m.tables).length} tables${m.problems.length ? `  NOT WHOLE: ${m.problems.join("; ").slice(0, 200)}` : ""}`); } return; }
  if (flag("--all")) { if (!flag("--sql")) throw new Error("--all needs --sql"); for await (const s of allSql(day)) out(s); return; }
  const conds = where.map((w) => { const i = w.indexOf("="); if (i < 1) throw new Error(`"${w}" is not column=value`); return [w.slice(0, i), w.slice(i + 1)]; });
  if (!table || !conds.length) throw new Error("say which rows: <day> <table> <column>=<value>");
  const pk = metaOf(day).tables[table]?.pk ?? [], hits = [];
  for await (const line of rowsIn(day, table)) { if (!line) continue; const r = JSON.parse(line); if (conds.every(([k, v]) => (typeof r[k] === "object" ? JSON.stringify(r[k]) : String(r[k])) === v)) hits.push([line, r]); }
  if (flag("--sql")) { if (hits.length) out(`-- ${hits.length} row(s) of ${table} from the copy of ${day}, put back over what stands there now\n${PUT}\nselect pg_temp.put('${table}', ${quoted(hits.map(([l]) => l))}, 'over');`); else out("-- the copy has no such row"); return; }
  out(`${table}, copy of ${day}: ${hits.length} row(s)`);
  for (const [, r] of hits.slice(0, 50)) {
    const id = pk.map((k) => `${k}=${r[k]}`).join(" ");
    let now; try { const q = await fetch(`${SUPA}/rest/v1/${enc(table)}?select=*&${pk.map((k) => `${enc(k)}=eq.${enc(r[k])}`).join("&")}`, { headers: H, signal: AbortSignal.timeout(30_000) }); now = q.ok ? (await q.json())[0] ?? null : undefined; } catch { now = undefined; }
    if (now === undefined || !pk.length) { out(`  ${id}: today's row could not be read`); continue; }
    if (!now) { out(`  ${id}: not there today`); continue; }
    const diff = Object.keys(r).filter((k) => !same(r[k], now[k])).map((k) => { const a = r[k], b = now[k], inside = a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) ? [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((x) => !same(a[x], b[x])) : []; return inside.length ? `${k} (${inside.slice(0, 12).join(", ")})` : k; });
    out(`  ${id}: ${diff.length ? `different today: ${diff.join(", ")}` : "the same today"}`);
  }
}

/** Photos of the copy that the storage does not have any more; with `all` every photo of the copy (the storage of a new project is empty). */
async function photos(prefix, apply, all) {
  const book = JSON.parse(fs.readFileSync(path.join(DIR, "files.json"), "utf8")), TYPE = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", pdf: "application/pdf" };
  const ids = Object.keys(book).filter((id) => id.startsWith(prefix) && (all || book[id].gone)); let back = 0;
  out(`${ids.length} photo(s) under "${prefix}" ${all ? "are in the copy" : "are gone from the storage and are in the copy"}`);
  for (const id of ids) {
    const file = path.join(DIR, "files", id); if (!fs.existsSync(file)) { out(`  ${id}: not in the copy`); continue; }
    if (!apply) { out(`  ${id}${book[id].gone ? `  (gone since ${book[id].gone})` : ""}`); continue; }
    // "x-upsert: false": a photo that stands there again meanwhile is never written over.
    const r = await fetch(`${SUPA}/storage/v1/object/${id.split("/").map(enc).join("/")}`, { method: "POST", headers: { ...H, "x-upsert": "false", "Content-Type": TYPE[id.split(".").pop().toLowerCase()] ?? "application/octet-stream" }, body: fs.readFileSync(file), signal: AbortSignal.timeout(60_000) }).catch((e) => ({ ok: false, status: String(e?.message ?? e) }));
    out(`  ${id}: ${r.ok ? "put back" : `not put back (${r.status})`}`); if (r.ok) back += 1;
  }
  if (apply) out(`${back} of ${ids.length} put back`);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(String(e?.message ?? e)); process.exitCode = 1; });
