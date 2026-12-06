// The Google report as a PDF to download (owner, 6 Dec 2026: "jo screen pe dikhta hai wo to rahe hi, saath mein Download PDF").
// The same report the page shows, laid out for A4: who you are and your score, who is ahead, what the profile is missing, every
// issue and what fixes it, how the score is made, and whom to contact. English only, like the page. Pure: no I/O here — the route
// (app/api/google-check/pdf) reads the kept report and prints this HTML with the shared browser.
import { esc } from "@/lib/print-kit";
import type { Report } from "./index";

/** `join`: the partner's account username — the "start here" link signs the business up under them (shubhora.com/join/<join>). */
export type PdfSender = { name: string; wa: string; join?: string };

const FONT = `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');`;
const tone = (good: boolean, mid: boolean) => (good ? "#16a34a" : mid ? "#d97706" : "#dc2626");
const stars = (r: number) => (r ? `<span class="st">★</span> ${r.toFixed(1)}` : "–");
const num = (n: number) => n.toLocaleString("en-IN");
const PLAN = { growth: "Growth Plan", website: "Website" } as const;

/** One report → a complete HTML document (A4, the page sets its own margins). `site` is the address printed on it (shubhora.com). */
export function reportPdfHtml(r: Report, opts: { site: string; date: Date; from?: PdfSender | null; supportWa: string }): string {
  const issues = r.issues?.length ? r.issues : r.fixes;
  const ahead = r.local?.ahead ?? [];
  const more = r.local && r.local.rank === null ? "+" : "";
  const prof = r.profile ?? [];
  const pct = prof.length ? Math.round((prof.filter((x) => x.ok).length / prof.length) * 100) : null;
  const trade = r.trade || r.place.category;
  const needsWebsite = !r.place.website || issues.some((f) => f.plan === "website");
  const host = opts.site.replace(/^https?:\/\//, "");
  const day = opts.date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const wa = (opts.from?.wa || opts.supportWa).replace(/\D/g, "");
  const who = opts.from?.name || "Shubhora";
  // The way to the solution (owner, 6 Dec 2026): sign up under the partner who sent it, with the set-up filled from this business.
  const start = opts.from?.join ? `${host}/join/${opts.from.join}?gc=${r.place.id}` : `${host}/pricing`;
  const startHref = `https://${start}`;

  const headline = ahead.length > 0
    ? `${ahead.length}${more} nearby businesses appear ahead of ${r.place.name} on Google.`
    : r.score >= 75 ? `${r.place.name} stands strong on Google.` : `${r.place.name} can win more customers from Google.`;

  // The score itself is the ring beside the name; the tiles are what makes it up.
  const tiles = [
    ...(ahead.length ? [{ v: `${ahead.length}${more}`, k: "Competitors ranking above you", c: "#dc2626" }] : []),
    { v: String(issues.length), k: "Issues affecting your visibility", c: issues.length ? "#dc2626" : "#16a34a" },
    ...(pct !== null ? [{ v: `${pct}%`, k: "Profile complete", c: tone(pct >= 85, pct >= 60) }] : []),
    { v: num(r.place.reviews), k: r.place.rating ? `Reviews · rating ${r.place.rating.toFixed(1)}` : "Reviews", c: tone(r.place.reviews >= 100, r.place.reviews >= 30) },
  ];

  const aheadBlock = ahead.length === 0 ? "" : `
  <section class="box">
    <h2>Who is ahead of you on Google</h2>
    <p class="mut">When people search “${esc(trade)}” in ${esc(r.city)}, Google shows these businesses before you.</p>
    <table class="tb">
      <thead><tr><th>#</th><th>Business</th><th class="r">Rating</th><th class="r">Reviews</th></tr></thead>
      <tbody>
        ${ahead.slice(0, 5).map((c, i) => `<tr><td><span class="rk">${i + 1}</span></td><td>${esc(c.name)}</td><td class="r">${stars(c.rating)}</td><td class="r b">${num(c.reviews)}</td></tr>`).join("")}
        ${ahead.length > 5 ? `<tr><td></td><td class="mut" colspan="3">${ahead.length - 5}${more} more ahead of you…</td></tr>` : ""}
        <tr class="you"><td><span class="rk red">${r.local?.rank ?? `${r.local?.total ?? 20}+`}</span></td><td><b>${esc(r.place.name)}</b> (you)</td><td class="r">${stars(r.place.rating)}</td><td class="r b">${num(r.place.reviews)}</td></tr>
      </tbody>
    </table>
    <p class="note">The order Google gives for “${esc(trade)} in ${esc(r.city)}” around your address. An estimate: it moves a little with where the searcher stands.</p>
  </section>`;

  const profBlock = pct === null ? "" : `
  <section class="box">
    <h2>Profile completion <span class="pill" style="color:${tone(pct >= 85, pct >= 60)}">${pct}% filled in</span></h2>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <ul class="chk">${[...prof.filter((x) => !x.ok), ...prof.filter((x) => x.ok)].map((x) => `<li class="${x.ok ? "ok" : "no"}"><span>${x.ok ? "✓" : "✕"}</span>${esc(x.label)}</li>`).join("")}</ul>
  </section>`;

  const issueBlock = issues.length === 0 ? "" : `
  <section class="box">
    <h2>What is holding ${esc(r.place.name)} back <span class="pill red">${issues.length} issue${issues.length === 1 ? "" : "s"}</span></h2>
    <ol class="iss">${issues.map((f) => `<li><b>${esc(f.title)}</b> — ${esc(f.why)} <span class="tag">Fixed by: ${PLAN[f.plan]}</span></li>`).join("")}</ol>
  </section>`;

  const ranks = r.rankChecked && r.ranks.length
    ? `<h3>Maps rank by search</h3><table class="tb sm">${r.ranks.map((k) => `<tr><td>“${esc(k.keyword)}”</td><td class="r b">${k.rank ? `#${k.rank}` : "Not in top 20"}</td></tr>`).join("")}</table>` : "";

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Google report — ${esc(r.place.name)}</title><style>${FONT}
@page{size:A4;margin:12mm 12mm 14mm}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Inter,"Segoe UI",Arial,sans-serif;color:#1d2433;font-size:10.5pt;line-height:1.45}
.top{display:flex;justify-content:space-between;align-items:center;padding:0 0 4mm;border-bottom:2px solid #2563eb}
.brand{font-size:15pt;font-weight:800;letter-spacing:-.01em}.brand i{font-style:normal;color:#2563eb}
.top .meta{text-align:right;font-size:9pt;color:#6a7286}.top .meta b{display:block;color:#1d2433;font-size:10.5pt}
.hero{display:flex;gap:7mm;align-items:center;margin:5mm 0 4mm}
.ring{width:34mm;height:34mm;flex:none;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),#e8ecf3 0)}
.ring div{width:27mm;height:27mm;border-radius:50%;background:#fff;display:grid;place-items:center;text-align:center}
.ring b{font-size:24pt;font-weight:800;line-height:1;color:var(--c)}.ring small{display:block;font-size:8pt;color:#6a7286;font-weight:600}
h1{font-size:19pt;line-height:1.2;margin:0}.addr{margin:1mm 0 0;color:#6a7286;font-size:9.5pt}
.rt{margin:1.5mm 0 0;font-weight:600}.st{color:#f59e0b}
.lead{margin:2.5mm 0 0;font-size:12pt;font-weight:700;line-height:1.3}
.tiles{display:grid;grid-template-columns:repeat(${tiles.length},1fr);gap:3mm;margin:0 0 5mm}
.tile{border:1px solid #e2e6ee;border-radius:3mm;padding:3mm;background:#f7f9fc}
.tile b{display:block;font-size:17pt;font-weight:800;line-height:1.1}.tile b small{font-size:9pt;color:#6a7286}.tile span{font-size:8.5pt;color:#6a7286}
.box{border:1px solid #e2e6ee;border-radius:3mm;padding:4mm 5mm;margin:0 0 4mm;break-inside:avoid}
h2{font-size:12.5pt;margin:0 0 2mm;display:flex;align-items:center;gap:2.5mm;flex-wrap:wrap}h3{font-size:10.5pt;margin:4mm 0 1.5mm}
.mut{color:#6a7286;margin:0 0 2mm}.note{font-size:8.5pt;color:#6a7286;margin:2mm 0 0}
.pill{font-size:9pt;font-weight:700;background:#f1f4f9;border-radius:99px;padding:.6mm 2.5mm}.pill.red{color:#dc2626;background:#fdecec}
.tb{width:100%;border-collapse:collapse}.tb th{font-size:8pt;text-transform:uppercase;letter-spacing:.05em;color:#6a7286;text-align:left;border-bottom:1px solid #e2e6ee;padding:1.5mm 2mm}
.tb td{border-bottom:1px solid #eef1f6;padding:1.4mm 2mm;vertical-align:middle}.tb .r{text-align:right;white-space:nowrap}.tb .b{font-weight:700}
.tb.sm td{padding:1.2mm 2mm;font-size:9.5pt}
.rk{display:inline-block;min-width:7mm;text-align:center;border-radius:1.5mm;background:#e9f7ef;color:#16a34a;font-weight:700;font-size:9pt;padding:.5mm 1mm}.rk.red{background:#dc2626;color:#fff}
tr.you td{background:#eef4ff;border-top:1.5px solid #2563eb;border-bottom:1.5px solid #2563eb}
.bar{height:2.5mm;border-radius:99px;background:#eef1f6;overflow:hidden;margin:1mm 0 3mm}.bar i{display:block;height:100%;background:linear-gradient(90deg,#6d28d9,#2563eb,#06b6d4)}
.chk{list-style:none;margin:0;padding:0;columns:2;column-gap:6mm}.chk li{break-inside:avoid;margin:0 0 1.6mm;display:flex;gap:2mm;align-items:center}
.chk span{width:4.6mm;height:4.6mm;flex:none;border-radius:50%;display:grid;place-items:center;font-size:7.5pt;font-weight:800}
.chk .ok{color:#6a7286}.chk .ok span{background:#16a34a;color:#fff}.chk .no{font-weight:700}.chk .no span{border:1.5px solid #dc2626;color:#dc2626}
.iss{margin:0;padding-left:5mm}.iss li{margin:0 0 2mm;break-inside:avoid}
.tag{display:inline-block;font-size:7.5pt;font-weight:700;color:#1e40af;background:#e8efff;border-radius:99px;padding:.3mm 2mm;white-space:nowrap}
.two{display:grid;grid-template-columns:1fr 1fr;gap:4mm}.two .box{margin:0}
.bd{width:100%;border-collapse:collapse}.bd td{padding:1.1mm 0;border-bottom:1px solid #eef1f6;font-size:9.5pt}.bd td+td{text-align:right;font-weight:700;white-space:nowrap}
.fix{background:#171447;color:#fff;border-radius:3mm;padding:5mm 6mm;margin:4mm 0 0;break-inside:avoid}
.fix h2{color:#fff}.fix ul{margin:0;padding:0;list-style:none;columns:2;column-gap:6mm}.fix li{margin:0 0 1.4mm;color:#dfe4ff}.fix li:before{content:"✓ ";color:#a9c8ff;font-weight:800}
.fix .pr{margin:3mm 0 0;font-size:9.5pt;color:#c9d0f5}.fix .ct{margin:3.5mm 0 0;padding:3mm 0 0;border-top:1px solid rgba(255,255,255,.2);display:flex;justify-content:space-between;gap:4mm;flex-wrap:wrap;font-weight:700}
.fix a{color:#a9c8ff;font-weight:600;text-decoration:none}
.fix .go{margin:3.5mm 0 0;background:#fff;color:#171447;border-radius:2mm;padding:2.5mm 4mm;font-size:11pt}.fix .go a{color:#2563eb;font-weight:700;word-break:break-all}
.foot{margin:4mm 0 0;font-size:8pt;color:#8a90a2;text-align:center}
</style></head><body>
<div class="top"><div class="brand">Shubh<i>ora</i> · <span style="font-weight:600;color:#46506a">Google Score Report</span></div><div class="meta"><b>${esc(day)}</b>${esc(host)}/google-check</div></div>

<div class="hero">
  <div class="ring" style="--p:${Math.max(0, Math.min(100, r.score))};--c:${tone(r.score >= 75, r.score >= 45)}"><div><span><b>${r.score}</b><small>out of 100</small></span></div></div>
  <div>
    <h1>${esc(r.place.name)}</h1>
    <p class="addr">${esc(r.place.address || r.city)}${r.place.category ? ` · ${esc(r.place.category)}` : ""}</p>
    <p class="rt">${stars(r.place.rating)} <span style="color:#6a7286;font-weight:400">(${num(r.place.reviews)} reviews)</span></p>
    <p class="lead">${esc(headline)}</p>
  </div>
</div>
<div class="tiles">${tiles.map((t) => `<div class="tile"><b style="color:${t.c}">${t.v}</b><span>${esc(t.k)}</span></div>`).join("")}</div>
${aheadBlock}${profBlock}${issueBlock}
<div class="two">
  <section class="box">
    <h2>How your score is made</h2>
    <table class="bd">${r.breakdown.map((b) => `<tr><td>${esc(b.label)}</td><td>${b.got} / ${b.max}</td></tr>`).join("")}<tr><td><b>Total</b></td><td>${r.score} / 100</td></tr></table>
    ${ranks}
  </section>
  <section class="box">
    <h2>Replying to reviews</h2>
    <p style="margin:0">${r.place.reviews === 0
      ? "You have no reviews yet, so there is nothing to reply to. Businesses that ask every customer and reply to every review move up fastest."
      : `You have ${r.place.reviews} reviews. Google itself advises owners to reply to reviews — aim to answer at least 8 of every 10. Unanswered reviews tell future customers that no one is listening.`}</p>
    <p class="note">Your exact reply rate shows once your Google Business is connected to Shubhora — Google does not share it publicly.</p>
  </section>
</div>
<section class="fix">
  <h2>How Shubhora fixes these</h2>
  <ul><li>Keeps your Google profile complete and SEO-ready</li><li>Sends customers your review link on WhatsApp</li><li>Replies to your Google reviews</li><li>Posts on Google regularly</li><li>A fast website Google can read</li><li>Daily posters, WhatsApp AI and CRM</li></ul>
  <p class="pr">${needsWebsite ? "Website Standard ₹2,999 / year · Premium ₹5,999 / year<br>" : ""}Growth Plan ₹2,999 / month: Google posts &amp; review replies, daily posters, WhatsApp AI, CRM</p>
  <div class="go"><b>Want this fixed?</b> Start here: <a href="${esc(startHref)}">${esc(start)}</a></div>
  <div class="ct"><div>Talk to ${esc(who)} on WhatsApp <a href="https://wa.me/${esc(wa)}">wa.me/${esc(wa)}</a></div><div><a href="${esc(opts.site)}">${esc(host)}</a></div></div>
</section>
<p class="foot">Public Google data only, checked on ${esc(day)}. Maps rank is checked from the business's own area on a phone; it varies a little by place and device. Not affiliated with Google.</p>
</body></html>`;
}
