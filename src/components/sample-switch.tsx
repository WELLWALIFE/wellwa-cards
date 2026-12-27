// "Website | Visiting card" on every sample (owner, 27 Dec 2026: one picture opened a website, the next a visiting card, and nobody could
// tell which). The one that is open is filled; the other opens the same line of work in the other form.
import Link from "next/link";
import { Contact, Globe } from "lucide-react";

export function SampleSwitch({ on, siteHref, cardHref, hi = false, dark = false, wide = false }: { on: "site" | "card"; siteHref: string; cardHref: string; hi?: boolean; dark?: boolean; wide?: boolean }) {
  const item = (active: boolean) => `inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition ${wide ? "flex-1" : ""} ${
    dark ? (active ? "bg-white text-[#0b1230]" : "text-white/85 hover:bg-white/15") : active ? "bg-brand text-white" : "text-muted hover:text-ink"}`;
  return (
    <nav aria-label={hi ? "क्या देखना है" : "What to look at"} className={`${wide ? "flex" : "inline-flex shrink-0"} gap-1 rounded-xl p-1 ${dark ? "bg-white/10" : "bg-surface2"}`}>
      <Link href={siteHref} aria-current={on === "site" ? "page" : undefined} className={item(on === "site")}><Globe className="h-4 w-4" /> Website</Link>
      <Link href={cardHref} aria-current={on === "card" ? "page" : undefined} className={item(on === "card")}><Contact className="h-4 w-4" /> <span className={wide ? "" : "hidden sm:inline"}>Visiting&nbsp;card</span>{!wide && <span className="sm:hidden">Card</span>}</Link>
    </nav>
  );
}
