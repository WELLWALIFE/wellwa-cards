// Are the words on an AI picture the words it was asked to print? (28 Dec 2026)
//
// The image model paints Hindi like a drawing. Out of 88 AI posters two went out with a wrong word in the headline: "आरओ" came as
// "आओ" (20 Dec), "प्यूरीफ़ायर" with two letters too many (28 Dec). The old check asked a small model to read the headline, and a long
// word passed when it was "nearly" right; and a model that reads fluently writes the word it expects, not the one it sees ("मिठई" is
// read as "मिठाई"). So it has to SPELL the headline, one sign at a time, and our own code puts the signs together and compares; beside
// that the headline is laid next to the same words set by our own font. When either look finds a mistake a stronger model spells it
// again, and a picture is refused only when both spelled the same wrong word or the stronger one also sees it beside our own writing:
// a refused picture is paid for again, and even the stronger model misreads a right word now and then ("देखिए" as "दिखिए").
// Measured (28 Dec 2026) on 16 posters with one letter painted wrongly: reading found 12, spelling 15. The two small looks cost about ten paise.
// Only words are checked here: nothing is drawn, and a model that cannot be reached never stops the day's poster.
import "./fonts-setup.mjs";   // the bundled Hindi font, before anything draws text
import sharp from "sharp";

const HI_DIGITS = "०१२३४५६७८९";
/** A word as a reader sees it: capitals, the dot below (फ़ / फ), ँ against ं, a half nasal written as ं, a half sign that no letter
 *  follows ("रोज़्"), "ऑँ" for "आँ" and रु / रू are no difference (both models write रू for a painted रु, and few readers can tell them apart). */
export const bare = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u200C\u200D]/g, "")
  .replace(/\u093C/g, "").replace(/\u0901/g, "\u0902").replace(/\u094D(?![\u0915-\u0939])/g, "")
  .replace(/\u0911(?=\u0902)/g, "\u0906").replace(/\u0949(?=\u0902)/g, "\u093E").replace(/\u0930\u0942/g, "\u0930\u0941")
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
// Measured on 88 kept posters (28 Dec 2026): the stronger look refused two right headlines, for the dot of "कहाँ" on the next line that
// stands close under "का", and for "रु" as that typeface draws it. Every refusal is a picture paid for again, so both are said here.
const NO_MISTAKE = "another typeface, size, colour or line break; a letter drawn in that typeface's own way (रु, रू, श, ल, अ and झ look different from one typeface to the next); a dot below a letter more or less; a mark that belongs to the line above or below and only comes close to the word";
// "मिठई" stands here as an example on purpose: a wrong word must be spelled as it is painted.
const SPELL = `Look at the biggest headline in this picture. A machine painted it, and it often paints a wrong word: ${MISTAKES}. Spell every word of the headline as it is painted, Hindi words, English words and numbers alike: one entry per sign, from left to right, consonants, half letters (with ्) and matras each on their own, for example "पानी" is ["प","ा","न","ी"], "मिठई" is ["म","ि","ठ","ई"], "क्रम" is ["क्","र","म"] and "RO" is ["R","O"]. Look at each sign before you write it; do not write the word you expect. Answer JSON only: {"words":[["…"],["…"]]}.`;
/** For a script our own font does not have: only read, as signs of other scripts are not always written in the order they are painted. */
const READ = `Look at the biggest headline in this picture. A machine painted it, and in Hindi it sometimes paints a word wrongly: ${MISTAKES}. Write down what is REALLY painted, letter by letter from left to right, mistakes included. Never write the word you expect instead of the one you see. Answer JSON only: {"headline":"...","broken":[]}. "broken" lists the words that are painted wrongly; it stays empty when every word is right.`;
const COMPARE = `Image 1 is the right writing of a headline, set by a computer. Image 2 is a poster on which a machine painted the same headline in another typeface, size and colour and with other line breaks. The machine sometimes paints a word wrongly: ${MISTAKES}. Compare the big headline of image 2 with image 1 word by word, and inside each word letter by letter from left to right (count the upright strokes too). These are NOT mistakes: ${NO_MISTAKE}. A word is wrong only when a person would read another word or a misspelt one there. Answer JSON only: {"found":true,"words":[{"word":"<as in image 1>","same":true,"difference":"<what is different, empty when the same>"}]}. When image 2 does not show the headline at all, answer {"found":false,"words":[]}.`;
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
async function spellLook(ask, model, buf, asked) {
  const o = await askJson(ask, model, [pic(buf), { text: SPELL }]);
  let read = (Array.isArray(o?.words) ? o.words : []).map((w) => (Array.isArray(w) ? w.join("") : String(w ?? ""))).join(" ");
  if (!bare(read)) return { ok: null };
  // the small model likes to write the dot below as a half sign too ("बिज़्नेस"): that is no other word, unless one was asked for there ("मुफ़्त")
  const DOT = /\u093C\u094D/g; if (!DOT.test(asked.normalize("NFD"))) read = read.normalize("NFD").replace(DOT, "\u093C");
  const w = wrongWord(read, asked); if (!w) return { ok: true };
  const r = wordsOf(read).map(([, b]) => b), own = wordsOf(asked).map(([, b]) => b), gone = own.filter((b) => !r.includes(b));
  // `odd`: the words as they were spelled that nobody asked for, for another look to agree on. A word that is only left out leaves none:
  // the look skipped it, or the painter did, and that is for the look beside our own writing to say.
  return { ok: false, word: w, why: `spelt "${read.normalize("NFC").slice(0, 80)}"`, missing: gone.length * 2 > own.length, odd: r.filter((b) => !own.includes(b)), gone };
}
async function compareLook(ask, model, right, buf) {
  const o = await askJson(ask, model, [{ text: "Image 1:" }, pic(right), { text: "Image 2:" }, pic(buf), { text: COMPARE }]);
  const list = Array.isArray(o?.words) ? o.words.filter((w) => w && typeof w === "object") : [];
  if (!o || o.found === false || !list.length) return { ok: null, missing: o?.found === false };
  const bad = list.find((w) => w.same === false); return bad ? { ok: false, word: String(bad.word ?? ""), why: String(bad.difference ?? "").slice(0, 120) } : { ok: true };
}

