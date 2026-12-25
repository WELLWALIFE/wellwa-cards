// Reel Maker (separate from ads): royalty-free stock clips (Pexels) + the owner's own images + API voice + captions + music.
// No AI video, no AI images → ≈ ₹1 per reel. H = { sb, SUPA_URL, SUPA_KEY, PEXELS, ttsLine, ffArr, renderScene, fetchPhoto, musicFile, log }
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import sharp from "sharp";
import { captionOverlay } from "./realistic-engine.mjs";
import { wordCues, renderCuePngs, burnCaptions, FPS, INTERMEDIATE, DELIVERY_V, DELIVERY_A, MASTER_AF, DUCK, MUSIC_VOL, MUSIC_SOLO } from "./caption-engine.mjs";
import { pexelsList, findClip } from "./clip-pick.mjs";
import { avatarClip } from "./presenter-engine.mjs";
import { isEleven, spareVoice } from "./eleven.mjs";
import { detail, calmer, fitOf, panPath, zoomMove } from "./photo-move.mjs";
import { calm, clipStarts, joinClips, xfadeGraph } from "./reel-join.mjs";
import { noBlackBox } from "./photo-cut.mjs";
export { pexelsList, findClip }; // explainer-engine and stock-art import them from here

const W = 1080, Hh = 1920, XF = 0.4;
// One shared grade on every scene so clips from different shoots, different
// cameras and AI stills read as one film instead of a folder of downloads.
const GRADE = "eq=contrast=1.04:saturation=1.06,vignette=PI/5";
const PHOTO_GRADE = "eq=contrast=1.02:saturation=1.05"; // a photo or picture the owner saw and approved: no dark corners over it
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));


