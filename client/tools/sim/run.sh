#!/bin/sh
# usage: tools/sim/run.sh [--runs=12] [--mode=solo|squad|coop] [--level=N]
cd "$(dirname "$0")/../.." || exit 1
OUT="${TMPDIR:-/tmp}/rik-sim.mjs"
npx esbuild tools/sim/sim.js --bundle --platform=node --format=esm --outfile="$OUT" --log-level=error && node "$OUT" "$@"
