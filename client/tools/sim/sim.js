// Headless balance simulator: runs the real engine with AI-controlled rats.
//   node tools/sim/run.sh   (bundles with esbuild, then runs)
import { Game } from '../../src/game/engine.js';
import { LEVELS } from '../../src/game/levels.js';
import { FOOD } from '../../src/game/food.js';
import { MODES } from '../../src/game/constants.js';
import { AI_FEATURES } from '../../src/game/ai.js';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const runs = Number(arg('runs', 12));
const mode = arg('mode', 'solo');
const only = arg('level', null);
for (const f of arg('off', '').split(',').filter(Boolean)) AI_FEATURES[f] = false; // e.g. --off=climb,knock
for (const f of arg('on', '').split(',').filter(Boolean)) AI_FEATURES[f] = true; // e.g. --on=climbStrict
const mulOf = (m) => MODES[m].targetMul;

function supply(n, m) {
  let tot = 0, light = 0, count = 0;
  const K = 60;
  for (let i = 0; i < K; i++) {
    const g = new Game({ levelNum: n, mode: m, squad: 3 });
    for (const a of g.appliances) for (const k of a.items) { tot += FOOD[k].value; if (!FOOD[k].heavy) light += FOOD[k].value; count++; }
  }
  return { total: tot / K, light: light / K, items: count / K };
}

function play(n, m) {
  const events = { toasts: 0 };
  const g = new Game({ levelNum: n, mode: m, squad: 3, onEvent: (e) => { if (e.type === 'toast') events.toasts++; } });
  g.rats.forEach((r) => { r.controller = 'ai'; });
  let climbs = 0, gnaws = 0, knocks = 0;
  const sc = g.startClimb.bind(g); g.startClimb = (...a) => { climbs++; return sc(...a); };
  const fg = g.finishGnaw.bind(g); g.finishGnaw = (...a) => { gnaws++; return fg(...a); };
  const kn = g.knock.bind(g); g.knock = (...a) => { knocks++; return kn(...a); };
  const dt = 1 / 30;
  let awake = 0, searches = 0, plugged = 0, swats = 0, chases = 0, lastState = '';
  while (!g.over && g.time < g.duration + 2) {
    g.update(dt, { p1: {}, p2: null });
    if (g.human.present) awake += dt;
    if (g.human.state === 'search' && lastState !== 'search') searches++;
    if (g.human.state === 'chase' && lastState !== 'chase') chases++;
    lastState = g.human.state;
  }
  const res = g.over || { won: false, reason: 'timeout', score: g.score, stars: 0 };
  return { climbs, gnaws, knocks, stars: res.stars || 0, won: res.won, score: g.score, target: g.target, t: g.time, caught: g.caught, stolen: g.stolen, awake, searches, chases, holes: g.holes.length, reason: res.reason };
}

const levels = only ? only.split(',').map(Number) : LEVELS.map((l) => l.n);
console.log(`mode=${mode} runs=${runs}`);
const q = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
console.log('night | target | supply(all/light) | win% | avg score | avg end | caught | awake% | chases | searches | stars(avg, 3★%) | climbs/gnaws/knocks');
for (const n of levels) {
  const L = LEVELS[n - 1];
  const s = supply(n, mode);
  const rs = Array.from({ length: runs }, () => play(n, mode));
  const avg = (k) => rs.reduce((a, r) => a + r[k], 0) / rs.length;
  const win = (rs.filter((r) => r.won).length / rs.length) * 100;
  const sc = rs.map((r) => r.score);
  console.log(`      score p10/p25/p50/p75/p90: ${[0.1, 0.25, 0.5, 0.75, 0.9].map((p) => q(sc, p)).join(' / ')}`);
  console.log(
    `${String(n).padStart(5)} | ${String(rs[0].target).padStart(6)} | ${s.total.toFixed(0).padStart(6)}/${s.light.toFixed(0).padEnd(6)} (${s.items.toFixed(0)} items) | ${win.toFixed(0).padStart(3)}% | ${avg('score').toFixed(0).padStart(9)} | ${avg('t').toFixed(0).padStart(5)}s/${L.duration} | ${avg('caught').toFixed(1).padStart(6)} | ${((avg('awake') / L.duration) * 100).toFixed(0).padStart(5)}% | ${avg('chases').toFixed(1).padStart(6)} | ${avg('searches').toFixed(1).padStart(8)} | ${avg('stars').toFixed(1)} ${((rs.filter((r) => r.stars === 3).length / rs.length) * 100).toFixed(0)}% | ${avg('climbs').toFixed(1)}/${avg('gnaws').toFixed(1)}/${avg('knocks').toFixed(1)}`,
  );
}
