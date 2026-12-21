#!/bin/sh
cd "$(dirname "$0")/../.." || exit 1
OUT="${TMPDIR:-/tmp}/rik-cov.mjs"
npx esbuild tools/sim/coverage.js --bundle --platform=node --format=esm --outfile="$OUT" --log-level=error && node "$OUT" "$@"
