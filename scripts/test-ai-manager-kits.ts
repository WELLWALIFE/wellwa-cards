// npx tsx scripts/test-ai-manager-kits.ts — the ready setups are well formed (a bad one would fail when an owner taps it).
import { BIZ_KITS } from "../src/lib/ai-manager-kits";
let fail = 0;
const ok = (name: string, pass: boolean) => { console.log(`${pass ? "PASS" : "FAIL"} ${name}`); if (!pass) fail += 1; };
const ids = BIZ_KITS.map((k) => k.id);
ok("ids are unique and short", new Set(ids).size === ids.length && ids.every((x) => x.length <= 20));
for (const k of BIZ_KITS) {
  const names = k.teams.map((t) => t.name.toLowerCase());
  const bad: string[] = [];
  if (!k.teams.length || new Set(names).size !== names.length) bad.push("team names");
  for (const t of k.teams) {
    if (t.name.length < 2 || t.name.length > 60) bad.push(`${t.name}: name length`);
    if (!t.duties.length) bad.push(`${t.name}: no work`);
    if (new Set(t.duties.map((x) => x.title)).size !== t.duties.length) bad.push(`${t.name}: same work twice`);
    if (t.duties.some((x) => x.title.length < 2 || x.title.length > 200)) bad.push(`${t.name}: work length`);
    const m = t.metrics.map((x) => x.name.toLowerCase());
    if (new Set(m).size !== m.length) bad.push(`${t.name}: same number twice`);   // unique (dept_id, name) in the database
  }
  ok(`${k.id}: ${k.teams.length} teams${bad.length ? ` — ${bad.join("; ")}` : ""}`, !bad.length);
}
console.log(fail ? `\n${fail} FAILED` : "\nALL PASS");
process.exit(fail ? 1 : 0);
