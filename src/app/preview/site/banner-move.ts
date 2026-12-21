// The editor's window: the home banner's words and buttons are moved with the mouse (owner, 21 Dec 2026: "banner par jo button
// aur text hai … drag and drop, jahan set karna ho mouse se kheench ke wahin chhod dein"). A small handle sits over the words; while it
// is dragged the banner shows the places the design can draw, the one under the pointer lit, and the drop tells the editor
// (type "preview-banner-spot"), which keeps it as that banner's own side / place — the same setting as the Banner panel's buttons, so
// Undo, Save and a phone's layout work as always. Nothing here is on the public website.
import { BANNER_PLACES, bannerSpotAt, type BannerCan, type BannerSide } from "@/lib/site-banner";

type Can = Pick<BannerCan, "side" | "place">;
const NONE: Can = { side: [], place: false };
const ACROSS: BannerSide[] = ["left", "center", "right"];
const WORD: Record<string, string> = { left: "Left", center: "Centre", right: "Right", top: "Top", middle: "Middle", bottom: "Bottom" };

/** What the banner drawn here can move: the rule of lib/site-banner.ts bannerCan, read from the banner that is on the page (words over
 *  a full photo go anywhere; photo one side and words the other only swap, and only where they stand side by side). */
export function moveCanOf(cls: string, wide: boolean): Can {
  const has = (c: string) => cls.split(/\s+/).includes(c);
  if (has("ahb") || has("ahsf")) return { side: ACROSS, place: true };
  if (has("ahs") && wide) return { side: ["left", "right"], place: false };
  return NONE;
}

const PILL = "position:absolute;z-index:63;height:34px;padding:0 14px;border:0;border-radius:999px;background:#12144a;color:#fff;font:700 13px/1 system-ui,sans-serif;white-space:nowrap;cursor:grab;touch-action:none;user-select:none;box-shadow:0 6px 18px rgba(0,0,0,.35);display:inline-flex;align-items:center;gap:6px";

/** Puts the handle on the banner in view (or takes it away where the design places its words itself). Safe to call again and again:
 *  it only moves the one handle to where the words are now. */
export function placeBannerMove(key: string) {
  const old = document.getElementById("pv-move");
  if (document.getElementById("pv-move-grid")) return;   // a drag is on
  const sec = document.querySelector<HTMLElement>('.adv-slides > [data-slide][aria-hidden="false"] > section') ?? document.querySelector<HTMLElement>("section#adv-hero");
  const title = sec?.querySelector<HTMLElement>('[data-slot="hero.title"]') ?? null;
  const can = sec ? moveCanOf(sec.className, window.innerWidth >= 900) : NONE;
  if (!sec || !title || !sec.offsetHeight || (!can.side.length && !can.place)) { old?.remove(); return; }
  if (getComputedStyle(sec).position === "static") sec.style.position = "relative";
  const h = old ?? document.createElement("button");
  if (!old) {
    h.id = "pv-move"; h.setAttribute("type", "button"); h.setAttribute("data-ui", "");
    h.textContent = "✥ Drag words";
    h.title = "Drag to move the words and buttons on the banner / Banner के शब्द और बटन खींचकर जगह बदलें";
    h.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
  }
  if (h.parentElement !== sec) sec.appendChild(h);
  // over the first line of the words (the small line, else the big one), on the side the words are on
  const first = (title.closest<HTMLElement>(".adv-wrap")?.firstElementChild as HTMLElement | null) ?? title;
  const s = sec.getBoundingClientRect(), t = title.getBoundingClientRect(), f = (first.offsetHeight ? first : title).getBoundingClientRect();
  const k = Number(getComputedStyle(document.documentElement).getPropertyValue("--pv-k")) || 1;
  const align = getComputedStyle(title).textAlign;
  const side = align === "center" ? "center" : align === "right" || align === "end" ? "right" : "left";
  const x = side === "center" ? t.left + t.width / 2 : side === "right" ? t.right : t.left;
  const top = Math.max(6, Math.min(f.top, t.top) - s.top - 34 * k - 8);
  h.style.cssText = `${PILL};left:${Math.round(x - s.left)}px;top:${Math.round(top)}px;transform:translateX(${side === "center" ? "-50%" : side === "right" ? "-100%" : "0"}) scale(${k});transform-origin:${side === "center" ? "50%" : side === "right" ? "100%" : "0"} 0`;
  h.onpointerdown = (e) => startDrag(e, h, sec, can, key);
}

