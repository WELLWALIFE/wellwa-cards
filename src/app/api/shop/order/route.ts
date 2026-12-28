// A website's order cart (components/site-adv/cart.tsx) also tells the shop's account about the order it sends on WhatsApp (owner,
// 23 Dec 2026: "ek super app" — until then nothing reached the server, so an order to a number that is not linked to Shubhora was
// in nobody's list). The order becomes a row in the shop's Customers (CRM) with the tag "order" and its total, and the owner gets a
// push. The whole order also stands as a line of its own in that customer's Activity: their row has room for 2,000 letters and the next
// words go on top of it, and the chat shows only WhatsApp messages once there are some.
// Public, like /api/leads/submit: same-origin, rate-limited, no payment, nothing about the customer beyond what they typed.
import { notify } from "@/lib/notify";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { mergeLeadId } from "@/lib/lead-in";
import { PAID_TAG } from "@/lib/shop-pay";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403 });
  if (rateLimited(clientKey(request, "shop-order"), 6, 10 * 60_000)) return Response.json({ ok: false }, { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) return Response.json({ ok: false }, { status: 413 });
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || b.website) return Response.json({ ok: true });   // honeypot
  const username = clean(b.username, 32).toLowerCase();
  const whole = String(b.text ?? "").trim().slice(0, 8000), text = whole.slice(0, 2000);
  const digits = String(b.phone ?? "").replace(/\D/g, "");
  const phone = digits.length >= 10 ? `+91${digits.slice(-10)}` : "";
  const total = Math.max(0, Math.min(1e9, Math.round(Number(b.total) || 0)));
  if (!username || !text) return Response.json({ ok: false }, { status: 400 });
  const admin = getAdminSupabase();
  if (!admin) return Response.json({ ok: false }, { status: 503 });
  const { data: card } = await admin.from("cards").select("id,owner_id,active").eq("username", username).maybeSingle();
  if (!card?.active) return Response.json({ ok: false }, { status: 404 });
  const name = clean(b.name, 100) || "Website order";
  const old = phone ? await mergeLeadId(card.owner_id, phone, text, { name, value_paise: total * 100, tag: "order", drop: PAID_TAG }) : null;   // this one is not paid, whatever the last one was
  const { data: rows, error } = old ? { data: [{ id: old }], error: null } : await admin.from("leads").insert({
    card_id: card.id, owner_id: card.owner_id, name, phone, email: "", message: text, source: "form", src: "website-order",
    tags: ["order"], value_paise: total * 100, address: clean(b.address, 300),
  }).select("id");
  if (error) return Response.json({ ok: false }, { status: 500 });
  if (rows?.[0]) await admin.from("lead_events").insert({ owner_id: card.owner_id, lead_id: rows[0].id, kind: "order", text: whole });
  await notify(card.owner_id, "new_lead", { title: `New order: ${name}${total ? ` · ₹${total.toLocaleString("en-IN")}` : ""}`, body: text.slice(0, 120), path: "/poster/crm?tag=order", channels: ["push"] }).catch(() => undefined);
  return Response.json({ ok: true });
}
