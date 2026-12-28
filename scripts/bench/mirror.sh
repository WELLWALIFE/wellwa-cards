#!/usr/bin/env bash
# The bench's mirror: a copy of this project on WSL's own disk (~/wellwa-bench-mirror), only to RUN the dev server and the engine
# test bench fast. Reading the project through /mnt/c can be very slow (1 Dec 2026: 13 ms a file — Tailwind took 30–60 s and the dev
# server timed out); on the Linux disk the same build takes under a second.
# NEVER edit, commit or deploy from the mirror: it is overwritten from the project on every run. Edits happen in the project
# (C:\Projects\wellwa-cards); run this again (or restart the "next-dev-mirror" preview) to see them.
# .env.local is not copied: the mirror holds a link to the project's own file.
# deploy.sh makes its copy with this script too (28 Dec 2026), from the folder it runs in and into one of its own (~/wellwa-release), so
# that a dev server or a test in the bench's mirror and a deploy never meet.
set -euo pipefail
SRC="${MIRROR_SRC:-/mnt/c/Projects/wellwa-cards}"
DST="${MIRROR_DST:-$HOME/wellwa-bench-mirror}"
mkdir -p "$DST"
rsync -a --delete \
  --exclude .git --exclude .next --exclude node_modules --exclude .claude \
  --exclude work/bench/results --exclude .env.local --exclude .lock-installed \
  "$SRC/" "$DST/"
ln -sfn "$SRC/.env.local" "$DST/.env.local"
# Dependencies once, and again only when the lock file changed.
if [ ! -d "$DST/node_modules" ] || ! cmp -s "$SRC/package-lock.json" "$DST/.lock-installed" 2>/dev/null; then
  (cd "$DST" && npm ci --no-audit --no-fund >/dev/null 2>&1) || { echo "✗ npm ci did not work in $DST: run it there by hand to see why"; exit 1; }
  cp "$SRC/package-lock.json" "$DST/.lock-installed"
fi
echo "mirror ready: $DST"
