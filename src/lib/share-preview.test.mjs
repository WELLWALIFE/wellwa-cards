// Run: node --test src/lib/share-preview.test.mjs
// What WhatsApp shows of a link a shop sends its customer: the shop's name and its card's picture, never Shubhora's own, no amount and no
// customer's name; nothing about any shop for a wrong link. The pages' own generateMetadata is asked; the database is a stand-in fetch.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.NEXT_PUBLIC_SITE_URL = "https://site.test";
const ME = "11111111-1111-4111-8111-111111111111", T = "0123456789abcdef0123";
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const base = { owner_id: ME, token: T, customer_name: "Ravi Kumar", customer_phone: "+919876543210", total_paise: 123400, gst_on: true };
const rows = {
  ms_bills: { [id(1)]: { ...base, kind: "sale", code: "MB/2026-27/1" }, [id(2)]: { ...base, kind: "estimate", code: "EST/7" }, [id(3)]: { ...base, kind: "return", code: "CN/2" }, [id(4)]: { ...base, kind: "sale", gst_on: false, code: "MB/9" } },
  ms_papers: { [id(5)]: { ...base, kind: "challan", code: "DC/3" } },
  ms_jobs: { [id(6)]: { ...base, code: "JOB/4", device: "Phone" } },
  jw_girvi: { [id(7)]: { ...base, code: "GR/5" } },
};
let language = "hi", live = true;
globalThis.fetch = async (url) => {
  const u = new URL(String(url)), q = u.searchParams, J = (x) => new Response(JSON.stringify(x)), table = u.pathname.replace("/rest/v1/", "");
  if (table === "cards") return J(live ? [{ username: "asha-silk", language, data: { company: "Asha Silk", language } }] : []);
  const r = rows[table]?.[(q.get("id") ?? "").slice(3)];
  return J(r && q.get("token") === `eq.${r.token}` ? [r] : []);
};
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const page = async (p) => (await jiti.import(`../app/${p}/[id]/page.tsx`)).generateMetadata;
const mb = await page("mb"), mr = await page("mr"), jg = await page("jg");
const ask = (fn, i, t = T) => fn({ params: Promise.resolve({ id: i }), searchParams: Promise.resolve({ t }) });

test("each paper says what it is and whose", async () => {
  for (const [fn, n, title] of [[mb, 1, "Tax Invoice MB/2026-27/1 — Asha Silk"], [mb, 2, "Estimate EST/7 — Asha Silk"], [mb, 3, "Credit Note CN/2 — Asha Silk"], [mb, 4, "Bill MB/9 — Asha Silk"], [mb, 5, "Delivery Challan DC/3 — Asha Silk"], [mr, 6, "Repair JOB/4 — Asha Silk"], [jg, 7, "Receipt GR/5 — Asha Silk"]]) {
    const m = await ask(fn, id(n));
    assert.equal(m.title.absolute, title); assert.equal(m.openGraph.title, title); assert.equal(m.openGraph.siteName, "Asha Silk");
    assert.equal(m.openGraph.images[0].url, "https://site.test/c/asha-silk/opengraph-image");
    assert.match(m.description, /[ऀ-ॿ]/); assert.equal(m.robots.index, false);
    assert.doesNotMatch(JSON.stringify(m), /Shubhora|Ravi|1,?234|98765|girvi/i);
  }
});
test("a wrong or cut link says nothing about a shop", async () => {
  const bare = await mb({ params: Promise.resolve({ id: id(1) }), searchParams: Promise.resolve({}) });   // the link without its ?t=…
  for (const m of [bare, await ask(mb, id(1), "ffffffffffffffffffff"), await ask(mb, id(1), ""), await ask(mb, "1", T), await ask(mr, id(1)), await ask(jg, id(9))]) assert.deepEqual(m, { title: "Not found", robots: { index: false, follow: false } });
});
test("an English card speaks English; without a live card there is no picture, and not Shubhora's either", async () => {
  language = "en"; assert.equal((await ask(mr, id(6))).description, "See how far the repair is.");
  live = false; const m = await ask(mb, id(4)); assert.deepEqual(m.openGraph.images, []); assert.equal(m.twitter.card, "summary");
});
