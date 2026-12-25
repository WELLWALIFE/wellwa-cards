// Run: node --test bridge/eleven.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { EL_VOICES, isEleven, spareVoice, elevenPcm } from "./eleven.mjs";
const src = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
test("the screen and the engine know the same voices, each with a sample and a real spare", () => {
  const ui = [...src("../src/lib/reel-voices.ts").matchAll(/key: "(el-[a-z]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(ui, Object.keys(EL_VOICES).sort());
  const gem = src("./media-worker.mjs").match(/const VOICES = \{[\s\S]*?\n\};/)[0];
  for (const [k, v] of Object.entries(EL_VOICES)) { assert.ok(new RegExp(`\\b${v.spare}: "`).test(gem), v.spare); assert.ok(fs.existsSync(new URL(`../public/voices/${k}.mp3`, import.meta.url)), k); }
});
test("other voices are left alone", () => { assert.ok(!isEleven("warm")); assert.ok(!isEleven("toString")); assert.equal(spareVoice("x"), "warm"); });
const res = (status, body) => ({ ok: status === 200, status, arrayBuffer: async () => body, text: async () => String(body) });
const opt = (list) => { const calls = []; return { calls, apiKey: "k", wait: 1, fetchFn: async (u, o) => { calls.push(JSON.parse(o.body)); return list[calls.length - 1]; } }; };
test("busy once → asked again; a refusal is not repeated; no key and silence are errors", async () => {
  const a = opt([res(429, "busy"), res(200, new Uint8Array(20000))]); assert.equal((await elevenPcm("नमस्ते", "el-anika", "hinglish", a)).length, 20000); assert.equal(a.calls[0].language_code, "hi");
  const b = opt([res(401, "bad key"), res(200, new Uint8Array(20000))]); await assert.rejects(elevenPcm("x", "el-raju", "hi", b), /401/); assert.equal(b.calls.length, 1);
  await assert.rejects(elevenPcm("x", "el-raju", "hi", opt([res(200, new Uint8Array(10))])), /no audio/);
  await assert.rejects(elevenPcm("x", "el-raju", "hi", { apiKey: "" }), /no ElevenLabs key/);
});
