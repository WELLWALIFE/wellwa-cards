// Every night (28 Dec 2026): a copy of the whole database and of the uploaded photos on OUR server. The database (Supabase) makes none on
// its free plan, and on 18 Dec 2026 a wrong clean-up took 212 photos that nobody had a copy of. How to bring something back: docs/BACKUP.md.
//     cd /opt/neuraledge/app && node scripts/db-backup.mjs            makes the copy of the day (a second run replaces it)
//     cd /opt/neuraledge/app && node scripts/db-backup.mjs --look     only says which copies there are, and reads the newest one through
//     cd /opt/neuraledge/app && node scripts/db-backup.mjs --accept   the smaller numbers it warned about are right (cleared on purpose)
// Cron: deploy.sh writes /etc/cron.d/shubhora-db-backup, 02:15 IST. The watchman rings when a night fails (job "db-backup").
//
// /root/shubhora-backups/            only root may open it: the copies hold everything, also keys and phone numbers
//   db/2026-12-29/<table>.ndjson.gz  one row in each line, every table the database has (a new table is in it by itself)
//   db/2026-12-29/_auth_users…gz     the logins WITHOUT passwords: the service does not hand those out
//   db/2026-12-29/_schema.json.gz    the names of all tables and columns of that day
//   db/2026-12-29/_meta.json         rows, sizes and check sums
//   files/media/…, files/biz-docs/…  the photos and papers; one that is gone from the storage stays here for 30 more days
// 30 days are kept. That is also what the privacy page promises to somebody who deletes the account: change both together.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { jobRuns } from "../bridge/job-runs.mjs";

process.umask(0o077);
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
try { for (const l of fs.readFileSync(path.join(APP, ".env.local"), "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch { /* the settings come from the environment */ }
const SUPA = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const DIR = env.BACKUP_DIR || "/root/shubhora-backups", DB = path.join(DIR, "db"), FILES = path.join(DIR, "files"), LIST = path.join(DIR, "files.json");
const KEEP_DAYS = 30, KEEP_AT_LEAST = 7, PAGE = 1000, FILES_MB = Number(env.BACKUP_FILES_MB || 20), WAIT = Number(env.BACKUP_WAIT_MS || 2000);
const ACCEPT = process.argv.includes("--accept");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const enc = encodeURIComponent, mb = (b) => `${(b / 1048576).toFixed(1)} MB`, say = (t) => console.log(`${new Date().toISOString()} [backup] ${t}`);
const dayOf = (t) => new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10);   // the day in India
const DAY = /^\d{4}-\d\d-\d\d$/;

/** One question; tried again when the line or the service hiccups. Throws when it stays without a good answer. */
async function ask(url, init = {}) {
  for (let i = 0; ; i++) {
    let why;
    try {
      const r = await fetch(`${SUPA}${url}`, { ...init, headers: { ...H, ...init.headers }, signal: AbortSignal.timeout(60_000) });
      if (r.ok) return r;
      why = `answered ${r.status}`; await r.body?.cancel();
      if (r.status >= 400 && r.status < 500 && ![408, 425, 429].includes(r.status)) i = 99;
    } catch (e) { why = e?.name === "TimeoutError" ? "no answer in 60 s" : String(e?.message ?? e); }
    if (i >= 3) throw new Error(why);
    await new Promise((r) => setTimeout(r, WAIT * 2 ** i));
  }
}

/** The rows of a JSON list as they came, letter by letter: JSON.parse would spoil a long number. A line break can only stand between two
 *  values there (inside a text it is written \n), so it becomes a space and every row is one line. */
export function* rowsOf(text) {
  let depth = 0, from = -1, inText = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inText) { if (c === 92) i++; else if (c === 34) inText = false; continue; }
    if (c === 34) inText = true;
    else if (c === 123 || c === 91) { if (++depth === 2) from = i; }
    else if ((c === 125 || c === 93) && --depth === 1) yield text.slice(from, i + 1).replace(/[\r\n]+/g, " ");
  }
}

/** The tables, their keys and columns, from the database's own description. A view (no key, nothing can be added to it) shows other tables'
 *  rows and is left out. */
