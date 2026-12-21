import {
  TILE, COLS, ROWS, FLOOR, WALL, SOLID, UNDER, RAT_RADIUS, RAT_SPEED, HUMAN_RADIUS, CAT_RADIUS,
  NEST_TILE, DOOR_TILE, MODES, RAT_LOOKS, ONLINE_MUL,
} from './constants';
import { LEVELS, awakeWindows } from './levels';
import { FOOD } from './food';
import { APPLIANCE_DEFS, PROP_DEFS, HUMAN_POIS, SEARCH_SPOTS, GNAW, SURFACES, CLIMB_SPOTS, SENSOR_SPOTS, buildGrid, tileAt, toTile, center } from './map';
import { findPath } from './pathfinding';
import { aiInput } from './ai';
import { ROGER } from './story';

const ENABLE_CLIMB = true;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const turnTowards = (cur, target, maxStep) => {
  const d = angleDiff(target, cur);
  return cur + Math.max(-maxStep, Math.min(maxStep, d));
};
export const distToRect = (p, r) => {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
};

export const INTERACT_RANGE = 22;
// Grabbing food is quick: seconds = appliance.time * STEAL_SPEED (fridge ≈ 0.9s, fruit ≈ 0.3s)
const STEAL_SPEED = 0.4;

export class Game {
  /**
   * Online squads: `squad` = how many rats, `controllers[i]` = 'p1' (host) | 'n1'.. (remote players) | 'ai',
   * `names[i]` = player name shown over the rat. `localSlot` = which controller this screen plays.
   */
  constructor({ levelNum, mode, onEvent, squad, controllers, names }) {
    const level = LEVELS[levelNum - 1];
    this.level = level;
    this.mode = mode;
    this.onEvent = onEvent || (() => {});
    this.grid = buildGrid();
    this.time = 0;
    this.duration = level.duration;
    this.squad = mode === 'online' ? Math.max(2, Math.min(4, squad || 3)) : MODES[mode].rats;
    this.localSlot = 'p1';
    const mul = mode === 'online' ? ONLINE_MUL[this.squad] : MODES[mode].targetMul;
    this.target = Math.round((level.target * mul) / 5) * 5;
    this.windows = awakeWindows(level);
    this.extraWake = 0;
    this.awake = false;
    this.warned = new Set();
    this.score = 0;
    this.stolen = 0;
    this.caught = 0;
    this.lives = mode === 'solo' ? 3 : 5;
    this.digsLeft = level.digs;
    this.gnawsLeft = 3; // hideouts a rat can chew into wood and plastic per night
    this.suspicion = 0;
    this.light = 0;
    this.texts = [];
    this.drops = [];
    this.props = PROP_DEFS.map((d) => ({ ...d, state: 'up', t: 0 })); // knockable objects: up -> fall -> down
    this.dripT = 3;
    this.over = null;
    this.command = 'steal';
    this.nextId = 1;

    this.appliances = APPLIANCE_DEFS.map((d) => {
      const a = {
        ...d,
        rect: { x: d.x * TILE, y: d.y * TILE, w: d.w * TILE, h: d.h * TILE },
        items: d.pool ? this.genStock(d) : [],
        progress: 0,
        locked: false,
        lockProgress: 0,
        workers: [],
        open: 0,
      };
      a.access = this.accessTiles(a);
      return a;
    });
    shuffle(this.appliances.filter((a) => a.lockable))
      .slice(0, level.locked)
      .forEach((a) => (a.locked = true));

    this.holes = [this.makeWallHole(NEST_TILE.x, NEST_TILE.y, NEST_TILE.x + 1, NEST_TILE.y, 'nest')];
    this.traps = [];
    this.placeInitialTraps();
    this.sensors = shuffle(SENSOR_SPOTS)
      .slice(0, level.sensors)
      .map((s) => ({ x: s.x * TILE, y: s.y * TILE, r: s.r * TILE, on: 0 }));

    const n = this.squad;
    this.rats = [];
    for (let i = 0; i < n; i++) {
      const controller = controllers?.[i] || (i === 0 ? 'p1' : 'ai');
      const rat = this.makeRat(i, controller);
      if (names?.[i]) rat.pname = names[i];
      this.rats.push(rat);
    }

    this.human = {
      present: false, state: 'away', x: center(DOOR_TILE.x) + TILE / 2, y: center(ROWS - 2),
      dir: -Math.PI / 2, path: [], wait: 0, chaseId: null, lostT: 0, lastSeen: null, trapT: 0,
      plugHole: null, plugT: 0, stomp: 0, anim: 0, replan: 0, lastPoi: -1, say: null, sayT: 0,
      alert: 0, alertId: null, alertPos: null, alertSaid: false, searchPos: null,
      // pellet gun (from night 3): aim = { rid, t, time, px, py, lock } while lining up a shot
      aim: null, gunCd: 0,
      // searching: queue of spots to check, the spot being walked to / looked at, and when each spot was last visited
      search: null, cur: null, look: null, visits: {}, treeT: 0, treeSaid: false, resume: null,
    };
    this.hasGun = level.n >= 3;
    this.shots = []; // recent pellet tracers for the renderer: { x0, y0, x1, y1, t, hit }
    this.cat = level.cat
      ? { x: center(30), y: center(8), dir: Math.PI, state: 'wander', path: [], wait: 1, chaseId: null, chaseT: 0, napT: 0, replan: 0, anim: 0 }
      : null;

    this.vacuum = level.vacuum
      ? { x: center(30), y: center(18), dir: Math.PI, path: [], wait: 2, target: null, anim: 0, bumpT: 0 }
      : null;
  }

  // ---------- setup helpers ----------
  genStock(d) {
    const light = d.pool.filter((k) => !FOOD[k].heavy);
    const out = [];
    const count = Math.round(d.stock * (this.level.stockMul || 1));
    for (let i = 0; i < count; i++) {
      let k = pick(d.pool);
      if (FOOD[k].heavy && (Math.random() > this.level.heavy || out.some((x) => FOOD[x].heavy))) k = pick(light);
      out.push(k);
    }
    return out;
  }

