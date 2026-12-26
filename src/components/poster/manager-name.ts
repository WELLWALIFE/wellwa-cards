"use client";
// The name the owner gave the AI Manager (its card, components/poster/manager-partner.tsx, says "gm-name" when it changes). One small
// read for every part of a screen that shows it: the floating button, the sheet, the AI Manager's own screen.
import { useEffect, useState } from "react";
import { api } from "@/lib/poster-client";

export const MANAGER = "AI Manager";
let asking: Promise<string> | null = null;
const ask = (): Promise<string> => {
  asking ??= api<{ name?: string }>("/api/manager/partner?name=1")
    .then((r) => (r.ok && r.data.name ? r.data.name : ""))
    .catch(() => "")
    // Asked once for the parts of one screen; the next screen asks again (another account may have signed in).
    .finally(() => { setTimeout(() => { asking = null; }, 3000); });
  return asking;
};

/** "" until known, then "AI Manager" or the owner's own name for it. `on`: false while nobody is signed in (nothing is asked then). */
export function useManagerName(on = true): string {
  const [name, setName] = useState("");
  useEffect(() => {
    if (!on) return;
    let live = true;
    void ask().then((n) => { if (live && n) setName(n); });
    const renamed = (e: Event) => { const n = (e as CustomEvent<string>).detail; if (typeof n === "string" && n) setName(n); };
    window.addEventListener("gm-name", renamed);
    return () => { live = false; window.removeEventListener("gm-name", renamed); };
  }, [on]);
  return on ? name : "";
}
/** Has the owner given it a name of their own? */
export const isOwnName = (name: string): boolean => !!name && name !== MANAGER;
