// The owner's own shortcuts on Home (owner, 26 Dec 2026: "main wale tab do, saath me add shortcut"): a list of screen addresses, kept on
// the account (user_metadata.home_tools), so every phone shows the same. Nothing kept = the main five. Pure; tested in home-tools.test.mjs.
export const MAX_SHORTCUTS = 12;
export const MAIN_TOOLS = ["/poster/crm", "/poster/mobile", "/poster/website/edit", "/poster/create", "/poster/manager"];

/** What Home shows. `known`: the addresses that exist today (a tool taken out of the app drops off by itself). An empty list is the owner's choice. */
export function shortcutsOf(kept: unknown, known: (href: string) => boolean, orders = false): string[] {
  if (!Array.isArray(kept)) return orders ? ["/poster/orders", ...MAIN_TOOLS] : MAIN_TOOLS;
  return [...new Set(kept.filter((x): x is string => typeof x === "string" && known(x)))].slice(0, MAX_SHORTCUTS);
}
/** Put one on or take it off; a full list takes no more. */
export function toggleShortcut(list: string[], href: string): string[] {
  if (list.includes(href)) return list.filter((x) => x !== href);
  return list.length >= MAX_SHORTCUTS ? list : [...list, href];
}
