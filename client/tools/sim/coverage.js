// How much of the kitchen does Roger actually cover while awake? (rats parked out of play)
//   sh tools/sim/coverage.sh [--level=6] [--runs=10]
import { Game } from '../../src/game/engine.js';
import { TILE, COLS, ROWS } from '../../src/game/constants.js';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const lvl = Number(arg('level', 6)), runs = Number(arg('runs', 10)), R = 4; // "covered" = within 4 tiles of him
let cov = 0, worst = 0, awakeSecs = 0, cells = 0, t10 = 0, t10n = 0;
for (let k = 0; k < runs; k++) {
  const g = new Game({ levelNum: lvl, mode: 'solo' });
  g.rats.forEach((r) => { r.state = 'dead'; r.respawn = 1e9; });
  const CW = 6, cx = Math.ceil(COLS / CW), cy = Math.ceil(ROWS / CW);
  const last = new Float64Array(cx * cy).fill(-1), seen = new Set();
  let maxGap = 0, aw = 0; const dt = 1 / 20;
  while (g.time < g.duration) {
    g.update(dt, { p1: {}, p2: null });
    if (!g.human.present) continue;
    aw += dt;
    const hx = g.human.x / TILE, hy = g.human.y / TILE;
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      const px = i * CW + CW / 2, py = j * CW + CW / 2;
      if (Math.hypot(px - hx, py - hy) < R + CW / 2) { last[j * cx + i] = aw; seen.add(j * cx + i); }
    }
    if (Math.round(aw * 20) % 20 === 0) for (let c = 0; c < last.length; c++) if (last[c] >= 0 || aw > 20) maxGap = Math.max(maxGap, Math.min(aw - Math.max(0, last[c]), 400));
  }
  // fraction of cells visited at least once per awake minute (average over minute windows)
  if (k === 0 && process.argv.includes('--map')) { for (let j = 0; j < cy; j++) console.log([...Array(cx).keys()].map((i) => (seen.has(j * cx + i) ? '#' : '.')).join(' ')); }
  cov += seen.size / (cx * cy); worst += maxGap; awakeSecs += aw; cells = cx * cy;
}
if (process.argv.includes('--map')) {}
console.log(`night ${lvl}: awake ${(awakeSecs / runs).toFixed(0)}s/run · cells visited ${(100 * cov / runs).toFixed(0)}% of ${cells} · longest any-cell-unwatched ${(worst / runs).toFixed(0)}s`);
