# Videos and reels: how others make them, what it costs, what we could build (25 Dec 2026)

Asked by the owner: "Scalio aur doosre apps me video kaise banta hai, sabse sasta aur best API kaun sa, tareeka jo app bhi bana paye aur banda manual bhi. Pehle list, phir discussion, phir final."
Status: list only. Nothing decided, nothing built. Rupees at $1 = ₹92.83 (23 Dec 2026), one successful take, before GST and card fees. Plan 2–4 takes for AI clips.

## Scalio, seen from inside (Starter account, nothing made, no credit used)
Create Videos → three doors:
1. **Maya** (chat): goal chips (Get more customers / Promote an offer / Show off a new product / Build trust with reviews) → asks presenter or graphics, then length → plan with 3 scenes (5 s each: spoken line + words on screen) → picture preview, 1 credit → "Haan, video bana do" → video, 30 credits for 15 s → tap a scene to fix → "Finishing touches" (word captions, on-screen text + CTA, end card), 1 credit → Save / Share / WhatsApp.
2. **AI Actor**: 6 steps (Type, Brief, Settings, Actor, Scene, Script); actor alone or actor holding the product; about 50 Indian faces; own face 10 credits; optional edited version with captions, cuts, b-roll, music.
3. **Reel Maker**: 34 formats by trade (hot take, first try, POV, before/after, street interview, day in the life, problem → solution, product in use …), 1 photo each, 8 / 15 / 25 s, about 4–5 minutes. Tutorial in 6 Indian languages. "Credits are non-refundable."
Price: 2 credits a second. ₹999 = 200 credits, so 15 s is about ₹150–160.

## Our price sheet (official pages unless marked)
| Job | Service | Price | 15 s | 30 s |
|---|---|---|---|---|
| Hindi voice | Gemini 3.8 Flash TTS | $9 / 1M audio tokens, $18 from 1 Jan 2027 | – | ₹0.6, then ₹1.3 |
| Hindi voice | Sarvam Bulbul v4 Flash / v3 | ₹2 / ₹3 per 1,000 characters + GST | – | ₹0.9 / ₹1.35 |
| Photo or words → clip | HeyGen Video, 768p / 1080p | $0.035 / $0.075 a second | ₹49 / 104 | ₹97 / 209 |
| Photo or words → clip | Gemini Omni 1.2 Flash, 720p | about $0.07 a second, up to 15 s | ₹97 | ₹195 |
| Photo or words → clip | Meta Muse Video 2 | $0.08 a second; India not stated | ₹111 | ₹223 |
| Best looking, Hindi speech listed | Kling 4.5 preview, 1080p | $0.246 a second | ₹343 | ₹685 |
| Person talking | HeyGen Avatar IV, photo | $2.31 a minute | ₹54 | ₹107 |
| Person talking | HeyGen Avatar 6 Turbo, 1080p | $3.00 a minute | ₹70 | ₹139 |
| Person talking | HeyGen Avatar 6, 1080p | $6.00 a minute | ₹139 | ₹278 |
| Picture | Gemini 3.1 Flash Lite image / Nano Banana 3 | $0.0336 each | ₹3 each | |
| Joining, captions, logo, music | our own ffmpeg | no fee | 0 | 0 |

Not proven for anybody: Hindi lip-sync quality. No independent test found. Voice ranking: 1,900+ native raters over 10 Indian languages put Gemini 2.5 Pro first (arxiv 2604.21481v2; newer voices not in it).

## Dates to keep
- `gemini-2.5-flash-preview-tts` (the voice of every video: media-worker.mjs:297, poster-video.mjs:176) shuts down **30 Jan 2027** → gemini-3.8-flash-tts.
- `gemini-omni-1.1-flash` (realistic-engine.mjs) is routed to 1.2 since 10 Dec 2026.
- Veo is off the Gemini API since 22 Oct 2026: the old Studio's Veo choice cannot work.

## What we already have
Reel (10–30 s, ₹1 real cost, 1 credit a second), product video, Pro video (AI films each scene), presenter (lip-sync not working: probably an empty fal balance), long video with scene editor, status video, automatic reels Tue / Thu / Sat.
Missing by hand: own video clips in a reel, own voice in a short reel, adding / moving scenes, fixing one scene cheaply. Missing in the app: a Post button on a made reel, approval before an automatic reel goes out.
Wrong on screen: Pro video shows 20–60 credits but charges 50 / 80 / 110; "Realistic" in /poster/text-video cannot work.

## Law
IT rules in force since 20 Feb 2026: realistic AI video must carry a label the user cannot remove; tools that make it may be responsible. Law-firm summaries only (chambers.com); check before launch.

## Sources
aistudio.google.com/docs/pricing, /docs/deprecations · help.heygen.com/en/articles/10060327 · dev.meta.ai/docs/pricing · docs.sarvam.ai/api-reference-docs/getting-started/pricing · kling.ai/document-api/pricing/base/video.md · artificialanalysis.ai/video/leaderboard · scalio.app/pricing · web.scalio.app
