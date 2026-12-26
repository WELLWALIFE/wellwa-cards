// Where an alert opens. Alerts are written in many places, some from before the app had today's screens: "/leads", "/dashboard",
// "/settings" and "/whatsapp" opened the OLD pages, which a phone user never sees otherwise (launch list of 26 Dec 2026, A10).
// One map, used by notify(): every caller, old or new, opens a screen that exists today. Pure; test: app-path.test.mjs.

/** Old screen → today's screen. A query on the old address is dropped: the old pages' queries mean nothing on the new ones. */
const OLD_SCREENS: Record<string, string> = {
  "/dashboard": "/poster",
  "/leads": "/poster/crm",
  "/whatsapp": "/poster/crm",
  "/settings": "/poster/plan",
  "/billing": "/poster/plan",
};

/** The path an alert should open: today's screen for an old one, the app's Home for nothing or for an address outside the site. */
export function appPath(path?: string | null): string {
  const p = String(path ?? "").trim();
  if (!p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return "/poster";
  const base = p.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (base === "/") return "/poster";
  return Object.hasOwn(OLD_SCREENS, base) ? OLD_SCREENS[base] : p;
}
