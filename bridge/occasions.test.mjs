// node --test bridge/occasions.test.mjs
// The days in bridge/occasions.json (what every poster of that morning wishes) and src/lib/festivals.ts (the wishes to customers).
// A wrong date goes out by itself at 4 AM on every account: "Basant Panchami" stood on 23 January 2027 (it is on 11 February). So
// the lunar days are worked out here from the moon and the sun (Meeus' main terms, right to a few minutes) and
// each entry has to fall on its own tithi. A new festival needs a line in RULES, or this test says so.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cal = JSON.parse(fs.readFileSync(path.join(HERE, "occasions.json"), "utf8"));

/* ---------------- the moon and the sun ---------------- */
const sin = (d) => Math.sin((d * Math.PI) / 180), turn = (x) => ((x % 360) + 360) % 360;
const julian = (iso) => Date.parse(iso) / 86400000 + 2440587.5 + 71 / 86400;
function sun(j) {
  const T = (j - 2451545) / 36525, M = 357.52911 + 35999.05029 * T;
  return turn(280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M) - 0.00569);
}
// D, M (sun), M' (moon), F → millionths of a degree
const TERMS = [[0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],
  [2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],
  [0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],[2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],[2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665]];
function moon(j) {
  const T = (j - 2451545) / 36525, E = 1 - 0.002516 * T;
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  return turn(218.3164477 + 481267.88123421 * T + TERMS.reduce((s, [d, m, p, f, c]) => s + c * E ** Math.abs(m) * sin(d * D + m * M + p * Mp + f * F), 0) / 1e6);
}
/** Which tithi runs at that hour in India: 1–15 the bright half (15 = Purnima), 16–30 the dark half (30 = Amavasya). */
const tithi = (date, hour) => { const j = julian(`${date}T${hour}:00+05:30`); return Math.floor(turn(moon(j) - sun(j)) / 12) + 1; };
/** The moon's nakshatra (1 Ashwini … 22 Shravana … 27 Revati), Lahiri. */
const nakshatra = (date, hour) => { const j = julian(`${date}T${hour}:00+05:30`); return Math.floor(turn(moon(j) - (24.22 + ((j - 2461041.5) / 365.25) * 0.01397)) / (360 / 27)) + 1; };
const DAY = 86400000, iso = (o) => `${o.y}-${String(o.m).padStart(2, "0")}-${String(o.d).padStart(2, "0")}`;
const shift = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const between = (date, from, to) => date.slice(5) >= from && date.slice(5) <= to;
/** The n-th Sunday of a month. */
const sunday = (y, m, n) => { const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return `${y}-${String(m).padStart(2, "0")}-${String(1 + ((7 - first) % 7) + 7 * (n - 1)).padStart(2, "0")}`; };

test("the sum is right: days everybody knows", () => {
  assert.equal(tithi("2026-11-08", "18:30"), 30);  // Diwali 2026
  assert.equal(tithi("2025-10-20", "18:30"), 30);  // Diwali 2025
  assert.equal(tithi("2024-10-31", "18:30"), 30);  // Diwali 2024
  assert.equal(tithi("2026-01-23", "09:00"), 5);   // Basant Panchami 2026
  assert.equal(tithi("2025-08-27", "12:00"), 4);   // Ganesh Chaturthi 2025
  assert.equal(nakshatra("2026-08-26", "09:00"), 22); assert.equal(nakshatra("2025-09-05", "09:00"), 22);   // Onam
});

