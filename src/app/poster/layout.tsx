import type { Metadata, Viewport } from "next";
import { PosterNav } from "@/components/poster/nav";
import { NativeBridge } from "@/components/poster/native-bridge";
import { TopMenu } from "@/components/poster/top-menu";
import { BackBar } from "@/components/poster/back-bar";
import { PlanStrip } from "@/components/poster/plan-strip";
import { NavTracker } from "@/components/poster/nav-tracker";
import { UpdateWatcher } from "@/components/update-watcher";
import { OfflineNotice } from "@/components/poster/offline-bar";
import { SetupResume } from "@/components/setup-resume";
import { HelpDock } from "@/components/poster/help-dock";
import { ManagerDock } from "@/components/poster/manager-dock";
import { ShareScreen } from "@/components/poster/share-screen";
import { DesktopOnly, FloatDock } from "@/components/poster/float-dock";
import { InAppViewer } from "@/components/poster/card-sheet";
import { DemoReset } from "@/components/poster/demo-reset";
import { UiLangProvider } from "@/lib/poster-i18n";
import { PlanProvider } from "@/lib/plan";
import { BrandProvider } from "@/components/brand-context";
import { EmbedMode } from "@/components/poster/embed-mode";
import { DesktopWidth } from "@/components/poster/desktop-width";
import { OwnerOnly, StaffChrome } from "@/components/staff/staff-shell";
import { PcTitlebar } from "@/components/pc/titlebar";
import { PaySpeaker } from "@/components/mobile/pay-speaker";
import { SetupNextBar } from "@/components/poster/setup-next-bar";
import { ToolIntro } from "@/components/poster/tool-intro";

export const metadata: Metadata = {
  title: "Shubhora",
  description: "Roz ka festival aur greeting poster, aapke naam, photo aur number ke saath — ek tap mein WhatsApp par.",
  // One app for the whole site (the same manifest as every other page) — new logo, opens on /poster.
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Shubhora", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/app-192.png", apple: "/icons/app-192.png" },
};
export const viewport: Viewport = { themeColor: "#2f5bf5", width: "device-width", initialScale: 1, maximumScale: 5, viewportFit: "cover" };

// A phone-shaped, standalone shell: no marketing nav, bottom tab bar, safe-area padding.
export default function PosterLayout({ children }: { children: React.ReactNode }) {
  return (
    // .app-shell (globals.css): a phone column everywhere; on a computer (≥1024px) the sidebar (components/poster/nav.tsx) on the left and
    // the page at full width beside it (owner, 31 Oct 2026: "desktop par website ki tarah, mobile par app ki tarah").
    <div className="app-shell flex-1 flex flex-col items-center" style={{ background: "var(--bg)" }}>
      <BrandProvider brand={null}>
      <PlanProvider>
      <UiLangProvider>
        <div className="app-col w-full max-w-md flex-1 flex flex-col min-h-screen bg-surface sm:border-x border-border relative">
          {/* data-chrome: hidden when this screen is shown inside another one (components/poster/embed-mode.tsx). */}
          <EmbedMode />
          <DesktopWidth />
          {/* The installed app on a computer paints its own title bar (window-controls-overlay); drawn only there (components/pc/titlebar.tsx). */}
          <PcTitlebar />
          <OwnerOnly><div data-chrome data-topmenu className="contents"><TopMenu /></div></OwnerOnly>
          {/* A staff login (24 Dec 2026) has its own bar and menu instead of the owner's. */}
          <div data-chrome className="contents"><StaffChrome /></div>
          <main className="app-main flex-1 pb-24 px-4 pt-4" style={{ paddingTop: "calc(max(0.6rem, env(safe-area-inset-top)) + 2.9rem + var(--help-banner, 0px))" }}><div className="app-page"><div data-chrome className="contents"><BackBar /></div><OwnerOnly><div data-chrome className="contents"><PlanStrip /></div></OwnerOnly><OwnerOnly><div data-chrome className="contents"><ToolIntro /></div></OwnerOnly>{children}</div><OwnerOnly><div data-chrome className="contents"><DesktopOnly><SetupResume variant="float" /></DesktopOnly></div></OwnerOnly></main>
          <OwnerOnly><div data-chrome className="contents"><PosterNav /></div></OwnerOnly>
          {/* Opened from the Set-up page: "Back to Set-up" and "Next: …" above the tabs (components/poster/setup-next-bar.tsx, 29 Dec 2026). */}
          <OwnerOnly><SetupNextBar /></OwnerOnly>
          {/* ONE floating button on every screen (26 Dec 2026): AI Manager, Help, Share my screen and, on a phone, Finish set-up, in one
              small place at the bottom right (components/poster/float-dock.tsx). On a phone the "Finish setup" bar above is not drawn
              (DesktopOnly): it is a choice in that button. The owner's login only; hidden inside another screen (data-chrome). */}
          <OwnerOnly><div data-chrome className="contents"><FloatDock /></div></OwnerOnly>
          {/* The Help sheet and the live-help session behind it (opened from the floating button). */}
          <OwnerOnly><div data-chrome className="contents"><HelpDock /></div></OwnerOnly>
          {/* "Tell the manager, it does it" on every screen: its sheet (24 Dec 2026), opened from the floating button. The owner's login only. */}
          <OwnerOnly><div data-chrome className="contents"><ManagerDock /></div></OwnerOnly>
          {/* "Apni screen kisi ko dikhayein": a link that lets anyone watch this screen live, and only watch (opened from the Help panel). */}
          <ShareScreen />
          <InAppViewer />
          {/* The demo account's own Reset pill (only on an account Super Admin marked as demo). */}
          <div data-chrome className="contents"><DemoReset /></div>
          <NativeBridge />
          {/* Payment sound (migration 0152): speaks a payment on every screen while the owner switched the sound on in /poster/mobile/sound; draws nothing. */}
          <PaySpeaker />
          <NavTracker />
          {/* Never on paper: the "new version" strip and the no-internet strip (print:hidden; the screen is the same). */}
          <div className="contents print:hidden"><UpdateWatcher /><OfflineNotice /></div>
        </div>
      </UiLangProvider>
      </PlanProvider>
      </BrandProvider>
    </div>
  );
}
