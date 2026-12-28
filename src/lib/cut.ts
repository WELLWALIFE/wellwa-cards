// A text made shorter for a place with little room, never stopping in the middle of a word (28 Dec 2026: "Order from Licure Technology,
// Dharuhera on Whats" in what Google shows of 40 product pages; "engineered for everyday wat" in two price lists).

/** At most n characters; a longer text stops after a whole word, with "…". */
export const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/[\s,.;:–—-]+\S*$/, "")}…`);

/** The same for sentences: whole ones when they fill at least half of the room, else `cut`. */
export function cutSentence(s: string, n: number): string {
  if (s.length <= n) return s;
  const whole = /^[\s\S]*(?<!\b(?:Rs|No|Dr|Mr|Mrs|Ms|St|Sr|Jr|Pvt|vs))[.!?।](?=\s)/i.exec(s.slice(0, n + 1))?.[0] ?? "";
  return whole.length >= n / 2 ? whole : cut(s, n);
}
