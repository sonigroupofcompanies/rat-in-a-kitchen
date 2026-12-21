// Living-kitchen layer: interactive props, light shafts, curtains, clock, steam, drips and other small animations.
// Everything here is built once per game and updated each frame from the simulation state.
import * as THREE from 'three';
import { CLIMB_SPOTS } from './map';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => 1 - (1 - clamp01(v)) ** 3;

function softDot(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function createAmbient({ root, game, room, box, cyl, sphere, std, WALL_H, COLS, ROWS, DOOR_TILE, TILE, emit = () => {}, kick = () => {} }) {
  const group = new THREE.Group();
  root.add(group);
  const dot = softDot();
  const smokeTex = softDot('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)');
  const updaters = [];

  // ------------------------------------------------------------------ knockable props
  const glassMat = () => new THREE.MeshPhysicalMaterial({ color: '#cfe8ff', roughness: 0.05, transparent: true, opacity: 0.32, clearcoat: 1 });
  const ceramic = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 0.5 });

  function buildProp(kind) {
    const g = new THREE.Group();
    const bits = []; // pieces that scatter when it lands
    const add = (m, scatter = 0.5) => { g.add(m); m.userData.home = m.position.clone(); m.userData.scatter = scatter; bits.push(m); return m; };
    if (kind === 'cans') {
      const cols = ['#c0392b', '#2e8b57', '#d4a017'];
      [[-0.2, 0, 0], [0.2, 0, 0], [0, 0.46, 0]].forEach(([x, y, z], i) => {
        const can = cyl(0.17, 0.17, 0.44, std(cols[i], { metalness: 0.75, roughness: 0.3 }), x, 0.22 + y, z, 20);
        can.add(cyl(0.175, 0.175, 0.04, std('#cfd3d8', { metalness: 0.9, roughness: 0.25 }), 0, 0.2, 0, 20));
        add(can, 1.1);
      });
    } else if (kind === 'mug') {
      add(cyl(0.19, 0.17, 0.4, ceramic('#2fa4a9'), 0, 0.2, 0, 24), 0.4);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), ceramic('#2fa4a9'));
      handle.rotation.z = -Math.PI / 2; handle.position.set(0.21, 0.2, 0); handle.castShadow = true;
      add(handle, 0.8);
    } else if (kind === 'plates') {
      for (let i = 0; i < 4; i++) {
        const p = cyl(0.46, 0.34, 0.07, ceramic(i % 2 ? '#f3efe6' : '#e9f0f7'), 0, 0.05 + i * 0.085, 0, 28);
        p.add(cyl(0.47, 0.47, 0.012, ceramic('#4a78b5'), 0, 0.03, 0, 28));
        add(p, 1.4);
      }
    } else if (kind === 'jar') {
      add(cyl(0.3, 0.27, 0.58, glassMat(), 0, 0.29, 0, 24), 0.4);
      const rnd = rng(7);
      for (let i = 0; i < 7; i++) add(cyl(0.09, 0.09, 0.03, std('#c68642', { roughness: 0.9 }), (rnd() - 0.5) * 0.28, 0.08 + i * 0.06, (rnd() - 0.5) * 0.28, 12), 1.5);
      add(cyl(0.31, 0.31, 0.06, std('#7a4a25'), 0, 0.61, 0, 24), 1.0);
    } else if (kind === 'glass') {
      add(cyl(0.18, 0.14, 0.5, glassMat(), 0, 0.25, 0, 20), 0.4);
      add(cyl(0.165, 0.135, 0.34, new THREE.MeshPhysicalMaterial({ color: '#6fb6ff', transparent: true, opacity: 0.55, roughness: 0.05 }), 0, 0.19, 0, 20), 0.3);
    }
    return { g, bits };
  }

  const props = (game.props || []).map((def, i) => {
    const { g, bits } = buildProp(def.kind);
    const rest = new THREE.Vector3(def.x, 3.0, def.y);
    g.position.copy(rest);
    group.add(g);
    // spill / shards that appear when it lands
    const puddleMat = new THREE.MeshBasicMaterial({ color: def.kind === 'jar' ? '#c68642' : def.kind === 'plates' ? '#ffffff' : '#7ab8ff', transparent: true, opacity: 0, depthWrite: false });
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.7, 28), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(def.land.x, 0.02, def.land.y);
    puddle.visible = def.kind === 'glass' || def.kind === 'mug';
    group.add(puddle);
    // the spot it is about to hit: a soft shadow that sharpens as it falls
    const mark = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(def.land.x, 0.025, def.land.y);
    group.add(mark);
    const r = rng(100 + i * 17);
    const shards = [];
    if (def.kind === 'plates' || def.kind === 'mug' || def.kind === 'jar') {
      for (let k = 0; k < 9; k++) {
        const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.05 + r() * 0.06), std(def.kind === 'jar' ? '#d9b27a' : def.kind === 'mug' ? '#2fa4a9' : '#f3efe6'));
        m.visible = false; m.castShadow = true;
        const a = r() * Math.PI * 2, sp = 0.8 + r() * 1.8;
        m.userData = { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 1.2 + r() * 1.6, spin: (r() - 0.5) * 14 };
        group.add(m);
        shards.push(m);
      }
    }
    // each loose piece lands somewhere slightly different
    bits.forEach((b) => { const a = r() * Math.PI * 2; b.userData.dx = Math.cos(a) * b.userData.scatter; b.userData.dz = Math.sin(a) * b.userData.scatter; b.userData.sp = (r() - 0.5) * 9; });
    return { def, g, bits, puddle, puddleMat, shards, rest, landedAt: null, mark };
  });

  updaters.push((gm, t) => {
    for (const p of props) {
      const st = p.def.id && gm.props ? gm.props.find((q) => q.id === p.def.id) : null;
      if (!st) continue;
      const { land } = p.def;
      if (st.state === 'up') {
        p.g.position.copy(p.rest);
        p.g.rotation.set(0, 0, 0);
        p.bits.forEach((b) => { b.position.copy(b.userData.home); b.rotation.set(0, 0, 0); });
        p.puddleMat.opacity = 0; p.landedAt = null; p.mark.material.opacity = 0;
        p.shards.forEach((m) => (m.visible = false));
        // a nervous little wobble before it goes: invites a nudge
        p.g.rotation.z = Math.sin(t * 2 + p.rest.x) * 0.012;
      } else if (st.state === 'fall') {
        const u = clamp01(st.t / 0.5);
        p.g.position.set(p.rest.x + (land.x - p.rest.x) * u, p.rest.y * (1 - u * u), p.rest.z + (land.y - p.rest.z) * u);
        p.g.rotation.set(u * 1.6, 0, u * 2.2);
        p.mark.material.opacity = 0.08 + 0.3 * u * u;
        p.mark.scale.setScalar(1.3 - 0.5 * u);
        // a faint streak of motion behind it
        if (Math.random() < 0.5) emit(p.g.position.x, p.g.position.y + 0.2, p.g.position.z, ['#ffffff', '#cfd6dd'], 1, { speed: 0.15, up: 0, size: 0.03, life: 0.25 });
      } else {
        if (p.landedAt == null) {
          p.landedAt = t;
          p.mark.material.opacity = 0;
          p.shards.forEach((m) => { m.visible = true; m.position.set(land.x, 0.1, land.y); });
          // the impact: a burst of dust and bits, a thump through the camera
          const colors = { cans: ['#c0392b', '#2e8b57', '#d4a017'], mug: ['#2fa4a9', '#ffffff'], plates: ['#f3efe6', '#4a78b5', '#ffffff'], jar: ['#d9b27a', '#c68642', '#ffffff'], glass: ['#bfe3ff', '#ffffff', '#7ab8ff'] }[p.def.kind] || ['#ffffff'];
          emit(land.x, 0.08, land.y, colors, 16, { speed: 1.6, up: 2.0, size: 0.05, life: 0.8 });
          emit(land.x, 0.05, land.y, ['#d9cfbb', '#bfb49d'], 8, { speed: 0.8, up: 0.5, size: 0.09, life: 0.9 });
          kick(p.def.noise / 100, land.x, land.y);
        }
        const s = t - p.landedAt;
        const bounce = Math.abs(Math.sin(s * 13)) * 0.22 * Math.exp(-s * 6);
        p.g.position.set(land.x, bounce, land.y);
        p.g.rotation.set(1.6, 0, 2.2 + Math.sin(s * 8) * 0.12 * Math.exp(-s * 3));
        p.bits.forEach((b) => {
          const e = ease(s / 0.7);
          b.position.set(b.userData.home.x + b.userData.dx * e, b.userData.home.y * (1 - e) + 0.12 * e, b.userData.home.z + b.userData.dz * e);
          b.rotation.set(0, b.userData.sp * e, 0);
        });
        p.puddleMat.opacity = 0.5 * ease(s / 0.9) * (1 - clamp01((s - 25) / 20));
        p.puddle.scale.setScalar(0.3 + 0.9 * ease(s / 1.1));
        for (const m of p.shards) {
          const d = m.userData, tt = Math.min(s, 0.9);
          m.position.set(land.x + d.vx * tt, Math.max(0.03, 0.1 + d.vy * tt - 5.5 * tt * tt), land.y + d.vz * tt);
          m.rotation.set(d.spin * tt, d.spin * tt * 0.6, 0);
        }
      }
    }
  });

  // ------------------------------------------------------------------ door that swings open when the human comes in
  const door = room && room.doorPivot;
  let doorOpen = 0;
  if (door) {
    updaters.push((gm, t, dt) => {
      const h = gm.human;
      const d = h.present ? Math.hypot(h.x / TILE - (DOOR_TILE.x + 1), h.y / TILE - (ROWS - 1)) : 99;
      const target = d < 3.6 ? 1 : 0;
      doorOpen += (target - doorOpen) * Math.min(1, dt * 3.5);
      door.rotation.y = doorOpen * 1.45;
    });
  }

  // ------------------------------------------------------------------ moonlight shaft + floating dust
  {
    const v = (x, y, z) => [x, y, z];
    const win = [v(1.1, 2.9, 8.0), v(1.1, 5.5, 8.0), v(1.1, 5.5, 11.0), v(1.1, 2.9, 11.0)];
    const flr = [v(13.5, 0.05, 8.6), v(13.5, 0.05, 8.6), v(13.5, 0.05, 11.6), v(13.5, 0.05, 11.6)];
    const pos = [], col = [];
    const quad = (a, b, c, d) => [a, b, c, a, c, d].forEach((p, i) => { pos.push(...p); });
    // 4 side faces between window frame and floor patch
    const faces = [[0, 1], [1, 2], [2, 3], [3, 0]];
    faces.forEach(([i, j]) => {
      quad(win[i], win[j], flr[j], flr[i]);
      // window end bright, floor end almost dark
      [[0.045, 0.06, 0.1], [0.045, 0.06, 0.1], [0.0, 0.002, 0.008], [0.045, 0.06, 0.1], [0.0, 0.002, 0.008], [0.0, 0.002, 0.008]].forEach((c) => col.push(...c));
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const shaft = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    shaft.renderOrder = 4;
    group.add(shaft);
    // dust motes drifting inside it
    const N = 70, r = rng(5);
    const base = new Float32Array(N * 3), ph = new Float32Array(N);
    const arr = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { base[i * 3] = r(); base[i * 3 + 1] = r(); base[i * 3 + 2] = r(); ph[i] = r() * 6.28; }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const motes = new THREE.Points(dg, new THREE.PointsMaterial({ map: dot, size: 0.09, color: '#cfe0ff', transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    motes.frustumCulled = false;
    group.add(motes);
    updaters.push((gm, t) => {
      const a = 1 - gm.light; // moon shaft fades once the lights are on
      shaft.visible = a > 0.02;
      shaft.material.opacity = a;
      motes.material.opacity = 0.75 * a;
      for (let i = 0; i < N; i++) {
        const u = base[i * 3];
        const x = 1.2 + u * 11.6;
        const yTop = 5.5 - (5.45 * u), yBot = 2.9 - (2.85 * u);
        const y = yBot + (yTop - yBot) * base[i * 3 + 1] + Math.sin(t * 0.5 + ph[i]) * 0.12;
        const z = (8.0 + 0.6 * u) + (3.0) * base[i * 3 + 2] + Math.cos(t * 0.4 + ph[i]) * 0.15;
        arr[i * 3] = x + Math.sin(t * 0.3 + ph[i]) * 0.15; arr[i * 3 + 1] = Math.max(0.1, y); arr[i * 3 + 2] = z;
      }
      dg.attributes.position.needsUpdate = true;
    });
  }

  // ------------------------------------------------------------------ light cones under the ceiling lamps
  const cones = [[12, 9], [28, 11]].map(([fx, fz]) => {
    const g = new THREE.ConeGeometry(3.6, WALL_H - 0.6, 32, 1, true);
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = g.attributes.position.getY(i); // +h/2 at the apex, -h/2 at the floor
      const k = clamp01((y / (WALL_H - 0.6)) + 0.5);
      cols[i * 3] = 0.2 * k * k; cols[i * 3 + 1] = 0.16 * k * k; cols[i * 3 + 2] = 0.1 * k * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    m.position.set(fx, (WALL_H - 0.6) / 2 + 0.05, fz);
    m.renderOrder = 4;
    group.add(m);
    return m;
  });
  updaters.push((gm) => cones.forEach((c) => { c.visible = gm.light > 0.03; c.material.opacity = gm.light * 0.85; }));

  // ------------------------------------------------------------------ wall clock that follows the night
  {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#f4efe3'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();
    x.strokeStyle = '#2a2018'; x.lineWidth = 8; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.stroke();
    x.fillStyle = '#2a2018'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) x.fillText(String(h), 128 + Math.sin((h * Math.PI) / 6) * 92, 128 - Math.cos((h * Math.PI) / 6) * 92);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const clock = new THREE.Group();
    clock.position.set(COLS - 1.06, 5.4, 6.5);
    clock.rotation.y = -Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    face.receiveShadow = true;
    clock.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 10, 40), std('#6b4226', { roughness: 0.5 }));
    rim.position.z = 0.01; clock.add(rim);
    const hand = (len, w, color) => {
      const p = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.015), new THREE.MeshStandardMaterial({ color }));
      m.position.y = len / 2 - 0.05; p.add(m); p.position.z = 0.03; clock.add(p); return p;
    };
    const hHand = hand(0.34, 0.045, '#1c1814'), mHand = hand(0.5, 0.03, '#1c1814'), sHand = hand(0.54, 0.012, '#c0392b');
    group.add(clock);
    updaters.push((gm) => {
      const frac = clamp01(gm.time / Math.max(1, gm.duration));
      const mins = 23 * 60 + 30 + frac * 390; // 11:30 pm until 6 am
      hHand.rotation.z = -((mins / 60) % 12) / 12 * Math.PI * 2;
      mHand.rotation.z = -(mins % 60) / 60 * Math.PI * 2;
      sHand.rotation.z = -Math.floor(gm.time % 60) / 60 * Math.PI * 2;
    });
  }

  // ------------------------------------------------------------------ curtains at the window
  {
    const mat = new THREE.MeshStandardMaterial({ color: '#8c3b3b', roughness: 0.95, side: THREE.DoubleSide });
    const mk = (z0, z1) => {
      const g = new THREE.PlaneGeometry(z1 - z0, 3.6, 16, 14);
      g.rotateY(Math.PI / 2); // plane now lies in the y/z plane
      const m = new THREE.Mesh(g, mat);
      m.position.set(1.16, 4.4, (z0 + z1) / 2);
      m.castShadow = true;
      group.add(m);
      return { m, base: g.attributes.position.array.slice() };
    };
    const left = mk(7.5, 9.0), right = mk(10.0, 11.5);
    const rod = cyl(0.04, 0.04, 4.6, std('#b89a5a', { metalness: 0.8, roughness: 0.4 }), 1.14, 6.25, 9.5, 10);
    rod.rotation.x = Math.PI / 2;
    group.add(rod);
    updaters.push((gm, t) => {
      const wind = 0.5 + 0.5 * Math.sin(t * 0.37);
      for (const c of [left, right]) {
        const p = c.m.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const bx = c.base[i * 3], by = c.base[i * 3 + 1], bz = c.base[i * 3 + 2];
          const hang = clamp01((1.8 - by) / 3.6); // 0 at the rod, 1 at the hem
          p.setX(i, bx + Math.sin(bz * 9 + 1) * 0.045 + Math.sin(bz * 5 + t * 1.2) * 0.05 * hang * (0.4 + wind));
        }
        p.needsUpdate = true;
        c.m.geometry.computeVertexNormals();
      }
    });
  }

  // ------------------------------------------------------------------ windowsill with a plant
  {
    group.add(box(0.8, 0.07, 3.3, std('#c9b18c'), 1.4, 2.88, 9.5));
    const plant = new THREE.Group();
    plant.position.set(1.45, 2.92, 9.0);
    plant.add(cyl(0.2, 0.15, 0.3, std('#b5603a', { roughness: 0.85 }), 0, 0.15, 0, 16));
    plant.add(cyl(0.19, 0.19, 0.03, std('#3b2a1a'), 0, 0.3, 0, 16));
    const leafMat = std('#3f8f4a', { roughness: 0.6 });
    const leaves = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const L = new THREE.Group();
      const leaf = sphere(0.1, leafMat, 0.55, 2.6, 0.25, 0, 0.3, 0);
      leaf.position.y = 0.32;
      L.add(leaf);
      L.position.y = 0.3;
      L.rotation.set(Math.sin(a) * 0.55, a, Math.cos(a) * 0.55);
      plant.add(L);
      leaves.push({ L, a });
    }
    group.add(plant);
    updaters.push((gm, t) => leaves.forEach(({ L, a }) => { L.rotation.x = Math.sin(a) * 0.55 + Math.sin(t * 0.9 + a * 2) * 0.035; L.rotation.z = Math.cos(a) * 0.55 + Math.cos(t * 0.8 + a) * 0.035; }));
  }

  // ------------------------------------------------------------------ kettle on the stove with steam
  {
    const kx = 13.1, kz = 1.64;
    const k = new THREE.Group();
    k.position.set(kx, 3.0, kz);
    const steel = std('#c7ccd2', { metalness: 0.9, roughness: 0.22 });
    k.add(cyl(0.3, 0.38, 0.5, steel, 0, 0.27, 0, 24));
    k.add(cyl(0.21, 0.3, 0.12, steel, 0, 0.58, 0, 24));
    k.add(cyl(0.05, 0.05, 0.1, std('#222'), 0, 0.68, 0, 10));
    const spout = cyl(0.04, 0.07, 0.34, steel, 0.4, 0.5, 0, 10);
    spout.rotation.z = -0.8;
    k.add(spout);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 20, Math.PI), std('#222'));
    handle.position.set(-0.05, 0.6, 0);
    k.add(handle);
    group.add(k);
    const N = 9;
    const puffs = Array.from({ length: N }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
      group.add(s);
      return { s, off: i / N };
    });
    updaters.push((gm, t) => {
      const boil = gm.human.present ? 1 : 0.35;
      for (const p of puffs) {
        const a = (t * 0.55 + p.off) % 1;
        p.s.position.set(kx + 0.55 + a * 0.5 + Math.sin(a * 6 + p.off * 9) * 0.08, 3.55 + a * 1.8, kz + Math.sin(a * 4 + p.off * 5) * 0.1);
        const sc = 0.15 + a * 0.75;
        p.s.scale.set(sc, sc, 1);
        p.s.material.opacity = Math.sin(a * Math.PI) * 0.42 * boil;
      }
    });
  }

  // ------------------------------------------------------------------ utensil rail above the stove
  {
    const rail = cyl(0.03, 0.03, 3.2, std('#aeb4ba', { metalness: 0.9, roughness: 0.25 }), 14, 4.15, 1.14, 10);
    rail.rotation.z = Math.PI / 2;
    group.add(rail);
    const items = [];
    const hang = (x, len, make) => {
      const p = new THREE.Group();
      p.position.set(x, 4.15, 1.17);
      make(p, len);
      group.add(p);
      items.push({ p, ph: x * 1.7 });
    };
    const steel = std('#b9bfc6', { metalness: 0.9, roughness: 0.28 });
    const wood = std('#a9743f', { roughness: 0.7 });
    hang(12.8, 0.7, (p) => { p.add(cyl(0.02, 0.02, 0.55, steel, 0, -0.28, 0, 8)); p.add(sphere(0.1, steel, 1, 0.7, 0.6, 0, -0.62, 0)); }); // ladle
    hang(13.5, 0.6, (p) => { p.add(cyl(0.02, 0.02, 0.5, wood, 0, -0.25, 0, 8)); p.add(box(0.16, 0.22, 0.02, wood, 0, -0.62, 0)); }); // spatula
    hang(14.2, 0.6, (p) => { p.add(cyl(0.02, 0.02, 0.4, steel, 0, -0.2, 0, 8)); p.add(sphere(0.11, steel, 0.8, 1.2, 0.8, 0, -0.55, 0)); }); // whisk
    hang(15.0, 0.6, (p) => { p.add(cyl(0.02, 0.02, 0.5, wood, 0, -0.25, 0, 8)); p.add(cyl(0.12, 0.12, 0.03, wood, 0, -0.63, 0, 16)); }); // spoon
    let shake = 0;
    updaters.push((gm, t, dt) => {
      let target = 0.02;
      const h = gm.human;
      if (h.present) { const d = Math.hypot(h.x / TILE - 14, h.y / TILE - 3); target = Math.max(target, clamp01(1 - d / 7) * 0.2); }
      shake += (target - shake) * Math.min(1, dt * 3);
      items.forEach(({ p, ph }) => { p.rotation.z = Math.sin(t * 2.1 + ph) * (0.03 + shake); p.rotation.x = Math.cos(t * 1.6 + ph) * (0.02 + shake * 0.6); });
    });
  }

  // ------------------------------------------------------------------ dripping tap with ripples
  {
    const drop = sphere(0.035, new THREE.MeshPhysicalMaterial({ color: '#bfe3ff', roughness: 0.05, transparent: true, opacity: 0.85 }), 0.8, 1.3, 0.8, 20, 4, 1.72);
    drop.castShadow = false;
    group.add(drop);
    const ripples = [0, 1].map(() => {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      r.rotation.x = -Math.PI / 2;
      r.position.set(20, 3.06, 1.72);
      group.add(r);
      return r;
    });
    updaters.push((gm, t) => {
      const T = 3.3, a = (t % T) / T;
      const fall = clamp01((a - 0.55) / 0.12);
      drop.visible = a > 0.35 && a < 0.67;
      drop.scale.set(0.8, 0.8 + (a < 0.55 ? (a - 0.35) * 4 : 0.7), 0.8);
      drop.position.y = a < 0.55 ? 3.97 - (a - 0.35) * 0.4 : 4.05 - (4.05 - 3.1) * fall * fall;
      ripples.forEach((r, i) => {
        const s = clamp01((a - 0.67 - i * 0.07) / 0.3);
        r.scale.setScalar(1 + s * 9);
        r.material.opacity = s > 0 && s < 1 ? 0.5 * (1 - s) : 0;
      });
    });
  }

  // ------------------------------------------------------------------ fruit flies around the fruit basket
  {
    const N = 7, arr = new Float32Array(N * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.045, color: '#1a1410', transparent: true, opacity: 0.9, sizeAttenuation: true }));
    pts.frustumCulled = false;
    group.add(pts);
    updaters.push((gm, t) => {
      for (let i = 0; i < N; i++) {
        const sp = 1.5 + i * 0.37, rr = 0.45 + (i % 3) * 0.22;
        arr[i * 3] = 7 + Math.cos(t * sp + i) * rr + Math.sin(t * 3.1 + i * 2) * 0.12;
        arr[i * 3 + 1] = 1.3 + Math.sin(t * sp * 0.7 + i * 1.3) * 0.35;
        arr[i * 3 + 2] = 15 + Math.sin(t * sp + i) * rr + Math.cos(t * 2.3 + i) * 0.12;
      }
      g.attributes.position.needsUpdate = true;
    });
  }

  // ------------------------------------------------------------------ ways up to the counter: dish towel, power cord, open drawers
  {
    const wood = std('#8a5a32', { roughness: 0.7 });
    const woodDark = std('#5a3a1e', { roughness: 0.8 });
    const brass = std('#b89a5a', { metalness: 0.85, roughness: 0.35 });
    const spots = {};
    for (const sp of CLIMB_SPOTS) spots[sp.id] = sp;

    // a striped dish towel hung over the worktop edge
    {
      const sp = spots.towel;
      const c = document.createElement('canvas');
      c.width = 64; c.height = 256;
      const x = c.getContext('2d');
      x.fillStyle = '#f3efe4'; x.fillRect(0, 0, 64, 256);
      x.fillStyle = '#c0392b';
      for (const y of [30, 44, 216, 230]) x.fillRect(0, y, 64, 6);
      x.fillStyle = 'rgba(0,0,0,0.05)';
      for (let i = 0; i < 256; i += 4) x.fillRect(0, i, 64, 1);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(0.62, 2.5, 4, 14);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide });
      const towel = new THREE.Mesh(geo, mat);
      towel.position.set(sp.x, 3.14 - 1.25, 3.2);
      towel.castShadow = true;
      group.add(towel);
      const topLip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.5), mat);
      topLip.position.set(sp.x, 3.17, 2.93);
      group.add(topLip);
      const base = geo.attributes.position.array.slice();
      updaters.push((gm, t) => {
        const climbing = gm.rats.some((r) => r.climb && Math.hypot(r.x / TILE - sp.x, r.y / TILE - sp.y) < 1.6) ? 1 : 0;
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const by = base[i * 3 + 1]; // +1.25 at the top, -1.25 at the hem
          const hang = (1.25 - by) / 2.5;
          p.setZ(i, Math.sin(by * 3 + t * 1.3) * 0.025 * hang + (climbing ? Math.sin(t * 9 + by * 4) * 0.05 * hang : 0) + hang * hang * 0.07);
        }
        p.needsUpdate = true;
      });
    }

    // a power cord dangling from the microwave down to its wall socket
    {
      const sp = spots.cord;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sp.x, 3.2, 2.9), new THREE.Vector3(sp.x, 3.1, 3.25), new THREE.Vector3(sp.x + 0.02, 2.2, 3.34),
        new THREE.Vector3(sp.x - 0.03, 1.1, 3.38), new THREE.Vector3(sp.x + 0.1, 0.25, 3.5), new THREE.Vector3(sp.x + 0.3, 0.05, 3.85),
      ]);
      const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.045, 8), std('#1d1d20', { roughness: 0.6 }));
      cord.castShadow = true;
      group.add(cord);
      const plug = box(0.18, 0.1, 0.24, std('#e9e5da', { roughness: 0.5 }), sp.x + 0.32, 0.06, 3.98);
      group.add(plug);
    }

    // three drawers pulled out like stairs under the left cupboards
    {
      const sp = spots.drawers;
      [[0.6, 1.0], [1.45, 0.7], [2.3, 0.4]].forEach(([yc, depth]) => {
        const dz = 3.0 + depth;
        group.add(box(1.3, 0.5, depth, wood, sp.x, yc, 3.0 + depth / 2));
        group.add(box(1.3, 0.5, 0.05, woodDark, sp.x, yc, dz));      // drawer front
        group.add(box(0.5, 0.04, 0.05, brass, sp.x, yc, dz + 0.05)); // handle
        group.add(box(1.16, 0.02, depth - 0.1, std('#3b2a1a', { roughness: 1 }), sp.x, yc + 0.255, 3.0 + depth / 2)); // dark inside
      });
    }

    // soft pulsing rings on the floor show where a rat can start a climb
    const rings = CLIMB_SPOTS.map((sp) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: '#ffe9a6', transparent: true, opacity: 0, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(sp.x, 0.03, sp.y + 0.1);
      m.renderOrder = 3;
      group.add(m);
      return { m, sp };
    });
    updaters.push((gm, t) => {
      const me = gm.rats.find((r) => r.controller === gm.localSlot && r.state === 'active' && !r.lvl && !r.climb);
      for (const { m, sp } of rings) {
        const d = me ? Math.hypot(me.x / TILE - sp.x, me.y / TILE - sp.y) : 99;
        const k = Math.max(0, Math.min(1, (5 - d) / 3));
        m.material.opacity = k * (0.35 + 0.25 * Math.sin(t * 3));
        m.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
        m.visible = m.material.opacity > 0.01;
      }
    });
  }

  return {
    update(gm, t, dt) { for (const u of updaters) u(gm, t, dt); },
    dispose() { root.remove(group); },
  };
}
