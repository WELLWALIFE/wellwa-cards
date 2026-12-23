"use client";
// Learns once per visit whether this is the Mobile shop add-on or "Bills & accounts" for any trade (components/mobile/general.tsx).
import { useEffect } from "react";
import { api } from "@/lib/poster-client";
import { WS_KEY } from "@/components/orders/orders-common";
import { noteGeneral } from "@/components/mobile/general";

export default function MobileLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => { (async () => {
    try {
      const u = new URLSearchParams(window.location.search).get("as") || localStorage.getItem(WS_KEY) || "";
      const r = await api<{ access?: { general?: boolean } }>(`/api/mobile/setup${/^[0-9a-f-]{36}$/i.test(u) ? `?as=${u}` : ""}`);
      if (r.ok) noteGeneral(r.data.access?.general);
    } catch { /* offline: the kept answer stays */ }
  })(); }, []);
  return <>{children}</>;
}
