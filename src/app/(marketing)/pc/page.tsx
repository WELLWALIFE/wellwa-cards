import type { Metadata } from "next";
import { CloudOff, Keyboard, Monitor, Printer, RefreshCw, ShieldCheck, FileSpreadsheet, Link2 } from "lucide-react";
import { pageMeta } from "@/lib/site-brand";
import { PcInstallButton, PcSteps } from "@/components/pc/pc-install";
import { BILL_SHORTCUTS } from "@/lib/pc";

export const metadata: Metadata = pageMeta("/pc", {
  title: "Shubhora for Windows / Mac — billing software on your computer, free install",
  description: "Install Shubhora on your Windows PC or Mac in one click: GST bills, items and stock, CRM and WhatsApp in a window of its own, keyboard shortcuts, thermal and A4 printing, and billing that goes on when the internet drops.",
});

// "Shubhora on the PC" (29 Dec 2026): the counter software of Vyapar / Marg / Busy is a Windows programme; ours is the same website
// installed from Chrome or Edge — nothing to download, always the latest version, the same account as the phone. This page is public,
// linked from the site's footer and from Settings. The install button and the steps are components/pc/pc-install.tsx.
export default function PcPage() {
  return (
    <div>
      <section className="max-w-6xl mx-auto px-5 py-14 md:py-20">
        <div className="grid lg:grid-cols-[1.05fr_.95fr] gap-12 items-center">
          <div>
            <span className="text-xs mono uppercase tracking-wide text-faint">Shubhora on your computer</span>
            <h1 className="mt-3 text-4xl md:text-5xl font-semibold tracking-tight text-balance">Shubhora for Windows / Mac</h1>
            <p className="mt-2 text-lg text-muted">दुकान का पूरा software आपके computer पर — एक click में install, बिना download।</p>
            <p className="mt-4 text-lg text-muted leading-relaxed">Bills, items and stock, udhaar, CRM and WhatsApp in a window of its own, with the keyboard, your thermal or A4 printer, and billing that keeps going when the internet drops. The same account as your phone — a bill made at the counter is on your phone the same second.</p>
            <div className="mt-8"><PcInstallButton /></div>
            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="rounded-xl border border-border bg-surface p-4"><Monitor className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Own window</p><p className="mt-1 text-muted">Its own icon on the taskbar; right-click it for New bill, CRM, WhatsApp.</p></div>
              <div className="rounded-xl border border-border bg-surface p-4"><CloudOff className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Works offline</p><p className="mt-1 text-muted">Internet gone? Bills still save on the PC and go up when it is back.</p></div>
              <div className="rounded-xl border border-border bg-surface p-4"><Printer className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Any printer</p><p className="mt-1 text-muted">58 / 80 mm thermal roll, A5 or A4 — picked once in Settings.</p></div>
              <div className="rounded-xl border border-border bg-surface p-4"><RefreshCw className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Always latest</p><p className="mt-1 text-muted">No version to update, no licence key, no yearly renewal.</p></div>
            </div>
          </div>
          <div className="rounded-3xl border border-border bg-surface p-6 shadow-card">
            <p className="text-sm font-semibold"><Keyboard className="mr-1.5 inline h-4 w-4 align-text-bottom text-brand" /> Keyboard at the counter</p>
            <ul className="mt-3 space-y-2 text-sm">
              {BILL_SHORTCUTS.filter((s) => !s.hint).map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 last:border-0"><span>{s.en} <span className="text-muted">· {s.hi}</span></span><kbd className="rounded-md border border-border bg-bg px-2 py-0.5 font-mono text-xs">{s.label}</kbd></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">In Chrome and Edge the browser keeps Ctrl+N for itself, so <kbd className="rounded border border-border px-1">Alt+N</kbd> starts the next bill there. On a Mac read ⌘ for Ctrl. A USB barcode scanner works as it is: click the search box and scan.</p>
            <p className="mt-4 text-sm font-semibold"><FileSpreadsheet className="mr-1.5 inline h-4 w-4 align-text-bottom text-brand" /> Your item list from Excel</p>
            <p className="mt-1 text-sm text-muted">Save the sheet as CSV (Name, Price, MRP, Cost, Stock, Barcode, Brand, GST, HSN) and drop the file on the Shubhora icon — or use “Bring in items from a CSV file” on the Items screen.</p>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface">
        <div className="max-w-6xl mx-auto px-5 py-14">
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">How to install — one minute</h2>
          <p className="mt-2 text-muted">Chrome or Edge on Windows 10 / 11 or a Mac. The button above opens the install box by itself where the browser allows it; these are the same steps by hand.</p>
          <div className="mt-8"><PcSteps /></div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 py-14">
        <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">What works when the internet drops</h2>
        <div className="mt-6 grid md:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-border bg-surface p-6">
            <p className="font-semibold text-good">Keeps working</p>
            <ul className="mt-3 space-y-2 text-sm text-muted list-disc pl-5">
              <li><b className="text-ink">New bill</b> — search and scan your items from the list kept on the PC, take cash / UPI / card, print. The bill is kept on this computer and goes to your account by itself when the internet is back (the bill number comes then; the slip says so).</li>
              <li><b className="text-ink">Items, Bills and the CRM</b> screens open from the copy kept on the PC (the last loaded lists).</li>
              <li><b className="text-ink">Printing</b> — the printer is on your desk, not on the internet.</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-border bg-surface p-6">
            <p className="font-semibold text-danger">Waits for the internet</p>
            <ul className="mt-3 space-y-2 text-sm text-muted list-disc pl-5">
              <li>Sending a bill on WhatsApp, looking up a phone by IMEI, a customer&apos;s old udhaar and points.</li>
              <li>Posters, the AI Manager, the website editor, payments and reports.</li>
              <li>A screen you never opened on this computer with internet — open each once after installing.</li>
            </ul>
            <p className="mt-3 text-xs text-muted">The amber strip on the bill screen shows the bills waiting on this PC and sends them with one click once the network is back.</p>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface">
        <div className="max-w-6xl mx-auto px-5 py-14 grid md:grid-cols-3 gap-6 text-sm">
          <div className="rounded-3xl border border-border bg-bg p-6"><Printer className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Printing</p><p className="mt-1 text-muted">Bills &amp; accounts → Settings → Paper: 58 mm, 80 mm, A5 or A4. Ctrl+P opens the print box on the right size; set your printer as the computer&apos;s default once. <b className="text-ink">Shubhora Desktop</b>, the installer version, prints thermal receipts with no box at all.</p></div>
          <div className="rounded-3xl border border-border bg-bg p-6"><Link2 className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Open from anywhere</p><p className="mt-1 text-muted">A link such as <code className="rounded bg-surface px-1">web+shubhora://bill</code> opens the bill screen in the installed app — from a note, a shortcut or another programme on the PC.</p></div>
          <div className="rounded-3xl border border-border bg-bg p-6"><ShieldCheck className="h-5 w-5 text-brand" /><p className="mt-2 font-semibold">Same account, same data</p><p className="mt-1 text-muted">Nothing lives only on the PC. A staff login works on the computer too, with the same rights. Uninstall any time from Settings → Apps; your data stays in your account.</p></div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 py-14">
        <div className="rounded-3xl border border-border bg-surface p-8 md:flex md:items-center md:justify-between gap-6">
          <div>
            <p className="text-xl font-semibold">Shubhora Desktop (Setup .exe / .dmg)</p>
            <p className="mt-1 text-muted max-w-2xl">For a shop that wants a classic installer and silent thermal printing: the same app in a Windows / Mac programme with a tray icon and native menus. Windows: download the installer below (about 80 MB; Windows may say &ldquo;unknown publisher&rdquo; the first time — click More info → Run anyway, it is not signed yet). Mac: the .dmg comes next; the install above gives you the same screens today.</p>
          </div>
          <a href="/downloads/Shubhora-Setup-1.0.0.exe" className="mt-4 md:mt-0 inline-flex shrink-0 items-center justify-center rounded-xl border border-border bg-bg px-5 py-3 font-semibold hover:bg-surface2">Download for Windows (.exe)</a>
        </div>
      </section>
    </div>
  );
}
