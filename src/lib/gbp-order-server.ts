import "server-only";
// "Make my Google Profile", server side (src/lib/gbp-order.ts has the shape): the details taken from the owner's card, the order's
// state, and the lead Super Admin gets once it is paid.
import { restAsService } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { saveSiteLead } from "@/lib/site-leads";
import { rupeesOf, type PaymentRequest } from "@/lib/payments";
import { SITE_URL } from "@/lib/social-server";
import { GBP_MARK, addressOfNote, gmailOfNote, isGbpRequest } from "@/lib/gbp-order";

export type GbpPrefill = { business: string; owner: string; category: string; city: string; phone: string; whatsapp: string; email: string; map: string; about: string; card: string; cardUrl: string; photos: number };

/** What the profile will be made from: the owner's card. Empty strings where the card has nothing. */
export async function gbpPrefill(uid: string): Promise<GbpPrefill | null> {
  const row = await myCard(uid).catch(() => null);
  if (!row) return null;
  const c = row.data;
  const link = (t: string) => (c.links ?? []).find((l) => l.type === t)?.value?.trim() ?? "";
  const photos = [c.avatarUrl, c.coverUrl].filter(Boolean).length
    + (c.pages ?? []).reduce((n, p) => n + (p.blocks ?? []).reduce((m, b) => m + (b.kind === "gallery" ? (b.images ?? []).length : 0), 0), 0);
  return {
    business: (c.company || c.name || "").trim(), owner: (c.name || "").trim(), category: (c.seo?.category || c.jobTitle || "").trim(), city: (c.seo?.city || "").trim(),
    phone: link("phone"), whatsapp: link("whatsapp"), email: link("email"), map: link("location"), about: (c.about || c.tagline || "").trim().slice(0, 300),
    card: row.username, cardUrl: `${SITE_URL}/c/${row.username}`, photos,
  };
}

/** The account's Google-profile orders: the newest paid one and the open one (waiting for its payment). */
export async function gbpOrders(uid: string): Promise<{ paid: PaymentRequest | null; open: PaymentRequest | null }> {
  const rows = (await restAsService<PaymentRequest[]>(`payment_requests?owner_id=eq.${uid}&kind=eq.custom&note=like.${encodeURIComponent(`${GBP_MARK}*`)}&order=created_at.desc&limit=20&select=*`)).data;
  const mine = (Array.isArray(rows) ? rows : []).filter(isGbpRequest);
  return { paid: mine.find((r) => r.status === "paid") ?? null, open: mine.find((r) => r.status === "open" && (!r.expires_at || Date.parse(r.expires_at) > Date.now())) ?? null };
}

/** Paid: the order goes to Super Admin → Leads (and every Super Admin is told), with everything the team needs to make it. */
export async function gbpOrderPaid(req: PaymentRequest, p: { paymentId: string; amount: number }): Promise<void> {
  const f = await gbpPrefill(req.owner_id).catch(() => null);
  const gmail = gmailOfNote(req.note);
  const address = addressOfNote(req.note);
  const lines = [
    `PAID ${rupeesOf(p.amount)} — make a Google Business Profile (payment ${p.paymentId})`,
    `Owner's Gmail (make it on this, add Shubhora as Manager): ${gmail || "—"}`,
    f ? `Business: ${f.business || "—"}${f.owner && f.owner !== f.business ? ` · owner ${f.owner}` : ""}` : "No card yet — call the owner for the details.",
    f?.category ? `Category: ${f.category}` : "",
    f?.city || address ? `Address / city: ${[address, f?.city].filter(Boolean).join(" · ")}` : "",
    f?.map ? `Map: ${f.map}` : "",
    f?.phone || f?.whatsapp ? `Phone: ${[f?.phone, f?.whatsapp].filter(Boolean).join(" / ")}` : "",
    f?.about ? `About: ${f.about}` : "",
    f ? `Website for the profile: ${f.cardUrl} · photos on the card: ${f.photos}` : "",
    "The owner does Google's verification (video / code) themself — guide them on a call.",
  ].filter(Boolean);
  await saveSiteLead({ source: "gbp-order", name: f?.business || f?.owner || gmail || "Google profile order", phone: f?.phone || f?.whatsapp || "", email: gmail, message: lines.join("\n"), card: f?.card ?? "" });
}
