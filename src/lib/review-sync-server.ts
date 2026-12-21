// Server side of lib/review-sync.ts: after a review is saved, approved, un-approved or deleted in the app, the owner's cards are
// written again with the approved reviews in their reviews section. Never throws: the review itself is already saved.
import { restAsService } from "@/lib/poster-server";
import { myCards } from "@/lib/site-server";
import { withAppReviews, type AppReview } from "@/lib/review-sync";
import type { Card } from "@/lib/types";

export async function reviewsToCards(userId: string): Promise<number> {
  try {
    const got = await restAsService<AppReview[]>(`poster_testimonials?user_id=eq.${userId}&approved=eq.true&order=created_at.desc&limit=12&select=id,customer_name,text,rating,city`);
    if (!got.ok || !Array.isArray(got.data)) return 0;
    let n = 0;
    for (const row of await myCards(userId)) {
      const card = row.data as Card | null;
      if (!card || !Array.isArray(card.pages)) continue;
      const next = withAppReviews(card, got.data);
      if (next === card) continue;
      const w = await restAsService(`cards?id=eq.${row.id}&owner_id=eq.${userId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: next }) });
      if (w.ok) n++;
    }
    return n;
  } catch { return 0; }
}
