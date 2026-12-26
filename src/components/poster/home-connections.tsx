"use client";
// Connections on Home (owner, 26 Dec 2026: "होम पे कनेक्शन का ऑप्शन नहीं दिख रहा"). Four doors with what is true right now: connected,
// connect again, or not connected yet; each opens the exact screen that links it. When all four work it is one thin line.
// The rule is lib/conn-state.ts; the data is the same as "Needs attention" and Automations (useChannels), so they cannot disagree.
import Link from "next/link";
import { ChevronRight, Globe, Link2, MessageCircle } from "lucide-react";
import { useChannels } from "@/components/poster/automations";
import { ProviderIcon } from "@/components/poster/social-connect";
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

export function HomeConnections({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { c, err } = useChannels({ prefs: false });
  const rows: { key: ConnKey; state: ConnState | "loading" }[] = c ? connStates(c) : (Object.keys(NAME) as ConnKey[]).map((key) => ({ key, state: err ? "unknown" : "loading" }));
  const on = rows.filter((r) => r.state === "on").length;
  if (on === rows.length) return (
    <Link href="/poster/connect" className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-border bg-surface px-3 py-2 text-sm">
      <span className="font-bold">Connections</span>
      <span className="flex items-center gap-1">{rows.map((r) => <Icon key={r.key} k={r.key} className="h-4 w-4" />)}</span>
      <span className="min-w-0 flex-1 truncate text-right text-xs font-semibold text-good">{T("All connected", "सब जुड़े हैं")}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
  return (
    <section aria-label="Connections" className="rounded-3xl border border-border bg-surface p-3 shadow-card">
      <Link href="/poster/connect" className="flex min-h-[32px] items-center gap-2 px-1 pb-2">
        <Link2 className="h-4 w-4 shrink-0 text-brand" />
        <h2 className="flex-1 text-sm font-bold">Connections</h2>
        {c && <span className="text-xs text-muted">{T(`${on} of ${rows.length} connected`, `${rows.length} में से ${on} जुड़े`)}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
      </Link>
      <div className="grid grid-cols-4 gap-1.5">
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
    </section>
  );
}
