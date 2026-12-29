// Shubhora on the PC (29 Dec 2026): the same website installed on a Windows / Mac computer. Three ways, one code path:
//   1. Chrome / Edge "Install" (the manifest, src/app/manifest.ts: a window of its own, the title bar painted by us, shortcuts
//      on the icon, web+shubhora:// links, a CSV dropped on the icon);
//   2. the Electron shell in desktop/ (an installer; it loads shubhora.com and adds a silent print and a tray icon);
//   3. a plain browser tab — everything below also works there, only the install button changes.
// Everything in this file is pure (no React): tested by src/lib/pc.test.mjs.

/** The four screens on the app icon's right-click menu (manifest `shortcuts`) and in the Electron menu. */
export const PC_SHORTCUT_PAGES = [
  { key: "bill", en: "New bill", hi: "नया बिल", url: "/poster/mobile/bill" },
  { key: "poster", en: "Today's poster", hi: "आज का poster", url: "/poster" },
  { key: "crm", en: "CRM", hi: "CRM", url: "/poster/crm" },
  { key: "whatsapp", en: "WhatsApp", hi: "WhatsApp", url: "/poster/leads?tab=wa" },
] as const;

/** The pages the service worker keeps on the computer so billing goes on when the internet drops (public/sw.js must list the same). */
export const PC_OFFLINE_PAGES = ["/poster/mobile", "/poster/mobile/bill", "/poster/mobile/items", "/poster/mobile/bills", "/poster/crm"] as const;

export type BillAction = "new" | "print" | "search" | "save";
type Mod = "ctrl" | "alt" | "none";
/** The keyboard on the bill screen. "ctrl" is Ctrl on Windows / Linux and ⌘ on a Mac. Chrome and Edge keep Ctrl+N for themselves
 *  (a new browser window; a page cannot take it), so Alt+N does the same there; in the Electron shell the menu owns Ctrl+N. */
export const BILL_SHORTCUTS: readonly { action: BillAction; key: string; mod: Mod; label: string; en: string; hi: string; hint?: boolean }[] = [
  { action: "new", key: "n", mod: "ctrl", label: "Ctrl+N", en: "New bill", hi: "नया बिल" },
  { action: "new", key: "n", mod: "alt", label: "Alt+N", en: "New bill (in Chrome / Edge)", hi: "नया बिल (Chrome / Edge में)", hint: true },
  { action: "print", key: "p", mod: "ctrl", label: "Ctrl+P", en: "Print", hi: "Print" },
  { action: "search", key: "F2", mod: "none", label: "F2", en: "Search item", hi: "item खोजें" },
  { action: "save", key: "s", mod: "ctrl", label: "Ctrl+S", en: "Save bill", hi: "बिल save" },
];

type KeyLike = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean; repeat?: boolean };
/** Which bill action a key press means, or null. ⌘ counts as Ctrl (a Mac). Shift held, or Ctrl and Alt together: none of ours.
 *  A held-down key fires once. */
export function matchShortcut(e: KeyLike): BillAction | null {
  if (e.shiftKey || e.repeat) return null;
  const ctrl = !!(e.ctrlKey || e.metaKey), alt = !!e.altKey;
  if (ctrl && alt) return null;
  const mod: Mod = ctrl ? "ctrl" : alt ? "alt" : "none";
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const hit = BILL_SHORTCUTS.find((s) => s.key === k && s.mod === mod);
  return hit ? hit.action : null;
}

export type Platform = "windows" | "mac" | "linux" | "chromeos" | "android" | "ios" | "other";
export type Browser = "chrome" | "edge" | "safari" | "firefox" | "other";

/** The computer or phone, from the user-agent string. A touch Mac (an iPad that says "Macintosh") is iOS. */
export function platformOf(ua: string, touchMac = false): Platform {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touchMac)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/CrOS/.test(ua)) return "chromeos";
  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "mac";
  if (/Linux|X11/.test(ua)) return "linux";
  return "other";
}

/** The browser: Edge says "Edg/", Chrome says "Chrome/" without "Edg/" (Brave and Opera count as Chrome: same install box). */
export function browserOf(ua: string): Browser {
  if (/Edg\//.test(ua)) return "edge";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Chrome\/|CriOS\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}

/** The computer's "Ctrl" word: ⌘ on a Mac. */
export const ctrlWord = (p: Platform) => (p === "mac" || p === "ios" ? "⌘" : "Ctrl");

/** A web+shubhora:// link (manifest `protocol_handlers`, /open?u=…) → a page of the app, or null for anything we do not know.
 *  web+shubhora://bill → new bill; web+shubhora://bill/<id> → that bill; crm, whatsapp, poster, items. Nothing outside the app ever. */
export function routeOfProtocol(u: string): string | null {
  let s = (u || "").trim();
  try { s = decodeURIComponent(s); } catch { /* keep as it is */ }
  const m = /^web\+shubhora:\/\/?([a-z-]+)(?:\/([A-Za-z0-9_-]{1,64}))?\/?$/.exec(s);
  if (!m) return null;
  const [, what, id] = m;
  if (what === "bill") return id ? `/poster/mobile/bill/${id}` : "/poster/mobile/bill";
  if (what === "crm") return id ? `/poster/crm?lead=${id}` : "/poster/crm";
  if (what === "whatsapp") return "/poster/leads?tab=wa";
  if (what === "poster" || what === "home") return "/poster";
  if (what === "items") return "/poster/mobile/items";
  if (what === "repair") return id ? `/poster/mobile/repair/${id}` : "/poster/mobile/repairs";
  return null;
}

/* ---- The Electron shell (desktop/preload.js exposes window.shubhoraDesktop) ---- */
export type DesktopPaper = "58" | "80" | "a5" | "a4";
export type DesktopBridge = {
  version: string;
  platform: string;
  /** Prints the page as it stands, to the default printer, with no dialog. Resolves false when the printer refused or there is none. */
  print: (opts?: { paper?: DesktopPaper; silent?: boolean; copies?: number }) => Promise<boolean>;
  /** The printers the computer knows (name, and which one is the default). */
  printers?: () => Promise<{ name: string; isDefault: boolean }[]>;
};
declare global { interface Window { shubhoraDesktop?: DesktopBridge } }

/** Is this the Electron shell (desktop/)? */
export const isDesktopShell = (): boolean => typeof window !== "undefined" && !!window.shubhoraDesktop && typeof window.shubhoraDesktop.print === "function";

/** Is the site running as an installed app (Chrome / Edge "Install", or the shell)? */
export function isInstalledWindow(): boolean {
  if (typeof window === "undefined") return false;
  if (isDesktopShell()) return true;
  return !!window.matchMedia?.("(display-mode: standalone)").matches || !!window.matchMedia?.("(display-mode: window-controls-overlay)").matches;
}

/** Print the page: silent to the default printer in the shell, the browser's own print box everywhere else.
 *  Tells the caller "silent" or "dialog" so the screen can say "Printed" without a box having shown. */
export async function printDoc(paper?: DesktopPaper): Promise<"silent" | "dialog" | "failed"> {
  if (isDesktopShell()) {
    try { if (await window.shubhoraDesktop!.print({ paper, silent: true })) return "silent"; } catch { /* fall back to the browser's box */ }
    try { window.print(); return "dialog"; } catch { return "failed"; }
  }
  window.print();
  return "dialog";
}
