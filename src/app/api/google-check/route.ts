// Google Health Check API (owner, 4 Nov 2026).
//   POST { step: "find", q, city }                 → up to 5 matching businesses (cheap: one Places text search)
//   POST { step: "noprofile", q, city, phone, name } → nothing found on Google: the visitor asks for a profile to be made (a lead)
//   POST { step: "send", placeId, phone, name? }   → signed in only (an executive who ran the check for a customer): the report goes
//                                                    to the customer — from the executive's linked WhatsApp when it is, else the page
//                                                    opens WhatsApp with the message ready. The customer becomes the executive's lead.
//   POST { step: "report", placeId, phone?, name? } → the full report. A visitor leaves a phone number (the lead); a signed-in
//                                                    account (every account is a partner) needs none and gets a bigger daily limit.
// Limits a day (raised by the owner, 18 Dec 2026 — the team ran out while testing): find 100 per IP; report 5 per IP (visitor) /
// 50 per IP (the "checking for a customer" tick) / 100 per ACCOUNT when signed in (by account, not IP: a sales team on one office
// Wi-Fi shared one limit). A report already made in the last 7 days costs nothing.
import { mergeLeadId } from "@/lib/lead-in";
import { clientIp, clientKey, rateLimited, requireUser, sameOrigin } from "@/lib/api-security";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { buildReport, cachedReport, findPlaces, placesConfigured, replaceReport, saveReport, withSiteSpeed } from "@/lib/google-check";
import { isShubhoraSellerCard } from "@/lib/shubhora-page";
import { bridge, ownerPlanExpiry } from "@/lib/crm-server";
import { notify } from "@/lib/notify";
import { SITE_URL } from "@/lib/site-url";
import { saveSiteLead } from "@/lib/site-leads";
import { CHECK_TASK, leadOfToken } from "@/lib/check-link";

