// Run: node --test src/lib/card-inputs.test.mjs
// The details of a business (hours, areas, UPI, photos, banner …) stand in ONE field, poster_profiles.card_facts, and every save writes the
// whole of it. Until 28 Dec 2026 a refused read counted as "no details yet", and one saved detail wiped all the others. These tests hold the
// rules through the real routes: "no answer" is never "nothing there", and a save changes its own part only. The database is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" });
delete process.env.GEMINI_API_KEY;
const at = (p) => new URL(p, import.meta.url).pathname;
// A build keeps its job in the working folder; Next's after() only runs inside a real request.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "details-")); process.chdir(dir); test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(dir, { recursive: true, force: true }); });
fs.writeFileSync(path.join(dir, "next-server.mjs"), `import real from ${JSON.stringify(at("../../node_modules/next/server.js"))};\nexport const { NextResponse, NextRequest } = real;\nexport const after = (f) => void (typeof f === "function" ? f() : f);\n`);
// A build gives some of its parts half a minute and leaves that clock running: it must not keep the finished tests waiting.
const clock = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...rest) => { const t = clock(f, ms, ...rest); if (ms > 5_000) t.unref(); return t; };
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js"), "next/server": path.join(dir, "next-server.mjs") } });

const ME = "00000000-0000-4000-8000-00000000000a", P1 = "11111111-1111-4111-8111-111111111111", CARD = "22222222-2222-4222-8222-222222222222";
const pic = (n) => `https://db.test/storage/v1/object/public/media/poster/${ME}/${n}.jpg`;
const { normalizeFacts } = await jiti.import("@/lib/card-facts");
/** What a real business has in there. */
const FULL = (more = {}) => normalizeFacts({ since: "2009", hours: "10 to 8", areas: "TEST Sector 5", upi: "test@okaxis", offer: "TEST offer", team: "6 people", whatsapp: "9000000002", bannerUrl: pic("banner"), photos: Array.from({ length: 30 }, (_, i) => pic(`p${i + 1}`)), ...more });
/** How a database does not answer: busy, a plan's limit, too many calls, a page of the gateway, no connection. */
const HOWS = [503, 402, 429, 500, "page", "throw"];

