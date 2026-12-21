// Host-authoritative sync for online squads.
//   HOST  : runs Game.update(), sends a snapshot ~20x/s, feeds remote players' inputs into their rats.
//   GUEST : owns a Game that is never updated; applies snapshots in place (so renderer meshes keyed by
//           object identity keep working), eases moving things between snapshots, sends its own controls.

// keys never sent: static data the guest already has, or host-only bookkeeping
const DROP = new Set(['grid', 'onEvent', 'warned', 'rect', 'access', 'ai', 'path', 'visits', 'level']);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** JSON text of the dynamic game state. */
export function snapshotGame(game) {
  return JSON.stringify(game, (k, v) => {
    if (DROP.has(k)) return undefined;
    if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
    return v;
  });
}

function mergeArray(cur, arr) {
  if (!Array.isArray(cur)) return arr;
  if (arr.length && arr.every((o) => isObj(o) && o.id !== undefined)) {
    // keep object identity by id: the renderer keys meshes by these objects
    const byId = new Map(cur.filter((o) => isObj(o) && o.id !== undefined).map((o) => [o.id, o]));
    const out = arr.map((o) => { const e = byId.get(o.id); return e ? merge(e, o) : o; });
    cur.length = 0;
    cur.push(...out);
    return cur;
  }
  if (arr.length && arr.every(isObj)) {
    arr.forEach((o, i) => { cur[i] = isObj(cur[i]) ? merge(cur[i], o) : o; });
    cur.length = arr.length;
    return cur;
  }
  return arr;
}

function merge(dst, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (Array.isArray(v)) dst[k] = mergeArray(dst[k], v);
    else if (isObj(v)) dst[k] = isObj(dst[k]) ? merge(dst[k], v) : v;
    else dst[k] = v;
  }
  for (const k of Object.keys(dst)) {
    // a field that vanished on the host; never touch methods, smoothed fields or the guest's own bookkeeping
    if (!(k in src) && !DROP.has(k) && !SMOOTH.includes(k) && k !== 'light' && typeof dst[k] !== 'function') delete dst[k];
  }
  return dst;
}

const SMOOTH = ['x', 'y', 'dir', 'elev', 'anim'];
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export function createGuestSync(game) {
  const targets = new Map(); // entity -> latest {x,y,dir,elev,anim}
  let lightTarget = null;

  function pull(entity, snapEntity) {
    if (!entity || !snapEntity) return;
    const t = {};
    for (const k of SMOOTH) if (typeof snapEntity[k] === 'number') { t[k] = snapEntity[k]; }
    const first = !targets.has(entity);
    targets.set(entity, t);
    if (first) Object.assign(entity, t); // first sight: place directly
    for (const k of SMOOTH) delete snapEntity[k]; // let the smoother own these
  }

  return {
    apply(snap) {
      snap.rats?.forEach((sr) => pull(game.rats.find((r) => r.id === sr.id), sr));
      if (snap.human) pull(game.human, snap.human);
      if (snap.cat && game.cat) pull(game.cat, snap.cat);
      if (snap.vacuum && game.vacuum) pull(game.vacuum, snap.vacuum);
      if (typeof snap.light === 'number') { lightTarget = snap.light; delete snap.light; }
      const keepSlot = game.localSlot;
      merge(game, snap);
      game.localSlot = keepSlot;
    },
    /** call every frame: ease moving things toward the latest snapshot, age floating text / shots / falls */
    smooth(dt) {
      const k = 1 - Math.exp(-dt * 16);
      for (const [e, t] of targets) {
        if (Math.hypot((t.x ?? e.x) - e.x, (t.y ?? e.y) - e.y) > 96) { Object.assign(e, t); continue; } // teleport (respawn, tunnel)
        if (t.x !== undefined) e.x += (t.x - e.x) * k;
        if (t.y !== undefined) e.y += (t.y - e.y) * k;
        if (t.dir !== undefined) e.dir = (e.dir ?? t.dir) + wrap(t.dir - (e.dir ?? t.dir)) * k;
        if (t.elev !== undefined) e.elev = (e.elev ?? 0) + (t.elev - (e.elev ?? 0)) * k;
        if (t.anim !== undefined) e.anim = Math.abs(t.anim - (e.anim ?? 0)) > 40 ? t.anim : (e.anim ?? 0) + (t.anim - (e.anim ?? 0)) * k;
      }
      if (lightTarget !== null) game.light += (lightTarget - game.light) * (1 - Math.exp(-dt * 8));
      for (const t of game.texts) { t.t -= dt; t.y -= dt * 22; }
      for (const s of game.shots) s.t += dt;
      for (const p of game.props) if (p.state === 'fall') p.t += dt;
    },
  };
}

