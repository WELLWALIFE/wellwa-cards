// WhatsApp Cloud API webhook — multi-tenant. One URL for every user:
// GET  → Meta verification (hub.verify_token: Shubhora's own app — Super Admin → Platform settings —, the server env, or an account's own)
// POST → routed by entry.changes[].value.metadata.phone_number_id → that owner's account; news about a whole account
//        (field account_update: taken off the API, switched off, back again) by its WhatsApp account id.
//        Signature (x-hub-signature-256): Shubhora's app secret for a number connected through our app, the account's own secret otherwise.
// Inbound messages → CRM log + menu bot / AI reply; statuses → delivery tracking (src/lib/wa-cloud.ts). Old chats and the phone's
// contact list (fields history, smb_app_state_sync) are never asked for and never read.
// Shubhora's OWN number (WA_ONBOARD_OWNER_ID) runs the website-making bot instead (src/lib/wa-onboard.ts).
import crypto from "node:crypto";
import { cloudAccountByPhoneId, cloudAccountByVerify, cloudAccountsByWaba, handleAccountUpdate, handleCloudValue, type CloudAccount } from "@/lib/wa-cloud";
import { handleOnboardValue, isOnboardAccount } from "@/lib/wa-onboard";
import { waApp } from "@/lib/wa-app";
import { PLATFORM_SECRET } from "@/lib/wa-api-calc";

export async function GET(request: Request) {
  const u = new URL(request.url);
  const tok = u.searchParams.get("hub.verify_token") ?? "";
  if (u.searchParams.get("hub.mode") === "subscribe" && tok) {
    const ok = (process.env.WHATSAPP_VERIFY_TOKEN && tok === process.env.WHATSAPP_VERIFY_TOKEN) || tok === (await waApp(true)).verifyToken || !!(await cloudAccountByVerify(tok));
    if (ok) return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

type Change = { field?: string; value?: Record<string, unknown> & { metadata?: { phone_number_id?: string }; waba_info?: { waba_id?: string } } };
const IGNORED = new Set(["history", "smb_app_state_sync"]);

export async function POST(request: Request) {
  const raw = await request.text();
  let body: { object?: string; entry?: { id?: string; changes?: Change[] }[] };
  try { body = JSON.parse(raw); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (body.object !== "whatsapp_business_account") return Response.json({ ok: true });
  const sig = request.headers.get("x-hub-signature-256") ?? "";
  const checked = new Map<string, boolean>();
  /** Signed by the app this account belongs to? An account without a secret (its own app, none given) is taken as before. */
  const signed = async (acc: CloudAccount): Promise<boolean> => {
    if (!acc.app_secret) return true;
    if (!checked.has(acc.owner_id)) {
      const secret = acc.app_secret === PLATFORM_SECRET ? (await waApp()).secret : acc.app_secret;
      const expected = `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
      checked.set(acc.owner_id, !!secret && sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
    }
    if (!checked.get(acc.owner_id)) console.warn("[wa-cloud] bad signature for", acc.owner_id);
    return checked.get(acc.owner_id)!;
  };
  const work: Promise<unknown>[] = [];
  for (const entry of body.entry ?? []) {
    for (const ch of entry.changes ?? []) {
      const v = ch.value;
      if (!v || IGNORED.has(ch.field ?? "")) continue;
      if (ch.field === "account_update") {
        const mine: CloudAccount[] = [];
        // Only a signed word may switch a number off: an account without a secret is left alone.
        for (const a of await cloudAccountsByWaba(String(v.waba_info?.waba_id || entry.id || ""))) if (a.app_secret && (await signed(a))) mine.push(a);
        if (mine.length) work.push(handleAccountUpdate(mine, v as Parameters<typeof handleAccountUpdate>[1]).catch((e) => console.error("[wa-cloud] account_update", e?.message ?? e)));
        continue;
      }
      const pnid = v.metadata?.phone_number_id;
      if (!pnid) continue;
      const acc = await cloudAccountByPhoneId(pnid);
      if (!acc || !(await signed(acc))) continue;
      const run = isOnboardAccount(acc)
        ? handleOnboardValue(acc, v as Parameters<typeof handleOnboardValue>[1])
        : handleCloudValue(acc, v as Parameters<typeof handleCloudValue>[1]);
      work.push(run.catch((e) => console.error("[wa-cloud]", e?.message ?? e)));
    }
  }
  await Promise.all(work);
  return Response.json({ ok: true }); // always 200 so Meta doesn't retry endlessly
}
