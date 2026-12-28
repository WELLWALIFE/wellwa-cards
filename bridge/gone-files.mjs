// Uploaded files that are no longer in the storage (deleted by hand, lost in the cleanup of Nov–Dec 2026). The card still names them: a
// visitor saw empty boxes in the gallery, and the assistants offered a brochure whose link was dead (28 Dec 2026, live check of Wellwa's
// website). What is shown or offered now leaves them out. The owner's data is not touched: the editor still shows the empty place, so a new
// photo can be put there.
// Shared by the website (src/lib/gone-files.ts) and the WhatsApp assistant (bridge/index.mjs). Server only.
import http from "node:http";
import https from "node:https";

const BUCKET = "/storage/v1/object/public/";
const bare = (u) => u.split(/[?#]/, 1)[0];

/** The addresses of the uploaded files that `value` (a card, a list of files) names on our own storage, each once. */
export function uploadsIn(value, host, most = 400) {
  const start = `https://${host}${BUCKET}`, out = new Set();
  const walk = (v) => {
    if (out.size >= most) return;
    if (typeof v === "string") { if (v.length < 600 && v.startsWith(start)) out.add(bare(v)); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  if (host) walk(value);
  return [...out];
}

/**
 * The same value without the files in `gone`: a photo of a gallery or of a product, a file of the assistant, a video or PDF section leaves
 * its list; a single photo (banner, item, logo) becomes "" and the design draws what it draws without one. The very same object when it
 * names none of them.
 */
export function withoutGone(value, gone) {
  const lost = (v) => typeof v === "string" && gone.has(bare(v));
  // An entry that IS the file: { url, label }, a PDF section, a link to the file.
  const isLost = (x) => !!x && typeof x === "object" && (lost(x.url) || lost(x.fileUrl) || lost(x.value));
  const clean = (v) => {
    if (Array.isArray(v)) {
      const out = [];
      let same = true;
      for (const x of v) {
        if (lost(x) || isLost(x)) { same = false; continue; }
        const y = x && typeof x === "object" ? clean(x) : x;
        if (y !== x) same = false;
        out.push(y);
      }
      return same ? v : out;
    }
    let out = v;
    for (const [k, x] of Object.entries(v)) {
      const y = lost(x) ? "" : x && typeof x === "object" ? clean(x) : x;
      if (y === x) continue;
      if (out === v) out = { ...v };
      out[k] = y;
    }
    // A product whose photos moved up: its first photo, and which photo shows which colour.
    if (out !== v && Array.isArray(v.images) && v.images.some(lost)) {
      if (lost(v.imageUrl)) out.imageUrl = out.images[0] ?? "";
      if (Array.isArray(out.variants)) out.variants = out.variants.map((w) => {
        if (typeof w?.photo !== "number") return w;
        const { photo, ...rest } = w, at = out.images.indexOf(v.images[photo]);
        return at < 0 ? rest : { ...rest, photo: at };
      });
    }
    return out;
  };
  return gone.size && value && typeof value === "object" ? clean(value) : value;
}

const agents = { http: new http.Agent({ keepAlive: true, maxSockets: 3 }), https: new https.Agent({ keepAlive: true, maxSockets: 3 }) };
/** Asks the storage for the first byte: "there", "gone" (only on its own words "not found"), or "unknown" (no answer, busy, anything else). */
export function fileState(url, timeoutMs = 10_000) {
  return new Promise((done) => {
    const plain = url.startsWith("http:");
    const req = (plain ? http : https).get(url, { agent: plain ? agents.http : agents.https, headers: { Range: "bytes=0-0" }, timeout: timeoutMs }, (res) => {
      if (res.statusCode === 206) { res.resume(); done("there"); return; }
      if (res.statusCode !== 400 && res.statusCode !== 404) { res.destroy(); done(res.statusCode === 200 ? "there" : "unknown"); return; }
      let said = "";
      res.setEncoding("utf8");
      res.on("data", (d) => { if (said.length < 4000) said += d; });
      res.on("end", () => done(/not_found|NoSuchKey|Object not found/i.test(said) ? "gone" : "unknown"));
      res.on("error", () => done("unknown"));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", () => done("unknown"));
  });
}

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
/**
 * → (card) => the card without its gone files. Never waits: a file not asked about yet counts as there and is asked about in the background,
 * so the answer holds from the next look on. A file that is there is asked about again after a day, a gone one after ten minutes (it may
 * have been put back) and one without an answer after five.
 */
export function goneFilter(host, { ask = fileState, now = Date.now, atOnce = 3, remember = 20_000, waiting = 2_000 } = {}) {
  const known = new Map(), asked = new Set(), line = [];
  let busy = 0;
  const next = () => {
    while (busy < atOnce && line.length) {
      const url = line.shift();
      busy++;
      Promise.resolve(ask(url)).catch(() => "unknown").then((state) => {
        const before = known.get(url);
        known.delete(url);
        // No answer changes nothing that was known.
        known.set(url, { gone: state === "gone" || (state === "unknown" && !!before?.gone), until: now() + (state === "there" ? DAY : state === "gone" ? 10 * MINUTE : 5 * MINUTE) });
        for (const old of known.keys()) { if (known.size <= remember) break; known.delete(old); }
        busy--;
        asked.delete(url);
        next();
      });
    }
  };
  return (card) => {
    const names = uploadsIn(card, host), gone = new Set();
    for (const url of names) {
      const k = known.get(url);
      if (k?.gone) gone.add(url);
      if ((!k || k.until <= now()) && !asked.has(url) && line.length < waiting) { asked.add(url); line.push(url); }
    }
    next();
    return withoutGone(card, gone);
  };
}
