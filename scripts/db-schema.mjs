// The structure of the whole database as one SQL text, for building it again in a NEW empty Supabase project (docs/BACKUP.md):
//     node scripts/db-schema.mjs > schema.sql      then: psql "<address of the new project>" -v ON_ERROR_STOP=1 -f schema.sql
// supabase/migrations in order, plus the few files of sql/ (September 2026) that changed the structure and stand in no migration.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOOSE = ["2026-09-22-account-username.sql", "2026-09-22b-username-own-card.sql", "2026-09-23-one-login.sql", "2026-09-29-status-trial.sql", "2026-09-30-ad-campaigns.sql", "2026-10-01-app-review.sql"];
// Not to be run: 0134b waits for its own test on the live database (docs/HANDOFF.md).
const NOT = ["0134b_staff_rules.sql"];
// A new project may let a visitor without a login write into every new table (only the row rules then stop it). The live one does not.
const FIRST = { name: "first", sql: "alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;" };
/** Every file with its text, in the order they have to run. */
export function schemaFiles(root = APP) {
  const dir = path.join(root, "supabase", "migrations"), all = fs.readdirSync(dir).filter((f) => f.endsWith(".sql") && !NOT.includes(f)).sort().map((f) => path.join(dir, f));
  const at = all.findIndex((f) => path.basename(f) > "0059");
  return [FIRST, ...[...all.slice(0, at), ...LOOSE.map((f) => path.join(root, "sql", f)), ...all.slice(at)].map((f) => ({ name: path.basename(f), sql: fs.readFileSync(f, "utf8") }))];
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) for (const f of schemaFiles()) process.stdout.write(`\n-- ================ ${f.name} ================\n${f.sql}\n`);
