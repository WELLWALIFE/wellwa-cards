// "📅 Since 2015" → { glyph: "📅", text: "Since 2015" }; text without a leading emoji → { text }.
// One regex for the phone card and the website, so both split the same way. Pure, so the server reads a card's content with it too
// (components/site-adv/content.ts is read by the kit's server helpers; card-view.tsx, a client file, re-exports it).
// The WHOLE emoji is taken, including a skin tone and a joined sequence such as \uD83E\uDDD1\u200D\uD83D\uDD27 ("person" + wrench):
// leaving half of one behind would print a stray wrench at the start of the label.
const GLYPH_RE = /^(\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)?(?:\u200D\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)?)*)\s*(.*)$/u;
export function splitGlyph(s: string): { glyph?: string; text: string } {
  const m = GLYPH_RE.exec(s);
  return { glyph: m?.[1], text: m?.[2] ?? s };
}
