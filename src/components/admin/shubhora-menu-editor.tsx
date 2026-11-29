"use client";

// Super Admin → Shubhora AI → Menu (owner, 28 Nov 2026). The numbered menu every Shubhora partner's assistant sends and the
// fixed answer to each number, plus the PDF and videos it shares. Saved here as Shubhora's layer over the built-in text, read
// live by every partner (WhatsApp within 5 minutes, the card chat at once). Since 29 Nov 2026 options can also be renamed,
// taken out, added and reordered, and links renamed, switched off and added (components/menu-builder.tsx, shared with the
// partner's own "मेरा मेनू"); a partner's own change wins for their number only.
import { useEffect, useMemo, useState } from "react";
import { ListOrdered, Loader2, RotateCcw } from "lucide-react";
import { getAdminSupabase } from "@/lib/supabase/admin-browser";
import { savePlatformSettings } from "@/lib/admin-client";
import { MenuBuilder, type MenuLayer } from "@/components/menu-builder";
import { cleanMenuConfig, resolveMenu, visibleItems } from "../../../bridge/shubhora-menu.mjs";
import { agentLinks, menuText, optionReply } from "../../../bridge/shubhora-agent.mjs";

type Lang = "hi" | "en";
const SAMPLE = agentLinks({ site: "https://shubhora.com", cardUrl: "https://shubhora.com/c/partner", ownerUsername: "partner" });
const BUILT = resolveMenu({}, {}, "https://shubhora.com");

export function ShubhoraMenuEditor() {
  const [layer, setLayer] = useState<MenuLayer>({});
  const [open, setOpen] = useState("");
  const [lang, setLang] = useState<Lang>("hi");
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const sb = getAdminSupabase();
      if (!sb) { setLoading(false); return; }
      const { data, error } = await sb.from("platform_settings").select("shubhora_menu").eq("id", 1).maybeSingle();
      if (error) setMissing(true);
      else setLayer(cleanMenuConfig((data as { shubhora_menu?: unknown } | null)?.shubhora_menu));
      setLoading(false);
    })();
  }, []);

  const menu = useMemo(() => resolveMenu(layer, {}, "https://shubhora.com"), [layer]);
  const links = useMemo(() => ({ ...SAMPLE, ...menu.links }), [menu]);
  const shown = visibleItems(menu, true);
  const openAt = shown.findIndex((i: { id: string }) => i.id === open);

  async function onSave(next: MenuLayer): Promise<string | null> {
    if (missing) return "Run the migration first (see above).";
    const row = cleanMenuConfig(next);
    const err = await savePlatformSettings({ shubhora_menu: row });
    if (err) return err;
    setLayer(row);
    return null;
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 shadow-card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold flex items-center gap-2"><ListOrdered className="h-4 w-4 text-ai" /> Menu and links</h2>
          <p className="text-xs text-muted mt-1">
            The numbered menu a new &ldquo;Hi&rdquo; gets, and the answer to each number — no AI, the same every time. Rename, rewrite, take out,
            add (9 at most) or reorder options; rename, switch off or add links. Every change is saved at once and reaches every partner
            within 5 minutes; a partner can still change any of it for their own number.
          </p>
        </div>
        <button onClick={async () => { setBusy(true); await onSave({}); setBusy(false); }} disabled={busy || loading || missing || !Object.keys(layer).length}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-semibold disabled:opacity-40">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} All back to built-in
        </button>
      </div>

      {missing && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">Run <b>supabase/migrations/0100_shubhora_menu.sql</b> in Supabase once — until then the built-in menu is used and changes cannot be saved.</p>}

      {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="space-y-2">
            <div className="inline-flex rounded-lg border border-border p-0.5 text-xs font-semibold">
              {(["hi", "en"] as const).map((l) => (
                <button key={l} onClick={() => setLang(l)} className={`rounded-md px-3 py-1 ${lang === l ? "bg-brand text-white" : "text-muted"}`}>{l === "hi" ? "हिंदी" : "English"}</button>
              ))}
            </div>
            <MenuBuilder key={lang} layer={layer} resolve={(l) => resolveMenu(l, {}, "https://shubhora.com")} below={BUILT} mine="shubhora"
              lang={lang} hi={false} partner onSave={onSave} onOpen={setOpen} />
          </div>

          <div className="space-y-3 lg:sticky lg:top-4 self-start">
            <p className="text-xs font-semibold text-muted">Preview (WhatsApp)</p>
            <div className="rounded-2xl bg-[#e5ddd5] p-3 space-y-2">
              <div className="max-w-[95%] whitespace-pre-wrap rounded-xl bg-white px-3 py-2 text-[12px] leading-snug text-[#111] shadow-sm">
                {menuText({ lang, seller: "Partner", cardUrl: SAMPLE.card, menu })}
              </div>
              {openAt >= 0 && !shown[openAt].call && (
                <>
                  <div className="ml-auto w-fit rounded-xl bg-[#dcf8c6] px-3 py-1.5 text-[12px] text-[#111]">{openAt + 1}</div>
                  <div className="max-w-[95%] whitespace-pre-wrap break-words rounded-xl bg-white px-3 py-2 text-[12px] leading-snug text-[#111] shadow-sm">
                    {optionReply(openAt + 1, { lang, seller: "Partner", links, menu }) ?? "—"}
                  </div>
                </>
              )}
            </div>
            <p className="text-[11px] text-muted">Open an option to see its answer. The partner&apos;s own joining link replaces the sample one.</p>
          </div>
        </div>
      )}
    </section>
  );
}
