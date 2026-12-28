// Run: node --test scripts/db-backup.test.mjs
// The nightly copy (db-backup.mjs) and the way back (db-restore.mjs), each as the real program, against a stand-in Supabase: the database's
// own description, pages of rows, the list of logins, the storage. Nothing leaves this computer and no .env.local is read.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const HERE = path.dirname(fileURLToPath(import.meta.url));
let app, dir, port, db, users, files, marks, broken, onPage, sent;
const col = (format, note = "") => ({ format, description: note });
const DESC = () => ({
  definitions: {
    ...Object.fromEntries(Object.entries(db).map(([t, { cols }]) => [t, { properties: cols }])),
    seen_counts: { properties: { page: col("text"), n: col("bigint") } },
  },
  paths: { ...Object.fromEntries(Object.keys(db).map((t) => [`/${t}`, { get: {}, post: {} }])), "/seen_counts": { get: {} } },
});
const PK = "Note:\nThis is a Primary Key.<pk/>";
const keyOf = (t) => Object.entries(db[t].cols).filter(([, c]) => c.description.includes("<pk/>")).map(([k]) => k);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const server = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), u = new URL(req.url, "http://x"), p = decodeURIComponent(u.pathname), q = u.searchParams;
  const say = (code, body, h = {}) => { res.writeHead(code, { "content-type": "application/json", ...h }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (broken?.(req.method, p)) return say(503, {});
  if (p === "/rest/v1/") return say(200, DESC());
  if (p === "/rest/v1/rpc/job_run_mark") { const b = JSON.parse(raw); marks.push(`${b.p_what}${b.p_error ? `: ${b.p_error}` : ""}`); return say(204, ""); }
  if (p === "/auth/v1/admin/users") { const n = +q.get("per_page"), at = (+q.get("page") - 1) * n; return say(200, { users: users.slice(at, at + n) }); }
  if (p.startsWith("/storage/v1/object/list/")) {
    const bucket = p.split("/").pop(), { prefix, limit, offset } = JSON.parse(raw), at = `${bucket}/${prefix ? `${prefix}/` : ""}`, seen = new Map();
    for (const [id, f] of Object.entries(files)) if (id.startsWith(at)) { const [name, ...more] = id.slice(at.length).split("/"); if (more.length) seen.set(name, { name, id: null }); else seen.set(name, { name, id: "x", updated_at: f.at, metadata: { size: f.body.length } }); }
    return say(200, [...seen.values()].slice(offset, offset + limit));
  }
  if (p.startsWith("/storage/v1/object/")) {
    const id = p.replace("/storage/v1/object/", "").replace(/^public\//, "");
    if (req.method === "POST") { if (files[id]) return say(409, {}); files[id] = { body: raw, at: "again", type: req.headers["content-type"] }; return say(200, {}); }
    return files[id] ? say(200, files[id].body, { "content-type": "image/jpeg" }) : say(404, {});
  }
  const t = p.replace("/rest/v1/", ""); if (!db[t]) return say(404, {});
  const order = (q.get("order") ?? "").split(",").filter(Boolean).map((x) => x.split(".")[0]);
  let rows = [...db[t].rows].sort((a, b) => order.reduce((o, k) => o || cmp(a[k], b[k]), 0));
  for (const [k, v] of q) if (/^(gt|eq)\./.test(v)) rows = rows.filter((r) => (v.startsWith("gt.") ? cmp(String(r[k]), v.slice(3)) > 0 : String(r[k]) === v.slice(3)));
  const total = rows.length, from = +(q.get("offset") ?? 0), page = rows.slice(from, from + Math.min(1000, +(q.get("limit") ?? 1000)));
  sent.push(`${t} ${page.length}`);
  // As the real service writes it: a list with line breaks between the rows; "raw" is a row's exact text.
  say(200, `[${page.map((r) => r.raw ?? JSON.stringify(r)).join(", \n ")}]`, { "content-range": `${page.length ? `${from}-${from + page.length - 1}` : "*"}/${total}` });
  onPage?.(t);
});
before(async () => {
  app = fs.mkdtempSync(path.join(os.tmpdir(), "bk-app-"));
  for (const [from, to] of [["db-backup.mjs", "scripts/db-backup.mjs"], ["db-restore.mjs", "scripts/db-restore.mjs"], ["../bridge/job-runs.mjs", "bridge/job-runs.mjs"]]) { fs.mkdirSync(path.join(app, path.dirname(to)), { recursive: true }); fs.copyFileSync(path.join(HERE, from), path.join(app, to)); }
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); port = server.address().port;
});
after(() => { server.close(); fs.rmSync(app, { recursive: true, force: true }); });
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(app, "copies-")); marks = []; broken = null; onPage = null; sent = [];
  db = {
    leads: { cols: { id: col("uuid", PK), name: col("text"), note: col("text") }, rows: Array.from({ length: 2300 }, (_, i) => ({ id: randomUUID(), name: `Customer ${i}`, note: "line one\nline \"two\" \\ ]}" })) },
    cards: { cols: { id: col("uuid", PK), username: col("text"), data: col("jsonb") }, rows: ["asha", "ravi"].map((u) => ({ id: randomUUID(), username: u, data: { about: "पानी की मशीन", pages: [{ t: "[1]" }] } })) },
    rates: { cols: { day: col("date", PK), kind: col("text", PK), n: col("bigint") }, rows: Array.from({ length: 1500 }, (_, i) => ({ day: `2026-${String(i).padStart(5, "0")}`, kind: "gold", n: i })) },
    sends: { cols: { day: col("text"), info: col("json"), big: col("numeric") }, rows: [{ day: "a", raw: `{"day":"a","info":{"x" :\n 1},"big":12345678901234567890.10}` }] },
    empty: { cols: { id: col("bigint", PK) }, rows: [] },
  };
  users = [{ id: randomUUID(), email: "a@x.test", user_metadata: { name: "Asha" }, identities: [] }];
  files = { "media/poster/u1/logo.jpg": { body: Buffer.from("logo"), at: "2026-12-01" }, "media/poster/u1/a b.jpg": { body: Buffer.from("space"), at: "2026-12-02" }, "media/ai-media/u1/reel.mp4": { body: Buffer.from("video"), at: "2026-12-03" }, "biz-docs/u1/gst.pdf": { body: Buffer.from("paper"), at: "2026-12-04" }, "franchise-kyc/f1/pan.jpg": { body: Buffer.from("secret"), at: "2026-12-04" } };
});
const run = (script, args = [], env = {}) => new Promise((resolve) => {
  const p = spawn(process.execPath, [path.join(app, "scripts", script), ...args], { cwd: app, env: { PATH: process.env.PATH, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${port}`, SUPABASE_SERVICE_ROLE_KEY: "k", BACKUP_DIR: dir, BACKUP_WAIT_MS: "1", ...env } });
  let out = ""; p.stdout.on("data", (c) => (out += c)); p.stderr.on("data", (c) => (out += c)); p.on("exit", (code) => resolve({ code, out }));
});
const backup = (...a) => run("db-backup.mjs", ...a), restore = (...a) => run("db-restore.mjs", ...a);
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10), daysAgo = (n) => new Date(Date.now() + 5.5 * 3600_000 - n * 86400_000).toISOString().slice(0, 10);
const lines = (t, day = today()) => zlib.gunzipSync(fs.readFileSync(path.join(dir, "db", day, `${t}.ndjson.gz`))).toString("utf8").split("\n").filter(Boolean);
const meta = (day = today()) => JSON.parse(fs.readFileSync(path.join(dir, "db", day, "_meta.json"), "utf8"));
const days = () => fs.readdirSync(path.join(dir, "db")).sort();
/** An older whole copy that holds nothing. */
const old = (day, problems = [], tables = {}) => { fs.mkdirSync(path.join(dir, "db", day), { recursive: true }); fs.writeFileSync(path.join(dir, "db", day, "_meta.json"), JSON.stringify({ day, problems, tables })); };

test("a night: every row of every table, letter by letter; the logins; the photos; only root may look", async () => {
  const r = await backup();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(marks, ["try", "ok"]);
  assert.deepEqual(Object.fromEntries(Object.entries(meta().tables).map(([t, x]) => [t, x.rows])), { cards: 2, empty: 0, leads: 2300, rates: 1500, sends: 1, _auth_users: 1 });
  assert.deepEqual(new Set(lines("leads").map((l) => JSON.parse(l).id)), new Set(db.leads.rows.map((x) => x.id)));
  assert.equal(new Set(lines("rates").map((l) => JSON.parse(l).day)).size, 1500);
  assert.deepEqual(JSON.parse(lines("leads")[0]).note, "line one\nline \"two\" \\ ]}");
  assert.deepEqual(lines("cards").map((l) => JSON.parse(l).data.about), ["पानी की मशीन", "पानी की मशीन"]);
  assert.deepEqual(lines("sends"), [`{"day":"a","info":{"x" :  1},"big":12345678901234567890.10}`]);   // the long number is not rounded
  assert.deepEqual(sent.filter((s) => s.startsWith("leads")), ["leads 1000", "leads 1000", "leads 300"]);
  assert.ok(!fs.existsSync(path.join(dir, "db", today(), "seen_counts.ndjson.gz")));                     // a view is no table
  assert.equal(fs.readFileSync(path.join(dir, "files/media/poster/u1/a b.jpg"), "utf8"), "space");
  assert.equal(fs.readFileSync(path.join(dir, "files/biz-docs/u1/gst.pdf"), "utf8"), "paper");
  assert.ok(!fs.existsSync(path.join(dir, "files/media/ai-media")) && !fs.existsSync(path.join(dir, "files/franchise-kyc")));
  for (const p of ["", "db", `db/${today()}`, "files/media/poster"]) assert.equal(fs.statSync(path.join(dir, p)).mode & 0o777, 0o700, p);
  for (const p of [`db/${today()}/leads.ndjson.gz`, `db/${today()}/_meta.json`, "files.json", "files/media/poster/u1/logo.jpg"]) assert.equal(fs.statSync(path.join(dir, p)).mode & 0o777, 0o600, p);
  assert.ok(!fs.existsSync(path.join(dir, ".running")));
  assert.match((await backup(["--look"])).out, /newest copy read through: whole; photos and papers: 3/);
});

test("rows that come and go while a table is read lose no other row", async () => {
  const ids = db.leads.rows.map((r) => r.id).sort(); let n = 0;
  onPage = (t) => { if (t === "leads" && n++ === 0) { db.leads.rows = db.leads.rows.filter((r) => !ids.slice(0, 3).includes(r.id)); db.leads.rows.push({ id: "00000000-0000-4000-8000-000000000000", name: "new", note: "" }); } };
  assert.equal((await backup()).code, 0);
  assert.deepEqual(new Set(lines("leads").map((l) => JSON.parse(l).id)), new Set(ids));
});

test("one table that does not answer: the rest is saved, it is said, and a whole copy of the day is not pushed out", async () => {
  broken = (m, p) => p === "/rest/v1/rates";
  const r = await backup();
  assert.equal(r.code, 1);
  assert.deepEqual(marks, ["try", "fail: rates: answered 503"]);
  assert.equal(lines("leads").length, 2300);
  broken = null; await backup();
  assert.deepEqual(meta().problems, []);
  broken = (m, p) => p === "/rest/v1/leads"; old(daysAgo(40)); await backup();
  assert.equal(lines("leads").length, 2300);                    // still the whole copy
  assert.ok(days().includes(daysAgo(40)));                      // and nothing old is thrown away that night
});

test("the database does not answer at all: it is said, and yesterday's copy stays", async () => {
  old(daysAgo(1)); broken = (m, p) => p === "/rest/v1/";
  assert.equal((await backup()).code, 1);
  assert.match(marks[1], /^fail: database: answered 503/);
  assert.deepEqual(days().filter((d) => !d.startsWith(".")), [daysAgo(1)]);
});

test("much less than the night before: the owner is told and nothing old goes, until somebody says that it is right", async () => {
  old(daysAgo(1), [], { leads: { rows: 9000 }, cards: { rows: 2 } }); old(daysAgo(50));
  assert.equal((await backup()).code, 1);
  assert.deepEqual(marks, ["try", "fail: leads: 9000 rows in the last copy, only 2300 now"]);
  assert.ok(days().includes(daysAgo(50)));
  marks = []; assert.equal((await backup(["--accept"])).code, 0);
  assert.deepEqual(marks, ["try", "ok"]);
  marks = []; assert.equal((await backup()).code, 0);           // from now on it is measured by the new numbers
  assert.deepEqual(marks, ["try", "ok"]);
});

test("30 days are kept, and never fewer than seven whole copies", async () => {
  for (let i = 1; i <= 45; i++) old(daysAgo(i));
  await backup();
  assert.deepEqual(days(), Array.from({ length: 31 }, (_, i) => daysAgo(30 - i)));
  fs.rmSync(path.join(dir, "db"), { recursive: true });
  for (let i = 60; i < 75; i++) old(daysAgo(i));                // after two months away the old ones are all there is
  old(daysAgo(59), ["x"]);
  await backup();
  assert.deepEqual(days(), [65, 64, 63, 62, 61, 60, 0].map(daysAgo));
});

test("photos: only new and changed ones, some each night, and one that is gone from the storage stays for 30 days", async () => {
  files["media/poster/u1/big.jpg"] = { body: Buffer.alloc(900_000, 1), at: "2026-11-01" };
  await backup([], { BACKUP_FILES_MB: "0.5" });                  // the newest first; the big one has to wait
  assert.ok(!fs.existsSync(path.join(dir, "files/media/poster/u1/big.jpg")));
  await backup([], { BACKUP_FILES_MB: "0.5" });
  assert.equal(fs.statSync(path.join(dir, "files/media/poster/u1/big.jpg")).size, 900_000);
  files["media/poster/u1/logo.jpg"] = { body: Buffer.from("logo two"), at: "2026-12-20" }; delete files["media/poster/u1/a b.jpg"];
  const r = await backup();
  assert.match(r.out, /3 in the storage|4 in the storage/); assert.match(r.out, /1 copied now/); assert.match(r.out, /1 newly gone/);
  assert.equal(fs.readFileSync(path.join(dir, "files/media/poster/u1/logo.jpg"), "utf8"), "logo two");
  assert.equal(fs.readFileSync(path.join(dir, "files/media/poster/u1/a b.jpg"), "utf8"), "space");
  const book = JSON.parse(fs.readFileSync(path.join(dir, "files.json"), "utf8"));
  assert.equal(book["media/poster/u1/a b.jpg"].gone, today());
  book["media/poster/u1/a b.jpg"].gone = daysAgo(31); fs.writeFileSync(path.join(dir, "files.json"), JSON.stringify(book));
  await backup();
  assert.ok(!fs.existsSync(path.join(dir, "files/media/poster/u1/a b.jpg")));
});

test("the list of photos does not come: nothing is taken for gone; 20 gone at once are reported", async () => {
  for (let i = 0; i < 30; i++) files[`media/poster/u2/${i}.jpg`] = { body: Buffer.from(`p${i}`), at: "2026-12-05" };
  await backup();
  broken = (m, p) => p === "/storage/v1/object/list/media"; marks = [];
  assert.equal((await backup()).code, 1);
  assert.match(marks[1], /^fail: photos: answered 503/);
  assert.equal(Object.values(JSON.parse(fs.readFileSync(path.join(dir, "files.json"), "utf8"))).filter((f) => f.gone).length, 0);
  broken = null; marks = []; for (let i = 0; i < 25; i++) delete files[`media/poster/u2/${i}.jpg`];
  assert.equal((await backup()).code, 1);
  assert.match(marks[1], /^fail: 25 photos are gone from the storage/);
  const look = await restore(["--photos", "media/poster/u2/1"]);
  assert.match(look.out, /^11 photo\(s\)/);
  assert.ok(!files["media/poster/u2/1.jpg"]);                   // a look changes nothing
  assert.match((await restore(["--photos", "media/poster/u2", "--apply"])).out, /25 of 25 put back/);
  assert.equal(files["media/poster/u2/7.jpg"].body.toString(), "p7"); assert.equal(files["media/poster/u2/7.jpg"].type, "image/jpeg");
  // A new project: its storage is empty, and every photo of the copy goes there, also those that were never gone.
  const had = Object.keys(files).filter((k) => k.startsWith("media/poster/")).sort(); for (const k of had) delete files[k];
  assert.match((await restore(["--photos", "media/poster", "--all", "--apply"])).out, new RegExp(`${had.length} of ${had.length} put back`));
  assert.deepEqual(Object.keys(files).filter((k) => k.startsWith("media/poster/")).sort(), had);
});

test("one row of an old copy: what is different today, and the SQL that puts it back; a damaged file is found", async () => {
  await backup();
  const [asha] = db.cards.rows; asha.data = { about: "पानी की मशीन", pages: [] };
  assert.match((await restore([today(), "cards", "username=asha"])).out, /1 row\(s\)\n {2}id=\S+: different today: data \(pages\)/);
  assert.match((await restore([today(), "cards", "username=ravi"])).out, /the same today/);
  db.cards.rows = db.cards.rows.slice(1);
  assert.match((await restore([today(), "cards", "username=asha"])).out, /not there today/);
  const sql = (await restore([today(), "cards", "username=asha", "--sql"])).out;
  assert.match(sql, /select pg_temp\.put\('cards', \$c\$\[\{"id":"[^]*"username":"asha"[^]*\}\]\$c\$, 'over'\);/);
  assert.equal((await restore([today(), "cards", "username=nobody", "--sql"])).out, "-- the copy has no such row\n");
  const all = (await restore([today(), "--all", "--sql"])).out;
  assert.equal((all.match(/Customer \d+/g) ?? []).length, 2300);
  assert.ok(all.includes("insert into auth.users") && all.trimEnd().endsWith("commit;"));
  assert.match((await restore([])).out, new RegExp(`^${today()} {2}6 tables\\n$`));
  fs.writeFileSync(path.join(dir, "db", today(), "cards.ndjson.gz"), zlib.gzipSync("{}\n"));
  const look = await backup(["--look"]);
  assert.equal(look.code, 1); assert.match(look.out, /cards: the file is damaged/);
});
