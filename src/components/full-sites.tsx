// The complete websites (lib/template-sites.ts) as a wall of real pages: a big photograph, the name of the work, one tap to the site
// itself. Used on /templates and on the home page. card.jpg = the banner cut tall around its subject (600 × 800, 25–60 KB).
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { TemplateLite } from "@/lib/template-lite";

export function FullSites({ items }: { items: TemplateLite[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items.map((t) => (
        <Link key={t.key} href={`/templates/${t.key}/site`} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-surface2 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-float">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={t.cover.replace(/\/hero\.jpg$/, "/card.jpg")} alt="" width={600} height={800} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
          <span className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 35%, ${t.accent}cc 78%, ${t.accent} 100%)` }} />
          <span className="absolute inset-x-0 bottom-0 p-3.5 text-white sm:p-4">
            <b className="block text-[15px] font-semibold leading-tight sm:text-lg">{t.full}</b>
            <span className="mt-0.5 block text-[12px] opacity-90 sm:text-[13px]">{t.pages} pages, ready to use</span>
            <span className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] font-semibold">See website <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
          </span>
        </Link>
      ))}
    </div>
  );
}
