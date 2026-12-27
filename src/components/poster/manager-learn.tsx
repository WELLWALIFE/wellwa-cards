"use client";

// What the AI Manager has learned (phase 8, docs/ai-manager-gm.md): the business's health score with what pulls it down, what became
// of its advice and work, and the nearby businesses on Google over the weeks. It only reads.
import { useCallback, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { BAND, HealthFull } from "@/components/poster/health";
import type { Learn } from "@/lib/gm-learn-calc";

const fold = "group rounded-2xl border border-border bg-surface";
const head = "flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-bold [&::-webkit-details-marker]:hidden";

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

  return (<>
    {h && (
      <details className={fold}>
        <summary className={head}>
          <span className={`text-2xl font-extrabold tabular-nums ${BAND[h.band]}`}>{h.score}</span>
          <span className="min-w-0 flex-1">{T("Business health", "बिज़नेस की सेहत")}<span className="block text-xs font-normal text-muted">{T("out of 100, from what I looked at today", "100 में से, आज जो मैंने देखा उसके आधार पर")}</span></span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-border p-4">
          <HealthFull h={h} tr={tr} hi={hi} />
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
