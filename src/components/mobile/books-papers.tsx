"use client";
// Photos and PDFs of papers on the entries of the books (docs/ca-books.md): the supplier's bill on a purchase, the receipt on an expense. The
// same small part stands on the purchase page, the expenses page and an entry of the books. Everything goes through
// /api/mobile/books/papers; as long as the tables are not there it shows nothing at all, and those pages stay as they are.
import { useCallback, useEffect, useState } from "react";
import { Camera, FileText, LoaderCircle, Trash2 } from "lucide-react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { api, authHeaders } from "@/lib/poster-client";

export type PaperView = { id: string; entry: string; name: string; mime: string; size: number; by: string; ca: boolean; at: string };
type Said = { error?: string; hi?: string };
const PATH = "/api/mobile/books/papers";

/** The papers of a kind of entries (`kind=purchase`) or of one entry (`entry=…`), read once for the page. */
export function usePapers(of: string, ws: { as: string | null; q: string }) {
  const [d, setD] = useState<{ add: boolean; by: Map<string, PaperView[]> } | null>(null), { q, as } = ws;
  const load = useCallback(async () => {
    const r = of ? await api<Said & { ready: boolean; files: PaperView[]; add: boolean }>(`${PATH}?${of}${q ? `&${q}` : ""}`, { fresh: true }).catch(() => null) : null; if (!r?.ok || !r.data.ready) return;
    const by = new Map<string, PaperView[]>(); for (const f of r.data.files) by.set(f.entry, [...(by.get(f.entry) ?? []), f]); setD({ add: r.data.add, by });
  }, [of, q]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  return { d, load, as, q };
}
export type Papers = ReturnType<typeof usePapers>;

/** What hangs on one entry, and the button that takes a photo of its paper. */
export function EntryPapers({ p, entry, hi, add }: { p: Papers; entry: string; hi: boolean; /** words of the button */ add: { en: string; hi: string } }) {
  const T = (en: string, h: string) => (hi ? h : en), [busy, setBusy] = useState(""), [err, setErr] = useState(""), files = p.d?.by.get(entry) ?? [], more = p.q ? `&${p.q}` : "";
  if (!p.d || (!files.length && !p.d.add)) return null;
  const no = (d: Said | null | undefined, en: string, h: string) => setErr((hi && d?.hi) || d?.error || T(en, h)), offline = () => setErr(T("No internet.", "इंटरनेट नहीं है।"));
  const keep = async (file: File | undefined) => {
    if (!file || busy) return; setBusy("add"); setErr("");
    try {
      const headers = await authHeaders(), form = new FormData(); delete headers["content-type"]; form.set("entry", entry); if (p.as) form.set("as", p.as); form.set("file", file);
      const r = await fetch(PATH, { method: "POST", headers, body: form }); if (r.ok) await p.load(); else no((await r.json().catch(() => null)) as Said | null, "The file was not kept. Try again.", "File save नहीं हुई। दोबारा कोशिश करें।");
    } catch { offline(); }
    setBusy("");
  };
  const open = async (id: string) => {
    // The window is opened at once (one that opens after waiting is blocked on phones), then sent to the five-minute link.
    const w = window.open("", "_blank"), r = await api<Said & { url?: string }>(`${PATH}?id=${id}${more}`, { fresh: true }).catch(() => null);
    if (r?.ok && r.data.url) { if (w) w.location.href = r.data.url; else location.assign(r.data.url); } else { w?.close(); no(r?.data, "The file did not open.", "File नहीं खुली।"); }
  };
  const drop = async (f: PaperView) => {
    if (busy || !(await confirmSheet({ hi, danger: true, title: T("Remove this paper?", "यह काग़ज़ हटाएँ?"), body: T("The photo is deleted. The entry itself stays.", "Photo मिट जाएगी। Entry वैसी ही रहेगी।"), ok: T("Remove", "हटाएँ") }))) return;
    setBusy(f.id); setErr(""); try { const r = await api<Said>(`${PATH}?id=${f.id}${more}`, { method: "DELETE" }); if (r.ok) await p.load(); else no(r.data, "It was not removed.", "हटाया नहीं जा सका।"); } catch { offline(); } setBusy("");
  };
  return (
    <div className="mt-1 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {files.map((f) => (
          <span key={f.id} className="inline-flex max-w-full items-center rounded-xl border border-border bg-bg">
            <button type="button" onClick={() => void open(f.id)} className="inline-flex min-h-10 min-w-0 items-center gap-1.5 pl-3 pr-2 text-[13px] font-semibold"><FileText className="h-4 w-4 shrink-0" aria-hidden /><span className="max-w-[11rem] truncate">{f.name}</span></button>
            {p.d!.add && <button type="button" aria-label={T(`Remove ${f.name}`, `${f.name} हटाएँ`)} disabled={!!busy} onClick={() => void drop(f)} className="grid h-10 w-10 shrink-0 place-items-center text-muted">{busy === f.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}</button>}
          </span>))}
        {p.d.add && files.length < 12 && (
          <label className={`inline-flex min-h-10 cursor-pointer items-center gap-1 text-xs font-semibold text-brand-ink ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy === "add" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Camera className="h-3.5 w-3.5" aria-hidden />} {busy === "add" ? T("Keeping …", "रख रहे हैं …") : hi ? add.hi : add.en}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void keep(f); }} />
          </label>)}
      </div>
      {err && <p role="alert" className="text-[13px] font-semibold text-danger">{err}</p>}
    </div>
  );
}
