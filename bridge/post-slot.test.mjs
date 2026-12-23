import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SLOT_START, istMinutes, tooEarly } from "./post-slot.mjs";

const at = (utc) => new Date(`2026-12-23T${utc}Z`);

test("India time from any clock", () => {
  assert.equal(istMinutes(at("04:34:00")), 10 * 60 + 4);
  assert.equal(istMinutes(at("22:30:00")), 4 * 60);        // the next day in India
  assert.equal(istMinutes(at("18:30:00")), 0);
});

test("the restart of 23 Dec, 10:04 AM: only the runs whose time has come may post", () => {
  const now = at("04:34:01");
  assert.equal(tooEarly("early", now), false);
  assert.equal(tooEarly("morning", now), false);
  assert.equal(tooEarly("afternoon", now), true);
  assert.equal(tooEarly("evening", now), true);
});

test("a restart after midnight does not send the 4 AM posts", () => {
  assert.equal(tooEarly("early", at("19:00:00")), true);   // 12:30 AM
  assert.equal(tooEarly("early", at("22:30:00")), false);  // 4:00 AM
});

test("a late start still posts; a cron a moment early is on time; an unknown slot is never held back", () => {
  assert.equal(tooEarly("evening", at("15:00:00")), false); // 8:30 PM
  assert.equal(tooEarly("evening", at("13:29:58")), false); // 6:59:58 PM
  assert.equal(tooEarly("evening", at("13:20:00")), true);  // 6:50 PM
  assert.equal(tooEarly("other", at("00:00:00")), false);
});

test("every posting cron in ecosystem.config.cjs fires at its slot's own time", () => {
  const src = fs.readFileSync(new URL("../ecosystem.config.cjs", import.meta.url), "utf8");
  const jobs = [...src.matchAll(/cron\("neuraledge-autopost[^"]*", "social-autopost\.mjs", "(\d+) (\d+) \* \* \*"(?:, "--slot=(\w+)")?/g)];
  assert.equal(jobs.length, 4);
  for (const [, m, h, slot = "early"] of jobs) assert.equal((Number(h) * 60 + Number(m) + 330) % 1440, SLOT_START[slot], slot);
});
