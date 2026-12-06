// The Google report as a PDF to download or send (owner, 6 Dec 2026: "jo screen pe dikhta hai wo to rahe hi, saath mein Download PDF";
// then "profactional trika kaya hai" — laid out like a professional local-SEO audit: summary first, where you stand against the ones
// ahead, what is missing, every issue with its priority, a 30-day plan, and the one way to get it done). English only, like the page.
// Two A4 pages for a usual report. Pure: no I/O here — the route (app/api/google-check/pdf) reads the kept report and prints this.
import { esc } from "@/lib/print-kit";
import type { Report } from "./index";

/** `join`: the partner's account username — the "start here" link signs the business up under them (shubhora.com/join/<join>). */
export type PdfSender = { name: string; wa: string; join?: string };
type Issue = NonNullable<Report["issues"]>[number];
type Prio = "High" | "Medium";

const FONT = `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');`;
const tone = (good: boolean, mid: boolean) => (good ? "#16a34a" : mid ? "#d97706" : "#dc2626");
const stars = (r: number) => (r ? `<span class="st">★</span> ${r.toFixed(1)}` : "–");
const num = (n: number) => n.toLocaleString("en-IN");
/** Google's catch-all category ("business", "point of interest") says nothing: not printed. */
const GENERIC = /^(business|point of interest|establishment|premise|corporate office|company|)$/i;

const REVIEWS = "Ask every happy customer for a review, a few every week (send the link on WhatsApp)";
/** What each issue asks for, in a few words, and how much it matters: High = it keeps people from finding or choosing you. Read
 *  from the issue's own title so reports kept from before still get it. */
