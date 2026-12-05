"use client";
// Website modules B on the Premium website (round 7 of docs/website-framework.md, 5 Dec 2026): the sections the OWNER switched on in
// the editor (Settings → Website modules; card.site.modules, lib/site-modules.ts), drawn on the home page after its own sections:
//   • Packages — the items the owner picked, as cards side by side: what is included (the item's features), price, duration; Enquire
//     on WhatsApp / Book (BookTime);
//   • Team — the owner's people: photo, name, role, one line;
//   • Quote — a short form (what, where, when, budget chips, name, mobile): it is saved as a lead (api/leads/submit, the site's own
//     form path with its honeypot, same-origin check and rate limit) and WhatsApp opens with the request typed out.
// The order cart is cart.tsx. A whole-page design draws these through its one <HomeDrafts /> line (index.tsx hands them down with the
// drafted sections) inside `.dr-whole`, which maps the design's own colours to the names used here; the Premium page draws them before
// its closing band. A website with no modules — every website before round 7 — draws nothing and adds no CSS.
import { useMemo, useState, type ReactNode } from "react";
import { Check, Clock, Send } from "lucide-react";
import type { Card, CardLink } from "@/lib/types";
import { Pic } from "@/components/pic";
import { Sec } from "@/components/site-adv/shared";
import { BookTime } from "@/components/site-adv/book-time";
import { CART_CSS } from "@/components/site-adv/cart";
import { DRAFT_WHOLE_CSS } from "@/components/site-adv/draft-host";
import { BATCHES_CSS, BatchesSection } from "@/components/site-adv/mod-batches";
import { attribution } from "@/lib/track";
import { PropertySection, propertyCss } from "@/components/site-adv/mod-property";
import { budgetChips, cardItems, mobileOf, moduleLive, modulesOf, packagesOf, quoteMissing, quoteText, type QuoteForm, type SiteModules } from "@/lib/site-modules";
import { Portfolio, PORTFOLIO_CSS } from "@/components/site-adv/mod-portfolio";
import { projectsOf } from "@/lib/module-portfolio";

type ModCtx = {
  card: Card; hi: boolean; t: (s: string) => string; ui: (en: string, hi: string) => string; wa?: CardLink; phone?: CardLink;
  waHref: (text?: string) => string; track: (k: string) => void;
};
type ModContent = { name: string; offerings?: { items: { name: string }[] } };

/** Is anything of modules B on for this card? (decides whether their CSS is added at all) */
export const hasModules = (card: Card): boolean => {
  const m = modulesOf(card);
  if (moduleLive(m, "batches")) return true;
  return !!(m.cart?.on || m.quote?.on || moduleLive(m, "packages") || moduleLive(m, "team") || moduleLive(m, "property") || moduleLive(m, "portfolio"));
};
/** The CSS of modules B and C: "" for a website that has none on. */
export const modulesCss = (card: Card): string => (hasModules(card) ? `${CART_CSS}${DRAFT_WHOLE_CSS}${MODULES_CSS}${BATCHES_CSS}${propertyCss(card)}${PORTFOLIO_CSS}` : "");

/** The home page's module sections (packages, team, quote), after `children` (the drafted sections a whole-page design is handed). */
export function ModuleSections({ c, x, whole = false, children }: { c: ModContent; x: ModCtx; whole?: boolean; children?: ReactNode }) {
  const m: SiteModules = modulesOf(x.card);
  const parts = [
    moduleLive(m, "portfolio") && projectsOf(x.card, m.portfolio).length > 0 && <Portfolio key="f" x={x} name={c.name} mod={m.portfolio!} />,
    moduleLive(m, "packages") && <Packages key="p" c={c} x={x} names={m.packages!.items} />,
    moduleLive(m, "batches") && <BatchesSection key="b" c={c} x={x} rows={m.batches!.rows} />,
    moduleLive(m, "team") && <Team key="t" x={x} people={m.team!.people} />,
    moduleLive(m, "property") && <PropertySection key="pr" x={x} />,
    m.quote?.on && <Quote key="q" c={c} x={x} />,
  ].filter(Boolean);
  if (!parts.length) return <>{children}</>;
  return <>{children}{whole ? <div className="dr-whole md-host">{parts}</div> : <div className="md-host">{parts}</div>}</>;
}

/* ---------------- packages ---------------- */

