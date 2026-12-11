// Choosing a stock clip for one line of a reel: Pexels candidates, then a vision model LOOKS at them.
// Shared by the reel engine (bridge/stock-reel.mjs), the explainer and the web app's scene preview
// (/api/media/reel-maker action "preview", 11 Dec 2026), so the clip the owner saw is the clip that is used.
// H = { PEXELS, GEMINI, log }
import sharp from "sharp";

export async function pexelsList(H, query) {
  const r = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&size=medium&per_page=15`, { headers: { Authorization: H.PEXELS }, signal: AbortSignal.timeout(20000) }).then((x) => x.json()).catch(() => ({}));
  // Closest to our 1080x1920 master, never a 4K download: the old sort took the
  // LOWEST file above 1280 (usually 720x1280) and then upscaled it 1.5x.
  return (r.videos ?? []).filter((v) => (v.duration ?? 0) >= 4).map((v) => { const f = (v.video_files ?? []).filter((x) => x.height >= 1280 && x.height <= 2160 && x.width < x.height && /mp4/.test(x.file_type ?? "mp4")).sort((a, b) => Math.abs(a.height - 1920) - Math.abs(b.height - 1920))[0]; return f ? { id: v.id, url: f.link, thumb: v.image, credit: v.user?.name || "", dur: Number(v.duration) || 0 } : null; }).filter(Boolean);
}
/** A vision model LOOKS at the candidate thumbnails and picks the clip — a text search alone returns off-topic or culturally wrong footage. */
async function pickByEye(H, cands, line, query) {
  const parts = [];
  // All thumbnails at once (one after another took ~1-2 s each, 10 of them per scene — the preview waited ~50 s).
  // Pexels resizes on its side (w=360), so less to download; the numbering stays the candidates' own index.
  const small = (u) => { try { const x = new URL(u); x.searchParams.set("w", "360"); x.searchParams.delete("h"); x.searchParams.set("fit", "crop"); return x.toString(); } catch { return u; } };
  const pics = await Promise.all(cands.map(async (c) => { try { const buf = Buffer.from(await (await fetch(small(c.thumb), { signal: AbortSignal.timeout(12000) })).arrayBuffer()); return await sharp(buf).resize({ width: 360 }).jpeg({ quality: 78 }).toBuffer(); } catch { return null; } }));
  for (const [k, p] of pics.entries()) if (p) parts.push({ text: `Clip ${k}:` }, { inlineData: { mimeType: "image/jpeg", data: p.toString("base64") } });
  if (!parts.length) return -1;
  const prompt = `You are choosing ONE stock video clip for a short vertical reel made for an audience in INDIA. The frames above are the candidates.
The narrator says: "${line}". Wanted visual: "${query}".
HARD RULES — a clip that breaks any of them is NOT acceptable, however well it matches:
 A. If a face or a recognisable person is visible, that person must clearly look South Asian / Indian AND the clothing and home must feel at home in India (no nightwear, no bedroom scenes, no revealing clothes). If you are not sure the person looks Indian, reject the clip.
 B. No text, logos, watermarks or screens with writing.
 C. Nothing a family business would avoid: alcohol, smoking, meat close-ups.
Clips with NO recognisable people (hands only, objects, food, nature, a room) always pass rule A.
Among the acceptable clips choose the one that best matches the wanted visual and the mood of the line, bright and clean. If none is acceptable answer -1 — a fallback search without people will be used, which is better than a wrong-looking person.
For each clip first note who is visible.
Return ONLY JSON {"clips":[{"n":0,"people":"none|indian|not_indian|unsure","ok":true}],"best": <clip number, or -1 if none is acceptable>, "why": "<max 12 words>"}`;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent", { method: "POST", headers: { "x-goog-api-key": H.GEMINI, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [...parts, { text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 4096 } }), signal: AbortSignal.timeout(45000) }).then((x) => x.json());
    const t = String(r.candidates?.[0]?.content?.parts?.[0]?.text ?? ""); const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    H.log(`[reel] pick "${query}" → ${j.best} (${j.why ?? ""})`);
    const verdict = (j.clips ?? []).find((c) => Number(c.n) === Number(j.best));
    if (verdict && (verdict.ok === false || ["not_indian", "unsure"].includes(String(verdict.people)))) return -1; // the model's own notes overrule its pick
    return Number.isInteger(j.best) && j.best >= 0 && j.best < cands.length ? j.best : -1;
  } catch { return -2; } // judge unavailable
}
/** Candidates from "indian <query>" + the plain query → chosen by eye. No fit → the no-people alternative → a calm generic. */
export async function findClip(H, scene, line, used, strict = false) {
  const clean = (q) => String(q || "").replace(/[^a-z0-9 ]/gi, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const tries = (strict ? [clean(scene.search), clean(scene.search_alt)] : [clean(scene.search), clean(scene.search_alt), "glass of water sunlight", "morning sunlight home"]).filter(Boolean);
  for (const [ti, q] of tries.entries()) {
    const seen = new Set(); const cands = [];
    for (const qq of ti === 0 && !/indian|india/i.test(q) ? [`indian ${q}`, q] : [q]) for (const c of await pexelsList(H, qq)) if (!used.has(c.id) && !seen.has(c.id) && cands.length < 10) { seen.add(c.id); cands.push(c); }
    if (!cands.length) continue;
    const k = await pickByEye(H, cands, line, q);
    const hit = k >= 0 ? cands[k] : k === -2 && !strict ? cands[0] : null; // judge down → first result (old behaviour), never in strict mode
    if (hit) { used.add(hit.id); return hit; }
  }
  return null;
}