function actionOf(f: Issue, trade: string): { act: string; prio: Prio; week1: boolean } {
  const t = f.title;
  if (/^#\d+ for|^Not in the first|top 20 on Google Maps|on Maps/.test(t)) return { act: `Reach the top 3 for “${trade}”: weekly posts, photos and fresh reviews`, prio: "High", week1: false };
  if (/^\d+ reviews —|Fewer than 30 reviews|No reviews yet/.test(t)) return { act: REVIEWS, prio: "High", week1: false };
  if (/No clear business category/.test(t)) return { act: `Set the exact primary category${trade ? ` (one that says “${trade}”)` : ""}`, prio: "High", week1: true };
  if (/No website/.test(t)) return { act: "Add a website to the profile", prio: "High", week1: true };
  if (/No phone number/.test(t)) return { act: "Add a phone number to the profile", prio: "High", week1: true };
  if (/^Rating /.test(t)) return { act: "Reply to every review and fix what the complaints are about", prio: "Medium", week1: false };
  if (/No recent reviews/.test(t)) return { act: REVIEWS, prio: "Medium", week1: false };
  if (/Service options/.test(t)) return { act: "Fill in service options (delivery, payments, booking…)", prio: "Medium", week1: true };
  if (/Additional categories/.test(t)) return { act: "Add 2–3 additional categories", prio: "Medium", week1: true };
  if (/is not in your name or category/.test(t)) return { act: `Use “${trade}” in your category, services and posts`, prio: "Medium", week1: true };
  if (/slow on phones/.test(t)) return { act: "Make the website fast on phones", prio: "Medium", week1: false };
  if (/SEO basics/.test(t)) return { act: "Fix the website's titles, descriptions and schema", prio: "Medium", week1: false };
  return { act: f.title, prio: "Medium", week1: false };
}

/** `exName`: the team member who sent it, when no partner card signs it ("by …" at the top). */
export type PdfOpts = { site: string; date: Date; from?: PdfSender | null; supportWa: string; forName?: string; exName?: string };

/** One report → a complete HTML document (A4; the page sets its own margins). `site` is the address printed on it (shubhora.com).
 *  `forName`: the customer it was prepared for (an executive sending it), printed at the top. */
export function reportPdfHtml(r: Report, opts: PdfOpts): string {
  const issues = r.issues?.length ? r.issues : r.fixes;
  const ahead = r.local?.ahead ?? [];
  const more = r.local && r.local.rank === null ? "+" : "";
  const prof = r.profile ?? [];
  const pct = prof.length ? Math.round((prof.filter((x) => x.ok).length / prof.length) * 100) : null;
  const trade = r.trade || (GENERIC.test(r.place.category.trim()) ? "" : r.place.category);
  const category = GENERIC.test(r.place.category.trim()) ? "" : r.place.category;
  const needsWebsite = !r.place.website || issues.some((f) => f.plan === "website");
  const host = opts.site.replace(/^https?:\/\//, "");
  const day = opts.date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const wa = (opts.from?.wa || opts.supportWa).replace(/\D/g, "");
  const who = opts.from?.name || "Shubhora";
  const forName = (opts.forName ?? "").trim().slice(0, 60);
  // The way to the solution: sign up under the partner who sent it (or straight to Shubhora), then the set-up filled from this business.
  const startHref = opts.from?.join
    ? `${opts.site}/join/${encodeURIComponent(opts.from.join)}?gc=${encodeURIComponent(r.place.id)}`
    : `${opts.site}/signup?next=${encodeURIComponent(`/poster/onboard?gc=${r.place.id}`)}`;
  const startText = opts.from?.join ? `${host}/join/${opts.from.join}` : `${host}/signup`;

  const sc = tone(r.score >= 75, r.score >= 45);
  const scoreWord = r.score >= 75 ? "Good" : r.score >= 45 ? "Average" : "Weak";
  const rows = issues.map((f) => ({ f, ...actionOf(f, trade) })).sort((a, b) => (a.prio === b.prio ? 0 : a.prio === "High" ? -1 : 1));
  const high = rows.filter((x) => x.prio === "High").length;

  // ---- summary: where it stands, in three sentences, and the three things to do first ----
  const stand = ahead.length > 0
    ? `${ahead.length}${more} businesses show before ${r.place.name} when people search “${trade}” in ${r.city}.`
    : r.score >= 75 ? `${r.place.name} is strong on Google; a few things keep it from the top.` : `${r.place.name} can win many more customers from Google.`;
  const first3 = [...new Set(rows.map((x) => x.act))].slice(0, 3);

  // ---- the 30-day plan: profile fixes in week 1, the habits for weeks 2–4 ----
  const w1 = [...new Set(rows.filter((x) => x.week1).map((x) => x.act))];
  const later = [...new Set(rows.filter((x) => !x.week1).map((x) => x.act))];
  const habits = ["Post on Google every week (offers, new stock, work photos)", "Reply to every review — at least 8 of every 10"];
  const w24 = [...later, ...habits.filter((h) => !later.some((l) => l.startsWith(h.slice(0, 12))))].slice(0, 4);
  if (!w1.length) w1.push("Check name, hours, phone and photos are current");

  const tiles = [
    ...(ahead.length ? [{ v: `${ahead.length}${more}`, k: "Businesses ranking above you", c: "#dc2626" }] : []),
    { v: String(issues.length), k: high ? `Issues found · ${high} high priority` : "Issues found", c: issues.length ? "#dc2626" : "#16a34a" },
    ...(pct !== null ? [{ v: `${pct}%`, k: "Profile complete", c: tone(pct >= 85, pct >= 60) }] : []),
    { v: num(r.place.reviews), k: r.place.rating ? `Reviews · rating ${r.place.rating.toFixed(1)}` : "Reviews", c: tone(r.place.reviews >= 100, r.place.reviews >= 30) },
  ];

  const aheadBlock = ahead.length === 0 ? "" : `
  <section class="box">
    <h2>Who is ahead of you on Google</h2>
    <p class="mut">Search: “${esc(trade)}” in ${esc(r.city)} — the order Google shows around your address.</p>
    <table class="tb">
      <thead><tr><th>#</th><th>Business</th><th class="r">Rating</th><th class="r">Reviews</th></tr></thead>
      <tbody>
        ${ahead.slice(0, 5).map((c, i) => `<tr><td><span class="rk">${i + 1}</span></td><td>${esc(c.name)}</td><td class="r">${stars(c.rating)}</td><td class="r b">${num(c.reviews)}</td></tr>`).join("")}
        ${ahead.length > 5 ? `<tr><td></td><td class="mut" colspan="3">${ahead.length - 5}${more} more ahead of you…</td></tr>` : ""}
        <tr class="you"><td><span class="rk red">${r.local?.rank ?? `${r.local?.total ?? 20}+`}</span></td><td><b>${esc(r.place.name)}</b> (you)</td><td class="r">${stars(r.place.rating)}</td><td class="r b">${num(r.place.reviews)}</td></tr>
      </tbody>
    </table>
    <p class="note">An estimate from one search: it moves a little with where the searcher stands.</p>
  </section>`;

  const profBlock = pct === null ? "" : `
  <section class="box">
    <h2>Profile completion <span class="pill" style="color:${tone(pct >= 85, pct >= 60)}">${pct}% filled in</span></h2>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <ul class="chk">${[...prof.filter((x) => !x.ok), ...prof.filter((x) => x.ok)].map((x) => `<li class="${x.ok ? "ok" : "no"}"><span>${x.ok ? "✓" : "✕"}</span>${esc(x.label)}</li>`).join("")}</ul>
  </section>`;

  const issueBlock = rows.length === 0 ? "" : `
  <section class="box">
    <h2>What is holding ${esc(r.place.name)} back <span class="pill red">${rows.length} issue${rows.length === 1 ? "" : "s"}</span></h2>
    <ol class="iss">${rows.map((x) => `<li><span class="pr ${x.prio === "High" ? "hi" : "md"}">${x.prio}</span><div><b>${esc(x.f.title)}</b><span class="why">${esc(x.f.why)}</span></div></li>`).join("")}</ol>
  </section>`;

  const ranks = r.rankChecked && r.ranks.length
    ? `<h3>Maps rank by search</h3><table class="bd">${r.ranks.map((k) => `<tr><td>“${esc(k.keyword)}”</td><td>${k.rank ? `#${k.rank}` : "Not in top 20"}</td></tr>`).join("")}</table>` : "";

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Google report — ${esc(r.place.name)}</title><style>${FONT}
@page{size:A4;margin:11mm 12mm 13mm;@bottom-center{content:"Page " counter(page) " of " counter(pages);font:8pt Inter,Arial,sans-serif;color:#8a90a2}}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Inter,"Segoe UI",Arial,sans-serif;color:#1d2433;font-size:10pt;line-height:1.42}
a{color:inherit}
.top{display:flex;justify-content:space-between;align-items:flex-end;padding:0 0 3mm;border-bottom:2px solid #2563eb}
.brand{font-size:14pt;font-weight:800;letter-spacing:-.01em}.brand i{font-style:normal;color:#2563eb}.brand span{font-weight:600;color:#46506a}
.top .meta{text-align:right;font-size:8.5pt;color:#6a7286;line-height:1.35}.top .meta b{color:#1d2433}
.hero{display:flex;gap:6mm;align-items:center;margin:4.5mm 0 3.5mm}
.ring{width:31mm;height:31mm;flex:none;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),#e8ecf3 0)}
.ring div{width:24.5mm;height:24.5mm;border-radius:50%;background:#fff;display:grid;place-items:center;text-align:center}
.ring b{font-size:22pt;font-weight:800;line-height:1;color:var(--c)}.ring small{display:block;font-size:7.5pt;color:#6a7286;font-weight:600}
.grade{display:inline-block;margin:1.5mm 0 0;font-size:8.5pt;font-weight:700;border-radius:99px;padding:.4mm 2.5mm;background:#f1f4f9}
h1{font-size:18pt;line-height:1.2;margin:0}.addr{margin:1mm 0 0;color:#6a7286;font-size:9pt}
.rt{margin:1mm 0 0;font-weight:600}.st{color:#f59e0b}
.sum{border-radius:3mm;background:#eef4ff;border:1px solid #cfe0ff;padding:3.5mm 5mm;margin:0 0 3.5mm}
.sum h2{margin:0 0 1mm;font-size:11.5pt}.sum p{margin:0 0 1.5mm;font-weight:600}.sum ol{margin:0;padding-left:5mm}.sum li{margin:.6mm 0}
.tiles{display:grid;grid-template-columns:repeat(${tiles.length},1fr);gap:3mm;margin:0 0 3.5mm}
.tile{border:1px solid #e2e6ee;border-radius:3mm;padding:2.5mm 3mm;background:#f7f9fc}
.tile b{display:block;font-size:16pt;font-weight:800;line-height:1.1}.tile span{font-size:8pt;color:#6a7286}
.box{border:1px solid #e2e6ee;border-radius:3mm;padding:3.5mm 5mm;margin:0 0 3.5mm;break-inside:avoid}
h2{font-size:12pt;margin:0 0 2mm;display:flex;align-items:center;gap:2.5mm;flex-wrap:wrap}h3{font-size:10pt;margin:3mm 0 1mm}
.mut{color:#6a7286;margin:0 0 1.5mm}.note{font-size:8pt;color:#6a7286;margin:1.5mm 0 0}
.pill{font-size:8.5pt;font-weight:700;background:#f1f4f9;border-radius:99px;padding:.5mm 2.5mm}.pill.red{color:#dc2626;background:#fdecec}
.tb{width:100%;border-collapse:collapse}.tb th{font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;color:#6a7286;text-align:left;border-bottom:1px solid #e2e6ee;padding:1.2mm 2mm}
.tb td{border-bottom:1px solid #eef1f6;padding:1.3mm 2mm;vertical-align:middle}.tb .r{text-align:right;white-space:nowrap}.tb .b{font-weight:700}
.rk{display:inline-block;min-width:7mm;text-align:center;border-radius:1.5mm;background:#e9f7ef;color:#16a34a;font-weight:700;font-size:8.5pt;padding:.4mm 1mm}.rk.red{background:#dc2626;color:#fff}
tr.you td{background:#eef4ff;border-top:1.5px solid #2563eb;border-bottom:1.5px solid #2563eb}
.bar{height:2.2mm;border-radius:99px;background:#eef1f6;overflow:hidden;margin:.5mm 0 2.5mm}.bar i{display:block;height:100%;background:linear-gradient(90deg,#6d28d9,#2563eb,#06b6d4)}
.chk{list-style:none;margin:0;padding:0;columns:2;column-gap:6mm}.chk li{break-inside:avoid;margin:0 0 1.3mm;display:flex;gap:2mm;align-items:center}
.chk span{width:4.4mm;height:4.4mm;flex:none;border-radius:50%;display:grid;place-items:center;font-size:7pt;font-weight:800}
.chk .ok{color:#6a7286}.chk .ok span{background:#16a34a;color:#fff}.chk .no{font-weight:700}.chk .no span{border:1.5px solid #dc2626;color:#dc2626}
.iss{margin:0;padding:0;list-style:none}.iss li{display:flex;gap:3mm;align-items:flex-start;margin:0 0 2mm;break-inside:avoid}
.iss .why{display:block;color:#46506a;font-size:9pt}
.pr{flex:none;width:15mm;text-align:center;font-size:7.5pt;font-weight:800;border-radius:99px;padding:.4mm 0;margin-top:.4mm}.pr.hi{background:#fdecec;color:#dc2626}.pr.md{background:#fff4e0;color:#b45309}
.two{display:grid;grid-template-columns:1.15fr 1fr;gap:3.5mm;break-inside:avoid}.two .box{margin:0}
.plan h3{margin:0 0 1mm;color:#2563eb;font-size:9.5pt;text-transform:uppercase;letter-spacing:.04em}.plan h3+ul{margin:0 0 2.5mm}
.plan ul{padding-left:4.5mm;margin:0}.plan li{margin:0 0 .8mm}
.bd{width:100%;border-collapse:collapse}.bd td{padding:.9mm 0;border-bottom:1px solid #eef1f6;font-size:9pt}.bd td+td{text-align:right;font-weight:700;white-space:nowrap}
.fix{background:#171447;color:#fff;border-radius:3mm;padding:4mm 6mm;margin:3.5mm 0 0;break-inside:avoid}
.fix h2{color:#fff;margin-bottom:1.5mm}.fix .does{margin:0;color:#dfe4ff}
.fix .pc{margin:2.5mm 0 0;font-size:9pt;color:#c9d0f5}
.fix a{color:#a9c8ff;font-weight:600;text-decoration:none}
.fix .go{margin:3mm 0 0;background:#fff;color:#171447;border-radius:2mm;padding:2.5mm 4mm;font-size:10.5pt}.fix .go a{color:#2563eb;font-weight:700}
.fix .ct{margin:3mm 0 0;padding:2.5mm 0 0;border-top:1px solid rgba(255,255,255,.2);display:flex;justify-content:space-between;gap:4mm;flex-wrap:wrap;font-weight:700}
.foot{margin:3mm 0 0;font-size:7.5pt;color:#8a90a2;text-align:center}
</style></head><body>
<div class="top"><div class="brand">Shubh<i>ora</i> · <span>Google Score Report</span></div><div class="meta">${forName ? `Prepared for <b>${esc(forName)}</b><br>` : ""}${opts.from?.name || opts.exName ? `by <b>${esc(opts.from?.name || opts.exName || "")}</b> · ` : ""}<b>${esc(day)}</b></div></div>

<div class="hero">
  <div class="ring" style="--p:${Math.max(0, Math.min(100, r.score))};--c:${sc}"><div><span><b>${r.score}</b><small>out of 100</small></span></div></div>
  <div>
    <h1>${esc(r.place.name)}</h1>
    <p class="addr">${esc(r.place.address || r.city)}${category ? ` · ${esc(category)}` : ""}</p>
    <p class="rt">${stars(r.place.rating)} <span style="color:#6a7286;font-weight:400">(${num(r.place.reviews)} reviews)</span></p>
    <span class="grade" style="color:${sc}">Google score: ${scoreWord}</span> <span style="font-size:8.5pt;color:#6a7286">· 75+ is good, below 45 is weak</span>
  </div>
</div>
<section class="sum">
  <h2>Summary</h2>
  <p>${esc(stand)}${high ? ` ${high} of the ${issues.length} issues found are high priority.` : ""}</p>
  ${first3.length ? `<div style="font-size:9pt;color:#46506a;margin:0 0 .5mm">Do these first:</div><ol>${first3.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>` : ""}
</section>
<div class="tiles">${tiles.map((t) => `<div class="tile"><b style="color:${t.c}">${t.v}</b><span>${esc(t.k)}</span></div>`).join("")}</div>
${aheadBlock}${profBlock}${issueBlock}
<div class="two">
  <section class="box plan">
    <h2>Your 30-day plan</h2>
    <h3>Week 1 — fix the profile</h3><ul>${w1.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
    <h3>Weeks 2–4 — keep it moving</h3><ul>${w24.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
  </section>
  <section class="box">
    <h2>How your score is made</h2>
    <table class="bd">${r.breakdown.map((b) => `<tr><td>${esc(b.label)}</td><td>${b.got} / ${b.max}</td></tr>`).join("")}<tr><td><b>Total</b></td><td>${r.score} / 100</td></tr></table>
    ${ranks}
  </section>
</div>
<section class="fix">
  <h2>Get it done with Shubhora</h2>
  <p class="does">Shubhora keeps your Google profile complete, sends customers your review link on WhatsApp, replies to your reviews and posts on Google every week${needsWebsite ? ", and gives you a fast website Google can read" : ""} — with daily posters, WhatsApp AI and a CRM.</p>
  <p class="pc">${needsWebsite ? "Website Standard ₹2,999 / year · Premium ₹5,999 / year<br>" : ""}Growth Plan ₹2,999 / month: Google posts &amp; review replies, daily posters, WhatsApp AI, CRM</p>
  <div class="go"><b>Want this fixed?</b> Start here: <a href="${esc(startHref)}">${esc(startText)}</a> — your set-up opens filled in from this report.</div>
  <div class="ct"><div>Talk to ${esc(who)} on WhatsApp <a href="https://wa.me/${esc(wa)}">wa.me/${esc(wa)}</a></div><div><a href="${esc(opts.site)}">${esc(host)}</a></div></div>
</section>
<p class="foot">Public Google data only, checked on ${esc(day)}. Maps rank is checked from the business's own area on a phone; it varies a little by place and device. Not affiliated with Google.</p>
</body></html>`;
}