const DAY = 86_400_000;
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403 });
  if (!placesConfigured()) return Response.json({ ok: false, error: "Google check is not set up yet." }, { status: 503 });
  let b: Record<string, unknown>;
  try { b = await request.json(); } catch { return Response.json({ ok: false, error: "Invalid request." }, { status: 400 }); }
  if (b.website) return Response.json({ ok: true });                                            // honeypot

  if (b.step === "find") {
    if (rateLimited(clientKey(request, "gcheck-find"), 100, DAY)) return Response.json({ ok: false, error: "Daily limit reached. Try again tomorrow." }, { status: 429 });
    const q = clean(b.q, 80); const city = clean(b.city, 60);
    if (q.length < 2) return Response.json({ ok: false, error: "Type the business name." }, { status: 400 });
    try {
      const places = await findPlaces(city ? `${q} ${city}` : q);
      return Response.json({ ok: true, places });
    } catch (e) { console.error("google-check find", e); return Response.json({ ok: false, error: "Google did not answer. Try again." }, { status: 502 }); }
  }

  // A lead's own link (?l=, lib/check-link.ts): who it is for, so the page asks no name or number. Only the first name goes back.
  if (b.step === "lead") {
    if (rateLimited(clientKey(request, "gcheck-lead"), 100, DAY)) return Response.json({ ok: false }, { status: 429 });
    const lead = await linkLead(b.l);
    if (!lead) return Response.json({ ok: false, error: "This link is not valid any more. You can still check your business below." }, { status: 404 });
    return Response.json({ ok: true, name: (lead.name || "").trim().split(/\s+/)[0] || "" });
  }

  // Not on Google at all (owner, 26 Nov 2026: a business with a website but no Google profile is not found by name, and those are
  // the ones who need it most): the visitor leaves a number and the profile is made for them. A lead like the report's, no report.
  if (b.step === "noprofile") {
    const me = await requireUser();
    // From a lead's own link: that lead, nothing to type; the agent hears of it (lib/check-link.ts).
    const viaLink = await linkLead(b.l);
    if (viaLink) {
      if (rateLimited(clientKey(request, "gcheck-noprofile"), 15, DAY)) return Response.json({ ok: false, error: "Daily limit reached. Try again tomorrow." }, { status: 429 });
      const biz = clean(b.q, 80), city = clean(b.city, 60);
      if (biz.length < 2) return Response.json({ ok: false, error: "Type the business name." }, { status: 400 });
      await onLinkCheck(viaLink, `🔎 Google check by the customer: "${biz}"${city ? ` (${city})` : ""} is NOT on Google. They need a Google Business Profile made — call them.`, `${viaLink.name || "Customer"}: "${biz}" Google पर नहीं है`, `Google profile बनानी है — अभी call करें · ${viaLink.phone}`, `np:${biz}`).catch((e) => console.error("google-check link np", e));
      const card = await cardUsername(viaLink.card_id);
      const partner = await partnerOf(card).catch(() => null);
      return Response.json({ ok: true, ...(partner ? { partner } : {}), ...(partner?.join ? { join: partner.join } : {}) });
    }
    const phone = clean(b.phone, 20).replace(/[^\d+]/g, "");
    if (phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "Enter your WhatsApp number." }, { status: 400 });
    if (rateLimited(clientKey(request, "gcheck-noprofile"), 15, DAY)) return Response.json({ ok: false, error: "Daily limit reached. Try again tomorrow." }, { status: 429 });
    const biz = clean(b.q, 80), city = clean(b.city, 60), name = clean(b.name, 100);
    if (name.length < 2) return Response.json({ ok: false, error: "Enter your name." }, { status: 400 });
    if (biz.length < 2) return Response.json({ ok: false, error: "Type the business name." }, { status: 400 });
    const by = clean(b.by, 60).toLowerCase();
    const card = await leadCard(by, me?.user.id).catch(() => null);
    const message = `Google check: "${biz}"${city ? ` (${city})` : ""} — not found on Google. Wants a Google Business Profile made.`;
    const admin = getAdminSupabase();
    let cardName = "";
    if (admin && card) { const { data: u } = await admin.from("cards").select("username").eq("id", card.id).maybeSingle(); cardName = u?.username ?? ""; }
    await saveSiteLead({ source: "google-check", name, phone, message, card: cardName }).catch(() => false);
    if (admin && card) {
      await addLead(admin, card, name, phone, message, biz);
      const digits = phone.replace(/\D/g, ""); const to = digits.length === 10 ? `91${digits}` : digits;
      await notify(card.owner_id, "new_lead", {
        title: `New lead: ${name} — no Google profile`.slice(0, 80), body: `${biz}${city ? `, ${city}` : ""} · ${phone}`.slice(0, 160),
        path: "/poster/leads", ref: `gcheck-np:${digits}:${biz}`.slice(0, 120),
        whatsappText: `🔎 *New lead from the Google check*\n${name} — ${phone}\n"${biz}"${city ? ` (${city})` : ""} is not on Google. They want a Google Business Profile.\n\nMessage them: https://wa.me/${to}`,
      }).catch(() => undefined);
    }
    const partner = await partnerOf(by).catch(() => null);
    const join = partner?.join ?? (me ? await usernameOf(me.user.id) : "");
    return Response.json({ ok: true, ...(partner ? { partner } : {}), ...(join ? { join } : {}) });
  }

  if (b.step === "report") {
    const placeId = clean(b.placeId, 300); if (!placeId) return Response.json({ ok: false, error: "Pick a business first." }, { status: 400 });
    const viaLink = await linkLead(b.l);
    const me = await requireUser();
    const phone = clean(b.phone, 20).replace(/[^\d+]/g, "");
    // Name and WhatsApp number from everyone, signed in or not (owner, 6 Dec 2026: "name and mobile no mandatory"). They are the one
    // running the check: the business owner (a lead in the CRM), or — `tester`, the "checking for a customer" tick — a Shubhora team
    // member, counted per number for Admin → Google checks ("how many checks did this boy run today"); the customer's own name and
    // number come at "Send to customer". A re-run from the report (what the business sells) carries `again`: not counted twice.
    const who = viaLink ? (viaLink.name || "Customer").slice(0, 100) : clean(b.name, 100);
    const tester = !viaLink && b.tester === true;
    if (!viaLink && who.length < 2) return Response.json({ ok: false, error: "Enter your name." }, { status: 400 });
    if (!viaLink && phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: tester ? "Enter your WhatsApp number." : "Enter your WhatsApp number to see the full report." }, { status: 400 });
    // A team member without an account (the tick) checks many businesses a day: 50; signed in: 100 (per account); anyone else: 5. A report already
    // made in the last 7 days costs nothing and still counts here.
    if (rateLimited(me ? `gcheck-user:${me.user.id}` : clientKey(request, tester ? "gcheck-tester" : "gcheck-public"), me ? 100 : tester ? 50 : 5, DAY)) return Response.json({ ok: false, error: "Daily limit reached. Try again tomorrow." }, { status: 429 });

    const query = clean(b.q, 120);
    const sells = clean(b.sells, 40);
    let report = await cachedReport(placeId); let fresh = false;
    // A kept report with no local list, and now the visitor says what they sell: made again with it.
    if (report && !report.local && sells) report = null;
    if (!report) {
      try { report = await buildReport(placeId, sells, false); fresh = true; }
      catch (e) { console.error("google-check report", e); return Response.json({ ok: false, error: "Could not build the report. Try again in a minute." }, { status: 502 }); }
    }
    await saveReport(report, { ip: clientIp(request), userId: me?.user.id, phone: (viaLink ? viaLink.phone : phone) || undefined, query, ...(b.again ? {} : { checker: { name: who, tester } }) }).catch(() => {});
    // The owner checking their own business: a lead in the CRM (signed in: quietly, nothing sent by itself). A tester is not a lead.
    // From a lead's own link: the report goes on THAT lead and its agent is told; no new lead.
    if (viaLink) { if (!b.again) await onLinkCheck(viaLink, [`🔎 Google check by the customer: ${report.place.name} — score ${report.score}/100`, report.place.address, ...report.fixes.slice(0, 5).map((f) => `• ${f.title}`)].join("\n"), `${viaLink.name || "Customer"} ने Google जाँच की: ${report.score}/100`, `${report.place.name} · ${report.fixes.length} कमियाँ — अभी call करें`, report.place.id).catch((e) => console.error("google-check link", e)); }
    else if (!b.again && !tester) await saveLead(phone, who, report, clean(b.by, 60).toLowerCase(), me?.user.id, me ? { tell: false, send: false } : {}).catch((e) => console.error("google-check lead", e));
    // Came from a partner's website: the report's "Fix my Google profile" button opens THAT partner's WhatsApp (their public number).
    const partner = await partnerOf(viaLink ? await cardUsername(viaLink.card_id) : clean(b.by, 60).toLowerCase()).catch(() => null);
    // Who the shop joins under from the report: the partner whose website sent it, else the signed-in partner checking it with the
    // shop owner beside them.
    const join = partner?.join ?? (me ? await usernameOf(me.user.id) : "");
    return Response.json({ ok: true, report, fresh, ...(partner ? { partner } : {}), ...(join ? { join } : {}), ...(me ? { staff: true } : {}) });
  }
  // "Send to customer" (owner, 6 Dec 2026: "executive checks the customer's business and sends him the whole report as a PDF, with a
  // link for the solution"). The customer is a lead: in the signed-in executive's own CRM, else (an executive without an account —
  // allowed, owner's call) the partner's whose website it was opened from, else the company's. Sent from the executive's own WhatsApp;
  // from a linked WhatsApp by itself only for a signed-in executive (never the company's number to a number typed by anyone).
  if (b.step === "send") {
    const me = await requireUser();
    const placeId = clean(b.placeId, 300); if (!placeId) return Response.json({ ok: false, error: "Pick a business first." }, { status: 400 });
    const phone = clean(b.phone, 20).replace(/[^\d+]/g, "");
    if (phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "Enter the customer's WhatsApp number." }, { status: 400 });
    if (rateLimited(clientKey(request, "gcheck-send"), 100, DAY)) return Response.json({ ok: false, error: "Daily limit reached. Try again tomorrow." }, { status: 429 });
    const report = await cachedReport(placeId);
    if (!report) return Response.json({ ok: false, error: "This report is too old. Check the business again." }, { status: 404 });
    const name = clean(b.name, 100);
    if (name.length < 2) return Response.json({ ok: false, error: "Enter the customer's name." }, { status: 400 });
    const admin = getAdminSupabase();
    const card = await (me ? leadCard("", me.user.id) : leadCard(clean(b.by, 60).toLowerCase())).catch(() => null);
    // Who sent it, in the lead itself: Admin → Google checks counts reports sent per team member from this line.
    const tn = clean(b.testerName, 100), tp = clean(b.testerPhone, 20).replace(/[^\d+]/g, "");
    const message = [`Google check sent to the customer: ${report.place.name} — score ${report.score}/100`, report.place.address, ...(tn || tp ? [`Sent by: ${tn || "—"} · ${tp || "—"}`] : []), ...report.fixes.map((f) => `• ${f.title}`)].join("\n");
    const out = admin ? await deliverLead(admin, card, phone, name, message, report, { tell: !me, send: !!me, ex: tn }).catch((e) => { console.error("google-check send", e); return null; }) : null;
    const digits = phone.replace(/\D/g, "");
    return Response.json({ ok: true, sent: !!out?.sent, text: out?.text ?? reportText(report, { name: "Shubhora" }), pdf: out?.pdf ?? pdfUrl(placeId, "", name, tn), to: digits.length === 10 ? `91${digits}` : digits });
  }
  // The website's speed, asked by the page right after it shows the report (it takes 20 to 40 seconds). Only for a report already
  // made and still waiting for it: nothing new is asked of Google Places, and nobody's number is needed again.
  if (b.step === "speed") {
    const placeId = clean(b.placeId, 300); if (!placeId) return Response.json({ ok: false }, { status: 400 });
    if (rateLimited(clientKey(request, "gcheck-speed"), 100, DAY)) return Response.json({ ok: false, error: "Daily limit reached." }, { status: 429 });
    const kept = await cachedReport(placeId);
    if (!kept) return Response.json({ ok: false }, { status: 404 });
    if (!kept.sitePending) return Response.json({ ok: true, report: kept });
    const report = await withSiteSpeed(kept);
    await replaceReport(report).catch(() => {});
    return Response.json({ ok: true, report });
  }
  return Response.json({ ok: false, error: "Unknown step." }, { status: 400 });
}