function Packages({ c, x, names }: { c: ModContent; x: ModCtx; names: string[] }) {
  const list = useMemo(() => packagesOf(cardItems(x.card), names), [x.card, names]);
  if (!list.length) return null;
  const info = (x.card.site as { showcase?: boolean } | undefined)?.showcase === true;
  return (
    <Sec k="packages" tone="alt" label={x.ui("Packages", "पैकेज")}>
      <div className="md-head"><h2 className="adv-h2">{x.ui("Packages", "पैकेज")}</h2></div>
      <ul className="md-pk" data-n={list.length}>
        {list.map((p) => (
          <li key={p.name} className="md-pk-card">
            {p.badge && <span className="md-pk-badge">{x.t(p.badge)}</span>}
            <h3>{x.t(p.name)}</h3>
            {p.duration && <p className="md-pk-dur"><Clock size={16} aria-hidden="true" /> {x.t(p.duration)}</p>}
            {p.price && <p className="md-pk-price"><b>{p.price}</b>{p.mrp && <s><span className="sr-only">{x.ui("Original price", "असली दाम")} </span>{p.mrp}</s>}</p>}
            {p.desc && <p className="md-pk-desc">{x.t(p.desc)}</p>}
            {p.included.length > 0 && (
              <>
                <p className="md-pk-k">{x.ui("What is included", "क्या शामिल है")}</p>
                <ul className="md-pk-inc">{p.included.map((f) => <li key={f}><Check size={16} aria-hidden="true" /><span>{x.t(f)}</span></li>)}</ul>
              </>
            )}
            {!info && (x.wa || x.phone) && (
              <div className="md-pk-acts">
                {x.wa && <a className="md-btn" href={x.waHref(x.hi ? `नमस्ते ${c.name}, मुझे "${p.name}" पैकेज के बारे में जानना है${p.price ? ` (${p.price})` : ""}` : `Hi ${c.name}, I'd like to know about the "${p.name}" package${p.price ? ` (${p.price})` : ""}`)}
                  target="_blank" rel="noreferrer" onClick={() => x.track("pk-enquire")}>{x.ui("Enquire", "पूछें")}</a>}
                <BookTime username={x.card.username} x={x} service={p.name} label={x.ui("Book", "बुक करें")} className="md-btn md-btn-line" icon={false} onOpen={() => x.track("pk-book")} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Sec>
  );
}

/* ---------------- team ---------------- */

const initials = (name: string) => name.replace(/^(dr|mr|mrs|ms|shri|smt|डॉ)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join("").toUpperCase();

function Team({ x, people }: { x: ModCtx; people: { name: string; role?: string; photo?: string; line?: string }[] }) {
  return (
    <Sec k="team" label={x.ui("Our team", "हमारी टीम")}>
      <div className="md-head"><h2 className="adv-h2">{x.ui("Our team", "हमारी टीम")}</h2></div>
      <ul className="md-team" data-n={people.length}>
        {people.map((p, i) => (
          <li key={`${p.name}-${i}`}>
            <span className="md-face">{p.photo ? <Pic src={p.photo} alt={x.t(p.name)} className="md-face-img" w={112} /> : <span aria-hidden="true">{initials(p.name)}</span>}</span>
            <span className="md-who">
              <b>{x.t(p.name)}</b>
              {p.role && <span className="md-role">{x.t(p.role)}</span>}
              {p.line && <span className="md-line">{x.t(p.line)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Sec>
  );
}

/* ---------------- quote ---------------- */

const WHEN: [string, string][] = [["This week", "इसी हफ़्ते"], ["This month", "इसी महीने"], ["Later", "बाद में"]];

function Quote({ c, x }: { c: ModContent; x: ModCtx }) {
  const [f, setF] = useState<QuoteForm>({ what: "", where: "", when: "", budget: "", name: "", phone: "" });
  const [trap, setTrap] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const put = (p: Partial<QuoteForm>) => { setF((o) => ({ ...o, ...p })); setErr(""); };
  const chips = budgetChips(x.card.seo?.categoryKey, x.hi);
  const kinds = (c.offerings?.items ?? []).map((o) => o.name.trim()).filter(Boolean).slice(0, 6);
  const missing = quoteMissing(f);
  const waText = quoteText(f, c.name, x.hi);

  /** Saved as a lead the way the site's forms are (api/leads/submit); `keepalive` so it still goes when WhatsApp takes the page. */
  const saveLead = () => {
    try {
      void fetch("/api/leads/submit", { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
        body: JSON.stringify({ cardUsername: x.card.username, name: f.name.trim(), phone: mobileOf(f.phone), email: "", message: quoteText(f, c.name, x.hi, true), source: "form", website: trap, attribution: attribution() }) }).catch(() => undefined);
    } catch { /* the WhatsApp message still carries the request */ }
  };
  const check = (): boolean => {
    if (!missing.length) return true;
    setErr(missing[0] === "what" ? x.ui("Please write what you need.", "कृपया लिखें कि आपको क्या चाहिए।") : x.ui("Please write your name and a 10-digit mobile number.", "कृपया नाम और 10 अंकों का मोबाइल नंबर लिखें।"));
    return false;
  };

  if (done) {
    return (
      <Sec k="quote" tone="alt" label={x.ui("Get a quote", "कोटेशन पाएँ")}>
        <div className="md-q-done" role="status"><span><Check size={26} /></span><h3>{x.ui("Request sent", "माँग भेज दी")}</h3><p>{x.ui("We will reply with a price soon.", "हम जल्दी ही दाम बताएँगे।")}</p></div>
      </Sec>
    );
  }
  return (
    <Sec k="quote" tone="alt" label={x.ui("Get a quote", "कोटेशन पाएँ")}>
      <div className="md-q">
        <div className="md-head">
          <h2 className="adv-h2">{x.ui("Get a quote", "कोटेशन पाएँ")}</h2>
          <p className="adv-lede">{x.ui("Tell us what you need — we reply with a price.", "बताइए आपको क्या चाहिए — हम दाम बताएँगे।")}</p>
        </div>
        <form className="md-q-form" noValidate onSubmit={(e) => { e.preventDefault(); if (check()) { saveLead(); setDone(true); x.track("quote-sent"); } }}>
          <label className="md-f"><span>{x.ui("What do you need?", "आपको क्या चाहिए?")} <i aria-hidden="true">*</i></span>
            <textarea rows={2} maxLength={300} value={f.what} onChange={(e) => put({ what: e.target.value })} />
          </label>
          {kinds.length > 1 && <div className="md-chips" role="group" aria-label={x.ui("What do you need?", "आपको क्या चाहिए?")}>{kinds.map((k) => <button key={k} type="button" aria-pressed={f.what === k} onClick={() => put({ what: f.what === k ? "" : k })}>{x.t(k)}</button>)}</div>}
          <label className="md-f"><span>{x.ui("Where", "कहाँ")}</span><input value={f.where} maxLength={120} onChange={(e) => put({ where: e.target.value })} placeholder={x.ui("Area / city", "इलाका / शहर")} /></label>
          <p className="md-k">{x.ui("When", "कब")}</p>
          <div className="md-chips" role="group" aria-label={x.ui("When", "कब")}>{WHEN.map(([en, h]) => { const v = x.ui(en, h); return <button key={en} type="button" aria-pressed={f.when === v} onClick={() => put({ when: f.when === v ? "" : v })}>{v}</button>; })}</div>
          <p className="md-k">{x.ui("Budget", "बजट")}</p>
          <div className="md-chips" role="group" aria-label={x.ui("Budget", "बजट")}>{chips.map((b) => <button key={b} type="button" aria-pressed={f.budget === b} onClick={() => put({ budget: f.budget === b ? "" : b })}>{b}</button>)}</div>
          <div className="md-two">
            <label className="md-f"><span>{x.ui("Your name", "आपका नाम")} <i aria-hidden="true">*</i></span><input value={f.name} maxLength={80} autoComplete="name" onChange={(e) => put({ name: e.target.value })} /></label>
            <label className="md-f"><span>{x.ui("Mobile number", "मोबाइल नंबर")} <i aria-hidden="true">*</i></span><input value={f.phone} maxLength={14} inputMode="tel" autoComplete="tel" onChange={(e) => put({ phone: e.target.value })} /></label>
          </div>
          <input className="md-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} />
          {err && <p className="md-err" role="alert">{err}</p>}
          {x.wa
            ? <a className="md-btn md-send" href={x.waHref(waText)} target="_blank" rel="noreferrer"
                onClick={(e) => { if (!check()) { e.preventDefault(); return; } saveLead(); setDone(true); x.track("quote-wa"); }}><Send size={16} /> {x.ui("Send on WhatsApp", "WhatsApp पर भेजें")}</a>
            : <button type="submit" className="md-btn md-send"><Send size={16} /> {x.ui("Send request", "माँग भेजें")}</button>}
        </form>
      </div>
    </Sec>
  );
}

/* ---------------- CSS: the Premium page's names (a whole-page design maps its own to them through .dr-whole) ---------------- */

export const MODULES_CSS = `
.md-host{--md-acc:var(--accent,#111);--md-on:var(--on-accent,#fff);--md-line:var(--line,rgba(127,127,127,.25));--md-mu:var(--muted,rgba(0,0,0,.6));--md-r:var(--r-card,16px)}
.md-host .adv-sec{overflow-x:clip}
.md-head{margin-bottom:clamp(1.4rem,4vw,2.4rem);max-width:46rem}
.md-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 20px;border:1.5px solid var(--md-acc);border-radius:999px;background:var(--md-acc);color:var(--md-on);font:inherit;font-size:15px;font-weight:700;text-decoration:none;cursor:pointer}
.md-btn-line{background:transparent;color:inherit}
.md-pk{list-style:none;margin:0;padding:0;display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
@media(min-width:720px){.md-pk{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1040px){.md-pk[data-n="3"],.md-pk[data-n="5"],.md-pk[data-n="6"]{grid-template-columns:repeat(3,minmax(0,1fr))}}
.md-pk-card{position:relative;display:flex;flex-direction:column;gap:10px;padding:22px 20px;border:1px solid var(--md-line);border-radius:var(--md-r);background:var(--paper,#fff);min-width:0}
.md-pk-card h3{font-size:clamp(1.2rem,2.6vw,1.45rem);line-height:1.2;overflow-wrap:anywhere;padding-right:4px}
.md-pk-badge{align-self:flex-start;padding:4px 12px;border-radius:999px;background:var(--md-acc);color:var(--md-on);font-size:13px;font-weight:700}
.md-pk-dur{display:flex;align-items:center;gap:6px;margin:0;font-size:15px;color:var(--md-mu)}
.md-pk-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0}
.md-pk-price b{font-size:clamp(1.5rem,4vw,1.9rem);font-variant-numeric:tabular-nums}
.md-pk-price s{font-size:15px;color:var(--md-mu)}
.md-pk-desc{margin:0;font-size:15px;color:var(--md-mu)}
.md-pk-k{margin:6px 0 0;font-size:15px;font-weight:700}
.md-pk-inc{list-style:none;margin:0;padding:0;display:grid;gap:8px;font-size:15px}
.md-pk-inc li{display:flex;gap:8px;align-items:flex-start}
.md-pk-inc svg{flex:none;margin-top:3px;color:var(--md-acc)}
.md-pk-acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto;padding-top:8px}
.md-pk-acts>*{flex:1 1 130px}
.md-team{list-style:none;margin:0;padding:0;display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
@media(min-width:640px){.md-team{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1040px){.md-team{grid-template-columns:repeat(3,minmax(0,1fr))}}
.md-team li{display:flex;gap:14px;align-items:center;padding:14px;border:1px solid var(--md-line);border-radius:var(--md-r);min-width:0}
.md-face{flex:none;display:grid;place-items:center;width:72px;height:72px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--md-acc) 14%,transparent);color:var(--md-acc);font-weight:700;font-size:22px}
.md-face-img{width:100%;height:100%;object-fit:cover}
.md-who{display:flex;flex-direction:column;gap:2px;min-width:0}
.md-who b{font-size:17px;overflow-wrap:anywhere}
.md-role{font-size:15px;color:var(--md-acc);font-weight:600}
.md-line{font-size:15px;color:var(--md-mu)}
.md-q{max-width:44rem}
.md-q-form{display:flex;flex-direction:column;gap:12px}
.md-f{display:flex;flex-direction:column;gap:6px;min-width:0}
.md-f span,.md-k{font-size:15px;font-weight:600;margin:0}
.md-f i{font-style:normal;color:var(--md-acc)}
.md-f input,.md-f textarea{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--md-line);border-radius:12px;background:var(--paper,#fff);color:inherit;font:inherit;font-size:16px}
.md-chips{display:flex;flex-wrap:wrap;gap:8px}
.md-chips button{min-height:44px;padding:0 14px;border:1px solid var(--md-line);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:15px;cursor:pointer;max-width:100%;overflow-wrap:anywhere}
.md-chips button[aria-pressed=true]{background:var(--md-acc);border-color:var(--md-acc);color:var(--md-on)}
.md-two{display:grid;gap:12px}
@media(min-width:560px){.md-two{grid-template-columns:1fr 1fr}}
.md-trap{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
.md-err{margin:0;font-size:15px;color:#b42318}
.md-send{align-self:flex-start;margin-top:4px}
.md-q-done{display:flex;flex-direction:column;align-items:flex-start;gap:8px;max-width:40rem}
.md-q-done span{display:grid;place-items:center;width:48px;height:48px;border-radius:999px;background:var(--md-acc);color:var(--md-on)}
.md-q-done h3{font-size:1.4rem}
.md-q-done p{margin:0;color:var(--md-mu)}
`;
