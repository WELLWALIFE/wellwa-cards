// The bench's drawing of ONE drafted section (Phase 7 round 2, docs/kit-grows.md "Bench gate"): the recipe handed over in
// localStorage, drawn by the one generic renderer on a TEST shop (src/lib/kit-draft-sample.ts). The server's browser opens this page
// at a phone's width and a computer's and runs the engine's checks on it (src/lib/kit-bench-server.ts). Nothing here is a real
// business, nothing is read from the database, and what is handed in is validated again before it is drawn. Never indexed.
import type { Metadata } from "next";
import { KitDraftPreview } from "./view";

export const metadata: Metadata = { title: "Drafted section — bench", robots: { index: false, follow: false } };

export default function KitDraftPreviewPage() {
  return <KitDraftPreview />;
}
