"use client";
// The top of "My plan": what this account has, each with its own end date. The website (12 months) and the Growth plan (by the month) are
// two different things, and one ending says nothing about the other (owner, 24 Dec 2026).
import Link from "next/link";
import { useT } from "@/lib/poster-i18n";
import { SubscribeButton } from "@/components/subscribe-button";
import { SINGLE_SERVICES } from "@/lib/single-services";
import { day, GROWTH_PRICE, reminderText, SITE_PATH, sitePrice, type Part, type PlanStatus } from "@/lib/plan-status";

export function PlanParts({ status, highlight, onRenewed }: { status: PlanStatus; highlight: boolean; onRenewed: () => void }) {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const { growth, site, services } = status;
  if (!growth && !site && !services.length) return null;
  const chip = (p: Part) => {
    const [cls, text] = p.state === "ended" ? ["bg-danger/10 text-danger", T("Ended", "ख़त्म")] : p.state === "grace" ? ["bg-amber/10 text-amber", T("Renew now", "अभी renew करें")]
      : p.state === "soon" ? ["bg-amber/10 text-amber", T(`${p.left} day${p.left === 1 ? "" : "s"} left`, `${p.left} दिन बाकी`)] : ["bg-good/10 text-good", T("On", "चालू")];
    return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{text}</span>;
  };
  const line = (p: Part) => (p.until === null ? T("No end date", "कोई आख़िरी तारीख़ नहीं") : p.state === "ended" || p.state === "grace" ? T(`Ended on ${day(p.until, false)}`, `${day(p.until)} को ख़त्म हुआ`) : T(`Till ${day(p.until, false)}`, `${day(p.until)} तक`));
  const row = (id: string, name: string, p: Part, note: string, more?: React.ReactNode, ring = false) => (
    <div key={id} id={id} className={`p-4 ${ring ? "rounded-2xl ring-2 ring-brand/40" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="font-bold">{name}</p><p className="text-sm text-muted">{line(p)}</p></div>
        {chip(p)}
      </div>
      {note && <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{note}</p>}
      {more}
    </div>
  );
  const siteCall = site && (site.state === "soon" || site.state === "ended") && !(growth && growth.state !== "ended" && growth.autopay);
  const btn = "grad-brand mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white";
  return (
    <section className="divide-y divide-border rounded-2xl border border-border bg-surface">
      {site && row("website-year", T("Website (12 months)", "Website (12 महीने)"), site,
        site.state === "active" ? T("It stays on till this date, whether the Growth plan runs or not.", "Growth plan चालू हो या न हो, website इस तारीख़ तक चालू रहेगी।") : reminderText({ kind: "site", mark: "ended", ref: "" }, status, hi, "").body,
        siteCall ? <Link href={SITE_PATH} className={btn}>{T("Renew website", "Website renew करें")} · {sitePrice(site.pkg)} / {T("year", "साल")}</Link> : null)}
      {growth && row("growth-plan", T("Growth plan (monthly)", "Growth plan (महीने का)"), growth,
        growth.state === "active" ? (growth.autopay ? T("Renews by itself every month (autopay).", "हर महीने अपने आप renew होता है (autopay)।") : T("WhatsApp AI, auto-posting and AI videos.", "WhatsApp AI, auto-posting और AI videos।")) : reminderText({ kind: "growth", mark: "ended", ref: "" }, status, hi, "").body,
        growth.state !== "active" && !growth.autopay ? <SubscribeButton tier="growth" className={btn} onPaid={onRenewed}>{T("Renew Growth plan", "Growth plan renew करें")} · {GROWTH_PRICE} / {T("month", "महीना")}</SubscribeButton> : null, highlight)}
      {services.map((x) => row(`svc-${x.key}`, T(SINGLE_SERVICES[x.key].en, SINGLE_SERVICES[x.key].hi), x, x.state === "active" ? "" : reminderText({ kind: x.key, mark: "ended", ref: "" }, status, hi, "").body))}
    </section>
  );
}