/** The lead in the CRM, with a follow-up two days later (owner, 26 Nov 2026: the check is there to bring businesses to Shubhora — a
 *  visitor who has not joined by then is called). A "call" task: the owner is reminded; nothing is sent to the customer by itself. */
async function addLead(admin: NonNullable<ReturnType<typeof getAdminSupabase>>, card: { id: string; owner_id: string }, name: string, phone: string, message: string, biz: string) {
  // A number that is already a lead keeps its one row: the check is written into it, and the follow-up points at it.
  const old = await mergeLeadId(card.owner_id, phone, message, { name });
  const { data } = old ? { data: { id: old } } : await admin.from("leads").insert({ card_id: card.id, owner_id: card.owner_id, name, phone, email: "", message, source: "form", src: "google-check" }).select("id").maybeSingle();
  if (!data?.id) return;
  // 11 am IST, two days on.
  const d = new Date(Date.now() + 5.5 * 3600_000 + 2 * 86_400_000); d.setUTCHours(11, 0, 0, 0);
  const due = new Date(d.getTime() - 5.5 * 3600_000).toISOString();
  await admin.from("crm_tasks").insert({ owner_id: card.owner_id, lead_id: data.id, kind: "call", source: "auto", due_at: due,
    title: `Google check follow-up: ${biz}`.slice(0, 120),
    text: `Checked "${biz}" on the free Google check 2 days ago. Call: has he joined? Offer to fix the Google profile with the Growth plan.`.slice(0, 1000) });
  await admin.from("leads").update({ next_follow_up: due }).eq("id", data.id);
}

