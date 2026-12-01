"use client";
// Super Admin → Kit inbox → "Weak looks" (Phase 7 round 2, docs/kit-grows.md): the looks owners take back most in the on-page editor —
// undone, or replaced by another look — from kit_look_events (lib/kit-usage.ts weakLooks). A list to look at, nothing to press: a weak
// look is a designer's job (fix it, or keep it for the trades that do keep it).
import { Card, Badge } from "@/components/admin/ui";
import { variantName } from "@/lib/site-advanced-names";
import type { SectionKey } from "@/lib/site-advanced";

export type WeakLook = { section: string; variant: string; kept: number; undone: number; replaced: number; n: number; score: number };
export type KitUsage = { ready: boolean; events: number; ordering: boolean; weak: WeakLook[] };

/** The look's plain name where the kit has one ("Price list"), else its id. */
function nameOf(l: WeakLook): string {
  try { return l.section.includes(".") || l.section === "hero" ? l.variant : variantName(l.section as SectionKey, l.variant, false); } catch { return l.variant; }
}

export function WeakLooks({ usage }: { usage: KitUsage | null | undefined }) {
  if (!usage) return null;
  const weak = Array.isArray(usage.weak) ? usage.weak : [];
  return (
    <Card title="Weak looks" sub="Looks owners often take back in the editor: undone, or replaced by another look. Worst first.">
      {!usage.ready ? (
        <p className="text-sm text-muted">Nothing is recorded yet: the table <span className="font-mono text-xs">kit_look_events</span> is not in the database (migration <span className="font-mono text-xs">supabase/migrations/0103_kit_grows.sql</span>).</p>
      ) : weak.length === 0 ? (
        <p className="text-sm text-muted">{usage.events ? `No weak look so far — ${usage.events.toLocaleString("en-IN")} look events read. A look is listed once owners have had at least five say on it and mostly take it back.` : "No look events yet. They are recorded when owners change a section's look in the editor and save."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-faint">
              <tr><th className="py-1.5 pr-3 font-semibold">Section</th><th className="py-1.5 pr-3 font-semibold">Look</th><th className="py-1.5 pr-3 text-right font-semibold">Kept</th><th className="py-1.5 pr-3 text-right font-semibold">Undone</th><th className="py-1.5 pr-3 text-right font-semibold">Replaced</th><th className="py-1.5 text-right font-semibold">Score</th></tr>
            </thead>
            <tbody>
              {weak.map((l) => (
                <tr key={`${l.section}:${l.variant}`} className="border-t border-border">
                  <td className="py-2 pr-3 font-mono text-xs text-muted">{l.section}</td>
                  <td className="py-2 pr-3 text-ink">{nameOf(l)} <span className="font-mono text-[11px] text-faint">{l.variant}</span></td>
                  <td className="py-2 pr-3 text-right tabular-nums">{l.kept}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{l.undone}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{l.replaced}</td>
                  <td className="py-2 text-right"><Badge tone={l.score < 0.2 ? "danger" : "warn"}>{Math.round(l.score * 100)} / 100</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-faint">{usage.events.toLocaleString("en-IN")} look events read; older ones count less (half after 90 days). 50 = no opinion.</p>
        </div>
      )}
      <p className="mt-2 text-[11px] text-faint">Order of designs by usage: {usage.ordering ? "ON (KIT_USAGE_ORDER=1) — among library designs, kept looks are offered first." : "off (set KIT_USAGE_ORDER=1 on the server to switch it on). Recording does not need it."}</p>
    </Card>
  );
}
