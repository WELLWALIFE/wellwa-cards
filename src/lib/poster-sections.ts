// The old desktop dashboard (/dashboard, /leads, /settings …) → today's screen in the Shubhora app. Until 31 Dec 2026 these opened
// eleven copies of the old pages under /poster/d/<section>; only /poster/d/editor (the card's full editor) is left there.
// Used by /poster/d/[section] (an old link or bookmark) and by /poster/leads (links inside the WhatsApp screen). Pure; test:
// poster-sections.test.mjs.

/** Old dashboard section → today's screen. */
export const SECTION_NOW: Record<string, string> = {
  overview: "/poster",
  dashboard: "/poster",
  cards: "/poster/site",
  leads: "/poster/crm",
  ads: "/poster/ads",
  whatsapp: "/poster/leads?tab=wa",
  analytics: "/poster/numbers",
  ai: "/poster/write",
  studio: "/poster/video",
  tools: "/poster/tools",
  settings: "/poster/plan",
  partner: "/poster/business",
};

/** Where /poster/d/<section> opens today; an unknown section opens Home. Never called for "editor". */
export function sectionNow(section: string): string {
  return Object.hasOwn(SECTION_NOW, section) ? SECTION_NOW[section] : "/poster";
}

/** Desktop dashboard path → Shubhora app path (same feature inside the phone shell); null = not a dashboard path. */
export function appPath(href: string): string | null {
  const m = href.match(/^\/(dashboard|cards|leads|ads|whatsapp|analytics|ai|studio|tools|settings|partner)(?:\/([^/?#]+))?/);
  if (!m) return null;
  if (m[1] === "cards" && m[2]) return `/poster/d/editor?id=${m[2]}`;
  return sectionNow(m[1]);
}