/** Is the headline on the picture the one that was asked for? → { ok, word, why, by, looks }: looks = what each look said (spelled, beside our
 *  own writing, the stronger one's spelling, the stronger one beside). ask(model, body) is the engine's own way to the AI; `small` does the
 *  first two looks, `strong` is only asked when one of them finds a mistake. */
export async function headlineRight(ask, buf, asked, { small, strong }) {
  if (!bare(asked)) return { ok: true, by: "no words" };
  const m = await sharp(buf).metadata(), top = await sharp(buf).extract({ left: 0, top: 0, width: m.width, height: Math.round(m.height * 0.6) }).png().toBuffer();   // the headline sits in the upper part: nearer is clearer
  const right = drawable(asked) ? await rightWriting(asked) : null;
  // most of the words not there: the headline sits lower on this picture, so the whole of it is looked at
  const whole = async (look) => { const r = await look(top); return r.missing ? look(buf) : r; };
  const spelt = (model) => (right ? whole((b) => spellLook(ask, model, b, asked)) : readLook(ask, model, buf, asked));
  const beside = (model) => (right ? whole((b) => compareLook(ask, model, right, b)) : { ok: null });
  const say = (...x) => x.map((r) => (r.ok === null ? "?" : r.ok ? "+" : "-")).join("");
  const [a, b] = await Promise.all([spelt(small), beside(small)]);
  if (a.ok !== false && b.ok !== false) return { ok: true, by: a.ok === null && b.ok === null ? "not checked" : "both looks", looks: say(a, b) };
  const first = a.ok === false ? a : b, note = `${first.word}: ${first.why}`, c = await spelt(strong);
  if (c.ok) return { ok: true, by: "the stronger look", why: note, looks: say(a, b, c) };
  if (c.ok === null) return a.ok === false && b.ok === false ? { ok: false, word: a.word, why: a.why, by: "both looks", looks: say(a, b, c) } : { ok: true, by: "one look only", why: note, looks: say(a, b, c) };
  const no = (looks) => ({ ok: false, word: c.word, why: c.why, by: "two looks agree", looks }), both = (k) => (a[k] ?? []).some((w) => (c[k] ?? []).includes(w));
  if (a.ok === false && (!right || both("odd"))) return no(say(a, b, c));
  const d = await beside(strong); if (d.ok === false || (d.ok === null && c.odd?.length && both("gone"))) return no(say(a, b, c, d));
  return { ok: true, by: "the stronger look beside", why: `${c.word}: ${c.why}`, looks: say(a, b, c, d) };
}

/** For the next try: which word came out wrong. Only a word that was asked for is ever repeated into the brief. */
export function againNote(word, asked) {
  const w = wordsOf(asked).find(([, b]) => b === bare(word))?.[0]; if (!w) return "";
  return `The last try painted the word "${w}" wrongly. Paint it exactly as it is spelled here, every letter and matra once and in this order: "${w}".`;
}
