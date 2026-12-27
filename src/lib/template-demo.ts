// A template shown as a finished website (/templates/<key>/site) or card: the sample's city, phone and map are laid over it here, so
// that they are seen in the preview and never saved on anybody's card. Server only (reads the whole catalogue).
import type { Card } from "./types";
import type { CardTemplateDef } from "./templates";
import { findTemplate } from "./template-catalog";

export const PREVIEW_PREFIX = "preview-";

/** The card the public preview of a template draws. */
export function demoCard(tpl: CardTemplateDef): Card {
  const d = structuredClone(tpl.data);
  const demo = tpl.demo;
  return {
    ...d,
    id: `tpl-${tpl.key}`, username: `${PREVIEW_PREFIX}${tpl.key}`, plan: "pro", active: true, views: 0,
    createdAt: new Date().toISOString().slice(0, 10),
    ...(demo ? {
      seo: { ...(d.seo ?? {}), city: demo.city },
      links: d.links.map((l) => (l.type === "whatsapp" || l.type === "phone" ? { ...l, value: demo.phone }
        : l.type === "location" ? { ...l, value: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(demo.city)}` } : l)).filter((l) => l.value),
    } : {}),
  };
}

/** The sample card behind a preview's username ("preview-dentist-smile-studio"): the language switch and the booking sheet ask for it. */
export function previewCardOf(username: string): Card | null {
  if (!username.startsWith(PREVIEW_PREFIX)) return null;
  const tpl = findTemplate(username.slice(PREVIEW_PREFIX.length));
  return tpl && !tpl.brand && !tpl.draft ? demoCard(tpl) : null;
}
