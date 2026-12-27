// Run: node --test src/lib/gform-server.test.mjs
// Google Forms made for the owner, against a stand-in for Google and for the database: the form is made and opened, an answer becomes
// a customer once, one that could not be saved is not lost, and the Sheet gets every row. The real Google is only seen live.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
let work, leads, calls, answers, sheetRows, crmDown, sheetDown, off;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null, out = (status, b) => new Response(b === null ? null : JSON.stringify(b), { status });
  if (u.host === "127.0.0.1:8787") return out(200, {});
  if (u.host === "db.test") {
    const t = u.pathname.split("/").pop();
    if (t === "google_work") { if (method === "GET") return out(200, u.searchParams.get("select") === "owner_id" ? [{ owner_id: ME }] : work ? [structuredClone(work)] : []); if (method === "POST") { work = { access_token: "", refresh_token: "", token_expires_at: null, status: "ok", data: {}, ...body }; return out(201, null); } Object.assign(work, body); return out(204, null); }
    if (t === "crm_integrations") return out(200, [{ inbound_token: "tok" }]);
    if (t === "crm_inbound_lead") { if (crmDown?.(body)) return out(500, {}); leads.push(body); return out(200, "id"); }
    return out(200, []);
  }
  calls.push(`${method} ${u.pathname}`);
  if (off) return out(403, { error: { message: "Google Forms API has not been used in project 1 before or it is disabled.", details: [{ reason: "SERVICE_DISABLED" }] } });
  if (u.pathname === "/v1/forms") return out(200, { formId: "form1234567890", responderUri: "https://docs.google.com/forms/d/e/x/viewform" });
  if (u.pathname.endsWith(":batchUpdate")) return out(200, { replies: body.requests.map((r, i) => (r.createItem ? { createItem: { questionId: [`q${i}`] } } : {})) });
  if (u.pathname.endsWith(":setPublishSettings")) return out(200, {});
  if (u.pathname.endsWith("/responses")) { const since = /timestamp >= (.+)$/.exec(u.searchParams.get("filter") ?? "")?.[1]; return out(200, { responses: answers.filter((a) => !since || Date.parse(a.lastSubmittedTime) >= Date.parse(since)) }); }
  if (u.pathname === "/v4/spreadsheets") return out(200, { spreadsheetId: "s1", spreadsheetUrl: "https://docs.google.com/spreadsheets/d/s1/edit" });
  if (u.pathname.includes(":append")) { if (sheetDown) return out(500, {}); assert.equal(u.searchParams.get("valueInputOption"), "RAW"); sheetRows.push(...body.values); return out(200, {}); }
  throw new Error(url);
};
const ME = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const S = await createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } }).import("./gform-server.ts");
const DRAFT = { title: "Free water test", about: "", questions: [{ title: "Name", kind: "short", options: [], required: false, role: "name" }, { title: "Mobile", kind: "short", options: [], required: true, role: "phone" }, { title: "Which day?", kind: "short", options: [], required: false, role: "" }] };
const ans = (id, min, name, phone, day) => ({ responseId: id, lastSubmittedTime: `2026-12-27T10:${String(min).padStart(2, "0")}:00Z`, answers: Object.fromEntries([["q0", name], ["q1", phone], ["q2", day]].map(([k, v]) => [k, { textAnswers: { answers: [{ value: v }] } }])) });
const start = () => { leads = []; calls = []; answers = []; sheetRows = []; crmDown = null; sheetDown = false; off = false; work = { owner_id: ME, kind: "files", access_token: "t", refresh_token: "r", token_expires_at: "2099-01-01T00:00:00Z", status: "ok", data: { draft: DRAFT } }; };

