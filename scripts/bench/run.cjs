// `npm run bench:cards` — compiles scripts/bench/cards.ts and what it imports to plain CommonJS in work/bench/out (no account, no
// server, no AI) and runs it: the TEST shops for the engine test bench land in work/bench/cards/.
const Module = require("module"); const path = require("path");
const OUT = path.join(__dirname, "..", "..", "work", "bench", "out");
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) { if (req.startsWith("@/")) req = path.join(OUT, "src", req.slice(2)); return orig.call(this, req, ...rest); };
require(path.join(OUT, "scripts", "bench", "cards.js"));
