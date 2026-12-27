"use client";
// The left menu of a computer can be put away and brought back (owner, 27 Dec 2026: "left menu hide karna ho to kar sake, reopen karna ho
// to kar sake, taaki poori screen par CRM achhe se open ho"). The choice stays on this computer (localStorage "shubhora.side" = "0" when
// hidden) and is a mark on <html> (data-side="0"), set before the page is drawn (app/layout.tsx); the widths are in globals.css. Phones
// have no left menu, nothing changes there.
import { Menu, PanelLeftClose } from "lucide-react";

const KEY = "shubhora.side";
function mark(hidden: boolean) { if (hidden) document.documentElement.dataset.side = "0"; else delete document.documentElement.dataset.side; }
function setSide(hidden: boolean) {
  try { if (hidden) localStorage.setItem(KEY, "0"); else localStorage.removeItem(KEY); } catch { /* storage off: it holds until the page is loaded again */ }
  mark(hidden);
  // What measured its width (the website preview, a chart) measures again; the cursor goes to the button that undoes it.
  window.dispatchEvent(new Event("resize"));
  document.querySelector<HTMLButtonElement>(hidden ? ".side-show" : ".side-hide")?.focus({ preventScroll: true });
}
// A page reached without a full load (after login) did not run the script of the root page.
if (typeof window !== "undefined") { try { mark(localStorage.getItem(KEY) === "0"); } catch { /* storage off */ } }

/** In the menu's own head. */
export function SideHide({ hi }: { hi: boolean }) {
  const name = hi ? "Menu छुपाएँ" : "Hide the menu";
  return <button type="button" onClick={() => setSide(true)} aria-label={name} title={name} className="side-hide grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2 hover:text-ink"><PanelLeftClose className="h-5 w-5" /></button>;
}
/** At the top left corner while the menu is hidden (drawn by globals.css only then). */
export function SideShow({ hi }: { hi: boolean }) {
  const name = hi ? "Menu खोलें" : "Open the menu";
  return <button type="button" onClick={() => setSide(false)} aria-label={name} title={name} className="side-show fixed left-2.5 top-3 z-40 hidden h-10 w-10 place-items-center rounded-xl border border-border bg-surface text-ink shadow-card hover:bg-surface2"><Menu className="h-5 w-5" /></button>;
}
