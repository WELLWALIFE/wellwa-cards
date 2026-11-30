// The engine test bench's data (docs/website-engine-roadmap.md, Phase 0) — on a developer's machine only.
// GET  → the TEST shops built by `npm run bench:cards` (work/bench/cards/*.json, never uploaded: deploy.sh skips /work).
// POST → keeps one run's results in work/bench/results/ (latest.json + one file per run), so scores can be compared over time.
// In production both answer 404: the test shops hold sample text and photos that must never reach a visitor.
// Not under a folder named "dev": deploy.sh skips every folder called dev or cache in the build, and /api/dev/bench went live as a 500
// (its compiled file missing, 30 Nov 2026).
import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "work", "bench");
const off = () => process.env.NODE_ENV === "production";

export async function GET() {
  if (off()) return new NextResponse(null, { status: 404 });
  try {
    const index = JSON.parse(await fs.readFile(path.join(DIR, "cards", "index.json"), "utf8")) as { id: string }[];
    const shops = await Promise.all(index.map(async (s) => ({ ...s, card: JSON.parse(await fs.readFile(path.join(DIR, "cards", `${s.id}.json`), "utf8")) })));
    let last: unknown = null;
    try { last = JSON.parse(await fs.readFile(path.join(DIR, "results", "latest.json"), "utf8")); } catch { /* no run yet */ }
    return NextResponse.json({ shops, last });
  } catch {
    return NextResponse.json({ shops: [], last: null, note: "Run `npm run bench:cards` first." });
  }
}

export async function POST(req: Request) {
  if (off()) return new NextResponse(null, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ ok: false }, { status: 400 });
  const dir = path.join(DIR, "results");
  await fs.mkdir(dir, { recursive: true });
  const text = JSON.stringify(body, null, 1);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await fs.writeFile(path.join(dir, `run-${stamp}.json`), text);
  await fs.writeFile(path.join(dir, "latest.json"), text);
  return NextResponse.json({ ok: true, file: `work/bench/results/run-${stamp}.json` });
}
