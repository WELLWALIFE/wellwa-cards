"use client";
// One footer line on every website: Privacy · Terms · Refund policy (the business's own pages, lib/site-legal.ts), and the GSTIN
// for the whole-page designs whose footer had none. Drawn only when the server switched the pages on for this request
// (card.site.legalOn, set in app/c/[username]/render.tsx from SITE_LEGAL=1) — never in the editor preview, never stored.
import type { CSSProperties } from "react";
import type { Card } from "@/lib/types";
import { LEGAL_KINDS, LEGAL_LABEL } from "@/lib/site-legal";

export const legalShown = (card: Card) => !!(card.site as { legalOn?: boolean } | undefined)?.legalOn;

export function SiteLegalLinks({ card, href, ui, gst = false, className = "", style }: {
  card: Card;
  /** The address of a page of this website (the site's own hrefFor: /c/<user>/<slug>, or /<slug> on the owner's domain). */
  href: (slug: string) => string;
  ui: (en: string, hi: string) => string;
  /** Also print the GSTIN (for a footer that does not show it already). */
  gst?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  if (!legalShown(card)) return null;
  const gstin = gst ? (card.gstin ?? "").trim().toUpperCase() : "";
  return (
    <p className={`site-legal ${className}`} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 0, fontSize: 15, lineHeight: 1.3, ...style }} data-ui="">
      {LEGAL_KINDS.map((k) => (
        <a key={k} href={href(k)} style={{ display: "inline-flex", alignItems: "center", minHeight: 44, color: "inherit", textDecoration: "underline", textUnderlineOffset: 3 }}>{ui(LEGAL_LABEL[k].en, LEGAL_LABEL[k].hi)}</a>
      ))}
      {gstin && <span className="mono">GSTIN {gstin}</span>}
    </p>
  );
}
