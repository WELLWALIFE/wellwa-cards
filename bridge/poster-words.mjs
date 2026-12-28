// Are the words on an AI picture the words it was asked to print? (28 Dec 2026)
//
// The image model paints Hindi like a drawing. Out of 88 AI posters two went out with a wrong word in the headline: "आरओ" came as
// "आओ" (20 Dec), "प्यूरीफ़ायर" with two letters too many (28 Dec). The old check asked a small model to read the headline, and a long
// word passed when it was "nearly" right; and a model that reads fluently likes to write the word it expects, not the one it sees.
// So the headline is looked at twice, in two different ways: read letter by letter, and laid beside the same words set by our own code.
// When either look finds a mistake, a stronger model decides, because a refused picture is paid for again. Only words are checked here:
// nothing is drawn, and a model that cannot be reached never stops the day's poster.
import "./fonts-setup.mjs";   // the bundled Hindi font, before anything draws text
import sharp from "sharp";

const HI_DIGITS = "०१२३४५६७८९";
/** A word as a reader sees it: capitals, the dot below (फ़ / फ), ँ against ं and a half nasal written as ं are no difference. */
export const bare = (s) => String(s ?? "").toLowerCase().normalize("NFD")
  .replace(/\u093C/g, "").replace(/\u0901/g, "\u0902")
  .replace(/[ङञणनम]\u094D(?=[क-घच-झट-ढत-धप-भ])/g, "\u0902")
  .replace(/[०-९]/g, (d) => String(HI_DIGITS.indexOf(d)))
  .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
