#!/bin/sh
cd "$(dirname "$0")/../.." || exit 1
OUT="${TMPDIR:-/tmp}/rik-net.mjs"
npx esbuild tools/sim/nettest.js --bundle --platform=node --format=esm --outfile="$OUT" --log-level=error && node "$OUT"
