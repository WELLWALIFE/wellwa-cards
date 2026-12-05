// The top of an area landing page (lib/area-pages.ts): the heading "<trade> in <Area> — <Business>", the line that the business serves
// the place, its real address, its offers, the Google rating when the profile gives one, and Directions / WhatsApp / Call. Under it the
// website's own home page is drawn as usual (app/c/[username]/in/[area]). In the site's own colours and fonts (siteDesign). Server
// component, no script. Phone first: wraps, never scrolls sideways, buttons 44 px, text 15 px and up.
import type { Card } from "@/lib/types";
import { siteDesign } from "@/lib/site-style";
import { lookOf } from "@/lib/looks";
import { seoFacts } from "@/lib/seo";
import { areaHeading, areaServesLine, areaUrl, directionsHref, realOffers, type AreaEntry } from "@/lib/area-pages";
import type { GoogleRating } from "@/lib/review-stars";

const digits = (s: string) => s.replace(/[^\d]/g, "");
const waNum = (s: string) => { const d = digits(s); return d.length === 10 ? `91${d}` : d; };

export function AreaBand({ card, area, others, linkBase, google }: {
  card: Card; area: AreaEntry; others: AreaEntry[];
  /** Links between pages stay on the host the visitor is on: "/c/<user>" on the platform, "" on the owner's domain. */
  linkBase: string;
  google: GoogleRating | null;
}) {
  const hi = card.language === "hi";
  const f = seoFacts(card);
  const design = siteDesign(card, lookOf(card.template));
  const offers = realOffers(card).slice(0, 8);
  const dir = directionsHref(card);
  const wa = card.links.find((l) => l.type === "whatsapp")?.value || "";
  const phone = card.links.find((l) => l.type === "phone")?.value || "";
  const msg = hi ? `नमस्ते, ${area.name} से पूछ रहा हूँ —` : `Hi, I am asking from ${area.name} —`;
  const showRating = !!google && typeof google.rating === "number" && google.count >= 2;
  const btn = "area-btn";
  return (
    <section className="area-band" lang={hi ? "hi" : "en"} aria-labelledby="area-h">
      <style dangerouslySetInnerHTML={{ __html: `.area-band{${design.vars};background:var(--p-deep,#14213d);color:#fff;font-family:var(--font-text,inherit)}
.area-band .in{max-width:72rem;margin:0 auto;padding:22px 16px 20px}
.area-band h1{font-family:var(--font-display,inherit);font-size:clamp(22px,5.4vw,36px);line-height:1.2;margin:0 0 8px;font-weight:700;overflow-wrap:anywhere}
.area-band p{font-size:16px;line-height:1.5;margin:0 0 6px;opacity:.95;overflow-wrap:anywhere}
.area-band ul{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin:12px 0 0}
.area-band li{font-size:15px;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:6px 12px;overflow-wrap:anywhere}
.area-band .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.area-band .${btn}{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:999px;font-size:15px;font-weight:600;text-decoration:none;background:#fff;color:var(--p-deep,#14213d)}
.area-band .${btn}.ghost{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.6)}
.area-band nav{margin-top:14px;font-size:15px}
.area-band nav a{color:#fff;display:inline-block;min-height:44px;line-height:44px;margin-right:14px;text-decoration:underline;text-underline-offset:3px}` }} />
      <div className="in">
        <h1 id="area-h">{areaHeading(card, area)}</h1>
        <p>{areaServesLine(card, area)}</p>
        {!area.city && f.address && <p>{hi ? "पता" : "Address"}: {f.address}</p>}
        {showRating && <p>★ {google!.rating!.toFixed(1)} · {google!.count} {hi ? "Google रिव्यू" : "Google reviews"}</p>}
        {offers.length > 0 && <ul aria-label={hi ? "हम क्या देते हैं" : "What we offer"}>{offers.map((o) => <li key={o}>{o}</li>)}</ul>}
        <div className="acts">
          {dir && <a className={btn} href={dir} target="_blank" rel="noreferrer">{hi ? "रास्ता देखें" : "Directions"}</a>}
          {wa && waNum(wa).length >= 10 && <a className={`${btn} ghost`} href={`https://wa.me/${waNum(wa)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">WhatsApp</a>}
          {phone && digits(phone).length >= 10 && <a className={`${btn} ghost`} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{hi ? "कॉल करें" : "Call"}</a>}
        </div>
        {others.length > 0 && (
          <nav aria-label={hi ? "और जगहें" : "Other areas we serve"}>
            <span>{hi ? "और जगहें: " : "Also serving: "}</span>
            {others.map((o) => <a key={o.slug} href={areaUrl(linkBase, o)}>{o.name}</a>)}
          </nav>
        )}
      </div>
    </section>
  );
}
