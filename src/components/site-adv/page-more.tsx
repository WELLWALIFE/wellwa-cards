"use client";
// The advanced site's other pages: About, Gallery, Contact, Updates, and any other page of the card (FAQ, admissions, a custom
// page) drawn block by block. About and Contact are composed from the SAME section variants the home page uses (the spec's
// choices) plus the few sections only a page of their own needs, so a business's pages keep one character from top to bottom.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Mail } from "lucide-react";
import type { CardBlock, CardPage } from "@/lib/types";
import type { AdvancedSpec, SectionKey } from "@/lib/site-advanced";
import type { SiteUpdate } from "@/components/site-view";
import { LinkIcon, linkHref } from "@/components/link-icon";
import { AppointmentBlock, PlayMark } from "@/components/card-view";
import { Icon } from "@/components/site-icons";
import { Pic } from "@/components/pic";
import { Btn, Head, Photo, Sec, Stars, type SiteContent } from "@/components/site-adv/shared";
import type { AdvCtxPlus, AdvPageEntry, Chrome } from "@/components/site-adv/nav";
import { AdvForm, Masthead, ShareBtn } from "@/components/site-adv/page-parts";
import { prettyPhone, shownValue } from "@/components/site-adv/close";
import { youtubeId } from "@/lib/youtube";
import { pagePointsOnce } from "@/lib/site-points";
import { rupeeCommas } from "@/lib/cart";
import { GalleryBrowser } from "@/components/gallery-browser";
import { asPrograms, galleryInput, galleryOldFirst } from "@/lib/gallery-programs";

export type Slot = (k: SectionKey, index: number) => ReactNode;
type Props = { c: SiteContent; spec: AdvancedSpec; x: AdvCtxPlus; chrome: Chrome; slot: Slot; has: (k: SectionKey) => boolean };

/* ---- today's row of the timings (the owner's "Mon-Sat" / "सोम से शनि" / "Daily" labels) ---- */
const EN_DAYS = new Map<string, number>([["sun", 0], ["sunday", 0], ["mon", 1], ["monday", 1], ["tue", 2], ["tues", 2], ["tuesday", 2], ["wed", 3], ["weds", 3], ["wednesday", 3], ["thu", 4], ["thur", 4], ["thurs", 4], ["thursday", 4], ["fri", 5], ["friday", 5], ["sat", 6], ["saturday", 6]]);
const HI_DAYS: [string, number][] = [["रवि", 0], ["सोम", 1], ["मंगल", 2], ["बुध", 3], ["गुरु", 4], ["शुक्र", 5], ["शनि", 6]];
const RANGE_WORDS = new Set(["-", "–", "—", "to", "till", "through", "thru", "से", "तक"]);
const dayNo = (w: string) => EN_DAYS.get(w) ?? HI_DAYS.find(([p]) => w.startsWith(p))?.[1];
function daysOf(label: string): number[] | null {
  const s = (label ?? "").toLowerCase();
  if (/\b(daily|everyday|every day|all days|all week|7 days)\b|रोज़?|प्रतिदिन|हर दिन|सातों/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  if (/\bweekdays?\b/.test(s)) return [1, 2, 3, 4, 5];
  if (/\bweekends?\b/.test(s)) return [0, 6];
  const toks = s.match(/[a-zऀ-ॿ]+|[-–—]/g) ?? [];
  const out = new Set<number>();
  for (let i = 0; i < toks.length; i++) {
    const a = dayNo(toks[i]);
    if (a === undefined) continue;
    if (RANGE_WORDS.has(toks[i + 1] ?? "")) {
      const b = i + 2 < toks.length ? dayNo(toks[i + 2]) : undefined;
      if (b !== undefined) { for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; } i += 2; continue; }
    }
    out.add(a);
  }
  return out.size ? [...out] : null;
}
/** Index of the timing row that covers today, -1 until mounted (the server and the first paint agree) or when no row can be read. */
function useTodayRow(rows: { day: string }[]): number {
  const [d, setD] = useState<number | null>(null);
  useEffect(() => { setD(new Date().getDay()); }, []);
  return d === null ? -1 : rows.findIndex((r) => daysOf(r.day)?.includes(d));
}

const firstSentence = (s: string, max = 170) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  const m = /^(.+?[.!?।])(\s|$)/.exec(t);
  const one = m ? m[1] : t;
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
};
const visibleBlocks = (p: Props): CardBlock[] => p.x.card.pages.filter((pg) => !pg.hidden).flatMap((pg) => pg.blocks);

/* ================= about ================= */

