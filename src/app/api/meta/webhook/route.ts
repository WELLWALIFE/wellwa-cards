// Meta Page webhook — Facebook / Instagram Lead Ads forms → CRM (Part 6, 18 Dec 2026). The WhatsApp Cloud webhook stays at
// /api/whatsapp/webhook and is not touched by this.
// GET  → Meta's handshake: hub.verify_token must equal META_WEBHOOK_VERIFY_TOKEN (or, if that is not set, WHATSAPP_VERIFY_TOKEN).
// POST → x-hub-signature-256 must be the HMAC-SHA256 of the raw body with META_APP_SECRET (else 401); object "page", field "leadgen"
//        → answered 200 at once, the leads are fetched and put in the owner's CRM after the answer (lib/fb-leads-server.ts).
//        Before migration 0118 runs it still answers 200 and only logs.
import { after } from "next/server";
import { parseLeadgenWebhook, validSignature, verifyTokenOk } from "@/lib/fb-leads";
import { processLeadgens } from "@/lib/fb-leads-server";

export const maxDuration = 120;

export async function GET(request: Request) {
  const u = new URL(request.url);
  const tok = u.searchParams.get("hub.verify_token") ?? "";
  const want = process.env.META_WEBHOOK_VERIFY_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN || "";
  if (u.searchParams.get("hub.mode") === "subscribe" && verifyTokenOk(tok, [want])) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"), process.env.META_APP_SECRET ?? "")) {
    return Response.json({ ok: false }, { status: 401 });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return Response.json({ ok: true }); }
  const events = parseLeadgenWebhook(body);
  if (events.length) {
    after(async () => {
      try { console.log("[meta-leads]", events.length, JSON.stringify(await processLeadgens(events))); }
      catch (e) { console.error("[meta-leads]", (e as Error)?.message ?? e); }
    });
  }
  return Response.json({ ok: true }); // 200 fast, so Meta does not resend; each leadgen id is handled once (fb_leadgen_seen)
}
