// Run: node --test src/lib/meta-version.test.mjs
// Meta's Graph version (26 Dec 2026): one number for the app and the jobs, written nowhere else; and the things Meta stopped giving are
// not asked for, or their refusal is not shown to the owner as "reconnect". No network: Meta and the database are pretend.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
import * as jobs from "../../bridge/meta-version.mjs";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://pretend.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "pretend";
const ROOT = new URL("../..", import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": path.join(ROOT, "src"), "server-only": path.join(ROOT, "node_modules/next/dist/compiled/server-only/empty.js") } });
const app = await jiti.import("./meta-version.ts");
const V = app.META_GRAPH_VERSION;

test("the app and the jobs use the same version", () => {
  assert.match(V, /^v\d+\.0$/);
  assert.equal(jobs.META_GRAPH_VERSION, V);
  assert.equal(app.META_GRAPH, `https://graph.facebook.com/${V}`);
  assert.equal(jobs.META_GRAPH, app.META_GRAPH);
  assert.equal(app.META_LOGIN_DIALOG, `https://www.facebook.com/${V}/dialog/oauth`);
  assert.equal(jobs.META_VIDEO_UPLOAD, `https://rupload.facebook.com/video-upload/${V}`);
});

test("no Meta address carries a version of its own", () => {
  const bad = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!["node_modules", "auth", "tenants"].includes(e.name)) walk(p); continue; }
      // social-server-1.ts is an old copy that nothing imports; wa-broadcast.mjs is WhatsApp, which keeps its own number
      if (!/\.(ts|tsx|mjs|js)$/.test(e.name) || /\.test\.mjs$/.test(e.name) || ["social-server-1.ts", "wa-broadcast.mjs"].includes(e.name)) continue;
      if (/facebook\.com\/(?:[\w-]+\/)?v\d+\.\d+/.test(fs.readFileSync(p, "utf8"))) bad.push(path.relative(ROOT, p));
    }
  };
  walk(path.join(ROOT, "src")); walk(path.join(ROOT, "bridge"));
  assert.deepEqual(bad, []);
});

/** Meta and the database, pretend: `meta(url)` answers Meta, `rows(table)` the database. Returns the Meta addresses asked. */
async function pretend(meta, rows, fn) {
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async (input) => {
    const u = new URL(String(input));
    if (u.hostname === "pretend.supabase.co") return Response.json(rows(u.pathname.split("/").pop()));
    asked.push(u);
    const a = meta(u);
    return Response.json(a, { status: a.error ? 400 : 200 });
  };
  try { await fn(); } finally { globalThis.fetch = real; }
  return asked;
}

test("the report asks for the people who saw a post by its present name", async () => {
  const { buildReport } = await jiti.import("./report-server.ts");
  const rows = (t) => (t === "social_posts" ? [{ provider: "facebook", remote_id: "1_2", status: "ok" }] : t === "social_accounts" ? [{ provider: "facebook", access_token: "t", is_active: true }] : []);
  const meta = (u) => (u.searchParams.get("metric") === "post_total_media_view_unique" ? { data: [{ values: [{ value: 7 }] }] } : { error: { code: 100, message: "(#100) The value must be a valid insights metric" } });
  let r;
  const asked = await pretend(meta, rows, async () => { r = await buildReport("u", 30); });
  assert.equal(r.reach, 7);
  assert.equal(asked[0].pathname, `/${V}/1_2/insights`);
});

test("Page reviews that Meta no longer gives are left out quietly; a missing permission still asks to reconnect", async () => {
  const { fetchMetaItems } = await jiti.import("./reviews-server.ts");
  const acc = { id: "a", provider: "facebook", account_id: "1", access_token: "t" };
  const run = async (error) => { let r; await pretend((u) => (u.pathname.endsWith("/ratings") ? { error } : { data: [] }), () => [], async () => { r = await fetchMetaItems(acc); }); return r.needs.map((n) => n.permission); };
  assert.deepEqual(await run({ code: 12, message: "(#12) This endpoint is deprecated for versions v22.0 and higher" }), []);
  assert.deepEqual(await run({ code: 100, message: "(#100) Tried accessing nonexisting field (ratings) on node type (Page)" }), []);
  assert.deepEqual(await run({ code: 200, message: "(#200) Missing permissions" }), ["pages_read_user_content"]);
});