// The masthead's line is dropped when the about section follows: nearly every about variant opens with that same first sentence at
// headline size, so it read three times on the page (16 Oct 2026 QA). The masthead's picture is not the story's own photo, which sits
// right under it (the same frame twice in a row), and the gallery's masthead takes the LAST photo for the same reason (16 Oct 2026 QA).
export function AboutPage({ c, spec, x, chrome, slot, has, entry }: Props & { entry: AdvPageEntry }) {
  let i = 1;
  // Nearly every about variant already lists the highlights, so the numbered "what you can count on" list repeated the same five lines under it (16 Oct 2026 QA).
  const why = !has("about") && c.highlights.length >= 3 ? c.highlights : [];
  const photos = c.gallery.slice(0, 6);
  const gallery = x.pages.byRole("gallery");
  const person = (x.card.name ?? "").trim();
  const showOwner = !!x.card.avatarUrl && !!person && person.toLowerCase() !== c.name.toLowerCase() && spec.sections.about !== "owner-card";
  return (
    <>
      <Masthead slug={entry.slug} x={x} chrome={chrome} name={c.name} kicker={x.t(c.trade)} title={x.t(entry.label)}
        lede={has("about") ? undefined : x.t(firstSentence(c.about?.paras[0] ?? c.hm.sub ?? ""))} image={[c.hm.photo?.src, ...c.photos].find((u) => u && u !== c.about?.image) ?? c.about?.image}
        trail={[{ label: x.t(entry.label) }]} />
      {has("about") && slot("about", i++)}
      {has("trust") && slot("trust", i++)}
      {why.length > 0 && (
        <Sec k="why" tone={i++ % 2 ? "alt" : "paper"} wide label={x.ui("What you can count on", "भरोसे की बातें")}>
          <Head eyebrow={x.ui("Why people choose us", "लोग हमें क्यों चुनते हैं")} title={x.ui("What you can count on", "जिन बातों पर भरोसा करें")} />
          <ul className="ab-why">
            {why.slice(0, 6).map((h, k) => (
              <li key={k}><span className="ab-n" aria-hidden="true">{String(k + 1).padStart(2, "0")}</span><p data-slot={`about.${k + 1}.point`}>{x.t(h)}</p></li>
            ))}
          </ul>
        </Sec>
      )}
      {showOwner && (
        <Sec k="owner" tone={i++ % 2 ? "alt" : "paper"} wide label={x.ui("The person behind it", "आपसे मिलिए")}>
          <div className="ab-owner">
            <div className="ab-owner-pic"><Photo src={x.card.avatarUrl!} alt={person} sizes="(min-width:900px) 30vw, 70vw" slot="owner.photo" /></div>
            <div>
              <p className="kicker" data-ui="">{x.ui("The person behind it", "आपसे मिलिए")}</p>
              <h2 className="adv-h2 mt-3" data-slot="owner.name">{x.t(person)}</h2>
              {x.card.jobTitle && <p className="adv-lede" data-slot="owner.role">{x.t(x.card.jobTitle)}</p>}
              {x.wa && <div className="adv-btn-row" style={{ marginTop: "var(--s5)" }}><Btn href={x.waHref(x.hi ? `नमस्ते ${person}, ` : `Hi ${person}, `)} external slot="contact.whatsapp" onClick={() => x.track("about-owner")}><Icon name="whatsapp" /> {x.ui("Say hello", "नमस्ते कहें")}</Btn></div>}
            </div>
          </div>
        </Sec>
      )}
      {has("process") && slot("process", i++)}
      {photos.length >= 3 && (
        <Sec k="strip" tone={i++ % 2 ? "alt" : "paper"} wide label={x.ui("In pictures", "तस्वीरों में")}>
          <div className="ab-strip-head" data-ui="">
            <Head eyebrow={x.ui("In pictures", "तस्वीरों में")} title={x.ui("A look at our work", "हमारा काम, एक झलक में")} />
            {gallery && <Btn kind="link" href={gallery.href} onClick={() => x.goto?.(gallery.slug)}>{x.ui("See all photos", "सभी फ़ोटो देखें")} <Icon name="arrow-right" /></Btn>}
          </div>
          <ul className="ab-strip">
            {photos.map((g, k) => (
              <li key={g.url}><button type="button" onClick={() => x.zoom(photos.map((q) => q.url), k, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${k + 1}`}><Photo src={g.url} sizes="(min-width:900px) 18vw, 45vw" slot={`gallery.${k + 1}.photo`} /></button></li>
            ))}
          </ul>
        </Sec>
      )}
      {has("proof") && slot("proof", i++)}
      {has("cta") && slot("cta", i++)}
    </>
  );
}

/* ================= gallery ================= */

type Shot = { url: string; label: string; album: string; video?: boolean };
export function shotsOf(blocks: CardBlock[]): Shot[] {
  const seen = new Set<string>();
  const gblocks = blocks.filter((b) => b.kind === "gallery");
  const own = gblocks.some((b) => b.kind === "gallery" && b.images.some((im) => im.url));
  const out: Shot[] = [];
  for (const b of blocks) {
    if (b.kind === "gallery") for (const im of b.images) if (im.url && !seen.has(im.url)) { seen.add(im.url); out.push({ url: im.url, label: (im.label ?? "").trim(), album: (im.group ?? "").trim() || (gblocks.length > 1 ? b.title.trim() : ""), ...(im.video ? { video: true } : {}) }); }
    // The owner's own gallery (its albums and videos) is the Gallery page; the card's other pictures join only when there is no gallery.
    if (!own && (b.kind === "image" || b.kind === "carousel")) for (const im of b.images) if (im.url && !seen.has(im.url)) { seen.add(im.url); out.push({ url: im.url, label: (im.caption ?? "").trim(), album: "" }); }
  }
  return out;
}

export function GalleryPage({ c, spec, x, chrome, slot, has, entry }: Props & { entry: AdvPageEntry }) {
  const vis = useMemo(() => visibleBlocks({ c, spec, x, chrome, slot, has }), [c, spec, x, chrome, slot, has]);
  const shots = useMemo(() => shotsOf(vis), [vis]);
  // Albums or videos: THE gallery (components/gallery-browser.tsx) — search, state / year chips, album cards. A few loose photos keep
  // the design's own wall below.
  const items = useMemo(() => shots.map((s) => ({ url: s.url, label: s.label, group: s.album, ...(s.video ? { video: true } : {}) })), [shots]);
  const list = shots;
  const metas = useMemo(() => galleryInput(vis).albums, [vis]);
  const v = spec.sections.gallery ?? "mosaic";
  const mode = v === "filmstrip" ? "columns" : v === "lightbox-grid" || v === "album-tabs" ? "grid" : "mosaic";
  let i = 1;
  return (
    <>
      <Masthead slug={entry.slug} x={x} chrome={chrome} name={c.name} kicker={x.t(c.trade)} title={x.t(entry.label)} image={(shots.length > 1 ? shots[shots.length - 1] : shots[0])?.url} photoPage
        lede={x.hi ? `${shots.length} फ़ोटो` : `${shots.length} photographs`} trail={[{ label: x.t(entry.label) }]} />
      <section className="gl" aria-label={x.t(entry.label)}>
        <div className="adv-wrap adv-wide">
          {asPrograms(items) ? <GalleryBrowser items={items} albums={metas} oldFirst={galleryOldFirst(vis)} hi={x.hi} t={(s) => rupeeCommas(x.t(s))} onOpen={(u, k, alt) => x.zoom(u, k, alt)} slotOf={(u) => `gallery.${shots.findIndex((s) => s.url === u) + 1}.photo`} /> : <>
          <ul className="gl-grid" data-mode={mode} data-n={list.length <= 6 || list.length % 4 !== 0 && list.length % 3 === 0 ? "3" : "4"}>
            {list.map((s, k) => (
              <li key={s.url} style={{ ["--d" as string]: `${Math.min(k, 10) * 40}ms` }}>
                <button type="button" onClick={() => x.zoom(list.map((q) => q.url), k, s.label)} aria-label={s.label || `${x.ui("Photo", "फ़ोटो")} ${k + 1}`}>
                  <Pic src={s.url} alt={s.label} className="adv-photo" sizes="(min-width:900px) 25vw, 50vw" slot={`gallery.${shots.indexOf(s) + 1}.photo`} />
                  {s.video && <PlayMark />}
                  {s.label && <span className="gl-cap" data-slot={`gallery.${shots.indexOf(s) + 1}.caption`}>{x.t(s.label)}</span>}
                </button>
              </li>
            ))}
          </ul></>}
        </div>
      </section>
      {has("proof") && slot("proof", i++)}
      {has("cta") && slot("cta", i++)}
    </>
  );
}

/* ================= contact ================= */

export function ContactPage({ c, x, chrome, slot, has, entry, page }: Props & { entry: AdvPageEntry; page?: CardPage }) {
  const blocks = page?.blocks ?? [];
  const formBlock = blocks.find((b): b is Extract<CardBlock, { kind: "form" }> => b.kind === "form" && b.fields.some((f) => f.label));
  const note = blocks.find((b): b is Extract<CardBlock, { kind: "contact" }> => b.kind === "contact")?.note ?? "";
  const appt = blocks.find((b): b is Extract<CardBlock, { kind: "appointment" }> => b.kind === "appointment");
  const v = c.visit;
  const links = x.card.links.filter((l) => l.value.trim());
  const digits = (s: string) => (s ?? "").replace(/\D/g, "").slice(-10);
  const same = !!x.wa && !!x.phone && digits(x.wa.value) === digits(x.phone.value);
  const reach = links.filter((l) => !(l.type === "phone" && same) && l.type !== "location" && l.type !== "upi" && l.type !== "website");
  const web = links.find((l) => l.type === "website");
  const dir = v ? v.mapUrl || (v.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.address)}` : "") : "";
  const interest = c.offerings?.items.map((o) => o.name).slice(0, 14) ?? [];
  const todayAt = useTodayRow(v?.hours ?? []);
  const open = c.hm.trust.open;
  let i = 1;
  return (
    <>
      <Masthead slug={entry.slug} x={x} chrome={chrome} name={c.name} kicker={x.t(c.trade)} title={x.t(entry.label)} image={c.hm.photo?.src ?? c.photos[0]}
        lede={x.t(note || (c.city ? x.ui(`Come and see us in ${c.city}, or write to us here.`, `${c.city} में आइए, या यहीं लिखिए।`) : x.ui("Come and see us, or write to us here.", "आइए, या यहीं लिखिए।")))}
        aside={open ? <span className="ct-open" data-state={open.state}><i className="open-dot" aria-hidden="true" />{open.state === "open" ? x.ui("Open now", "अभी खुला है") : x.ui("Closed right now", "अभी बंद है")}</span> : undefined}
        trail={[{ label: x.t(entry.label) }]} />
      <section className="ct" aria-label={x.t(entry.label)}>
        <div className="adv-wrap adv-wide ct-grid">
          <div className="ct-left">
            {reach.length > 0 && (
              <ul className="ct-reach">
                {reach.map((l, k) => {
                  const href = l.type === "whatsapp" ? x.waHref() : linkHref(l.type, l.value);
                  const name = l.type === "whatsapp" ? "contact.whatsapp" : l.type === "phone" ? "contact.phone" : l.type === "email" ? "contact.email" : `contact.${k + 1}.link`;
                  return (
                    <li key={l.id}>
                      <a href={href} target={l.type === "phone" || l.type === "email" ? undefined : "_blank"} rel="noreferrer" data-wa={l.type === "whatsapp" ? "" : undefined} onClick={() => x.track(`contact-${l.type}`)}>
                        <span className="ct-ic"><LinkIcon type={l.type} className="h-5 w-5" /></span>
                        <span className="ct-tx"><small data-ui="">{l.type === "whatsapp" ? x.ui("Fastest reply", "सबसे तेज़ जवाब") : l.type === "phone" ? x.ui("Call us", "कॉल करें") : l.type === "email" ? x.ui("Email", "ईमेल") : x.t(l.label)}</small><b data-slot={name}>{l.type === "whatsapp" ? `WhatsApp · ${shownValue(l)}` : shownValue(l)}</b></span>
                        <Icon name="arrow-up-right" />
                      </a>
                    </li>
                  );
                })}
                {web && <li><a href={web.value.startsWith("http") ? web.value : `https://${web.value}`} target="_blank" rel="noreferrer"><span className="ct-ic"><Mail size={20} /></span><span className="ct-tx"><small data-ui="">{x.ui("Website", "वेबसाइट")}</small><b data-slot="contact.website">{web.value.replace(/^https?:\/\//, "")}</b></span><Icon name="arrow-up-right" /></a></li>}
              </ul>
            )}
            {v && (v.address || dir) && (
              <div className="ct-card">
                <p className="kicker" data-ui="">{x.ui("Visit us", "हमसे मिलें")}</p>
                {v.address && <address data-slot="visit.address">{x.t(v.address)}</address>}
                {dir && <Btn kind="ghost" href={dir} external slot="visit.map" onClick={() => x.track("contact-directions")}><Icon name="directions" /> {x.ui("Get directions", "रास्ता देखें")}</Btn>}
              </div>
            )}
            {v && v.hours.length > 0 && (
              <div className="ct-card">
                <p className="kicker" data-ui="">{x.ui("Opening hours", "खुलने का समय")}</p>
                <table className="ct-hours" data-slot="visit.hours"><tbody>
                  {v.hours.map((r, k) => (
                    <tr key={k} data-today={k === todayAt ? "" : undefined}>
                      <th scope="row">{x.t(r.day)}{k === todayAt && <em>{x.ui("Today", "आज")}</em>}</th>
                      <td>{x.t(r.time)}</td>
                    </tr>
                  ))}
                </tbody></table>
              </div>
            )}
            {appt && (appt.note || appt.url) && (
              <div className="ct-card"><p className="kicker" data-slot={`block.${blocks.indexOf(appt) + 1}.title`}>{x.t(appt.title)}</p>{appt.url ? <AppointmentBlock block={appt} username={x.card.username} theme="var(--accent)" /> : <p className="ct-note" data-slot={`block.${blocks.indexOf(appt) + 1}.text`}>{x.t(appt.note)}</p>}</div>
            )}
          </div>
          <div className="ct-form">
            <div className="ct-formcard">
              <h2 data-slot={formBlock ? `block.${blocks.indexOf(formBlock) + 1}.title` : undefined}>{formBlock ? x.t(formBlock.title) : x.ui("Write to us", "हमें लिखिए")}</h2>
              <p data-ui="">{x.ui("We reply on WhatsApp or phone, whichever you leave.", "हम WhatsApp या फ़ोन पर जवाब देंगे।")}</p>
              <AdvForm x={x} title={formBlock?.title || ""} fields={formBlock?.fields} button={formBlock?.button} note={formBlock?.note} interest={interest} />
            </div>
          </div>
        </div>
      </section>
      {v?.address && (
        <section className="ct-map" aria-label={x.ui("Map", "नक्शा")}>
          <div className="adv-wrap adv-wide">
            <div className="ct-mapbox">
              <iframe title={x.ui(`Map to ${c.name}`, `${c.name} का नक्शा`)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${encodeURIComponent(v.address)}&output=embed`} data-slot="visit.map" />
              <a className="ct-pin" href={dir} target="_blank" rel="noreferrer" onClick={() => x.track("contact-map")}><Icon name="pin" /><span data-slot="visit.address">{x.t(v.address)}</span><Icon name="arrow-up-right" /></a>
            </div>
          </div>
        </section>
      )}
      {has("faq") && slot("faq", i++)}
      {has("cta") && slot("cta", i++)}
    </>
  );
}

/* ================= updates ================= */

const dateOf = (iso: string, hi: boolean) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }); };   // one zone: the server and the visitor's phone print the same day (no hydration mismatch)

export function UpdatesPage({ c, x, chrome, entry, updates }: Pick<Props, "c" | "x" | "chrome"> & { entry: AdvPageEntry; updates: SiteUpdate[] }) {
  return (
    <>
      <Masthead slug={entry.slug} x={x} chrome={chrome} name={c.name} kicker={x.t(c.trade)} title={entry.label} image={updates[0]?.url} poster
        lede={x.ui("What is new with us, as we post it.", "हमारे यहाँ क्या नया है।")} trail={[{ label: entry.label }]} />
      <section className="up" aria-label={entry.label}>
        <div className="adv-wrap adv-wide">
          <ul className="up-grid">
            {updates.map((u, k) => (
              <li key={`${k}-${u.url}`} style={{ ["--d" as string]: `${Math.min(k, 8) * 50}ms` }}>
                <button type="button" className="up-pic" onClick={() => x.zoom(updates.map((q) => q.url), k, u.title)} aria-label={u.title}><Pic src={u.url} alt={u.title} className="adv-photo" sizes="(min-width:900px) 25vw, 50vw" slot={`update.${k + 1}.photo`} /></button>
                <p className="kicker" data-ui="">{dateOf(u.date, x.hi)}</p>
                <h3 data-slot={`update.${k + 1}.title`}>{x.t(u.title)}</h3>
                {u.caption && <p className="up-cap" data-slot={`update.${k + 1}.text`}>{x.t(u.caption)}</p>}
                {x.wa && <a className="btn-link" data-slot="contact.whatsapp" href={x.waHref(x.hi ? `नमस्ते ${c.name}, इस अपडेट के बारे में: "${u.title}" ` : `Hi ${c.name}, about your update "${u.title}" `)} target="_blank" rel="noreferrer" onClick={() => x.track("update-ask")}><Icon name="whatsapp" /> {x.ui("Ask about this", "इसके बारे में पूछें")}</a>}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

/* ================= any other page of the card, block by block ================= */

/** A designed story section (lib/types.ts "story"): a fact strip, picture tiles of different sizes, connected steps, or problem → answer.
 *  Every part rises in turn as it comes into view (the design's own motion dial; nothing moves for reduced motion). */
function Story({ b, x, i, tone }: { b: Extract<CardBlock, { kind: "story" }>; x: AdvCtxPlus; i: number; tone: "alt" | "paper" }): ReactNode {
  const items = b.items.filter((it) => (it.title ?? "").trim());
  if (!items.length) return null;
  const t = (s?: string) => ((s ?? "").trim() ? x.t(s!.trim()) : "");
  const delay = (k: number) => ({ transitionDelay: `${Math.min(k, 8) * 90}ms` });
  const head = b.title.trim() ? <Head title={t(b.title)} lede={t(b.lede)} part={`block.${i + 1}`} /> : null;
  // An entry's number is its place in the block's own list (b.items, from 1), not among the ones drawn.
  const s = (it: (typeof items)[number], f: string) => `block.${i + 1}.${b.items.indexOf(it) + 1}.${f}`;
  if (b.style === "stats") return (
    <Sec k={`b${i}`} tone="ink" label={t(b.title) || "Facts"} className="st-stats-sec">
      <ul className="st-stats">{items.map((it, k) => <li key={k} data-reveal style={delay(k)}><b data-slot={it.tag ? s(it, "tag") : s(it, "item")}>{t(it.tag) || t(it.title)}</b><span data-slot={it.tag ? s(it, "item") : s(it, "text")}>{it.tag ? t(it.title) : t(it.text)}</span></li>)}</ul>
    </Sec>
  );
  if (b.style === "split") {
    const [before, ...after] = items;
    return (
      <Sec k={`b${i}`} tone={tone} label={t(b.title)}>{head}
        <div className="st-split">
          <div className="st-before" data-reveal><span className="st-tag" data-slot={before.tag ? s(before, "tag") : undefined}>{t(before.tag) || x.ui("Today", "आज")}</span><b data-slot={s(before, "item")}>{t(before.title)}</b>{before.text && <ul data-slot={s(before, "text")}>{before.text.split(/\n+/).filter(Boolean).map((l, k) => <li key={k}>{x.t(l)}</li>)}</ul>}</div>
          <div className="st-arrow" aria-hidden>→</div>
          <div className="st-after" data-reveal style={delay(1)}>{after.map((it, k) => <div key={k}><span className="st-tag" data-slot={it.tag ? s(it, "tag") : undefined}>{t(it.tag) || x.ui("With us", "हमारे साथ")}</span><b data-slot={s(it, "item")}>{t(it.title)}</b>{it.text && <ul data-slot={s(it, "text")}>{it.text.split(/\n+/).filter(Boolean).map((l, j) => <li key={j}>{x.t(l)}</li>)}</ul>}</div>)}</div>
        </div>
      </Sec>
    );
  }
  if (b.style === "flow") return (
    <Sec k={`b${i}`} tone={tone} label={t(b.title)}>{head}
      <ol className="st-flow" style={{ ["--n" as string]: Math.min(items.length, 5) } as CSSProperties}>{items.map((it, k) => <li key={k} data-reveal style={delay(k)}><span className="st-num">{k + 1}</span>{it.imageUrl && <Pic src={it.imageUrl} alt="" sizes="(min-width: 860px) 20vw, 100vw" slot={s(it, "photo")} />}<b data-slot={s(it, "item")}>{t(it.title)}</b>{it.text && <p data-slot={s(it, "text")}>{t(it.text)}</p>}</li>)}</ol>
    </Sec>
  );
  return (
    <Sec k={`b${i}`} tone={tone} wide label={t(b.title)}>{head}
      <ul className="st-bento" data-n={items.length}>{items.map((it, k) => (
        <li key={k} data-reveal style={delay(k)} className={it.imageUrl ? "has-pic" : ""}>
          {it.imageUrl && <Pic src={it.imageUrl} alt="" sizes="(min-width: 860px) 60vw, 100vw" slot={s(it, "photo")} />}
          <div className="st-copy">{it.tag && <span className="st-tag" data-slot={s(it, "tag")}>{t(it.tag)}</span>}<b data-slot={s(it, "item")}>{t(it.title)}</b>{it.text && <p data-slot={s(it, "text")}>{t(it.text)}</p>}</div>
        </li>
      ))}</ul>
    </Sec>
  );
}

/** A stored gallery with albums (or videos): THE gallery (components/gallery-browser.tsx) — search, state / year / video chips, a card
 *  per album, the album opened with its photos and videos. The photos keep the slot names they always had (album by album in the
 *  owner's order, the photos in no album last), so the editor's tap-to-change finds the same photo. */
function Albums({ b, x, i, tone, title }: { b: Extract<CardBlock, { kind: "gallery" }>; x: AdvCtxPlus; i: number; tone: "alt" | "paper"; title: string }) {
  const { items, albums } = useMemo(() => galleryInput([b]), [b]);
  const slots = useMemo(() => {
    const heads = [...new Set(items.map((g) => (g.group ?? "").trim()).filter(Boolean)), ""];
    const m = new Map<string, string>();
    heads.forEach((h, n) => items.filter((g) => (g.group ?? "").trim() === h).forEach((g, k) => { if (g.url) m.set(g.url, `block.${i + 1}.${n + 1}.${k + 1}.photo`); }));
    return m;
  }, [items, i]);
  const head = title || x.ui("Gallery", "गैलरी");
  return (
    <Sec k={`b${i}`} tone={tone} wide label={head}>
      <Head title={head} part={title ? `block.${i + 1}` : undefined} />
      <GalleryBrowser items={items} albums={albums} oldFirst={b.order === "old"} hi={x.hi} t={(s) => rupeeCommas(x.t(s))} onOpen={(u, k, alt) => x.zoom(u, k, alt)} slotOf={(u) => slots.get(u)} />
    </Sec>
  );
}

/** The still a video shows before it plays (owner, 28 Nov 2026: a big black box on a live site). The owner's own poster; else our stock
 *  clip's own frame (bridge/stock-art.mjs saves "<clip>-poster.jpg" beside it); else the site's first photo. With none, "#t=0.5" on the
 *  address makes the browser show a frame of the clip itself instead of black. */
function videoPoster(url: string, own?: string, photo?: string): string | undefined {
  if (own) return own;
  if (/^\/api\/stock\/.+\.mp4$/i.test(url)) return url.replace(/\.mp4$/i, "-poster.jpg");
  return photo || undefined;
}

/** How a list of key points is dressed, by the design's own facts layout (`v`, the spec's trust variant): ruled rows, cards or pills.
 *  Before this the block was one narrow plain list in every one of the twelve designs, set a little inside the page's own edge. */
const POINTS_LOOK: Record<string, "rule" | "cards" | "chips"> = { strip: "rule", hairline: "rule", "usp-bar": "rule", "icon-row": "cards", "split-cards": "cards", bento: "cards", ticker: "chips", counters: "chips" };

/** Two lists of points one after the other ("Our commitment", then "Why choose us") do not wear the same dress: the one at an odd
 *  place on the page takes the next look round, so they read as two sections and not as one list cut in two. */
const POINTS_ORDER = ["rule", "cards", "chips"] as const;
const pointsLook = (v: string | undefined, i: number) => POINTS_ORDER[(POINTS_ORDER.indexOf(POINTS_LOOK[v ?? ""] ?? "rule") + (i % 2)) % 3];

/** The heading beside a form, with the two direct ways under it on a wide screen: the heading stood alone in an empty half of the
 *  page (overnight review, 22 Dec 2026). A showcase site (no number) and a phone (the footer and the bar carry them) draw none. */
function FormSide({ x, children }: { x: AdvCtxPlus; children: ReactNode }) {
  const d = (v: string) => v.replace(/\D/g, "").slice(-10);
  const same = !!x.wa && !!x.phone && d(x.wa.value) === d(x.phone.value);
  return (
    <div className="gb-form-side">
      {children}
      {(x.wa || x.phone) && (
        <ul className="gb-form-ways" data-ui="">
          {x.wa && <li><a href={x.waHref()} target="_blank" rel="noreferrer" onClick={() => x.track("form-whatsapp")}><i><Icon name="whatsapp" /></i><span><small>{same ? x.ui("WhatsApp or call", "WhatsApp या कॉल") : "WhatsApp"}</small><b>{prettyPhone(x.wa.value)}</b></span></a></li>}
          {x.phone && !same && <li><a href={linkHref(x.phone.type, x.phone.value)} onClick={() => x.track("form-call")}><i><Icon name="phone" /></i><span><small>{x.ui("Call us", "कॉल करें")}</small><b>{prettyPhone(x.phone.value)}</b></span></a></li>}
        </ul>
      )}
    </div>
  );
}

export function Block({ b, x, c, i, v }: { b: CardBlock; x: AdvCtxPlus; c: SiteContent; i: number; v?: string }): ReactNode {
  const tone = i % 2 ? "alt" : "paper";
  const title = (s?: string) => (s ?? "").trim() ? x.t(s!.trim()) : "";
  const P = `block.${i + 1}`;
  const S = (k: number, f: string) => `${P}.${k + 1}.${f}`;
  switch (b.kind) {
    case "about": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} /><div className="adv-body gb-prose" data-slot={`${P}.text`}>{(b.body ?? "").split(/\n+/).filter(Boolean).map((p, k) => <p key={k}>{x.t(p)}</p>)}</div></Sec>;
    case "highlights": {
      // Filler out, and nothing an earlier list on this page already said ("Our commitment" then "Why choose us"); too few left → no section.
      const pts = pagePointsOnce(c, `b${i}:${b.id ?? ""}`, b.items.filter(Boolean));
      if (pts.length < 2) return null;
      return <Sec k={`b${i}`} tone={tone} wide className="gb-hl" label={title(b.title)}><Head part={P} title={title(b.title)} /><ul className="gb-ticks" data-v={pointsLook(v, i)}>{pts.map((t, k) => <li key={k} data-slot={S(k, "item")}><span aria-hidden="true"><Icon name="check" size={15} strokeWidth={2} /></span>{x.t(t.replace(/^[^\p{L}\p{N}]+/u, ""))}</li>)}</ul></Sec>;
    }
    case "services": {
      const steps = /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
      return (
        <Sec k={`b${i}`} tone={tone} label={title(b.title)}>
          <Head part={P} title={title(b.title)} />
          <ol className={steps ? "gb-steps" : "gb-cards"}>
            {b.items.filter((s) => s.name?.trim()).map((s, k) => <li key={k}><b data-slot={S(b.items.indexOf(s), "item")}>{x.t(s.name.replace(/^\s*\d+[.)]\s*/, ""))}</b>{s.desc && <p data-slot={S(b.items.indexOf(s), "text")}>{x.t(s.desc)}</p>}</li>)}
          </ol>
        </Sec>
      );
    }
    case "gallery": case "image": case "carousel": {
      const imgs = b.kind === "gallery" ? b.images.filter((q) => q.url).map((q) => ({ url: q.url!, label: q.label })) : b.images.filter((q) => q.url).map((q) => ({ url: q.url, label: q.caption ?? "" }));
      if (!imgs.length) return null;
      if (b.kind === "gallery" && asPrograms(b.images)) return <Albums b={b} x={x} i={i} tone={tone} title={title(b.title)} />;
      return <Sec k={`b${i}`} tone={tone} wide label={title(b.title)}><Head part={P} title={title(b.title)} /><ul className="gl-grid" data-mode="grid">{imgs.map((g, k) => <li key={g.url}><button type="button" onClick={() => x.zoom(imgs.map((q) => q.url), k, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${k + 1}`}><Pic src={g.url} alt={g.label ?? ""} className="adv-photo" sizes="(min-width:900px) 25vw, 50vw" slot={S(k, "photo")} /></button></li>)}</ul></Sec>;
    }
    case "testimonials": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} /><ul className="gb-quotes">{b.items.filter((q) => q.text?.trim()).map((q, k) => <li key={k}><Stars n={q.rating} /><blockquote data-slot={S(b.items.indexOf(q), "text")}>{x.t(q.text)}</blockquote><cite data-slot={S(b.items.indexOf(q), "item")}>{q.name}</cite></li>)}</ul></Sec>;
    case "faq": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} /><div className="gb-faq">{b.items.filter((q) => q.q?.trim() && q.a?.trim()).map((q, k) => <details key={k}><summary data-slot={S(b.items.indexOf(q), "item")}>{x.t(q.q)}</summary><p data-slot={S(b.items.indexOf(q), "text")}>{x.t(q.a)}</p></details>)}</div></Sec>;
    case "offer": return <Sec k={`b${i}`} tone="ink" label={title(b.title)}><Head part={P} title={title(b.title) || x.ui("Offer", "ऑफ़र")} lede={x.t(b.text)} />{b.code && <p className="gb-code">{x.ui("Use code", "कोड")} <b data-slot={`${P}.1.item`}>{b.code}</b></p>}{x.wa && <Btn href={x.waHref(b.title || b.text)} external slot="contact.whatsapp"><Icon name="whatsapp" /> {x.ui("Get this offer", "यह ऑफ़र पाएँ")}</Btn>}</Sec>;
    case "table": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} /><div className="gb-table"><table><thead><tr>{b.columns.map((col, k) => <th key={k} scope="col" data-slot={`${P}.0.${k + 1}.item`}>{x.t(col)}</th>)}</tr></thead><tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((cell, j) => <td key={j} data-hl={b.highlight === j ? "" : undefined} data-slot={`${P}.${k + 1}.${j + 1}.item`}>{x.t(cell)}</td>)}</tr>)}</tbody></table></div>{b.note && <p className="adv-lede" data-slot={`${P}.text`}>{x.t(b.note)}</p>}</Sec>;
    case "form": return <Sec k={`b${i}`} tone={tone} wide label={title(b.title)}><div className="gb-form"><FormSide x={x}><Head part={P} title={title(b.title)} /></FormSide><AdvForm x={x} title={b.title} fields={b.fields} button={b.button} note={b.note} /></div></Sec>;
    case "appointment": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} lede={x.t(b.note)} />{x.wa && <Btn href={x.waHref(x.hi ? `नमस्ते ${c.name}, मैं अपॉइंटमेंट लेना चाहता/चाहती हूँ। ` : `Hi ${c.name}, I'd like to book an appointment. `)} external slot="contact.whatsapp"><Icon name="calendar" /> {x.ui("Book on WhatsApp", "WhatsApp पर बुक करें")}</Btn>}</Sec>;
    // A row may carry its hours inside the day ("Mon–Sat 10am–8pm", time empty): a real row, as isEmptyBlock counts it — dropping it
    // drew the heading over an empty table (engine test bench, 30 Nov 2026: "Enquiry timings" on the Join page).
    case "hours": {
      const rows = b.rows.filter((r) => (r.day ?? "").trim() && ((r.time ?? "").trim() || /\d/.test(r.day)));
      if (!rows.length) return null;
      return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} /><table className="ct-hours gb-hours" data-slot={`${P}.hours`}><tbody>{rows.map((r, k) => ((r.time ?? "").trim()
        ? <tr key={k}><th scope="row">{x.t(r.day)}</th><td>{x.t(r.time)}</td></tr>
        : <tr key={k}><td colSpan={2}>{x.t(r.day)}</td></tr>))}</tbody></table>
        {/* One or two rows alone read as an empty band (full bench, 1 Dec 2026: "Enquiry timings" on five Join pages): the way to ask goes with them. */}
        {rows.length <= 2 && x.wa && <Btn kind="ghost" href={x.waHref(x.hi ? `नमस्ते ${c.name}, मुझे समय के बारे में पूछना है। ` : `Hi ${c.name}, I'd like to ask about your timings. `)} external slot="contact.whatsapp"><Icon name="whatsapp" /> {x.ui("Ask on WhatsApp", "WhatsApp पर पूछें")}</Btn>}</Sec>;
    }
    case "location": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} />{b.address && <address className="gb-addr" data-slot={`${P}.address`}>{x.t(b.address)}</address>}{(b.mapUrl || b.address) && <Btn kind="ghost" href={b.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`} external slot={`${P}.action`}><Icon name="directions" /> {x.ui("Get directions", "रास्ता देखें")}</Btn>}</Sec>;
    case "compare": return <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} /><div className="gb-table"><table><thead><tr><th scope="col" /><th scope="col" data-slot={`${P}.0.2.item`}>{x.t(b.leftLabel)}</th><th scope="col" data-slot={`${P}.0.3.item`}>{x.t(b.rightLabel)}</th></tr></thead><tbody>{b.rows.map((r, k) => <tr key={k}><th scope="row" data-slot={`${P}.${k + 1}.1.item`}>{x.t(r.feature)}</th><td data-slot={`${P}.${k + 1}.2.item`}>{x.t(r.left)}</td><td data-slot={`${P}.${k + 1}.3.item`}>{x.t(r.right)}</td></tr>)}</tbody></table></div></Sec>;
    case "story": return <Story b={b} x={x} i={i} tone={tone} />;
    case "showcase": return <Sec k={`b${i}`} tone={tone} wide label={title(b.title)}><Head part={P} title={title(b.title)} /><ul className="gb-show">{b.items.filter((s) => s.imageUrl).map((s, k) => <li key={k}><div><Photo src={s.imageUrl} alt={s.label} sizes="(min-width:900px) 30vw, 90vw" slot={S(b.items.indexOf(s), "photo")} /></div><b data-slot={S(b.items.indexOf(s), "item")}>{x.t(s.label)}</b>{s.sub && <span data-slot={S(b.items.indexOf(s), "caption")}>{x.t(s.sub)}</span>}</li>)}</ul></Sec>;
    // The parts a page of the owner's may hold anywhere now (19 Nov 2026: every page draws its own sections, in the owner's order).
    case "video": {
      const id = youtubeId(b.url ?? "");
      const src = id ? `https://www.youtube-nocookie.com/embed/${id}` : "";
      // A clip of our own library ("/api/stock/…mp4") or any web address of an .mp4 / .webm plays in the page's own player.
      if (!src && !/^(https?:\/\/|\/)[^\s]+\.(mp4|webm)(\?|$)/i.test(b.url ?? "")) return null;
      return (
        <Sec k={`b${i}`} tone={tone} wide label={title(b.title)}>
          {/* The heading beside the film on a wide screen: a film as wide as the page was taller than a laptop's screen (22 Dec 2026). */}
          <div className="gb-vid" data-solo={title(b.title) || (b.caption ?? "").trim() ? undefined : ""}>
          <div className="gb-vid-words">
            <Head part={P} title={title(b.title)} />
            {(b.caption ?? "").trim() && <p className="adv-body" data-slot={`${P}.text`}>{x.t(b.caption.trim())}</p>}
          </div>
          <div style={{ position: "relative", aspectRatio: "16/9", borderRadius: "var(--r-card)", overflow: "hidden", background: "#000" }} data-slot={`${P}.video`}>
            {src ? <iframe src={src} title={title(b.title) || x.ui("Video", "वीडियो")} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
              : <video src={/#t=/.test(b.url ?? "") ? b.url : `${b.url}#t=0.5`} poster={videoPoster(b.url ?? "", b.posterUrl, c.photos[0])} controls playsInline preload="metadata" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
          </div>
          </div>
        </Sec>
      );
    }
    case "cta": {
      const href = (b.joinUrl ?? "").trim();
      // Only a button, no heading and no words: a slim line with the button in the middle — not a tall dark band that looks empty
      // (seen on a live site, 24 Nov 2026: a lone "See all services" in a big black strip).
      if (href && !(b.title ?? "").trim() && !(b.body ?? "").trim()) return (
        <div data-reveal className="adv-wrap gb-lonebtn">
          <Btn href={/^#/.test(href) ? (x.hrefFor?.(href.slice(1)) ?? href) : href} external={/^https?:/i.test(href)} slot={`${P}.action`}>{x.t((b.joinLabel ?? "").trim() || x.ui("Open", "खोलें"))}</Btn>
        </div>
      );
      return (
        <Sec k={`b${i}`} tone="ink" label={title(b.title)}>
          <Head part={P} title={title(b.title)} lede={(b.body ?? "").trim() ? x.t(b.body!.trim()) : undefined} />
          {href && <Btn href={/^#/.test(href) ? (x.hrefFor?.(href.slice(1)) ?? href) : href} external={/^https?:/i.test(href)} slot={`${P}.action`}>{x.t((b.joinLabel ?? "").trim() || x.ui("Open", "खोलें"))}</Btn>}
        </Sec>
      );
    }
    case "pdf": return (b.fileUrl ?? "").trim() ? <Sec k={`b${i}`} tone={tone} label={title(b.title)}><Head part={P} title={title(b.title)} lede={(b.hint ?? "").trim() ? x.t(b.hint!.trim()) : undefined} /><Btn href={b.fileUrl!} external slot={`${P}.action`}>{x.t((b.fileLabel ?? "").trim() || x.ui("Open the file", "फ़ाइल खोलें"))}</Btn></Sec> : null;
    case "contact": return <Sec k={`b${i}`} tone={tone} wide label={title(b.title)}><div className="gb-form"><FormSide x={x}><Head part={P} title={title(b.title) || x.ui("Send us a message", "हमें संदेश भेजें")} lede={(b.note ?? "").trim() ? x.t(b.note!.trim()) : undefined} /></FormSide><AdvForm x={x} title={b.title || x.ui("Send us a message", "हमें संदेश भेजें")} /></div></Sec>;
    default: return null;
  }
}

export function GenericPage({ c, x, chrome, slot, has, entry, page }: Props & { entry: AdvPageEntry; page?: CardPage }) {
  const blocks = page?.blocks ?? [];
  const lede = blocks.find((b) => b.kind === "about");
  let i = 0;
  return (
    <>
      <Masthead slug={entry.slug} x={x} chrome={chrome} name={c.name} kicker={x.t(c.trade)} title={x.t(entry.label)} image={c.hm.photo?.src ?? c.photos[0]}
        lede={lede && lede.kind === "about" ? x.t(firstSentence(lede.body)) : undefined} trail={[{ label: x.t(entry.label) }]} />
      {blocks.map((b) => <Block key={b.id} b={b} x={x} c={c} i={i++} />)}
      <div className="gb-share adv-wrap adv-wide"><ShareBtn x={x} title={`${x.t(entry.label)} — ${c.name}`} /></div>
      {has("cta") && slot("cta", i++)}
    </>
  );
}

export const MORE_CSS = `
/* Story sections (lib/types.ts "story") */
.st-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s4);margin:0;padding:0;list-style:none}
@media (min-width:760px){.st-stats{grid-template-columns:repeat(4,1fr)}}
.st-stats li{display:flex;flex-direction:column;gap:.35rem;padding:var(--s3) 0;border-top:1px solid var(--hero-line,rgba(255,255,255,.18))}
.st-stats b{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.9rem,4vw,3rem);line-height:1;letter-spacing:var(--display-tr);color:var(--hero-text,#fff)}
.st-stats span{font-size:var(--t-meta);color:var(--hero-muted,rgba(255,255,255,.72))}
.st-tag{display:inline-block;align-self:flex-start;margin-bottom:.55rem;padding:.25rem .65rem;border-radius:var(--r-pill);background:var(--accent-soft);color:var(--accent);font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.st-bento{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--s4);margin:0;padding:0;list-style:none}
@media (min-width:860px){.st-bento{grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:minmax(150px,auto)}
 .st-bento li:nth-child(1){grid-column:span 4;grid-row:span 2}.st-bento li:nth-child(2){grid-column:span 2;grid-row:span 2}
 .st-bento li:nth-child(3){grid-column:span 2;grid-row:span 2}.st-bento li:nth-child(4){grid-column:span 4;grid-row:span 2}
 .st-bento li:nth-child(n+5){grid-column:span 3;grid-row:span 2}
 .st-bento li:last-child:nth-child(odd){grid-column:1/-1}
 .st-bento[data-n="2"] li:nth-child(n){grid-column:span 3}
 .st-bento[data-n="4"] li:nth-child(4){grid-column:span 4}}
.st-bento li{position:relative;display:flex;flex-direction:column;justify-content:flex-end;min-height:240px;overflow:hidden;border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper-2,var(--paper));transition:transform .2s ease,box-shadow .2s ease}
.st-bento li:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(15,23,42,.12)}
.st-bento li img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .7s ease}
.st-bento li:hover img{transform:scale(1.04)}
.st-bento li.has-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.72) 100%)}
.st-bento .st-copy{position:relative;z-index:1;padding:var(--s5)}
.st-bento li.has-pic .st-copy b,.st-bento li.has-pic .st-copy p{color:#fff}
.st-bento li.has-pic .st-tag{background:rgba(255,255,255,.18);color:#fff;backdrop-filter:blur(6px)}
.st-bento b{display:block;font-family:var(--font-display);font-weight:var(--display-w);font-size:1.35rem;line-height:1.15}
.st-bento p{margin:.4rem 0 0;color:var(--muted);font-size:var(--t-meta);line-height:1.5;max-width:46ch}
.st-flow{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--s4);margin:0;padding:0;list-style:none;position:relative}
@media (min-width:860px){.st-flow{grid-template-columns:repeat(var(--n,5),minmax(0,1fr))}.st-flow::before{content:"";position:absolute;left:22px;right:calc((100% - (var(--n,5) - 1) * var(--s4,1.5rem)) / var(--n,5) - 22px);top:22px;height:2px;background:linear-gradient(90deg,var(--accent),var(--accent-soft))}}
.st-flow li{position:relative;display:flex;flex-direction:column;gap:.5rem;padding:0 0 var(--s3)}
.st-flow .st-num{position:relative;z-index:1;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--accent);color:var(--on-accent,#fff);font-weight:700;box-shadow:0 0 0 6px var(--paper)}
.st-flow img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r-tile);margin-top:.4rem}
.st-flow b{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.1rem;line-height:1.2}
.st-flow p{margin:0;color:var(--muted);font-size:var(--t-meta);line-height:1.5}
.st-split{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--s4);align-items:stretch}
@media (min-width:860px){.st-split{grid-template-columns:1fr auto 1.2fr}}
.st-split>div:not(.st-arrow),.st-after>div{display:flex;flex-direction:column;padding:var(--s5);border-radius:var(--r-card);border:1px solid var(--line)}
.st-before{background:var(--paper)}.st-before b{color:var(--muted)}
.st-after{display:grid;gap:var(--s3);padding:0!important;border:0!important}
.st-after>div{background:var(--accent-soft);border-color:transparent}
.st-split b{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.3rem;line-height:1.2}
.st-split ul{margin:.6rem 0 0;padding-left:1.1rem;color:var(--muted);font-size:var(--t-meta);line-height:1.7}
.st-arrow{display:none}
@media (min-width:860px){.st-arrow{display:grid;place-items:center;font-size:2rem;color:var(--accent)}}
/* ---- about ---- */
.ab-why{display:grid;gap:0;margin:0;padding:0;list-style:none;border-top:1px solid var(--line)}
@media (min-width:760px){.ab-why{grid-template-columns:repeat(2,1fr);column-gap:clamp(2rem,6vw,6rem)}}
.ab-why li{display:grid;grid-template-columns:auto 1fr;gap:var(--s5);align-items:baseline;padding:clamp(1.1rem,2.4vw,1.75rem) 0;border-bottom:1px solid var(--line)}
.ab-n{font-family:var(--font-display);font-size:clamp(1.8rem,3.4vw,2.6rem);line-height:1;color:var(--accent)}
.ab-why p{margin:0;font-family:var(--font-display);font-size:clamp(1.15rem,2vw,1.55rem);line-height:1.25;font-weight:var(--display-w);text-wrap:balance}
.site:lang(hi) .ab-why p{line-height:1.45;font-weight:var(--display-w-hi)}
.ab-owner{display:grid;gap:clamp(1.5rem,4vw,4rem);align-items:center}
@media (min-width:800px){.ab-owner{grid-template-columns:minmax(0,.7fr) minmax(0,1fr)}}
.ab-owner-pic{position:relative;aspect-ratio:4/5;max-width:420px;border-radius:var(--r-tile);overflow:hidden;background:var(--accent-soft)}
.ab-strip-head{display:flex;flex-wrap:wrap;align-items:end;justify-content:space-between;gap:var(--s4)}
.ab-strip{display:flex;gap:var(--s3);margin:0;padding:0;list-style:none;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none}
.ab-strip::-webkit-scrollbar{display:none}
.ab-strip li{flex:none;width:clamp(180px,22vw,300px);scroll-snap-align:start}
.ab-strip button{display:block;position:relative;width:100%;aspect-ratio:3/4;padding:0;border:0;border-radius:var(--r-card);overflow:hidden;cursor:zoom-in;background:var(--accent-soft)}
.ab-strip .adv-photo{transition:transform .9s cubic-bezier(.2,.7,.2,1)}.ab-strip button:hover .adv-photo{transform:scale(1.05)}
/* ---- gallery ---- */
.gl{padding-block:clamp(1.5rem,4vw,3rem) var(--section-pad);background:var(--paper)}
.gl-albums{margin-bottom:var(--s6)}
.site .gl-albums{justify-content:flex-start}
.gl-albums a{flex:none;display:inline-flex;align-items:center;gap:.5em;min-height:44px;padding:0 1.1em;border:1px solid var(--line);border-radius:var(--r-pill);background:var(--paper);color:var(--ink);font-size:14px;font-weight:500;text-decoration:none;transition:border-color .25s}
.gl-albums a small{font-size:11.5px;opacity:.6}.gl-albums a:hover{border-color:var(--ink)}
.gl-album{scroll-margin-top:96px}.gl-album+.gl-album{margin-top:var(--s7,3.5rem)}
.gl-album-h{display:flex;flex-wrap:wrap;align-items:baseline;gap:.25em .6em;margin:0 0 var(--s4);font-size:clamp(1.2rem,2.4vw,1.6rem);font-weight:600;line-height:1.2;overflow-wrap:anywhere}
.gl-album-h small{font-size:13px;font-weight:500;opacity:.6}
.gl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s3);margin:0;padding:0;list-style:none}
.gl-grid li{position:relative;min-width:0;animation:cg-in .7s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0ms)}
.gl-grid button{position:relative;display:block;width:100%;height:100%;padding:0;border:0;overflow:hidden;cursor:zoom-in;border-radius:var(--r-card);background:var(--accent-soft)}
.gl-grid .adv-photo{transition:transform 1s cubic-bezier(.2,.7,.2,1)}.gl-grid button:hover .adv-photo{transform:scale(1.06)}
.gl-cap{position:absolute;left:0;right:0;bottom:0;padding:2.2em 1em .9em;background:linear-gradient(transparent,rgba(0,0,0,.62));color:#fff;font-size:13.5px;font-weight:500;text-align:left;transform:translateY(100%);transition:transform .4s cubic-bezier(.2,.7,.2,1)}
.gl-grid button:hover .gl-cap,.gl-grid button:focus-visible .gl-cap{transform:none}
@media (hover:none){.gl-cap{display:none}}
.gl-grid[data-mode=grid] li{aspect-ratio:4/5}
.gl-grid[data-mode=mosaic]{grid-auto-rows:clamp(130px,34vw,200px);grid-auto-flow:dense}
.gl-grid[data-mode=mosaic] li:nth-child(6n+1){grid-column:span 2;grid-row:span 2}
.gl-grid[data-mode=mosaic] li:nth-child(6n+4){grid-row:span 2}
.gl-grid[data-mode=mosaic] li:nth-child(6n+5){grid-column:span 2}
.gl-grid[data-mode=columns]{display:block;columns:2;column-gap:var(--s3)}
.gl-grid[data-mode=columns] li{break-inside:avoid;margin-bottom:var(--s3)}
.gl-grid[data-mode=columns] li:nth-child(4n+1){aspect-ratio:3/4}.gl-grid[data-mode=columns] li:nth-child(4n+2){aspect-ratio:1/1}.gl-grid[data-mode=columns] li:nth-child(4n+3){aspect-ratio:4/5}.gl-grid[data-mode=columns] li:nth-child(4n){aspect-ratio:5/4}
@media (min-width:760px){.gl-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--s4)}.gl-grid[data-mode=mosaic]{grid-auto-rows:clamp(170px,19vw,280px)}.gl-grid[data-mode=columns]{columns:3;column-gap:var(--s4)}.gl-grid[data-mode=columns] li{margin-bottom:var(--s4)}}
/* Two columns: the tall tile and the two-wide one cannot share a row, which left a hole beside the tall tile on every page of 6 or more
   photos; here every tile is one cell after the big first one and a lone last tile takes the row (16 Oct 2026 QA). */
@media (max-width:759px){.gl-grid[data-mode=mosaic] li:nth-child(6n+4){grid-row:auto}.gl-grid[data-mode=mosaic] li:nth-child(6n+5){grid-column:auto}.gl-grid[data-mode=mosaic] li:last-child:nth-child(even){grid-column:span 2}}
@media (min-width:1100px){.gl-grid[data-n="4"][data-mode=grid],.gl-grid[data-n="4"][data-mode=mosaic]{grid-template-columns:repeat(4,minmax(0,1fr))}.gl-grid[data-n="4"][data-mode=columns]{columns:4}}
/* ---- contact ---- */
.ct{padding-block:clamp(1.5rem,4vw,3rem) var(--section-pad);background:var(--paper)}
.ct-grid{display:grid;gap:clamp(1.5rem,4vw,4rem);align-items:start}
@media (min-width:960px){.ct-grid{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr)}.ct-form{position:sticky;top:84px}}
.ct-left{display:grid;gap:var(--s4)}
.ct-open .open-dot{flex:none;width:8px;height:8px;border-radius:50%;background:#1f9d57}
.ct-open[data-state=closed] .open-dot{background:var(--muted)}
.ct-open{display:inline-flex;align-items:center;gap:.6em;padding:.55em 1em;border:1px solid var(--line);border-radius:var(--r-pill);font-size:var(--t-meta);font-weight:600}
.ct-reach{display:grid;gap:var(--s3);margin:0;padding:0;list-style:none}
.ct-reach a{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:var(--s4);padding:var(--s4) var(--s5);border:1px solid var(--line);border-radius:var(--r-card);color:var(--ink);text-decoration:none;background:var(--paper);transition:border-color .25s,transform .35s cubic-bezier(.2,.7,.2,1),background .25s}
.ct-reach a:hover{border-color:var(--ink);transform:translateY(-2px)}
.ct-reach a[data-wa]{background:color-mix(in srgb,var(--wa) 68%,#000);border-color:transparent;color:#fff}
.ct-ic{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:var(--accent-soft);color:var(--accent)}
.ct-reach a[data-wa] .ct-ic{background:rgba(255,255,255,.2);color:#fff}
.ct-tx{display:grid;gap:2px;min-width:0}.ct-tx small{font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.7}.ct-tx b{font-weight:600;font-size:1.05rem;overflow:hidden;text-overflow:ellipsis}
.ct-card{display:grid;gap:var(--s3);justify-items:start;padding:var(--s5) var(--s6);border-radius:var(--r-card);background:var(--paper-2)}
.ct-card .kicker{margin:0}.ct-card address{font-style:normal;font-family:var(--font-display);font-size:clamp(1.3rem,2.4vw,1.8rem);line-height:1.25}
.ct-note{margin:0;color:var(--muted)}
.ct-hours{width:100%;border-collapse:collapse;font-size:var(--t-body);font-variant-numeric:tabular-nums}
.ct-hours th,.ct-hours td{padding:.7em 0;border-bottom:1px solid var(--line);text-align:left;font-weight:500}
.ct-hours td{text-align:right;color:var(--muted)}
.ct-hours tr:last-child th,.ct-hours tr:last-child td{border-bottom:0}
.ct-hours tr[data-today] th,.ct-hours tr[data-today] td{color:var(--ink);font-weight:700}
.ct-hours em{margin-left:.7em;padding:.2em .6em;border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent);font-style:normal;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.ct-formcard{padding:clamp(1.5rem,3vw,2.5rem);border-radius:var(--r-tile);background:var(--paper-2);border:1px solid var(--line)}
.ct-formcard h2{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.8rem,3.4vw,2.6rem);line-height:1.05;letter-spacing:var(--display-tr);margin:0 0 var(--s2)}
.ct-formcard>p{margin:0 0 var(--s5);color:var(--muted)}
.ct-map{padding-bottom:var(--section-pad);background:var(--paper)}
/* width:100% is what stops aspect-ratio + min-height from deriving a 600px width: the map was wider than a phone and its address pill ran off the edge (16 Oct 2026 QA). */
.ct-mapbox{position:relative;width:100%;aspect-ratio:16/8;min-height:300px;border-radius:var(--r-tile);overflow:hidden;background:var(--accent-soft);border:1px solid var(--line)}
/* fit-content capped to the frame: max-content let a long address run past the phone's right edge (16 Oct 2026 QA). */
.ct-pin{position:absolute;left:16px;bottom:16px;width:fit-content;max-width:calc(100% - 32px);display:flex;align-items:center;gap:.7em;padding:.8em 1.1em;border-radius:var(--r-card);background:var(--paper);color:var(--ink);font-size:14px;font-weight:600;text-decoration:none;box-shadow:var(--e-1)}
.ct-pin svg{flex:none;color:var(--accent)}.ct-pin span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ct-mapbox iframe{position:absolute;inset:0;width:100%;height:100%;border:0;filter:saturate(.85) contrast(1.02)}
/* ---- updates ---- */
.up{padding-block:clamp(1.5rem,4vw,3rem) var(--section-pad);background:var(--paper)}
.up-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(1.5rem,3vw,2.5rem) var(--gap);margin:0;padding:0;list-style:none}
@media (min-width:900px){.up-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.up-grid li{display:grid;gap:var(--s2);align-content:start;animation:cg-in .7s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0ms)}
.up-pic{position:relative;display:block;aspect-ratio:4/5;padding:0;border:0;border-radius:var(--r-card);overflow:hidden;cursor:zoom-in;background:var(--accent-soft)}
.up-grid .kicker{margin:var(--s3) 0 0}
.up-grid h3{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.25rem;line-height:1.15;margin:0}
.up-cap{margin:0;font-size:var(--t-meta);color:var(--muted);line-height:1.5}
/* ---- other pages, block by block ---- */
.gb-prose{max-width:62ch;font-size:var(--t-sub)}
.gb-ticks{display:grid;gap:var(--s3);margin:0;padding:0;list-style:none;max-width:56rem}
@media (min-width:760px){.gb-ticks{grid-template-columns:1fr 1fr;column-gap:var(--s7)}}
.gb-ticks li{display:grid;grid-template-columns:auto 1fr;gap:var(--s3);font-size:var(--t-body);line-height:1.5}
.gb-ticks li span{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--accent-soft);color:var(--accent)}
/* key points in the design's own dress, on the page's own grid: the heading on the left, the points beside it */
.gb-hl .gb-ticks{max-width:none;align-content:start}
.gb-hl .gb-ticks li{align-items:center}
.gb-ticks[data-v=rule]{gap:0}
.gb-ticks[data-v=rule] li{padding:var(--s4) 0;border-top:1px solid var(--line)}
.gb-ticks[data-v=cards]{gap:var(--s3)}
.gb-ticks[data-v=cards] li{padding:var(--s4) var(--s5);border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper)}
.gb-ticks[data-v=chips]{display:flex;flex-wrap:wrap;gap:var(--s3)}
.gb-ticks[data-v=chips] li{padding:.6rem 1.1rem .6rem .7rem;border-radius:999px;background:var(--accent-soft);font-size:var(--t-meta);font-weight:500}
.gb-ticks[data-v=chips] li span{background:var(--paper)}
@media (min-width:900px){.gb-hl>.adv-wrap{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:clamp(2rem,5vw,5rem);align-items:start}.gb-hl .gb-ticks[data-v=rule]{column-gap:var(--s7)}}
/* four cards never leave one alone on a row of its own: two and two (or four across for the short ones) */
@media (min-width:900px){.gb-cards:has(>:nth-child(4):last-child),.gb-show:has(>:nth-child(4):last-child){grid-template-columns:repeat(2,1fr)}.gb-steps:has(>:nth-child(4):last-child){grid-template-columns:repeat(4,1fr)}}
.gb-steps,.gb-cards{display:grid;gap:var(--s4);margin:0;padding:0;list-style:none;counter-reset:g}
@media (min-width:760px){.gb-steps,.gb-cards{grid-template-columns:repeat(3,1fr);gap:var(--s5)}}
.gb-steps li,.gb-cards li{position:relative;padding:var(--s5);border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper);counter-increment:g}
.gb-steps li::before{content:counter(g,decimal-leading-zero);display:block;margin-bottom:var(--s3);font-family:var(--font-display);font-size:2rem;color:var(--accent)}
.gb-steps li b,.gb-cards li b{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.25rem;line-height:1.2}
.gb-steps li p,.gb-cards li p{margin:var(--s2) 0 0;color:var(--muted);font-size:var(--t-meta);line-height:1.55}
.gb-quotes{display:grid;gap:var(--s5);margin:0;padding:0;list-style:none}
@media (min-width:760px){.gb-quotes{grid-template-columns:repeat(3,1fr)}}
.gb-quotes li{padding:var(--s6);border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper)}
.gb-quotes blockquote{margin:var(--s4) 0;font-family:var(--font-display);font-size:1.2rem;line-height:1.35}
.gb-quotes cite{font-style:normal;font-size:var(--t-meta);color:var(--muted)}
.gb-faq{max-width:52rem;border-top:1px solid var(--line)}
.gb-faq details{border-bottom:1px solid var(--line);padding:var(--s4) 0}
.gb-faq summary{cursor:pointer;font-family:var(--font-display);font-size:clamp(1.15rem,2vw,1.5rem);line-height:1.25;list-style:none;display:flex;justify-content:space-between;gap:var(--s4)}
.gb-faq summary::-webkit-details-marker{display:none}
.gb-faq summary::after{content:"+";font-family:var(--font-text);font-size:1.5rem;color:var(--accent);transition:transform .3s}
.gb-faq details[open] summary::after{transform:rotate(45deg)}
.gb-faq p{margin:var(--s3) 0 0;color:var(--muted);max-width:62ch;line-height:1.6}
.gb-code{margin:var(--s4) 0;font-size:var(--t-sub)}.gb-code b{padding:.2em .7em;border:1px dashed currentColor;border-radius:var(--r-ctl);letter-spacing:.08em}
.gb-table{overflow-x:auto;border:1px solid var(--line);border-radius:var(--r-card)}
.gb-table table{width:100%;border-collapse:collapse;font-size:var(--t-body);min-width:480px}
.gb-table th,.gb-table td{padding:.9em 1.1em;text-align:left;border-bottom:1px solid var(--line)}
.gb-table thead th{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);background:var(--paper-2)}
.gb-table td[data-hl]{font-weight:700;color:var(--accent)}.gb-table tr:last-child td,.gb-table tr:last-child th{border-bottom:0}
/* a lone button ("See all services") belongs to the section above it: it sits in that section's own foot, not in a strip of its own a
   whole section's padding below (review of twelve designs, 24 Nov 2026: too much empty room round these buttons) */
.gb-lonebtn{position:relative;z-index:1;text-align:center;margin-top:calc(var(--section-pad) * -.55);padding-block:0 calc(var(--section-pad) * .3)}
/* the section under it is tinted: that section's edge (a wave, an arc, a slant — theme.ts) grows up over whatever is above it, and it
   rose over the button (owner, 21 Dec 2026, astroauragurukul.com: "View all courses — ye portion overlap dikh raha hai") */
[data-blk]:has(>.gb-lonebtn):has(+[data-blk]>.adv-sec:is([data-tone=ink],[data-tone=alt]))>.gb-lonebtn,.gb-lonebtn:has(+.adv-sec:is([data-tone=ink],[data-tone=alt])){padding-bottom:calc(var(--edge,0px) + var(--s5))}
.gb-form{max-width:36rem}
/* on a wide screen the form no longer sits in the left third with the rest of the row empty (review of the Contact page in twelve
   designs, 25 Nov 2026): the heading and its line on the left, the form as a card on the right */
@media (min-width:900px){.gb-form{max-width:none;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(2rem,5vw,5rem);align-items:start}.gb-form>:last-child{padding:clamp(1.25rem,2.5vw,2rem);border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper)}}
.gb-form-ways{display:none}
@media (min-width:900px){
.gb-form-ways{display:grid;gap:var(--s3);margin:var(--s6) 0 0;padding:var(--s5) 0 0;list-style:none;border-top:1px solid var(--line);max-width:22rem}
.gb-form-ways a{display:flex;align-items:center;gap:var(--s4);color:inherit;text-decoration:none}
.gb-form-ways i{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:50%;background:var(--accent-soft);color:var(--accent);font-style:normal}
.gb-form-ways i svg{width:20px;height:20px}
.gb-form-ways span{display:grid;line-height:1.25}
.gb-form-ways small{font-size:var(--t-meta,.8rem);color:var(--muted);letter-spacing:.04em}
.gb-form-ways b{font-size:1.1rem;font-weight:600;font-variant-numeric:tabular-nums}
.gb-form-ways a:hover b{color:var(--accent)}
.gb-vid{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:clamp(2rem,5vw,5rem);align-items:center}
.gb-vid .adv-head{margin-bottom:var(--s4)}
.gb-vid[data-solo]{display:block;max-width:calc(72svh * 16 / 9);margin-inline:auto}
}
@media (max-width:899px){.gb-vid-words>.adv-body{margin-bottom:var(--s4)}}
.gb-hours{max-width:34rem}.gb-addr{font-style:normal;margin-bottom:var(--s4);font-size:var(--t-sub)}
.gb-show{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s5);margin:0;padding:0;list-style:none}
@media (min-width:900px){.gb-show{grid-template-columns:repeat(3,1fr)}}
.gb-show li div{position:relative;aspect-ratio:4/3;border-radius:var(--r-card);overflow:hidden;margin-bottom:var(--s3);background:var(--accent-soft)}
.gb-show b{display:block;font-family:var(--font-display);font-weight:var(--display-w);font-size:1.2rem}.gb-show span{color:var(--muted);font-size:var(--t-meta)}
/* The page's Share button sits under its last section, not in a band of its own (owner, 21 Dec 2026: the gaps round it). */
.gb-share{position:relative;margin-top:calc(var(--section-pad) * -.55);padding-bottom:var(--s5)}
`;