/* ---------------- each festival on its own day ---------------- */
// slug → is this date right? The window keeps the right month (the same tithi comes every month).
const RULES = {
  pongal: (d) => d.endsWith("-01-15"),
  basantpanchami: (d) => between(d, "01-20", "02-18") && tithi(d, "09:00") === 5,
  shivratri: (d) => between(d, "02-10", "03-14") && tithi(d, "23:59") === 29,
  eid: (d) => [2, 3].includes(tithi(d, "12:00")),                        // the morning after the new moon was seen
  bakrid: (d) => [11, 12, 13].includes(tithi(d, "12:00")),               // the tenth day of that month
  holi: (d) => between(d, "03-01", "03-31") && [15, 16].includes(tithi(d, "09:00")) && [14, 15].includes(tithi(shift(d, -1), "19:00")),
  ramnavami: (d) => between(d, "03-20", "04-20") && tithi(d, "12:00") === 9,
  akshaya: (d) => between(d, "04-15", "05-20") && tithi(d, "07:30") === 3,
  mothersday: (d) => d === sunday(Number(d.slice(0, 4)), 5, 2),
  buddha: (d) => between(d, "04-25", "05-31") && tithi(d, "07:30") === 15,
  fathersday: (d) => d === sunday(Number(d.slice(0, 4)), 6, 3),
  gurupurnima: (d) => between(d, "06-28", "07-30") && tithi(d, "07:30") === 15,
  rakhi: (d) => between(d, "08-01", "08-31") && tithi(d, "07:30") === 15,
  janmashtami: (d) => between(d, "08-10", "09-10") && tithi(d, "07:30") === 23,
  ganesh: (d) => between(d, "08-20", "09-20") && tithi(d, "12:00") === 4,
  onam: (d) => between(d, "08-17", "09-17") && nakshatra(d, "09:00") === 22,
  navratri: (d) => between(d, "09-15", "10-17") && tithi(d, "12:00") === 1,
  dussehra: (d) => between(d, "09-24", "10-26") && tithi(d, "14:00") === 10,
  karwachauth: (d) => between(d, "10-05", "11-05") && tithi(d, "20:15") === 19,
  dhanteras: (d) => between(d, "10-15", "11-15") && tithi(d, "18:30") === 28,
  diwali: (d) => between(d, "10-17", "11-16") && tithi(d, "18:30") === 30,
  govardhan: (d) => between(d, "10-18", "11-18") && tithi(d, "09:00") === 1,
  bhaidooj: (d) => between(d, "10-19", "11-19") && tithi(d, "14:00") === 2,
  chhath: (d) => between(d, "10-23", "11-23") && tithi(d, "17:30") === 6,
  gurunanak: (d) => between(d, "11-01", "12-01") && tithi(d, "07:30") === 15,
};
const FROM = 2027;   // the days of 2026 have gone by
test("every moving festival of the posters stands on its own day", () => {
  const wrong = [];
  for (const o of cal.moving.filter((o) => o.y >= FROM)) {
    assert.ok(RULES[o.slug], `${o.slug}: write its rule into RULES`);
    if (!RULES[o.slug](iso(o))) wrong.push(`${o.slug} ${iso(o)}`);
  }
  assert.deepEqual(wrong, []);
  assert.equal(RULES.basantpanchami("2027-01-23"), false, "the mistake this test was written for");
  assert.equal(RULES.onam("2027-09-04"), false); assert.equal(RULES.dussehra("2027-10-10"), false); assert.equal(RULES.akshaya("2027-05-08"), false);
});

test("the year is complete: whatever 2026 had, 2027 has too, once each and in order", () => {
  const of = (y) => cal.moving.filter((o) => o.y === y);
  for (const o of of(2026).filter((o) => o.slug !== "deendayal")) assert.equal(of(2027).filter((x) => x.slug === o.slug).length, 1, o.slug);
  const days = of(2027).map(iso);
  assert.deepEqual(days, [...days].sort());
  for (const o of [...cal.moving, ...cal.fixed]) assert.ok(o.title && o.hi && o.theme && o.m >= 1 && o.m <= 12 && o.d >= 1 && o.d <= 31, o.slug);
});

test("the wishes to customers and Wellwa's follow-up pictures use the same days as the posters", () => {
  const src = fs.readFileSync(path.join(HERE, "..", "src", "lib", "festivals.ts"), "utf8");
  const wishes = [...src.matchAll(/\{ date: "(\d{4}-\d\d-\d\d)", key: "([a-z-]+)"/g)].map((m) => ({ date: m[1], key: m[2] }));
  assert.ok(wishes.length > 15);
  assert.deepEqual(wishes.map((w) => w.date), wishes.map((w) => w.date).sort(), "soonest first (upcomingFestivals reads it so)");
  const SAME = { "new-year": "newyear", sankranti: "pongal", "republic-day": "republic", "independence-day": "independence", "karva-chauth": "karwachauth", "bhai-dooj": "bhaidooj", gurpurab: "gurunanak" };
  for (const w of wishes.filter((w) => w.date >= `${FROM}-01-01`)) {
    const slug = SAME[w.key] ?? w.key;
    const m = cal.moving.find((o) => o.slug === slug && iso(o).slice(0, 4) === w.date.slice(0, 4)), f = cal.fixed.find((o) => o.slug === slug);
    assert.ok(m || f, `${w.key}: not among the posters' days`);
    assert.equal(w.date.slice(5), m ? iso(m).slice(5) : `${String(f.m).padStart(2, "0")}-${String(f.d).padStart(2, "0")}`, w.key);
  }
  const fu = [...fs.readFileSync(path.join(HERE, "index.mjs"), "utf8").matchAll(/\{ m: (\d+),\s*d: (\d+),\s*y: (\d+), slug: "(\w+)"/g)].map((m) => ({ m: +m[1], d: +m[2], y: +m[3], slug: m[4] }));
  assert.deepEqual(fu.filter((o) => o.y === FROM).map((o) => o.slug).sort(), ["diwali", "holi", "rakhi"]);
  for (const o of fu.filter((o) => o.y >= FROM)) assert.ok(cal.moving.some((x) => x.slug === o.slug && iso(x) === iso(o)), `${o.slug} ${iso(o)}`);
});
