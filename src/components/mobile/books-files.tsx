"use client";
// Taking a statement of the books away as a file (docs/ca-books.md): PDF, Excel, or the XML for Tally, all made by
// /api/mobile/books/file. The files are in English, whatever language the app speaks.
import { useState, type ReactNode } from "react";
import { FileDown, LoaderCircle } from "lucide-react";
import type { Ui } from "@/components/mobile/books-parts";
import { plainBtn, small } from "@/components/mobile/gst-parts";
import { authHeaders } from "@/lib/poster-client";

/** One download at a time; `get` returns when the file is saved or has failed. */
export function useFile(ui: Ui) {
  const { T, hi, amp } = ui, [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const get = async (key: string, query: string, path = "/file") => {
    if (busy) return; setBusy(key); setErr("");
    try {
      const r = await fetch(`/api/mobile/books${path}?${query}${amp}`, { headers: await authHeaders() });
      if (!r.ok) { const d = (await r.json().catch(() => ({}))) as { error?: string; hi?: string }; setErr((hi && d.hi) || d.error || T("The file could not be made. Try again.", "File नहीं बनी। दोबारा कोशिश करें।")); return; }
      const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "books", a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob()); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
    } catch { setErr(T("No internet.", "इंटरनेट नहीं है।")); } finally { setBusy(""); }
  };
  return { busy, err, get };
}
const UNIT = [["rupees", "whole rupees", "पूरे रुपये"], ["hundreds", "in hundreds", "सौ में"], ["thousands", "in thousands", "हज़ार में"], ["lakhs", "in lakhs", "लाख में"]] as const;

/** PDF and Excel of one statement, or PDF and Word of a paper made of words (`word`). `unit`: the printed final accounts let the CA choose in what the amounts stand. */
export function FileButtons({ ui, query, unit, word, children }: { ui: Ui; query: string; /** what the choice starts with */ unit?: string; word?: boolean; /** words above the buttons */ children?: ReactNode }) {
  const { T } = ui, f = useFile(ui), [u, setU] = useState(unit ?? "");
  const btn = (k: "pdf" | "xlsx" | "docx", say: string) => <button type="button" disabled={!!f.busy} onClick={() => void f.get(k, `${query}&f=${k}${u && k === "pdf" ? `&unit=${u}` : ""}`)} className={plainBtn}>{f.busy === k ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <FileDown className="h-4 w-4" aria-hidden />}{say}</button>;
  return (
    <div className="space-y-1 print:hidden">
      {children}
      <div className="flex flex-wrap items-center gap-2">
        {btn("pdf", "PDF")}{word ? btn("docx", "Word") : btn("xlsx", "Excel")}
        {unit && <label className="inline-flex items-center gap-1.5 text-[13px] text-muted">{T("Amounts in the PDF", "PDF में रकम")}<select value={u} onChange={(e) => setU(e.target.value)} className={`${small} min-h-10 text-ink`}>{UNIT.map(([k, en, h]) => <option key={k} value={k}>{T(en, h)}</option>)}</select></label>}
      </div>
      {f.err && <p role="alert" className="text-sm font-semibold text-danger">{f.err}</p>}
    </div>
  );
}
