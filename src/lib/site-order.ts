// The website order (owner, 13 Nov 2026): the website is PAID for first and made afterwards, once, in the plan that was paid.
//   "Make my website" → the plans (Website Standard / Premium, one payment for the year) → payment → "Thank you — our team is working on
//   your website, delivered within 24–48 hours" → the build runs by itself on the server → live by itself 24 hours later (lib/site-ready.ts).
// Nothing is built before the payment (a build is one to three minutes of AI: it used to run before the plan sheet, and again every time
// the owner came back without paying). No free card is offered to a new account.
// Isomorphic: no 'use client', no 'server-only'.

export type SitePkg = "site_standard" | "site_premium";

/** What is charged, GST included, for one year (the packages sold since 4 Nov 2026). */
export const SITE_PKG: Record<SitePkg, { amount: number; label: string; title: string }> = {
  site_standard: { amount: 299900, label: "Website Standard", title: "Website Standard — 1 year" },
  site_premium: { amount: 599900, label: "Website Premium", title: "Website Premium — 1 year" },
};
/** The website made after sign-up, its free preview and its payment are Premium (owner, 27 Dec 2026: "site bhi premium banayein aur price
 *  bhi premium ka hi dikhaye"). Standard is still sold on the pricing page and renewed for who has it. */
export const PREVIEW_PKG: SitePkg = "site_premium";
/** A note as a person may read it: without the mark in front ("[pkg:site_premium]" was shown on the payment page, 27 Dec 2026). */
export const noteText = (note: string | null | undefined) => (note ?? "").replace(/^\s*\[pkg:[a-z_]+\]\s*/, "").replace(/^customise\b[\s:·-]*/i, "").trim();
export const isSitePkg = (v: unknown): v is SitePkg => v === "site_standard" || v === "site_premium";

/** A package payment is a "custom" payment request (lib/payments.ts) that carries this mark in its note. */
export const pkgNote = (p: SitePkg) => `[pkg:${p}]`;
/** "Premium + Customise" (owner, 14 Nov 2026): the Premium payment first, the customising charged afterwards as per the work. */
export const CUSTOM_MARK = "customise";
export const isCustomNote = (note: string | null | undefined) => !!pkgOfNoteRaw(note) && (note ?? "").includes(CUSTOM_MARK);
const pkgOfNoteRaw = (note: string | null | undefined) => /^\[pkg:(site_standard|site_premium)\]/.exec((note ?? "").trim());
/** Hours from the ORDER (the button tapped on the Make screen) to the delivery. Paid inside them: delivered when they end. Paid after
 *  them: made and live at once. */
export const ORDER_HOURS = 24;
export const pkgOfNote = (note: string | null | undefined): SitePkg | null => {
  const m = /^\[pkg:(site_standard|site_premium)\]/.exec((note ?? "").trim());
  return m ? (m[1] as SitePkg) : null;
};

/** Where the order stands, for the screens:
 *   none     no package and nothing ordered          → the Make screen's three buttons
 *   pay      a website was ordered but not paid      → the order page: thank you + Pay (never "Make my website" again)
 *   queued   paid, the build has not started         → the thank-you page (it starts the build)
 *   building paid, the build is running              → the thank-you page
 *   waiting  made; goes live by itself at `readyAt`  → the thank-you page / the app
 *   preview  not paid; the free preview (lib/site-preview.ts) is made or being made — private, at /preview/<token> only; payment makes it live
 *   live     the website shows to visitors */
export type OrderStage = "none" | "pay" | "preview" | "queued" | "building" | "waiting" | "live";
/** The account's free preview (Part 5, lib/site-preview.ts), as the screens show it. `url` is the private /preview/<token> link. */
export type PreviewInfo = { url: string; until: string | null; daysLeft: number; plan: SitePkg; made: boolean; ended: boolean; /** Not made yet and its build is running now (not made and not building = the build failed: "Try again"). */ building: boolean; /** Made from a template (lib/template-preview-server.ts): this design's number (0 = the first) of how many. */ design?: { n: number; of: number } | null };
export type OrderState = {
  stage: OrderStage;
  pkg: SitePkg | "custom" | "";
  /** The website ordered but not yet paid, and its payment request. */
  wanted: SitePkg | null;
  pay: { code: string; amount: number } | null;
  /** Premium + Customise was the one ordered. */
  custom: boolean;
  /** When the order was placed (the 24 hours run from here). */
  orderedAt: string | null;
  until: string | null;
  readyAt: string | null;
  /** Super Admin → Websites → Pause: the website is held (visitors see the card) and the 24-hour clock does not make it live. */
  paused: boolean;
  hasCard: boolean;
  /** Website Premium is paid and the website is made, but its Premium design is not there (the design step failed or was cut off): it
   *  is started again from the order / choose screens, so a Premium order never stays a Standard website. */
  premiumPending: boolean;
  /** Paid, and the website is the template the owner confirmed: the AI's better words for it are still to be written (started by the
   *  order page, once; the design does not change). */
  wordsPending?: boolean;
  /** The website is delivered and its owner has not picked (or confirmed) one of the six designs yet: the app opens on the choose screen
   *  until they do (owner, 14 Nov 2026: "app band karke khola to wahi page kyon nahi khula?"). Only for websites made by an order. */
  chooseDesign: boolean;
  /** Paid, no website, and a Super Admin "Fresh start" the owner has not reviewed yet (lib/fresh-start.ts): nothing builds — the app sends
   *  them through the set-up walk first. */
  review?: boolean;
  /** Paid, no website, and a Fresh start since: the website is made only when the owner taps Make on the review screen (POST start with
   *  go: true) — never by the order page or the Home screen on their own. */
  fresh?: boolean;
  /** The free preview, when the account has one that is not paid yet (stage "preview"). */
  preview?: PreviewInfo | null;
  /** The account may still make its free preview: the "See my website free (preview)" button shows (false before migration 0117). */
  previewOk?: boolean;
  /** The free preview could not be made (its tries used up, or still not made after 3 days): the normal Pay buttons, with a short note. */
  previewFailed?: boolean;
  /** The last payment for the package, for the receipt. */
  receipt: { amount: number; paymentId: string; paidAt: string; label: string } | null;
};

/** Set by "Make my website" on this phone: coming back opens the plans, not the Make screen. */
export const SITE_INTENT_KEY = "shubhora.site-intent";