async function usernameOf(userId: string): Promise<string> {
  const admin = getAdminSupabase(); if (!admin) return "";
  const { data } = await admin.from("profiles").select("username").eq("id", userId).maybeSingle();
  return (data?.username as string | undefined) ?? "";
}

/** A Shubhora partner's name and WhatsApp number as their own card shows them; null for any other card. `join`: the partner's own
 *  account username — the sponsor on the sign-up link, so a shop that joins from the report sits under that partner. */
async function partnerOf(by: string): Promise<{ name: string; wa: string; card: string; join?: string } | null> {
  const admin = getAdminSupabase();
  if (!admin || !/^[a-z0-9_.-]{2,60}$/.test(by)) return null;
  const { data } = await admin.from("cards").select("data").eq("username", by).maybeSingle();
  const d = (data?.data ?? {}) as { company?: string; name?: string; jobTitle?: string; tagline?: string; links?: { type?: string; value?: string }[] };
  if (!data || !isShubhoraSellerCard(d)) return null;
  const wa = ((d.links ?? []).find((l) => l.type === "whatsapp")?.value ?? "").replace(/\D/g, "");
  if (wa.length < 10) return null;
  const { data: u } = await admin.rpc("card_owner_username", { p_card: by });
  const join = Array.isArray(u) ? (u[0] as { username?: string } | undefined)?.username : undefined;
  return { name: (d.name || d.company || "").trim(), wa: wa.length === 10 ? `91${wa}` : wa, card: by, ...(join ? { join } : {}) };
}

