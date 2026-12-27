// The ONE floating button (launch list of 26 Dec 2026, F2: "AI Manager, Help, share screen, Finish setup cover a third of a phone: one
// place, never over the content"). Which choices its menu holds, and whether the button shows at all. The rules only: nothing here reads
// or writes. No 'use client', no 'server-only'. Test: float-dock.test.mjs. The screen: components/poster/float-dock.tsx.

export type FloatKey = "manager" | "help" | "share" | "setup";
export type FloatFacts = {
  signedIn: boolean;
  /** A staff login has its own bar and menu: none of the owner's buttons. */
  staff: boolean;
  /** The screen the person is on ("/poster/crm"). */
  path: string;
  /** The AI Manager's box exists for this account (its database step has run). */
  managerReady: boolean;
  /** The set-up has a step left (lib/journey.ts: nextFree). */
  setupLeft: boolean;
  /** "Finish setup" was closed with its cross in this visit (sessionStorage "setup-resume-hidden"). */
  setupHidden: boolean;
};

/** The set-up's own screens: "Finish set-up" there would point at the screen the person is on. */
const SETUP_SCREEN = /^\/poster\/(welcome|hello|setup|onboard|start|card\/build)(\/|$)/;

/** The choices, in the order they are shown. Empty = no button. */
export function floatEntries(f: FloatFacts): FloatKey[] {
  // The set-up by talking has its own mic and Send at the foot, where the button lay on top of them (27 Dec 2026).
  if (!f.signedIn || f.staff || /^\/poster\/hello\/?$/.test(f.path)) return [];
  const out: FloatKey[] = [];
  // AI Manager's own talk screen is it already; its work and set-up pages have the button.
  if (f.managerReady && !/^\/poster\/manager\/?$/.test(f.path)) out.push("manager");
  out.push("help", "share");
  if (f.setupLeft && !f.setupHidden && !SETUP_SCREEN.test(f.path)) out.push("setup");
  return out;
}

/** Is the button on the screen? `hidden`: put away with "Hide this button" for this visit. */
export const floatShows = (f: FloatFacts, hidden: boolean): boolean => !hidden && floatEntries(f).length > 0;
