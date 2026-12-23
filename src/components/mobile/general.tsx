"use client";
// "Bills & accounts" for any trade is the Mobile shop's screens with the phone-only parts left out (owner, 23 Dec 2026). Every screen
// asks useGeneral(); the answer comes with each API call's `access.general` (noteGeneral) and is kept on the phone, so a screen opened
// offline, or before its first answer, already shows the right words.
import { useSyncExternalStore } from "react";

const KEY = "ms_general";
let cur: boolean | null = null;
const subs = new Set<() => void>();
const read = () => { if (cur === null) { try { cur = localStorage.getItem(KEY) === "1"; } catch { cur = false; } } return cur; };
export function noteGeneral(v: unknown) {
  if (typeof v !== "boolean" || v === read()) return;
  cur = v;
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function useGeneral(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, read, () => false);
}
/** The module's name on every screen and back link. */
export const shopLabel = (general: boolean, hi: boolean) => (general ? (hi ? "बिल और हिसाब" : "Bills & accounts") : (hi ? "मोबाइल दुकान" : "Mobile shop"));
