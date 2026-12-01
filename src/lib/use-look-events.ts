"use client";
// Phase 7 round 2 (docs/kit-grows.md) — usage teaches the kit: the on-page editor tells the server what the owner did with a look
// (kept / undone / replaced). The rules are in lib/look-events.ts (pure, tested); this hook only watches the website's looks, asks
// those rules, and posts the answer to /api/site/look-event.
//
// It must never slow or break the editor: nothing here is awaited by the page, every failure is swallowed, the request is `keepalive`
// (it finishes even when the owner leaves right after Save), and when the table is not in the database the server just says so.
import { useEffect, useMemo, useRef } from "react";
import { authHeaders } from "@/lib/poster-client";
import { lookSaved, lookStep, looksOf, newLookSession, type LookSend } from "@/lib/look-events";

/** Fire and forget. */
export function sendLookEvents(cardId: string | undefined, events: LookSend[]): void {
  if (!events.length || typeof fetch !== "function") return;
  void (async () => {
    try {
      const headers = await authHeaders();
      await fetch("/api/site/look-event", { method: "POST", keepalive: true, cache: "no-store", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ cardId, events: events.slice(0, 24) }) });
    } catch { /* recording is never the owner's problem */ }
  })();
}

/**
 * `site` = the card's website as the editor shows it now; `dirty` = it has unsaved changes (a change of looks while nothing is
 * unsaved is the card coming from the server, not the owner's hand). Answers two calls for the editor:
 *   mark("undo" | "redo")   just before the bar's ↶ / ↷ is applied
 *   saved(site, putBack)    right after a Save went through (`putBack` = the "as before the last Save" button)
 */
export function useLookEvents(cardId: string | undefined, site: unknown, dirty: boolean) {
  const session = useRef(newLookSession());
  const cause = useRef<{ c: "undo" | "redo"; at: number } | null>(null);
  const id = useRef(cardId);
  useEffect(() => {
    try {
      if (id.current !== cardId) { id.current = cardId; session.current = newLookSession(); }
      const m = cause.current; cause.current = null;
      const why = m && Date.now() - m.at < 3000 ? m.c : dirty ? "edit" : "load";
      sendLookEvents(cardId, lookStep(session.current, looksOf(site), why));
    } catch { /* never the editor's problem */ }
  }, [cardId, site, dirty]);
  return useMemo(() => ({
    mark: (c: "undo" | "redo") => { cause.current = { c, at: Date.now() }; },
    saved: (savedSite: unknown, putBack = false) => { try { sendLookEvents(id.current, lookSaved(session.current, looksOf(savedSite), putBack)); } catch { /* ignore */ } },
  }), []);
}
