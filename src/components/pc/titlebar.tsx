"use client";
// The title bar of the installed app on a computer (29 Dec 2026, "Shubhora on the PC"). With `display_override: window-controls-overlay`
// (src/app/manifest.ts) Chrome / Edge give the page the whole window and paint only the three window buttons; the strip beside them is
// ours to draw. This paints it in the app's blue with the logo and the name, and makes it the handle the window is dragged by.
// Only under that display mode (the CSS is inside a media query): in a browser tab, on a phone and in the Electron shell (its own
// native title bar) nothing here is drawn and nothing moves. The shop pages (app/poster/layout.tsx) are the only place it is mounted.
// What moves down by the bar's height, there only: the page (.app-main), the top menu and the computer's sidebar.

const CSS = `
.pc-titlebar{display:none}
@media (display-mode: window-controls-overlay){
  .pc-titlebar{display:flex;align-items:center;gap:8px;position:fixed;left:env(titlebar-area-x,0);top:env(titlebar-area-y,0);width:env(titlebar-area-width,100%);height:env(titlebar-area-height,33px);padding:0 12px;z-index:60;background:#2f5bf5;color:#fff;font-size:13px;font-weight:600;letter-spacing:.01em;-webkit-app-region:drag;app-region:drag;user-select:none;-webkit-user-select:none}
  .pc-titlebar img{height:18px;width:18px;border-radius:4px;background:#fff}
  .pc-titlebar .pc-titlebar-note{margin-left:auto;font-weight:500;opacity:.85}
  html:not([data-embed]) .app-shell .app-main{padding-top:calc(max(0.6rem, env(safe-area-inset-top)) + 2.9rem + var(--help-banner, 0px) + env(titlebar-area-height,33px))!important}
  html[data-edit-focus]:not([data-embed]) .app-shell .app-main{padding-top:calc(max(0.4rem, env(safe-area-inset-top)) + var(--help-banner, 0px) + env(titlebar-area-height,33px))!important}
  html:not([data-embed]) .app-shell [data-topmenu] > .absolute{top:calc(max(0.6rem, env(safe-area-inset-top)) + env(titlebar-area-height,33px))!important}
  html:not([data-embed]) .app-shell .app-side{top:env(titlebar-area-height,33px)}
  html:not([data-embed]) .app-shell .net-bar-in{margin-top:calc(max(.6rem, env(safe-area-inset-top)) + 2.9rem + env(titlebar-area-height,33px))}
}
@media print{.pc-titlebar{display:none!important}}
`;

export function PcTitlebar() {
  return (
    <>
      <div className="pc-titlebar" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon, 18 px */}
        <img src="/icons/app-192.png" alt="" />
        <span>Shubhora</span>
        <span className="pc-titlebar-note">shubhora.com</span>
      </div>
      <style>{CSS}</style>
    </>
  );
}