export function tablesOf(d) {
  const table = ([name, t]) => !!d.paths?.[`/${name}`]?.post || /<pk\s*\/>/.test(JSON.stringify(t.properties ?? {}));
  return Object.entries(d?.definitions ?? {}).filter(table).map(([name, t]) => {
    const cols = Object.entries(t.properties ?? {});
    return { name, pk: cols.filter(([, c]) => /<pk\s*\/>/.test(c.description ?? "")).map(([k]) => k), cols: cols.map(([k]) => k), sortable: cols.filter(([, c]) => c.format !== "json").map(([k]) => k) };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** A gzip file written line by line; close() reads it again and gives what stands in it. */
function gzFile(file) {
  const gz = zlib.createGzip({ level: 9 }), done = pipeline(gz, fs.createWriteStream(file, { mode: 0o600 }));
  done.catch(() => {});   // said by close()
  return { line: async (s) => { if (!gz.write(`${s}\n`)) await Promise.race([once(gz, "drain"), done]); }, close: async () => { gz.end(); await done; return readBack(file); }, drop: () => { gz.destroy(); fs.rmSync(file, { force: true }); } };
}
/** Counts the rows of a written file and makes sure that each can be read. */
async function readBack(file) {
  let rows = 0, rest = "";
  const td = new TextDecoder(), line = (l) => { if (l) { JSON.parse(l); rows += 1; } };
  for await (const chunk of fs.createReadStream(file).pipe(zlib.createGunzip())) { const parts = (rest + td.decode(chunk, { stream: true })).split("\n"); rest = parts.pop(); parts.forEach(line); }
  line(rest);
  const body = fs.readFileSync(file);
  return { rows, bytes: body.length, sha256: createHash("sha256").update(body).digest("hex") };
}

/** One table, page by page along its key, so a row that comes or goes meanwhile moves no other out of sight. */
async function copyTable(t, dir) {
  const key = t.pk.length === 1 ? t.pk[0] : null, order = (t.pk.length ? t.pk : t.sortable).map((c) => `${enc(c)}.asc`).join(",");
  const out = gzFile(path.join(dir, `${t.name}.ndjson.gz`));
  try {
    let got = 0, total = null, after = "";
    for (;;) {
      const r = await ask(`/rest/v1/${enc(t.name)}?select=*&order=${order}&limit=${PAGE}${got ? (key ? `&${enc(key)}=gt.${enc(after)}` : `&offset=${got}`) : ""}`, got ? {} : { headers: { Prefer: "count=exact" } });
      if (total === null) total = Number((r.headers.get("content-range") ?? "").split("/")[1]);
      let last = null, n = 0;
      for (const row of rowsOf(await r.text())) { await out.line(row); last = row; n += 1; }
      got += n;
      if (!n || got >= total) break;
      if (key) after = JSON.parse(last)[key];
    }
    const done = await out.close();
    // Rows that were deleted while it was read are allowed for (a handful); a page that got lost is not.
    if (done.rows !== got || !(got >= total - Math.max(5, total * 0.01))) throw new Error(`${got} of ${total} rows`);
    return done;
  } catch (e) { out.drop(); throw e; }
}
async function copyLogins(dir) {
  const out = gzFile(path.join(dir, "_auth_users.ndjson.gz"));
  try {
    for (let page = 1; ; page++) {
      const j = await (await ask(`/auth/v1/admin/users?page=${page}&per_page=${PAGE}`)).json();
      if (!Array.isArray(j?.users)) throw new Error("no list of logins");
      for (const u of j.users) await out.line(JSON.stringify(u));
      if (j.users.length < PAGE) return await out.close();
    }
  } catch (e) { out.drop(); throw e; }
}

const dayDirs = () => { try { return fs.readdirSync(DB).filter((d) => DAY.test(d)).sort(); } catch { return []; } };
const meta = (day) => { try { return JSON.parse(fs.readFileSync(path.join(DB, day, "_meta.json"), "utf8")); } catch { return null; } };

// What must never shrink much from one night to the next. If it does the owner is told and no older copy is thrown away.
const PRECIOUS = ["_auth_users", "profiles", "cards", "leads", "brands", "poster_profiles", "poster_products", "ms_bills", "ms_items", "ms_papers", "subscriptions", "credit_ledger", "crm_tasks", "wa_messages"];
export function shrunk(before, now) {
  return PRECIOUS.filter((t) => (before?.[t]?.rows ?? 0) >= 20 && now[t] && now[t].rows < before[t].rows * 0.7).map((t) => `${t}: ${before[t].rows} rows in the last copy, only ${now[t].rows} now`);
}

async function copyDatabase(day) {
  const dir = path.join(DB, `.${day}.new`), problems = [], tables = {};
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const started = new Date().toISOString(), before = dayDirs().map(meta).filter((m) => m && !m.problems.length).at(-1);
  const text = await (await ask("/rest/v1/", { headers: { Accept: "application/openapi+json" } })).text(), all = tablesOf(JSON.parse(text));
  if (!all.length) throw new Error("the database names no tables");
  fs.writeFileSync(path.join(dir, "_schema.json.gz"), zlib.gzipSync(text, { level: 9 }));
  for (const t of all) {
    try { tables[t.name] = { ...(await copyTable(t, dir)), pk: t.pk }; } catch (e) { problems.push(`${t.name}: ${e?.message ?? e}`); }
  }
  try { tables._auth_users = await copyLogins(dir); } catch (e) { problems.push(`logins: ${e?.message ?? e}`); }
  if (!ACCEPT) problems.push(...Object.keys(before?.tables ?? {}).filter((t) => !tables[t] && !t.startsWith("_") && !all.some((x) => x.name === t)).map((t) => `${t}: in the last copy, the database has no such table now`));
  const less = ACCEPT ? [] : shrunk(before?.tables, tables);
  fs.writeFileSync(path.join(dir, "_meta.json"), JSON.stringify({ day, started, ended: new Date().toISOString(), problems: [...problems, ...less], tables }, null, 1));
  // The finished folder takes its place in one step. A copy with a hole never pushes out a whole one of the same day.
  const place = path.join(DB, day);
  if (problems.length && meta(day) && !meta(day).problems.length) fs.rmSync(dir, { recursive: true, force: true });
  else { fs.rmSync(place, { recursive: true, force: true }); fs.renameSync(dir, place); }
  const sum = Object.values(tables).reduce((a, t) => ({ rows: a.rows + t.rows, bytes: a.bytes + t.bytes }), { rows: 0, bytes: 0 });
  say(`${day}: ${Object.keys(tables).length} of ${all.length + 1} tables, ${sum.rows} rows, ${mb(sum.bytes)}`);
  return [...problems, ...less];
}

/** Copies older than 30 days go, but never the last seven whole ones. */
function clearOld(today) {
  const limit = dayOf(Date.parse(`${today}T00:00:00Z`) - KEEP_DAYS * 86400_000), whole = dayDirs().filter((d) => meta(d) && !meta(d).problems.length), stay = new Set(whole.slice(-KEEP_AT_LEAST));
  const old = dayDirs().filter((d) => d < limit && !stay.has(d));
  for (const d of old) fs.rmSync(path.join(DB, d), { recursive: true, force: true });
  if (old.length) say(`older than ${KEEP_DAYS} days, deleted: ${old.join(", ")}`);
}

/* ---------------- the photos and papers ---------------- */
// Not copied: videos and sounds the app has made (deleted after 30 days anyway) and "ad-work" (what an advert is built from).
// "franchise-kyc" holds identity papers: the fewer copies of those the better, the franchise sends them again.
const BUCKETS = ["media", "biz-docs"], GENERATED = (k) => k.startsWith("ai-media/");
async function listBucket(bucket, prefix = "", out = []) {
  for (let offset = 0; ; offset += 1000) {
    const rows = await (await ask(`/storage/v1/object/list/${bucket}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }) })).json();
    for (const o of rows) {
      const key = prefix ? `${prefix}/${o.name}` : o.name;
      if (bucket === "media" && GENERATED(`${key}/`)) continue;
      if (o.id === null) await listBucket(bucket, key, out); else out.push({ id: `${bucket}/${key}`, size: Number(o.metadata?.size ?? 0), at: o.updated_at ?? o.created_at ?? "" });
    }
    if (rows.length < 1000) return out;
  }
}
async function copyFiles(day) {
  fs.mkdirSync(FILES, { recursive: true });
  let book = {}; try { book = JSON.parse(fs.readFileSync(LIST, "utf8")); } catch { /* the first night */ }
  const keep = () => { fs.writeFileSync(`${LIST}.new`, JSON.stringify(book, null, 0)); fs.renameSync(`${LIST}.new`, LIST); };
  const placeOf = (id) => { const p = path.resolve(FILES, id); return p.startsWith(FILES + path.sep) ? p : null; };
  const problems = [], there = new Map();
  for (const b of BUCKETS) for (const f of await listBucket(b)) there.set(f.id, f);   // a list that fails throws: nothing is taken for gone
  const known = Object.entries(book), lost = known.filter(([id, f]) => !f.gone && !there.has(id));
  if (lost.length >= 20 && lost.length > known.filter(([, f]) => !f.gone).length * 0.1) problems.push(`${lost.length} photos are gone from the storage since the last night; the copies are here for ${KEEP_DAYS} days`);
  for (const [, f] of lost) f.gone = day;
  const limit = dayOf(Date.parse(`${day}T00:00:00Z`) - KEEP_DAYS * 86400_000);
  let cleared = 0, bytes = 0, copied = 0, failed = 0;
  for (const [id, f] of known) if (f.gone && f.gone < limit) { const p = placeOf(id); if (p) fs.rmSync(p, { force: true }); delete book[id]; cleared += 1; }
  const wanted = [...there.values()].filter((f) => { const b = book[f.id]; if (b && b.at === f.at && b.size === f.size) { delete b.gone; return false; } return true; }).sort((a, b) => (a.at < b.at ? 1 : -1));
  for (const f of wanted) {
    if (bytes + f.size > FILES_MB * 1048576 && bytes) continue;   // the rest in the next nights, the newest first
    const p = placeOf(f.id); if (!p) continue;
    try {
      const [bucket, ...key] = f.id.split("/"), body = Buffer.from(await (await ask(`/storage/v1/object/${bucket === "media" ? "public/" : ""}${bucket}/${key.map(enc).join("/")}`)).arrayBuffer());
      if (f.size && body.length !== f.size) throw new Error(`${body.length} of ${f.size} bytes`);
      fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(`${p}.new`, body); fs.renameSync(`${p}.new`, p);
      book[f.id] = { size: f.size, at: f.at }; bytes += body.length; copied += 1;
      if (copied % 50 === 0) keep();
    } catch (e) { failed += 1; if (failed === 1) say(`photo ${f.id}: ${e?.message ?? e}`); }
  }
  keep();
  if (failed > 3) problems.push(`${failed} photos could not be read from the storage`);
  say(`photos and papers: ${there.size} in the storage, ${copied} copied now (${mb(bytes)}), ${wanted.length - copied} still to come, ${lost.length} newly gone, ${cleared} cleared after ${KEEP_DAYS} days`);
  return problems;
}

/** What there is; the newest copy is read through and its check sums compared. */
async function look() {
  const days = dayDirs();
  for (const d of days) { const m = meta(d), t = Object.values(m?.tables ?? {}); console.log(`${d}  ${m ? `${t.length} tables, ${t.reduce((a, x) => a + x.rows, 0)} rows, ${mb(t.reduce((a, x) => a + x.bytes, 0))}${m.problems.length ? `, NOT WHOLE: ${m.problems.slice(0, 3).join("; ")}` : ""}` : "no _meta.json"}`); }
  if (!days.length) { console.log("no copy yet"); return false; }
  const m = meta(days.at(-1)); let bad = 0;
  for (const [t, was] of Object.entries(m?.tables ?? {})) { const now = await readBack(path.join(DB, days.at(-1), `${t}.ndjson.gz`)).catch(() => null); if (now?.sha256 !== was.sha256 || now.rows !== was.rows) { bad += 1; console.log(`  ${t}: the file is damaged`); } }
  let book = {}; try { book = JSON.parse(fs.readFileSync(LIST, "utf8")); } catch { /* none yet */ }
  const f = Object.entries(book); console.log(`newest copy read through: ${bad ? `${bad} files damaged` : "whole"}; photos and papers: ${f.length} (${mb(f.reduce((a, [, x]) => a + x.size, 0))}), ${f.filter(([, x]) => x.gone).length} of them gone from the storage`);
  return !bad;
}

async function main() {
  if (process.argv.includes("--look")) { process.exitCode = (await look()) ? 0 : 1; return; }
  if (!SUPA || !KEY) throw new Error("no Supabase settings");
  fs.mkdirSync(DB, { recursive: true, mode: 0o700 }); fs.chmodSync(DIR, 0o700);
  const lock = path.join(DIR, ".running");
  try { if (Date.now() - fs.statSync(lock).mtimeMs > 3 * 3600_000) fs.rmSync(lock); } catch { /* nobody is at it */ }
  try { fs.writeFileSync(lock, String(process.pid), { flag: "wx" }); } catch { say("another run is at it"); return; }
  const { jobTried, jobOk, jobFailed } = jobRuns(env);
  await jobTried("db-backup");
  const today = dayOf(Date.now()), problems = [];
  try { problems.push(...(await copyDatabase(today))); } catch (e) { problems.push(`database: ${e?.message ?? e}`); }
  if (!problems.length) clearOld(today);
  try { problems.push(...(await copyFiles(today))); } catch (e) { problems.push(`photos: ${e?.message ?? e}`); }
  fs.rmSync(lock, { force: true });
  if (problems.length) { say(`NOT WHOLE: ${problems.join(" | ")}`); await jobFailed("db-backup", problems.join(" | ")); process.exitCode = 1; } else { say("whole"); await jobOk("db-backup"); }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { say(`FAILED: ${e?.message ?? e}`); process.exitCode = 1; });