  accessTiles(a) {
    if (!a.pool) return [];
    if (a.kind === 'table') {
      const out = [];
      for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) out.push({ x, y });
      return out;
    }
    const out = [];
    for (let y = a.y - 1; y <= a.y + a.h; y++)
      for (let x = a.x - 1; x <= a.x + a.w; x++) {
        const inside = x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h;
        const corner = (x === a.x - 1 || x === a.x + a.w) && (y === a.y - 1 || y === a.y + a.h);
        if (!inside && !corner && this.ratWalk(x, y)) out.push({ x, y });
      }
    return out;
  }

  makeWallHole(tx, ty, fx, fy, type = 'wall') {
    const wx = center(tx), wy = center(ty), flx = center(fx), fly = center(fy);
    return {
      id: type === 'nest' ? 'nest' : `h${this.nextId++}`, type, tx, ty, fx, fy,
      mx: wx + (flx - wx) * 0.55, my: wy + (fly - wy) * 0.55, open: true,
    };
  }

  placeInitialTraps() {
    const cands = [];
    for (const a of this.appliances) if (a.pool && a.kind !== 'table') cands.push(...a.access);
    for (let i = 0; i < 30; i++) cands.push({ x: 3 + ((Math.random() * 34) | 0), y: 4 + ((Math.random() * 16) | 0) });
    const ok = shuffle(cands).filter(
      (t) => tileAt(this.grid, t.x, t.y) === FLOOR && Math.hypot(t.x - NEST_TILE.x, t.y - NEST_TILE.y) > 5,
    );
    const types = [...Array(this.level.snap).fill('snap'), ...Array(this.level.glue).fill('glue')];
    for (const type of types) {
      const t = ok.find((c) => !this.traps.some((tr) => Math.hypot(tr.x - center(c.x), tr.y - center(c.y)) < TILE * 2.5));
      if (!t) break;
      this.addTrap(type, center(t.x) + rand(-6, 6), center(t.y) + rand(-6, 6));
    }
  }

  addTrap(type, x, y) {
    this.traps.push({ id: this.nextId++, type, x, y, armed: true, t: 0 });
  }

  makeRat(i, controller) {
    const look = RAT_LOOKS[i];
    return {
      id: i, ...look, controller,
      x: center(1) + 4, y: center(NEST_TILE.y + (i === 0 ? 0 : i === 1 ? -1 : 1)),
      dir: 0, state: 'active', carrying: null, helping: null, helper: null, stuck: 0, respawn: 0,
      invuln: 1.5, lvl: null, elev: 0, climb: null, gnaw: null, autoSteal: null, stamina: 1, sprinting: false, dizzy: false, working: null, digging: null, moving: false, anim: 0, holeSel: 0, tunnelT: 0, exitHole: null,
      ai: { think: 0, goal: null, path: [], hideT: 0 },
    };
  }

  // ---------- grid / movement ----------
  ratWalk = (x, y) => {
    const t = tileAt(this.grid, x, y);
    return t === FLOOR || t === UNDER;
  };
  floorWalk = (x, y) => tileAt(this.grid, x, y) === FLOOR;

  blocked(kind, tx, ty) {
    return kind === 'rat' ? !this.ratWalk(tx, ty) : !this.floorWalk(tx, ty);
  }

  collides(x, y, r, kind) {
    const x0 = toTile(x - r), x1 = toTile(x + r - 0.01), y0 = toTile(y - r), y1 = toTile(y + r - 0.01);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.blocked(kind, tx, ty)) return true;
    return false;
  }

  moveEntity(e, dx, dy, r, kind) {
    let moved = false;
    // try the full step, then smaller ones so entities slide right up against obstacles
    for (let s = dx; Math.abs(s) > 0.2; s /= 2) {
      if (!this.collides(e.x + s, e.y, r, kind)) { e.x += s; moved = true; break; }
    }
    for (let s = dy; Math.abs(s) > 0.2; s /= 2) {
      if (!this.collides(e.x, e.y + s, r, kind)) { e.y += s; moved = true; break; }
    }
    return moved;
  }

  los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.ceil(d / 8);
    for (let i = 1; i < steps; i++) {
      const t = tileAt(this.grid, toTile(x0 + ((x1 - x0) * i) / steps), toTile(y0 + ((y1 - y0) * i) / steps));
      if (t === WALL || t === SOLID) return false;
    }
    return true;
  }

  followPath(e, speed, dt, radius, kind) {
    if (!e.path.length) return true;
    const n = e.path[0];
    const tx = center(n.x), ty = center(n.y);
    const dx = tx - e.x, dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      e.path.shift();
      return !e.path.length;
    }
    const step = Math.min(d, speed * dt);
    e.dir = turnTowards(e.dir, Math.atan2(dy, dx), dt * 9);
    if (!this.moveEntity(e, (dx / d) * step, (dy / d) * step, radius, kind)) {
      // nudge to tile centre if wedged on a corner
      e.x += Math.sign(dx) * Math.min(1, Math.abs(dx));
      e.y += Math.sign(dy) * Math.min(1, Math.abs(dy));
    }
    e.anim += dt * speed * 0.08;
    return false;
  }

  ratPath(r, tx, ty) {
    const traps = this.traps.filter((t) => t.armed);
    const h = this.human;
    const cost = (x, y) => {
      let c = 0;
      // traps fire within ~13px, so keep a wide berth: heavy cost on top of it, lighter next to it
      for (const t of traps) {
        const d = Math.hypot(center(x) - t.x, center(y) - t.y);
        if (d < 22) c += 80;
        else if (d < 38) c += 18;
      }
      if (h.present && Math.hypot(center(x) - h.x, center(y) - h.y) < TILE * 3) c += 8;
      if (this.cat && Math.hypot(center(x) - this.cat.x, center(y) - this.cat.y) < TILE * 2.5) c += 6;
      return c;
    };
    return findPath(toTile(r.x), toTile(r.y), tx, ty, this.ratWalk, { diagonal: true, cost }) || [];
  }

  // ---------- messaging ----------
  toast(text, secs = 3) {
    this.onEvent({ type: 'toast', text, secs });
  }
  sfx(name) {
    this.onEvent({ type: 'sfx', name });
  }
  float(x, y, text, color = '#fff') {
    this.texts.push({ id: this.nextId++, x, y, text, color, t: 1.6 });
  }

  // ---------- public controls ----------
  /** Online: give a rat to a remote player (slot 'n1'...) or hand it back to the AI. */
  setSeat(i, controller, name) {
    const r = this.rats[i];
    if (!r) return;
    r.controller = controller;
    r.pname = controller === 'ai' ? undefined : name;
    if (controller === 'ai') r.ai = { think: 0, goal: null, path: [], hideT: 0 };
    r.autoSteal = null;
  }

  setCommand(cmd) {
    if (this.mode !== 'online' || this.command === cmd) return;
    this.command = cmd;
    const label = { steal: '🧀 Steal food!', follow: '🐾 Follow me!', hide: '🕳️ Hide in the holes!', distract: '🔔 Distract the human!' }[cmd];
    this.toast(`Order: ${label}`, 2);
    this.rats.forEach((r) => (r.ai.think = 0));
  }

  // ---------- main loop ----------
  update(dt, input) {
    if (this.over) return;
    dt = Math.min(dt, 0.05);
    if (this.supply == null) { // total food stocked tonight: star thresholds depend on it
      this.supply = 0;
      for (const a of this.appliances) for (const k of a.items || []) this.supply += FOOD[k].value;
    }
    this.time += dt;
    if (input.cmd) this.setCommand(input.cmd);

    this.updateSchedule(dt);
    for (const a of this.appliances) a.workers = [];
    for (const r of this.rats) {
      const inp = r.controller === 'ai' ? aiInput(this, r, dt) : input[r.controller];
      this.updateRat(r, dt, inp || {});
    }
    this.updateAppliances(dt);
    this.updateProps(dt);
    this.updateHuman(dt);
    this.updateCat(dt);
    this.updateVacuum(dt);
    this.updateSensors(dt);
    this.updateTraps(dt);
    this.checkDeliveries();

    const lightTarget = this.human.present ? 1 : 0;
    this.light += Math.sign(lightTarget - this.light) * Math.min(Math.abs(lightTarget - this.light), dt * 2.5);
    for (const t of this.texts) { t.t -= dt; t.y -= dt * 22; }
    this.texts = this.texts.filter((t) => t.t > 0);
    for (const s of this.shots) s.t += dt;
    this.shots = this.shots.filter((s) => s.t < 0.6);
    if (this.human.sayT > 0) this.human.sayT -= dt;

    if (this.time >= this.duration) this.end(this.score >= this.target, this.score >= this.target ? 'Time is up — the nest is stocked!' : 'Time is up — not enough food...');
    else if (!this.appliances.some((a) => a.items.length) && !this.drops.length && !this.rats.some((r) => r.carrying))
      this.end(this.score >= this.target, 'The kitchen has been picked clean!');
  }

  end(won, reason) {
    if (this.over) return;
    const t = this.target;
    // 2★/3★ stay reachable on late nights: capped by what the kitchen actually holds
    const three = Math.min(t * 1.8, Math.max(t * 1.2, (this.supply || 0) * 0.75));
    const two = Math.min(t * 1.4, (t + three) / 2);
    const stars = won ? (this.score >= three ? 3 : this.score >= two ? 2 : 1) : 0;
    this.over = { won, reason, score: this.score, target: t, stars, stolen: this.stolen, caught: this.caught };
    this.sfx(won ? 'win' : 'lose');
    this.onEvent({ type: 'over', result: this.over });
  }

  // ---------- day / night ----------
  phaseInfo() {
    const t = this.time;
    if (this.awake) {
      const w = this.windows.find(([a, b]) => t >= a && t < b);
      const left = Math.max(w ? w[1] - t : 0, this.extraWake);
      return { awake: true, left };
    }
    const next = this.windows.find(([a]) => a > t);
    return { awake: false, left: next ? next[0] - t : this.duration - t };
  }

  updateSchedule(dt) {
    const t = this.time;
    if (this.extraWake > 0) this.extraWake -= dt;
    const inWindow = this.windows.some(([a, b]) => t >= a && t < b);
    this.awake = inWindow || this.extraWake > 0;
    if (!this.awake) this.suspicion = Math.max(0, this.suspicion - 2.5 * dt);

    const next = this.windows.find(([a]) => a > t);
    if (next && next[0] - t < 4 && !this.warned.has(next[0])) {
      this.warned.add(next[0]);
      this.toast('👣 Footsteps... the human is about to wake up!', 3);
      this.sfx('footsteps');
    }
    if (this.awake && !this.human.present) this.humanEnter();
    if (!this.awake && this.human.present && this.human.state !== 'leaving') this.humanLeave();
  }

  /** The nearest standing prop this rat can reach from the floor in front of its counter. */
  propNear(r) {
    let best = null, bd = Infinity;
    for (const p of this.props) {
      if (p.state !== 'up') continue;
      const a = this.appliances.find((q) => q.id === p.on);
      if (!a || distToRect(r, a.rect) > INTERACT_RANGE + 4) continue;
      const d = Math.abs(r.x - p.x * TILE);
      if (d < TILE * 2.4 && d < bd) { bd = d; best = p; }
    }
    return best;
  }

  knock(p) {
    p.state = 'fall';
    p.t = 0;
    this.sfx('scratch');
  }

  updateProps(dt) {
    for (const p of this.props) {
      if (p.state !== 'fall') continue;
      p.t += dt;
      if (p.t >= 0.5) {
        p.state = 'down';
        const x = p.land.x * TILE, y = p.land.y * TILE;
        this.sfx('crash');
        this.float(x, y - 14, 'CRASH!', '#ffb84d');
        this.noise(x, y, p.noise);
      }
    }
    // the tap in the sink: a drip now and then, so the kitchen sounds alive
    this.dripT -= dt;
    if (this.dripT <= 0) { this.dripT = 3.5 + Math.random() * 4; this.sfx('drip'); }
  }

  noise(x, y, amount) {
    const h = this.human;
    if (!h.present) {
      this.suspicion += amount;
      if (this.suspicion >= 100) {
        this.suspicion = 25;
        this.extraWake = 10 + this.level.n;
        this.toast('😠 "Who’s there?!" — the noise woke the human up!', 3);
      }
    } else if (h.state === 'search' && amount > 2) {
      this.searchInsert(x, y);
    } else if (h.state !== 'chase' && h.state !== 'aim' && h.state !== 'leaving' && Math.hypot(h.x - x, h.y - y) < TILE * 11 && amount > 2) {
      this.humanInvestigate(x, y);
    }
  }

  // ---------- rats ----------
  ratById(id) {
    return this.rats.find((r) => r.id === id);
  }

  unlink(r) {
    if (r.helping != null) {
      const c = this.ratById(r.helping);
      if (c) c.helper = null;
      r.helping = null;
    }
    if (r.helper != null) {
      const h = this.ratById(r.helper);
      if (h) h.helping = null;
      r.helper = null;
    }
  }

  openHoles() {
    return this.holes.filter((h) => h.open);
  }

  holeNear(p, range = 22) {
    return this.openHoles().find((h) => Math.hypot(h.mx - p.x, h.my - p.y) < range);
  }

  enterHole(r, hole) {
    this.unlink(r);
    r.state = 'hidden';
    r.digging = null;
    const holes = this.openHoles();
    r.holeSel = Math.max(0, holes.indexOf(hole));
    r.x = hole.mx;
    r.y = hole.my;
    this.sfx('tunnel');
    if (r.controller !== 'ai' && holes.length > 1) this.toast('In the tunnels 🕳️ — ←/→ pick an exit, E or Q to pop out', 3);
  }

  exitHole(r) {
    const holes = this.openHoles();
    const hole = holes[((r.holeSel % holes.length) + holes.length) % holes.length] || this.holes[0];
    r.state = 'tunnel';
    r.tunnelT = 0.45;
    r.exitHole = hole.id;
  }

  updateRat(r, dt, inp) {
    r.invuln = Math.max(0, r.invuln - dt);
    r.working = null;
    r.moving = false;
    if (r.state !== 'active') r.gnaw = null;
    if (!r.climb) r.elev += ((r.lvl ? SURFACES[r.lvl].h : 0) - r.elev) * Math.min(1, dt * 12);

    if (r.state === 'dead') {
      r.respawn -= dt;
      if (r.respawn <= 0 && this.lives > 0) {
        const nest = this.holes[0];
        r.state = 'active';
        r.x = nest.mx + 10;
        r.y = nest.my;
        r.invuln = 2.5;
      }
      return;
    }
    if (r.state === 'tunnel') {
      r.tunnelT -= dt;
      if (r.tunnelT <= 0) {
        const h = this.holes.find((x) => x.id === r.exitHole && x.open) || this.holes[0];
        r.state = 'active';
        r.x = h.mx;
        r.y = h.my;
        r.invuln = 0.6;
        // step out of the wall
        if (h.type !== 'floor') {
          r.x = h.mx + Math.sign(center(h.fx) - center(h.tx)) * 8;
          r.y = h.my + Math.sign(center(h.fy) - center(h.ty)) * 8;
        }
      }
      return;
    }
    if (r.state === 'hidden') {
      const holes = this.openHoles();
      if (inp.nav) r.holeSel = (((r.holeSel + inp.nav) % holes.length) + holes.length) % holes.length;
      const sel = holes[r.holeSel] || this.holes[0];
      r.x = sel.mx;
      r.y = sel.my;
      if (inp.actP || inp.digP) this.exitHole(r);
      return;
    }
    if (r.state === 'stuck') {
      r.stuck -= dt + (inp.anyDirP ? 0.25 : 0);
      if (r.stuck <= 0) {
        r.state = 'active';
        r.dizzy = false;
        r.invuln = 0.8;
      }
      return;
    }
    if (r.helping != null) {
      const c = this.ratById(r.helping);
      if (!c || c.state !== 'active' || !c.carrying || !FOOD[c.carrying].heavy || inp.actP) {
        this.unlink(r);
        return;
      }
      const tx = c.x - Math.cos(c.dir) * 17, ty = c.y - Math.sin(c.dir) * 17;
      const k = Math.min(1, dt * 12);
      if (!this.collides(tx, ty, 6, 'rat')) {
        r.x += (tx - r.x) * k;
        r.y += (ty - r.y) * k;
      } else {
        r.x += (c.x - r.x) * k * 0.5;
        r.y += (c.y - r.y) * k * 0.5;
      }
      r.dir = c.dir;
      r.anim = c.anim;
      r.moving = c.moving;
      return;
    }

    if (r.climb) { this.updateClimb(r, dt); return; }

    // movement
    let mx = inp.mx || 0, my = inp.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 0) {
      mx /= len;
      my /= len;
      const heavy = r.carrying && FOOD[r.carrying].heavy;
      // Shift = sprint while stamina lasts
      r.sprinting = !!inp.sprint && r.stamina > 0.05;
      const boost = r.sprinting ? 1.45 : 1;
      const sp = boost * RAT_SPEED * (r.carrying ? (heavy ? (r.helper != null ? 0.85 : 0.42) : 0.88) : 1);
      r.dir = turnTowards(r.dir, Math.atan2(my, mx), dt * 14);
      if (r.lvl) this.moveTop(r, mx * sp * dt, my * sp * dt);
      else this.moveEntity(r, mx * sp * dt, my * sp * dt, RAT_RADIUS, 'rat');
      r.anim += dt * sp * 0.08;
      r.moving = true;
    }

    if (r.sprinting && r.moving) r.stamina = Math.max(0, r.stamina - dt * 0.4);
    else { r.sprinting = false; r.stamina = Math.min(1, r.stamina + dt * (r.moving ? 0.12 : 0.25)); }

    // C: climb up (table leg, towel, cord, open drawers) or jump back down
    if (inp.climbP) {
      if (r.lvl) this.dropDown(r);
      else {
        const t = this.climbTarget(r);
        if (t) this.startClimb(r, t);
        else this.float(r.x, r.y - 20, 'Nothing to climb here', '#cde');
      }
    }

    // interact (tap)
    let handled = false;
    if (inp.actP) {
      const stuckMate = this.rats.find((o) => o !== r && o.state === 'stuck' && dist(o, r) < 36);
      if (stuckMate) {
        stuckMate.stuck = 0;
        stuckMate.state = 'active';
        stuckMate.invuln = 1;
        this.float(stuckMate.x, stuckMate.y - 20, 'Freed!', '#9ef');
        this.sfx('help');
        handled = true;
      } else if (!r.carrying) {
        const drop = this.drops.find((d) => dist(d, r) < 26);
        const carrier = this.rats.find(
          (o) => o !== r && o.state === 'active' && o.carrying && FOOD[o.carrying].heavy && o.helper == null && dist(o, r) < 38,
        );
        if (drop) {
          r.carrying = drop.key;
          this.drops = this.drops.filter((d) => d !== drop);
          this.sfx('pickup');
          handled = true;
        } else if (carrier) {
          r.helping = carrier.id;
          carrier.helper = r.id;
          this.float(r.x, r.y - 20, 'Teamwork!', '#ffd34d');
          this.sfx('help');
          handled = true;
        }
      } else if (!r.lvl && !this.holeNear(r, 28)) {
        this.unlink(r);
        this.drops.push({ id: this.nextId++, key: r.carrying, x: r.x, y: r.y, h: 0.45 });
        r.carrying = null;
        handled = true;
      }
    }

    // knock something off a counter
    if (inp.actP && !handled && !r.carrying) {
      const p = this.propNear(r);
      if (p) { this.knock(p); handled = true; }
    }

    // steal: one tap of E starts grabbing; it finishes by itself while you stay close
    if (r.carrying) r.autoSteal = null;
    if (!handled && !r.carrying && (inp.act || inp.actP || r.autoSteal)) {
      let best = null, bd = INTERACT_RANGE;
      for (const a of this.appliances) {
        if (!a.items.length) continue;
        const d = distToRect(r, a.rect);
        if (d <= bd) { best = a; bd = d; }
      }
      if (inp.actP && best) r.autoSteal = best.id;
      if (r.autoSteal && (!best || best.id !== r.autoSteal)) r.autoSteal = null; // walked away / emptied
      if (best && (inp.act || r.autoSteal)) {
        r.working = best.id;
        best.workers.push(r);
      }
    }

    // dig / tunnels (not from up on the counter)
    if (inp.dig && !r.lvl) {
      if (!r.digging && inp.digP) {
        const hole = this.holeNear(r, 24);
        if (hole && !r.carrying) {
          this.enterHole(r, hole);
          return;
        }
        if (!hole) {
          if (this.digsLeft <= 0) this.float(r.x, r.y - 20, 'No digs left!', '#f88');
          else {
            const t = this.findDigTarget(r);
            if (t) { r.digging = { ...t, progress: 0 }; this.sfx('dig'); }
            else this.float(r.x, r.y - 20, "Can't dig here", '#f88');
          }
        }
      } else if (r.digging) {
        if (r.moving) r.digging = null;
        else {
          r.digging.progress += dt / r.digging.time;
          this.noise(r.x, r.y, dt * 3);
          if (Math.random() < dt * 4) this.sfx('dig');
          if (r.digging.progress >= 1) this.finishDig(r);
        }
      }
    } else r.digging = null;

    // gnaw (hold G): chew into wood or plastic for a hideout, or through the baseboard for a new tunnel
    if (inp.gnaw && !r.lvl) {
      if (!r.gnaw && inp.gnawP && !r.digging) {
        const t = this.findGnawTarget(r);
        if (!t) this.float(r.x, r.y - 20, 'Nothing to gnaw here', '#f88');
        else if (t.type === 'obj' && this.gnawsLeft <= 0) this.float(r.x, r.y - 20, 'Teeth too sore!', '#f88');
        else if (t.type === 'wall' && this.digsLeft <= 0) this.float(r.x, r.y - 20, 'No digs left!', '#f88');
        else { r.gnaw = { ...t, progress: 0 }; this.sfx('gnaw'); }
      } else if (r.gnaw) {
        if (r.moving) r.gnaw = null;
        else {
          r.gnaw.progress += dt / r.gnaw.time;
          this.noise(r.x, r.y, dt * 4.5);
          if (Math.random() < dt * 9) this.sfx('gnaw');
          if (r.gnaw.progress >= 1) this.finishGnaw(r);
        }
      }
    } else r.gnaw = null;
  }

  /** Something wooden or plastic in reach, or a baseboard (costs a dig). */
  findGnawTarget(r) {
    if (r.lvl || r.state !== 'active') return null;
    for (const a of this.appliances) {
      const G = GNAW[a.kind];
      if (!G || a.gnawed) continue;
      if (distToRect(r, a.rect) <= RAT_RADIUS + 7) return { type: 'obj', app: a, mat: G.mat, label: G.label, time: G.time };
    }
    const w = this.findDigTarget(r);
    if (w && w.type === 'wall') return { ...w, mat: 'wood', label: 'the baseboard', time: 3.0 };
    return null;
  }

  finishGnaw(r) {
    const g = r.gnaw;
    r.gnaw = null;
    if (g.type === 'wall') {
      this.digsLeft--;
      const hole = this.makeWallHole(g.tx, g.ty, g.fx, g.fy, 'wall');
      this.holes.push(hole);
      this.float(hole.mx, hole.my - 20, 'Chewed a new tunnel!', '#c9a26b');
      this.sfx('dug');
      return;
    }
    const a = g.app, R = a.rect;
    a.gnawed = true;
    this.gnawsLeft--;
    // the hole opens on the side of the object facing the rat
    const dx = (r.x - (R.x + R.w / 2)) / R.w, dy = (r.y - (R.y + R.h / 2)) / R.h;
    const nx = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0, ny = nx ? 0 : Math.sign(dy) || 1;
    const px = nx ? (nx > 0 ? R.x + R.w : R.x) : Math.max(R.x + 14, Math.min(R.x + R.w - 14, r.x));
    const py = ny ? (ny > 0 ? R.y + R.h : R.y) : Math.max(R.y + 14, Math.min(R.y + R.h - 14, r.y));
    const hole = {
      id: `h${this.nextId++}`, type: 'gnaw', mat: g.mat, app: a.id, nx, ny, px, py,
      tx: toTile(px - nx * 4), ty: toTile(py - ny * 4), fx: toTile(px + nx * 12), fy: toTile(py + ny * 12),
      mx: px + nx * 10, my: py + ny * 10, open: true,
    };
    this.holes.push(hole);
    this.float(hole.mx, hole.my - 20, `A hideout in ${g.label}!`, '#c9a26b');
    this.sfx('dug');
  }

  // ---------- climbing ----------
  /** Where this rat can climb to from where it stands, or null. */
  climbTarget(r) {
    if (!ENABLE_CLIMB || r.lvl || r.climb || r.state !== 'active') return null;
    if (r.carrying && FOOD[r.carrying].heavy) return null;
    const T = SURFACES.table;
    const b = { x0: T.x0 * TILE, y0: T.y0 * TILE, x1: T.x1 * TILE, y1: T.y1 * TILE };
    const m = 16;
    const under = tileAt(this.grid, toTile(r.x), toTile(r.y)) === UNDER; // chair or table
    if (under || (r.x > b.x0 - m && r.x < b.x1 + m && r.y > b.y0 - m && r.y < b.y1 + m)) {
      const pad = RAT_RADIUS * 0.7;
      const to = { x: Math.max(b.x0 + pad, Math.min(b.x1 - pad, r.x)), y: Math.max(b.y0 + pad, Math.min(b.y1 - pad, r.y)) };
      // up the nearest edge, then step onto the top
      const dl = r.x - b.x0, dr = b.x1 - r.x, dt = r.y - b.y0, db = b.y1 - r.y, mn = Math.min(dl, dr, dt, db);
      const out = 8;
      const edge = mn === dl ? { x: b.x0 - out, y: to.y } : mn === dr ? { x: b.x1 + out, y: to.y } : mn === dt ? { x: to.x, y: b.y0 - out } : { x: to.x, y: b.y1 + out };
      return { surface: 'table', label: 'the table', dur: 1.25, path: [{ x: r.x, y: r.y, e: 0 }, { x: edge.x, y: edge.y, e: 0 }, { x: edge.x, y: edge.y, e: T.h }, { x: to.x, y: to.y, e: T.h }] };
    }
    for (const sp of CLIMB_SPOTS) {
      if (Math.hypot(r.x - sp.x * TILE, r.y - sp.y * TILE) > 28) continue;
      const h = SURFACES[sp.surface].h;
      return {
        surface: sp.surface, label: sp.label, spot: sp, dur: sp.dur,
        path: [{ x: r.x, y: r.y, e: 0 }, { x: sp.x * TILE, y: sp.y * TILE, e: 0 }, ...sp.via.map(([x, y, e]) => ({ x: x * TILE, y: y * TILE, e })), { x: sp.top.x * TILE, y: sp.top.y * TILE, e: h }],
      };
    }
    return null;
  }

  startClimb(r, t) {
    this.unlink(r);
    r.digging = null;
    r.autoSteal = null;
    r.climb = { t: 0, dur: t.dur, up: true, surface: t.surface, path: t.path };
    this.sfx('scratch');
    this.noise(r.x, r.y, t.spot ? 3 : 1.5);
  }

  /** Jump off the counter or table: lands just outside the nearest edge. */
  dropDown(r) {
    if (!r.lvl || r.climb) return;
    const S = SURFACES[r.lvl];
    const b = { x0: S.x0 * TILE, y0: S.y0 * TILE, x1: S.x1 * TILE, y1: S.y1 * TILE };
    const land = this.landingSpot(r, b);
    r.climb = { t: 0, dur: 0.6, up: false, surface: r.lvl, path: [{ x: r.x, y: r.y, e: S.h }, { x: land.ex, y: land.ey, e: S.h }, { x: land.x, y: land.y, e: 0 }] };
    this.sfx('scratch');
  }

  /** The floor point outside the nearest edge of a surface (and the edge point on the way). */
  landingSpot(r, b) {
    const clampX = Math.max(b.x0 + 8, Math.min(b.x1 - 8, r.x));
    const clampY = Math.max(b.y0 + 8, Math.min(b.y1 - 8, r.y));
    const counter = r.lvl === 'counter' || (r.climb && r.climb.surface === 'counter');
    let ex, ey, gx, gy;
    if (counter) { ex = clampX; ey = b.y1 + 4; gx = clampX; gy = b.y1 + 22; } // the open side is the front
    else {
      const dl = r.x - b.x0, dr = b.x1 - r.x, dt = r.y - b.y0, db = b.y1 - r.y, mn = Math.min(dl, dr, dt, db);
      if (mn === dl) { ex = b.x0 - 4; ey = clampY; gx = b.x0 - 22; gy = clampY; }
      else if (mn === dr) { ex = b.x1 + 4; ey = clampY; gx = b.x1 + 22; gy = clampY; }
      else if (mn === dt) { ex = clampX; ey = b.y0 - 4; gx = clampX; gy = b.y0 - 22; }
      else { ex = clampX; ey = b.y1 + 4; gx = clampX; gy = b.y1 + 22; }
    }
    if (!this.ratWalk(gx, gy)) { const t = this.nearestWalk(toTile(gx), toTile(gy)); gx = center(t.x); gy = center(t.y); }
    return { x: gx, y: gy, ex, ey };
  }

  moveTop(r, dx, dy) {
    const S = SURFACES[r.lvl];
    const pad = RAT_RADIUS * 0.7;
    r.x = Math.max(S.x0 * TILE + pad, Math.min(S.x1 * TILE - pad, r.x + dx));
    r.y = Math.max(S.y0 * TILE + pad, Math.min(S.y1 * TILE - pad, r.y + dy));
  }

  updateClimb(r, dt) {
    const c = r.climb;
    c.t += dt;
    const u = Math.min(1, c.t / c.dur);
    const n = c.path.length - 1;
    const sg = Math.min(n - 1e-6, u * n), i = Math.floor(sg);
    let f = sg - i;
    f = c.up ? f * f * (3 - 2 * f) : (i === n - 1 ? f * f : f); // dropping: a slow lean over the edge, then a fast fall
    const a = c.path[i], b = c.path[i + 1];
    const nx = a.x + (b.x - a.x) * f, ny = a.y + (b.y - a.y) * f;
    if (Math.hypot(b.x - a.x, b.y - a.y) > 1) r.dir = Math.atan2(b.y - a.y, b.x - a.x);
    r.x = nx; r.y = ny;
    r.elev = a.e + (b.e - a.e) * f;
    r.moving = true;
    r.anim += dt * 9;
    if (u < 1) return;
    const end = c.path[n];
    r.x = end.x; r.y = end.y;
    r.climb = null;
    if (c.up) {
      r.lvl = c.surface;
      r.elev = SURFACES[c.surface].h;
      this.float(r.x, r.y - 20, `Up on the ${SURFACES[c.surface].label}!`, '#cde');
      this.sfx('thud');
    } else {
      r.lvl = null;
      r.elev = 0;
      this.sfx('thud');
      this.noise(r.x, r.y, r.carrying ? 5 : 3);
    }
  }

  /** Roger swats a rat off the counter or table: it lands dizzy on the floor, dropping whatever it carried. */
  swat(r, byBroom) {
    const sName = r.lvl || (r.climb && r.climb.surface);
    if (!sName) return;
    const S = SURFACES[sName];
    const b = { x0: S.x0 * TILE, y0: S.y0 * TILE, x1: S.x1 * TILE, y1: S.y1 * TILE };
    this.unlink(r);
    const land = this.landingSpot(r, b);
    if (r.carrying) { this.drops.push({ id: this.nextId++, key: r.carrying, x: land.x, y: land.y, h: S.h }); r.carrying = null; }
    r.climb = null;
    r.lvl = null; // r.elev eases down: a quick tumble
    r.x = land.x; r.y = land.y;
    r.digging = null; r.autoSteal = null;
    r.state = 'stuck'; r.stuck = 1.7; r.dizzy = true;
    this.float(r.x, r.y - 20, byBroom ? 'SWEEP!' : 'SWAT!', '#f77');
    this.sfx('swat');
    this.say(pick(ROGER.swat));
  }

  findDigTarget(r) {
    const tx = toTile(r.x), ty = toTile(r.y);
    if (tileAt(this.grid, tx, ty) !== FLOOR) return null;
    const fx = Math.cos(r.dir), fy = Math.sin(r.dir);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((a, b) => b[0] * fx + b[1] * fy - (a[0] * fx + a[1] * fy));
    for (const [dx, dy] of dirs) {
      const wx = tx + dx, wy = ty + dy;
      if (tileAt(this.grid, wx, wy) !== WALL) continue;
      const corner = (wx === 0 || wx === COLS - 1) && (wy === 0 || wy === ROWS - 1);
      const door = wy === ROWS - 1 && (wx === DOOR_TILE.x || wx === DOOR_TILE.x + 1);
      if (corner || door || this.holes.some((h) => h.tx === wx && h.ty === wy)) continue;
      const rect = { x: wx * TILE, y: wy * TILE, w: TILE, h: TILE };
      if (distToRect(r, rect) < RAT_RADIUS + 7) return { type: 'wall', tx: wx, ty: wy, fx: tx, fy: ty, time: 2.4 };
    }
    if (this.holes.some((h) => Math.hypot(h.mx - center(tx), h.my - center(ty)) < TILE * 3)) return null;
    return { type: 'floor', tx, ty, time: 3.4 };
  }

  finishDig(r) {
    const d = r.digging;
    r.digging = null;
    this.digsLeft--;
    const hole = d.type === 'wall'
      ? this.makeWallHole(d.tx, d.ty, d.fx, d.fy, 'wall')
      : { id: `h${this.nextId++}`, type: 'floor', tx: d.tx, ty: d.ty, fx: d.tx, fy: d.ty, mx: center(d.tx), my: center(d.ty), open: true };
    this.holes.push(hole);
    this.float(hole.mx, hole.my - 20, 'New tunnel to the nest!', '#c9a26b');
    this.sfx('dug');
  }

  killRat(r, cause) {
    if (r.invuln > 0 || r.state === 'dead' || r.state === 'hidden' || r.state === 'tunnel') return;
    if (r.carrying) this.drops.push({ id: this.nextId++, key: r.carrying, x: r.x, y: r.y, h: (r.elev || 0) + 0.4 });
    r.carrying = null;
    r.digging = null; r.gnaw = null;
    r.lvl = null; r.climb = null; r.elev = 0;
    this.unlink(r);
    r.state = 'dead';
    r.respawn = 3.5;
    this.lives--;
    this.caught++;
    const msg = { stomp: 'got stomped by the human', shot: 'got hit by a pellet', snap: 'got snapped by a trap', cat: 'got caught by the cat' }[cause];
    this.toast(`💥 ${r.name} ${msg}! ${Math.max(0, this.lives)} ${this.lives === 1 ? 'life' : 'lives'} left`, 3);
    this.float(r.x, r.y - 16, '💥', '#fff');
    this.sfx(cause === 'snap' ? 'snap' : 'caught');
    if (this.lives <= 0) this.end(false, 'All the rats were caught!');
  }

  checkDeliveries() {
    for (const r of this.rats) {
      if (r.state !== 'active' || !r.carrying || r.helping != null || r.lvl || r.climb) continue;
      // gnawed hideouts are only for hiding: food has to reach the nest or a dug tunnel
      const hole = this.openHoles().find((o) => o.type !== 'gnaw' && Math.hypot(o.mx - r.x, o.my - r.y) < 22);
      if (!hole) continue;
      const f = FOOD[r.carrying];
      const daring = this.light > 0.5;
      const pts = Math.round(f.value * (daring ? 1.5 : 1));
      this.score += pts;
      this.stolen++;
      this.float(hole.mx + 10, hole.my - 18, `+${pts}${daring ? ' daring!' : ''} ${f.emoji}`, daring ? '#ffd34d' : '#9f9');
      this.sfx('deliver');
      r.carrying = null;
      this.unlink(r);
    }
  }

  // ---------- appliances ----------
  updateAppliances(dt) {
    for (const a of this.appliances) {
      a.open = Math.max(0, a.open - dt);
      if (!a.pool) continue;
      const n = a.workers.length;
      if (!n) {
        a.progress = Math.max(0, a.progress - dt * 0.3);
        continue;
      }
      a.open = 0.4;
      if (a.locked) {
        a.lockProgress += dt * (n >= 2 ? 0.8 * (n >= 3 ? 1.3 : 1) : 0.14);
        if (Math.random() < dt * 3) this.sfx('scratch');
        if (a.lockProgress >= 1) {
          a.locked = false;
          this.toast(`🔓 Teamwork! The ${a.name} lock is broken.`, 2.5);
          this.noise(a.rect.x + a.rect.w / 2, a.rect.y + a.rect.h / 2, 12);
          this.sfx('unlock');
        }
        continue;
      }
      a.progress += (dt * (1 + 0.7 * (n - 1))) / (a.time * STEAL_SPEED);
      if (Math.random() < dt * 7) this.sfx('bite'); // little nibbling crunches while the rat works at the food
      if (a.progress >= 1) {
        a.progress = 0;
        const taker = a.workers.find((w) => !w.carrying);
        if (!taker) continue;
        const key = a.items.shift();
        taker.carrying = key;
        const f = FOOD[key];
        this.float(taker.x, taker.y - 22, `${f.emoji} ${f.name}${f.heavy ? ' (heavy!)' : ''}`, '#fff');
        this.sfx(a.kind === 'microwave' ? 'beep' : a.kind === 'fridge' ? 'fridge' : 'steal');
        this.noise(a.rect.x + a.rect.w / 2, a.rect.y + a.rect.h / 2, a.noise);
        if (f.heavy && taker.controller !== 'ai' && this.rats.length > 1) this.toast('Heavy! A teammate can press E next to you to help carry it.', 2.5);
      }
    }
  }

  // ---------- human ----------
  humanEnter() {
    const h = this.human;
    Object.assign(h, {
      present: true, state: 'patrol', x: (DOOR_TILE.x + 1) * TILE, y: center(ROWS - 2), dir: -Math.PI / 2,
      path: [], wait: 0.8, chaseId: null, lostT: 0, plugHole: null, alert: 0, alertPos: null, searchPos: null,
      aim: null, gunCd: 0.5, search: null, cur: null, look: null, treeT: 0, treeSaid: false, resume: null,
    });
    this.say(pick(ROGER.wake));
    if (this.hasGun && !this.gunWarned) {
      this.gunWarned = true;
      this.toast('🔫 The human grabbed a pellet gun! A red ring shows where they aim — sidestep before it locks', 4.5);
    }
    this.toast('💡 Lights on! The human is awake — stay out of sight (stealing now = 1.5× points)', 3);
    this.sfx('lights');
  }

  humanLeave() {
    const h = this.human;
    h.state = 'leaving';
    h.search = null; h.cur = null; h.look = null;
    h.searchPos = null;
    h.aim = null;
    h.alert = 0;
    h.path = findPath(toTile(h.x), toTile(h.y), DOOR_TILE.x, ROWS - 2, this.floorWalk) || [];
    this.say(pick(ROGER.bed));
    this.toast('🌙 The human is going back to bed...', 2.5);
  }

  humanInvestigate(x, y) {
    const h = this.human;
    const tx = toTile(x), ty = toTile(y);
    const goal = this.nearestFloor(tx, ty);
    if (!goal) return;
    h.state = 'investigate';
    h.searchPos = { x, y }; // shown as a search circle on the floor
    h.path = findPath(toTile(h.x), toTile(h.y), goal.x, goal.y, this.floorWalk) || [];
    h.wait = 0;
    if (h.sayT <= 0) this.say(pick(ROGER.noise));
  }

  // ---------- searching the kitchen ----------
  /**
   * Roger checks the kitchen spot by spot: nearest first, then on around the room.
   * 'full' = he lost a rat and sweeps the whole kitchen (tunnels first); 'brief' = a quick look around a noise.
   */
  startSearch(x, y, mode) {
    const h = this.human;
    const full = mode === 'full';
    const want = full ? Math.min(SEARCH_SPOTS.length, 12 + this.level.n * 2) : 3;
    const pool = SEARCH_SPOTS.filter((sp) => full || Math.hypot(sp.x * TILE - x, sp.y * TILE - y) < TILE * 9);
    const queue = [];
    if (full) {
      for (const o of this.openHoles()) {
        if (o.type === 'nest' || Math.hypot(o.mx - x, o.my - y) > TILE * 12) continue;
        const g = this.nearestFloor(toTile(o.mx), toTile(o.my));
        if (g) queue.push({ x: g.x, y: g.y, k: 'hole', hx: o.mx, hy: o.my });
      }
    }
    let cx = x, cy = y;
    while (queue.length < want && pool.length) {
      let bi = 0, bd = Infinity;
      pool.forEach((sp, i) => { const d = Math.hypot(sp.x * TILE - cx, sp.y * TILE - cy); if (d < bd) { bd = d; bi = i; } });
      const sp = pool.splice(bi, 1)[0];
      queue.push(sp);
      cx = sp.x * TILE; cy = sp.y * TILE;
    }
    h.cur = null; h.look = null; h.path = []; h.target = null; h.aim = null; h.wait = 0;
    if (!queue.length) { h.search = null; h.state = 'patrol'; h.wait = 1.2; return; }
    h.search = { queue, full };
    h.state = 'search';
    if (full) {
      this.toast('🔦 Roger is searching the whole kitchen — keep moving, or hide in a tunnel!', 3.5);
      this.say(pick(ROGER.search));
    }
  }

  /** A new noise mid-search: check it next, then carry on. */
  searchInsert(x, y) {
    const h = this.human;
    const g = this.nearestFloor(toTile(x), toTile(y));
    if (!g || !h.search) return;
    h.search.queue.unshift({ x: g.x, y: g.y, k: 'noise', hx: x, hy: y });
    h.cur = null; h.look = null; h.path = [];
    if (h.sayT <= 0) this.say(pick(ROGER.noise));
  }

  /** Stop and look around: turn left, then right. At the table he crouches to peek underneath. */
  beginLook(h, sp) {
    const T = SURFACES.table;
    const face = { counter: -Math.PI / 2, stove: -Math.PI / 2, sink: -Math.PI / 2, micro: -Math.PI / 2, fridge: -Math.PI / 2, pantry: 0, veg: Math.PI / 2, trash: 0, fruit: -Math.PI / 2, nest: Math.PI, wall: Math.PI, door: -Math.PI / 2 }[sp.k];
    let base = h.dir;
    if (sp.k === 'under' || sp.k === 'top') base = Math.atan2(((T.y0 + T.y1) / 2) * TILE - h.y, ((T.x0 + T.x1) / 2) * TILE - h.x);
    else if (sp.hx != null) base = Math.atan2(sp.hy - h.y, sp.hx - h.x);
    else if (face !== undefined) base = face;
    const under = sp.k === 'under';
    h.look = { t: 0, dur: under ? 2.1 : sp.hx != null ? 1.5 : 1.3, base, sweep: under ? 0.45 : 1.0, kind: sp.k, checked: false };
    const i = SEARCH_SPOTS.indexOf(sp);
    if (i >= 0) h.visits[i] = this.time;
    if (under && h.sayT <= 0) this.say(pick(ROGER.under));
  }

  updateLook(h, dt) {
    const L = h.look;
    L.t += dt;
    const k = L.t / L.dur;
    h.dir = L.base + Math.sin(k * Math.PI * 2) * L.sweep;
    if (L.kind === 'under' && !L.checked && k > 0.4) {
      L.checked = true;
      const r = this.peekUnder(h);
      if (r) { this.foundRat(h, r); return; }
    }
    if (L.t >= L.dur) h.look = null;
  }

  /** A rat crouched under the table or chairs close to where Roger is bending down. */
  peekUnder(h) {
    return this.rats.find((r) => (r.state === 'active' || r.state === 'stuck') && this.ratHidden(r) && dist(r, h) < TILE * 3.8) || null;
  }

  foundRat(h, r) {
    this.say(pick(ROGER.found));
    this.toast(`😱 Roger found ${r.name} under the table! Run!`, 2.5);
    this.sfx('spotted');
    Object.assign(h, { state: 'chase', chaseId: r.id, lastSeen: { x: r.x, y: r.y }, lostT: 0, alert: 1, searchPos: null, search: null, cur: null, look: null, revealT: 1.6 });
  }

  sightedHole(h, range) {
    return this.holes.find((o) => o.open && o.type !== 'nest' && this.canSee(h, o.mx, o.my, range, 0.72));
  }

  startPlug(h, hole) {
    const goal = this.nearestFloor(o2t(hole.mx), o2t(hole.my));
    h.state = 'plug';
    h.plugHole = hole.id;
    h.plugT = 0;
    h.path = goal ? findPath(toTile(h.x), toTile(h.y), goal.x, goal.y, this.floorWalk) || [] : [];
    this.say(pick(ROGER.plug));
  }

  /**
   * Patrol the whole kitchen as a sweep: every spot gets checked once before any is repeated (nearest-first with a
   * little randomness), and open tunnel mouths are re-checked now and then. A rat can't just wait in a "quiet" corner.
   */
  nextPatrolSpot(h) {
    if (!this.sweep || !this.sweep.length) {
      this.sweep = SEARCH_SPOTS.map((_, i) => i).filter((i) => i !== this.lastPoi);
      this.sweepRound = (this.sweepRound || 0) + 1;
    }
    // an open tunnel mouth that has not been looked at for a while (the sweep carries over from one waking to the next)
    this.holeSeen = this.holeSeen || {};
    if (Math.random() < 0.3 + this.level.n * 0.02) {
      let best = null, bd = Infinity;
      for (const o of this.openHoles()) {
        if (o.type === 'nest' || this.time - (this.holeSeen[o.id] ?? -999) < 30) continue;
        const d = Math.hypot(o.mx - h.x, o.my - h.y);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) {
        this.holeSeen[best.id] = this.time;
        const g = this.nearestFloor(toTile(best.mx), toTile(best.my));
        if (g) return { x: g.x, y: g.y, k: 'hole', hx: best.mx, hy: best.my };
      }
    }
    let bi = -1, bs = -Infinity;
    for (const i of this.sweep) {
      const sp = SEARCH_SPOTS[i];
      const d = Math.hypot(sp.x * TILE - h.x, sp.y * TILE - h.y) / TILE;
      const score = -d + Math.random() * 7;
      if (score > bs) { bs = score; bi = i; }
    }
    this.sweep.splice(this.sweep.indexOf(bi), 1);
    this.lastPoi = bi;
    h.visits[bi] = this.time;
    return SEARCH_SPOTS[bi];
  }

  say(text) {
    this.human.say = text;
    this.human.sayT = 2.5;
    let d = Infinity;
    for (const r of this.rats || []) if (r.state !== 'dead') d = Math.min(d, dist(r, this.human));
    this.onEvent({ type: 'say', text, d: Number.isFinite(d) ? d : 0 });
  }

  nearestFloor(tx, ty) {
    for (let r = 0; r < 6; r++) {
      let best = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
          if (this.floorWalk(tx + dx, ty + dy) && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = { x: tx + dx, y: ty + dy }; }
      if (best) return best;
    }
    return null;
  }

  /** Nearest tile a rat can stand on (floor, or under the table). */
  nearestWalk(tx, ty) {
    for (let r = 0; r < 6; r++) {
      let best = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
          if (this.ratWalk(center(tx + dx), center(ty + dy)) && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = { x: tx + dx, y: ty + dy }; }
      if (best) return best;
    }
    return { x: tx, y: ty };
  }

  canSee(viewer, x, y, range, coneHalf) {
    const d = Math.hypot(x - viewer.x, y - viewer.y);
    if (d > range) return false;
    if (coneHalf && d > TILE * 1.4 && Math.abs(angleDiff(Math.atan2(y - viewer.y, x - viewer.x), viewer.dir)) > coneHalf) return false;
    return this.los(viewer.x, viewer.y, x, y);
  }

  /** Crouched under the table or a chair (not up on top of it): out of sight. */
  ratHidden(r) {
    return !r.lvl && !r.climb && tileAt(this.grid, toTile(r.x), toTile(r.y)) === UNDER;
  }

  /** A rat up on the counter stands on solid tiles, so aim at the front edge of the worktop instead. */
  losRat(v, r) {
    const onCounter = r.lvl === 'counter' || (r.climb && r.climb.surface === 'counter');
    return this.los(v.x, v.y, r.x, onCounter ? SURFACES.counter.y1 * TILE + 5 : r.y);
  }

  canSeeRat(viewer, r, range, coneHalf) {
    const d = Math.hypot(r.x - viewer.x, r.y - viewer.y);
    if (d > range) return false;
    if (coneHalf && d > TILE * 1.4 && Math.abs(angleDiff(Math.atan2(r.y - viewer.y, r.x - viewer.x), viewer.dir)) > coneHalf) return false;
    return this.losRat(viewer, r);
  }

  visibleRat(viewer, range, coneHalf, floorOnly = false) {
    let best = null, bd = Infinity;
    for (const r of this.rats) {
      if ((r.state !== 'active' && r.state !== 'stuck') || r.invuln > 0) continue;
      if (floorOnly && (r.lvl || r.climb)) continue; // the cat can't reach anything up high
      if (this.ratHidden(r)) continue; // hiding under the table
      const d = dist(r, viewer);
      if (d < bd && this.canSeeRat(viewer, r, range, coneHalf)) { best = r; bd = d; }
    }
    return best;
  }

  updateHuman(dt) {
    const h = this.human;
    if (!h.present) return;
    h.stomp = Math.max(0, h.stomp - dt);
    h.revealT = Math.max(0, (h.revealT || 0) - dt);
    h.gunCd = Math.max(0, h.gunCd - dt);
    h.trapT += dt;
    const L = this.level;
    const range = L.vision * TILE;
    const hunting = h.state === 'chase' || h.state === 'aim';
    const speed = h.state === 'chase' ? L.chaseSpeed : L.humanSpeed;

    if (h.state !== 'leaving') {
      const seen = this.visibleRat(h, range, 0.72);
      if (seen && hunting) {
        h.chaseId = seen.id;
        h.lastSeen = { x: seen.x, y: seen.y };
        h.lostT = 0;
        h.alert = 1;
      } else if (seen) {
        // noticing takes a moment: the alert meter fills faster when close and when the lights are on
        const d = dist(h, seen);
        const rate = (d < TILE * 2 ? 3.5 : 0.9 + (1 - d / range) * 1.8) * (0.6 + 0.4 * this.light) * this.noticeMul() * (h.state === 'search' ? 1.5 : 1);
        h.alert = Math.min(1, h.alert + dt * rate);
        h.alertId = seen.id;
        h.alertPos = { x: seen.x, y: seen.y };
        h.dir = turnTowards(h.dir, Math.atan2(seen.y - h.y, seen.x - h.x), dt * 2.5);
        if (h.state === 'patrol') h.wait = Math.max(h.wait, 0.3); // stops to stare
        if (!h.alertSaid && h.alert > 0.3) {
          h.alertSaid = true;
          this.say(pick(ROGER.suspicious));
        }
        if (h.alert >= 1) {
          this.say(pick(ROGER.spot));
          this.toast(`😱 The human spotted ${seen.name}! Run!`, 2);
          this.sfx('spotted');
          h.state = 'chase';
          h.chaseId = seen.id;
          h.lastSeen = { x: seen.x, y: seen.y };
          h.lostT = 0;
          h.searchPos = null;
        }
      } else if (!hunting) {
        // lost sight while half-suspicious: go and look where the rat was
        if (h.alert > 0.35 && h.alertPos && h.state !== 'investigate' && h.state !== 'plug') {
          if (h.state === 'search') this.searchInsert(h.alertPos.x, h.alertPos.y);
          else this.humanInvestigate(h.alertPos.x, h.alertPos.y);
          h.alertPos = null;
        }
        h.alert = Math.max(0, h.alert - dt * 0.3);
        if (h.alert === 0) h.alertSaid = false;
      }
    }

    switch (h.state) {
      case 'patrol': {
        if (h.wait > 0) {
          h.wait -= dt;
          h.dir += Math.sin(this.time * 1.7) * dt * 1.6;
          break;
        }
        const hole = this.sightedHole(h, range);
        if (hole) { this.startPlug(h, hole); break; }
        if (this.followPath(h, speed, dt, HUMAN_RADIUS, 'human')) {
          if (h.target) {
            if (h.target.k === 'under' && Math.random() < 0.65) {
              const hid = this.peekUnder(h);
              if (hid) { this.foundRat(h, hid); break; }
            }
            h.target = null;
            h.wait = rand(0.8, 1.8);
            if (L.trapEvery && h.trapT > L.trapEvery && this.traps.filter((t) => t.armed).length < L.maxTraps) this.humanPlaceTrap();
            break;
          }
          h.searchPos = null; // done searching
          h.target = this.nextPatrolSpot(h);
          const g = this.nearestFloor(h.target.x, h.target.y) || h.target;
          h.path = findPath(toTile(h.x), toTile(h.y), g.x, g.y, this.floorWalk) || [];
        }
        break;
      }
      case 'investigate': {
        if (this.followPath(h, speed * 1.1, dt, HUMAN_RADIUS, 'human')) {
          const p = h.searchPos || { x: h.x, y: h.y };
          this.startSearch(p.x, p.y, 'brief');
        }
        break;
      }
      case 'search': {
        const sr = h.search;
        if (!sr) { h.state = 'patrol'; h.wait = 1; break; }
        const hole = this.sightedHole(h, range);
        if (hole) { this.startPlug(h, hole); h.resume = 'search'; break; }
        if (h.look) { this.updateLook(h, dt); break; }
        if (!h.cur) {
          const sp = sr.queue.shift();
          if (!sp) { // checked everywhere: nothing
            h.search = null; h.searchPos = null; h.state = 'patrol'; h.wait = 1.5; h.target = null; h.path = [];
            if (sr.full) this.say(pick(ROGER.giveup));
            break;
          }
          h.cur = sp;
          h.searchPos = { x: sp.hx ?? center(sp.x), y: sp.hy ?? center(sp.y) };
          const g = this.nearestFloor(sp.x, sp.y) || sp;
          h.path = findPath(toTile(h.x), toTile(h.y), g.x, g.y, this.floorWalk) || [];
          if (sr.full && h.sayT <= 0 && Math.random() < 0.35) {
            this.say(pick(sp.k === 'under' ? ROGER.under : ['counter', 'fridge', 'pantry', 'veg', 'trash', 'nest', 'wall'].includes(sp.k) ? ROGER.behind : ROGER.search));
          }
        }
        if (this.followPath(h, speed, dt, HUMAN_RADIUS, 'human')) { const sp = h.cur; h.cur = null; this.beginLook(h, sp); }
        break;
      }
      case 'chase': {
        const r = this.ratById(h.chaseId);
        if (!r || (r.state !== 'active' && r.state !== 'stuck')) {
          const vanished = r && (r.state === 'hidden' || r.state === 'tunnel');
          if (vanished) this.say(pick(ROGER.hole));
          this.startSearch(h.lastSeen.x, h.lastSeen.y, vanished ? 'full' : 'brief');
          break;
        }
        const visible = this.visibleRat(h, range * 1.2, 1.2) === r || (this.canSeeRat(h, r, range * 1.2, 0) && !this.ratHidden(r)) || (h.revealT > 0 && dist(h, r) < TILE * 4.5);
        if (visible) {
          h.lastSeen = { x: r.x, y: r.y };
          h.lostT = 0;
        } else h.lostT += dt;
        if (h.lostT > 2.5) {
          this.say(pick(ROGER.lost));
          this.startSearch(h.lastSeen.x, h.lastSeen.y, 'full');
          break;
        }
        const d = dist(h, r);
        // from night 3 the human has a pellet gun: spotted at a distance, they stop, aim and fire
        if (this.hasGun && visible && h.gunCd <= 0 && d > TILE * 2.6 && d < range * 1.1 && this.losRat(h, r)) {
          h.state = 'aim';
          h.aim = { rid: r.id, t: 0, time: Math.max(0.55, 1.25 - L.n * 0.06), px: r.x, py: r.y, lock: false };
          h.path = [];
          this.say(pick(ROGER.aim));
          this.sfx('aim');
          break;
        }
        if (visible && d < TILE * 2.5) {
          const a = Math.atan2(r.y - h.y, r.x - h.x);
          h.dir = turnTowards(h.dir, a, dt * 10);
          this.moveEntity(h, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt, HUMAN_RADIUS, 'human');
          h.anim += dt * speed * 0.08;
        } else {
          h.replan -= dt;
          if (h.replan <= 0 || !h.path.length) {
            h.replan = 0.35;
            const goal = this.nearestFloor(toTile(h.lastSeen.x), toTile(h.lastSeen.y));
            h.path = goal ? findPath(toTile(h.x), toTile(h.y), goal.x, goal.y, this.floorWalk) || [] : [];
          }
          this.followPath(h, speed, dt, HUMAN_RADIUS, 'human');
        }
        if (!r.lvl && !r.climb) { h.treeT = 0; h.treeSaid = false; }
        if (r.lvl || r.climb) {
          // a rat on the counter or table can't be stomped, but Roger reaches with the broom — or just waits it out
          h.treeT += dt;
          if (h.treeT > 2.8 && !h.treeSaid) { h.treeSaid = true; this.say(pick(ROGER.tree)); }
          if (visible && h.stomp <= 0 && (d < 50 || h.treeT > 4.2)) {
            this.swat(r, d >= 50);
            h.stomp = 2.7; h.treeT = 0; h.treeSaid = false;
          }
        } else if (d < 26 && h.stomp <= 0 && visible) {
          h.stomp = 1.2;
          this.float(r.x, r.y - 10, 'STOMP!', '#f55');
          this.killRat(r, 'stomp');
          h.state = 'patrol';
          h.wait = 1.5;
          h.target = null;
          h.path = [];
        }
        break;
      }
      case 'aim': {
        const a = h.aim;
        const r = a && this.ratById(a.rid);
        const clear = r && (r.state === 'active' || r.state === 'stuck') && !this.ratHidden(r)
          && dist(h, r) < range * 1.3 && this.losRat(h, r);
        if (!clear) { // ducked behind something, into a hole or under the table: back to hunting
          h.state = 'chase';
          h.aim = null;
          h.gunCd = 0.8;
          break;
        }
        a.t += dt;
        h.dir = turnTowards(h.dir, Math.atan2(r.y - h.y, r.x - h.x), dt * 8);
        h.lastSeen = { x: r.x, y: r.y };
        h.lostT = 0;
        // the aim follows the rat until the last third, then locks: a sidestep at the last moment dodges it
        if (a.t < a.time * 0.67) { a.px = r.x; a.py = r.y; }
        else if (!a.lock) { a.lock = true; this.sfx('aimlock'); }
        if (a.t >= a.time) {
          const hit = r.invuln <= 0 && Math.hypot(r.x - a.px, r.y - a.py) < 22;
          this.shots.push({
            id: this.nextId++, x0: h.x + Math.cos(h.dir) * 16, y0: h.y + Math.sin(h.dir) * 16,
            x1: hit ? r.x : a.px, y1: hit ? r.y : a.py, t: 0, hit,
          });
          this.sfx('shot');
          this.noise(h.x, h.y, 4);
          h.aim = null;
          h.gunCd = 1.6;
          if (hit) {
            this.float(r.x, r.y - 10, 'BANG!', '#f55');
            this.say(pick(ROGER.hit));
            this.killRat(r, 'shot');
            h.state = 'patrol';
            h.wait = 1.5;
            h.target = null;
            h.path = [];
          } else {
            this.float(a.px, a.py - 10, 'MISSED!', '#fc6');
            this.say(pick(ROGER.miss));
            h.state = 'chase';
          }
        }
        break;
      }
      case 'plug': {
        const hole = this.holes.find((o) => o.id === h.plugHole);
        if (!hole || !hole.open) { h.state = h.resume === 'search' && h.search ? 'search' : 'patrol'; h.resume = null; break; }
        if (this.followPath(h, speed, dt, HUMAN_RADIUS, 'human')) {
          h.dir = Math.atan2(hole.my - h.y, hole.mx - h.x);
          h.plugT += dt;
          if (Math.random() < dt * 5) this.sfx('hammer');
          if (h.plugT > 2) {
            hole.open = false;
            this.rats.forEach((r) => {
              if (r.state === 'hidden') r.holeSel = 0;
            });
            this.toast('🪵 The human plugged one of your tunnels!', 2.5);
            if (this.traps.filter((t) => t.armed).length < L.maxTraps) this.addTrap(Math.random() < 0.5 ? 'snap' : 'glue', hole.mx + rand(-16, 16), hole.my + rand(-16, 16));
            h.state = h.resume === 'search' && h.search ? 'search' : 'patrol';
            h.resume = null;
            h.wait = 1;
          }
        }
        break;
      }
      case 'leaving': {
        if (this.followPath(h, L.humanSpeed * 1.2, dt, HUMAN_RADIUS, 'human')) {
          h.present = false;
          h.state = 'away';
          this.toast('🌙 Lights off. The human is asleep — go go go!', 2.5);
          this.sfx('lights');
        }
        break;
      }
      default:
        break;
    }
  }

  humanPlaceTrap() {
    const h = this.human;
    const L = this.level;
    for (let i = 0; i < 12; i++) {
      const tx = toTile(h.x) + ((Math.random() * 5) | 0) - 2;
      const ty = toTile(h.y) + ((Math.random() * 5) | 0) - 2;
      if (!this.floorWalk(tx, ty)) continue;
      const x = center(tx), y = center(ty);
      if (this.traps.some((t) => Math.hypot(t.x - x, t.y - y) < TILE * 1.5)) continue;
      const type = Math.random() < L.glue / (L.snap + L.glue || 1) ? 'glue' : 'snap';
      this.addTrap(type, x, y);
      h.trapT = 0;
      this.say(pick(ROGER.trap));
      this.toast('🪤 The human set a new trap!', 2);
      return;
    }
  }

  /** Later nights: the human (and cat) notice rats faster — 1x on night 1, 2x by night 12. */
  noticeMul() {
    return this.level.notice ?? 1 + (this.level.n - 1) * 0.09;
  }

  // ---------- cat ----------
  updateCat(dt) {
    const c = this.cat;
    if (!c) return;
    const chaseSpeed = this.level.chaseSpeed - 6;
    if (c.state === 'nap') {
      c.napT -= dt;
      if (c.napT <= 0) c.state = 'wander';
      return;
    }
    const seen = this.visibleRat(c, TILE * 5.5, 0, true);
    if (c.state !== 'chase') {
      if (seen) {
        // cats notice quickly, but there is still a split second to react
        c.alert = Math.min(1, (c.alert || 0) + dt * (dist(c, seen) < TILE * 2 ? 4 : 2.2) * (1 + (this.noticeMul() - 1) * 0.6));
        c.alertId = seen.id;
        c.dir = turnTowards(c.dir, Math.atan2(seen.y - c.y, seen.x - c.x), dt * 4);
        c.wait = Math.max(c.wait, 0.2); // freezes and stares
      } else c.alert = Math.max(0, (c.alert || 0) - dt * 0.5);
    }
    if (seen && c.state !== 'chase' && c.alert >= 1) {
      c.state = 'chase';
      c.chaseId = seen.id;
      c.chaseT = 0;
      this.toast(`🐈 The cat is chasing ${seen.name}! Hide under the table or in a hole!`, 2);
      this.sfx('meow');
    }
    if (c.state === 'chase') {
      const r = this.ratById(c.chaseId);
      c.chaseT += dt;
      const lost = !r || (r.state !== 'active' && r.state !== 'stuck') || this.ratHidden(r) || !!r.lvl || !!r.climb;
      if (lost || c.chaseT > 5.5) {
        c.alert = 0;
        c.state = 'nap';
        c.napT = lost ? 2 : 3.5;
        c.path = [];
        return;
      }
      const d = dist(c, r);
      if (d < TILE * 2 && this.los(c.x, c.y, r.x, r.y)) {
        const a = Math.atan2(r.y - c.y, r.x - c.x);
        c.dir = turnTowards(c.dir, a, dt * 12);
        this.moveEntity(c, Math.cos(a) * chaseSpeed * dt, Math.sin(a) * chaseSpeed * dt, CAT_RADIUS, 'cat');
        c.anim += dt * chaseSpeed * 0.08;
      } else {
        c.replan -= dt;
        if (c.replan <= 0 || !c.path.length) {
          c.replan = 0.3;
          const g = this.nearestFloor(toTile(r.x), toTile(r.y));
          c.path = g ? findPath(toTile(c.x), toTile(c.y), g.x, g.y, this.floorWalk) || [] : [];
        }
        this.followPath(c, chaseSpeed, dt, CAT_RADIUS, 'cat');
      }
      if (d < 20) {
        this.killRat(r, 'cat');
        c.state = 'nap';
        c.napT = 4;
      }
      return;
    }
    // wander
    if (c.wait > 0) { c.wait -= dt; return; }
    if (this.followPath(c, 62, dt, CAT_RADIUS, 'cat')) {
      if (c.target) { c.target = null; c.wait = rand(1, 3); return; }
      c.target = pick(HUMAN_POIS);
      c.path = findPath(toTile(c.x), toTile(c.y), c.target.x, c.target.y, this.floorWalk) || [];
    }
  }

  // ---------- robot vacuum ----------
  updateVacuum(dt) {
    const v = this.vacuum;
    if (!v) return;
    v.bumpT = Math.max(0, v.bumpT - dt);
    // gobble dropped food
    for (const d of this.drops) {
      if (Math.hypot(d.x - v.x, d.y - v.y) < 20) {
        this.drops = this.drops.filter((x) => x !== d);
        this.float(v.x, v.y - 20, `🤖 slurp! ${FOOD[d.key].emoji}`, '#9cf');
        this.sfx('vacuum');
        break;
      }
    }
    // bump rats in its way
    for (const r of this.rats) {
      if (r.state !== 'active' || r.invuln > 0 || v.bumpT > 0) continue;
      if (Math.hypot(r.x - v.x, r.y - v.y) > 22) continue;
      v.bumpT = 1.5;
      if (r.carrying) {
        this.drops.push({ id: this.nextId++, key: r.carrying, x: r.x, y: r.y });
        r.carrying = null;
      }
      this.unlink(r);
      r.digging = null;
      r.state = 'stuck';
      r.dizzy = true;
      r.stuck = 1.6;
      const a = Math.atan2(r.y - v.y, r.x - v.x);
      this.moveEntity(r, Math.cos(a) * 18, Math.sin(a) * 18, RAT_RADIUS, 'rat');
      this.float(r.x, r.y - 20, '💫 BONK!', '#9cf');
      this.toast(`🤖 The robot vacuum bonked ${r.name}!`, 2);
      this.sfx('caught');
    }
    // chase dropped food it can see, otherwise wander
    const snack = this.drops.find((d) => Math.hypot(d.x - v.x, d.y - v.y) < TILE * 6);
    if (snack && !v.chasingDrop) {
      v.chasingDrop = true;
      const g = this.nearestFloor(toTile(snack.x), toTile(snack.y));
      v.path = g ? findPath(toTile(v.x), toTile(v.y), g.x, g.y, this.floorWalk) || [] : [];
    }
    if (v.wait > 0) { v.wait -= dt; v.dir += dt * 1.5; return; }
    if (this.followPath(v, 58, dt, 12, 'vacuum')) {
      v.chasingDrop = false;
      if (v.target) { v.target = null; v.wait = rand(0.5, 1.5); return; }
      v.target = pick(HUMAN_POIS);
      v.path = findPath(toTile(v.x), toTile(v.y), v.target.x, v.target.y, this.floorWalk) || [];
    }
  }

  // ---------- sensors & traps ----------
  updateSensors(dt) {
    for (const s of this.sensors) {
      s.on = Math.max(0, s.on - dt);
      if (this.human.present || s.on > 0) continue;
      if (this.rats.some((r) => r.state === 'active' && !r.lvl && !r.climb && Math.hypot(r.x - s.x, r.y - s.y) < s.r)) {
        s.on = 3.5;
        this.toast('🚨 Motion sensor! The human is getting suspicious...', 2);
        this.sfx('alarm');
        this.noise(s.x, s.y, 24);
      }
    }
  }

  updateTraps(dt) {
    for (const t of this.traps) {
      if (!t.armed) { t.t -= dt; continue; }
      for (const r of this.rats) {
        if (r.state !== 'active' || r.invuln > 0 || r.lvl || r.climb) continue;
        if (Math.hypot(r.x - t.x, r.y - t.y) > 13) continue;
        t.armed = false;
        if (t.type === 'snap') {
          t.t = 2;
          this.killRat(r, 'snap');
        } else {
          t.t = 4;
          this.unlink(r);
          r.digging = null;
          r.state = 'stuck';
          r.stuck = 3.5;
          r.x = t.x;
          r.y = t.y;
          this.toast(`🍯 ${r.name} is stuck in a glue trap! Mash the arrow keys${this.rats.length > 1 ? ' or let a teammate press E' : ''}.`, 2.5);
          this.sfx('glue');
        }
        break;
      }
    }
    this.traps = this.traps.filter((t) => t.armed || t.t > 0);
  }

  /** The tunnel network for the underground map: every hole, plus which exit the player's rat is using. */
  tunnelInfo() {
    const p = this.rats.find((r) => r.controller === this.localSlot) || this.rats[0];
    const open = this.openHoles();
    const sel = !p ? null : p.state === 'hidden' ? (open[((p.holeSel % open.length) + open.length) % open.length] || this.holes[0]).id
      : p.state === 'tunnel' ? p.exitHole : null;
    return {
      under: !!p && (p.state === 'hidden' || p.state === 'tunnel'),
      travelling: !!p && p.state === 'tunnel',
      sel,
      holes: this.holes.map((h) => ({ id: h.id, type: h.type, open: h.open, x: h.mx, y: h.my })),
    };
  }

  // ---------- HUD ----------
  hud() {
    const p = this.phaseInfo();
    return {
      level: this.level,
      mode: this.mode,
      timeLeft: Math.max(0, this.duration - this.time),
      duration: this.duration,
      time: this.time,
      windows: this.windows,
      score: this.score,
      target: this.target,
      lives: this.lives,
      stamina: this.rats.find((r) => r.controller === this.localSlot)?.stamina ?? 1,
      localSlot: this.localSlot,
      squad: this.squad,
      digsLeft: this.digsLeft,
      digsMax: this.level.digs,
      gnawsLeft: this.gnawsLeft,
      aimedAt: this.human.state === 'aim' && this.human.aim ? this.human.aim.rid : null,
      tunnels: this.tunnelInfo(),
      suspicion: Math.min(100, this.suspicion),
      awake: p.awake,
      phaseLeft: p.left,
      command: this.command,
      rats: this.rats.map((r) => ({
        id: r.id, name: r.pname || r.name, color: r.color, controller: r.controller, state: r.state, carrying: r.carrying,
        helping: r.helping != null, stuck: r.state === 'stuck', respawn: r.respawn,
      })),
    };
  }
}

const o2t = (px) => toTile(px);
