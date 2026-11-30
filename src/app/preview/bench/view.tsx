"use client";
// The engine test bench: loads every TEST shop into /preview/site (the same renderer visitors get) inside a hidden frame of a real
// phone or computer width, waits for it to settle, runs the checks of src/lib/site-checks.ts on it and scores it. The runs are kept
// in work/bench/results/ (POST /api/bench), so each change to the engine can be compared with the last run.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Card } from "@/lib/types";
import { RULES, pageScore, runSiteChecks, type CheckIssue, type CheckRule } from "@/lib/site-checks";
import { activeAdvanced, advancedItemStubs, withAdvancedPages } from "@/lib/site-advanced";

type Shop = { id: string; name: string; family: string; trade: string; lang: "en" | "hi"; design: string; hard: string[]; card: Card;
  /** Found while building, before anything is drawn (a finished design lost …). */
  engine?: string[];
  /** How full the site is (siteDepth), and what is missing. */
  fullness?: number; missing?: string[] };
type PageRun = { page: string; width: number; score: number; issues: CheckIssue[]; screens: number;
  /** Phase 2: visible words and photos, and how many sit in a named slot. */
  slots?: { total: number; named: number } };
type ShopRun = { id: string; phone: number; computer: number; score: number; pages: PageRun[] };
/** Share of what visitors see that the editor can select (named slots), over a list of page runs. */
const slotShare = (pages: PageRun[]) => { const t = pages.reduce((a, p) => a + (p.slots?.total ?? 0), 0); const n = pages.reduce((a, p) => a + (p.slots?.named ?? 0), 0); return t ? Math.round((100 * n) / t) : 0; };
type Run = { at: string; mode: "quick" | "full"; engine: number; phone: number; computer: number; shops: ShopRun[] };

const PHONE = 390, COMPUTER = 1280;
const FAMILIES = ["Showroom", "Store", "Food", "Clinic & care", "Learning", "Services", "Property & stay", "Personal brand"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
const tone = (n: number) => (n >= 90 ? "bg-emerald-600" : n >= 75 ? "bg-amber-500" : "bg-rose-600");

/** The pages a visitor can open: home, the rest of the menu, and (Premium) the first item's own page. */
function pagesOf(card: Card): string[] {
  const adv = activeAdvanced(card.site, card.username);
  const full = adv ? withAdvancedPages(card) : card;
  const menu = full.pages.filter((p) => !p.hidden && p.slug && p.slug !== "home").map((p) => p.slug);
  const item = adv ? advancedItemStubs(full)[0]?.slug : undefined;
  return ["", ...menu.slice(0, 4), ...(item ? [item] : [])];
}

async function checkOne(frame: HTMLIFrameElement, shop: Shop, page: string, width: number): Promise<PageRun> {
  const key = `bench-${shop.id}`.slice(0, 40);
  try { localStorage.setItem(key, JSON.stringify(shop.card)); } catch { /* storage full: the frame shows "Nothing to preview" */ }
  frame.style.width = `${width}px`;
  frame.style.height = `${width < 600 ? 844 : 900}px`;
  const url = `/preview/site?k=${key}&shot=1&lang=${shop.lang}${page ? `&page=${encodeURIComponent(page)}` : ""}`;
  await new Promise<void>((res) => { frame.onload = () => res(); frame.src = url; });
  const w = frame.contentWindow!;
  const d = w.document;
  // The card is read in an effect: wait until the site has drawn (or an error shows).
  for (const t0 = Date.now(); Date.now() - t0 < 20000; await sleep(250)) if ((d.body?.innerText?.length ?? 0) > 200 || d.querySelector("[data-nextjs-dialog]")) break;
  try { await d.fonts?.ready; } catch { /* ignore */ }
  // As a visitor scrolling down: reveal animations done, lazy photos loaded.
  d.querySelectorAll("[data-reveal]").forEach((e) => e.classList.add("in"));
  d.querySelectorAll<HTMLImageElement>("img[loading='lazy']").forEach((i) => { i.loading = "eager"; });
  const H = d.documentElement.scrollHeight;
  for (let y = 0; y < H; y += Math.round(w.innerHeight * 0.9)) { w.scrollTo(0, y); await sleep(40); }
  w.scrollTo(0, 0);
  await Promise.race([Promise.all(Array.from(d.images).map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); })))), sleep(6000)]);
  await sleep(350);
  // The owner's own words: item names and the business name stay as typed (an English "Kaju Katli" on a Hindi page is the shop's choice).
  const own = [shop.card.company, shop.card.name, ...shop.card.pages.flatMap((p) => p.blocks.flatMap((b) => (b.kind === "product" ? b.items.map((i) => i.name ?? "") : [])))]
    .map((x) => (x ?? "").trim().toLowerCase()).filter(Boolean);
  const res = runSiteChecks(w, { width, home: !page, lang: shop.lang, own });
  return { page: page || "home", width, score: pageScore(res.issues), issues: res.issues, screens: res.stats.screens, slots: res.stats.slots };
}

