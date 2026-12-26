"use client"; // Error boundaries must be Client Components
// The outermost frame of the site itself crashed. This screen replaces the whole page, so it brings its own <html> and <body>, has
// none of the app's styles or language setting (plain styles, English and Hindi together), and tells the server (lib/client-error.ts).
import { useEffect } from "react";
import { homeFor, reportFault, tryAgain } from "@/lib/client-error";

const btn = { display: "block", width: "100%", boxSizing: "border-box", padding: "13px 16px", borderRadius: 12, fontSize: 15, fontWeight: 600, textAlign: "center", cursor: "pointer", fontFamily: "inherit" } as const;

export default function GlobalError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  useEffect(() => { reportFault(error); }, [error]);
  return (
    // global-error must include html and body tags
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, boxSizing: "border-box", background: "#f6f7fc", color: "#10124f", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans Devanagari', sans-serif" }}>
        <title>Shubhora</title>
        <div role="alert" style={{ width: "100%", maxWidth: 380, background: "#ffffff", border: "1px solid #e3e6f2", borderRadius: 18, padding: 26, textAlign: "center", boxSizing: "border-box", boxShadow: "0 12px 32px -14px rgba(16,18,79,.25)" }}>
          <div aria-hidden style={{ fontSize: 40, lineHeight: 1 }}>🛠️</div>
          <h1 style={{ margin: "14px 0 0", fontSize: 20, fontWeight: 700 }}>Something went wrong here</h1>
          <p style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 700 }}>यहाँ कुछ गड़बड़ हो गई</p>
          <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.5, color: "#555a80" }}>Tap “Try again”. If it still does not open, go to Home.</p>
          <p style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.6, color: "#555a80" }}>“फिर से कोशिश करें” दबाएँ। फिर भी न खुले तो Home पर जाएँ।</p>
          <button type="button" onClick={() => tryAgain(error, retry ?? reset)} style={{ ...btn, marginTop: 20, border: 0, color: "#ffffff", background: "linear-gradient(120deg, #1aa6ef 0%, #2f5bf5 48%, #6a3cf0 100%)" }}>Try again · फिर से कोशिश करें</button>
          <button type="button" onClick={() => window.location.assign(homeFor(window.location.pathname))} style={{ ...btn, marginTop: 10, border: "1px solid #cfd4e8", color: "#10124f", background: "#ffffff" }}>Go to Home · Home पर जाएँ</button>
        </div>
      </body>
    </html>
  );
}
