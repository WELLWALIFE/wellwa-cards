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

/** A text kept on the login itself (`user_metadata`): it travels with every request, in the key and once more in the cookie, and the web server
 *  takes 32 KB of cookies. A Hindi letter weighs three, so the room is counted in bytes. The set-up form's 150 words always fit. */
export function forLogin(s: string, bytes = 4500): string {
  let n = 0, i = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
    if (n > bytes) return cutSentence(s, i);
    i += ch.length;
  }
  return s;
}
