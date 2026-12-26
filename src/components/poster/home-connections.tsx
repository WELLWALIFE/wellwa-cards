"use client";
// "Set-up" on Home (owner, 26 Dec 2026): one box for what is set up once and then only looked at. Its first line opens the page with
// every setting and says how far it is (owner, 27 Dec 2026); then Connections (asked for on Home by the owner), how complete the
// website is, and the first seven steps. Everything done = thin lines.
// Connections: four doors with what is true right now: connected, connect again, or not connected yet; each opens the exact screen that
// links it. The rule is lib/conn-state.ts; the data is the same as the reminders and Automations (useChannels), so they cannot disagree.
import Link from "next/link";
import { ChevronRight, Globe, LifeBuoy, Link2, MessageCircle, Zap, type LucideIcon } from "lucide-react";
import type { useChannels } from "@/components/poster/automations";
import { ProviderIcon } from "@/components/poster/social-connect";
import { FinishBar } from "@/components/poster/site-finish";
import { StepsCard, type StepsData } from "@/components/poster/first-steps";
import { SetupRow } from "@/components/poster/setup-row";
import type { SetupData } from "@/lib/use-setup";
import { connStates, type ConnKey, type ConnState } from "@/lib/conn-state";

const NAME: Record<ConnKey, string> = { whatsapp: "WhatsApp", facebook: "Facebook", instagram: "Instagram", google: "Google" };
const HREF: Record<ConnKey, string> = { whatsapp: "/poster/leads?tab=wa", facebook: "/poster/social?tab=facebook", instagram: "/poster/social?tab=instagram", google: "/poster/social?tab=google" };
function Icon({ k, className }: { k: ConnKey; className: string }) {
  if (k === "whatsapp") return <MessageCircle className={`${className} text-[#25D366]`} />;
  if (k === "google") return <Globe className={`${className} text-[#4285F4]`} />;
  return <ProviderIcon provider={k} className={className} />;
}
const LOOK: Record<ConnState | "loading", { dot: string; cls: string; en: string; hi: string }> = {
  on: { dot: "bg-good", cls: "text-good", en: "Connected", hi: "जुड़ा है" },
  fix: { dot: "bg-danger", cls: "text-danger", en: "Connect again", hi: "दोबारा जोड़ें" },
  off: { dot: "bg-faint", cls: "text-brand-ink", en: "Connect", hi: "जोड़ें" },
  unknown: { dot: "bg-faint", cls: "text-muted", en: "Open", hi: "खोलें" },
  loading: { dot: "bg-surface2", cls: "text-faint", en: "…", hi: "…" },
};

function Connections({ hi, ch }: { hi: boolean; ch: ReturnType<typeof useChannels> }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { c, err } = ch;
  const rows: { key: ConnKey; state: ConnState | "loading" }[] = c ? connStates(c) : (Object.keys(NAME) as ConnKey[]).map((key) => ({ key, state: err ? "unknown" : "loading" }));
  const on = rows.filter((r) => r.state === "on").length, all = on === rows.length;
  return (
    <div>
      <Link href="/poster/connect" className="flex min-h-[48px] items-center gap-3 px-4 py-1.5 text-sm">
        <Link2 className={`h-5 w-5 shrink-0 ${all ? "text-good" : "text-brand"}`} />
        <span className="font-semibold">Connections</span>
        {all && <span className="flex items-center gap-1">{rows.map((r) => <Icon key={r.key} k={r.key} className="h-4 w-4" />)}</span>}
        <span className={`min-w-0 flex-1 truncate text-right text-xs font-semibold ${all ? "text-good" : "text-muted"}`}>{all ? T("All connected", "सब जुड़े हैं") : c ? T(`${on} of ${rows.length} connected`, `${rows.length} में से ${on} जुड़े`) : ""}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
      </Link>
      {!all && (
        <div className="grid grid-cols-4 gap-1.5 px-3 pb-3">
          {rows.map((r) => {
            const l = LOOK[r.state];
            return (
              <Link key={r.key} href={HREF[r.key]} aria-label={`${NAME[r.key]}: ${hi ? l.hi : l.en}`} className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 text-center transition active:scale-[.97] ${r.state === "fix" ? "border-danger/50 bg-danger/5" : "border-border bg-bg"}`}>
                <span className="relative"><Icon k={r.key} className="h-7 w-7" /><span className={`absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-surface ${l.dot}`} /></span>
                <span className="w-full truncate text-[11px] font-semibold leading-tight">{NAME[r.key]}</span>
                <span className={`w-full text-[10px] font-bold leading-tight ${l.cls}`}>{hi ? l.hi : l.en}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** A plain line to a page. Automations (owner, 27 Dec 2026: "ye bhi Home par aana chahiye") has no count: two of its switches (review,
 *  festival) are not read on Home, and a wrong number is worse than none. Help is the last line (it stood on the Me page before). */
function Line({ href, icon: Icon, label, sub }: { href: string; icon: LucideIcon; label: string; sub: string }) {
  return (
    <Link href={href} className="flex min-h-[48px] items-center gap-3 px-4 py-1.5 text-sm">
      <Icon className="h-5 w-5 shrink-0 text-brand" />
      <span className="shrink-0 font-semibold">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-xs font-semibold text-muted">{sub}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
}

export function HomeSetup({ hi, ch, steps, setup }: { hi: boolean; ch: ReturnType<typeof useChannels>; steps: StepsData; setup: SetupData }) {
  return (
    <section aria-label={hi ? "आपका set-up" : "Your set-up"} className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
      <div className="divide-y divide-border">
        <SetupRow hi={hi} s={setup} />
        <Connections hi={hi} ch={ch} />
        <Line href="/poster/automations" icon={Zap} label="Automations" sub={hi ? "अपने-आप के काम: चालू / बंद" : "What runs by itself: on / off"} />
        <FinishBar hi={hi} line />
        <StepsCard s={steps} hi={hi} place="setup" />
        <Line href="/poster/guide" icon={LifeBuoy} label={hi ? "मदद" : "Help"} sub={hi ? "कैसे करें, support, app install" : "How to do it, support, install"} />
      </div>
    </section>
  );
}
