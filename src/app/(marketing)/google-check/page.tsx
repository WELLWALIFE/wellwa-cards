import type { Metadata } from "next";
import { pageMeta } from "@/lib/site-brand";
import { GoogleCheck } from "@/components/google-check";

export const metadata: Metadata = pageMeta("/google-check", {
  title: "Free Google Score for your business — Shubhora",
  description: "Your business's Google score out of 100 in one minute: profile, rating, reviews, Maps rank, competitors and website. For shops, clinics, salons, coaching, restaurants, services and brands. Free.",
});

// Owner, 6 Dec 2026: the page read as "for shops only" and it was not clear what to fill — the words now name every kind of business
// and the form (components/google-check.tsx) shows its three steps.
const KINDS = ["Shops", "Clinics", "Salons", "Coaching", "Restaurants", "Services", "Brands"];

export default function GoogleCheckPage() {
  return (
    <div className="bg-[radial-gradient(60rem_28rem_at_50%_-6rem,rgba(37,99,235,0.12),transparent)]">
      {/* Owner, 6 Dec 2026: on a normal laptop (about 1536×780) the hero and the whole form, button included, fit in one screen. */}
      <section className="mx-auto max-w-4xl px-5 pb-5 pt-7 text-center md:pt-9">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-sm font-semibold text-ink shadow-sm">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-[conic-gradient(#ea4335_0_25%,#fbbc05_0_50%,#34a853_0_75%,#4285f4_0)] text-[10px] font-black text-white" aria-hidden>G</span>
          Free Google Score
        </span>
        <h1 className="mt-3 text-balance text-3xl font-bold leading-tight tracking-tight md:text-[2.6rem]">How strong is your business on Google?</h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-pretty text-base text-muted md:text-lg">Find your business, pick it, and get a score out of 100 — with who ranks above you and exactly what to fix.</p>
        <ul className="mt-3.5 flex flex-wrap justify-center gap-1.5" aria-label="Works for">
          {KINDS.map((k) => <li key={k} className="rounded-full bg-surface2 px-2.5 py-0.5 text-[13px] text-muted">{k}</li>)}
        </ul>
      </section>
      <section className="mx-auto max-w-4xl px-5 pb-20">
        <GoogleCheck />
        <p className="mt-8 text-center text-xs text-faint">Public Google data only. Maps rank is checked from your business&apos;s own area on a phone; it varies a little by place and device. Not affiliated with Google.</p>
      </section>
    </div>
  );
}
