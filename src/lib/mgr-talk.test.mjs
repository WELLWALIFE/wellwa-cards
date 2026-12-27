// Run: node --test src/lib/mgr-talk.test.mjs
// The kept conversation: what is kept, how it reads for the AI, and that it breaks nothing while its table is missing.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mgr-talk.ts");
const NOW = Date.parse("2026-12-27T06:00:00Z");   // 11:30 in India

test("a line is kept as it was said; passwords, PINs, codes and card numbers are not kept at all", () => {
  assert.equal(M.cleanLine("  Fan ka daam\n 950 kar do "), "Fan ka daam 950 kar do");
  assert.equal(M.cleanLine("नया लीड: राजू, 98122 34567"), "नया लीड: राजू, 98122 34567");
  assert.equal(M.cleanLine("दुकान का पिन कोड 301001 है"), "दुकान का पिन कोड 301001 है");
  for (const s of ["मेरा पासवर्ड abc है", "my password is x", "OTP 4321 hai", "upi pin 1234", "मेरा पिन 1234", "card number 4111", "4111 1111 1111 1111", ""]) assert.equal(M.cleanLine(s), "", s);
});
test("a card reads with how it stands", () => {
  const card = { title: "New price: Fan", lines: ["In Products: ₹900 → ₹950"], undo: true };
  assert.equal(M.cardLine({ card, status: "waiting", result: {} }), "[waits for the owner's yes] New price: Fan; In Products: ₹900 → ₹950");
  assert.equal(M.cardLine({ card, status: "done", result: { text: "Changed." } }), "[done] New price: Fan; In Products: ₹900 → ₹950 → Changed.");
  assert.equal(M.replyLine({ kind: "ask", text: "Which fan?" }), "Which fan?");
  assert.match(M.replyLine({ kind: "cards", notes: [{ text: "No bill book." }], rows: [{ card, status: "undone", result: {} }] }), /^No bill book\. \| \[taken back/);
});
test("the talk for the AI: oldest first, with day and India time, the last twenty, each line cut", () => {
  const lines = [{ from: "owner", text: "a", at: "2026-12-25T06:00:00Z" }, { from: "you", text: "b", at: "2026-12-26T06:00:00Z" }, { from: "owner", text: "c".repeat(900), at: "2026-12-27T05:00:00Z" }];
  const t = M.talkText(lines, NOW);
  assert.equal(t[0], "Owner (2026-12-25 11:30): a"); assert.equal(t[1], "You (yesterday 11:30): b");
  assert.match(t[2], /^Owner \(today 10:30\): c{400}$/);
  assert.equal(M.talkText(Array.from({ length: 50 }, (_, i) => ({ from: "owner", text: String(i), at: "2026-12-27T05:00:00Z" })), NOW).length, M.TALK_LINES);
});
test("kept in the order said, read back oldest first; without the table nothing breaks", async () => {
  let table = [], there = true; const asked = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url), m = init.method ?? "GET"; asked.push(`${m} ${u}`);
    if (!there) return new Response("{}", { status: 404 });
    if (m === "POST") { table.push(...JSON.parse(init.body)); return new Response("", { status: 201 }); }
    if (m === "DELETE") { if (!u.includes("created_at=lt.")) table = []; return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify([...table].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 20)), { status: 200 });
  };
  await M.keepTalk("o1", [{ from: "owner", text: "Fan 950" }, { from: "you", text: "my otp 1" }, { from: "you", text: "[done] Fan" }], NOW);
  assert.deepEqual(table.map((r) => [r.who, r.text]), [["owner", "Fan 950"], ["you", "[done] Fan"]]);
  assert.deepEqual((await M.talkOf("o1", NOW)).map((l) => l.text), ["Fan 950", "[done] Fan"]);
  assert.ok(asked.some((x) => x.startsWith("DELETE") && x.includes("owner_id=eq.o1") && x.includes("created_at=lt.")));
  assert.equal(await M.forgetTalk("o1"), true); assert.equal(table.length, 0);
  there = false;
  await M.keepTalk("o1", [{ from: "owner", text: "x" }], NOW);
  assert.deepEqual(await M.talkOf("o1", NOW), []); assert.equal(await M.forgetTalk("o1"), true);
  globalThis.fetch = async () => { throw new Error("down"); };
  await M.keepTalk("o1", [{ from: "owner", text: "x" }], NOW);
  assert.deepEqual(await M.talkOf("o1", NOW), []); assert.equal(await M.forgetTalk("o1"), false);
});
