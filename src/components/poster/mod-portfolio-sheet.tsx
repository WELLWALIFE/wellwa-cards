"use client";
// Website modules C — Portfolio, its part of the editor's "Website modules" sheet (components/poster/site-modules.tsx renders it).
// A switch, then the owner's gallery albums (from the editor's Photos: a heading on photos makes an album), each with its cover and
// a few inputs — client, place, year, one line. An album with fewer than 2 photos is listed greyed ("add one more photo"). No album
// yet → how to make one. Every change goes through `onChange` (the editor's set), so Undo / Draft / Save work; nothing is saved here.
import { Images } from "lucide-react";
import type { Card } from "@/lib/types";
import { PROJECT_MIN_PHOTOS, albumsOf, type PortfolioModule, type PortfolioProject } from "@/lib/module-portfolio";
import { Pic } from "@/components/pic";

const INPUT = "min-h-[48px] w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-[16px] text-ink";

export function PortfolioModuleBlock({ hi, card, value, onChange }: { hi: boolean; card: Card; value: PortfolioModule | undefined; onChange: (next: PortfolioModule | undefined) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const on = value?.on === true;
  const projects = value?.projects ?? [];
  const albums = albumsOf(card);
  const ready = albums.filter((a) => a.photos.length >= PROJECT_MIN_PHOTOS);

  /** Off with no words kept = undefined (the module is dropped). */
  const put = (next: PortfolioModule) => onChange(next.on || next.projects.length ? next : undefined);
  const edit = (group: string, patch: Partial<PortfolioProject>) => {
    const old = projects.find((p) => p.group === group) ?? { group };
    const n: PortfolioProject = { ...old, ...patch };
    const empty = !(n.client ?? "").trim() && !(n.place ?? "").trim() && !(n.year ?? "").trim() && !(n.line ?? "").trim();
    const rest = projects.filter((p) => p.group !== group);
    // Kept in album order, so the stored list reads like the page.
    const list = empty ? rest : [...rest, n].sort((a, b) => albums.findIndex((x) => x.group === a.group) - albums.findIndex((x) => x.group === b.group));
    put({ on, projects: list });
  };

  return (
    <>
      <button type="button" role="switch" aria-checked={on} onClick={() => put({ on: !on, projects })} className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface2 px-3 py-2 text-left">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink">{T("Portfolio", "पोर्टफ़ोलियो")}</span>
          <span className="block text-[15px] text-muted">{T("Your gallery albums as projects: a cover each; a tap shows its photos big, with client, place, year.", "आपकी गैलरी के album प्रोजेक्ट की तरह: हर एक का कवर; दबाने पर उसकी फ़ोटो बड़ी, क्लाइंट, जगह, साल के साथ।")}</span>
        </span>
        <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-border"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></span>
      </button>
      {on && (ready.length === 0
        ? <p className="text-[15px] text-muted">{T("Group your gallery photos into albums first (Sections → Gallery → New album, 2 or more photos each). Each album becomes one project.", "पहले गैलरी की फ़ोटो album में रखें (हिस्से → Gallery → नया album, हर album में 2 या ज़्यादा फ़ोटो)। हर album एक प्रोजेक्ट बनेगा।")}</p>
        : (
          <div className="space-y-3">
            <p className="text-[15px] text-muted">{T("The album's name is the project's name, its first photo the cover. Fill in only what is true; empty boxes are not shown.", "Album का नाम ही प्रोजेक्ट का नाम है, उसकी पहली फ़ोटो कवर। सिर्फ़ सही बात भरें; ख़ाली बॉक्स नहीं दिखते।")}</p>
            {albums.map((a) => {
              const p = projects.find((x) => x.group === a.group);
              const few = a.photos.length < PROJECT_MIN_PHOTOS;
              return (
                <div key={a.group} className={`space-y-2 rounded-xl border border-border p-3 ${few ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface2 text-muted">
                      {a.photos[0] ? <Pic src={a.photos[0].url} alt="" w={56} className="h-full w-full object-cover" /> : <Images className="h-5 w-5" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold text-ink">{a.group}</span>
                      <span className="block text-[15px] text-muted">{few ? T("Add one more photo to show it", "दिखाने के लिए एक और फ़ोटो जोड़ें") : T(`${a.photos.length} photos`, `${a.photos.length} फ़ोटो`)}</span>
                    </span>
                  </div>
                  {!few && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <input className={INPUT} value={p?.client ?? ""} maxLength={60} onChange={(e) => edit(a.group, { client: e.target.value })} placeholder={T("Client", "क्लाइंट")} aria-label={`${a.group}: ${T("Client", "क्लाइंट")}`} />
                        <input className={INPUT} value={p?.place ?? ""} maxLength={60} onChange={(e) => edit(a.group, { place: e.target.value })} placeholder={T("Place", "जगह")} aria-label={`${a.group}: ${T("Place", "जगह")}`} />
                      </div>
                      <input className={INPUT} value={p?.year ?? ""} maxLength={12} inputMode="numeric" onChange={(e) => edit(a.group, { year: e.target.value })} placeholder={T("Year (e.g. 2025)", "साल (जैसे 2025)")} aria-label={`${a.group}: ${T("Year", "साल")}`} />
                      <input className={INPUT} value={p?.line ?? ""} maxLength={160} onChange={(e) => edit(a.group, { line: e.target.value })} placeholder={T("One line (e.g. A 3-day wedding, candid and family portraits)", "एक लाइन (जैसे 3 दिन की शादी, कैंडिड और परिवार की फ़ोटो)")} aria-label={`${a.group}: ${T("One line", "एक लाइन")}`} />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ))}
    </>
  );
}
