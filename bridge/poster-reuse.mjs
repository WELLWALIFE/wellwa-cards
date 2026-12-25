// The day's poster is made once and then shown and posted as it is (owner, 25 Dec 2026: "why old petrn use app of poster").
// What went wrong that day: the poster made ahead at noon was saved under another style name than the app uses, so opening the
// app drew it a second time (a second AI picture to pay for); the AI's prepaid balance was empty at that moment, so the drawn
// Colourful design came instead and took the place of the good AI poster. The rules that stop this are here, for the app
// (/api/poster/today) and for the noon / 4 AM runs (social-autopost.mjs). Only files are read: no network, no database.
import fs from "node:fs";
import path from "node:path";

const RETRY_GAP = 30 * 60_000;   // the AI is asked again at most every half hour
const LOOK_STYLE = { e: "signature-ai", v: "signature", c: "signature-classic" };

const nameOf = (url) => path.basename(String(url || "").split("?")[0]);
const specOf = (file) => { try { const s = JSON.parse(fs.readFileSync(`${file}.spec.json`, "utf8")); return s && typeof s === "object" ? s : null; } catch { return null; } };

/** Is the saved poster row in this style? By the row's own word, or by the file's name, which says the design that was asked for
 *  ("…-sige2" = the AI photo design): rows made ahead carried the profile's old style key ("classic", "festive" …) instead. */
export function sameStyle(row, style) {
  if ((row?.style || "classic") === style) return true;
  const m = nameOf(row?.url).match(/-sig([evc])2(?=[-.])/);
  return !!m && LOOK_STYLE[m[1]] === style;
}

/** A real AI photo poster (not the Colourful one drawn when the AI could not make it). */
export function isAiPoster(file) {
  return !!file && fs.existsSync(file) && specOf(file)?.look === "editorial";
}

/** An AI poster was asked for and Colourful was drawn instead. A picture the owner changed (…-e… / …-r…) is theirs: never one of these. */
export function isStandIn(file) {
  if (!/-sige2\.jpg$/.test(String(file || "")) || !fs.existsSync(file)) return false;
  const s = specOf(file);
  return !!s && s.look !== "editorial" && s.kept !== true;
}
/** The owner chose this very picture in the poster's versions: it stays, whatever it was. */
export function markKept(file) {
  if (!isStandIn(file)) return;
  fs.writeFileSync(`${file}.spec.json`, JSON.stringify({ ...specOf(file), kept: true }));
}

/** The AI could not be reached or paid (empty balance, too many calls, server error, no network): worth asking again, and such a call
 *  costs nothing. A misread headline or the month's limit is not: asking again would pay for more pictures. */
export function aiWasDown(message) {
  const s = String(message || "");
  return /^\S+ (402|403|408|429|5\d\d):/.test(s) || /prepayment|depleted|RESOURCE_EXHAUSTED|fetch failed|network|timed? ?out|ECONN|ENOTFOUND|EAI_AGAIN|socket/i.test(s);
}

/** Is it time to ask the AI again for this stand-in? Only for today and later, at most every half hour. A stand-in from before this
 *  rule carries no note about the reason: it is asked once. */
export function aiRetryDue(file, date, { today, now = Date.now() }) {
  if (!today || !(date >= today) || !isStandIn(file)) return false;
  const f = specOf(file).aiFail;
  if (!f) return true;
  return f.retry === true && now - (Number(f.at) || 0) >= RETRY_GAP;
}

/** Write on a stand-in when the AI was asked and whether to ask again. Never on an AI poster. */
export function noteAiFail(file, { retry, now = Date.now() }) {
  if (!isStandIn(file)) return;
  const s = specOf(file);
  s.aiFail = { at: now, retry: !!retry };
  fs.writeFileSync(`${file}.spec.json`, JSON.stringify(s));
}
/** Asks for the turn: true for one caller only, so two screens opened together do not pay twice. */
export function claimAiRetry(file, date, o) {
  if (!aiRetryDue(file, date, o)) return false;
  noteAiFail(file, { retry: true, now: o.now ?? Date.now() });
  return true;
}
/** What the drawing of `file` says about asking again (null = it is an AI poster, or not known). */
export function aiFailOf(file) { return isStandIn(file) ? specOf(file).aiFail ?? null : null; }

/** An AI poster of the same business, day and words already on the disk while the row shows its stand-in: that one is used, free.
 *  Same words and brand = the same "-h…" mark in the name; the phone, the language, the kind of day and the product must match too. */
export function readyAiFor(standIn, profileId, date) {
  if (!isStandIn(standIn)) return "";
  const dir = path.dirname(standIn), mark = nameOf(standIn).match(/-h[0-9a-z]{1,6}-sige2\.jpg$/)?.[0], s = specOf(standIn);
  if (!mark || !profileId || !date) return "";
  const product = (x) => (x?.hero?.mode === "product" ? String(x.hero.file || "") : "");
  const same = (x) => x && x.look === "editorial" && x.phone === s.phone && x.lang === s.lang && x.meta?.kind === s.meta?.kind && product(x) === product(s);
  const found = fs.readdirSync(dir).filter((f) => f.startsWith(`${profileId}-${date}-`) && f.endsWith(mark) && !f.includes("-biz-")).map((f) => path.join(dir, f)).filter((f) => same(specOf(f)));
  return found.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? "";
}
