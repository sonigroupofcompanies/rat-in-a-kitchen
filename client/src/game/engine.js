import {
  TILE, COLS, ROWS, FLOOR, WALL, SOLID, UNDER, RAT_RADIUS, RAT_SPEED, HUMAN_RADIUS, CAT_RADIUS,
  NEST_TILE, DOOR_TILE, MODES, RAT_LOOKS,
} from './constants';
import { LEVELS, awakeWindows } from './levels';
import { FOOD } from './food';
import { APPLIANCE_DEFS, HUMAN_POIS, SENSOR_SPOTS, buildGrid, tileAt, toTile, center } from './map';
import { findPath } from './pathfinding';
import { aiInput } from './ai';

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
  constructor({ levelNum, mode, onEvent }) {
    const level = LEVELS[levelNum - 1];
    this.level = level;
    this.mode = mode;
    this.onEvent = onEvent || (() => {});
    this.grid = buildGrid();
    this.time = 0;
    this.duration = level.duration;
    this.target = Math.round((level.target * MODES[mode].targetMul) / 5) * 5;
    this.windows = awakeWindows(level);
    this.extraWake = 0;
    this.awake = false;
    this.warned = new Set();
    this.score = 0;
    this.stolen = 0;
    this.caught = 0;
    this.lives = mode === 'solo' ? 3 : mode === 'coop' ? 4 : 5;
    this.digsLeft = level.digs;
    this.suspicion = 0;
    this.light = 0;
    this.texts = [];
    this.drops = [];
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

    const n = MODES[mode].rats;
    this.rats = [];
    for (let i = 0; i < n; i++) {
      const controller = i === 0 ? 'p1' : mode === 'coop' ? 'p2' : 'ai';
      this.rats.push(this.makeRat(i, controller));
    }

    this.human = {
      present: false, state: 'away', x: center(DOOR_TILE.x) + TILE / 2, y: center(ROWS - 2),
      dir: -Math.PI / 2, path: [], wait: 0, chaseId: null, lostT: 0, lastSeen: null, trapT: 0,
      plugHole: null, plugT: 0, stomp: 0, anim: 0, replan: 0, lastPoi: -1, say: null, sayT: 0,
      alert: 0, alertId: null, alertPos: null, alertSaid: false, searchPos: null,
    };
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
      invuln: 1.5, autoSteal: null, stamina: 1, sprinting: false, dizzy: false, working: null, digging: null, moving: false, anim: 0, holeSel: 0, tunnelT: 0, exitHole: null,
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
    this.texts.push({ x, y, text, color, t: 1.6 });
  }

  // ---------- public controls ----------
  switchRat() {
    if (this.mode !== 'squad') return;
    const cur = this.rats.findIndex((r) => r.controller === 'p1');
    for (let k = 1; k <= this.rats.length; k++) {
      const nxt = this.rats[(cur + k) % this.rats.length];
      if (nxt.state !== 'dead') {
        this.rats[cur].controller = 'ai';
        this.rats[cur].ai = { think: 0, goal: null, path: [], hideT: 0 };
        nxt.controller = 'p1';
        this.sfx('switch');
        return;
      }
    }
  }

  setCommand(cmd) {
    if (this.mode !== 'squad' || this.command === cmd) return;
    this.command = cmd;
    const label = { steal: '🧀 Steal food!', follow: '🐾 Follow me!', hide: '🕳️ Hide in the holes!' }[cmd];
    this.toast(`Order: ${label}`, 2);
    this.rats.forEach((r) => (r.ai.think = 0));
  }

  // ---------- main loop ----------
  update(dt, input) {
    if (this.over) return;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (input.tabP) this.switchRat();
    if (input.cmd) this.setCommand(input.cmd);

    this.updateSchedule(dt);
    for (const a of this.appliances) a.workers = [];
    for (const r of this.rats) {
      const inp = r.controller === 'p1' ? input.p1 : r.controller === 'p2' ? input.p2 : aiInput(this, r, dt);
      this.updateRat(r, dt, inp || {});
    }
    this.updateAppliances(dt);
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
    if (this.human.sayT > 0) this.human.sayT -= dt;

    if (this.time >= this.duration) this.end(this.score >= this.target, this.score >= this.target ? 'Time is up — the nest is stocked!' : 'Time is up — not enough food...');
    else if (!this.appliances.some((a) => a.items.length) && !this.drops.length && !this.rats.some((r) => r.carrying))
      this.end(this.score >= this.target, 'The kitchen has been picked clean!');
  }

  end(won, reason) {
    if (this.over) return;
    const t = this.target;
    const stars = won ? (this.score >= t * 1.8 ? 3 : this.score >= t * 1.4 ? 2 : 1) : 0;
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

  noise(x, y, amount) {
    const h = this.human;
    if (!h.present) {
      this.suspicion += amount;
      if (this.suspicion >= 100) {
        this.suspicion = 25;
        this.extraWake = 10 + this.level.n;
        this.toast('😠 "Who’s there?!" — the noise woke the human up!', 3);
      }
    } else if (h.state !== 'chase' && h.state !== 'leaving' && Math.hypot(h.x - x, h.y - y) < TILE * 11 && amount > 2) {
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
      this.moveEntity(r, mx * sp * dt, my * sp * dt, RAT_RADIUS, 'rat');
      r.anim += dt * sp * 0.08;
      r.moving = true;
    }

    if (r.sprinting && r.moving) r.stamina = Math.max(0, r.stamina - dt * 0.4);
    else { r.sprinting = false; r.stamina = Math.min(1, r.stamina + dt * (r.moving ? 0.12 : 0.25)); }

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
      } else if (!this.holeNear(r, 28)) {
        this.unlink(r);
        this.drops.push({ key: r.carrying, x: r.x, y: r.y });
        r.carrying = null;
        handled = true;
      }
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

    // dig / tunnels
    if (inp.dig) {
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
    if (r.carrying) this.drops.push({ key: r.carrying, x: r.x, y: r.y });
    r.carrying = null;
    r.digging = null;
    this.unlink(r);
    r.state = 'dead';
    r.respawn = 3.5;
    this.lives--;
    this.caught++;
    const msg = { stomp: 'got stomped by the human', snap: 'got snapped by a trap', cat: 'got caught by the cat' }[cause];
    this.toast(`💥 ${r.name} ${msg}! ${Math.max(0, this.lives)} ${this.lives === 1 ? 'life' : 'lives'} left`, 3);
    this.float(r.x, r.y - 16, '💥', '#fff');
    this.sfx(cause === 'snap' ? 'snap' : 'caught');
    if (this.lives <= 0) this.end(false, 'All the rats were caught!');
    else if (r.controller === 'p1' && this.mode === 'squad') this.switchRat();
  }

  checkDeliveries() {
    for (const r of this.rats) {
      if (r.state !== 'active' || !r.carrying || r.helping != null) continue;
      const hole = this.holeNear(r, 22);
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
    });
    this.say('*yawn* ...Something smells like rats.');
    this.toast('💡 Lights on! The human is awake — stay out of sight (stealing now = 1.5× points)', 3);
    this.sfx('lights');
  }

  humanLeave() {
    const h = this.human;
    h.state = 'leaving';
    h.searchPos = null;
    h.alert = 0;
    h.path = findPath(toTile(h.x), toTile(h.y), DOOR_TILE.x, ROWS - 2, this.floorWalk) || [];
    this.say('Back to bed...');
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
    if (h.sayT <= 0) this.say(pick(['What was that?', 'Huh? A noise...', 'Hello...?']));
  }

  say(text) {
    this.human.say = text;
    this.human.sayT = 2.5;
  }

  nearestFloor(tx, ty) {
    for (let r = 0; r < 6; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
          if (this.floorWalk(tx + dx, ty + dy)) return { x: tx + dx, y: ty + dy };
    return null;
  }

  canSee(viewer, x, y, range, coneHalf) {
    const d = Math.hypot(x - viewer.x, y - viewer.y);
    if (d > range) return false;
    if (coneHalf && d > TILE * 1.4 && Math.abs(angleDiff(Math.atan2(y - viewer.y, x - viewer.x), viewer.dir)) > coneHalf) return false;
    return this.los(viewer.x, viewer.y, x, y);
  }

  visibleRat(viewer, range, coneHalf) {
    let best = null, bd = Infinity;
    for (const r of this.rats) {
      if ((r.state !== 'active' && r.state !== 'stuck') || r.invuln > 0) continue;
      if (tileAt(this.grid, toTile(r.x), toTile(r.y)) === UNDER) continue; // hiding under the table
      const d = dist(r, viewer);
      if (d < bd && this.canSee(viewer, r.x, r.y, range, coneHalf)) { best = r; bd = d; }
    }
    return best;
  }

  updateHuman(dt) {
    const h = this.human;
    if (!h.present) return;
    h.stomp = Math.max(0, h.stomp - dt);
    h.trapT += dt;
    const L = this.level;
    const range = L.vision * TILE;
    const speed = h.state === 'chase' ? L.chaseSpeed : L.humanSpeed;

    if (h.state !== 'leaving') {
      const seen = this.visibleRat(h, range, 0.72);
      if (seen && h.state === 'chase') {
        h.chaseId = seen.id;
        h.lastSeen = { x: seen.x, y: seen.y };
        h.lostT = 0;
        h.alert = 1;
      } else if (seen) {
        // noticing takes a moment: the alert meter fills faster when close and when the lights are on
        const d = dist(h, seen);
        const rate = (d < TILE * 2 ? 3.5 : 0.9 + (1 - d / range) * 1.8) * (0.6 + 0.4 * this.light) * this.noticeMul();
        h.alert = Math.min(1, h.alert + dt * rate);
        h.alertId = seen.id;
        h.alertPos = { x: seen.x, y: seen.y };
        h.dir = turnTowards(h.dir, Math.atan2(seen.y - h.y, seen.x - h.x), dt * 2.5);
        if (h.state === 'patrol') h.wait = Math.max(h.wait, 0.3); // stops to stare
        if (!h.alertSaid && h.alert > 0.3) {
          h.alertSaid = true;
          this.say(pick(['Hm? What\u2019s that…?', 'Did something move?', 'Wait…']));
        }
        if (h.alert >= 1) {
          this.say(pick(['A RAT!!', 'Get out of my kitchen!', 'I see you!']));
          this.toast(`😱 The human spotted ${seen.name}! Run!`, 2);
          this.sfx('spotted');
          h.state = 'chase';
          h.chaseId = seen.id;
          h.lastSeen = { x: seen.x, y: seen.y };
          h.lostT = 0;
          h.searchPos = null;
        }
      } else if (h.state !== 'chase') {
        // lost sight while half-suspicious: go and look where the rat was
        if (h.alert > 0.35 && h.alertPos && h.state !== 'investigate' && h.state !== 'plug') {
          this.humanInvestigate(h.alertPos.x, h.alertPos.y);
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
        const hole = this.holes.find((o) => o.open && o.type !== 'nest' && this.canSee(h, o.mx, o.my, range, 0.72));
        if (hole) {
          const goal = this.nearestFloor(o2t(hole.mx), o2t(hole.my));
          h.state = 'plug';
          h.plugHole = hole.id;
          h.plugT = 0;
          h.path = goal ? findPath(toTile(h.x), toTile(h.y), goal.x, goal.y, this.floorWalk) || [] : [];
          this.say('A hole in my kitchen?!');
          break;
        }
        if (this.followPath(h, speed, dt, HUMAN_RADIUS, 'human')) {
          if (h.target) {
            h.target = null;
            h.wait = rand(1.2, 2.6);
            if (L.trapEvery && h.trapT > L.trapEvery && this.traps.filter((t) => t.armed).length < L.maxTraps) this.humanPlaceTrap();
            break;
          }
          h.searchPos = null; // done searching
          let i;
          do i = (Math.random() * HUMAN_POIS.length) | 0;
          while (i === h.lastPoi);
          h.lastPoi = i;
          h.target = HUMAN_POIS[i];
          h.path = findPath(toTile(h.x), toTile(h.y), h.target.x, h.target.y, this.floorWalk) || [];
        }
        break;
      }
      case 'investigate': {
        if (this.followPath(h, speed * 1.1, dt, HUMAN_RADIUS, 'human')) {
          h.state = 'patrol';
          h.wait = 2.2;
          h.target = null;
        }
        break;
      }
      case 'chase': {
        const r = this.ratById(h.chaseId);
        if (!r || (r.state !== 'active' && r.state !== 'stuck')) {
          if (r && r.state === 'hidden') this.say('It went down a hole!');
          this.humanInvestigate(h.lastSeen.x, h.lastSeen.y);
          break;
        }
        const visible = this.visibleRat(h, range * 1.2, 1.2) === r || (this.canSee(h, r.x, r.y, range * 1.2, 0) && tileAt(this.grid, toTile(r.x), toTile(r.y)) !== UNDER);
        if (visible) {
          h.lastSeen = { x: r.x, y: r.y };
          h.lostT = 0;
        } else h.lostT += dt;
        if (h.lostT > 2.5) {
          this.say('Where did it go...?');
          this.humanInvestigate(h.lastSeen.x, h.lastSeen.y);
          break;
        }
        const d = dist(h, r);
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
        if (d < 26 && h.stomp <= 0 && visible) {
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
      case 'plug': {
        const hole = this.holes.find((o) => o.id === h.plugHole);
        if (!hole || !hole.open) { h.state = 'patrol'; break; }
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
            h.state = 'patrol';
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
      this.say(type === 'glue' ? 'A little glue trap here...' : 'Try this cheese, rats!');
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
    const seen = this.visibleRat(c, TILE * 5.5, 0);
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
      const lost = !r || (r.state !== 'active' && r.state !== 'stuck') || tileAt(this.grid, toTile(r.x), toTile(r.y)) === UNDER;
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
        this.drops.push({ key: r.carrying, x: r.x, y: r.y });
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
      if (this.rats.some((r) => r.state === 'active' && Math.hypot(r.x - s.x, r.y - s.y) < s.r)) {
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
        if (r.state !== 'active' || r.invuln > 0) continue;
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
      stamina: this.rats.find((r) => r.controller === 'p1')?.stamina ?? 1,
      digsLeft: this.digsLeft,
      suspicion: Math.min(100, this.suspicion),
      awake: p.awake,
      phaseLeft: p.left,
      command: this.command,
      rats: this.rats.map((r) => ({
        id: r.id, name: r.name, color: r.color, controller: r.controller, state: r.state, carrying: r.carrying,
        helping: r.helping != null, stuck: r.state === 'stuck', respawn: r.respawn,
      })),
    };
  }
}

const o2t = (px) => toTile(px);
