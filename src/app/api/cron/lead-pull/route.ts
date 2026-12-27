// CRM → Lead sources → IndiaMART. Every 15 minutes (scripts/lead-pull.sh): for each owner who saved their IndiaMART "Pull API" key, the
// new enquiries are fetched from IndiaMART's Lead Manager Pull API v2 and put in the CRM like any other lead (crm_inbound_lead), each
// enquiry once (its UNIQUE_QUERY_ID is kept). Called without a time range, the API answers what came in since the last call (or the
// last 24 hours). One call per key per 5 minutes is IndiaMART's limit — 15 minutes stays well inside it.
// An enquiry is marked as seen only AFTER it is in the CRM (26 Dec 2026: it was marked first, and one whose save failed was lost —
// IndiaMART does not give it a second time). One that could not be saved is kept whole, as a "wait:" entry in the same list, and
// saved by the next runs (for 3 days, 50 at most per owner); the note on the Lead sources screen says how many are waiting.
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/lead-pull
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { serviceConfigured } from "@/lib/admin-guard";
import { alertNewLead, leadPhone } from "@/lib/lead-in";
import { watched } from "@/lib/job-runs";
import { pullAllForms } from "@/lib/gform-server";

export const maxDuration = 270;
type Row = { owner_id: string; inbound_token: string; indiamart_key: string; indiamart_seen: string[] | null };
type ImLead = Record<string, unknown>;
type Args = { name: string; as: string; phone: string; message: string; city: string };
type Wait = { id: string; t: number; a: Args };
const s = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const KIND: Record<string, string> = { W: "Direct enquiry", B: "Buy-lead", P: "Phone call", BIZ: "Catalog view", WA: "WhatsApp enquiry" };
const WAIT = "wait:", MAX_WAIT = 50, WAIT_MS = 3 * 86400_000;
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** The kept list: ids already in the CRM, and whole enquiries still waiting to be saved. */
function readSeen(list: string[] | null): { ids: string[]; waits: Wait[] } {
  const ids: string[] = [], waits: Wait[] = [];
  for (const x of list ?? []) {
    if (!x.startsWith(WAIT)) { ids.push(x); continue; }
    try { const w = JSON.parse(x.slice(WAIT.length)) as Wait; if (w?.id && w.a?.phone) waits.push(w); } catch { /* a broken entry is dropped */ }
  }
  return { ids, waits };
}
/** Into the CRM; a second try after a moment (a database hiccup is the usual reason). The same phone twice makes one lead. */
async function save(row: Row, a: Args): Promise<boolean> {
  for (let i = 0; i < 2; i++) {
    const r = await restAsService<string>("rpc/crm_inbound_lead", { method: "POST", body: JSON.stringify({
      p_token: row.inbound_token, p_name: a.as, p_phone: a.phone, p_message: a.message, p_source: "indiamart", p_city: a.city, p_tags: ["indiamart"],
    }) }).catch(() => null);
    if (r?.ok) return true;
    if (i === 0) await sleep(1500);
  }
  return false;
}

export const GET = watched("lead-pull", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const rows = await restAsService<Row[]>("crm_integrations?indiamart_key=neq.&select=owner_id,inbound_token,indiamart_key,indiamart_seen&limit=2000");
  const list = Array.isArray(rows.data) ? rows.data : [];
  const out = { owners: list.length, leads: 0, errors: 0, waiting: 0 };
  for (const row of list) {
    const now = Date.now(), kept = readSeen(row.indiamart_seen), ids = kept.ids;
    let note = "", added = 0, gaveUp = 0;
    const waits: Wait[] = [];
    const put = async (id: string, a: Args, since: number) => {
      if (await save(row, a)) {
        ids.push(id); added++; out.leads++;
        if (added <= 5) await alertNewLead(row.owner_id, { name: a.name, phone: a.phone, message: a.message, source: "indiamart" }).catch(() => undefined);
      } else if (now - since < WAIT_MS && waits.length < MAX_WAIT) waits.push({ id, t: since, a });
      else gaveUp++;
    };
    // First the enquiries an earlier run could not save.
    for (const w of kept.waits) if (!ids.includes(w.id)) await put(w.id, w.a, w.t);
    try {
      const r = await fetch(`https://mapi.indiamart.com/wservce/crm/crmListing/v2/?glusr_crm_key=${encodeURIComponent(row.indiamart_key)}`, { signal: AbortSignal.timeout(30_000) });
      const d = (await r.json().catch(() => ({}))) as { CODE?: number; STATUS?: string; MESSAGE?: string; RESPONSE?: ImLead[] };
      const code = Number(d.CODE ?? r.status);
      if (code === 204) note = added ? `ok · ${added} new` : "ok · no new enquiry";
      else if (code !== 200) { note = code === 401 ? "key wrong or expired — make a new key on IndiaMART and save it here" : `IndiaMART: ${s(d.MESSAGE).slice(0, 120) || `error ${code}`}`; out.errors++; }
      else {
        let noPhone = 0;
        for (const q of Array.isArray(d.RESPONSE) ? d.RESPONSE : []) {
          const id = s(q.UNIQUE_QUERY_ID);
          if (!id || ids.includes(id) || waits.some((w) => w.id === id)) continue;
          const phone = leadPhone(q.SENDER_MOBILE) || leadPhone(q.SENDER_MOBILE_ALT);
          if (!phone) { ids.push(id); noPhone++; continue; }
          const name = (s(q.SENDER_NAME) || "IndiaMART buyer").slice(0, 80);
          const product = s(q.QUERY_PRODUCT_NAME) || s(q.SUBJECT);
          const message = [KIND[s(q.QUERY_TYPE)] ?? "", product, s(q.QUERY_MESSAGE).replace(/<br\s*\/?>/gi, " ")].filter(Boolean).join(" — ").slice(0, 500);
          const company = s(q.SENDER_COMPANY);
          await put(id, { name, as: company && !name.includes(company) ? `${name} (${company})`.slice(0, 80) : name, phone, message, city: (s(q.SENDER_CITY) || s(q.SENDER_STATE)).slice(0, 60) }, now);
        }
        note = `ok · ${added} new${noPhone ? ` · ${noPhone} without a mobile (email only)` : ""}`;
      }
    } catch (e) {
      note = `could not reach IndiaMART (${e instanceof Error ? e.message.slice(0, 60) : "error"})`; out.errors++;
    }
    if (waits.length) { note += ` · ${waits.length} could not be saved yet, tried again in 15 minutes`; out.waiting += waits.length; }
    if (gaveUp) { note += ` · ${gaveUp} could not be saved and were given up`; out.errors++; console.error("[lead-pull]", row.owner_id, `${gaveUp} enquiries given up (not saved in 3 days, or more than ${MAX_WAIT} waiting)`); }
    const saved = await restAsService(`crm_integrations?owner_id=eq.${row.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      indiamart_seen: [...ids.slice(-(500 - waits.length)), ...waits.map((w) => WAIT + JSON.stringify(w))], indiamart_at: new Date().toISOString(), indiamart_note: note.slice(0, 200),
    }) }).catch(() => null);
    if (!saved?.ok) { out.errors++; console.error("[lead-pull]", row.owner_id, "the seen list could not be written"); }
  }
  // The answers to the Google Forms made from the app (gform-server.ts), in the same run.
  const forms = await pullAllForms().catch((e) => { console.error("[lead-pull] forms", (e as Error)?.message); return null; });
  if (forms?.failed) out.errors += forms.failed;
  return NextResponse.json({ ...out, forms });
});