/** Cheap eye-check of an AI picture: one single photo (no stacked / repeated panels), no lettering, no obvious defects. */
async function looksClean(H, buf) {
  try {
    const small = await sharp(buf).resize({ width: 512 }).jpeg({ quality: 80 }).toBuffer();
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent", { method: "POST", headers: { "x-goog-api-key": H.GEMINI, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: "image/jpeg", data: small.toString("base64") } }, { text: 'Inspect this picture. Return ONLY JSON {"single_photo":true,"has_text":false,"defects":false}. single_photo is false for a collage, split or stacked panels, a repeated strip or band, or borders. has_text is true for any readable lettering or logo. defects is true for extra fingers, warped faces or melted objects.' }] }], generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 2048 } }), signal: AbortSignal.timeout(30000) }).then((x) => x.json());
    const t = String(r.candidates?.[0]?.content?.parts?.[0]?.text ?? ""); const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    return j.single_photo !== false && j.has_text !== true && j.defects !== true;
  } catch { return true; }
}
export async function aiStill(H, sc, inp) {
  const what = String(sc.ai_prompt || sc.text_en || sc.search || "").slice(0, 300); if (!what) return null;
  // The picture has to be born in the shape of the video. A 9:16 picture cropped into a 16:9 frame loses the top
  // and bottom of whatever it was showing, which is most of the subject.
  const wide = String(sc.aspect || "") === "16:9";
  const ratio = wide ? "16:9" : "9:16";
  const frame = wide
    ? "The main subject sits slightly left of centre with clean space to the right; the top sixth is calm background."
    : "The main subject sits in the middle of the frame; the top fifth and the bottom third are calm background.";
  const prompt = `Photorealistic ${wide ? "widescreen 16:9" : "vertical 9:16"} lifestyle photograph for an Indian small-business video: ${what}. All people are Indian (South Asian features, everyday Indian clothing, an Indian home, shop or street). Natural light, candid and warm, shallow depth of field, shot on a 35mm lens. ${frame} The picture contains no lettering, no logos, no branded products and no screens with writing.`;
  for (let t = 0; t < 3; t++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.IMG_MODEL || "gemini-3.1-flash-lite-image"}:generateContent`, { method: "POST", headers: { "x-goog-api-key": H.GEMINI, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: ratio } } }), signal: AbortSignal.timeout(90000) }).then((x) => x.json()).catch(() => ({}));
    const p = (r.candidates?.[0]?.content?.parts ?? []).find((x) => x.inlineData?.data); if (!p) continue;
    const buf = Buffer.from(p.inlineData.data, "base64"); const m = await sharp(buf).metadata();
    const ar = m.width && m.height ? m.width / m.height : 0;
    if (!(wide ? ar > 1.4 : ar > 0 && ar < 0.62)) continue;   // the model sometimes ignores the ratio
    // Checked on EVERY attempt, not just the first. A picture with a repeated strip along the bottom went out in
    // a finished video because the second try was never looked at.
    if (!(await looksClean(H, buf))) { H.log(`[reel] AI picture rejected (collage / text / defect) → attempt ${t + 2}`); continue; }
    return buf;
  }
  return null;
}

export async function processStockReel(job, H) {
  const inp = job.input || {}; const log = (m) => H.log(`[reel] ${job.id.slice(0, 8)} ${m}`);
  const dir = path.join(os.tmpdir(), `reel2-${job.id}`); fs.mkdirSync(dir, { recursive: true });
  const patch = (b) => H.sb(`/rest/v1/media_jobs?id=eq.${job.id}&status=eq.running`, { method: "PATCH", body: JSON.stringify({ ...b, updated_at: new Date().toISOString() }) });
  /** Same guarded PATCH, but it tells us whether a row actually moved. */
  const patchOwned = async (b) => {
    const r = await H.sb(`/rest/v1/media_jobs?id=eq.${job.id}&status=eq.running`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...b, updated_at: new Date().toISOString() }) }).catch(() => null);
    if (!r || !r.ok) return { ok: false, rows: 0 };
    const rows = ((await r.json().catch(() => [])) || []).length;
    return { ok: true, rows };
  };
  // A generated picture is bought from Gemini, so record the spend BEFORE the money
  // moves: /api/media/jobs DELETE refunds cost - spent_credits, and without this
  // "make a reel with AI scenes → wait for the pictures → Stop" returned every
  // credit for images we had already paid for. The same PATCH is the cancellation
  // check: no row moved means the owner has already stopped this reel, so we stop
  // too instead of buying the next picture.
  let spendMarked = false;
  const markSpent = async () => {
    if (spendMarked || !(Number(job.cost) > 0)) return;
    spendMarked = true;
    const { ok, rows } = await patchOwned({ spent_credits: Number(job.cost) });
    if (ok && rows === 0) throw new Error("Cancelled by user");
    if (!ok) H.log(`[reel] ${job.id} spend marker failed — carrying on (run migration 0051?)`);
  };
  try {
    const scenes = (Array.isArray(inp.scenes) ? inp.scenes : []).filter((s) => String(s?.text ?? "").trim()).slice(0, 6);
    if (!scenes.length) throw new Error("No script");
    const lang = inp.lang || "hinglish", vs = inp.voiceStyle || "warm", voice = inp.voice !== false;
    const lines = [...scenes.map((s) => String(s.text).trim()), String(inp.cta || "").trim()].filter(Boolean); const n = scenes.length;
    // 1. voice
    await patch({ stage: "voice", progress: { text: "Recording the voice…" } });
    const secs = [];
    // Two lines at a time: an ElevenLabs line can take 10-20 s to come back (its limit is 3 at once).
    const sayAll = async (v) => { for (let i = 0; i < lines.length; i += 2) await Promise.all([i, i + 1].filter((k) => k < lines.length).map(async (k) => { secs[k] = voice ? await H.ttsLine(lines[k], path.join(dir, `vo-${k}.wav`), v, lang, inp.glossary || null) : 0; })); };
    try { await sayAll(vs); }
    catch (e) { // one reel, one voice: when ElevenLabs gives up on any line, all of them are read by the spare voice
      if (!isEleven(vs)) throw e;
      log(`ElevenLabs failed (${e instanceof Error ? e.message : e}) → ${spareVoice(vs)}`); await sayAll(spareVoice(vs));
    }
    const slots = lines.map((_, i) => (i < n ? clamp((secs[i] || 2.6) + 0.5, 2.6, 14) /* a long line keeps its picture until it is said (was cut at 6.5 s, and the voice slid off the pictures) */ : Math.max(3.5, (secs[i] || 2.6) + 0.8)));
    // 2. pictures: the owner's image if the scene has one, else a stock clip
    await patch({ stage: "clips", progress: { text: "Finding clips…" } });
    const used = new Set(); const credits = []; const clips = [];
    // A clip the owner already saw in the scene preview (and kept) is used as it is: no search, no second opinion.
    const seenClip = (c) => c && /^https:\/\/(videos\.pexels\.com|player\.vimeo\.com)\//.test(String(c.url || "")) ? { id: c.id, url: String(c.url), thumb: String(c.thumb || ""), credit: String(c.credit || ""), dur: Number(c.dur) || 0 } : null;
    for (const sc of scenes) { const c = !sc.image && sc.source !== "ai" && sc.source !== "presenter" ? seenClip(sc.clip) : null; if (c) { used.add(c.id); sc.source = "stock"; } }
    const logoBuf = inp.logoUrl ? await H.fetchPhoto(inp.logoUrl) : null; // the mark on every scene and the end card
    // PRESENTER scenes (owner, 12 Dec 2026 — "HeyGen jaisa"): a person talks to camera, lip-synced to that scene's own
    // voice line (fal Kling AI Avatar, ~₹5 a second). Only those seconds are lip-synced; the product scenes keep the
    // voice over the owner's photos. All presenter clips are asked for at once (each takes minutes); a failed one
    // falls back to the presenter's photo with a slow push-in, and the presenter's extra credits go back.
    const talk = new Map(); let presenterOk = false;
    const pIdx = scenes.map((sc, i) => i).filter((i) => scenes[i].source === "presenter");
    if (pIdx.length) {
      const face = inp.presenter?.photo ? await H.fetchPhoto(String(inp.presenter.photo)) : null;
      if (!face || !voice || !H.FAL_KEY) { log(`presenter skipped (${!face ? "no photo" : !voice ? "no voice" : "no FAL key"})`); for (const i of pIdx) { scenes[i].source = "auto"; } }
      else {
        await patch({ progress: { text: "The presenter is learning the lines…" } });
        await markSpent();
        const facePortrait = await sharp(face).rotate().resize(720, 1280, { fit: "cover", position: "attention" }).jpeg({ quality: 92 }).toBuffer();
        await Promise.all(pIdx.map(async (i) => {
          try {
            const url = await avatarClip({ falKey: H.FAL_KEY, imageBuf: facePortrait, wavBuf: fs.readFileSync(path.join(dir, `vo-${i}.wav`)), log: (m) => log(`presenter ${i}: ${m}`) });
            const raw = path.join(dir, `talk-${i}.mp4`); fs.writeFileSync(raw, Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer()));
            talk.set(i, raw); presenterOk = true;
          } catch (e) { log(`presenter ${i} failed → photo: ${e instanceof Error ? e.message : e}`); }
        }));
        for (const i of pIdx) if (!talk.has(i)) { scenes[i].source = "image"; scenes[i].image = String(inp.presenter.photo); }
      }
    }
    // AUTO: one consistent look. Find a genuinely fitting stock clip for EVERY open scene; if even one scene has none, make all of them AI scenes.
    const open = scenes.map((sc, i) => i).filter((i) => !scenes[i].image && (scenes[i].source ?? "auto") === "auto");
    const picked = new Map(); let aiUsed = 0;
    if (open.length) {
      let allStock = !!H.PEXELS;
      for (const i of open) { if (!allStock) break; const hit = await findClip(H, { search: scenes[i].search || scenes[i].caption_text, search_alt: "" }, scenes[i].text_en || scenes[i].text, used, true); if (hit) picked.set(i, hit); else allStock = false; }
      const canAi = inp.ai_ok === true || (Number(inp.reserved_ai) || 0) >= open.length; // ai_ok = the weekly plan's own reel, paid by the platform
      if (!allStock && canAi) { picked.clear(); used.clear(); for (const i of open) scenes[i].source = "ai"; log(`auto → AI scenes for all ${open.length} (no fitting stock clip for every scene)`); }
      else { for (const i of open) scenes[i].source = "stock"; log(`auto → stock clips${allStock ? "" : " (AI not available: credits)"}`); }
    }
    // The owner's photos (and the AI pictures they chose) are laid out first: one corner is then picked for the logo in the WHOLE reel,
    // and each scene's words take the calmest of three heights, so neither covers the product's own name (owner, 25 Dec 2026).
    const shots = new Map(); const capUp = new Map(); const corner = [0, 0]; const UPS = [0, 0.04, 0.07, 0.1];
    for (let i = 0; i < n; i++) {
      const sc = scenes[i]; if (!sc.image || talk.has(i)) continue;
      const img = await H.fetchPhoto(String(sc.image).split("?")[0]); if (!img) continue;
      try {
        const up = await sharp(sc.full ? img : await noBlackBox(img)).rotate().toBuffer(), m = await sharp(up).metadata();
        const fit = sc.full ? "full" : fitOf(m.width, m.height, sc.focus), still = path.join(dir, `still-${i}.jpg`); let pan = null;
        if (fit === "full") await sharp(up).resize(W, Hh, { fit: "cover" }).jpeg({ quality: 92 }).toFile(still);
        else if (fit === "pan") { const pw = Math.max(W, Math.round((m.width / m.height) * Hh)); await sharp(up).resize(pw, Hh, { fit: "fill" }).jpeg({ quality: 92 }).toFile(still); pan = panPath(pw, W, sc.focus); } else { // any other shape stays whole, on a soft copy of itself
          const bg = await sharp(up).flatten({ background: "#ffffff" }).resize(W, Hh, { fit: "cover" }).blur(36).modulate({ brightness: 0.86 }).toBuffer();
          const fg = await sharp(up).resize(W - 100, Hh - 760, { fit: "inside" }).toBuffer();
          await sharp(bg).composite([{ input: fg, gravity: "centre" }]).jpeg({ quality: 92 }).toFile(still);
        }
        const seen = pan ? await sharp(still).extract({ left: pan.to, top: 0, width: W, height: Hh }).toBuffer() : still;
        const gw = 135, gh = 240, px = await sharp(seen).resize(gw, gh, { fit: "fill" }).greyscale().raw().toBuffer();
        corner[0] += detail(px, gw, gh, { x: 0.07, y: 0.11, w: 0.28, h: 0.09 }); corner[1] += detail(px, gw, gh, { x: 0.65, y: 0.11, w: 0.28, h: 0.09 });
        capUp.set(i, UPS[calmer(UPS.map((u) => detail(px, gw, gh, { x: 0.2, y: 0.71 - u, w: 0.6, h: 0.07 })))]);
        shots.set(i, { still, pan, fit });
      } catch (e) { log(`photo ${i} could not be laid out: ${e instanceof Error ? e.message : e}`); }
    }
    const logoRight = calmer(corner) === 1;
    for (let i = 0; i < n; i++) {
      const out = path.join(dir, `s-${i}.mp4`); const d = slots[i] + XF; const sc = scenes[i]; const shot = shots.get(i);
      const ov = path.join(dir, `ov-${i}.png`); await captionOverlay(ov, { W, H: Hh, text: "", brand: inp.brandName || "", logo: logoBuf, logoRight, card: inp.headings === true ? String(sc.caption_text || "").trim().split(/\s+/).slice(0, 6).join(" ") : "" /* no heading on the clips unless asked (owner, 27 Oct 2026) */ });
      let img = sc.image && !shot ? await H.fetchPhoto(String(sc.image).split("?")[0]) : null;
      let aiMade = false;
      if ((shot || img) && sc.full) { aiMade = true; if (sc.charged) aiUsed++; } // an AI picture the owner already saw and kept: full frame, paid 1 credit
      if (!shot && !img && sc.source === "ai") { // AI scene: one generated photo of Indian people / places for this line, then a slow camera move (no AI video)
        await markSpent();              // paid image generation starts here
        img = await aiStill(H, sc, inp); aiMade = !!img; if (aiMade) aiUsed++;
        if (!img) log(`scene ${i} AI picture failed → stock clip instead`);
      }
      if (talk.has(i)) { // presenter: the lip-synced clip starts with its own voice line (both begin at the scene's offset); held on its last frame to fill the slot
        await H.ffArr(["-y", "-loglevel", "error", "-i", talk.get(i), "-i", ov, "-filter_complex", `[0:v]scale=${W}:${Hh}:force_original_aspect_ratio=increase,crop=${W}:${Hh},fps=${FPS},tpad=stop_mode=clone:stop_duration=${(d + 1).toFixed(2)},eq=contrast=1.03:saturation=1.04[v];[v][1:v]overlay=0:0,format=yuv420p[o]`, "-map", "[o]", "-an", "-t", d.toFixed(2), ...INTERMEDIATE, out]);
      } else if (shot) { // a photo the owner chose
        const move = shot.pan ? `[0:v]crop=${W}:${Hh}:x='${shot.pan.from}+(${shot.pan.to}-${shot.pan.from})*(1-pow(1-min(t/${d.toFixed(2)},1),2))':y=0,fps=${FPS}` : `[0:v]scale=${W * 2}:${Hh * 2},${zoomMove(i, d * FPS, { W, H: Hh, FPS })}`;
        await H.ffArr(["-y", "-loglevel", "error", "-loop", "1", ...(shot.pan ? ["-framerate", String(FPS)] : []), "-t", d.toFixed(2), "-i", shot.still, "-i", ov, "-filter_complex", `${move},${PHOTO_GRADE}[v];[v][1:v]overlay=0:0,format=yuv420p[o]`, "-map", "[o]", "-an", "-t", d.toFixed(2), ...INTERMEDIATE, out]);
      } else if (img && aiMade) { // full-frame photo with a gentle push-in
        const still = path.join(dir, `still-${i}.jpg`); await sharp(img).rotate().resize(W, Hh, { fit: "cover" }).jpeg({ quality: 92 }).toFile(still);
        await H.ffArr(["-y", "-loglevel", "error", "-loop", "1", "-t", d.toFixed(2), "-i", still, "-i", ov, "-filter_complex", `[0:v]scale=${W * 2}:${Hh * 2},zoompan=z='min(zoom+0.0012,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(d * FPS)}:s=${W}x${Hh}:fps=${FPS},${GRADE}[v];[v][1:v]overlay=0:0,format=yuv420p[o]`, "-map", "[o]", "-an", "-t", d.toFixed(2), ...INTERMEDIATE, out]);
      } else if (img) { // own image: sharp foreground on a blurred copy, slow push-in
        const bg = await sharp(img).rotate().resize(W, Hh, { fit: "cover" }).blur(36).modulate({ brightness: 0.8 }).toBuffer();
        const fg = await sharp(img).rotate().resize(W - 220, Hh - 760, { fit: "inside" }).toBuffer();
        const still = path.join(dir, `still-${i}.jpg`); await sharp(bg).composite([{ input: fg, gravity: "centre" }]).jpeg({ quality: 92 }).toFile(still);
        await H.ffArr(["-y", "-loglevel", "error", "-loop", "1", "-t", d.toFixed(2), "-i", still, "-i", ov, "-filter_complex", `[0:v]scale=${W * 2}:${Hh * 2},zoompan=z='min(zoom+0.0009,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(d * FPS)}:s=${W}x${Hh}:fps=${FPS},${GRADE}[v];[v][1:v]overlay=0:0,format=yuv420p[o]`, "-map", "[o]", "-an", "-t", d.toFixed(2), ...INTERMEDIATE, out]);
      } else {
        const hit = picked.get(i) ?? seenClip(sc.clip) ?? (H.PEXELS ? await findClip(H, { search: sc.search || sc.caption_text || inp.topic, search_alt: sc.search_alt }, sc.text_en || sc.text, used) : null);
        if (!hit) throw new Error("No stock clip found — add your own image to this scene.");
        if (hit.credit) credits.push(hit.credit);
        const raw = path.join(dir, `raw-${i}.mp4`); fs.writeFileSync(raw, Buffer.from(await (await fetch(hit.url)).arrayBuffer()));
        // A clip shorter than its slot used to be repeated with -stream_loop 2,
        // which put a hard jump-cut in the middle of the scene. Ease it out
        // instead (≤1.8x, invisible on b-roll). -stream_loop stays only as the
        // safety net for a clip whose length Pexels did not report.
        const clipSec = Number(hit.dur) || 0;
        const slow = clipSec >= 1 && clipSec < d ? Math.min(1.8, d / clipSec) : 1;
        const needLoop = !clipSec || clipSec * slow < d - 0.05;
        const ease = slow > 1.001 ? `,setpts=${slow.toFixed(3)}*PTS` : "";
        await H.ffArr(["-y", "-loglevel", "error", ...(needLoop ? ["-stream_loop", "2"] : []), "-i", raw, "-i", ov, "-filter_complex", `[0:v]scale=${W}:${Hh}:force_original_aspect_ratio=increase,crop=${W}:${Hh}${ease},fps=${FPS},${GRADE}[v];[v][1:v]overlay=0:0,format=yuv420p[o]`, "-map", "[o]", "-an", "-t", d.toFixed(2), ...INTERMEDIATE, out]);
        fs.rmSync(raw, { force: true });
      }
      clips.push(out); log(`scene ${i} ${talk.has(i) ? "presenter" : aiMade ? "AI picture" : shot || img ? "own image" : "stock clip"} ready`);
      await patch({ progress: { text: `Building the scenes (${i + 1}/${n})…` } });
    }
    // 3. CTA card + voice track + assembly
    const cta = path.join(dir, "cta.png"); const logo = logoBuf;
    await H.renderScene(cta, { kind: "cta", fmt: "reel", tpl: inp.template || "clean", inp: { ...inp, ctaText: lines[n] || "", plainEnd: true }, photo: null, logo, caption: "" });
    // The end card has its own slot, whether or not the owner wrote a closing line.
    // `lines` drops an empty CTA (.filter(Boolean)), so slots[n] only exists when
    // there IS a spoken closing line — and `total` must still include the card, or
    // the `-t total` below cuts the phone number, website and logo off the end.
    const ctaSec = (lines.length > n ? slots[n] : null) ?? 3; let voWav = null;
    if (voice) {
      const a = ["-y", "-loglevel", "error"]; lines.forEach((_, i) => a.push("-i", path.join(dir, `vo-${i}.wav`)));
      voWav = path.join(dir, "vo.wav");
      await H.ffArr([...a, "-filter_complex", `${lines.map((_, i) => `[${i}:a]apad=whole_dur=${slots[i].toFixed(3)}[a${i}]`).join(";")};${lines.map((_, i) => `[a${i}]`).join("")}concat=n=${lines.length}:v=0:a=1[out]`, "-map", "[out]", voWav]);
    }
    const music = inp.music ? H.musicFile(inp.music) : null;
    // The next picture is already there when its line begins. A presenter's lips start with the scene, so those reels keep the old timing.
    const lead = talk.size ? 0 : Math.min(0.35, XF), total = slots.slice(0, n).reduce((x, y) => x + y, 0) + ctaSec;
    await patch({ stage: "assemble", progress: { text: "Putting the reel together…" } });
    // A few clips at a time: all of them in one ffmpeg went over the server's memory limit (25 Dec 2026).
    const joined = await joinClips(H.ffArr, [...clips.map((c) => ["-i", c]), ["-loop", "1", "-t", (ctaSec + XF).toFixed(2), "-i", cta]], clipStarts([...slots.slice(0, n), ctaSec], lead),
      { fps: FPS, xf: XF, size: `${W}:${Hh}`, codec: INTERMEDIATE, file: (k) => path.join(dir, `join-${k}.mp4`) });
    const args = ["-y", "-loglevel", "error", ...joined.inputs.flatMap(calm)]; if (voWav) args.push("-i", voWav); if (music) args.push("-stream_loop", "-1", "-i", music);
    let fc = xfadeGraph(joined.starts, { fps: FPS, xf: XF, size: `${W}:${Hh}`, label: "joined" });
    fc += `[joined]fade=t=out:st=${(total - 0.6).toFixed(2)}:d=0.6[vout];`;
    // Audio is finished on this pass — the caption burn copies it through.
    const vi = joined.inputs.length, mi = vi + (voWav ? 1 : 0);
    const S = "aresample=48000,aformat=channel_layouts=stereo";
    const fadeOut = `afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5`;
    fc += voWav && music ? `[${vi}:a]${S},apad=whole_dur=${total.toFixed(2)},asplit=2[vo1][vo2];[${mi}:a]${S},volume=${MUSIC_VOL},${fadeOut}[bg];[bg][vo1]${DUCK}[bgd];[vo2][bgd]amix=inputs=2:duration=first:normalize=0,${MASTER_AF}[aout]`
      : voWav ? `[${vi}:a]${S},apad=whole_dur=${total.toFixed(2)},${MASTER_AF}[aout]`
      : music ? `[${mi}:a]${S},volume=${MUSIC_SOLO},${fadeOut},${MASTER_AF}[aout]`
      : `anullsrc=r=48000:cl=stereo[aout]`; // digital silence: loudnorm would try to lift it by +70 dB
    const fcFile = path.join(dir, "f.txt"); fs.writeFileSync(fcFile, fc); let out = path.join(dir, "reel.mp4");
    const capsOn = voice && inp.captions !== "off" && secs.some((x) => x > 0);
    await H.ffArr([...args, "-filter_complex_threads", "1", "-filter_complex_script", fcFile, "-map", "[vout]", "-map", "[aout]", "-t", total.toFixed(2), "-r", String(FPS), ...(capsOn ? INTERMEDIATE : DELIVERY_V), ...DELIVERY_A, out]);
    if (capsOn) {
      // Captions for the scenes only: the end card writes the closing line itself, and a caption on top of it
      // put the same words twice, one over the other (owner's review, 11 Dec 2026).
      let t = 0; const timed = lines.slice(0, n).map((text, i) => { const o = { text, start: t, sec: secs[i] }; t += slots[i]; return o; });
      const cues = await renderCuePngs(path.join(dir, "caps"), wordCues(timed), { W, H: Hh, accent: "#FFD54A" });
      for (const c of cues) { const k = timed.findLastIndex((x) => c.start >= x.start - 0.01); c.y = (c.y ?? 0) - Math.round((capUp.get(k) || 0) * Hh); }
      const capped = path.join(dir, "reel-cap.mp4"); await burnCaptions(H.ffArr, out, capped, cues, { W, H: Hh }); out = capped;
    }
    const key = `ai-media/${job.owner_id}/reel-${job.id}.mp4`;
    // A finished reel must not be lost to one bad moment on the network (27 Oct 2026: a reel failed with
    // "upload failed" at the very end). Three tries, a short wait between; the storage's own words go to the log.
    let up = null, why = "";
    for (let a = 1; a <= 3; a++) {
      try { up = await fetch(`${H.SUPA_URL}/storage/v1/object/media/${key}`, { method: "POST", headers: { apikey: H.SUPA_KEY, Authorization: `Bearer ${H.SUPA_KEY}`, "Cache-Control": "max-age=31536000", "Content-Type": "video/mp4", "x-upsert": "true" }, body: fs.readFileSync(out), signal: AbortSignal.timeout(120000) }); if (up.ok) break; why = `${up.status} ${(await up.text().catch(() => "")).slice(0, 120)}`; } catch (e) { why = e instanceof Error ? e.message : String(e); up = null; }
      log(`upload try ${a} failed: ${why}`); if (a < 3) await new Promise((r) => setTimeout(r, a * 3000));
    }
    if (!up?.ok) throw new Error(`upload failed: ${why}`.slice(0, 200));
    const url = `${H.SUPA_URL}/storage/v1/object/public/media/${key}?v=${Date.now()}`;
    // Return the reserved AI credits we did not use — but ONLY if this PATCH really
    // moved the row. A reel the owner stopped is no longer `running`: the cancel route
    // has already settled it, and paying out "reel-ai-unused" on top of
    // "job-cancel-refund" would mint credits from nothing (the ledger's unique index
    // covers only reasons starting with "ad-", so it cannot catch that pair).
    const done = await patchOwned({ status: "done", stage: "done", output_url: url, progress: { text: "Done" }, input: { ...inp, outputs: { reel: url }, duration_sec: +total.toFixed(1), stock_credits: [...new Set(credits)].slice(0, 6) } });
    // rows === 0 on a PATCH that SUCCEEDED means the row is no longer running: the owner
    // stopped it and the cancel route has already paid them back. A PATCH that errored
    // (network, PostgREST) tells us nothing, so we assume the reel is still ours and pay.
    if (done.ok && done.rows === 0) { log("no longer running (cancelled?) — result not saved, no credits returned"); return; }
    if (!done.ok) H.log(`[reel] ${job.id} done-PATCH failed — returning the unused credits anyway`);
    // The reel's own price (base_credits, 1 a second) is kept; only the AI-picture credits it did not use come back.
    // The presenter's extra credits are kept only when at least one scene really talks.
    const base = Math.max(0, Number(inp.base_credits) || 0) + (presenterOk ? Math.max(0, Number(inp.presenter_credits) || 0) : 0);
    const unused = Math.max(0, (Number(job.cost) || 0) - base - aiUsed); // the plan's own reels have cost 0, so nothing to return
    if (unused > 0) { await H.sb(`/rest/v1/rpc/grant_credits`, { method: "POST", body: JSON.stringify({ p_user: job.owner_id, p_amount: unused, p_reason: "reel-ai-unused", p_ref: job.id }) }).catch(() => {}); await H.sb(`/rest/v1/media_jobs?id=eq.${job.id}&status=eq.done`, { method: "PATCH", body: JSON.stringify({ cost: base + aiUsed }) }).catch(() => {}); }
    log(`done · ${total.toFixed(1)}s · AI scenes ${aiUsed}${unused ? `, ${unused} credit(s) returned` : ""}`);
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300); H.log(`[reel] ${job.id} FAILED: ${msg}`);
    // Refund ONLY if this PATCH actually moved a row. A job the owner already
    // cancelled is no longer `running` and was refunded by the cancel route —
    // and the ledger's unique index covers only reasons starting with "ad-",
    // so "job-cancel-refund" + "ad-refund" would both be paid out.
    const r = await H.sb(`/rest/v1/media_jobs?id=eq.${job.id}&status=eq.running`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "failed", error: msg, updated_at: new Date().toISOString() }) }).catch(() => null);
    const owned = !!(r && r.ok) && ((await r.json().catch(() => [])) || []).length > 0;
    if (owned && Number(job.cost) > 0) await H.sb(`/rest/v1/rpc/grant_credits`, { method: "POST", body: JSON.stringify({ p_user: job.owner_id, p_amount: job.cost, p_reason: "ad-refund", p_ref: job.id }) }).catch(() => {});
    else if (!owned) H.log(`[reel] ${job.id} no longer running (cancelled?) — no refund from the worker`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
