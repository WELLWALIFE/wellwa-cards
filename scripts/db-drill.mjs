// The restore drill (docs/BACKUP.md): builds the whole structure from this folder's files in a throw-away Postgres in memory (PGlite), prints
// its fingerprint (compare with scripts/db-fingerprint.sql on the live database), and, when a day is given, plays that day's copy into it,
// takes every table out again and compares it row by row with the copy. Prints numbers and names only, never a value of a row.
//   npm i --prefix /tmp/pg @electric-sql/pglite                       (once; it is not one of the app's own packages)
//   node scripts/db-drill.mjs /tmp/pg                                 the structure only
//   node scripts/db-drill.mjs /tmp/pg 2026-12-29                      with the copy of that day (BACKUP_DIR, else /root/shubhora-backups)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { schemaFiles } from "./db-schema.mjs";
import { allSql } from "./db-restore.mjs";

const [lib, day] = process.argv.slice(2), HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.BACKUP_DIR || "/root/shubhora-backups";
if (!lib) { console.log("say the folder that has node_modules/@electric-sql/pglite"); process.exit(2); }
const { PGlite } = await import(pathToFileURL(createRequire(path.resolve(lib, "x.js")).resolve("@electric-sql/pglite")).href);

// What a new Supabase project brings by itself, as far as our files touch it.
const SUPABASE = `create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions; create publication supabase_realtime;
create table auth.users (instance_id uuid, id uuid primary key, aud varchar(255), role varchar(255), email varchar(255), encrypted_password varchar(255), email_confirmed_at timestamptz, invited_at timestamptz, confirmation_token varchar(255), recovery_token varchar(255), email_change_token_new varchar(255), email_change varchar(255), last_sign_in_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_super_admin bool, created_at timestamptz, updated_at timestamptz, phone text unique, phone_confirmed_at timestamptz, banned_until timestamptz, is_anonymous bool not null default false, deleted_at timestamptz);
create table auth.identities (provider_id text not null, user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz, email text generated always as (lower(identity_data->>'email')) stored, id uuid primary key default gen_random_uuid(), unique (provider_id, provider));
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table storage.buckets (id text primary key, name text not null, owner uuid, created_at timestamptz default now(), updated_at timestamptz default now(), public bool default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, created_at timestamptz default now(), updated_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`;

const db = new PGlite(); let wrong = 0;
await db.exec(SUPABASE);
for (const f of schemaFiles()) try { await db.exec(f.sql); } catch (e) { wrong += 1; console.log(`${f.name}: ${String(e?.message).slice(0, 200)}`); await db.exec("rollback").catch(() => {}); }
console.log(wrong ? `${wrong} files did not run` : "the structure is built, every file ran");
for (const r of (await db.exec(fs.readFileSync(path.join(HERE, "db-fingerprint.sql"), "utf8"))).at(-1).rows) console.log(`  ${r.part.padEnd(9)} ${String(r.n).padStart(5)}  ${r.mark}`);

if (day) {
  const have = new Set((await db.query("select tablename from pg_tables where schemaname = 'public'")).rows.map((r) => r.tablename));
  const meta = JSON.parse(fs.readFileSync(path.join(DIR, "db", day, "_meta.json"), "utf8")), missing = Object.keys(meta.tables).filter((t) => t !== "_auth_users" && !have.has(t));
  console.log(`tables of the copy that the files do not make: ${missing.join(", ") || "none"}`);
  const t0 = Date.now();
  for await (const s of allSql(day)) {
    const t = /^(?:select pg_temp\.put\('|delete from public\.")([^'"]+)/.exec(s)?.[1]; if (t && missing.includes(t)) continue;
    try { await db.exec(s); } catch (e) { console.log(`FAILED at ${t ?? s.slice(0, 60).replace(/\s+/g, " ")}: ${String(e?.message).slice(0, 200)}`); process.exit(1); }
  }
  console.log(`played back in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // The order of the keys inside a JSON value says nothing, everything else has to be the same.
  const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v), same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  let rows = 0;
  for (const [t, m] of Object.entries(meta.tables)) {
    if (missing.includes(t)) continue;
    const was = zlib.gunzipSync(fs.readFileSync(path.join(DIR, "db", day, `${t}.ndjson.gz`))).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    if (t === "_auth_users") {
      const c = (await db.query("select (select count(*)::int from auth.users) u, (select count(*)::int from auth.identities) i")).rows[0], ways = was.reduce((a, u) => a + (u.identities?.length ?? 0), 0);
      console.log(`logins: ${c.u} of ${was.length}, ways to log in: ${c.i} of ${ways}`); if (c.u !== was.length || c.i !== ways) wrong += 1; continue;
    }
    const now = (await db.query(`select row_to_json(t)::text as j from public."${t}" t`)).rows.map((r) => JSON.parse(r.j)), id = (r) => (m.pk.length ? m.pk.map((k) => String(r[k])).join("|") : JSON.stringify(canon(r))), by = new Map(now.map((r) => [id(r), r]));
    const bad = new Set(); let off = 0;
    for (const r of was) { const x = by.get(id(r)), d = x ? Object.keys(r).filter((k) => !same(r[k], x[k])) : ["(row)"]; if (d.length) { off += 1; d.forEach((k) => bad.add(k)); } }
    rows += was.length; if (off || now.length !== was.length) { wrong += 1; console.log(`  ${t}: ${now.length} of ${was.length} rows, ${off} different in ${[...bad].slice(0, 8).join(", ")}`); }
  }
  console.log(`${rows} rows compared, ${wrong ? `${wrong} things are not right` : "all the same"}`);
}
process.exit(wrong ? 1 : 0);
