// The owner's colour and corners in a design that draws its whole page itself (site-adv/food.tsx, campus.tsx, care.tsx …). Those pages
// come in colours of their own, so a colour tapped in the editor changed nothing there, while it repainted a design made of sections at
// once. The editor is to be the same in all twelve designs (owner, 27 Dec 2026: "डिजाइन कोई भी हो, एडिट कर पाए"), so the same row of
// colours and the same three corners now reach them too.
//
// Rules:
//   • nothing changes for a website that is live: the colour is worn only with the mark `palette.paint` (written when the owner taps a
//     colour while wearing such a design), the corners only with `palette.corners` (the mark the bridal stores already use);
//   • the design keeps what makes it itself — its paper, its second colour (the campus sun, the estate's brass, the profile's gold);
//     only its main colour and the tints made from it move;
//   • words stay readable: every colour that carries words is taken darker (or lighter) until it does.
// Pure; index.tsx puts the result after the design's own CSS.
import { designKey, partTone, type DesignKey } from "./design-parts";
import { contrastOf, oklchToHex, type SitePalette } from "./site-style";
import type { AdvancedSpec, Shape } from "./site-advanced";

/** The root class of each design's page. */
const ROOT: Record<DesignKey, string> = { showroom: ".sr", kitchen: ".kt", care: ".cr", campus: ".cp", desk: ".dk", estate: ".ets", profile: ".pf" };
type Vars = Record<string, string>;

/** The first shade of a hue, from lightness `l` on in steps of `by`, on which words in each of `on` can be read (contrast `want`). */
function shade(l: number, c: number, h: number, by: number, want: number, ...on: string[]): string {
  let x = oklchToHex(l, c, h);
  for (let i = 0; i < 24 && on.some((o) => contrastOf(x, o) < want); i++) { l = Math.max(0.12, Math.min(0.94, l + by)); x = oklchToHex(l, c, h); }
  return x;
}

/** The colour names a design's CSS reads, in the owner's colour. */
function colours(k: DesignKey, p: Pick<SitePalette, "h" | "c">, parts: unknown): Vars {
  const h = p.h, grey = p.c < 0.03, warm = h > 25 && h < 80 && !grey;
  /** The colour's own strength, at most `max`: a grey stays grey. */
  const c = (max: number, by = 1) => Math.min(max, p.c * by);
  if (k === "kitchen") {
    const acc = shade(0.54, c(0.17, 1.15), h, -0.015, 4.6, "#ffffff", "#fbf5ec");
    return { acc, "acc-sh": `${acc}59`, "acc-lt": oklchToHex(0.89, c(0.09, 0.6), h) };
  }
  if (k === "campus") {
    const deep = oklchToHex(0.26, c(0.13), h);
    return {
      ind: shade(0.4, c(0.17, 1.1), h, -0.015, 8, "#ffffff"), "ind-2": oklchToHex(0.46, c(0.18, 1.1), h), deep,
      ink: oklchToHex(0.2, c(0.065, 0.5), h), mu: shade(0.49, c(0.045, 0.4), h, -0.015, 5, "#ffffff"), bg: oklchToHex(0.972, c(0.012, 0.12), h), ln: oklchToHex(0.905, c(0.026, 0.22), h),
      "ind-t": oklchToHex(0.952, c(0.026, 0.25), h), "ind-t2": oklchToHex(0.925, c(0.03, 0.28), h), "ft-w": oklchToHex(0.92, c(0.02, 0.18), h),
      "deep-28": `${deep}47`, "deep-35": `${deep}59`, "deep-45": `${deep}73`, "deep-90": `${deep}e6`,
    };
  }
  if (k === "desk") return { acc: shade(0.78, c(0.16, 1.2), h, 0.015, 7.4, "#11161d"), "acc-sh": oklchToHex(0.6, c(0.13), h) };
  if (k === "estate") return { acc: shade(0.38, c(0.08, 0.62), h, -0.015, 8, "#ffffff"), "acc-2": shade(0.46, c(0.09, 0.68), h, -0.015, 5.4, "#ffffff"), ft: oklchToHex(0.21, c(0.018, 0.16), h), "pic-bg": oklchToHex(0.3, c(0.02, 0.16), h) };
  if (k === "profile") {
    // A saffron, an orange or a gold is worn bright, as the design's own saffron is; every other colour deep.
    const deep = warm ? shade(0.5, c(0.16), h, -0.015, 5.6, "#ffffff") : shade(0.36, c(0.14, 1.05), h, -0.015, 8, "#ffffff"), deep2 = oklchToHex(warm ? 0.3 : 0.23, c(0.09, 0.7), h);
    return {
      deep, deep2, soft: oklchToHex(0.973, c(0.012, 0.12), h), ink: oklchToHex(0.2, c(0.035, 0.28), h), mu: shade(0.47, c(0.045, 0.36), h, -0.015, 5, "#ffffff"), ln: oklchToHex(0.905, c(0.026, 0.22), h),
      "sc-a": `${deep2}38`, "sc-b": `${deep2}ea`,
    };
  }
  if (k === "showroom") return grey ? {} : { acc: shade(0.48, c(0.17, 1.1), h, -0.015, 5.6, "#ffffff"), "acc-d": shade(0.41, c(0.15), h, -0.015, 7, "#ffffff"), band: oklchToHex(0.27, c(0.06, 0.5), h) };
  // The Practice wears the palette's hue by itself (--h), at a strength of its own; a grey has no hue to wear, so there it is said in full.
  if (k === "care" && p.c < 0.05 && !partTone("care", parts)) {
    return { acc: shade(0.45, p.c, h, -0.015, 5.6, "#ffffff"), "acc-d": oklchToHex(0.32, p.c, h), tint: oklchToHex(0.975, 0.003, h), tint2: oklchToHex(0.945, 0.005, h), ink: oklchToHex(0.24, 0.008, h), mu: oklchToHex(0.46, 0.008, h), ln: oklchToHex(0.91, 0.005, h) };
  }
  return {};
}