const wordsOf = (s) => String(s ?? "").normalize("NFC").split(/[\s,.!?।॥:;"“”'‘’()\-–—/|·•]+/u).map((w) => [w, bare(w)]).filter(([, b]) => b);

/** The first word of `asked` that is not in what was read (every letter counts), "" when all of it is there. Words written apart or
 *  together ("7-Plate" / "7 Plate") and other text read around the headline are no mistake; a word too many inside it is. */
export function wrongWord(read, asked) {
  const r = wordsOf(read).map(([, b]) => b), a = wordsOf(asked), want = a.map(([, b]) => b).join("");
  if (!want) return "";
  for (let i = 0; i < r.length; i++) for (let j = i, s = ""; j < r.length && s.length < want.length; j++) { s += r[j]; if (s === want) return ""; }
  const left = [...r];
  for (const [w, b] of a) { const k = left.indexOf(b); if (k < 0) return w; left.splice(k, 1); }
  return left[0] || a[0][0];
}

/** Can our own font write it? (Hindi and English; another script is only read.) */
const drawable = (s) => /^[\p{Script=Devanagari}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]+$/u.test(String(s ?? ""));
/** The asked words set by our own code, black on white: what the painted headline is laid beside. */
export async function rightWriting(asked) {
  const lines = [""]; for (const w of String(asked).trim().split(/\s+/)) { const l = lines.length - 1; if (lines[l] && (lines[l] + w).length > 17) lines.push(w); else lines[l] += (lines[l] ? " " : "") + w; }
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), W = 1000, H = 60 + lines.length * 130;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fff"/>${lines.map((l, i) => `<text x="${W / 2}" y="${120 + i * 130}" text-anchor="middle" font-family="Mukta" font-weight="800" font-size="88" fill="#000">${esc(l)}</text>`).join("")}</svg>`)).png().toBuffer();
}

const MISTAKES = "a letter or matra too many, missing, doubled or in the wrong place, or a shape that is no real letter";
const READ = `Look at the biggest headline in this picture. A machine painted it, and in Hindi it sometimes paints a word wrongly: ${MISTAKES}. Write down what is REALLY painted, letter by letter from left to right, mistakes included. Never write the word you expect instead of the one you see. Answer JSON only: {"headline":"...","broken":["every word that is painted wrongly, or nothing"]}`;
const COMPARE = `Image 1 is the right writing of a headline, set by a computer. Image 2 is a poster on which a machine painted the same headline in another typeface, size and colour and with other line breaks. The machine sometimes paints a word wrongly: ${MISTAKES}. Compare the big headline of image 2 with image 1 word by word, and inside each word letter by letter from left to right (count the upright strokes too). Another typeface, size, colour or line break and a missing dot below a letter are not mistakes. Answer JSON only: {"found":true,"words":[{"word":"<as in image 1>","same":true,"difference":"<what is different, empty when the same>"}]}. When image 2 does not show the headline at all, answer {"found":false,"words":[]}.`;
const pic = (b) => ({ inlineData: { mimeType: "image/png", data: b.toString("base64") } });

/** Ask a model; null when it cannot be reached or does not answer with JSON. */
async function askJson(ask, model, parts) {
  try {
    const j = await ask(model, { contents: [{ parts }], generationConfig: { temperature: 0, maxOutputTokens: 4096, responseMimeType: "application/json" } });
    const o = JSON.parse(String((j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("") || "null").replace(/^```(json)?|```$/g, "").trim());
    return o && typeof o === "object" ? o : null;
  } catch { return null; }
}
/** Each look answers { ok: true | false | null (not known), word, why }. */
async function readLook(ask, model, buf, asked) {
  const o = await askJson(ask, model, [pic(buf), { text: READ }]);
  if (!o || !bare(o.headline)) return { ok: null };
  const w = wrongWord(o.headline, asked); if (w) return { ok: false, word: w, why: `read "${String(o.headline).slice(0, 80)}"` };
  const own = wordsOf(asked), hit = (Array.isArray(o.broken) ? o.broken : []).map(bare).filter(Boolean);
  const b = own.find(([, x]) => hit.includes(x)); return b ? { ok: false, word: b[0], why: "called broken" } : { ok: true };
}
async function compareLook(ask, model, right, buf) {
  const o = await askJson(ask, model, [{ text: "Image 1:" }, pic(right), { text: "Image 2:" }, pic(buf), { text: COMPARE }]);
  const list = Array.isArray(o?.words) ? o.words.filter((w) => w && typeof w === "object") : [];
  if (!o || o.found === false || !list.length) return { ok: null, missing: o?.found === false };
  const bad = list.find((w) => w.same === false); return bad ? { ok: false, word: String(bad.word ?? ""), why: String(bad.difference ?? "").slice(0, 120) } : { ok: true };
}

/** Is the headline on the picture the one that was asked for? → { ok, word, why, by, looks }: looks = what each look said (read, beside, stronger).
 *  ask(model, body) is the engine's own way to the AI; `small` does the two looks, `strong` decides when one of them finds a mistake. */
export async function headlineRight(ask, buf, asked, { small, strong }) {
  if (!bare(asked)) return { ok: true, by: "no words" };
  const m = await sharp(buf).metadata(), top = await sharp(buf).extract({ left: 0, top: 0, width: m.width, height: Math.round(m.height * 0.6) }).png().toBuffer();   // the headline sits in the upper part: nearer is clearer
  const right = drawable(asked) ? await rightWriting(asked) : null;
  const beside = async (model) => { if (!right) return { ok: null }; const r = await compareLook(ask, model, right, top); return r.missing ? compareLook(ask, model, right, buf) : r; };
  const [a, b] = await Promise.all([readLook(ask, small, buf, asked), beside(small)]);
  const say = (x) => (x.ok === null ? "?" : x.ok ? "+" : "-");
  if (a.ok !== false && b.ok !== false) return { ok: true, by: a.ok === null && b.ok === null ? "not checked" : "both looks", looks: say(a) + say(b) };
  const c = right ? await beside(strong) : await readLook(ask, strong, buf, asked), first = a.ok === false ? a : b, looks = say(a) + say(b) + say(c);
  if (c.ok === null) return a.ok === false && b.ok === false ? { ok: false, word: a.word, why: a.why, by: "both looks", looks } : { ok: true, by: "one look only", why: `${first.word}: ${first.why}`, looks };
  return c.ok ? { ok: true, by: "the stronger look", why: `${first.word}: ${first.why}`, looks } : { ok: false, word: c.word || first.word, why: c.why || first.why, by: "the stronger look", looks };
}

/** For the next try: which word came out wrong. Only a word that was asked for is ever repeated into the brief. */
export function againNote(word, asked) {
  const w = wordsOf(asked).find(([, b]) => b === bare(word))?.[0]; if (!w) return "";
  return `The last try painted the word "${w}" wrongly. Paint it exactly as it is spelled here, every letter and matra once and in this order: "${w}".`;
}