function startDrag(e: PointerEvent, h: HTMLElement, sec: HTMLElement, can: Can, key: string) {
  if (e.button > 0) return;
  e.preventDefault(); e.stopPropagation();
  // The sliding banners stay on this one while it is worked on (hero-slides.tsx listens for "adv-slide").
  const stack = sec.closest(".adv-slides");
  const slide = stack && sec.parentElement ? Array.from(stack.querySelectorAll(":scope > [data-slide]")).indexOf(sec.parentElement) : -1;
  if (slide >= 0) window.dispatchEvent(new CustomEvent("adv-slide", { detail: slide }));
  const cols = can.side.length ? can.side : [undefined], rows = can.place ? [...BANNER_PLACES] : [undefined];
  const k = Number(getComputedStyle(document.documentElement).getPropertyValue("--pv-k")) || 1;
  const grid = document.createElement("div");
  grid.id = "pv-move-grid"; grid.setAttribute("data-ui", "");
  grid.style.cssText = `position:absolute;inset:0;z-index:62;display:grid;grid-template-columns:repeat(${cols.length},1fr);grid-template-rows:repeat(${rows.length},1fr);background:rgba(18,20,74,.38);pointer-events:none`;
  const cells: { el: HTMLElement; side?: string; place?: string }[] = [];
  for (const place of rows) for (const side of cols) {
    const el = document.createElement("div");
    el.textContent = [place ? WORD[place] : "", side ? WORD[side] : ""].filter(Boolean).join(" · ");
    el.style.cssText = `display:grid;place-items:center;margin:${Math.round(4 * k)}px;border:${Math.max(2, Math.round(2 * k))}px dashed rgba(255,255,255,.6);border-radius:${Math.round(12 * k)}px;color:#fff;font:700 ${Math.round(14 * k)}px/1.2 system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.6);transition:background .12s`;
    grid.appendChild(el); cells.push({ el, side, place });
  }
  sec.appendChild(grid);
  h.style.cursor = "grabbing";
  const at = (ev: PointerEvent) => { const r = sec.getBoundingClientRect(); return { spot: bannerSpotAt(ev.clientX - r.left, ev.clientY - r.top, r.width, r.height, can), inside: ev.clientX > r.left - 40 && ev.clientX < r.right + 40 && ev.clientY > r.top - 40 && ev.clientY < r.bottom + 40 }; };
  const paint = (ev: PointerEvent) => {
    const { spot, inside } = at(ev);
    for (const c of cells) { const on = inside && c.side === spot.side && c.place === spot.place; c.el.style.background = on ? "rgba(255,255,255,.34)" : "transparent"; c.el.style.borderStyle = on ? "solid" : "dashed"; }
  };
  const end = (ev: PointerEvent, drop: boolean) => {
    h.onpointermove = null; h.onpointerup = null; h.onpointercancel = null;
    try { h.releasePointerCapture(ev.pointerId); } catch { /* already released */ }
    grid.remove(); h.style.cursor = "grab";
    const { spot, inside } = at(ev);
    if (!drop || !inside) return;
    try { window.parent.postMessage({ type: "preview-banner-spot", key, slide, side: spot.side ?? "", place: spot.place ?? "" }, window.location.origin); } catch { /* ignore */ }
  };
  try { h.setPointerCapture(e.pointerId); } catch { /* an old browser: the drag still ends on the handle */ }
  h.onpointermove = paint;
  h.onpointerup = (ev) => end(ev, true);
  h.onpointercancel = (ev) => end(ev, false);
  paint(e);
}
