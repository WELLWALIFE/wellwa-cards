"use client";
// Home: "Your next posts" (owner, 2 Nov 2026 — better than Scalio's "Ideas for you", where every idea past the first few costs a credit
// to unlock): the month plan's next posts, written for THIS business, free to see and change. No plan yet → one card that makes it.
// And FreePosterPreview: a free account sees a "take a plan" box (no poster is drawn for it since 17 Dec 2026), not a
// "posters are part of Standard" note.
import { reelCredits } from "@/lib/media/ad-pricing";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, LoaderCircle, Sparkles, Lock } from "lucide-react";
import { api } from "@/lib/poster-client";
import { KIND_TEXT, type DayKind } from "@/lib/brand-plan";

type Entry = { for_date: string; kind: string; overrides?: { title?: string } | null; brief?: { hook?: string } | null };
const istDay = (n = 0) => new Date(Date.now() + 5.5 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const monthOf = (d: string) => d.slice(0, 7);
const nextMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };

function dayLabel(d: string, hi: boolean) {
  if (d === istDay(0)) return hi ? "आज" : "Today";
  if (d === istDay(1)) return hi ? "कल" : "Tomorrow";
  return new Date(d + "T00:00:00").toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function NextPosts({ profileId, name, hi }: { profileId?: string; name?: string; hi: boolean }) {
  const [rows, setRows] = useState<Entry[] | null>(null);
  // The posters already made for those days (the calendar API's `posters`): shown beside the idea, so the list is pictures, not icons.
  const [pics, setPics] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!profileId) return;
    let live = true;
    (async () => {
      const today = istDay(0), m = monthOf(today);
      const seen: Record<string, string> = {};
      const get = async (month: string) => {
        const r = await api<{ entries?: Entry[]; posters?: { for_date: string; url: string }[] }>(`/api/poster/calendar?profile=${profileId}&month=${month}`).catch(() => null);
        for (const p of (r?.ok ? r.data.posters ?? [] : [])) if (p.url) seen[p.for_date] = p.url;
        return r?.ok ? r.data.entries ?? [] : [];
      };
      // From tomorrow: today's poster has its own box on Home (26 Dec 2026: the same post stood there twice).
      let list = (await get(m)).filter((e) => e.for_date > today && e.kind !== "skip");
      if (list.length < 3 && monthOf(istDay(10)) !== m) list = list.concat((await get(nextMonth(m))).filter((e) => e.kind !== "skip"));
      if (live) { setRows(list.slice(0, 3)); setPics(seen); }
    })();
    return () => { live = false; };
  }, [profileId]);

  if (!profileId) return null;
  if (rows === null) return <section className="grid h-28 place-items-center rounded-3xl border border-border bg-surface shadow-card"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></section>;
  if (!rows.length) return (
    <Link href="/poster/calendar?plan=1" id="home-plan" className="flex items-center gap-3 rounded-3xl border border-brand/30 bg-gradient-to-r from-brand-soft to-surface p-4 shadow-card">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl grad-brand text-white"><CalendarDays className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{hi ? "पूरे महीने के posts प्लान करें" : "Plan your month's posts"}</span>
        <span className="block text-xs text-muted">{name ? (hi ? `${name} के लिए 30 दिन के ideas — free` : `30 days of ideas made for ${name} — free`) : (hi ? "आपके business के लिए 30 दिन के ideas — free" : "30 days of ideas for your business — free")}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card" id="home-next-posts">
      <div className="flex items-center justify-between px-4 pb-1 pt-3.5">
        <p className="flex items-center gap-1.5 text-base font-bold"><Sparkles className="h-4 w-4 text-brand" /> {hi ? "आपके अगले posts" : "Your next posts"}</p>
        <Link href="/poster/calendar" className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-ink">{hi ? "पूरा महीना" : "Whole month"} <ChevronRight className="h-3.5 w-3.5" /></Link>
      </div>
      <p className="px-4 text-[11px] text-muted">{hi ? "आपके business के लिए लिखे — कोई भी बदलें, या 🎬 से उसी idea की reel बनाएँ" : "Written for your business — change any, or tap 🎬 for a reel of that idea"}</p>
      <ul className="mt-2 divide-y divide-border">
        {rows.map((e) => {
          const k = KIND_TEXT[(e.kind in KIND_TEXT ? e.kind : "auto") as DayKind];
          const line = e.brief?.hook || e.overrides?.title || (hi ? k.hi : k.en);
          return (
            <li key={e.for_date} className="flex items-center">
              <Link href="/poster/calendar" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 pr-2">
                <span className="w-16 shrink-0 text-xs font-semibold text-muted">{dayLabel(e.for_date, hi)}</span>
                {pics[e.for_date]
                  // eslint-disable-next-line @next/next/no-img-element -- the owner's own poster
                  ? <img src={pics[e.for_date]} alt="" loading="lazy" className="h-14 w-11 shrink-0 rounded-lg object-cover object-top shadow-sm" />
                  : <span className="grid h-14 w-11 shrink-0 place-items-center rounded-lg bg-surface2 text-lg" aria-hidden="true">{k.icon}</span>}
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{line}</span><span className="block text-[11px] text-muted">{hi ? k.hi : k.en}</span></span>
              </Link>
              {/* One tap: this idea as a reel, filled in (Scalio-style "ideas for you", Dec 2026). Visual reel = no presenter, cheapest. */}
              <Link href={`/poster/reel?date=${e.for_date}`} className="mr-3 shrink-0 rounded-lg border border-ai/40 bg-ai-soft/40 px-2 py-1 text-center text-ai"><span className="block text-[11px] font-bold">🎬 Reel</span><span className="block text-[9px]">{reelCredits(15)} credits</span></Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The poster box for a free account. */
// Owner, 17 Dec 2026: a free account gets no poster (not even a marked sample) — the box asks for a plan instead.
export function FreePosterPreview({ hi }: { profileId?: string; date?: string; hi: boolean }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card" id="free-poster">
      <Link href="/poster/plan" className="grid aspect-[4/3] place-items-center bg-gradient-to-br from-[#12144a] to-[#3b2a8f] p-6 text-center text-white">
        <span><Lock className="mx-auto mb-3 h-10 w-10 opacity-90" /><span className="block text-lg font-bold">{hi ? "रोज़ का poster Growth Plan में है" : "Daily posters are in the Growth Plan"}</span><span className="mt-1 block text-xs text-white/80">{hi ? "आपके नाम, नंबर और रंग के साथ — हर सुबह नया" : "With your name, number and colours — a new one every morning"}</span></span>
      </Link>
      <div className="space-y-2 p-4">
        <p className="text-xs text-muted">{hi ? "Plan लेते ही हर सुबह poster तैयार — Facebook, Instagram और WhatsApp Status पर अपने-आप।" : "With a plan, a poster is ready every morning — posted to Facebook, Instagram and WhatsApp Status by itself."}</p>
        <Link href="/poster/plan" className="flex items-center justify-center gap-2 rounded-2xl grad-brand py-3 text-sm font-semibold text-white"><Sparkles className="h-4 w-4" /> {hi ? "रोज़ का poster पाएँ — Growth Plan" : "Get a poster every day — Growth Plan"}</Link>
      </div>
    </div>
  );
}
