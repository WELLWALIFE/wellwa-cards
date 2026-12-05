// The business's own Privacy / Terms / Refund page (lib/site-legal.ts), at /c/<user>/<kind> and /<kind> on the owner's own domain.
// Only with SITE_LEGAL=1; without it (or when the card has its OWN page at that address) the address shows what it showed before.
// Not a template notice on the page: the visitor reads the business's policy. The owner is told in the app (Share → Print & policy)
// that it is written from the card's details and that the business is responsible for its own policy.
import type { Metadata } from "next";
import { fetchCardPaused, fetchCardTracking } from "@/lib/supabase/public";
import { LEGAL_KINDS, LEGAL_LABEL, legalDoc, legalFacts, legalPagesOn, legalTitle, type LegalKind } from "@/lib/site-legal";
import { CardPageView, addresses, cardMetadata, loadCard } from "./render";

type Params = Promise<{ username: string }>;
type Search = Promise<{ lang?: string; view?: string }>;

const langOf = (asked: string | undefined, cardLang: string | undefined): "en" | "hi" =>
  asked === "hi" || asked === "en" ? asked : cardLang === "hi" ? "hi" : "en";

/** The card, when this address is its legal page (switch on, the card exists and is not paused, no own page of that name). */
async function legalCard(username: string, kind: LegalKind) {
  if (!legalPagesOn()) return null;
  const card = await loadCard(username);
  if (!card || card.pages.some((p) => p.slug === kind)) return null;
  if (await fetchCardPaused(card.username)) return null;
  return card;
}

export async function legalMetadata(kind: LegalKind, params: Params, search: Search): Promise<Metadata> {
  const { username } = await params;
  const card = await legalCard(username, kind);
  if (!card) return cardMetadata(username, kind);
  const lang = langOf((await search).lang, card.language);
  const { home, brand } = await addresses(card);
  const f = legalFacts(card, { host: brand?.name });
  return {
    title: { absolute: legalTitle(kind, f, lang) },
    description: legalDoc(kind, f, lang).lede,
    alternates: { canonical: `${home}/${kind}` },
    // A policy page is thin and the same shape on every site: kept out of search, its links still followed.
    robots: { index: false, follow: true },
  };
}

export async function LegalPage({ kind, params, search }: { kind: LegalKind; params: Params; search: Search }) {
  const { username } = await params;
  const sp = await search;
  const card = await legalCard(username, kind);
  // Not a legal page here: the address shows what it showed before (the card's own page of that name, or its home / 404).
  if (!card) return <CardPageView username={username} slug={kind} viewParam={sp.view} />;
  const lang = langOf(sp.lang, card.language);
  const hi = lang === "hi";
  const { brand, linkBase } = await addresses(card);
  const tracking = await fetchCardTracking(card.username).catch(() => null);
  const f = legalFacts(card, { host: brand?.name, tracking: !!tracking && Object.values(tracking).some(Boolean) });
  const doc = legalDoc(kind, f, lang);
  const theme = /^#[0-9a-f]{6}$/i.test(card.themeColor ?? "") ? card.themeColor : "#1f2a44";
  const home = linkBase || "/";
  const other = hi ? "en" : "hi";
  return (
    <main lang={lang} className="min-h-screen bg-white text-[#1d2433]">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:py-12">
        <a href={home} className="inline-flex min-h-[44px] items-center text-[15px] font-semibold" style={{ color: theme }}>← {f.business}</a>
        <h1 className="mt-4 text-[28px] font-bold leading-tight">{doc.title}</h1>
        <p className="mt-2 text-[15px] text-[#5a6275]">{doc.lede}</p>
        <a href={`?lang=${other}`} className="mt-2 inline-flex min-h-[44px] items-center text-[15px] underline" hrefLang={other}>{hi ? "Read in English" : "हिन्दी में पढ़ें"}</a>
        {doc.sections.map((s) => (
          <section key={s.h} className="mt-7">
            <h2 className="text-[19px] font-bold">{s.h}</h2>
            {s.p.map((p, i) => <p key={i} className="mt-2 text-[16px] leading-relaxed">{p}</p>)}
          </section>
        ))}
        {doc.contact.length > 0 && (
          <section className="mt-8 rounded-2xl border border-[#e3e6f2] p-5">
            <h2 className="text-[17px] font-bold">{hi ? "संपर्क" : "Contact"}</h2>
            <ul className="mt-2 space-y-1 text-[15px] break-words">{doc.contact.map((c) => <li key={c}>{c}</li>)}</ul>
          </section>
        )}
        <nav className="mt-8 flex flex-wrap gap-x-5 text-[15px]" aria-label={hi ? "नीतियाँ" : "Policies"}>
          {LEGAL_KINDS.filter((k) => k !== kind).map((k) => (
            <a key={k} href={`${linkBase}/${k}${hi ? "?lang=hi" : ""}`} className="inline-flex min-h-[44px] items-center underline">{LEGAL_LABEL[k][lang]}</a>
          ))}
        </nav>
      </div>
    </main>
  );
}
