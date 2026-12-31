// The business's catalogue: every product of the website on one page, each with its photo, price and "Ask on WhatsApp", and a button
// that prints it or saves it as a PDF (src/lib/catalogue.ts). At /c/<user>/catalogue, and /catalogue on the owner's own domain.
// When the card has its OWN page of that name, or has no products, the address shows what it showed before.
import type { Metadata } from "next";
import { fetchCardPaused } from "@/lib/supabase/public";
import { askText, catalogueOf } from "@/lib/catalogue";
import { waNumber } from "@/components/jewellery/catalogue";
import { PrintButton } from "@/components/jewellery/print-button";
import { CardPageView, addresses, cardMetadata, loadCard } from "../render";

type P = { params: Promise<{ username: string }>; searchParams: Promise<{ view?: string }> };

async function catalogueCard(username: string) {
  const card = await loadCard(username);
  if (!card || card.pages.some((p) => p.slug === "catalogue")) return null;
  if (await fetchCardPaused(card.username)) return null;
  const cat = catalogueOf(card);
  return cat.count ? { card, cat } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { username } = await params;
  const got = await catalogueCard(username);
  if (!got) return cardMetadata(username, "catalogue");
  const { card, cat } = got, hi = card.language === "hi", name = card.company || card.name;
  const { home } = await addresses(card);
  const city = card.seo?.city ? `, ${card.seo.city}` : "";
  return {
    title: { absolute: hi ? `${name} – कैटलॉग${city}` : `${name} – Catalogue${city}` },
    description: (hi ? `${name} के ${cat.count} products, फ़ोटो और दाम के साथ: ` : `${cat.count} products from ${name}, with photos and prices: `) + cat.groups.flatMap((g) => g.items).slice(0, 6).map((i) => i.name).join(", "),
    alternates: { canonical: `${home}/catalogue` },
  };
}

export default async function Page({ params, searchParams }: P) {
  const { username } = await params;
  const got = await catalogueCard(username);
  if (!got) return <CardPageView username={username} slug="catalogue" viewParam={(await searchParams).view} />;
  const { card, cat } = got, hi = card.language === "hi", name = card.company || card.name;
  const { linkBase, home } = await addresses(card);
  const theme = /^#[0-9a-f]{6}$/i.test(card.themeColor ?? "") ? card.themeColor : "#1f2a44";
  const wa = waNumber(card), back = linkBase || "/";
  const phone = String((card.links ?? []).find((l) => l.type === "phone")?.value ?? "").trim();
  return (
    <main lang={hi ? "hi" : "en"} className="min-h-screen bg-white text-[#1d2433] print:text-black">
      <style>{`@page{margin:10mm} @media print{.cat-item{break-inside:avoid}}`}</style>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
        <header className="flex flex-wrap items-end gap-3 border-b pb-4" style={{ borderColor: `${theme}33` }}>
          <div className="min-w-0 flex-1">
            <a href={back} className="inline-flex min-h-[44px] items-center text-[15px] font-semibold print:hidden" style={{ color: theme }}>← {name}</a>
            <h1 className="text-[26px] font-bold leading-tight sm:text-[32px]">{name}</h1>
            <p className="mt-1 text-[15px] text-[#5a6275]">{hi ? `कैटलॉग · ${cat.count} products` : `Catalogue · ${cat.count} products`}{card.seo?.city ? ` · ${card.seo.city}` : ""}</p>
            <p className="mt-1 hidden text-[13px] text-[#5a6275] print:block">{[phone, home.replace(/^https?:\/\//, "")].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="print:hidden"><PrintButton label={hi ? "प्रिंट / PDF सेव करें" : "Print / Save PDF"} /></div>
        </header>
        {cat.groups.map((g, gi) => (
          <section key={gi} className="mt-6">
            {g.name ? <h2 className="mb-3 text-[19px] font-bold" style={{ color: theme }}>{g.name}</h2> : cat.groups.length > 1 ? <h2 className="mb-3 text-[19px] font-bold" style={{ color: theme }}>{hi ? "और भी" : "More"}</h2> : null}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3">
              {g.items.map((it) => (
                <li key={it.slug} className="cat-item flex flex-col overflow-hidden rounded-2xl border bg-white" style={{ borderColor: `${theme}33` }}>
                  <a href={`${linkBase}/${it.slug}`} className="relative block aspect-square w-full" style={{ background: `${theme}10` }}>
                    {it.photo
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={it.photo} alt={it.name} loading="lazy" className="h-full w-full object-cover" />
                      : <span aria-hidden className="flex h-full w-full items-center justify-center text-4xl font-bold" style={{ color: `${theme}66` }}>{it.name.slice(0, 1).toUpperCase()}</span>}
                    {it.badge && <span className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: theme, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>{it.badge}</span>}
                  </a>
                  <div className="flex flex-1 flex-col p-3">
                    <h3 className="text-[15px] font-semibold leading-snug"><a href={`${linkBase}/${it.slug}`}>{it.name}</a></h3>
                    {it.desc && <p className="mt-1 text-[13px] leading-snug text-[#5a6275]">{it.desc}</p>}
                    {(it.price || it.mrp) && <p className="mt-1.5 text-[15px] font-bold">{it.price || it.mrp}{it.price && it.mrp && <span className="ml-1.5 text-[13px] font-normal text-[#8a90a0] line-through">{it.mrp}</span>}</p>}
                    {wa && <a href={`https://wa.me/${wa}?text=${encodeURIComponent(askText(it.name, "", hi))}`} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex min-h-[44px] items-center justify-center rounded-xl pt-0 text-[14px] font-semibold text-white print:hidden" style={{ background: "#128c4a", marginTop: 10 }}>{hi ? "WhatsApp पर पूछें" : "Ask on WhatsApp"}</a>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <footer className="mt-8 border-t pt-4 text-[13px] text-[#5a6275]" style={{ borderColor: `${theme}33` }}>
          {hi ? "दाम और उपलब्धता बदल सकते हैं; पक्का करने के लिए पूछ लें।" : "Prices and availability can change; ask to confirm."}
        </footer>
      </div>
    </main>
  );
}
