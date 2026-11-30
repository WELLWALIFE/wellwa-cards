"use client";
// Every photo on the public card and website goes through here. The browser is handed a srcset of resized
// WebP copies from Next's image optimiser (/_next/image, sharp on our own server, cached on disk) instead of
// the 1600px JPEG the owner uploaded: a product thumbnail on a phone comes down at ~30 KB instead of ~400 KB.
//
// Only pictures we can resize safely are optimised: our own files (/art, /wellwa, /api/stock) and the
// Supabase storage bucket. A data: URL (preview before publish), an SVG or a picture hot-linked from an
// outside site is shown as it is — the optimiser would refuse an unknown host and the photo would vanish.
import { getImageProps } from "next/image";
import { createContext, useContext } from "react";
import { preload } from "react-dom";

/** How a photo is described when its caller gave no words (most section, banner and gallery photos): the business in its own words
 *  ("TEST Family Clinic — Doctor in Rewari"), set once at the website's root (site-view.tsx). Google Images and screen readers read it;
 *  every photo had an empty description before (engine test bench, 30 Nov 2026: all 25 shops). A hidden picture stays silent. */
export const PicAlt = createContext("");

export type PicProps = {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  /** Above the fold: load at once (default: lazy). */
  eager?: boolean;
  /** The hero picture — fetched first, before scripts and fonts. Implies eager. */
  priority?: boolean;
  /** How wide the picture is laid out, in CSS units, so the browser picks the right copy. Default 100vw. */
  sizes?: string;
  /** A fixed-size picture (avatar, logo, thumbnail): its CSS width in px — gets 1x and 2x copies only. */
  w?: number;
  onClick?: React.MouseEventHandler<HTMLImageElement>;
  "aria-hidden"?: boolean | "true" | "false";
  draggable?: boolean;
  /** The photo's slot name on the website (lib/site-slots.ts), drawn as data-slot for the editor and the bench. */
  slot?: string;
};

const SUPABASE_HOST = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname; } catch { return ""; }
})();

/** True when the optimiser is allowed to fetch and resize this picture (mirrors images.remotePatterns). */
export function optimizable(src: string): boolean {
  if (!src) return false;
  if (src.startsWith("data:") || src.startsWith("blob:")) return false;
  // The trade templates' photos (public/art/tpl, 1400 px, q74) are already the size the page wants: the optimizer
  // only adds a slow first request per size (owner review, 13 Oct 2026: empty photo slots on the review board).
  if (src.startsWith("/art/tpl/")) return false;
  if (src.startsWith("/")) return !src.startsWith("//");
  try {
    const u = new URL(src);
    if (u.protocol !== "https:") return false;
    return u.hostname.endsWith(".supabase.co") || (!!SUPABASE_HOST && u.hostname === SUPABASE_HOST);
  } catch { return false; }
}

/** One resized copy of a picture (for canvas work), or the original when it cannot be optimised. */
export function picUrl(src: string, width: number): string {
  if (!optimizable(src) || src.split("?", 1)[0].endsWith(".svg")) return src;
  const { props } = getImageProps({ src, alt: "", width, height: width, quality: 75 });
  // The srcset's first entry is the 1x copy at this width.
  return props.srcSet?.split(",")[0]?.trim().split(" ")[0] || props.src;
}

/** Decode the same responsive resource a mounted picture will request. */
export function decodePic(src: string, sizes: string): Promise<void> {
  const image = new Image();
  if (optimizable(src)) {
    const { props } = getImageProps({ src, alt: "", fill: true, sizes, quality: 75 });
    image.sizes = sizes;
    if (props.srcSet) image.srcset = props.srcSet;
    image.src = props.src;
  } else {
    image.src = src;
  }
  return image.decode();
}

export function Pic({ src, alt, className, style, eager, priority, sizes, w, onClick, draggable, slot, ...rest }: PicProps) {
  const hidden = rest["aria-hidden"];
  const described = useContext(PicAlt);
  // The caller's words first; none given -> the business's own (a picture hidden from readers says nothing).
  const altText = alt?.trim() ? alt : hidden === true || hidden === "true" ? "" : described;
  const loading = eager || priority ? "eager" : "lazy";
  if (!optimizable(src)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={altText} className={className} style={style} loading={loading} decoding="async" onClick={onClick} draggable={draggable} aria-hidden={hidden} data-slot={slot} onError={retryOrHide(src)} />;
  }
  const { props } = getImageProps(
    w
      ? { src, alt: altText, width: w, height: w, loading, priority, quality: 75 }
      : { src, alt: altText, fill: true, sizes: sizes ?? "100vw", loading, priority, quality: 75 },
  );
  // The hero is announced in <head> before the body is parsed, so the browser asks for it first.
  if (priority && props.srcSet) preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes, fetchPriority: "high" });
  // Only the picture data is taken from Next: the layout stays ours (the component's style and width/height
  // attributes would pin the picture to a box, and every caller already sizes it with classes).
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={altText}
      className={className}
      style={style}
      loading={props.loading}
      decoding={props.decoding}
      fetchPriority={props.fetchPriority}
      sizes={props.sizes}
      srcSet={props.srcSet}
      src={props.src}
      onClick={onClick}
      draggable={draggable}
      aria-hidden={hidden}
      data-slot={slot}
      onError={retryOrHide(src)}
    />
  );
}

/** A picture that did not come (owner, 28 Nov 2026: empty boxes on live websites): the resized copy failed → ask for the original once;
 *  that failed too (the file was deleted from storage) → hide the broken-image icon, so the box shows its own background, not an error. */
function retryOrHide(original: string): React.ReactEventHandler<HTMLImageElement> {
  return (e) => {
    const el = e.currentTarget;
    if (el.dataset.retried !== "1" && el.getAttribute("srcset")) {
      el.dataset.retried = "1";
      el.removeAttribute("srcset");
      el.removeAttribute("sizes");
      el.src = original;
      return;
    }
    el.dataset.broken = "1";
    el.style.visibility = "hidden";
  };
}
