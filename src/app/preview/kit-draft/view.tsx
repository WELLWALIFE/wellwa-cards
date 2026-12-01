"use client";
// One drafted section on one of the bench's TEST shops, as a website would draw it: the site's tokens (the safe default design in
// a warm colour), the shared section rules and the renderer's own CSS — the same three the Kit inbox's preview uses, but in a real
// page at the browser's own width, so the bench's checks see a phone as a phone. `?shop=full|hindi|sparse` picks the shop; the recipe
// comes from localStorage "kit-draft-bench" and goes through validateRecipe inside <DraftSection> like every other draw.
// The page marks itself `data-kit-ready` once it has drawn — or has decided there is nothing to draw (`data-draft` is then absent).
import { useEffect, useMemo, useState } from "react";
import { SAFE_SPEC, advancedVars } from "@/lib/site-advanced";
import { ADV_BASE_CSS } from "@/components/site-adv/shared";
import { DRAFT_CSS, DraftSection, type DraftCtx } from "@/components/site-adv/draft";
import { BENCH_SHOPS } from "@/lib/kit-draft-sample";

const KEY = "kit-draft-bench";
const CSS = `.site[data-adv]{${advancedVars({ themeColor: "#b23a17" }, SAFE_SPEC)}}${ADV_BASE_CSS}${DRAFT_CSS}
.kb-head{padding:28px var(--gutter) 20px;background:var(--paper);border-bottom:1px solid var(--line)}
.kb-head h1{margin:0;font-family:var(--font-display);font-weight:var(--display-w);font-size:1.5rem;line-height:1.3;color:var(--ink);overflow-wrap:anywhere}
.kb-head p{margin:6px 0 0;max-width:60ch;font-size:.9375rem;line-height:1.5;color:var(--muted)}
.kb-none{padding:32px var(--gutter);font-size:.9375rem;color:var(--muted)}`;

export function KitDraftPreview() {
  const [state, setState] = useState<{ recipe: unknown; shop: (typeof BENCH_SHOPS)[number] } | null>(null);
  useEffect(() => {
    let recipe: unknown = null;
    try { recipe = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { recipe = null; }
    let key = "";
    try { key = new URLSearchParams(window.location.search).get("shop") ?? ""; } catch { key = ""; }
    setState({ recipe, shop: BENCH_SHOPS.find((s) => s.key === key) ?? BENCH_SHOPS[0] });
  }, []);
  const hi = !!state?.shop.hi;
  const x: DraftCtx = useMemo(() => ({
    hi, t: (s: string) => s, ui: (en: string, h: string) => (hi ? h : en), waHref: () => "https://wa.me/910000000000", track: () => {}, zoom: () => {},
    wa: { id: "s-wa", type: "whatsapp", label: "WhatsApp", value: "+910000000000" }, phone: { id: "s-ph", type: "phone", label: "Call", value: "+910000000000" }, mapLink: undefined,
  }), [hi]);
  if (!state) return null;
  const { shop, recipe } = state;
  return (
    <div className="site" data-adv="" data-shape="soft" data-density="airy" data-motion="none" lang={hi ? "hi" : "en"} data-kit-ready="" data-kit-shop={shop.key}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {/* The frame: what a page has around a section (a main heading, a line of words), so the page-level checks are the frame's
          and only the section's own faults are the draft's. */}
      <header className="kb-head" data-ui="">
        <h1>{shop.c.name}</h1>
        <p>{hi ? "यह एक TEST दुकान है: बेंच इस पर एक ड्राफ़्ट किया हुआ सेक्शन बनाकर जाँचता है। यह कोई असली कारोबार नहीं है।" : "This is a TEST shop: the bench draws one drafted section on it and checks the drawing. It is not a real business."}</p>
      </header>
      <main>
        {recipe ? <DraftSection draft={recipe} n={1} c={shop.c} x={x} /> : <p className="kb-none" data-ui="">Nothing to draw: no recipe was handed to this page.</p>}
      </main>
    </div>
  );
}
