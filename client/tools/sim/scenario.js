// Scenario tests for the newer mechanics (climb, knock, gnaw) — run via tools/sim/scenario.sh
import { Game } from '../../src/game/engine.js';
import { TILE } from '../../src/game/constants.js';

const RUNS = 20;
function setup(n, where) {
  const g = new Game({ levelNum: n, mode: 'solo' });
  const r = g.rats[0];
  r.controller = 'p1'; r.invuln = 0;
  const P = { table: null, counter: [17.2, 3.9], floor: [19, 16.5] }[where];
  if (P) { r.x = P[0] * TILE; r.y = P[1] * TILE; }
  else if (where === 'counter') { /* placed on the counter by the climb itself */ }
  else { // find a floor spot beside the table that offers a climb
    outer: for (let ty = 8; ty <= 15; ty += 0.25) for (let tx = 14; tx <= 24; tx += 0.25) {
      r.x = tx * TILE; r.y = ty * TILE;
      if (g.climbTarget(r)) break outer;
    }
  }
  g.time = g.windows[0][0] + 1; // inside an awake window
  return { g, r };
}
function run(n, where, climb, secs = 60) {
  const { g, r } = setup(n, where);
  if (climb) { if (where === 'counter') { r.x = 17.2 * TILE; r.y = 4.4 * TILE; } const t = g.climbTarget(r); if (!t) return { noTarget: true }; g.startClimb(r, t); }
  let swats = 0, caught = 0, onTop = 0, ticks = 0, firstSwat = null; const dt = 1 / 30;
  const origSwat = g.swat.bind(g); g.swat = (...a) => { swats++; if (firstSwat == null) firstSwat = g.time; return origSwat(...a); };
  const lives0 = g.lives;
  for (let t = 0; t < secs / dt && !g.over; t++) {
    g.update(dt, { p1: {}, p2: null });
    ticks++; if (r.elev > 0.5) onTop++;
    g.time = Math.min(g.time, g.windows[0][1] - 1); // keep him awake the whole test
  }
  return { swats, lost: lives0 - g.lives, over: !!g.over, topPct: onTop / ticks, firstSwat };
}
const avg = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0) / a.length;
console.log('scenario                         | lives lost | swats | % time up top | 1st swat(s) | game over');
for (const n of [5, 8, 12]) {
  for (const [label, where, climb] of [['idle on floor', 'floor', false], ['climb table + idle', 'table', true], ['climb towel + idle', 'counter', true]]) {
    const rs = Array.from({ length: RUNS }, () => run(n, where, climb));
    if (rs[0].noTarget) { console.log(`night ${n} ${label}: no climb target`); continue; }
    const fs = rs.filter((x) => x.firstSwat != null);
    console.log(`night ${String(n).padStart(2)} ${label.padEnd(20)} | ${avg(rs, 'lost').toFixed(2).padStart(10)} | ${avg(rs, 'swats').toFixed(1).padStart(5)} | ${(avg(rs, 'topPct') * 100).toFixed(0).padStart(12)}% | ${(fs.length ? avg(fs, 'firstSwat') : 0).toFixed(1).padStart(11)} | ${(rs.filter((x) => x.over).length / RUNS * 100).toFixed(0)}%`);
  }
}
