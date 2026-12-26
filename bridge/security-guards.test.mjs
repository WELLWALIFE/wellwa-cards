// node --test bridge/security-guards.test.mjs
// The address checks of the recording copier and the webhook sender (26 Dec 2026). No network: fetch and the DNS check are stand-ins.
process.env.CALL_RECORDINGS_NO_RUN = "1";
process.env.CRM_WEBHOOKS_NO_RUN = "1";
import test from "node:test";
import assert from "node:assert/strict";
const { recordingKind, fetchRecording, looksLikeAudio } = await import("./call-recordings.mjs");
const { postWebhook } = await import("./crm-webhooks.mjs");
const { urlAllowed } = await import("./url-guard.mjs");

const mp3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(2000, 1)]);
const res = (status, headers = {}, body = null) => new Response(body, { status, headers });
const pub = async () => true;

test("recording: who gets the login", () => {
  assert.equal(recordingKind("https://recordings.exotel.com/exotelrecordings/acc/abc.mp3"), "auth");
  assert.equal(recordingKind("https://recordings.in.exotel.com/exotelrecordings/acc/abc.wav"), "auth");
  assert.equal(recordingKind("https://s3-ap-southeast-1.amazonaws.com/exotelrecordings/acc/abc.mp3"), "open");
  for (const bad of [
    "https://api.exotel.com/v1/Accounts/x/Calls.json", "https://api.exotel.com/v1/Accounts/x/Calls.mp3", "http://recordings.exotel.com/a.mp3",
    "https://recordings.exotel.com.evil.io/a.mp3", "https://evil.io/recordings.exotel.com/a.mp3", "https://user:pw@recordings.exotel.com/a.mp3",
    "https://recordings.exotel.com:8443/a.mp3", "https://s3.amazonaws.com/otherbucket/a.mp3", "http://127.0.0.1:8787/manager-status", "file:///etc/passwd", "", null,
    "https://recordings.exotel.com/a.json",
  ]) assert.equal(recordingKind(bad), "", String(bad));
});

test("recording: a refused address makes no request", async () => {
  let calls = 0;
  const f = async () => { calls += 1; return res(200, { "content-type": "audio/mpeg" }, mp3); };
  const r = await fetchRecording("https://evil.io/a.mp3", "Basic x", f, pub);
  assert.match(r.error, /refused/); assert.equal(calls, 0);
});

test("recording: login only to the Exotel host, never after a redirect elsewhere", async () => {
  const seen = [];
  const f = async (url, init) => {
    seen.push([url, init.headers.Authorization ?? null, init.redirect]);
    if (url.includes("recordings.exotel.com")) return res(302, { location: "https://s3-ap-southeast-1.amazonaws.com/exotelrecordings/a/b.mp3" });
    return res(200, { "content-type": "audio/mpeg" }, mp3);
  };
  const r = await fetchRecording("https://recordings.exotel.com/a/b.mp3", "Basic x", f, pub);
  assert.ok(r.buf && r.type === "audio/mpeg");
  assert.deepEqual(seen, [["https://recordings.exotel.com/a/b.mp3", "Basic x", "manual"], ["https://s3-ap-southeast-1.amazonaws.com/exotelrecordings/a/b.mp3", null, "manual"]]);
  const g = async (url) => (url.includes("recordings.exotel.com") ? res(302, { location: "http://127.0.0.1:8787/manager-status" }) : res(200, {}, mp3));
  assert.match((await fetchRecording("https://recordings.exotel.com/a/b.mp3", "Basic x", g, pub)).error, /refused/);
});

test("recording: only a sound file is kept", async () => {
  const json = async () => res(200, { "content-type": "application/json" }, Buffer.alloc(3000, 0x7b));
  assert.match((await fetchRecording("https://recordings.exotel.com/a/b.mp3", "Basic x", json, pub)).error, /not a sound file/);
  const fake = async () => res(200, { "content-type": "audio/mpeg" }, Buffer.alloc(3000, 0x7b));
  assert.match((await fetchRecording("https://recordings.exotel.com/a/b.mp3", "Basic x", fake, pub)).error, /not a sound file/);
  assert.equal(looksLikeAudio(mp3), true);
  const priv = await fetchRecording("https://recordings.exotel.com/a/b.mp3", "Basic x", fake, async () => false);
  assert.match(priv.error, /not a public host/);
});

test("webhook: refused before any request", async () => {
  let calls = 0;
  const f = async () => { calls += 1; return res(200); };
  for (const bad of ["http://example.com/hook", "https://user:pw@example.com/h", "ftp://example.com", "not a url", "", "https://127.0.0.1:8801/logout", "https://localhost/x", "https://[::1]/x", "https://10.0.0.5/x", "https://169.254.169.254/latest"]) {
    assert.match(await postWebhook(bad, {}, "{}", f, urlAllowed), /^refused/, bad);
  }
  assert.equal(calls, 0);
});

test("webhook: delivered, failed, redirect not followed", async () => {
  const seen = [];
  const ok = async (url, init) => { seen.push([url, init.method, init.redirect]); return res(200); };
  assert.equal(await postWebhook("https://hooks.example.com:8443/in", { a: "b" }, "{}", ok, pub), "");
  assert.deepEqual(seen, [["https://hooks.example.com:8443/in", "POST", "manual"]]);
  assert.equal(await postWebhook("https://hooks.example.com/in", {}, "{}", async () => res(500), pub), "HTTP 500");
  assert.match(await postWebhook("https://hooks.example.com/in", {}, "{}", async () => res(302, { location: "http://127.0.0.1:8801/logout" }), pub), /^refused: the address redirects/);
});
