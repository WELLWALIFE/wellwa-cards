"use client";
// Home, beside the date: how many credits are left and "+ Add" (owner, 27 Dec 2026). Opens My plan on its Credits box.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Plus } from "lucide-react";
import { api } from "@/lib/poster-client";

export function CreditsPill({ hi }: { hi: boolean }) {
  // undefined: not read yet. null: it could not be read — the button still works, no number is claimed.
  const [n, setN] = useState<number | null | undefined>(undefined);
  useEffect(() => { api<{ credits?: { total: number } }>("/api/poster/plan").then((r) => setN(r.ok ? r.data.credits?.total ?? null : null)).catch(() => setN(null)); }, []);
  if (n === undefined) return null;
  return (
    <Link href="/poster/plan?go=credits" aria-label={hi ? "Credits जोड़ें" : "Add credits"} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-3 pr-1 text-[13px] font-bold shadow-sm">
      <Coins className="h-4 w-4 text-amber" />
      <span className="tabular-nums">{n === null ? "Credits" : `${n.toLocaleString("en-IN")} credits`}</span>
      <span className="inline-flex min-h-8 items-center gap-0.5 rounded-full bg-brand-soft px-2.5 text-xs text-brand-ink"><Plus className="h-3.5 w-3.5" /> {hi ? "जोड़ें" : "Add"}</span>
    </Link>
  );
}
