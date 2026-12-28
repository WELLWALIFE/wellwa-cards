// The app wakes the video worker (28 Dec 2026). An idle worker asked the database three questions every 15 seconds: 720 of the 3,000
// requests the whole app made in a quiet hour. Now it asks one small question a minute, and the app, which runs on the same server as the
// same user, touches this file the moment it writes a video job (src/lib/supabase/admin.ts), so a video starts within two seconds.
// The file holds nothing. If it cannot be written the worker still finds the job at its next look, a minute later at the most.
import { statSync, writeFile } from "node:fs";
import os from "node:os";
import path from "node:path";

// In the user's own folder, not in /tmp: there anybody on the server could put something else under this name.
export const wakeFile = () => process.env.MEDIA_WAKE_FILE || path.join(os.homedir(), ".shubhora-media-wake");
/** The app: a video job has just been written. Never throws, never waits. */
export function wakeMedia() {
  try { writeFile(wakeFile(), "", () => {}); } catch { /* the worker looks by itself every minute */ }
}
/** The worker: a function that says, once per touch, whether the file was touched since the last call. */
export function wakeWatcher(stat = statSync) {
  const time = () => { try { return stat(wakeFile()).mtimeMs; } catch { return 0; } };
  let seen = time();
  return () => { const t = time(); if (t === seen) return false; seen = t; return t > 0; };
}
/** When the worker asks: at once when something woke it or a place has just become free, else every `every` ms. */
export function lookGate({ every, woken = () => false, now = Date.now }) {
  let last = -Infinity, again = true;
  return {
    again: () => { again = true; },
    /** true = ask now (and the next question is due in `every` ms). */
    due: () => {
      if (woken()) again = true;
      if (!again && now() - last < every) return false;
      last = now(); again = false;
      return true;
    },
  };
}
