"use client";
// Undo / Redo for an edit screen's own changes (owner, 26 Oct 2026: "patti par dono button — undo aur redo, center me"). The screen
// passes its working copy as a string (JSON); every change is a step back, up to 50. Saved = a fresh start (`reset` changes).
import { useEffect, useRef, useState } from "react";

const BURST = 1200;

export type EditHistory = { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };

export function useEditHistory(value: string | null, apply: (v: string) => void, reset: unknown): EditHistory {
  const [past, setPast] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);
  const last = useRef<string | null>(null);
  const skip = useRef(false);
  // Typing is one step, not one per letter (found on the demo shop, 9 Dec 2026: a typed line took 19 Undo taps, and 50 letters pushed every
  // earlier change out of the history). A change within BURST ms of the last one joins its step; an Undo / Redo starts a new one.
  const lastAt = useRef(0);
  const applyRef = useRef(apply);
  useEffect(() => { applyRef.current = apply; });
  // A fresh start after loading or saving.
  // `last` starts from the copy as it is NOW, not from nothing: started from nothing, the first change after every Save was not a step
  // (Hide a section right after saving → "Unsaved changes" with Undo greyed out; review, 25 Nov 2026).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new start resets it; `value` is read as it is at that moment
  useEffect(() => { last.current = value; lastAt.current = 0; setPast([]); setFuture([]); }, [reset]);
  useEffect(() => {
    if (value === null) return;
    if (skip.current) { skip.current = false; last.current = value; return; }
    const prev = last.current;
    last.current = value;
    if (prev !== null && prev !== value) {
      const now = Date.now(), joined = now - lastAt.current < BURST;
      lastAt.current = now;
      if (!joined) setPast((p) => [...p.slice(-49), prev]);
      setFuture([]);
    }
  }, [value]);
  const undo = () => {
    if (!past.length || last.current === null) return;
    const back = past[past.length - 1], now = last.current;
    setPast(past.slice(0, -1)); setFuture([...future, now]);
    skip.current = true; lastAt.current = 0; last.current = back; applyRef.current(back);
  };
  const redo = () => {
    if (!future.length || last.current === null) return;
    const fwd = future[future.length - 1], now = last.current;
    setFuture(future.slice(0, -1)); setPast([...past, now]);
    skip.current = true; lastAt.current = 0; last.current = fwd; applyRef.current(fwd);
  };
  return { canUndo: past.length > 0, canRedo: future.length > 0, undo, redo };
}