function summarize(shop: Shop, pages: PageRun[]): ShopRun {
  const phone = avg(pages.filter((p) => p.width < 600).map((p) => p.score));
  const computer = avg(pages.filter((p) => p.width >= 600).map((p) => p.score));
  // Most visitors come on a phone: it weighs more.
  return { id: shop.id, phone, computer, score: Math.round(phone * 0.6 + computer * 0.4), pages };
}

export function Bench() {
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [note, setNote] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState("");
  const [view, setView] = useState<{ id: string; width: number; page: string } | null>(null);
  const stage = useRef<HTMLIFrameElement>(null);
  const stop = useRef(false);

  useEffect(() => {
    fetch("/api/bench").then((r) => r.json()).then((j: { shops: Shop[]; last: Run | null; note?: string }) => { setShops(j.shops); setRun(j.last); setNote(j.note ?? ""); }).catch(() => setNote("Could not load the test shops."));
  }, []);

  const byId = useMemo(() => new Map((shops ?? []).map((s) => [s.id, s])), [shops]);

  async function start(mode: "quick" | "full", only?: string) {
    if (!shops || !stage.current) return;
    stop.current = false;
    const list = only ? shops.filter((s) => s.id === only) : shops;
    const keep = new Map((run?.shops ?? []).map((s) => [s.id, s]));
    let n = 0;
    const total = list.reduce((a, s) => a + (mode === "quick" ? 1 : pagesOf(s.card).length) * 2, 0);
    for (const shop of list) {
      const pages: PageRun[] = [];
      for (const page of mode === "quick" ? [""] : pagesOf(shop.card)) {
        for (const width of [PHONE, COMPUTER]) {
          if (stop.current) { setBusy(""); return; }
          setBusy(`${++n} / ${total} — ${shop.name} · ${page || "home"} · ${width < 600 ? "📱" : "💻"}`);
          try { pages.push(await checkOne(stage.current, shop, page, width)); }
          catch (e) { pages.push({ page: page || "home", width, score: 0, issues: [{ rule: "crash", where: "bench", detail: String(e).slice(0, 100) }], screens: 0 }); }
        }
      }
      keep.set(shop.id, summarize(shop, pages));
      const all = shops.map((s) => keep.get(s.id)).filter((x): x is ShopRun => !!x);
      setRun({ at: new Date().toISOString(), mode, engine: avg(all.map((s) => s.score)), phone: avg(all.map((s) => s.phone)), computer: avg(all.map((s) => s.computer)), shops: all });
    }
    setBusy("");
    const all = shops.map((s) => keep.get(s.id)).filter((x): x is ShopRun => !!x);
    const done: Run = { at: new Date().toISOString(), mode, engine: avg(all.map((s) => s.score)), phone: avg(all.map((s) => s.phone)), computer: avg(all.map((s) => s.computer)), shops: all };
    setRun(done);
    if (!only) fetch("/api/bench", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(done) }).catch(() => undefined);
  }

  const results = new Map((run?.shops ?? []).map((s) => [s.id, s]));
  const ruleCounts = useMemo(() => {
    const m = new Map<CheckRule, Set<string>>();
    for (const s of run?.shops ?? []) for (const p of s.pages) for (const i of p.issues) m.set(i.rule, (m.get(i.rule) ?? new Set()).add(s.id));
    return [...m].sort((a, b) => b[1].size - a[1].size);
  }, [run]);
  const viewing = view ? byId.get(view.id) : null;
  useEffect(() => { if (viewing) try { localStorage.setItem(`bench-${viewing.id}`.slice(0, 40), JSON.stringify(viewing.card)); } catch { /* ignore */ } }, [viewing]);

  if (!shops) return <div className="p-8 text-sm text-neutral-500">Loading the test shops…</div>;
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b bg-white px-4 py-3">
        <div className="mr-auto">
          <h1 className="text-lg font-bold">Engine test bench · इंजन की परीक्षा</h1>
          <p className="text-xs text-neutral-500">{shops.length} TEST shops · phone {PHONE}px and computer {COMPUTER}px · the real website renderer{run ? ` · last run ${new Date(run.at).toLocaleString()} (${run.mode})` : ""}</p>
        </div>
        {busy ? (
          <>
            <span className="max-w-[46ch] truncate text-xs text-neutral-600">{busy}</span>
            <button onClick={() => { stop.current = true; }} className="rounded-lg border px-3 py-1.5 text-sm">Stop</button>
          </>
        ) : (
          <>
            <button onClick={() => start("quick")} className="rounded-lg border px-3 py-1.5 text-sm">▶ Quick (home pages)</button>
            <button onClick={() => start("full")} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white">▶ Full (every page)</button>
          </>
        )}
      </header>
      {note && <p className="m-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{note}</p>}

      {run && (
        <section className="grid gap-3 p-4 sm:grid-cols-5">
          <Tile big label="Engine score" value={run.engine} />
          <Tile label="📱 Phone" value={run.phone} />
          <Tile label="💻 Computer" value={run.computer} />
          <Tile label="✏️ Editable (named slots %)" value={slotShare(run.shops.flatMap((s) => s.pages))} />
          <div className="rounded-xl border bg-white p-3">
            <div className="text-xs text-neutral-500">Below 75 (weak) · fullness avg {avg(shops.map((s) => s.fullness ?? 0))}</div>
            <div className="text-2xl font-bold">{run.shops.filter((s) => s.score < 75).length} <span className="text-sm font-normal text-neutral-500">of {run.shops.length}</span></div>
          </div>
        </section>
      )}
      {shops.some((s) => s.engine?.length) && (
        <section className="mx-4 mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
          <b>Engine problems before drawing:</b> {shops.filter((s) => s.engine?.length).map((s) => `${s.name}: ${s.engine!.join("; ")}`).join(" · ")}
        </section>
      )}

      {ruleCounts.length > 0 && (
        <section className="mx-4 mb-4 rounded-xl border bg-white p-3">
          <h2 className="mb-2 text-sm font-semibold">Problems found · मिली कमियाँ (shops affected)</h2>
          <div className="flex flex-wrap gap-2">
            {ruleCounts.map(([rule, ids]) => (
              <span key={rule} title={[...ids].join(", ")} className="rounded-full border px-2.5 py-1 text-xs"><b>{ids.size}</b> · {RULES[rule].en} · {RULES[rule].hi}</span>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 px-4 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {FAMILIES.map((fam) => {
            const list = shops.filter((s) => s.family === fam);
            if (!list.length) return null;
            return (
              <section key={fam}>
                <h2 className="mb-2 text-sm font-semibold text-neutral-600">{fam}</h2>
                <div className="space-y-2">
                  {list.map((s) => {
                    const r = results.get(s.id);
                    const rules = r ? [...new Set(r.pages.flatMap((p) => p.issues.map((i) => i.rule)))] : [];
                    return (
                      <div key={s.id} className={`rounded-xl border bg-white p-3 ${view?.id === s.id ? "ring-2 ring-neutral-900" : ""}`}>
                        <div className="flex items-start gap-3">
                          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-sm font-bold text-white ${r ? tone(r.score) : "bg-neutral-300"}`}>{r ? r.score : "–"}</div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{s.name}</div>
                            <div className="text-xs text-neutral-500">{s.trade} · {s.lang === "hi" ? "हिंदी" : "English"} · {s.design}{r ? ` · 📱 ${r.phone} · 💻 ${r.computer} · ✏️ ${slotShare(r.pages)}%` : ""}{s.fullness !== undefined ? ` · fullness ${s.fullness}` : ""}</div>
                            {!!s.engine?.length && <div className="mt-1 text-xs font-semibold text-rose-700">⚠ {s.engine.join("; ")}</div>}
                            {!!s.missing?.length && <div className="mt-0.5 text-[11px] text-neutral-500" title={s.missing.join("\n")}>Missing: {s.missing.map((m) => m.split(/[.:—]/)[0]).join(" · ")}</div>}
                            {s.hard.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{s.hard.map((h) => <span key={h} className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] text-violet-800">{h}</span>)}</div>}
                            {rules.length > 0 && <div className="mt-1 text-xs text-rose-700">{rules.map((x) => RULES[x].en).join(" · ")}</div>}
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <button onClick={() => setView({ id: s.id, width: PHONE, page: "" })} className="rounded border px-2 py-1 text-xs" title="Phone">📱</button>
                            <button onClick={() => setView({ id: s.id, width: COMPUTER, page: "" })} className="rounded border px-2 py-1 text-xs" title="Computer">💻</button>
                            {!busy && <button onClick={() => start("full", s.id)} className="rounded border px-2 py-1 text-xs" title="Check this shop again">↻</button>}
                          </div>
                        </div>
                        {view?.id === s.id && r && (
                          <ul className="mt-2 max-h-56 space-y-0.5 overflow-auto border-t pt-2 text-xs">
                            {r.pages.map((p) => (
                              <li key={`${p.page}-${p.width}`}>
                                <button onClick={() => setView({ id: s.id, width: p.width, page: p.page === "home" ? "" : p.page })} className="font-semibold underline-offset-2 hover:underline">{p.width < 600 ? "📱" : "💻"} {p.page}</button>{" "}
                                <span className={p.score >= 90 ? "text-emerald-700" : p.score >= 75 ? "text-amber-700" : "text-rose-700"}>{p.score}</span>
                                {p.issues.length > 0 && <span className="text-neutral-600"> — {p.issues.slice(0, 6).map((i) => `${RULES[i.rule].en}${i.detail ? ` (${i.where}: ${i.detail})` : ` (${i.where})`}`).join("; ")}</span>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="lg:sticky lg:top-20 lg:h-[calc(100vh-6rem)]">
          {viewing && view ? (
            <div className="flex h-full flex-col rounded-xl border bg-white">
              <div className="flex items-center gap-2 border-b px-3 py-2 text-sm">
                <b className="truncate">{viewing.name}</b>
                <span className="text-neutral-500">{view.width < 600 ? "📱" : "💻"} {view.page || "home"}</span>
                <a className="ml-auto text-xs underline" target="_blank" rel="noreferrer" href={`/preview/site?k=${`bench-${viewing.id}`.slice(0, 40)}&shot=1&lang=${viewing.lang}${view.page ? `&page=${encodeURIComponent(view.page)}` : ""}`}>Open ↗</a>
              </div>
              <Frame key={`${view.id}-${view.width}-${view.page}`} src={`/preview/site?k=${`bench-${viewing.id}`.slice(0, 40)}&shot=1&lang=${viewing.lang}${view.page ? `&page=${encodeURIComponent(view.page)}` : ""}`} width={view.width} />
            </div>
          ) : (
            <div className="grid h-64 place-items-center rounded-xl border border-dashed text-sm text-neutral-500">Tap 📱 or 💻 on a shop to see it here.</div>
          )}
        </div>
      </div>

      {/* The working frame: real width and height, out of sight. */}
      <iframe ref={stage} title="bench stage" aria-hidden tabIndex={-1} style={{ position: "fixed", left: -20000, top: 0, width: PHONE, height: 844, border: 0 }} />
    </div>
  );
}

function Tile({ label, value, big }: { label: string; value: number; big?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-white p-3">
      <div className={`grid place-items-center rounded-lg font-bold text-white ${tone(value)} ${big ? "h-14 w-14 text-xl" : "h-10 w-10 text-base"}`}>{value}</div>
      <div className="text-xs text-neutral-500">{label}</div>
    </div>
  );
}

/** A live site at its real width, scaled to fit the panel. */
function Frame({ src, width }: { src: string; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ k: 1, left: 0 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const measure = () => { const k = Math.min(1, el.clientWidth / width); setFit({ k, left: Math.max(0, (el.clientWidth - width * k) / 2) }); };
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} className="relative min-h-[60vh] flex-1 overflow-hidden bg-neutral-100">
      <iframe title="site" src={src} style={{ width, height: `${100 / fit.k}%`, border: 0, transform: `scale(${fit.k})`, transformOrigin: "0 0", position: "absolute", left: fit.left, top: 0 }} />
    </div>
  );
}
