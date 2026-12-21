import { TILE, UNDER } from './constants';
import { FOOD } from './food';
import { tileAt, toTile } from './map';
import { INTERACT_RANGE, distToRect } from './engine';
import { SURFACES } from './map';

const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * What should this player do right now? Returns { icon, text, keys, tone } for the on-screen prompt.
 * `coop` changes the key names to the player's own keys.
 */
export function hintFor(g, r, slot = 'p1', coop = false) {
  if (!r) return null;
  const K = slot === 'p2'
    ? { act: 'Enter', dig: 'R-Shift', turn: '←/→', sprint: 'R-Ctrl', walk: '↑/↓', climb: ',', gnaw: ';' }
    : { act: 'E', dig: 'Q', turn: 'A/D', sprint: 'Shift', walk: 'WASD', climb: 'C', gnaw: 'G' };
  if (r.state === 'dead') return { icon: '💀', text: `Caught! Back at the nest in ${Math.ceil(Math.max(0, r.respawn))}s`, tone: 'bad' };
  if (r.state === 'hidden' || r.state === 'tunnel') return { icon: '🕳️', text: 'Safe in the tunnels', keys: [[K.turn, 'choose exit'], [K.act, 'pop out']] };
  if (r.state === 'stuck') return { icon: r.dizzy ? '💫' : '🍯', text: r.dizzy ? 'Dizzy! Shake it off' : 'Stuck in glue!', keys: [[coop && slot === 'p2' ? 'Arrows' : 'WASD', 'mash to break free']], tone: 'bad' };
  if (r.helping != null) return { icon: '🤝', text: 'Helping carry — your teammate leads', keys: [[K.act, 'let go']] };
  if (r.gnaw) return { icon: '🦷', text: `Gnawing ${r.gnaw.label}… ${Math.round(r.gnaw.progress * 100)}%`, keys: [[K.gnaw, 'keep holding, stay still']] };
  if (r.digging) return { icon: '⛏️', text: `Digging a tunnel… ${Math.round(r.digging.progress * 100)}%`, keys: [[K.dig, 'keep holding, stay still']] };

  if (r.climb) return { icon: '🧗', text: r.climb.up ? 'Climbing…' : 'Jumping down…' };
  const h = g.human;
  if (h.present && h.state === 'aim' && h.aim && h.aim.rid === r.id) return { icon: '🔫', text: 'The human is aiming at you — sidestep when the ring locks, or duck into a hole!', keys: [[K.sprint, 'sprint']], tone: 'bad' };
  if (h.present && h.state === 'chase' && h.chaseId === r.id) return { icon: '😱', text: 'The human sees you — RUN! Hide in a hole or under the table', keys: [[K.sprint, 'sprint']], tone: 'bad' };
  if (g.cat && g.cat.state === 'chase' && g.cat.chaseId === r.id) return { icon: '🐈', text: 'The cat is after you! Get under the table or into a hole', keys: [[K.sprint, 'sprint']], tone: 'bad' };

  if (r.carrying) {
    const f = FOOD[r.carrying];
    if (f.heavy && r.helper == null && g.rats.length > 1)
      return { icon: f.emoji, text: `${f.name} is heavy — a teammate can help carry it`, keys: [[K.act, 'drop']], goal: true };
    return { icon: f.emoji, text: `Bring the ${f.name} to a hole 🕳️`, keys: [[K.act, 'drop']], goal: true };
  }

  const stuckMate = g.rats.find((o) => o !== r && o.state === 'stuck' && d2(o, r) < 40);
  if (stuckMate) return { icon: '🆘', text: `${stuckMate.name} is stuck`, keys: [[K.act, 'free them']] };
  const drop = g.drops.find((d) => d2(d, r) < 30);
  if (drop) return { icon: FOOD[drop.key].emoji, text: `Dropped ${FOOD[drop.key].name}`, keys: [[K.act, 'pick up']] };
  const carrier = g.rats.find((o) => o !== r && o.state === 'active' && o.carrying && FOOD[o.carrying].heavy && o.helper == null && d2(o, r) < 40);
  if (carrier) return { icon: '🤝', text: `${carrier.name} needs help`, keys: [[K.act, 'help carry']] };

  if (r.lvl && h.present && (h.state === 'chase' || h.state === 'search')) return { icon: '👀', text: `Roger can see you up on the ${SURFACES[r.lvl].label} — stay in the middle, or jump down`, keys: [[K.climb, 'jump down']], tone: 'bad' };
  const ct = g.climbTarget ? g.climbTarget(r) : null;
  if (ct && ct.spot) return { icon: ct.spot.icon, text: `Climb ${ct.label} up to the counter`, keys: [[K.climb, 'climb up']] };
  const gt = g.findGnawTarget ? g.findGnawTarget(r) : null;
  const prop = g.propNear ? g.propNear(r) : null;
  if (prop) return { icon: prop.icon, text: `Knock over the ${prop.label} — the crash is loud`, keys: [[K.act, 'knock it off']] };

  let app = null, best = INTERACT_RANGE + 6;
  for (const a of g.appliances) {
    if (!a.pool) continue;
    const d = distToRect(r, a.rect);
    if (d < best) { best = d; app = a; }
  }
  if (app) {
    if (!app.items.length) return { icon: '🚫', text: `The ${app.name} is empty — try somewhere else` };
    const f = FOOD[app.items[0]];
    if (app.locked) {
      return { icon: '🔒', text: `${app.name} is child-locked${app.lockProgress > 0 ? ` — ${Math.round(app.lockProgress * 100)}%` : ''}`, keys: [[K.act, g.rats.length > 1 ? 'break it (2 rats = fast)' : 'break it (slow alone)']] };
    }
    if (r.working === app.id) return { icon: f.emoji, text: `Grabbing the ${f.name}… ${Math.round(app.progress * 100)}%`, goal: true };
    return { icon: f.emoji, text: `${app.name}: ${f.name}${f.heavy ? ' (heavy)' : ''}`, keys: [[K.act, 'grab it'], ...(ct ? [[K.climb, 'climb up']] : []), ...(gt && gt.type === 'obj' ? [[K.gnaw, 'hold: gnaw a hideout']] : [])] };
  }
  if (r.lvl) return { icon: '🧗', text: `Up on the ${SURFACES[r.lvl].label} — nothing can chase you here but Roger`, keys: [[K.climb, 'jump down'], [K.act, 'knock / grab']] };
  if (ct) return { icon: '🧗', text: 'Climb up the table leg', keys: [[K.climb, 'climb up']] };
  if (gt) return { icon: '🦷', text: gt.type === 'obj' ? `Gnaw into ${gt.label} — a hideout joined to the tunnels` : 'Gnaw through the baseboard — a new tunnel', keys: [[K.gnaw, 'hold to gnaw']] };
  if (g.holeNear(r, 26)) return { icon: '🕳️', text: 'A tunnel entrance', keys: [[K.dig, 'hide underground']] };
  if (tileAt(g.grid, toTile(r.x), toTile(r.y)) === UNDER) return { icon: '🪑', text: 'Hidden under the table — nobody can see you here' };
  if (g.digsLeft > 0 && !r.moving) {
    const t = g.findDigTarget(r);
    if (t && t.type === 'wall') return { icon: '⛏️', text: 'Dig a shortcut tunnel to the nest', keys: [[`hold ${K.dig}`, 'dig']] };
  }
  if (h.present) return { icon: '💡', text: 'Lights on! Stay out of the human’s light cone', keys: [[K.sprint, 'sprint']], tone: 'warn' };
  const look = slot === 'p2' ? [K.turn, 'turn'] : ['Mouse', 'look'];
  return { idle: true, icon: '👃', text: 'Sniff out food — fridge, cupboards, table, fruit & veg', keys: [[K.walk, 'walk'], look, [K.sprint, 'sprint']] };
}

