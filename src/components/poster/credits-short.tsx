"use client";
// One small line near a paid button, BEFORE the tap: "You need 7 more credits · Add credits". Shows nothing while the balance
// is enough or not read yet. The button itself stays as it is. The maths is in lib/credits-short.ts.
import Link from "next/link";
import { Coins } from "lucide-react";
import { creditsShortText } from "@/lib/credits-short";

export function CreditsShort({ cost, have, hi, onAdd }: { cost: number; have: number | null | undefined; hi: boolean; /** opens the page's own Add credits box; without it the line links to the Credits page */ onAdd?: () => void }) {
  const text = creditsShortText(cost, have, hi);
  if (!text) return null;
  const add = hi ? "Credits लें" : "Add credits";
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-danger">
      <Coins className="h-3.5 w-3.5" />
      <span>{text}</span>
      {onAdd ? <button type="button" onClick={onAdd} className="underline">{add}</button> : <Link href="/poster/credits" className="underline">{add}</Link>}
    </p>
  );
}
