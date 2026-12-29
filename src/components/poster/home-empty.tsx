"use client";
// Home for an account that has made nothing yet (launch list of 26 Dec 2026, F1; the rule: lib/home-mode.ts): ONE card, "See your
// website free", and under it the short list of the set-up's own steps (lib/journey.ts) with their ticks. Nothing else: the tiles, the
// counts and the offers come once something is made. The Make screen is right for every state (no website yet = it is made as a free
// preview first; a step of the set-up still open = it asks for that first).
import Link from "next/link";
import { Check, ChevronRight, Eye } from "lucide-react";
import { useJourney, WALK } from "@/lib/journey";

export function HomeEmpty({ name, hi }: { name: string; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { steps } = useJourney("/poster");
  // Only the sign-up walk. What comes after the card is on the Set-up page, in its order (30 Dec 2026).
  const list = (steps ?? []).filter((s) => WALK.includes(s.key));
  const next = list.find((s) => !s.done) ?? null;
  return (
    <div className="mx-auto max-w-xl space-y-4 pb-2">
      {name && <p className="text-sm text-muted">{T(`Welcome, ${name}`, `स्वागत है, ${name}`)}</p>}
      <section className="rounded-3xl grad-brand p-5 text-white">
        <h1 className="text-2xl font-bold leading-tight">{T("See a free preview of your website", "अपनी website का free preview देखें")}</h1>
        <p className="mt-2 text-sm opacity-90">{T("Answer a few easy questions. We make your website and show it to you first. Pay only if you like it.", "कुछ आसान सवालों के जवाब दें। हम आपकी website बनाकर पहले आपको दिखाएँगे। पसंद आए तभी payment करें।")}</p>
        <Link href="/poster/card/build?make=1" className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-base font-bold text-brand-ink">
          <Eye className="h-5 w-5" /> {T("See my free preview", "मेरा free preview देखें")}
        </Link>
      </section>

      {list.length > 0 && (
        <section aria-label={T("Your steps", "आपके steps")} className="rounded-3xl border border-border bg-surface p-2.5 shadow-card">
          <p className="px-3 pb-1 pt-1.5 text-sm font-bold">{T("Your steps", "आपके steps")} · {list.filter((s) => s.done).length}/{list.length}</p>
          <ol>
            {list.map((s, i) => {
              const now = next?.key === s.key;
              return (
                <li key={s.key}>
                  <Link href={s.href} className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-1.5 active:bg-surface2">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${s.done ? "bg-good text-white" : now ? "grad-brand text-white" : "bg-surface2 text-muted"}`}>{s.done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
                    <span className={`min-w-0 flex-1 text-sm ${s.done ? "text-muted" : now ? "font-bold" : "font-medium"}`}>{hi ? s.titleHi : s.title}</span>
                    {!s.done && <ChevronRight className="h-4 w-4 shrink-0 text-faint" />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
