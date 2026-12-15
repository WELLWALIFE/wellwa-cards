"use client";
// The Products / Services panel of Website edit (owner, 16 Dec 2026: the next part after Header and Banner — "ek hi jagah, bina
// training ke"). Part 1: ONE panel with numbered steps and the same guide, holding what was spread over three screens — the
// section's design, the products (the Products screen itself, shown inside), the services lists and the order buttons. Nothing
// about how a website is drawn changes here: every control is the one that existed, in one place.
import type { ReactNode } from "react";
import { StepShell } from "@/components/poster/banner-panel";

export type CatalogPanelProps = {
  hi: boolean;
  /** The trade's own word for what is sold ("Sarees", "Courses"), "" = Products. */ word: string;
  products: number; services: number;
  /** Step bodies, built by the editor from its own controls. */
  designSlot: ReactNode; itemsSlot: ReactNode; servicesSlot: ReactNode; buttonsSlot: ReactNode;
  phoneView: boolean; onPhoneView: (phone: boolean) => void;
  /** The page has changes not saved yet. */ unsaved: boolean;
  /** The Products screen inside has typing not saved yet. */ itemsDirty: boolean;
  /** A step was opened in the guide: the window goes to the products / services section. */ onStep?: () => void;
};

export function CatalogPanel(p: CatalogPanelProps) {
  const T = (en: string, hin: string) => (p.hi ? hin : en);
  const W = p.word || T("Products", "Products");
  const steps = [
    { k: "design", name: T("Design", "Design"), sub: T("How this section looks on your website", "Website पर यह हिस्सा कैसा दिखे") },
    { k: "items", name: `${W}${p.products ? ` · ${p.products}` : ""}`, sub: T("Add one, change a price, put a photo, hide or remove", "जोड़ें, दाम बदलें, photo लगाएँ, छिपाएँ या हटाएँ") },
    { k: "services", name: `${T("Services", "Services")}${p.services ? ` · ${p.services}` : ""}`, sub: T("The list of what you do, with a line for each", "आप क्या करते हैं उसकी सूची, हर एक की एक line") },
    { k: "buttons", name: T("Order buttons", "Order के बटन"), sub: T("A WhatsApp / Order button on each one, or none", "हर एक पर WhatsApp / Order का बटन, या कोई नहीं") },
  ];
  return (
    <StepShell hi={p.hi} steps={steps} guideKey="cat-guide-done" startGuided={p.products === 0 && p.services === 0} firstOpen="items" keep={KEEP}
      modeLock={p.itemsDirty ? T("Save the product you are typing first (the Save button on top), then switch.", "पहले जो product लिख रहे हैं उसे save करें (ऊपर Save बटन), फिर बदलें।") : undefined}
      onStep={p.onStep} phoneView={p.phoneView} onPhoneView={p.onPhoneView} unsaved={p.unsaved}
      title={T(`${W} & services — what you sell or do`, `${W} और services — आप क्या बेचते या करते हैं`)}
      intro={T("Four short steps: how the section looks, your products, your services, and the order buttons. Every change shows in the preview.", "चार छोटे चरण: हिस्सा कैसा दिखे, आपके products, आपकी services, और order के बटन। हर बदलाव preview में दिखता है।")}
      body={{ design: p.designSlot, items: p.itemsSlot, services: p.servicesSlot, buttons: p.buttonsSlot }} />
  );
}
const KEEP = ["items"] as const;