// ---------------------------------------------------------------- controls (guest -> host)
const num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, Math.round(v * 100) / 100)) : 0);

/** Guest side: collapse a stream of per-frame inputs into messages, never losing a one-frame "pressed". */
export function createInputSender(send, hz = 30) {
  let pend = { actP: false, digP: false, gnawP: false, climbP: false, nav: 0, anyDirP: false };
  let lastSend = 0;
  return (inp, now) => {
    if (inp) {
      pend.actP ||= !!inp.actP; pend.digP ||= !!inp.digP; pend.gnawP ||= !!inp.gnawP; pend.climbP ||= !!inp.climbP;
      pend.anyDirP ||= !!inp.anyDirP;
      if (inp.nav) pend.nav = inp.nav;
    }
    if (now - lastSend < 1000 / hz) return;
    lastSend = now;
    const d = inp
      ? { mx: num(inp.mx), my: num(inp.my), act: !!inp.act, dig: !!inp.dig, gnaw: !!inp.gnaw, sprint: !!inp.sprint, ...pend }
      : { mx: 0, my: 0, act: false, dig: false, gnaw: false, sprint: false, ...pend };
    pend = { actP: false, digP: false, gnawP: false, climbP: false, nav: 0, anyDirP: false };
    send({ t: 'in', d });
  };
}

/** Host side: latest controls per remote seat. Values are validated here, whatever the guest sent. */
export function createRemoteInputs() {
  const seats = new Map();
  return {
    receive(slot, d, now = performance.now()) {
      if (!isObj(d)) return;
      const s = seats.get(slot) || { held: {}, pend: { actP: false, digP: false, gnawP: false, climbP: false, nav: 0, anyDirP: false }, at: 0 };
      s.held = { mx: num(d.mx), my: num(d.my), act: d.act === true, dig: d.dig === true, gnaw: d.gnaw === true, sprint: d.sprint === true };
      s.pend.actP ||= d.actP === true; s.pend.digP ||= d.digP === true; s.pend.gnawP ||= d.gnawP === true; s.pend.climbP ||= d.climbP === true;
      s.pend.anyDirP ||= d.anyDirP === true;
      if (d.nav === 1 || d.nav === -1) s.pend.nav = d.nav;
      s.at = now;
      seats.set(slot, s);
    },
    /** controls for this frame; a seat that went quiet stops walking instead of running away */
    consume(slot, now = performance.now()) {
      const s = seats.get(slot);
      if (!s) return {};
      const out = { ...(now - s.at > 600 ? { mx: 0, my: 0, act: false, dig: false, gnaw: false, sprint: false } : s.held), turn: 0, ...s.pend };
      s.pend = { actP: false, digP: false, gnawP: false, climbP: false, nav: 0, anyDirP: false };
      return out;
    },
    drop(slot) { seats.delete(slot); },
  };
}

/** The controller list the Game constructor wants, from the room's player list. */
export function seatsFor(players, size) {
  const controllers = [], names = [];
  for (let i = 0; i < size; i++) {
    const slot = i === 0 ? 'p1' : `n${i}`;
    const p = players.find((x) => x.slot === slot);
    controllers.push(p ? slot : 'ai');
    names.push(p ? p.name : undefined);
  }
  return { controllers, names };
}