/** The report as one WhatsApp message (owner, 27 Nov 2026: "proper report jaana chahiye … Shubhora ka naam, website bhi … ek tarah
 *  se ad ke roop mein, ki dekh ke motivate ho ki Shubhora se ya us bande se contact karna chahiye"). The number it reaches is often
 *  not the person who ran the check, so it says who it is from, what was found (in plain Hindi), what to fix first, and whom to
 *  contact — the partner who sent it, and Shubhora. Kept short enough to read whole on a phone. */
type ReportArg = { place: { name: string; id?: string }; city: string; score: number; fixes: { title: string; why: string; hi?: string }[]; issues?: unknown[]; local?: { rank: number | null; total: number; ahead: unknown[] }; profile?: { ok: boolean }[] };
type Sender = { name: string; wa?: string; join?: string; pdf?: string };
/** The report as a PDF (app/api/google-check/pdf), signed by the partner card when there is one. */
/** `forName`: the customer it was prepared for; `ex`: the team member who sent it (printed "by …" when no partner card signs it). */
const pdfUrl = (placeId: string, card: string, forName = "", ex = "") => `${SITE_URL}/api/google-check/pdf?p=${encodeURIComponent(placeId)}${card ? `&by=${encodeURIComponent(card)}` : ""}${forName ? `&for=${encodeURIComponent(forName)}` : ""}${ex ? `&ex=${encodeURIComponent(ex)}` : ""}`;
function reportText(r: ReportArg, from: Sender): string {
  const nums = ["1️⃣", "2️⃣", "3️⃣"];
  const fixes = r.fixes.slice(0, 3).map((f, i) => `${nums[i]} ${(f.hi || f.title).replace(/\s+-\s+/g, " — ").trim()}`).join("\n");
  const pct = r.profile?.length ? Math.round((r.profile.filter((x) => x.ok).length / r.profile.length) * 100) : null;
  const n = r.issues?.length ?? r.fixes.length;
  const ahead = r.local?.ahead.length ?? 0;
  const site = SITE_URL.replace(/^https?:\/\//, "");
  const wa = (from.wa ?? "").replace(/\D/g, "");
  return [
    `🔎 *आपकी Google रिपोर्ट — ${r.place.name}*${r.city ? ` (${r.city})` : ""}\n`,
    `📊 Google Score: *${r.score}/100*`,
    ahead ? `🏆 आपके इलाके में *${ahead}${r.local?.rank === null ? "+" : ""} business* Google पर आपसे ऊपर दिखते हैं` : "",
    `📝 ${pct !== null ? `Profile *${pct}%* पूरी · ` : ""}*${n} कमियाँ* मिलीं`,
    fixes ? `\n*सबसे पहले ये ठीक करें:*\n${fixes}` : "",
    `\n✅ ये सब ठीक करवाना है? *Shubhora* आपकी Google profile, website और WhatsApp AI एक साथ संभालता है।`,
    from.pdf ? `📄 पूरी रिपोर्ट (PDF): ${from.pdf}` : `👉 पूरी रिपोर्ट: ${SITE_URL}/google-check`,
    from.join ? `🚀 ठीक करवाना है? यहाँ से शुरू करें: ${SITE_URL}/join/${from.join}${r.place.id ? `?gc=${encodeURIComponent(r.place.id)}` : ""}` : "",
    wa ? `📞 बात करें: ${from.name || "हमसे"} — https://wa.me/${wa}` : "",
    `\n— *Shubhora* · Your AI Business Assistant · ${site}`,
  ].filter((l) => l !== "").join("\n").replace(/\n{3,}/g, "\n\n");
}

/** The visitor's number goes to the company's own leads (same as the contact form), with the score in the message. */
async function saveLead(phone: string, name: string, r: ReportArg & { place: { name: string; address: string } }, by = "", signedIn?: string, how: Deliver = {}) {
  const admin = getAdminSupabase();
  if (!admin) return;
  const card = await leadCard(by, signedIn);
  const message = [`Google check: ${r.place.name} — score ${r.score}/100`, r.place.address, ...r.fixes.map((f) => `• ${f.title}`)].join("\n");
  return deliverLead(admin, card, phone, name, message, r, how);
}

/** Whose lead a visitor is: the partner whose website sent them, else the signed-in account, else the company's own card. */
async function leadCard(by: string, signedIn?: string): Promise<{ id: string; owner_id: string } | null> {
  const admin = getAdminSupabase();
  if (!admin) return null;
  // Opened from a Shubhora partner's website (?by=<their card>): the visitor is that partner's lead (owner, 25 Nov 2026). Only a real
  // partner card counts — any other name, or none, and the lead goes to the company's own card as before.
  let card: { id: string; owner_id: string } | null = null;
  if (/^[a-z0-9_.-]{2,60}$/.test(by)) {
    const { data } = await admin.from("cards").select("id,owner_id,data").eq("username", by).maybeSingle();
    const d = (data?.data ?? {}) as { company?: string; name?: string; jobTitle?: string; tagline?: string };
    if (data && isShubhoraSellerCard(d)) card = { id: data.id, owner_id: data.owner_id };
  }
  // Signed in, not sent by a partner: the lead is the signed-in account's own (their customer), on their newest card.
  if (!card && signedIn) {
    const { data } = await admin.from("cards").select("id,owner_id").eq("owner_id", signedIn).order("created_at", { ascending: false }).limit(1).maybeSingle();
    card = data ?? null;
  }
  if (!card) {
    const username = (process.env.SITE_LEAD_CARD ?? "").trim().toLowerCase();
    if (username) { const { data } = await admin.from("cards").select("id,owner_id").eq("username", username).maybeSingle(); card = data ?? null; }
  }
  return card;
}

/** What to do with a lead (all default yes): `lead` add it to the CRM, `send` send the report from the owner's linked WhatsApp, `tell`
 *  alert the owner (no alert when the owner sent it themself from the page). */
type Deliver = { lead?: boolean; send?: boolean; tell?: boolean; ex?: string };
/** Returns what was sent: `sent` when it went from the owner's linked WhatsApp, and the message and PDF link for the page to open
 *  WhatsApp with. */
async function deliverLead(admin: NonNullable<ReturnType<typeof getAdminSupabase>>, card: { id: string; owner_id: string } | null, phone: string, name: string, message: string, r: ReportArg, how: Deliver = {}): Promise<{ sent: boolean; text: string; pdf: string } | null> {
  const { lead = true, send = true, tell = true } = how;
  // Always kept for Admin → Leads, with the card it also went to.
  let cardName = "";
  if (card) { const { data: u } = await admin.from("cards").select("username").eq("id", card.id).maybeSingle(); cardName = u?.username ?? ""; }
  await saveSiteLead({ source: "google-check", name, phone, message, card: cardName });
  if (!card) return null;
  if (lead) await addLead(admin, card, name, phone, message, r.place.name);

  // The page says "we send the full report there too": it goes from the lead owner's own WhatsApp when it is linked (the same
  // bridge as booking reminders). Not linked: the owner gets the report with the customer's number, to forward in one tap.
  const { data: c } = await admin.from("cards").select("data").eq("id", card.id).maybeSingle();
  const cd = (c?.data ?? {}) as { company?: string; name?: string; jobTitle?: string; tagline?: string; links?: { type?: string; value?: string }[] };
  // Who it is from, and whom to contact: the card's own name and WhatsApp; a Shubhora partner's card also gets their sign-up link.
  const waRaw = ((cd.links ?? []).find((l) => l.type === "whatsapp")?.value ?? "").replace(/\D/g, "");
  const partner = isShubhoraSellerCard(cd);
  const join = partner ? await usernameOf(card.owner_id).catch(() => "") : "";
  const pdf = r.place.id ? pdfUrl(r.place.id, partner ? cardName : "", name, how.ex ?? "") : "";
  const sender: Sender = { name: (cd.name || cd.company || "Shubhora").trim(), wa: waRaw.length === 10 ? `91${waRaw}` : waRaw, join, pdf };
  const text = reportText(r, sender);
  const digits = phone.replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  let sent = false;
  const expiry = await ownerPlanExpiry(card.owner_id).catch(() => null);
  if (expiry && send) {
    // The report picture first (as a photo, not a link — it is the part people understand at a glance), then the message.
    if (r.place.id) {
      const pic = `${SITE_URL}/api/google-check/card?p=${encodeURIComponent(r.place.id)}${partner && cardName ? `&by=${encodeURIComponent(cardName)}` : ""}`;
      await bridge(card.owner_id, expiry, "send", { to, imageUrl: pic, text: `🔎 Google report — ${r.place.name}` }).catch(() => null);
    }
    sent = (await bridge(card.owner_id, expiry, "send", { to, text })).ok;
  }
  if (tell) await notify(card.owner_id, "new_lead", {
    title: `New lead: ${name}`.slice(0, 80),
    body: `Google check ${r.score}/100 · ${phone}${sent ? " · report sent on WhatsApp" : ""}`.slice(0, 160),
    path: "/poster/leads", ref: `gcheck:${digits}:${r.place.name}`.slice(0, 120),
    whatsappText: sent ? undefined : `🔎 *New lead from the Google check*\n${name} — ${phone}\nScore ${r.score}/100\n\nSend them the report in one tap:\nhttps://wa.me/${to}?text=${encodeURIComponent(text)}`,
  }).catch(() => undefined);
  return { sent, text, pdf };
}

/* ---------------- a lead's own link (?l=, lib/check-link.ts) ---------------- */
type LinkLead = { id: string; owner_id: string; card_id: string | null; name: string; phone: string; assigned_to: string | null };
/** The lead a signed link is for, or null. */
async function linkLead(token: unknown): Promise<LinkLead | null> {
  const id = typeof token === "string" ? leadOfToken(token) : null;
  const admin = getAdminSupabase();
  if (!id || !admin) return null;
  const { data } = await admin.from("leads").select("id,owner_id,card_id,name,phone,assigned_to").eq("id", id).maybeSingle();
  return (data as LinkLead | null) ?? null;
}
async function cardUsername(cardId: string | null): Promise<string> {
  const admin = getAdminSupabase();
  if (!admin || !cardId) return "";
  const { data } = await admin.from("cards").select("username").eq("id", cardId).maybeSingle();
  return (data?.username as string | undefined) ?? "";
}
/** The customer ran the check from their link: the result goes on the lead (its timeline), the "call if not checked" task is closed,
 *  and the agent the lead is assigned to (else the owner) is told at once — so they can call while the report is in front of them. */
async function onLinkCheck(lead: LinkLead, note: string, title: string, body: string, key: string) {
  const admin = getAdminSupabase();
  if (!admin) return;
  await admin.from("lead_events").insert({ owner_id: lead.owner_id, lead_id: lead.id, kind: "note", text: note.slice(0, 500) });
  await admin.from("crm_tasks").update({ done_at: new Date().toISOString(), outcome: "checked" }).eq("lead_id", lead.id).eq("title", CHECK_TASK).is("done_at", null);
  const digits = lead.phone.replace(/\D/g, "");
  await notify(lead.assigned_to || lead.owner_id, "new_lead", {
    title: title.slice(0, 80), body: body.slice(0, 160), path: `/poster/crm?lead=${lead.id}`, ref: `gcheck-l:${lead.id}:${key}`.slice(0, 120),
    whatsappText: `🔎 *${title}*\n${body}\n\n${note}\n\nCall: tel:+${digits} · WhatsApp: https://wa.me/${digits}`,
  }).catch(() => undefined);
}