/** The corners of each design for "sharp", "soft" and "round": --r = its cards, --rb = its buttons (999px where they are pills), --rk = a
 *  factor on corners written as a number, --rx = what is added to them. A name left out keeps the design's own. */
const CORNERS: Record<DesignKey, Record<Shape, Vars>> = {
  kitchen: { sharp: { r: "3px", rb: "3px" }, soft: { r: "16px", rb: "12px" }, pill: { r: "28px", rb: "999px" } },
  care: { sharp: { r: "3px", rk: ".15" }, soft: { r: "20px", rk: "1" }, pill: { r: "30px", rk: "1.7" } },
  showroom: { sharp: { r: "3px", rb: "3px", rk: ".15" }, soft: { r: "20px", rb: "12px", rk: "1" }, pill: { r: "32px", rb: "999px", rk: "1.6" } },
  desk: { sharp: { r: "0px" }, soft: { r: "12px" }, pill: { r: "22px" } },
  campus: { sharp: { rk: ".12" }, soft: { rk: "1" }, pill: { rk: "1.7" } },
  estate: { sharp: { rx: "-2px", rp: "0px" }, soft: { rx: "8px", rp: "14px" }, pill: { rx: "24px", rp: "28px" } },
  profile: { sharp: { rx: "-4px" }, soft: { rx: "8px" }, pill: { rx: "20px" } },
};

/** What the owner's own colour and corners add to a whole-page design's CSS ("" = nothing chosen: the page as it always was). */
export function paintCss(spec: Pick<AdvancedSpec, "seed" | "palette" | "shape" | "parts">, pal: Pick<SitePalette, "h" | "c">): string {
  const k = designKey(spec.seed);
  if (!k) return "";
  const v: Vars = { ...(spec.palette.paint ? colours(k, pal, spec.parts) : {}), ...(spec.palette.corners ? CORNERS[k][spec.shape] ?? {} : {}) };
  const names = Object.keys(v);
  return names.length ? `.site[data-adv] ${ROOT[k]}{${names.map((n) => `--${n}:${v[n]}`).join(";")}}` : "";
}

/** The main colour of a painted design, for what stands outside its page (the cart bar, the "install app" box); "" = not painted. */
export function paintAccent(spec: Pick<AdvancedSpec, "seed" | "palette" | "parts">, pal: Pick<SitePalette, "h" | "c">): string {
  const k = designKey(spec.seed);
  if (!k || !spec.palette.paint) return "";
  const v = colours(k, pal, spec.parts);
  return k === "desk" ? "#11161d" : v.ind ?? v.deep ?? v.acc ?? (k === "care" ? oklchToHex(0.48, 0.095, pal.h) : "");
}

/** The colours a whole-page design comes in, for the "this design's own" swatch in the editor: [deep, main, light]. */
const OWN: Record<DesignKey, [string, string, string]> = {
  kitchen: ["#2b1b12", "#b23a17", "#fbf5ec"], campus: ["#12145a", "#23268f", "#ffc83d"], desk: ["#11161d", "#5d6570", "#f5a524"], estate: ["#17201c", "#1f4a3c", "#9a7a44"],
  profile: ["#0a1a40", "#13295e", "#f0a81c"], showroom: ["#161616", "#6b6b6b", "#f2f2f0"], care: ["#0d3b3f", "#0f6f74", "#dff1f1"],
};
export const ownColours = (seed: unknown): [string, string, string] | null => {
  const k = designKey(seed);
  return k ? OWN[k] : /\|fix:bridal-/.test(String(seed ?? "")) ? ["#2a2226", "#7a1f2e", "#c8a04a"] : null;
};
