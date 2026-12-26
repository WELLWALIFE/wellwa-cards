"use client";
// A partner's team, the last line of Home's blue box (owner, 28 Sep 2026: just two numbers; 26 Dec 2026: "is this black right, or should
// it be in the website card?" — the black bar is gone). The numbers open the Business tab; "Join link" opens the Left / Right links.
// Only for a partner: everybody else sees nothing here.
import { useAccountKind, showsPartnerUi } from "@/lib/use-account-kind";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Handshake, Share2 } from "lucide-react";
import { ShareSheet } from "@/components/poster/share-links";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

type Partner = { code: string; status: "red" | "green"; team: number; teamToday?: number; walletPaise: number | null; renewalsDue: number };
type Account = { username: string | null; partner: Partner | null };

export function BusinessStrip() {
  const [a, setA] = useState<Account | null | undefined>(undefined);
  const [join, setJoin] = useState(false);
  const { lang } = useT();
  const en = lang === "en";
  const kind = useAccountKind();
  useEffect(() => {
    api<Account>("/api/account").then((r) => setA(r.ok ? r.data : null)).catch(() => setA(null));
  }, []);
  const p = a?.partner ?? null;
  if (!p || !showsPartnerUi(kind)) return null;
  const green = p.status === "green";
  return (
    <div className="mt-3 flex items-center gap-2 border-t border-white/25 pt-2 text-[13px]">
      <Link href="/poster/business" className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5">
        <Handshake className="h-4 w-4 shrink-0" />
        <span className="min-w-0 truncate"><b>Team {p.team.toLocaleString("en-IN")}</b> · {en ? `${p.teamToday ?? 0} today` : `आज ${p.teamToday ?? 0}`}</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold"><span className={`h-2 w-2 rounded-full ${green ? "bg-[#4ade80]" : "bg-[#fca5a5]"}`} /> {green ? "Green" : "Red"}</span>
        <ChevronRight className="h-4 w-4 shrink-0" />
      </Link>
      <button type="button" onClick={() => setJoin(true)} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 font-bold"><Share2 className="h-4 w-4" /> Join link</button>
      {join && <ShareSheet start="L" onClose={() => setJoin(false)} />}
    </div>
  );
}
