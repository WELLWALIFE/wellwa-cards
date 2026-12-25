// Joining a reel's scenes without running out of memory (owner, 25 Dec 2026: a 6-picture reel failed at the very end).
// One ffmpeg with 7 full-HD inputs in an xfade chain held 1040 MB; the server stops an encode at 900. So at most
// MAX inputs are open at once: small groups are joined first, then the groups. Pure except joinClips. Tests: reel-join.test.mjs.
export const MAX_OPEN = 3;

/** n clips → neighbouring groups of at most `max`: [[0,1,2],[3,4],[5,6]]. */
export function joinGroups(n, max = MAX_OPEN) {
  const g = Math.ceil(n / max), out = []; let at = 0;
  for (let k = 0; k < g; k++) { const size = Math.ceil((n - at) / (g - k)); out.push(Array.from({ length: size }, (_, i) => at + i)); at += size; }
  return out;
}
/** Second of the finished reel at which each clip begins to fade in. */
export const clipStarts = (slots, lead) => slots.reduce((a, s) => [...a, a[a.length - 1] + s], [0]).slice(0, slots.length).map((t, i) => (i ? t - lead : 0));

/** Graph for inputs 0..n-1 that begin at `starts` (seconds, the first one is 0). Ends in [label]. */
export function xfadeGraph(starts, { fps, xf, size, label = "j" }) {
  let g = starts.map((_, i) => `[${i}:v]scale=${size},fps=${fps},format=yuv420p,settb=AVTB[v${i}];`).join(""), last = "v0";
  for (let i = 1; i < starts.length; i++) { const to = i === starts.length - 1 ? label : `x${i}`; g += `[${last}][v${i}]xfade=transition=fade:duration=${xf}:offset=${starts[i].toFixed(2)}[${to}];`; last = to; }
  return starts.length === 1 ? g.replace("[v0];", `[${label}];`) : g;
}
/** One decoder thread and a short queue per input: the graph cannot buffer as much as it likes. */
export const calm = (input) => ["-threads", "1", "-thread_queue_size", "4", ...input];

/** Joins the clips group by group until at most MAX_OPEN are left. `inputs` = ffmpeg input arguments per clip. */
export async function joinClips(ffArr, inputs, starts, { fps, xf, size, codec, file }) {
  for (let round = 0; inputs.length > MAX_OPEN; round++) {
    const next = [], at = [];
    for (const [k, g] of joinGroups(inputs.length).entries()) {
      at.push(starts[g[0]]);
      if (g.length === 1) { next.push(inputs[g[0]]); continue; }
      const out = file(`${round}-${k}`), graph = xfadeGraph(g.map((i) => starts[i] - starts[g[0]]), { fps, xf, size }).replace(/;$/, "");
      await ffArr(["-y", "-loglevel", "error", ...g.flatMap((i) => calm(inputs[i])), "-filter_complex_threads", "1", "-filter_complex", graph, "-map", "[j]", "-an", "-r", String(fps), ...codec, out]);
      next.push(["-i", out]);
    }
    inputs = next; starts = at;
  }
  return { inputs, starts };
}