test("made: title, questions, opened for answers; the draft is gone, the form is in the list", async () => {
  start(); const f = await S.makeForm(ME, DRAFT);
  assert.deepEqual(calls, ["POST /v1/forms", "POST /v1/forms/form1234567890:batchUpdate", "POST /v1/forms/form1234567890:setPublishSettings"]);
  assert.deepEqual(f.q.map((q) => q.id + q.role), ["q0name", "q1phone", "q2"]);
  const st = await S.formsState(ME); assert.equal(st.draft, null); assert.equal(st.forms.length, 1); assert.equal(st.forms[0].phone, true); assert.equal("q" in st.forms[0], false);
});
test("an answer becomes a customer once; no number: it stays in the form only", async () => {
  start(); await S.makeForm(ME, DRAFT); answers = [ans("a", 1, "Ravi", "98765 43210", "Monday"), ans("b", 2, "No number", "-", "Tuesday")];
  assert.deepEqual(await S.pullForms(ME), { added: 2, failed: 0 }); assert.deepEqual(await S.pullForms(ME), { added: 0, failed: 0 });
  assert.equal(leads.length, 1); assert.deepEqual([leads[0].p_phone, leads[0].p_name, leads[0].p_source, leads[0].p_message], ["+919876543210", "Ravi", "google form", "Free water test\nWhich day?: Monday"]);
  assert.equal((await S.formsState(ME)).forms[0].count, 2);
});
test("one that could not be saved: it stops there, and nothing is lost or doubled", async () => {
  start(); await S.makeForm(ME, DRAFT); answers = [ans("a", 1, "A", "9876543211", ""), ans("b", 2, "B", "9876543212", ""), ans("c", 3, "C", "9876543213", "")];
  crmDown = (b) => b.p_name === "B"; assert.deepEqual(await S.pullForms(ME), { added: 1, failed: 1 });
  crmDown = null; assert.deepEqual(await S.pullForms(ME), { added: 2, failed: 0 }); assert.deepEqual(leads.map((l) => l.p_name), ["A", "B", "C"]);
});
test("the Sheet: a heading, the answers from before, each new one; a Sheet that is down gets them later and brings no lead twice", async () => {
  start(); await S.makeForm(ME, DRAFT); answers = [ans("a", 1, "A", "9876543211", "Mon")]; await S.pullForms(ME);
  await S.makeSheet(ME, "form1234567890", false); assert.deepEqual(sheetRows, [["Time", "Name", "Mobile", "Which day?"], ["2026-12-27 15:31", "A", "9876543211", "Mon"]]);
  sheetDown = true; answers.push(ans("b", 2, "=1+1", "9876543212", "Tue")); await S.pullForms(ME); assert.equal(sheetRows.length, 2);
  sheetDown = false; await S.pullForms(ME); assert.equal(sheetRows.length, 3); assert.equal(sheetRows[2][1], "=1+1"); assert.equal(leads.length, 2); await S.pullForms(ME); assert.equal(sheetRows.length, 3);
});
test("switched off: no answers come; both runs at once bring a lead once; Google says no: a note, no crash", async () => {
  start(); await S.makeForm(ME, DRAFT); answers = [ans("a", 1, "A", "9876543211", "")];
  await S.setForm(ME, "form1234567890", false); assert.deepEqual(await S.pullForms(ME), { added: 0, failed: 0 });
  await S.setForm(ME, "form1234567890", true); await Promise.all([S.pullForms(ME), S.pullAllForms()]); assert.equal(leads.length, 1);
  off = true; assert.equal((await S.pullForms(ME)).failed, 1); assert.match((await S.formsState(ME)).forms[0].note, /SERVICE_DISABLED|disabled/);
  await assert.rejects(S.makeForm(ME, DRAFT), /disabled/); await S.forgetForm(ME, "form1234567890"); assert.equal((await S.formsState(ME)).forms.length, 0);
});
test("no login: it says so", async () => { start(); work = null; await assert.rejects(S.makeForm(ME, DRAFT), /reconnect/); await S.keepDraft(ME, DRAFT); assert.equal((await S.formsState(ME)).draft.title, "Free water test"); assert.equal((await S.formsState(ME)).login, "none"); });
