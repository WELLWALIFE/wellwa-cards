"use client";
// Website modules C — Property listing in the editor's "Website modules" sheet (components/poster/site-modules.tsx): the switch, one
// line on which Details rows make an item a listing, and how many of the owner's items are read as listings now
// (lib/module-property.ts). The change goes through the sheet's `put` (the editor's set), so Undo / Draft / Save work; nothing is saved here.
import type { Card } from "@/lib/types";
import { cardItems, type SiteModules } from "@/lib/site-modules";
import { listingsOf } from "@/lib/module-property";

export function PropertyModuleRow({ hi, card, m, put }: { hi: boolean; card: Card; m: SiteModules; put: (patch: Partial<SiteModules>) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const on = !!m.property?.on;
  const items = cardItems(card);
  const n = listingsOf(items).length;
  return (
    <>
      <button type="button" role="switch" aria-checked={on} onClick={() => put({ property: { on: !on } })} className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface2 px-3 py-2 text-left">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink">{T("Property listing", "प्रॉपर्टी लिस्टिंग")}</span>
          <span className="block text-[15px] text-muted">{T("Your properties as cards with filters by type, BHK and budget, and a site-visit button on each.", "आपकी प्रॉपर्टी कार्ड में — प्रकार, BHK और बजट से छाँटें, हर एक पर साइट विज़िट बटन।")}</span>
        </span>
        <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-border"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></span>
      </button>
      {on && (
        <div className="space-y-1">
          <p className="text-[15px] text-muted">{T("In Products, give each property these Details: Type (Flat / Plot / Shop / House / Office), BHK, Area (with sq ft / gaj), Locality, Status (Ready / Under construction). No price = “Price on request”.", "Products में हर प्रॉपर्टी के Details भरें: Type (Flat / Plot / Shop / House / Office), BHK, Area (sq ft / गज के साथ), Locality, Status (Ready / Under construction)। दाम न हो तो “दाम पूछें” दिखेगा।")}</p>
          <p className={`text-[15px] font-semibold ${n ? "text-ink" : "text-muted"}`}>
            {items.length === 0
              ? T("Add your properties first (Sections → Products & prices).", "पहले अपनी प्रॉपर्टी जोड़ें (हिस्से → Products और दाम)।")
              : n === 0
                ? T(`${items.length === 1 ? "Your item does not have" : `None of your ${items.length} items has`} these Details yet — nothing is shown until one has.`, `आपके ${items.length} आइटम में से किसी में ये Details नहीं हैं — तब तक कुछ नहीं दिखेगा।`)
                : T(`${n} of your ${items.length} ${items.length === 1 ? "item is" : "items are"} read as ${n === 1 ? "a listing" : "listings"}.`, `आपके ${items.length} आइटम में से ${n} लिस्टिंग के रूप में दिखेंगे।`)}
          </p>
        </div>
      )}
    </>
  );
}
