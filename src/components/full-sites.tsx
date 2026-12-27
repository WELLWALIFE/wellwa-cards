// The complete websites (lib/template-sites.ts, lib/template-full) as what they are: a browser window with a picture of the real page in it,
// one tap to the site itself. Used on /templates and, as a line that moves by itself, on the home page (site-strip.tsx).
import Link from "next/link";
import { ArrowRight, Globe } from "lucide-react";
import { shotOf, type TemplateLite } from "@/lib/template-lite";

export function SiteWindow({ t, eager = false }: { t: TemplateLite; eager?: boolean }) {
  return (
    <Link href={`/templates/${t.key}/site`} aria-label={`${t.full} website, sample`} className="group block overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition-all hover:-translate-y-1 hover:border-brand hover:shadow-float">
      <span className="flex h-8 items-center gap-1.5 border-b border-border bg-surface2 px-3" aria-hidden>
        <i className="h-2 w-2 rounded-full bg-[#ff5f57]" /><i className="h-2 w-2 rounded-full bg-[#febc2e]" /><i className="h-2 w-2 rounded-full bg-[#28c840]" />
        <span className="ml-2 h-4 flex-1 rounded-full bg-surface" />
      </span>
      <span className="relative block aspect-[8/5] overflow-hidden bg-surface2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shotOf(t.key)} alt="" width={720} height={450} loading={eager ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]" />
      </span>
      <span className="flex items-center gap-3 px-4 py-3.5">
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold text-ink">{t.full}</b>
          <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand-ink"><Globe className="h-3.5 w-3.5" /> Website · {t.pages} pages</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-ink">Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
      </span>
    </Link>
  );
}

export function FullSites({ items }: { items: TemplateLite[] }) {
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((t, i) => <SiteWindow key={t.key} t={t} eager={i < 3} />)}</div>;
}
