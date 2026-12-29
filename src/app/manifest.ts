import type { MetadataRoute } from "next";
import { PC_SHORTCUT_PAGES } from "@/lib/pc";

// The Shubhora app = this website installed from the browser (PWA, Chrome's "Install app"). Owner's call, 24 Sep 2026:
// no APK any more — one install button on the site, the new logo, always the latest version.
// `id` stays "/dashboard" (what the earlier manifest's start_url made it) so phones that already installed it are still
// recognised as installed; the app itself now opens on /poster, the phone app.
// 29 Dec 2026, "Shubhora on the PC" (/pc): on a Windows / Mac computer the same install gives a window of its own whose title bar
// we paint (window-controls-overlay; components/pc/titlebar.tsx draws it on the shop pages only), the four screens on the icon's
// right-click menu (shortcuts), a CSV of items dropped on the icon (file_handlers → Items), and web+shubhora:// links (/open).
// A phone ignores every one of these lines and installs as before.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "Shubhora",
    short_name: "Shubhora",
    description: "Your digital card, daily posters, WhatsApp AI, leads, bills and team — in one app.",
    start_url: "/poster",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "portrait",   // a phone stays upright as before; a computer's window ignores this line
    background_color: "#ffffff",
    theme_color: "#2f5bf5",
    categories: ["business", "productivity", "finance"],
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/app-1024.png", sizes: "1024x1024", type: "image/png", purpose: "any" },
      { src: "/icons/app-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/app-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: PC_SHORTCUT_PAGES.map((s) => ({ name: s.en, short_name: s.en, description: s.hi, url: s.url, icons: [{ src: "/icons/app-192.png", sizes: "192x192", type: "image/png" }] })),
    // A .csv of items (Name, Price, MRP, Cost, Stock, Barcode, Brand, GST, HSN) opened with Shubhora lands on the Items screen,
    // which reads it the same way as its "Bring in items from a CSV file" button. Excel files are not read there yet, so none here.
    file_handlers: [{ action: "/poster/mobile/items", accept: { "text/csv": [".csv"] } }],
    protocol_handlers: [{ protocol: "web+shubhora", url: "/open?u=%s" }],
  };
}
