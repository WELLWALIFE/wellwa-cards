// A tap on a menu line that is no page (lib/site-header.ts MenuTarget): a link opens in a new tab; a part of the home page is scrolled to,
// under the header when that stays on top. Browser only (called from a tap). Used by the Premium shell and the basic website.

/** The part on screen now: the basic website marks its sections data-hk, a Premium home data-blk, a whole-page design data-wsec / data-sec. */
function partOf(sec: string): HTMLElement | null {
  const kind = sec.slice(0, sec.indexOf(":")), key = CSS.escape(sec.slice(sec.indexOf(":") + 1));
  const box = document.querySelector<HTMLElement>(kind === "blk" ? `[data-blk="${key}"]` : kind === "hk" ? `[data-hk="${key}"]` : `[data-wsec="${key}"],[data-sec="${key}"]`);
  // the markers take no room themselves (display: contents, one inside the other): the section is what stands inside
  let at: HTMLElement | null = box;
  while (at && getComputedStyle(at).display === "contents") at = [...at.children].find((e): e is HTMLElement => e instanceof HTMLElement && getComputedStyle(e).display !== "none") ?? null;
  return at;
}
/** How much of the window's top the header covers. */
function covered(): number {
  const h = document.querySelector<HTMLElement>("header");
  const p = h ? getComputedStyle(h).position : "";
  return h && (p === "sticky" || p === "fixed") ? Math.min(h.offsetHeight, 160) : 0;
}
/** `opening`: the home page is only now being opened (the tap was on an inner page) — the part is then there at once, without a long glide. */
export function scrollToPart(sec: string, opening = false): void {
  const glide: ScrollBehavior = opening || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  let taken = false, tries = 0;
  const stop = () => { taken = true; };
  const EV = ["wheel", "touchstart", "keydown"] as const;
  EV.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
  const end = () => EV.forEach((e) => window.removeEventListener(e, stop));
  const off = (el: HTMLElement) => el.getBoundingClientRect().top - covered();
  const to = (el: HTMLElement, how: ScrollBehavior) => window.scrollTo({ top: Math.max(0, off(el) + window.scrollY), behavior: how });
  // Photos above the part can load on the way and push it down: once the page stands still it is put right, unless the visitor has
  // taken over or the page ends there.
  const settle = (el: HTMLElement, last: number, n: number) => {
    if (taken || n > 12 || !el.isConnected) return end();
    const y = Math.round(window.scrollY);
    if (y === last) {
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (Math.abs(off(el)) <= 12 || (atEnd && off(el) > 0)) { if (n > 3) return end(); } else to(el, "instant");
    }
    setTimeout(() => settle(el, y, n + 1), 350);
  };
  // the home page may still be opening: wait for the part, at most three seconds
  const look = () => {
    if (taken) return end();
    const el = partOf(sec);
    if (el) { to(el, glide); settle(el, -1, 0); } else if (++tries < 30) setTimeout(look, 100); else end();
  };
  setTimeout(look, 40);   // after the menu has closed and the page has been redrawn (a timer: animation frames stop in a hidden window)
}
export const openLink = (url: string): void => { window.open(url, "_blank", "noopener,noreferrer"); };
