"use client";

// What the AI Manager has learned (phase 8, docs/ai-manager-gm.md): the business's health score with what pulls it down, what became
// of its advice and work, and the nearby businesses on Google over the weeks. It only reads.
import { useCallback, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import type { Learn } from "@/lib/gm-learn-calc";

const BAND = { good: "text-emerald-700", fair: "text-amber-700", weak: "text-red-600" } as const;
const BAR = { good: "bg-emerald-500", fair: "bg-amber-500", weak: "bg-red-500" } as const;
const fold = "group rounded-2xl border border-border bg-surface";
const head = "flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-bold [&::-webkit-details-marker]:hidden";

/** The score over the days, as one line: the days run left to right at their true distance, the scale is 0 to 100. */
function Spark({ points }: { points: { day: string; score: number }[] }) {
  const n = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000, a = n(points[0].day), span = Math.max(1, n(points[points.length - 1].day) - a);
  const xy = points.map((p) => [4 + ((n(p.day) - a) / span) * 292, 4 + (1 - p.score / 100) * 40] as const), last = xy[xy.length - 1];
  return (
    <svg viewBox="0 0 300 48" role="img" aria-label={points.map((p) => `${p.day}: ${p.score}`).join(", ")} className="h-12 w-full text-primary">
      <line x1="4" x2="296" y1="44" y2="44" className="stroke-border" strokeWidth="1" />
      <polyline points={xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill="currentColor" />
    </svg>
  );
}

export function ManagerLearn({ tick = 0 }: { /** changes when something was done on the screen: it reads again */ tick?: number }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [learn, setLearn] = useState<Learn | null>(null);
  const load = useCallback(async () => {
    const r = await api<{ learn?: Learn }>("/api/manager/learn", { fresh: true }).catch(() => null);
    if (r?.ok && r.data.learn) setLearn(r.data.learn);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), tick ? 2500 : 0); return () => clearTimeout(t); }, [load, tick]);
  if (!learn) return null;
  const { health: h, trend: tr, earned: e, rivals: v } = learn;
  const delta = (n: number) => <span className={`font-semibold tabular-nums ${n > 0 ? "text-emerald-700" : n < 0 ? "text-red-600" : "text-muted"}`}>{n > 0 ? `+${n}` : n}</span>;
  const part = (got: number, of: number) => (got / of >= 0.8 ? "good" : got / of >= 0.6 ? "fair" : "weak");

  return (<>
    {h && (
      <details className={fold}>
        <summary className={head}>
          <span className={`text-2xl font-extrabold tabular-nums ${BAND[h.band]}`}>{h.score}</span>
          <span className="min-w-0 flex-1">{T("Business health", "बिज़नेस की सेहत")}<span className="block text-xs font-normal text-muted">{T("out of 100, from what I looked at today", "100 में से, आज जो मैंने देखा उसके आधार पर")}</span></span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-border p-4">
          <ul className="space-y-2">
            {h.parts.map((p) => (
              <li key={p.key} className="text-sm">
                <span className="flex justify-between"><span>{hi ? p.hi : p.en}</span><span className="tabular-nums text-muted">{p.got}/{p.of}</span></span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-border"><span className={`block h-full rounded-full ${BAR[part(p.got, p.of)]}`} style={{ width: `${Math.round((p.got / p.of) * 100)}%` }} /></span>
              </li>
            ))}
          </ul>
          {h.pulls.length > 0 ? <div><p className="text-xs font-semibold">{T("What pulls it down", "इसे क्या नीचे खींच रहा है")}</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted">{h.pulls.map((p, i) => <li key={i}>{hi ? p.hi : p.en}</li>)}</ul></div>
            : <p className="text-xs text-muted">{T("Nothing I looked at is pulling it down.", "जो मैंने देखा, उसमें कुछ भी इसे नीचे नहीं खींच रहा।")}</p>}
          {tr ? (
            <div className="space-y-1.5 rounded-xl bg-surface-2 p-3">
              <p className="text-xs font-semibold">{T(`The score over ${tr.days} days`, `${tr.days} दिन में स्कोर`)}</p>
              <Spark points={tr.points} />
              {(tr.week !== null || tr.month !== null) && <p className="text-xs">{tr.week !== null && <>{delta(tr.week)} {T("against a week ago", "एक हफ़्ते पहले से")}</>}{tr.week !== null && tr.month !== null && " · "}{tr.month !== null && <>{delta(tr.month)} {T("against a month ago", "एक महीने पहले से")}</>}</p>}
              <p className="text-xs text-muted">{hi ? tr.say.hi : tr.say.en}</p>
            </div>
          ) : <p className="text-xs text-muted">{T("From today I keep this score each day; after a few days you will see here how it moves.", "आज से मैं यह स्कोर रोज़ रखूँगा; कुछ दिन बाद यहाँ दिखेगा कि यह कैसे बदल रहा है।")}</p>}
        </div>
      </details>
    )}

    {e && (
      <details className={fold}>
        <summary className={head}>
          <span className="min-w-0 flex-1">{T("What my work brought", "मेरे काम से क्या हुआ")}<span className="block text-xs font-normal text-muted">{T(`Last ${e.days} days: ${e.advice} advice, ${e.yes} yes, ${e.told} done by telling`, `पिछले ${e.days} दिन: ${e.advice} सलाह, ${e.yes} पर हाँ, बोलकर ${e.told} काम`)}</span></span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="space-y-2 border-t border-border p-4 text-sm">
          <p>{T(`I gave ${e.advice} pieces of advice: you said yes to ${e.yes} and no to ${e.no}; ${e.lapsed} lapsed without an answer. ${e.told} pieces of work were done by telling me.`, `मैंने ${e.advice} सलाह दीं: ${e.yes} पर आपने हाँ कहा, ${e.no} पर ना; ${e.lapsed} बिना जवाब के निकल गईं। ${e.told} काम मुझे बोलकर हुए।`)}</p>
          {e.measured.length > 0 ? <>
            <p className="text-xs font-semibold">{T("After a yes, what the records show", "हाँ के बाद रिकॉर्ड क्या दिखाते हैं")}</p>
            <ul className="space-y-1 text-xs">{e.measured.map((m, i) => <li key={i} className="flex gap-1.5"><span aria-hidden className={m.dir === "up" ? "text-emerald-700" : m.dir === "down" ? "text-red-600" : "text-muted"}>{m.dir === "up" ? "▲" : m.dir === "down" ? "▼" : "•"}</span><span>{hi ? m.hi : m.en}</span></li>)}</ul>
            <p className="text-xs text-muted">{T("This is what happened after, not proof of why: other things change too.", "यह बाद में जो हुआ वह है, वजह का सबूत नहीं: और चीज़ें भी बदलती हैं।")}</p>
          </> : <p className="text-xs text-muted">{T("Nothing can be measured yet: an item is counted again 14 days after a yes, leads after 7.", "अभी कुछ नापा नहीं जा सकता: हाँ के 14 दिन बाद सामान दोबारा गिना जाता है, lead 7 दिन बाद।")}</p>}
        </div>
      </details>
    )}

    {v && (
      <details className={fold}>
        <summary className={head}>
          <span className="min-w-0 flex-1">{T("Nearby businesses on Google", "Google पर आस-पास के बिज़नेस")}<span className="block text-xs font-normal text-muted">{v.from} → {v.to}</span></span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="space-y-2 border-t border-border p-4 text-sm">
          {v.lead && <p className="rounded-xl bg-brand-soft/40 p-2.5">{hi ? v.lead.hi : v.lead.en}</p>}
          <ul className="space-y-1">{v.you.map((y, i) => <li key={i} className="font-semibold">{hi ? y.hi : y.en}</li>)}</ul>
          {v.others.length > 0 && <ul className="space-y-1 text-xs text-muted">{v.others.map((o) => <li key={o.name}>{hi ? o.hi : o.en}</li>)}</ul>}
          <p className="text-xs text-muted">{T("From Google's public listing, read once a week. Only businesses seen in both weeks are compared.", "Google की सार्वजनिक सूची से, हफ़्ते में एक बार पढ़ा जाता है। सिर्फ़ वही बिज़नेस जो दोनों हफ़्तों में दिखे।")}</p>
        </div>
      </details>
    )}
  </>);
}
