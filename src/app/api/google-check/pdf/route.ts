// The Google report as a PDF to download (owner, 6 Dec 2026). GET ?p=<Google place id>[&by=<partner card>] → application/pdf.
// Like the report picture (../card): drawn from the report already kept in google_checks — it never calls Google, so it costs
// nothing but a print. 10 new PDFs an hour per visitor; the same report is served again from memory.
import { createHash } from "node:crypto";
import { clientKey, rateLimited } from "@/lib/api-security";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { isShubhoraSellerCard } from "@/lib/shubhora-page";
import { SUPPORT_WHATSAPP } from "@/lib/site-brand";
import { SITE_URL } from "@/lib/site-url";
import { browserAvailable, htmlToPdf } from "@/lib/render-page";
import { reportPdfHtml, type PdfSender } from "@/lib/google-check/pdf";
import type { Report } from "@/lib/google-check";

export const maxDuration = 60;

const made = new Map<string, Buffer>();
const MAX_MADE = 30;
const fileName = (s: string) => s.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "business";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const placeId = (q.get("p") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 300);
  const admin = getAdminSupabase();
  if (!placeId || !admin) return new Response("Not found", { status: 404 });
  const { data } = await admin.from("google_checks").select("report,created_at").eq("place_id", placeId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const r = data?.report as Report | undefined;
  if (!r) return new Response("No report yet", { status: 404 });

  // The partner who sent the visitor is the contact on the PDF (a real Shubhora partner card with a WhatsApp number only).
  let from: PdfSender | null = null;
  const who = (q.get("by") ?? "").toLowerCase();
  if (/^[a-z0-9_.-]{2,60}$/.test(who)) {
    const { data: c } = await admin.from("cards").select("data").eq("username", who).maybeSingle();
    const d = (c?.data ?? {}) as { company?: string; name?: string; jobTitle?: string; tagline?: string; links?: { type?: string; value?: string }[] };
    const wa = ((d.links ?? []).find((l) => l.type === "whatsapp")?.value ?? "").replace(/\D/g, "");
    if (c && isShubhoraSellerCard(d) && wa.length >= 10) {
      const { data: u } = await admin.rpc("card_owner_username", { p_card: who });
      const join = Array.isArray(u) ? (u[0] as { username?: string } | undefined)?.username : undefined;
      from = { name: (d.name || d.company || "").trim(), wa: wa.length === 10 ? `91${wa}` : wa, ...(join ? { join } : {}) };
    }
  }

  const date = new Date((data?.created_at as string | undefined) ?? Date.now());
  const html = reportPdfHtml(r, { site: SITE_URL, date, from, supportWa: SUPPORT_WHATSAPP });
  const key = createHash("sha1").update(html).digest("hex");
  const send = (pdf: Buffer) => new Response(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="Google-report-${fileName(r.place.name)}.pdf"`, "cache-control": "private, no-store" },
  });
  const hit = made.get(key);
  if (hit) return send(hit);
  if (rateLimited(clientKey(request, "gcheck-pdf"), 10, 60 * 60_000)) return new Response("Hourly limit reached. Please try later.", { status: 429 });
  if (!browserAvailable()) return new Response("PDF maker not available here.", { status: 503 });
  const pdf = await htmlToPdf(html, { format: "A4" });
  if (!pdf) return new Response("Could not make the PDF. Please try again.", { status: 502 });
  if (made.size >= MAX_MADE) made.delete(made.keys().next().value as string);
  made.set(key, pdf);
  return send(pdf);
}
