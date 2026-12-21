import { TILE, UNDER, RAT_RADIUS } from './constants';
import { FOOD } from './food';
import { tileAt, toTile, center, CLIMB_SPOTS, GNAW } from './map';

// AI teammates produce the same input shape a keyboard player does.
// Switches for the newer tactics (the balance simulator turns them off one by one to measure each).
export const AI_FEATURES = { climb: true, gnaw: true, knock: true, climbStrict: true };
const blank = () => ({ mx: 0, my: 0, act: false, actP: false, dig: false, digP: false, gnaw: false, gnawP: false, climbP: false, nav: 0, anyDirP: false });
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function inDanger(g, r) {
  const h = g.human;
  if (h.present && h.state !== 'leaving') {
    if ((h.state === 'chase' || h.state === 'aim') && h.chaseId === r.id) return true;
    if (d2(h, r) < TILE * 6 && g.los(h.x, h.y, r.x, r.y)) return true;
  }
  const v = g.vacuum;
  if (v && d2(v, r) < TILE * 2) return true;
  const c = g.cat;
  if (c && c.state !== 'nap') {
    if (c.state === 'chase' && c.chaseId === r.id) return true;
    if (d2(c, r) < TILE * 5 && g.los(c.x, c.y, r.x, r.y)) return true;
  }
  return false;
}

function threats(g) {
  const out = [];
  const h = g.human;
  if (h.present && h.state !== 'leaving') out.push(h);
  if (g.cat && g.cat.state !== 'nap') out.push(g.cat);
  return out;
}

/** The safest place to run to: a hole or under the table, avoiding refuges the threat is closer to. */
function bestRefuge(g, r) {
  const list = g.openHoles().map((h) => ({ x: h.mx, y: h.my, tile: { x: h.fx, y: h.fy }, hole: h }));
  const table = g.appliances.find((a) => a.kind === 'table');
  for (const t of table.access) list.push({ x: center(t.x), y: center(t.y), tile: t, hole: null });
  const ts = threats(g);
  let best = null, bs = Infinity;
  for (const ref of list) {
    const dr = d2(r, ref);
    let score = dr;
    for (const th of ts) {
      const dt = d2(th, ref);
      if (dt < dr) score += TILE * 8;          // threat would get there first
      if (dt < TILE * 3) score += TILE * 10;   // threat is camping it
    }
    if (score < bs) { bs = score; best = ref; }
  }
  return best;
}

function holeTile(h) {
  return { x: h.fx, y: h.fy };
}

