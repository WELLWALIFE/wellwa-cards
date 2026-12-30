"use client";
// Home: how this month's target of the AI Manager's plan stands, in one line that opens the plan (owner, 30 Dec 2026; a line, never a
// card, and nothing at all while there is no plan or it has not begun).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Target } from "lucide-react";
import { api } from "@/lib/poster-client";
import { MGR_PLAN } from "@/lib/manager-place";

type Line = { target: number; done: number; pct: number; per_day: number; days_left: number; behind: boolean; reached: boolean };
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function PlanLine({ hi }: { hi: boolean }) {
  const [l, setL] = useState<Line | null>(null);
  useEffect(() => { api<{ line: Line | null }>("/api/manager/plan?line=1").then((r) => { if (r.ok) setL(r.data.line); }).catch(() => {}); }, []);
  if (!l) return null;
  const tail = l.reached ? (hi ? "लक्ष्य पूरा ✅" : "target reached ✅") : l.per_day > 0 ? (hi ? `अब रोज़ ${rs(l.per_day)} चाहिए` : `${rs(l.per_day)} a day needed now`) : "";
  return (
    <Link href={MGR_PLAN} className="flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm">
      <Target className={`h-4 w-4 shrink-0 ${l.behind ? "text-amber-600" : "text-brand"}`} />
      <span className="min-w-0 flex-1">{hi ? `इस महीने का लक्ष्य: ${rs(l.target)} में से ${rs(l.done)} (${l.pct}%)` : `This month's target: ${rs(l.done)} of ${rs(l.target)} (${l.pct}%)`}{tail ? <span className="text-muted"> · {tail}</span> : null}</span>
    </Link>
  );
}
