// GET ?profile=<id>[&date=YYYY-MM-DD][&force=1] → this profile's poster for the day.
// Renders lazily (shared base art + personal layer), records the poster row,
// enforces the free-plan weekly quota.
import path from "node:path";
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { userFromRequest, ownProfile, posterQuota, istDate, posterEngine, restAsService, OUT_URL, dayPlan, cardLinkFor, joinLinkFor, posterVersion, posterWords, dayWhy, remakeToken } from "@/lib/poster-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const profileId = q.get("profile") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") ?? "") ? q.get("date")! : istDate();
  const profile = await ownProfile(me.token, profileId);
  if (!profile) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  // Already made today? No quota hit, just return it.
  const existing = await restAsService<{ id: string; url: string; title: string; occasion_slug: string; shares: number; style: string; video_url: string; caption: string | null }[]>(
    `posters?profile_id=eq.${profile.id}&for_date=eq.${date}&select=id,url,title,occasion_slug,shares,style,video_url,caption`,
  );
  const quota = await posterQuota(me.token, me.id, { posters: true });
  // Owner, 17 Dec 2026: "free user ka koi poster nahi banana chahiye … free ke liye hum credit use na karein — poster par click par
  // subscription ke liye bole". A free account gets NO poster, not even the marked sample (each drawing costs us an AI picture);
  // the screens show a "take a plan" box instead. The sample code below stays for a later change of mind, but never runs.
  if (quota.plan === "free") return NextResponse.json({ error: "plan", quota, message: "Daily posters are part of the Standard plan. Take a plan to get a fresh poster every day." }, { status: 402 });
  // The month plan's "see it first" (1 Nov 2026): a free account may SEE the first three planned posters of its plan — drawn
  // with the Shubhora mark, never saved as a poster, never posted. Paid plans see every day.
  const sample = q.get("sample") === "1" && q.get("preview") === "1" && quota.plan === "free";
  if (sample) {
    // Which days first (a refused day costs nothing); the daily limit counts only real drawings, further below.
    const first = (await restAsService<{ for_date: string }[]>(`poster_calendar?profile_id=eq.${profile.id}&for_date=gte.${istDate()}&kind=neq.skip&order=for_date&limit=3&select=for_date`)).data ?? [];
    // No plan yet (the first posters right after the set-up): today and the next two days.
    const allowed = first.length ? first.map((r) => r.for_date) : [istDate(), istDate(1), istDate(2)];
    if (!allowed.includes(date)) return NextResponse.json({ error: "plan", quota, message: "The free plan shows the first three posts of your plan. The Standard plan shows every day." }, { status: 402 });
  }
  if (quota.plan === "free" && !sample) return NextResponse.json({ error: "plan", quota, message: "Daily posters are part of the Standard plan. Your digital V-Card stays as it is — upgrade to get a fresh poster and status video every day." }, { status: 402 });
  // The owner's V-Card: its link goes on the poster and with every share; on Sundays the poster IS the card.
  const link = await cardLinkFor(me.id, (profile as unknown as { card_facts?: { primaryCardId?: string } | null }).card_facts?.primaryCardId);
  const card_url = link?.url ?? "";
  const force = q.get("force") === "1";
  // The step-by-step editor (11 Dec 2026), through /api/poster/remake only (which charges the credit first):
  // cand=1 draws a CANDIDATE beside the day's poster with the editor's words / photo / design / note — nothing saved, the
  // day's poster changes only when the owner keeps it. keep=1 redraws the day's poster keeping its AI picture (name / phone /
  // language changed: only our strip changes, no AI call, free).
  const cand = q.get("cand") === "1" && request.headers.get("x-remake") === remakeToken();
  const keepPic = q.get("keep") === "1";
  let candOv: Record<string, unknown> = {};
  try { const o = JSON.parse(q.get("ov") || "{}"); if (o && typeof o === "object") candOv = o as Record<string, unknown>; } catch { /* none */ }
  const candDesign = cand && ["signature", "signature-classic", "signature-ai"].includes(q.get("design") ?? "") ? q.get("design")! : "";
  const candNote = cand ? String(q.get("note") ?? "").replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const preview = q.get("preview") === "1"; // calendar "next 7 days": render only, no quota, no posters row (paid plans)
  if (preview && quota.plan === "free" && !sample) return NextResponse.json({ error: "plan", message: "Preview of upcoming posters is part of the Personal / Business plan." }, { status: 402 });
  // style: ?style= (chip tap) beats the profile's saved style; a different style re-renders without spending quota
  const STYLE_KEYS = ["signature", "signature-classic", "signature-ai", "classic", "bold", "clean", "festive", "minimal", "traditional"];
  const eng0 = await posterEngine();
  const plan = await dayPlan(me.id, profile.id, date);
  const styleParam = STYLE_KEYS.includes(q.get("style") ?? "") ? q.get("style")! : "";
  let style = styleParam || eng0.effectiveStyle(profile as unknown as Record<string, unknown>, date, plan.cal?.overrides?.style);
  // Signature is the default of paid profiles: report the look the engine will draw, so the chips and the posters row
  // say "signature" rather than the profile's old style key (a tapped chip is taken as it is).
  if (!styleParam) style = eng0.storedStyle(profile as unknown as Record<string, unknown>, style, quota.plan !== "free" || sample);
  const cur = existing.data?.[0];
  const restyle = !!cur && !eng0.sameStyle(cur, style);
  // a made AI poster is final (11 Dec 2026): a new AI picture for it goes through /api/poster/remake (1 credit), never ?force=1
  const forceOk = force && !(existing.data?.[0] && style === "signature-ai");
  // the day's own edits, all of them, so the editor opens with what is set (words, offer, colour, photo)
  const ov0 = (plan.cal?.overrides ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const overrides = { title: str(ov0.title), sub: str(ov0.sub), custom: str(ov0.custom), accent: str(ov0.accent), photo: str(ov0.photo) };
  const asItIs = async () => NextResponse.json({ poster: { ...cur!, v: await posterVersion(cur!.url) }, date, theme: eng0.themeFor(date), quota, style, overrides, words: await posterWords(cur!.url), why: await dayWhy(profile.id, date), card_url });
  // The Colourful stand-in drawn while the AI was down (owner, 25 Dec 2026): a good AI poster of the same day and words takes its
  // place free; else the AI is asked again, at most every half hour. The stand-in stays until an AI poster is really there.
  const curFile = cur?.url ? path.join(eng0.OUT_DIR, path.basename(String(cur.url).split("?")[0])) : "";
  let retry = false;
  if (cur && !forceOk && !restyle && !preview && !cand && !keepPic) {
    if (style === "signature-ai" && eng0.isStandIn(curFile)) {
      const ready = eng0.readyAiFor(curFile, profile.id, date);
      if (ready) {
        const w = await restAsService(`posters?id=eq.${cur.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ url: OUT_URL(ready), style, video_url: "" }) });
        if (w.ok) { cur.url = OUT_URL(ready); cur.style = style; cur.video_url = ""; }
      } else retry = plan.cal?.kind !== "skip" && eng0.claimAiRetry(curFile, date, { today: istDate() });
    }
    if (!retry) return asItIs();
  }
  if (!preview && !existing.data?.[0] && quota.limit !== null && quota.used >= quota.limit) {
    return NextResponse.json({ error: "quota", quota, message: "Today's free poster is made. The Standard plan removes the branding and adds tomorrow's preview and the AI voice." }, { status: 402 });
  }

  const eng = await posterEngine();
  let file: string;
  try {
    const cal = plan.cal;
    if (cal?.kind === "skip") return NextResponse.json({ error: "skipped", message: "Today is marked 'skip' in the calendar.", date, theme: eng.themeFor(date), quota }, { status: 409 });
    // The day's kind: the calendar's choice wins; otherwise festival days are festivals and business days rotate
    // product / benefit / greeting / offer (see rosterKind) — real stock photos for the trade, not the same art every day.
    const theme0 = eng.themeFor(date);
    const allProducts = (await restAsService<Record<string, unknown>[]>(`poster_products?user_id=eq.${me.id}&brand_id=is.null&active=eq.true&order=sort,created_at&select=*`)).data ?? [];
    // A product with no photo makes a poster with an empty box in the middle (seen live, 11 Nov 2026): the day's product is taken from
    // the ones that have a photo. A product the owner picked for the day in the calendar is used as it is.
    const pictured = allProducts.filter((p) => typeof p.photo_url === "string" && p.photo_url);
    const usable = cal?.product_id ? allProducts : pictured;
    const roster = cal?.kind && cal.kind !== "auto" ? String(cal.kind) : profile.mode === "product" ? (theme0.kind === "occasion" ? "festival" : "product") : eng.rosterKind(theme0, date, { hasProducts: usable.length > 0 });
    const wantProduct = roster === "product" || roster === "benefit" || roster === "offer";
    const stockKind = ["testimonial", "trust", "about"].includes(roster) ? "greeting" : roster;
    // testimonial day: pick one of the user's approved reviews by day index; none → normal poster
    let testimonial: Record<string, unknown> | null = null;
    if (cal?.kind === "testimonial") {
      const list = (await restAsService<Record<string, unknown>[]>(`poster_testimonials?user_id=eq.${me.id}&approved=eq.true&order=created_at&select=*`)).data ?? [];
      if (list.length) testimonial = list[Math.floor(new Date(date + "T00:00:00Z").getTime() / 86400000) % list.length];
    }
    // The day's own words and colour (the "Only today" edit) sit over the profile's layout for this render only.
    const ov0c = (cal?.overrides ?? {}) as Record<string, unknown>;
    const pick = (k: string) => (cand && typeof candOv[k] === "string" ? String(candOv[k]).slice(0, 300) : typeof ov0c[k] === "string" ? String(ov0c[k]) : "");
    const ov = { title: pick("title"), sub: pick("sub"), accent: pick("accent"), photo: pick("photo") };
    const baseLayout = (profile as unknown as { layout?: Record<string, unknown> }).layout ?? {};
    // a tapped chip of the six original styles means "not Signature today"
    const dayLayout = { ...baseLayout, ...(ov.title ? { title: ov.title } : {}), ...(ov.sub ? { sub: ov.sub } : {}), ...(ov.accent ? { accent: ov.accent } : {}), ...(ov.photo ? { photo: ov.photo } : {}), ...(styleParam && !styleParam.startsWith("signature") ? { look: "old" } : {}), ...(candDesign ? { look: candDesign === "signature-classic" ? "classic" : candDesign === "signature-ai" ? "editorial" : "vibrant", lookSet: true } : {}) };
    const effProfile = { ...profile, layout: dayLayout, mode: testimonial ? "testimonial" : wantProduct ? "product" : "greeting" } as typeof profile;
    let products = effProfile.mode === "product" ? usable : [];
    if (cal?.product_id) { const one = products.find((p) => p.id === cal.product_id); if (one) products = [one]; }
    if (effProfile.mode === "product" && !products.length) {
      // Team mode: members inherit the company's products
      const bid = (await restAsService<{ brand_id: string | null }[]>(`profiles?id=eq.${me.id}&select=brand_id`)).data?.[0]?.brand_id;
      if (bid) products = (await restAsService<Record<string, unknown>[]>(`poster_products?brand_id=eq.${bid}&active=eq.true&order=sort,created_at&select=*`)).data ?? [];
    }
    // the product ON the poster (the engine's own pick, products[day % n]) decides which offer applies
    const dayN = Math.floor(new Date(date + "T00:00:00Z").getTime() / 86400000);
    const dayProd = effProfile.mode === "product" && products.length ? products[dayN % products.length] : null;
    const custom = (cand && typeof candOv.custom === "string" ? String(candOv.custom).slice(0, 60) : "") || plan.offer || (dayProd ? eng.offerFor(plan.offers, date, dayProd.id as string, String(dayProd.category ?? "")) : "");
    // benefit day: the product's benefit becomes the poster line (rotates through the list)
    let dayCustom = custom;
    if (roster === "benefit" && dayProd) {
      const b = (Array.isArray(dayProd.benefits) ? (dayProd.benefits as string[]) : []).filter(Boolean);
      if (b.length) dayCustom = b[Math.floor(new Date(date + "T00:00:00Z").getTime() / 86400000) % b.length];
    }
    const category = String((profile as unknown as { category?: string }).category ?? (products[0]?.category ?? "")) || "";
    const cardDay = !!link && (!cal?.kind || cal.kind === "auto") && !testimonial && eng.isCardDay(date, theme0);
    // A free account's sample shows the REAL design (Signature, the business's name and colours) — marked "SAMPLE" below, never saved.
    const keepFrom = keepPic && existing.data?.[0]?.url ? path.join(eng.OUT_DIR, path.basename(String(existing.data[0].url).split("?")[0])) : "";
    const opts: Record<string, unknown> = { force: forceOk || cand || keepPic, note: candNote, suffix: cand ? `-r${Date.now().toString(36)}` : "", keepFrom, retryAi: retry, watermark: quota.plan === "free" && !sample, products, premium: quota.plan !== "free" || sample, style, custom: dayCustom, stock: { category, kind: stockKind }, link: link?.show ?? "", card: cardDay ? link!.data : null };
    if (testimonial) opts.testimonial = testimonial;
    // A day without a product (a thought, a greeting, a festival): one of the business's photographed products goes along, so a
    // machine the AI picture shows is theirs, not one it made up (owner, 21 Dec 2026). The engine uses it only on such a day.
    if (!dayProd && !cardDay && pictured.length) opts.sideProduct = pictured[dayN % pictured.length];
    if (sample) {
      // The free sample (reviewed 2 Nov 2026): the clean poster must never stay on disk — its address is the sample's minus "-sample",
      // and the image route serves any file by name. So: the marked copy is looked for first (no drawing, no count), else the clean
      // poster is drawn, marked, and deleted.
      const fs = await import("node:fs");
      const clean = await eng.renderPoster(date, effProfile as unknown as Record<string, unknown>, { ...opts, nameOnly: true } as Parameters<typeof eng.renderPoster>[2]);
      const marked = clean.replace(/\.jpg$/, "-sample.jpg");
      if (!force && fs.existsSync(marked)) { file = marked; await dropClean(clean); }   // a clean copy left by an older sample goes too
      else {
        if (rateLimited(`poster-sample:${me.id}`, 12, 24 * 3600_000)) return NextResponse.json({ error: "plan", quota, message: "Free previews for today are done. The Standard plan shows every day of the plan." }, { status: 402 });
        const drawn = await eng.renderPoster(date, effProfile as unknown as Record<string, unknown>, opts as Parameters<typeof eng.renderPoster>[2]);
        file = await markSample(drawn, marked);
      }
    } else file = await eng.renderPoster(date, effProfile as unknown as Record<string, unknown>, opts as Parameters<typeof eng.renderPoster>[2]);
  } catch (e) {
    if (retry) return asItIs();
    return NextResponse.json({ error: "The poster could not be made right now. Please try again in a minute.", detail: (e as Error).message.slice(0, 200) }, { status: 500 });
  }
  // The AI could not make it: what is there stays (never a stand-in over a good AI poster, nor over itself).
  if (cur && !cand && !preview && !keepPic && style === "signature-ai" && !eng.isAiPoster(file) && (retry || eng.isAiPoster(curFile))) {
    if (retry) eng.noteAiFail(curFile, { retry: eng.aiFailOf(file)?.retry !== false });
    return asItIs();
  }
  const theme = eng.themeFor(date);
  const url = OUT_URL(file);
  const v = await posterVersion(url);
  if (cand) return NextResponse.json({ candidate: url, v, ai: (await posterWords(url))?.photo === "ai", words: await posterWords(url) });
  if (preview) return NextResponse.json({ poster: { id: "", url, title: theme.hi, occasion_slug: theme.slug, shares: 0, style, v }, date, theme, style, quota, preview: true, card_url });
  const row = { profile_id: profile.id, for_date: date, occasion_slug: theme.slug, title: theme.hi, url, style, video_url: "" };
  const saved = await restAsService<{ id: string; url: string; title: string; occasion_slug: string; shares: number; style: string; video_url: string }[]>(
    "posters?on_conflict=profile_id,for_date",
    { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(row) },
  );
  const poster = saved.data?.[0] ?? { id: "", ...row, shares: 0 };
  const join_url = await joinLinkFor(me.id).catch(() => "");
  return NextResponse.json({ poster: { ...poster, v, caption: existing.data?.[0]?.caption ?? null }, date, theme, style, overrides, words: await posterWords(url), why: await dayWhy(profile.id, date), card_url, join_url, quota: { ...quota, used: existing.data?.[0] ? quota.used : quota.used + 1 } });
}

/** The free sample's mark: the poster with a soft diagonal "SAMPLE · SHUBHORA.COM" band, written to `out`; the clean file is then
 *  deleted (a free account never gets the unmarked poster). If marking fails, nothing clean is handed out either. */
async function markSample(clean: string, out: string): Promise<string> {
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(clean).metadata(); const W = meta.width ?? 1080, H = meta.height ?? 1350;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g transform="translate(${W / 2},${H / 2}) rotate(-28)"><rect x="${-W}" y="-46" width="${W * 2}" height="92" fill="rgba(0,0,0,0.38)"/><text x="0" y="16" text-anchor="middle" font-family="Arial, sans-serif" font-size="46" font-weight="700" fill="rgba(255,255,255,0.92)" letter-spacing="6">SAMPLE · SHUBHORA.COM</text></g></svg>`;
    await sharp(clean).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toFile(out);
    return out;
  } finally {
    // The clean file goes either way. It is this free account's own drawing (its profile id is in the name), for one of the few days a
    // sample is allowed — nobody else's poster passes through here.
    await dropClean(clean);
  }
}

/** The clean drawing and what Signature writes beside it: the 1:1 cut ("-11.jpg", also served by name) and its spec. */
async function dropClean(clean: string) {
  const fs = await import("node:fs/promises");
  for (const f of [clean, clean.replace(/\.jpg$/, "-11.jpg"), `${clean}.spec.json`, `${clean}.raw.jpg`]) await fs.unlink(f).catch(() => undefined);
}