let db, writes, quiet, when;   // the tables; every write; which request gets no answer; something that happens in the middle of a request
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
const refuse = (how) => { if (how === "throw") throw new TypeError("fetch failed"); return how === "page" ? new Response("<html>Bad gateway</html>", { status: 502 }) : answer({ message: "busy" }, how); };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), q = [...u.searchParams], method = init.method ?? "GET", account = u.pathname.startsWith("/auth/v1/"), t = account ? "account" : u.pathname.replace("/rest/v1/", "");
  const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  await new Promise((r) => setTimeout(r, 2));   // so that two saves of one moment really meet
  when?.(u, method, t);
  if (u.host === "generativelanguage.googleapis.com") return answer({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } }] } }] });
  if (u.host !== "db.test") return answer({}, 503);
  const how = quiet(method, t, u.search); if (how) return refuse(how);
  if (t.startsWith("/storage/")) return answer({});
  if (method !== "GET" && !["rpc/my_plan", "rpc/my_saas"].includes(t)) writes.push({ method, t, body });
  if (account) { if (method === "PUT") db.user.user_metadata = { ...db.user.user_metadata, ...body.user_metadata }; return answer(structuredClone(db.user)); }
  if (!db[t]) return answer([]);
  const hit = db[t].filter((r) => q.every(([k, v]) => !v.startsWith("eq.") || !(k in r) || String(r[k]) === v.slice(3)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, structuredClone(body)); return /representation/.test(new Headers(init.headers).get("prefer") ?? "") ? answer(hit) : answer(null, 204); }
  if (method === "POST") { const r = { id: crypto.randomUUID(), created_at: "2026-12-28", ...body }; db[t].push(r); return answer([r], 201); }
  if (method === "DELETE") { db[t] = db[t].filter((r) => !hit.includes(r)); return answer(hit); }
  const cols = u.searchParams.get("select") ?? "*";
  const rows = [...hit].sort((a, b) => Number(!!b.is_default) - Number(!!a.is_default)).slice(0, Number(u.searchParams.get("limit") ?? 1000));
  return answer(structuredClone(cols === "*" ? rows : rows.map((r) => Object.fromEntries(cols.split(",").map((c) => [c, r[c] ?? null])))));
};
const fresh = (facts = FULL()) => {
  writes = []; quiet = () => null; when = undefined;
  db = {
    user: { id: ME, email: "test@example.test", user_metadata: { display_name: "TEST Asha", phone: "9000000001", business: { name: "TEST Asha Salon", role: "business", category: "salon", city: "Rewari", address: "12 TEST Road", gstin: "06AABCU9603R1ZM" } } },
    poster_profiles: [{ id: P1, user_id: ME, is_default: true, created_at: "2026-01-01", name: "TEST Asha Salon", persona: "business", tagline: "TEST Beauty parlour", phone: "9000000001", city: "Rewari", category: "salon", lang: "hi", style: "classic", photo_url: null, logo_url: null, layout: { accent: "#aa0033", tone: ["warm"], audience: "TEST families", usps: ["TEST one"] }, card_facts: facts }],
    poster_products: [{ id: "33333333-3333-4333-8333-333333333333", user_id: ME, active: true, name: "TEST Facial", price: "500", photo_url: null, photos: [], benefits: [], offer: "" }],
    profiles: [{ id: ME, brand_id: null, package: "standard", package_until: "2099-01-01T00:00:00Z", poster_plan: "growth", poster_plan_expires_at: "2099-01-01T00:00:00Z" }],
    cards: [{ id: CARD, owner_id: ME, username: "test-asha", created_at: "2026-01-02", data: { id: CARD, username: "test-asha", name: "TEST Asha", company: "TEST Asha Salon", links: [], themeColor: "#aa0033", pages: [{ id: "h", slug: "home", label: "Home", blocks: [{ id: "g", kind: "gallery", title: "Photos", images: [1, 2, 3].map((n) => ({ url: pic(`p${n}`), color: "", label: "" })) }] }] } }],
  };
};
/** These get no answer the first time, and an answer after that: what wiped the most. */
const once = (how, ...tables) => { let n = 0; quiet = (m, t) => (m === "GET" && tables.includes(t) && n++ === 0 ? how : null); };
/** These get no answer at all. */
const never = (how, ...tables) => { quiet = (m, t) => (m === "GET" && tables.includes(t) ? how : null); };
const call = async (route, method, url, body) => { const r = await route[method](new Request(`http://site.test${url}`, { method, headers: { authorization: "Bearer a.b.c", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
const details = () => db.poster_profiles.find((p) => p.id === P1).card_facts;
const wrote = (t) => writes.filter((w) => !t || w.t === t).map((w) => `${w.method} ${w.t}`);

const facts = await jiti.import("@/app/api/card/facts/route"), list = await jiti.import("@/app/api/poster/profiles/route"), brand = await jiti.import("@/app/api/poster/brand/route");
const photos = await jiti.import("@/app/api/card/photos/route"), banner = await jiti.import("@/app/api/card/banner/route"), build = await jiti.import("@/app/api/card/build/route"), hello = await jiti.import("@/app/api/setup/chat/route"), outside = await jiti.import("@/app/api/outside/route");
const account = await jiti.import("@/lib/account-facts"), { freshStartMember } = await jiti.import("@/lib/member-wipe");
fresh(); await call(list, "GET", "/api/poster/profiles");   // logged in once; from here on "account" is only what the code under test asks

test("a detail saved while the database does not answer: nothing is written, and who saves is told", async () => {
  for (const how of HOWS) for (const silent of [once, never]) {
    fresh(); silent(how, "poster_profiles");
    const r = await call(facts, "PATCH", "/api/card/facts", { facts: { offer: "TEST new offer" } });
    assert.deepEqual([r.status, details(), wrote()], [503, FULL(), []], `${how}, ${silent.name}`);
    assert.match(r.data.error, /could not save/i);
  }
  fresh(); quiet = (m, t) => (m === "PATCH" && t === "poster_profiles" ? 503 : null);
  assert.equal((await call(facts, "PATCH", "/api/card/facts", { facts: { offer: "TEST new offer" } })).status, 502);
});
test("when it answers, only the detail that was sent changes; the same details sent again write nothing", async () => {
  fresh();
  const r = await call(facts, "PATCH", "/api/card/facts", { facts: { offer: "TEST new offer", social: { instagram: "testasha" } } }), want = FULL({ offer: "TEST new offer", social: { instagram: "testasha" } });
  assert.deepEqual([r.status, r.data.facts, details()], [200, want, want]);
  writes = []; assert.equal((await call(facts, "PATCH", "/api/card/facts", { facts: want })).status, 200); assert.deepEqual(wrote(), []);
  fresh(); db.poster_profiles = []; assert.equal((await call(facts, "PATCH", "/api/card/facts", { facts: { offer: "TEST" } })).status, 409);
});
test("a form never gets empty details for details that could not be read", async () => {
  for (const how of HOWS) for (const what of ["poster_profiles", "poster_products", "account"]) for (const silent of [once, never]) {
    fresh(); silent(how, what);
    const r = await call(facts, "GET", "/api/card/facts");
    assert.deepEqual([r.status, r.data.facts], [503, undefined], `${what}, ${how}, ${silent.name}`); assert.match(r.data.error, /could not be read/);
  }
  fresh(); const r = await call(facts, "GET", "/api/card/facts");
  assert.deepEqual([r.status, r.data.facts, r.data.setup.address, r.data.products.map((p) => p.name)], [200, FULL(), "12 TEST Road", ["TEST Facial"]]);
});
test("a database without the newer columns (migration 0050) still answers, and only then are they left out", async () => {
  // The database's own word for a column that is not there, and that of the server in front of it.
  for (const no of [{ code: "42703", message: "column poster_products.price does not exist" }, { code: "PGRST204", message: "Could not find the 'price' column of 'poster_products' in the schema cache" }]) {
    fresh(); let asked = [];
    quiet = (m, t, q) => { if (m === "GET" && t === "poster_products") { asked.push(/price/.test(q)); if (/price/.test(q)) return 400; } return null; };
    const real = globalThis.fetch;
    globalThis.fetch = async (url, init) => { const r = await real(url, init); return r.status === 400 ? answer(no, 400) : r; };
    try { const r = await call(facts, "GET", "/api/card/facts"); assert.deepEqual([r.status, r.data.products?.map((p) => [p.name, p.price]), asked], [200, [["TEST Facial", ""]], [true, false]], no.code); } finally { globalThis.fetch = real; }
  }
});
test("two details saved at the same moment are both kept", async () => {
  fresh();
  const [a, b] = await Promise.all([call(facts, "PATCH", "/api/card/facts", { facts: { offer: "TEST new offer" } }), call(facts, "PATCH", "/api/card/facts", { facts: { hours: "9 to 9" } })]);
  assert.deepEqual([a.status, b.status], [200, 200]); assert.deepEqual(details(), FULL({ offer: "TEST new offer", hours: "9 to 9" }));
});

test("the website is made: what was typed meanwhile stays, and what the build itself found out is added", async () => {
  fresh(FULL({ hidden: ["test new thing", "test old thing"] }));
  // The new product is written in the middle of the build: at that moment the owner changes the hours on another screen.
  when = (u, m, t) => { if (m === "POST" && t === "poster_products") Object.assign(details(), { hours: "9 to 9", offer: "TEST typed meanwhile" }); };
  await call(build, "POST", "/api/card/build", { products: [{ name: "TEST Facial", price: "500" }, { name: "TEST New thing", price: "900" }], facts: { offer: "TEST offer of the form", areas: "TEST Sector 6" } });
  assert.deepEqual(details(), FULL({ hours: "9 to 9", offer: "TEST typed meanwhile", areas: "TEST Sector 6", hidden: ["test old thing"] }));
  const { layOver } = await jiti.import("@/lib/card-inputs"), start = FULL();
  assert.deepEqual(layOver(start, start, FULL({ since: "2010" })), FULL({ since: "2010" }));
  assert.equal(layOver(start, start, FULL()), start);                                     // nothing changed: the very same, so nothing is written
});
test("a build that cannot read the details makes nothing: no website, no product a second time", async () => {
  for (const what of ["poster_profiles", "poster_products", "account"]) {
    fresh(); once(503, what);
    const r = await call(build, "POST", "/api/card/build", { products: [{ name: "TEST Facial", price: "500" }], facts: { offer: "TEST offer of the form" } });
    assert.deepEqual([r.status, wrote("poster_products"), db.poster_products.length, details()], [503, [], 1, FULL()], what); assert.match(r.data.error, /could not be read/);
  }
});
test("the AI banner goes into the details as they are when it is ready; without them nothing is painted and nothing charged", async () => {
  fresh(); once(503, "poster_profiles");
  assert.equal((await call(banner, "POST", "/api/card/banner", { again: true, count: 1 })).status, 503); assert.deepEqual(writes, []);
  fresh(FULL({ bannerUrl: "" })); process.env.GEMINI_API_KEY = "test";
  when = (u) => { if (u.host !== "db.test") details().hours = "9 to 9"; };                 // typed while it is being painted
  try {
    let r = await call(banner, "POST", "/api/card/banner", { again: true, count: 1 });
    for (let i = 0; i < 500 && r.data.state === "running"; i++) { await new Promise((ok) => setTimeout(ok, 10)); r = await call(banner, "GET", "/api/card/banner"); }
    assert.equal(r.data.state, "done"); assert.match(details().bannerUrl, /\/ref-1-/); assert.equal(db.cards[0].data.coverUrl, details().bannerUrl);
    assert.deepEqual({ ...details(), bannerUrl: "" }, FULL({ bannerUrl: "", hours: "9 to 9" }));
  } finally { delete process.env.GEMINI_API_KEY; }
});
test("a photo changed on the website never costs the other details; when they cannot be read, the website stays as it is too", async () => {
  const change = (b) => call(photos, "POST", "/api/card/photos", b);
  // On the website only, a photo taken off would come back with the next build, and a new one would be gone.
  for (const how of HOWS) for (const b of [{ action: "remove", slot: "gallery:g:1", expect: pic("p2") }, { action: "replace", slot: "gallery:g:0", expect: pic("p1"), url: pic("new") }, { action: "add", url: pic("new") }, { action: "replace", slot: "banner", url: pic("new") }]) {
    fresh(); once(how, "poster_profiles");
    const r = await change(b); assert.deepEqual([r.status, writes, details()], [503, [], FULL()], `${b.action} ${b.slot} ${how}`); assert.match(r.data.error, /could not be read/);
  }
  fresh(); never(503, "poster_profiles"); assert.equal((await change({ action: "replace", slot: "cardbanner", url: pic("new") })).status, 200);   // the card's own banner is no detail
  fresh(); await change({ action: "remove", slot: "gallery:g:1", expect: pic("p2") }); assert.deepEqual(details(), FULL({ photos: FULL().photos.filter((u) => u !== pic("p2")) }));
  fresh(); await change({ action: "replace", slot: "gallery:g:0", expect: pic("p1"), url: pic("new") }); assert.deepEqual(details(), FULL({ photos: [pic("new"), ...FULL().photos.slice(1)] }));
  fresh(); await change({ action: "add", url: pic("new") }); assert.deepEqual(details(), FULL({ photos: [...FULL().photos, pic("new")] }));
});

test("ready to copy for another site: details that could not be read are not shown as 'not filled in yet'", async () => {
  for (const how of HOWS) { fresh(); never(how, "poster_profiles"); const r = await call(outside, "GET", "/api/outside"); assert.deepEqual([r.status, r.data.details], [503, undefined], String(how)); }
  fresh(); const { data } = await call(outside, "GET", "/api/outside"); assert.deepEqual([data.details.hours, data.details.since], ["10 to 8", "2009"]);
});

const shown = async () => (await call(brand, "GET", `/api/poster/brand?profile=${P1}`)).data.brand;
const save = (b) => call(brand, "POST", "/api/poster/brand", { profile: P1, name: b.name, tone: b.tone, audience: b.audience, usps: b.usps, accent: b.accent, photos: b.photos });
test("the brand screen shows twelve photos; saved, the others stay, and only what was taken off or added there changes", async () => {
  fresh(); const b = await shown(), all = FULL().photos;
  assert.deepEqual(b.photos, [pic("banner"), ...all.slice(0, 11)]);
  assert.equal((await save({ ...b, audience: "TEST students" })).status, 200); assert.deepEqual(details(), FULL()); assert.equal(db.poster_profiles[0].layout.audience, "TEST students");
  const r = await save({ ...b, photos: [...b.photos.filter((u) => u !== pic("p3")), pic("new"), "https://other.test/not-ours.jpg"] }), left = all.slice(0, 11).filter((u) => u !== pic("p3"));
  assert.deepEqual([r.status, details()], [200, FULL({ photos: [...left, pic("new"), ...all.slice(11)] })]);
  assert.deepEqual(r.data.brand.photos, [pic("banner"), ...left, pic("new")]);            // the screen shows what was put there
});
test("the brand screen while the database does not answer: no photos shown as none, nothing saved by halves", async () => {
  fresh(); const b = await shown(), look = structuredClone(db.poster_profiles[0].layout);
  for (const how of HOWS) {
    // The profile itself is read, the details on it are not.
    fresh(); quiet = (m, t, q) => (m === "GET" && t === "poster_profiles" && /card_facts/.test(q) ? how : null);
    assert.equal((await call(brand, "GET", `/api/poster/brand?profile=${P1}`)).status, 503);
    assert.deepEqual([(await save({ ...b, audience: "TEST students" })).status, details(), wrote()], [503, FULL(), []], String(how));
    fresh(); quiet = (m, t, q) => (m === "GET" && t === "poster_profiles" && /select=layout$/.test(q) ? how : null);
    assert.deepEqual([(await save({ ...b, tone: undefined, audience: undefined, usps: undefined })).status, db.poster_profiles[0].layout, wrote()], [503, look, []], String(how));
  }
});

test("no answer is never 'no profile yet': a second one would become the main one, without any of the details", async () => {
  const talk = { action: "save", lang: "en", facts: { business: "TEST Asha Salon", category: "salon", city: "Rewari", hours: "9 to 9", since: "2009" } };
  for (const how of HOWS) for (const silent of [once, never]) {
    fresh(); silent(how, "poster_profiles"); const r = await call(list, "GET", "/api/poster/profiles"); assert.deepEqual([r.status, r.data.profiles], [503, undefined], String(how));
    fresh(); silent(how, "poster_profiles"); assert.equal((await call(hello, "GET", "/api/setup/chat")).status, 502);
    fresh(); silent(how, "poster_profiles");
    assert.deepEqual([(await call(hello, "POST", "/api/setup/chat", talk)).status, db.poster_profiles.length, details(), wrote()], [502, 1, FULL(), []], `${how}, ${silent.name}`);
  }
  fresh(); assert.equal((await call(list, "GET", "/api/poster/profiles")).data.profiles.length, 1); assert.equal((await call(hello, "GET", "/api/setup/chat")).data.hasProfile, true);
  fresh(FULL({ hours: "" })); assert.equal((await call(hello, "POST", "/api/setup/chat", talk)).status, 200); assert.deepEqual([db.poster_profiles.length, details()], [1, FULL({ hours: "9 to 9" })]);
  // Somebody new: the list is empty, and the profile is made with the hours and the year said in the talk.
  fresh(); db.poster_profiles = []; assert.deepEqual((await call(list, "GET", "/api/poster/profiles")).data, { profiles: [] });
  assert.equal((await call(hello, "POST", "/api/setup/chat", talk)).status, 200); const made = db.poster_profiles[0];
  assert.deepEqual([db.poster_profiles.length, made.name, made.is_default, made.card_facts.hours, made.card_facts.since], [1, "TEST Asha Salon", true, "9 to 9", "2009"]);
});
test("a profile saved from a screen's older copy keeps the brand's tone and buyers, also while the database does not answer", async () => {
  const old = { id: P1, name: "TEST Asha Salon", persona: "business", is_default: true, city: "Rewari", category: "salon", layout: { accent: "#aa0033" } };
  for (const how of HOWS) { fresh(); once(how, "poster_profiles"); const r = await call(list, "POST", "/api/poster/profiles", old); assert.deepEqual([r.status, wrote(), db.poster_profiles[0].layout.audience], [400, [], "TEST families"], String(how)); }
  fresh(); assert.equal((await call(list, "POST", "/api/poster/profiles", old)).status, 200); assert.deepEqual([db.poster_profiles[0].layout.tone, db.poster_profiles[0].layout.audience, db.poster_profiles.length], [["warm"], "TEST families", 1]);
});

test("typed in the bill book: kept where there is none yet, never put over what could not be read", async () => {
  const typed = { upi: "bill@okaxis", address: "99 TEST Lane", gstin: "07AABCU9603R1ZM" }, biz = () => db.user.user_metadata.business;
  for (const how of HOWS) { fresh(); const was = structuredClone(biz()); once(how, "account"); await account.keepInAccount(ME, typed); assert.deepEqual(biz(), was, `account, ${how}`); }
  for (const how of HOWS) { fresh(FULL({ upi: "" })); once(how, "poster_profiles"); await account.keepInAccount(ME, typed); assert.deepEqual({ ...details(), upi: "" }, FULL({ upi: "" }), `details, ${how}`); }
  fresh(); await account.keepInAccount(ME, typed); assert.deepEqual([biz().address, biz().gstin, details(), writes], ["12 TEST Road", "06AABCU9603R1ZM", FULL(), []]);
  fresh(FULL({ upi: "" })); Object.assign(biz(), { address: " ", gstin: undefined }); await account.keepInAccount(ME, typed);
  assert.deepEqual([biz().address, biz().gstin, biz().name, details()], ["99 TEST Lane", "07AABCU9603R1ZM", "TEST Asha Salon", FULL({ upi: "bill@okaxis" })]);
});
test("a changed profile moves the business's name and city only where they were the same, also when the account could not be read", async () => {
  const was = { name: "TEST Asha Salon", city: "Rewari", category: "salon", persona: "business", is_default: true }, now = { ...was, name: "TEST Asha House", city: "Gurgaon" }, biz = () => db.user.user_metadata.business;
  for (const how of HOWS) { fresh(); biz().name = "TEST Asha Salon Private Limited"; once(how, "account"); await account.followInBusiness(ME, was, now); assert.equal(biz().name, "TEST Asha Salon Private Limited", String(how)); }
  fresh(); biz().name = "TEST Asha Salon Private Limited"; await account.followInBusiness(ME, was, now); assert.deepEqual([biz().name, biz().city, biz().address], ["TEST Asha Salon Private Limited", "Gurgaon", "12 TEST Road"]);
});
test("a fresh start says so when the old look and pictures could not be taken off", async () => {
  const start = () => freshStartMember(ME, {}, db.user.user_metadata);
  for (const how of HOWS) { fresh(); once(how, "poster_profiles"); const r = await start(); assert.deepEqual([r.ok, r.cleared.design, details()], [false, "failed", FULL()], String(how)); }
  fresh(FULL({ hidden: ["test old thing"] })); const r = await start();
  assert.deepEqual([r.ok, r.cleared.design, r.cleared.photos, details()], [true, "reset", 31, FULL({ bannerUrl: "", photos: [], hidden: [] })]);
});