/** Angle (radians, 0 = straight ahead, + = right) from the camera to the nearest open hole. */
export function compassTo(g, r, yaw) {
  if (!r || !r.carrying || r.state !== 'active') return null;
  let best = null, bd = Infinity;
  for (const h of g.openHoles()) {
    if (h.type === 'gnaw') continue; // hideouts take no deliveries
    const d = Math.hypot(h.mx - r.x, h.my - r.y);
    if (d < bd) { bd = d; best = h; }
  }
  if (!best) return null;
  let a = Math.atan2(best.my - r.y, best.mx - r.x) - yaw;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return { angle: a, dist: Math.round(bd / TILE) };
}

/** How strongly the human / cat has noticed this rat: { level 0..1, by: 'human'|'cat', chase } or null. */
export function awarenessOf(g, r) {
  if (!r || (r.state !== 'active' && r.state !== 'stuck')) return null;
  let best = null;
  const h = g.human;
  if (h.present) {
    if ((h.state === 'chase' || h.state === 'aim') && h.chaseId === r.id) best = { level: 1, by: 'human', chase: true };
    else if (h.alertId === r.id && h.alert > 0.02) best = { level: h.alert, by: 'human' };
  }
  const c = g.cat;
  if (c && c.state !== 'nap') {
    if (c.state === 'chase' && c.chaseId === r.id) {
      if (!best || !best.chase) best = { level: 1, by: 'cat', chase: true };
    } else if (c.alertId === r.id && c.alert > 0.02 && (!best || c.alert > best.level)) best = { level: c.alert, by: 'cat' };
  }
  return best;
}