function nearestHole(g, r) {
  let best = null, bd = Infinity;
  for (const h of g.openHoles()) {
    if (h.type === 'gnaw') continue; // hideouts only: no food is delivered there
    const d = Math.hypot(h.mx - r.x, h.my - r.y);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}


// ---------------------------------------------------------------- climbing, gnawing and knocking things over
const rectGap = (a, r) => Math.hypot(Math.max(a.rect.x - r.x, 0, r.x - (a.rect.x + a.rect.w)), Math.max(a.rect.y - r.y, 0, r.y - (a.rect.y + a.rect.h)));

/** Up a towel, cord or drawer stack: the cat and the vacuum cannot reach a rat up there. (The human can, so he is no reason to climb.) */
function climbRefuge(g, r) {
  if (!AI_FEATURES.climb || r.carrying || r.lvl || r.climb) return null;
  const ts = [g.cat && g.cat.state !== 'nap' ? g.cat : null, g.vacuum].filter(Boolean);
  if (!ts.length) return null;
  const h = g.human;
  if (h.present && h.state !== 'leaving' && d2(h, r) < TILE * 9) return null;
  let best = null, bd = Infinity;
  for (const sp of CLIMB_SPOTS) {
    const p = { x: sp.x * TILE, y: sp.y * TILE };
    const d = d2(r, p);
    if (d > TILE * 5 || d >= bd) continue;
    if (ts.some((t) => d2(t, p) < d)) continue; // the threat would get there first
    bd = d;
    best = { p, tile: { x: toTile(p.x), y: toTile(p.y) } };
  }
  return best;
}

/** Up on a surface: come back down when the human is near (he shoots climbers) or the cat / vacuum have wandered off. */
function perch(g, r, inp, dt) {
  const ai = r.ai, h = g.human;
  ai.perchT = (ai.perchT || 0) + dt;
  const humanClose = h.present && h.state !== 'leaving' && d2(h, r) < TILE * 10;
  const pestClose = (g.cat && g.cat.state !== 'nap' && d2(g.cat, r) < TILE * 7) || (g.vacuum && d2(g.vacuum, r) < TILE * 5);
  if ((humanClose && ai.perchT > 0.4) || (!pestClose && ai.perchT > 2.5) || ai.perchT > 14) {
    inp.climbP = true;
    ai.perchT = 0;
    ai.goal = null;
    ai.think = 0;
  }
  return inp;
}

/** While the human is asleep, chew a hideout into a wooden rack or plastic basket that is far from any hole. */
function gnawPlan(g, r) {
  if (!AI_FEATURES.gnaw || g.human.present || g.time < 8 || g.gnawsLeft <= 1 || g.command === 'follow' || g.command === 'hide') return null;
  if (g.rats.some((o) => o !== r && o.ai.goal && o.ai.goal.type === 'gnaw')) return null;
  if (Math.random() > 0.06) return null; // not every rat, not every second
  const holes = g.openHoles();
  let best = null, bd = Infinity;
  for (const a of g.appliances) {
    if (!GNAW[a.kind] || a.gnawed || !a.access.length) continue;
    const cx = a.rect.x + a.rect.w / 2, cy = a.rect.y + a.rect.h / 2;
    if (holes.some((h) => Math.hypot(h.mx - cx, h.my - cy) < TILE * 7)) continue; // already a way out nearby
    const d = Math.hypot(cx - r.x, cy - r.y);
    if (d < bd && d < TILE * 18) { bd = d; best = a; }
  }
  if (!best) return null;
  let tile = best.access[0], td = Infinity;
  for (const t of best.access) { const d = Math.hypot(center(t.x) - r.x, center(t.y) - r.y); if (d < td) { td = d; tile = t; } }
  return { app: best, tile };
}

/** Knock something off the counter far from teammates, so the awake human walks over to look instead of at them. */
function knockPlan(g, r) {
  const h = g.human;
  if (!AI_FEATURES.knock || !h.present || ['chase', 'aim', 'leaving'].includes(h.state) || (r.ai.cool || 0) > 0) return null;
  const mates = g.rats.filter((o) => o !== r && o.state === 'active');
  const ordered = g.command === 'distract';
  const needed = ordered || mates.some((o) => (o.carrying || o.working) && d2(o, h) < TILE * 8);
  if (!needed) return null;
  let best = null, bd = Infinity;
  for (const p of g.props) {
    if (p.state !== 'up') continue;
    if (g.rats.some((o) => o !== r && o.ai.goal && o.ai.goal.type === 'knock' && o.ai.goal.prop === p)) continue;
    const land = { x: p.land.x * TILE, y: p.land.y * TILE };
    if (d2(land, h) > TILE * 10.5) continue;                       // too far: he would not hear it
    if (mates.some((o) => d2(land, o) < TILE * 7)) continue;       // it would pull him toward the thieves
    const spot = { x: p.x * TILE, y: 3.2 * TILE };
    const d = d2(r, spot);
    if (d < bd && d < TILE * 16) { bd = d; best = p; }
  }
  return best;
}

function plan(g, r, danger) {
  const ai = r.ai;
  const leader = g.rats.find((o) => o.controller !== 'ai' && o.state !== 'dead');
  const underNow = tileAt(g.grid, toTile(r.x), toTile(r.y)) === UNDER;

  if (r.carrying) {
    const heavyAlone = FOOD[r.carrying].heavy && r.helper == null;
    if (danger && heavyAlone && (g.human.chaseId === r.id || g.cat?.chaseId === r.id)) {
      ai.goal = { type: 'drop' };
      return;
    }
    if (danger) {
      if (underNow) { ai.goal = { type: 'wait' }; return; }
      const ref = bestRefuge(g, r);
      if (ref && !ref.hole) {
        ai.goal = { type: 'cover', tile: ref.tile };
        ai.path = g.ratPath(r, ref.tile.x, ref.tile.y);
        return;
      }
      if (ref) {
        ai.goal = { type: 'deliver', hole: ref.hole };
        ai.path = g.ratPath(r, ref.hole.fx, ref.hole.fy);
        return;
      }
    }
    const hole = nearestHole(g, r);
    ai.goal = { type: 'deliver', hole };
    ai.path = g.ratPath(r, hole.fx, hole.fy);
    return;
  }

  if (g.command === 'hide') {
    const hole = nearestHole(g, r);
    ai.goal = { type: 'hide', hole };
    ai.path = g.ratPath(r, hole.fx, hole.fy);
    return;
  }
  if (danger) {
    // under the table nobody can see or reach you — stay put
    if (underNow) { ai.goal = { type: 'wait' }; return; }
    const ref = bestRefuge(g, r);
    const up = climbRefuge(g, r);
    // climbing is the last resort: a hole or the space under the table is the better escape when one is close
    const catOnMe = g.cat && g.cat.state === 'chase' && g.cat.chaseId === r.id;
    if (up && (!ref || d2(r, ref) > TILE * 9) && (!AI_FEATURES.climbStrict || catOnMe)) {
      ai.goal = { type: 'climb', p: up.p };
      ai.path = g.ratPath(r, up.tile.x, up.tile.y);
      return;
    }
    if (ref && ref.hole) {
      ai.goal = { type: 'hide', hole: ref.hole };
      ai.path = g.ratPath(r, ref.hole.fx, ref.hole.fy);
    } else if (ref) {
      ai.goal = { type: 'cover', tile: ref.tile };
      ai.path = g.ratPath(r, ref.tile.x, ref.tile.y);
    }
    return;
  }

  // help a teammate with a heavy item
  const needHelp = g.rats.find(
    (o) => o !== r && o.state === 'active' && o.carrying && FOOD[o.carrying].heavy && o.helper == null && d2(o, r) < TILE * 10,
  );
  if (needHelp) {
    ai.goal = { type: 'help', rat: needHelp };
    ai.path = g.ratPath(r, toTile(needHelp.x), toTile(needHelp.y));
    return;
  }
  // free a stuck teammate
  const stuck = g.rats.find((o) => o !== r && o.state === 'stuck' && d2(o, r) < TILE * 10);
  if (stuck) {
    ai.goal = { type: 'free', rat: stuck };
    ai.path = g.ratPath(r, toTile(stuck.x), toTile(stuck.y));
    return;
  }

  // distract him with a crash (ordered, or when a teammate is working under his nose)
  const kp = knockPlan(g, r);
  if (kp) {
    ai.goal = { type: 'knock', prop: kp };
    ai.path = g.ratPath(r, Math.max(1, Math.round(kp.x)), 3);
    return;
  }

  if (g.command === 'follow' && leader && leader !== r) {
    ai.goal = { type: 'follow', rat: leader };
    ai.path = d2(leader, r) > TILE * 2 ? g.ratPath(r, toTile(leader.x), toTile(leader.y)) : [];
    return;
  }

  const drop = g.drops.filter((d) => d2(d, r) < TILE * 14).sort((a, b) => d2(a, r) - d2(b, r))[0];
  if (drop) {
    ai.goal = { type: 'pick', drop };
    ai.path = g.ratPath(r, toTile(drop.x), toTile(drop.y));
    return;
  }

  const gp = gnawPlan(g, r);
  if (gp) {
    ai.goal = { type: 'gnaw', app: gp.app };
    ai.path = g.ratPath(r, gp.tile.x, gp.tile.y);
    return;
  }

  // pick the most attractive food source
  const h = g.human;
  let best = null, bestScore = -Infinity, bestTile = null;
  for (const a of g.appliances) {
    if (!a.items.length || !a.access.length) continue;
    const cx = a.rect.x + a.rect.w / 2, cy = a.rect.y + a.rect.h / 2;
    if (h.present && Math.hypot(h.x - cx, h.y - cy) < TILE * 6) continue;
    if (g.cat && g.cat.state !== 'nap' && Math.hypot(g.cat.x - cx, g.cat.y - cy) < TILE * 6) continue;
    // stand somewhere trap-free (levels put traps right next to the food)
    let tile = null, td = Infinity;
    for (const t of a.access) {
      let d = Math.hypot(center(t.x) - r.x, center(t.y) - r.y);
      if (g.traps.some((tr) => tr.armed && Math.hypot(tr.x - center(t.x), tr.y - center(t.y)) < 30)) d += TILE * 12;
      if (d < td) { td = d; tile = t; }
    }
    const value = FOOD[a.items[0]].value;
    let s = value / (td + TILE * 4);
    if (a.locked) s *= a.workers.length ? 3 : 0.35;
    // spread out: avoid sources other AI rats are already targeting
    if (g.rats.some((o) => o !== r && o.ai.goal && o.ai.goal.app === a && !a.locked)) s *= 0.5;
    s *= 0.85 + Math.random() * 0.3;
    if (s > bestScore) { bestScore = s; best = a; bestTile = tile; }
  }
  if (best) {
    ai.goal = { type: 'steal', app: best };
    ai.path = g.ratPath(r, bestTile.x, bestTile.y);
    return;
  }
  // nothing to do: go home
  const hole = g.holes[0];
  ai.goal = { type: 'idle' };
  ai.path = d2({ x: hole.mx, y: hole.my }, r) > TILE * 3 ? g.ratPath(r, hole.fx, hole.fy) : [];
}

function steer(inp, r, path, finalTarget) {
  while (path.length) {
    const n = path[0];
    const tx = center(n.x), ty = center(n.y);
    if (Math.hypot(tx - r.x, ty - r.y) < 7) path.shift();
    else {
      inp.mx = tx - r.x;
      inp.my = ty - r.y;
      return false;
    }
  }
  if (finalTarget) {
    const dx = finalTarget.x - r.x, dy = finalTarget.y - r.y;
    if (Math.hypot(dx, dy) > 4) {
      inp.mx = dx;
      inp.my = dy;
      return false;
    }
  }
  return true;
}

/** Swerve around armed traps that lie ahead of the rat's next step. */
function avoidTraps(g, r, inp) {
  const len = Math.hypot(inp.mx, inp.my);
  if (!len || r.state !== 'active') return inp;
  const fx = inp.mx / len, fy = inp.my / len; // intended direction
  let mx = fx, my = fy;
  for (const t of g.traps) {
    if (!t.armed) continue;
    const dx = t.x - r.x, dy = t.y - r.y;
    const d = Math.hypot(dx, dy);
    if (d > 40 || d < 0.01) continue;
    const ahead = (dx * fx + dy * fy) / d;
    if (ahead <= 0.1) continue; // behind or beside us — ignore
    // sideways vector pointing away from the trap
    let sx = -fy, sy = fx;
    if (sx * dx + sy * dy > 0) { sx = -sx; sy = -sy; }
    const k = ((40 - d) / 40) * ahead * 2.2;
    mx += sx * k - (dx / d) * k * 0.4;
    my += sy * k - (dy / d) * k * 0.4;
  }
  return { ...inp, mx, my };
}

export function aiInput(g, r, dt) {
  return avoidTraps(g, r, aiDecide(g, r, dt));
}

function aiDecide(g, r, dt) {
  const inp = blank();
  const ai = r.ai;
  if (r.state === 'dead' || r.state === 'tunnel') return inp;
  if (r.state === 'stuck') {
    inp.anyDirP = Math.random() < dt * 3;
    return inp;
  }
  if (r.helping != null) return inp;
  if ((ai.cool || 0) > 0) ai.cool -= dt;
  if (r.climb) return inp;                       // mid-climb
  if (r.lvl) return perch(g, r, inp, dt);       // up on a surface
  const danger = inDanger(g, r);

  if (r.state === 'hidden') {
    ai.hideT -= dt;
    const h = g.human;
    const hole = g.openHoles()[r.holeSel] || g.holes[0];
    const unsafe = g.command === 'hide' || (h.present && Math.hypot(h.x - hole.mx, h.y - hole.my) < TILE * 7) ||
      (g.cat && g.cat.state !== 'nap' && Math.hypot(g.cat.x - hole.mx, g.cat.y - hole.my) < TILE * 4);
    if (ai.hideT <= 0 && !unsafe) {
      inp.actP = true;
      ai.goal = null;
      ai.think = 0;
    }
    return inp;
  }

  ai.think -= dt;
  if (danger && ai.goal && !['hide', 'deliver', 'wait', 'drop', 'cover', 'climb'].includes(ai.goal.type)) ai.think = 0;
  if (r.carrying && ai.goal && ai.goal.type !== 'deliver' && ai.goal.type !== 'drop') ai.think = 0;
  if (ai.think <= 0 || !ai.goal) {
    ai.think = 0.35 + Math.random() * 0.2;
    plan(g, r, danger);
  }
  const goal = ai.goal;
  if (!goal) return inp;

  switch (goal.type) {
    case 'drop':
      inp.actP = true;
      ai.think = 0;
      break;
    case 'cover':
      steer(inp, r, ai.path, { x: center(goal.tile.x), y: center(goal.tile.y) });
      inp.sprint = danger;
      break;
    case 'deliver':
      steer(inp, r, ai.path, goal.hole && { x: goal.hole.mx, y: goal.hole.my });
      inp.sprint = danger;
      break;
    case 'hide': {
      if (!goal.hole?.open) { ai.think = 0; break; }
      const arrived = steer(inp, r, ai.path, { x: goal.hole.mx, y: goal.hole.my });
      if (danger) inp.sprint = true;
      if (arrived || Math.hypot(goal.hole.mx - r.x, goal.hole.my - r.y) < 20) {
        inp.dig = true;
        inp.digP = true;
        ai.hideT = 2.5;
      }
      break;
    }
    case 'help':
    case 'free': {
      const o = goal.rat;
      if (d2(o, r) < 30) {
        inp.actP = true;
        ai.think = 0;
      } else if (d2(o, r) < TILE * 1.5) {
        inp.mx = o.x - r.x;
        inp.my = o.y - r.y;
      } else steer(inp, r, ai.path, o);
      break;
    }
    case 'follow': {
      const o = goal.rat;
      if (d2(o, r) > TILE * 1.6) steer(inp, r, ai.path, null);
      break;
    }
    case 'pick': {
      if (!g.drops.includes(goal.drop)) { ai.think = 0; break; }
      if (d2(goal.drop, r) < 22) inp.actP = true;
      else steer(inp, r, ai.path, goal.drop);
      break;
    }
    case 'steal': {
      const a = goal.app;
      if (!a.items.length) { ai.think = 0; break; }
      const dx = Math.max(a.rect.x - r.x, 0, r.x - (a.rect.x + a.rect.w));
      const dy = Math.max(a.rect.y - r.y, 0, r.y - (a.rect.y + a.rect.h));
      if (Math.hypot(dx, dy) < 14) {
        inp.act = true;
        ai.think = Math.max(ai.think, 0.3); // stay focused while working
      } else {
        const cx = Math.min(Math.max(r.x, a.rect.x), a.rect.x + a.rect.w);
        const cy = Math.min(Math.max(r.y, a.rect.y), a.rect.y + a.rect.h);
        steer(inp, r, ai.path, ai.path.length ? null : { x: cx, y: cy });
      }
      break;
    }
    case 'climb': {
      if (d2(r, goal.p) < 22) { inp.climbP = true; ai.perchT = 0; ai.think = 0.8; }
      else steer(inp, r, ai.path, goal.p);
      inp.sprint = danger;
      break;
    }
    case 'gnaw': {
      const a = goal.app;
      if (a.gnawed || g.human.present || g.gnawsLeft <= 0) { ai.think = 0; break; }
      if (r.gnaw || rectGap(a, r) < RAT_RADIUS + 5) {
        inp.gnaw = true;                // hold G
        inp.gnawP = !r.gnaw;            // press it once to start
        ai.think = Math.max(ai.think, 0.3);
      } else {
        const cx = Math.min(Math.max(r.x, a.rect.x), a.rect.x + a.rect.w);
        const cy = Math.min(Math.max(r.y, a.rect.y), a.rect.y + a.rect.h);
        steer(inp, r, ai.path, ai.path.length ? null : { x: cx, y: cy });
      }
      break;
    }
    case 'knock': {
      const p = goal.prop;
      if (p.state !== 'up') { ai.cool = 12; ai.think = 0; break; }
      if (g.propNear(r) === p) { inp.actP = true; ai.cool = 12; ai.think = 0; }
      else steer(inp, r, ai.path, ai.path.length ? null : { x: p.x * TILE, y: 3.2 * TILE });
      break;
    }
    case 'idle':
      steer(inp, r, ai.path, null);
      break;
    default:
      break;
  }
  return inp;
}

export { holeTile };
