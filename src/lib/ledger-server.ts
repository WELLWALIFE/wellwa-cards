import "server-only";
// The customer's account statement as a PDF (lib/ledger-pdf.ts), and the one tap that sends it on WhatsApp as a file: through the shop's
// official number (Cloud API) when it has one, else the linked WhatsApp (bridge /send with documentUrl); when neither can send, a wa.me
// link with the file's address comes back. The file is kept in the public `media` bucket (as the CRM's quotation PDFs are), under a name
// nobody can guess.
import { randomBytes } from "node:crypto";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { browserAvailable, htmlToPdf } from "@/lib/render-page";
import { bridge, ownerPlanExpiry, type Scope } from "@/lib/crm-server";
import { cloudAccount, sendCloud } from "@/lib/wa-cloud";
import { wayFor } from "@/lib/wa-way";
import { istDay } from "@/lib/jewellery-server";
import { ledgerOf, type Ledger } from "@/lib/ledger";
import { advanceLeft } from "@/lib/papers";
import { openAdvances } from "@/lib/papers-server";
import { customerBills, shopOf } from "@/lib/mobile-server";
import type { MsSetup } from "@/lib/mobile";
import { ledgerHtml, statementCaption, statementFileName } from "@/lib/ledger-pdf";

export async function ledgerFor(ownerId: string, phone: string): Promise<{ name: string; ledger: Ledger }> {
  const [bills, adv] = await Promise.all([customerBills(ownerId, phone), openAdvances(ownerId, phone)]);
  const name = bills.find((b) => b.customer_name)?.customer_name ?? adv.find((p) => p.party_name)?.party_name ?? "";
  return { name, ledger: ledgerOf(bills, adv.map((p) => ({ code: p.code, at: p.created_at, paise: advanceLeft(p), mode: p.meta.mode ?? "cash" }))) };
}
/** The statement as a PDF. null = no browser on this box (local dev without CHROME_PATH), or the render failed. */
export async function statementPdf(ownerId: string, setup: MsSetup, phone: string, hi = false): Promise<{ pdf: Buffer; name: string; caption: string } | null> {
  if (!browserAvailable()) return null;
  const { name, ledger } = await ledgerFor(ownerId, phone), shop = await shopOf(ownerId, setup), today = istDay();
  const pdf = await htmlToPdf(ledgerHtml(ledger, { name, phone }, { name: shop, address: setup.address, phone: setup.phone, gstin: setup.gstOn ? setup.gstin : "" }, today, hi));
  return pdf ? { pdf, name: statementFileName(phone, today), caption: statementCaption(ledger, { name, phone }, shop, hi) } : null;
}
/** Sends the statement to the customer as a file. `sent` false with a `link`: the shop's WhatsApp cannot send; the link opens WhatsApp with
 *  the caption and the file's address, for the shop to send by hand. `url` "" = the PDF could not be made or kept. */
export async function sendStatement(scope: Scope, setup: MsSetup, phone: string, hi = true): Promise<{ sent: boolean; url: string; link: string; error?: string }> {
  const made = await statementPdf(scope.ownerId, setup, phone, hi);
  if (!made) return { sent: false, url: "", link: "", error: "The PDF could not be made just now. Print the statement instead, or try again later." };
  const key = `statements/${scope.ownerId}/${phone.replace(/\D/g, "").slice(-10)}-${randomBytes(12).toString("hex")}.pdf`;
  const up = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, { method: "POST", headers: { ...serviceHeaders(), "Content-Type": "application/pdf", "x-upsert": "true" }, body: new Uint8Array(made.pdf) }).catch(() => null);
  if (!up?.ok) return { sent: false, url: "", link: "", error: "The PDF could not be kept just now. Please try again." };
  const url = `${SUPA_URL}/storage/v1/object/public/media/${key}`;
  const link = `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(`${made.caption}\n${url}`)}`;
  try {
    const cloud = await cloudAccount(scope.ownerId);
    if (cloud?.enabled && (await wayFor(scope.ownerId, phone, true)) === "cloud") { await sendCloud(cloud, phone, { documentUrl: url, fileName: made.name, caption: made.caption }); return { sent: true, url, link }; }
  } catch { /* the linked WhatsApp next */ }
  const exp = await ownerPlanExpiry(scope.ownerId);
  if (!exp) return { sent: false, url, link, error: "The shop's WhatsApp is not linked — send it with the button." };
  const r = await bridge(scope.ownerId, exp, "send", { to: phone, text: made.caption, documentUrl: url, fileName: made.name, asOwner: true, sentBy: scope.role === "owner" ? undefined : scope.userId });
  return r.ok ? { sent: true, url, link } : { sent: false, url, link, error: "The shop's WhatsApp is not linked — send it with the button." };
}
