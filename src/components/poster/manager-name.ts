"use client";
// The name the owner gave the AI Manager (its card, components/poster/manager-partner.tsx, says "gm-name" when it changes). One small
// read for every part of a screen that shows it: the floating button, the sheet, the AI Manager's own screen.
import { useEffect, useState } from "react";
import { api } from "@/lib/poster-client";

export const MANAGER = "AI Manager";
export type MgrSelf = { name: string; /** it speaks of itself as a woman (gm-calc.ts voice "she") */ she: boolean };
let asking: Promise<MgrSelf> | null = null;
const ask = (): Promise<MgrSelf> => {
  asking ??= api<{ name?: string; voice?: string }>("/api/manager/partner?name=1")
    .then((r) => ({ name: r.ok && r.data.name ? r.data.name : "", she: !r.ok || r.data.voice !== "he" }))
    .catch(() => ({ name: "", she: true }))
    // Asked once for the parts of one screen; the next screen asks again (another account may have signed in).
    .finally(() => { setTimeout(() => { asking = null; }, 3000); });
  return asking;
};

/** "" until known, then "AI Manager" or the owner's own name for it. `on`: false while nobody is signed in (nothing is asked then). */
export function useManagerName(on = true): string { return useManagerSelf(on).name; }
/** Its name and the sex of its voice; "gm-voice" is said by the set-up card when the owner changes the voice. */
export function useManagerSelf(on = true): MgrSelf {
  const [me, setMe] = useState<MgrSelf>({ name: "", she: true });
  useEffect(() => {
    if (!on) return;
    let live = true;
    void ask().then((m) => { if (live) setMe((old) => ({ name: m.name || old.name, she: m.she })); });
    const renamed = (e: Event) => { const n = (e as CustomEvent<string>).detail; if (typeof n === "string" && n) setMe((old) => ({ ...old, name: n })); };
    const voiced = (e: Event) => { const v = (e as CustomEvent<string>).detail; setMe((old) => ({ ...old, she: v !== "he" })); };
    window.addEventListener("gm-name", renamed); window.addEventListener("gm-voice", voiced);
    return () => { live = false; window.removeEventListener("gm-name", renamed); window.removeEventListener("gm-voice", voiced); };
  }, [on]);
  return on ? me : { name: "", she: true };
}
/** Has the owner given it a name of their own? */
export const isOwnName = (name: string): boolean => !!name && name !== MANAGER;
