import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  floorMaterial, furMaterial, flannelMaterial, skinMaterial, woodMaterial, steelMaterial, graniteMaterial, paintMaterial, satinMaterial, backsplashMaterial, rugMaterial,
} from './materials';
import { TILE, COLS, ROWS, WALL, SOLID, UNDER, FLOOR, DOOR_TILE } from './constants';
import { FOOD } from './food';
import { tileAt } from './map';
import { foodMesh } from './food3d';
import { INTERACT_RANGE, distToRect } from './engine';

// World units: 1 unit = 1 tile (32px in the simulation). A rat is ~0.7 long, a human ~6 tall —
// everything is built at rat scale so the kitchen feels huge from the rat's eyes.
const U = (px) => px / TILE;
const WALL_H = 7.5;
const HEIGHTS = { counter: 3, sink: 3, stove: 3, microwave: 3, cupboard: 3, fridge: 6.6, pantry: 6.2, trash: 2.4 };
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

// ---------- small helpers ----------
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function sphere(r, mat, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const emojiCache = new Map();
function emojiTexture(e) {
  if (emojiCache.has(e)) return emojiCache.get(e);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.font = `100px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, 64, 72);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  emojiCache.set(e, t);
  return t;
}
function emojiSprite(e, size = 0.45) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(e), transparent: true }));
  s.scale.set(size, size, 1);
  s.userData.emoji = e;
  return s;
}
function setEmoji(s, e, size) {
  if (s.userData.emoji !== e) {
    s.material.map = emojiTexture(e);
    s.userData.emoji = e;
  }
  if (size) s.scale.set(size, size, 1);
}

/** A billboard text label that only redraws when its content changes. */
function textSprite(height = 0.42, { depthTest = true } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest, depthWrite: false }));
  s.scale.set(height * 4, height, 1);
  s.renderOrder = 10;
  let key = '';
  s.userData.set = (text, { color = '#fff', bg = 'rgba(0,0,0,0.6)', bar = null, barColor = '#7cf07c', weight = 700, size = 46 } = {}) => {
    const k = `${text}|${color}|${bg}|${bar == null ? '' : Math.round(bar * 25)}|${weight}|${size}`;
    if (k === key) return;
    key = k;
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = `${weight} ${size}px system-ui, -apple-system, ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.min(500, ctx.measureText(text).width + 36);
    if (bg) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(256 - w / 2, 8, w, bar == null ? 72 : 108, 18);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 46, 480);
    if (bar != null) {
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(256 - w / 2 + 18, 88, w - 36, 16);
      ctx.fillStyle = barColor;
      ctx.fillRect(256 - w / 2 + 18, 88, (w - 36) * Math.min(1, bar), 16);
    }
    tex.needsUpdate = true;
  };
  return s;
}

/** Circular alert meter: fills yellow → red with a '?', becomes a red '!' when chasing. */
function meterSprite(size = 0.9) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  s.scale.set(size, size, 1);
  s.renderOrder = 20;
  let key = '';
  s.userData.set = (level, chase) => {
    const k = chase ? 'chase' : Math.round(level * 30);
    if (k === key) return;
    key = k;
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = chase ? 'rgba(170,20,20,0.92)' : 'rgba(10,8,6,0.65)';
    ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.fill();
    const col = chase ? '#ffffff' : level < 0.5 ? '#ffd34d' : level < 0.8 ? '#ff9b2e' : '#ff4d3a';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(64, 64, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (chase ? 1 : level)); ctx.stroke();
    ctx.fillStyle = chase ? '#fff' : col;
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chase ? '!' : '?', 64, 68);
    tex.needsUpdate = true;
  };
  return s;
}

/** Pulsing ring on the floor marking where the human is searching. */
function searchRing() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.6, 48), new THREE.MeshBasicMaterial({ color: '#ff9b2e', transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), new THREE.MeshBasicMaterial({ color: '#ff9b2e', transparent: true, opacity: 0.12, depthWrite: false, fog: false }));
  for (const m of [ring, fill]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 3; g.add(m); }
  g.userData = { ring, fill };
  g.visible = false;
  return g;
}

// ---------- joints: one animation path for Blender and built-in models ----------
const _q = new THREE.Quaternion();
const AX_Y = new THREE.Vector3(0, 1, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);
const TROT = [0, Math.PI, Math.PI, 0]; // front-left, front-right, back-left, back-right: diagonal pairs move together
const joint = (node) => (node ? { node, q0: node.quaternion.clone(), p0: node.position.clone() } : null);
function swing(j, axis, angle) {
  if (j) j.node.quaternion.copy(j.q0).multiply(_q.setFromAxisAngle(axis, angle));
}
function shift(j, dx, dy) {
  if (j) j.node.position.set(j.p0.x + dx, j.p0.y + dy, j.p0.z);
}
/** A pivot group at `root` holding a tube through `points` (given in model space). */
function tailPivot(points, radius, mat, seg = 16) {
  const root = points[0];
  const pivot = new THREE.Group();
  pivot.position.copy(root);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => p.clone().sub(root)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, 8), mat);
  m.castShadow = true;
  pivot.add(m);
  return pivot;
}

// ---------- creature models (procedural fallback; replaced by Blender .glb if present) ----------
function buildRat(color, belly) {
  const g = new THREE.Group();
  const fur = furMaterial(color);
  fur.name = 'Fur';
  const pink = std('#f0a9b4');
  const dark = std('#111', { roughness: 0.3 });
  g.add(sphere(1, fur, 0.34, 0.2, 0.2, -0.02, 0.2, 0));
  g.add(sphere(1, std(belly), 0.26, 0.12, 0.15, 0, 0.14, 0));
  g.add(sphere(1, fur, 0.17, 0.14, 0.13, 0.3, 0.25, 0));
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 14), fur);
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(0.48, 0.23, 0);
  g.add(snout);
  g.add(sphere(0.035, pink, 1, 1, 1, 0.58, 0.23, 0));
  for (const s of [-1, 1]) {
    g.add(sphere(0.03, dark, 1, 1, 1, 0.4, 0.3, s * 0.07));
    const ear = sphere(0.08, pink, 0.4, 1, 1, 0.26, 0.4, s * 0.1);
    g.add(ear);
  }
  const feet = [];
  for (const [lx, lz] of [[0.18, -0.13], [0.18, 0.13], [-0.2, -0.13], [-0.2, 0.13]]) {
    const l = sphere(0.05, pink, 1.3, 0.7, 1, lx, 0.04, lz);
    feet.push(joint(l));
    g.add(l);
  }
  const tail = tailPivot([
    new THREE.Vector3(-0.34, 0.18, 0), new THREE.Vector3(-0.55, 0.12, 0.05),
    new THREE.Vector3(-0.75, 0.06, -0.06), new THREE.Vector3(-0.95, 0.04, 0.04),
  ], 0.022, pink);
  g.add(tail);
  g.userData = { rig: { feet, tail: joint(tail), legs: [], arms: [] }, fur };
  return g;
}

function buildHuman() {
  const g = new THREE.Group();
  const skin = std('#f1c7a0');
  const pj = std('#4f6fb3');
  const pjLight = std('#7f9be0');
  const slipper = std('#d0506b');
  const hair = std('#4a2f1d');
  const legs = [];
  const arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0, 2.9, s * 0.32);
    hip.add(cyl(0.27, 0.24, 2.7, s > 0 ? pj : pjLight, 0, -1.35, 0));
    hip.add(box(0.85, 0.28, 0.45, slipper, 0.2, -2.78, 0));
    legs.push(hip);
    g.add(hip);
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 4.75, s * 0.78);
    shoulder.add(cyl(0.15, 0.13, 1.9, pj, 0, -0.95, 0));
    shoulder.add(sphere(0.17, skin, 1, 1, 1, 0, -1.95, 0));
    arms.push(shoulder);
    g.add(shoulder);
  }
  g.add(box(0.75, 2.1, 1.35, pj, 0, 3.9, 0));
  g.add(box(0.77, 0.1, 1.37, pjLight, 0, 3.3, 0));
  g.add(box(0.77, 0.1, 1.37, pjLight, 0, 4.2, 0));
  g.add(cyl(0.2, 0.2, 0.3, skin, 0, 5.05, 0));
  g.add(sphere(0.5, skin, 1, 1.1, 1, 0.05, 5.6, 0));
  g.add(sphere(0.52, hair, 1, 0.9, 1.04, -0.08, 5.75, 0));
  for (const s of [-1, 1]) g.add(sphere(0.06, std('#222'), 1, 1, 1, 0.48, 5.7, s * 0.18));
  g.userData = { rig: { legs: legs.map(joint), arms: arms.map(joint), feet: [] } };
  return g;
}

function buildVacuum() {
  // round robot vacuum: glossy body, rubber front bumper, laser turret, LED ring, spinning side brushes
  const g = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: '#25272c', roughness: 0.25, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.15 });
  const rubber = std('#0e0e10', { roughness: 0.9 });
  g.add(cyl(0.6, 0.61, 0.17, shell, 0, 0.12, 0, 48));
  g.add(cyl(0.58, 0.6, 0.03, shell, 0, 0.22, 0, 48));                   // bevelled top edge
  g.add(cyl(0.61, 0.61, 0.05, std('#16171a', { roughness: 0.6 }), 0, 0.05, 0, 48)); // underside skirt
  const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.615, 0.035, 10, 40, Math.PI * 0.95), rubber);
  bumper.rotation.x = -Math.PI / 2;
  bumper.rotation.z = -Math.PI * 0.475;
  bumper.position.y = 0.11;
  g.add(bumper);
  // laser distance sensor turret with a dark window band
  g.add(cyl(0.13, 0.14, 0.07, shell, -0.18, 0.27, 0, 32));
  g.add(cyl(0.135, 0.135, 0.025, new THREE.MeshPhysicalMaterial({ color: '#050608', roughness: 0.05, clearcoat: 1 }), -0.18, 0.27, 0, 32));
  g.add(cyl(0.12, 0.13, 0.015, shell, -0.18, 0.31, 0, 32));
  // LED status ring + power button
  const ledMat = new THREE.MeshStandardMaterial({ color: '#0a1a0e', emissive: '#30ff60', emissiveIntensity: 1.6 });
  const led = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 24), ledMat);
  led.rotation.x = -Math.PI / 2;
  led.position.set(0.22, 0.24, 0);
  g.add(led);
  g.add(cyl(0.045, 0.045, 0.012, std('#3a3d44', { roughness: 0.4, metalness: 0.4 }), 0.22, 0.238, 0, 20));
  // two side brushes at the front corners, three bristle arms each
  const brushes = [];
  for (const side of [-1, 1]) {
    const b = new THREE.Group();
    b.position.set(0.42, 0.015, side * 0.38);
    b.add(cyl(0.035, 0.035, 0.02, std('#444'), 0, 0, 0, 12));
    for (let k = 0; k < 3; k++) {
      const arm = box(0.2, 0.006, 0.01, std('#8b8f96', { roughness: 0.8 }), 0.1, 0, 0);
      const holder = new THREE.Group();
      holder.rotation.y = (k / 3) * Math.PI * 2;
      holder.add(arm);
      b.add(holder);
    }
    brushes.push(b);
    g.add(b);
  }
  g.userData = { eye: led, brushes };
  return g;
}

function buildCat() {
  const g = new THREE.Group();
  const fur = std('#e8923a', { roughness: 0.95 });
  const stripe = std('#b86418');
  g.add(sphere(1, fur, 0.62, 0.34, 0.32, 0, 0.75, 0));
  for (let i = -1; i <= 1; i++) g.add(sphere(1, stripe, 0.06, 0.3, 0.33, i * 0.2, 0.78, 0));
  const legs = [];
  for (const [lx, lz] of [[0.38, -0.17], [0.38, 0.17], [-0.38, -0.17], [-0.38, 0.17]]) {
    const l = new THREE.Group();
    l.position.set(lx, 0.6, lz);
    l.add(cyl(0.08, 0.07, 0.6, fur, 0, -0.3, 0));
    legs.push(l);
    g.add(l);
  }
  g.add(sphere(0.3, fur, 1, 0.9, 1, 0.68, 1.05, 0));
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), fur);
    ear.position.set(0.66, 1.33, s * 0.15);
    g.add(ear);
    g.add(sphere(0.05, std('#9be35c', { emissive: '#3a6a10' }), 1, 1, 1, 0.92, 1.1, s * 0.11));
  }
  const tail = tailPivot([
    new THREE.Vector3(-0.58, 0.8, 0), new THREE.Vector3(-0.9, 1.0, 0), new THREE.Vector3(-1.05, 1.45, 0.1), new THREE.Vector3(-0.95, 1.75, 0.2),
  ], 0.06, fur);
  g.add(tail);
  g.userData = { rig: { legs: legs.map(joint), arms: [], feet: [], tail: joint(tail) } };
  return g;
}

/** Wraps a loaded Blender model: centres it on the ground and scales it to `size` along `axis`. */
// Joint names the Blender script gives each model (see tools/blender/make_models.py)
const RIGS = {
  rat: { feet: ['FootFL', 'FootFR', 'FootBL', 'FootBR'], tail: 'Tail' },
  human: { legs: ['LegL', 'LegR'], arms: ['ArmL', 'ArmR'] },
  cat: { legs: ['LegFL', 'LegFR', 'LegBL', 'LegBR'], tail: 'Tail' },
};

/** Swap the flat Blender materials for the game's realistic ones, by material name. */
function dress(model, byName) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    for (const [re, make] of byName) if (re.test(o.material.name)) { o.material = make(o); break; }
  });
  return model;
}
/** Wrap texture coords around a limb/torso like a sleeve, so plaid runs continuously instead of in patches. */
function cylinderUV(geo) {
  if (geo.userData.cylUV) return;
  const p = geo.attributes.position;
  let cx = 0, cz = 0;
  for (let i = 0; i < p.count; i++) { cx += p.getX(i); cz += p.getZ(i); }
  cx /= p.count; cz /= p.count;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (Math.atan2(p.getZ(i) - cz, p.getX(i) - cx) / (Math.PI * 2) + 0.5) * 2.5;
    uv[i * 2 + 1] = p.getY(i) * 0.6;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.userData.cylUV = true;
}
const HUMAN_LOOK = [
  [/^pyjama/i, (o) => { cylinderUV(o.geometry); return flannelMaterial(); }],
  [/slipper/i, () => furMaterial('#a8414f')],
  [/hair/i, () => furMaterial('#3a2618')],
  [/skin/i, () => skinMaterial()],
];
const CAT_LOOK = [
  [/^fur/i, (o) => furMaterial('#d58a3c', !!o.geometry.attributes.color)], // tabby stripes come from the model's vertex colours
  [/stripe/i, () => furMaterial('#9a541c')],
  [/^eye/i, () => new THREE.MeshPhysicalMaterial({ color: '#b5c94a', roughness: 0.05, clearcoat: 1, emissive: '#3a4a08', emissiveIntensity: 0.6 })],
];

function normalizeModel(scene, size, axis = 'x', spec = {}) {
  const wrap = new THREE.Group();
  const m = scene.clone(true);
  const bb = new THREE.Box3().setFromObject(m);
  const dim = bb.getSize(new THREE.Vector3());
  const k = size / (dim[axis] || 1);
  m.scale.multiplyScalar(k);
  const c = bb.getCenter(new THREE.Vector3());
  m.position.set(-c.x * k, -bb.min.y * k, -c.z * k);
  m.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.material = o.material.clone();
    }
  });
  wrap.add(m);
  const pick = (names = []) => names.map((n) => joint(m.getObjectByName(n))).filter(Boolean);
  wrap.userData = {
    glb: true,
    inner: m,
    rig: { legs: pick(spec.legs), arms: pick(spec.arms), feet: pick(spec.feet), tail: spec.tail ? joint(m.getObjectByName(spec.tail)) : null },
  };
  return wrap;
}

const loader = new GLTFLoader();
const glbCache = {};
async function loadGlb(name) {
  if (name in glbCache) return glbCache[name];
  glbCache[name] = null;
  try {
    const res = await fetch(`/models/${name}.glb`, { method: 'HEAD' });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || type.includes('text/html')) return null;
    const gltf = await loader.loadAsync(`/models/${name}.glb`);
    glbCache[name] = gltf.scene;
  } catch {
    glbCache[name] = null;
  }
  return glbCache[name];
}

// ---------- kitchen ----------
function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#e3d3b4' : '#f4ead6';
      ctx.fillRect(x * 128, y * 128, 128, 128);
    }
  ctx.strokeStyle = 'rgba(120,95,60,0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(COLS / 2, ROWS / 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function frontOf(a) {
  // the side of the appliance that faces the room
  if (a.kind === 'pantry' || a.kind === 'trash') return { x: -1, z: 0 };
  if (a.y === 1) return { x: 0, z: 1 };
  return null; // free standing
}

/**
 * A shaker-style cabinet door hinged at its left edge (local x = 0): a slab with a raised frame
 * (rails + stiles) around a recessed centre panel, and a bar pull on two small posts.
 */
function makeDoor(w, h, mat, pullMat, { pullY = 0.55, pullLen = null, plain = false } = {}) {
  const pivot = new THREE.Group();
  pivot.add(box(w, h, 0.06, mat, w / 2, h / 2, 0.03));
  if (plain) return pivot; // e.g. fridge doors: smooth slab, handle added separately
  const fw = Math.min(0.2, w * 0.14); // frame width
  pivot.add(box(w, fw, 0.035, mat, w / 2, fw / 2, 0.075));            // bottom rail
  pivot.add(box(w, fw, 0.035, mat, w / 2, h - fw / 2, 0.075));        // top rail
  pivot.add(box(fw, h - fw * 2, 0.035, mat, fw / 2, h / 2, 0.075));     // hinge stile
  pivot.add(box(fw, h - fw * 2, 0.035, mat, w - fw / 2, h / 2, 0.075)); // handle stile
  const len = pullLen ?? Math.min(0.55, h * 0.28);
  const px = w - fw / 2, py = h * pullY;
  pivot.add(box(0.045, len, 0.045, pullMat, px, py, 0.16));             // bar pull
  for (const dy of [-len / 2 + 0.04, len / 2 - 0.04]) pivot.add(box(0.03, 0.03, 0.07, pullMat, px, py + dy, 0.12));
  return pivot;
}

function buildAppliance(a) {
  const g = new THREE.Group();
  const x = a.x, z = a.y, w = a.w, d = a.h;
  const cx = x + w / 2, cz = z + d / 2;
  const H = HEIGHTS[a.kind];
  const wood = woodMaterial('light');
  const darkWood = woodMaterial('dark');
  const top = graniteMaterial();
  const white = satinMaterial('#ece6da');
  const steel = steelMaterial();
  const brass = std('#b89a5a', { metalness: 0.85, roughness: 0.35 }); // brushed brass
  const doors = [];
  const extra = {};

  const counterBase = (frontMat) => {
    g.add(box(w, H - 0.4, d, frontMat, cx, 0.25 + (H - 0.4) / 2, cz));
    g.add(box(w + 0.1, 0.15, d + 0.15, top, cx, H - 0.075, cz + 0.05));
    g.add(box(w, 0.25, d - 0.15, std('#2d2620', { roughness: 0.9 }), cx, 0.125, cz - 0.075)); // recessed toe kick
  };
  // shaker-style cabinet fronts: a drawer on top, a panelled door below, steel bar handles, gaps between units
  const fronts = () => {
    const fz = z + d;
    const n = Math.max(1, Math.round(w / 1.8));
    const dw = w / n;
    const panel = satinMaterial('#f2ede3');
    const inner = satinMaterial('#e7e1d5');
    const handle = steelMaterial({ roughness: 0.25 });
    const gap = std('#6f695f', { roughness: 0.9 });
    const dh = H - 1.35, dy = 0.3 + dh / 2;
    for (let i = 0; i < n; i++) {
      const x0 = x + i * dw, mx = x0 + dw / 2;
      g.add(box(dw - 0.08, 0.5, 0.04, panel, mx, H - 0.5, fz + 0.02));            // drawer front
      g.add(box(0.6, 0.05, 0.06, handle, mx, H - 0.5, fz + 0.075));               // drawer handle
      g.add(box(dw - 0.08, dh, 0.04, panel, mx, dy, fz + 0.02));                  // door
      g.add(box(dw - 0.5, dh - 0.45, 0.03, inner, mx, dy, fz + 0.045));           // raised centre panel
      const hx = i % 2 ? x0 + 0.22 : x0 + dw - 0.22;
      g.add(box(0.05, 0.55, 0.06, handle, hx, dy + dh * 0.25, fz + 0.075));       // door handle
      if (i > 0) g.add(box(0.03, H - 0.55, 0.02, gap, x0, 0.25 + (H - 0.55) / 2, fz + 0.005));
    }
  };

  switch (a.kind) {
    case 'counter':
      counterBase(white);
      fronts();
      break;
    case 'cupboard': {
      counterBase(wood);
      const dw = w / 2 - 0.1;
      for (let i = 0; i < 2; i++) {
        const door = makeDoor(dw, H - 0.6, darkWood, brass);
        door.position.set(x + 0.1 + i * (dw + 0.0), 0.3, z + d + 0.01);
        if (i === 1) { door.position.x = x + w - 0.1; door.rotation.y = Math.PI; door.scale.z = -1; }
        g.add(door);
        doors.push({ pivot: door, base: door.rotation.y, sign: i === 1 ? 1 : -1 });
      }
      break;
    }
    case 'stove': {
      counterBase(std('#3a3a40'));
      const burners = [];
      for (const [bx, bz] of [[0.27, 0.32], [0.73, 0.32], [0.27, 0.72], [0.73, 0.72]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 24), std('#555', { emissive: '#000' }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x + w * bx, H + 0.02, z + d * bz);
        burners.push(ring);
        g.add(ring);
      }
      g.add(box(w - 0.2, 0.02, d - 0.2, std('#18181b', { roughness: 0.2 }), cx, H + 0.005, cz));
      // oven: door with a dark glass window, a steel handle bar, a warming drawer and control knobs
      const fz = z + d;
      g.add(box(w - 0.3, 1.85, 0.05, std('#1d1d21', { roughness: 0.3, metalness: 0.3 }), cx, 1.38, fz + 0.025));
      g.add(box(w - 1.2, 1.0, 0.03, new THREE.MeshPhysicalMaterial({ color: '#0b0c10', roughness: 0.05, metalness: 0.2, clearcoat: 1 }), cx, 1.3, fz + 0.06));
      g.add(box(w - 1.0, 0.07, 0.08, steelMaterial({ roughness: 0.2 }), cx, 2.12, fz + 0.14));
      for (const hx of [x + 0.5, x + w - 0.5]) g.add(box(0.06, 0.06, 0.12, steelMaterial(), hx, 2.12, fz + 0.08));
      g.add(box(w - 0.3, 0.38, 0.05, std('#26262b', { roughness: 0.35 }), cx, 0.25 + 0.2, fz + 0.025));
      for (let k = 0; k < 4; k++) {
        const knob = cyl(0.09, 0.1, 0.09, steelMaterial({ roughness: 0.3 }), x + 0.6 + k * ((w - 1.2) / 3), 2.58, fz + 0.06, 16);
        knob.rotation.x = Math.PI / 2;
        g.add(knob);
      }
      extra.burners = burners;
      break;
    }
    case 'sink': {
      counterBase(white);
      fronts();
      g.add(box(w - 1.2, 0.05, d - 0.9, std('#7d8a96', { metalness: 0.7, roughness: 0.3 }), cx, H + 0.01, cz + 0.1));
      const faucet = cyl(0.08, 0.08, 1.1, steel, cx, H + 0.55, z + 0.35);
      g.add(faucet);
      g.add(box(0.7, 0.12, 0.12, steel, cx, H + 1.05, z + 0.55));
      break;
    }
    case 'microwave': {
      counterBase(white);
      fronts();
      g.add(box(w - 0.3, 1.4, d - 0.5, std('#26262b', { roughness: 0.3 }), cx, H + 0.7, cz - 0.15));
      const win = box(w - 1.2, 0.9, 0.03, std('#3c4a52', { emissive: '#000' }), cx - 0.3, H + 0.7, cz + d / 2 - 0.4);
      g.add(win);
      g.add(box(0.5, 0.25, 0.03, std('#103010', { emissive: '#3cff7a', emissiveIntensity: 0.8 }), x + w - 0.5, H + 1.0, cz + d / 2 - 0.4));
      extra.window = win;
      break;
    }
    case 'fridge': {
      g.add(box(w - 0.1, H, d - 0.1, steel, cx, H / 2, cz - 0.05));
      const freezer = makeDoor(w - 0.2, H * 0.32, steel, steel, { plain: true });
      freezer.position.set(x + 0.1, H * 0.66, z + d);
      g.add(freezer);
      const main = makeDoor(w - 0.2, H * 0.62, steel, steel, { plain: true });
      main.position.set(x + 0.1, 0.05, z + d);
      g.add(main);
      main.add(box(0.12, 1.6, 0.15, std('#8e99a3', { metalness: 0.8 }), w - 0.5, H * 0.45, 0.15));
      freezer.add(box(0.12, 0.9, 0.15, std('#8e99a3', { metalness: 0.8 }), w - 0.5, H * 0.12, 0.15));
      doors.push({ pivot: main, base: 0, sign: -1, max: 1.6 });
      const inside = box(w - 0.5, H * 0.6, 0.05, std('#fffbe6', { emissive: '#fff4c2', emissiveIntensity: 0.6 }), cx, H * 0.32, z + d - 0.2);
      g.add(inside);
      extra.inside = inside;
      break;
    }
    case 'pantry': {
      g.add(box(w, H, d, darkWood, cx, H / 2, cz));
      const door = makeDoor(d - 0.2, H - 0.4, wood, brass);
      door.position.set(x - 0.01, 0.2, z + d - 0.1);
      door.rotation.y = Math.PI / 2;
      door.scale.z = -1; // mirror so the frame and pull face out into the room
      g.add(door);
      doors.push({ pivot: door, base: Math.PI / 2, sign: 1 });
      break;
    }
    case 'table': {
      const tw = woodMaterial('table', { roughness: 0.4 });
      g.add(box(w, 0.18, d, tw, cx, 2.6, cz));
      for (const [lx, lz] of [[x + 0.3, z + 0.3], [x + w - 0.3, z + 0.3], [x + 0.3, z + d - 0.3], [x + w - 0.3, z + d - 0.3]])
        g.add(cyl(0.13, 0.11, 2.6, darkWood, lx, 1.3, lz));
      for (const [px, pz] of [[0.2, 0.3], [0.8, 0.3], [0.2, 0.72], [0.8, 0.72]])
        g.add(cyl(0.45, 0.4, 0.05, white, x + w * px, 2.72, z + d * pz, 24));
      extra.itemY = 3.05;
      break;
    }
    case 'chair': {
      const cw = woodMaterial('dark');
      g.add(box(w, 0.12, d, cw, cx, 1.55, cz));
      for (const [lx, lz] of [[x + 0.1, z + 0.1], [x + w - 0.1, z + 0.1], [x + 0.1, z + d - 0.1], [x + w - 0.1, z + d - 0.1]])
        g.add(cyl(0.06, 0.06, 1.55, cw, lx, 0.78, lz, 8));
      const backX = a.id === 'chairL' ? x + 0.06 : x + w - 0.06;
      g.add(box(0.1, 1.6, d, cw, backX, 2.4, cz));
      break;
    }
    case 'fruit': {
      const basket = cyl(0.98, 0.72, 0.75, std('#b07a3c', { roughness: 1 }), cx, 0.375, cz, 24);
      g.add(basket);
      for (let i = 0; i < 4; i++) g.add(cyl(0.99 - i * 0.07, 0.99 - i * 0.07, 0.03, std('#7c5222'), cx, 0.1 + i * 0.2, cz, 24));
      extra.itemY = 0.95;
      break;
    }
    case 'veg': {
      const crate = std('#c49a5e', { roughness: 1 });
      for (const sy of [0.1, 0.9, 1.7]) g.add(box(w, 0.1, d, crate, cx, sy, cz));
      for (const [px, pz] of [[x + 0.06, z + 0.06], [x + w - 0.06, z + 0.06], [x + 0.06, z + d - 0.06], [x + w - 0.06, z + d - 0.06]])
        g.add(box(0.12, 1.8, 0.12, std('#8a6532'), px, 0.9, pz));
      extra.itemY = 1.2;
      break;
    }
    case 'trash': {
      g.add(cyl(0.85, 0.75, H, steelMaterial({ color: '#9aa3ab' }), cx, H / 2, cz, 32));
      g.add(cyl(0.9, 0.9, 0.12, steelMaterial(), cx, H + 0.06, cz, 32));
      g.add(box(0.4, 0.2, 0.15, std('#4c535a'), cx, H + 0.2, cz));
      break;
    }
    default:
      break;
  }
  return { group: g, doors, ...extra };
}

function buildRoom(scene) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), floorMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(COLS / 2, 0, ROWS / 2);
  floor.receiveShadow = true;
  g.add(floor);
  // rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.8), rugMaterial());
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(19, 0.01, 11);
  rug.receiveShadow = true;
  g.add(rug);

  const wallMat = paintMaterial('#d6cab0');
  const base = woodMaterial('dark');
  g.add(box(1, WALL_H, ROWS, wallMat, 0.5, WALL_H / 2, ROWS / 2));
  g.add(box(1, WALL_H, ROWS, wallMat, COLS - 0.5, WALL_H / 2, ROWS / 2));
  g.add(box(COLS, WALL_H, 1, wallMat, COLS / 2, WALL_H / 2, 0.5));
  g.add(box(COLS, WALL_H, 1, wallMat, COLS / 2, WALL_H / 2, ROWS - 0.5));
  // baseboards
  g.add(box(0.06, 0.35, ROWS - 2, base, 1.03, 0.175, ROWS / 2));
  g.add(box(0.06, 0.35, ROWS - 2, base, COLS - 1.03, 0.175, ROWS / 2));
  g.add(box(COLS - 2, 0.35, 0.06, base, COLS / 2, 0.175, ROWS - 1.03));
  // tiled backsplash and upper cabinets above the counters
  g.add(box(COLS - 2, 1.4, 0.04, backsplashMaterial(), COLS / 2, 3.7, 1.02));
  // upper wall cabinets: carcass + a pair of shaker doors each, pulls near the bottom edge
  const upper = woodMaterial('upper');
  const pull = std('#b89a5a', { metalness: 0.85, roughness: 0.35 });
  for (let x = 1; x < 33; x += 4) {
    g.add(box(3.9, 2.2, 0.95, upper, x + 2, 5.8, 1.475));
    for (let i = 0; i < 2; i++) {
      const door = makeDoor(1.9, 2.1, upper, pull, { pullY: 0.16, pullLen: 0.4 });
      if (i === 0) door.position.set(x + 0.06, 4.75, 1.96);
      else { door.position.set(x + 3.94, 4.75, 1.96); door.rotation.y = Math.PI; door.scale.z = -1; }
      g.add(door);
    }
  }
  // ceiling (faces down, so the overhead camera still sees in) with two recessed lights
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), paintMaterial('#e8e2d4', [8, 4]));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(COLS / 2, WALL_H - 0.5, ROWS / 2);
  g.add(ceil);
  const fixtures = [[12, 9], [28, 11]].map(([fx, fz]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32), new THREE.MeshStandardMaterial({ color: '#fff7e8', emissive: '#ffe3b5', emissiveIntensity: 0 }));
    m.rotation.x = Math.PI / 2;
    m.position.set(fx, WALL_H - 0.52, fz);
    g.add(m);
    return m;
  });
  // window with moonlight on the left wall
  const win = box(0.05, 2.6, 3, std('#1b2b4a', { emissive: '#2a4a8a', emissiveIntensity: 0.5 }), 1.02, 4.2, 9.5);
  g.add(win);
  g.add(box(0.08, 2.8, 0.12, std('#c9b18c'), 1.04, 4.2, 9.5));
  g.add(box(0.08, 0.12, 3.1, std('#c9b18c'), 1.04, 4.2, 9.5));
  // door
  const door = box(2, 5.6, 0.1, std('#9c6b3f'), DOOR_TILE.x + 1, 2.8, ROWS - 1.03);
  g.add(door);
  g.add(sphere(0.1, std('#e6c15a', { metalness: 0.8 }), 1, 1, 1, DOOR_TILE.x + 1.7, 2.7, ROWS - 1.12));
  scene.add(g);
  return { group: g, win, fixtures };
}

// ---------- contact shadows (fake ambient occlusion) ----------
const shadowTexCache = new Map();
function shadowTex(key, w, h, draw) {
  if (!shadowTexCache.has(key)) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    shadowTexCache.set(key, t);
  }
  return shadowTexCache.get(key);
}
const shadowMat = (map, opacity) => new THREE.MeshBasicMaterial({
  map, color: '#000', transparent: true, opacity, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});
/** Soft dark halo around an object's footprint where it meets the floor. */
function aoDecal(x, z, w, h, margin = 0.5, opacity = 0.55) {
  const W = w + margin * 2, H = h + margin * 2;
  const px = 48; // texels per unit
  const tw = Math.min(1024, Math.ceil(W * px)), th = Math.min(1024, Math.ceil(H * px));
  const map = shadowTex(`ao${W.toFixed(2)}x${H.toFixed(2)}`, tw, th, (ctx, cw, ch) => {
    const mx = (margin / W) * cw, my = (margin / H) * ch;
    ctx.filter = `blur(${Math.round(mx * 0.45)}px)`;
    ctx.fillStyle = '#fff';
    ctx.fillRect(mx * 0.55, my * 0.55, cw - mx * 1.1, ch - my * 1.1);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), shadowMat(map, opacity));
  m.material.alphaMap = map;
  m.rotation.x = -Math.PI / 2;
  m.position.set(x + w / 2, 0.013, z + h / 2);
  m.renderOrder = 1;
  return m;
}
/** Small soft round shadow for creatures and loose objects. */
function blobShadow(rx, rz, opacity = 0.4) {
  const map = shadowTex('blob', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const mat = shadowMat(map, opacity);
  mat.alphaMap = map;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.y = 0.016;
  m.renderOrder = 1;
  return m;
}
/** Darkening along the base of the four walls. */
function wallAO() {
  const map = shadowTex('wallao', 8, 64, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 64);
  });
  const group = new THREE.Group();
  const strip = (len, cx, cz, rotY) => {
    const mat = shadowMat(map, 0.55);
    mat.alphaMap = map;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.8), mat);
    m.rotation.set(-Math.PI / 2, 0, rotY);
    m.position.set(cx, 0.012, cz);
    m.renderOrder = 1;
    group.add(m);
  };
  // v=0 (dark) sits against the wall
  strip(COLS - 2, COLS / 2, 1.4, 0);                  // top wall (dark edge toward -z)
  strip(COLS - 2, COLS / 2, ROWS - 1.4, Math.PI);     // bottom wall
  strip(ROWS - 2, 1.4, ROWS / 2, Math.PI / 2);        // left wall (dark edge toward -x)
  strip(ROWS - 2, COLS - 1.4, ROWS / 2, -Math.PI / 2); // right wall
  return group;
}

// ---------- lived-in floor: crumbs, stains, dust bunnies ----------
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function floorDetails(grid) {
  const g = new THREE.Group();
  const r = seeded(2024);
  const walkable = (x, z) => {
    const t = tileAt(grid, Math.floor(x), Math.floor(z));
    return t === FLOOR || t === UNDER;
  };
  // where mess collects: [x, z, radius, weight]
  const hotspots = [[19, 11, 4.5, 4], [14, 3.6, 2.2, 3], [20, 3.6, 2, 2], [25.5, 3.6, 1.8, 2], [36, 18.5, 2.2, 2], [36.5, 5.8, 2, 1.5], [7, 15, 1.8, 1.5], [29.5, 14.5, 1.8, 1.5]];
  const total = hotspots.reduce((t, h) => t + h[3], 0);
  const pickSpot = () => {
    let k = r() * total;
    for (const h of hotspots) { k -= h[3]; if (k <= 0) return h; }
    return hotspots[0];
  };

  // crumbs: one instanced mesh of tiny irregular bits
  const N = 320;
  const crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const tones = ['#c9a36b', '#a87a46', '#e3c896', '#7a5530', '#d9b47a'].map((c) => new THREE.Color(c));
  let n = 0;
  for (let tries = 0; n < N && tries < N * 6; tries++) {
    const [hx, hz, rad] = pickSpot();
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
    const x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d;
    if (!walkable(x, z)) continue;
    const size = 0.012 + r() * r() * 0.035;
    pos.set(x, size * 0.5, z);
    e.set(r() * 3, r() * 3, r() * 3);
    q.setFromEuler(e);
    sc.set(size * (0.8 + r() * 0.6), size * (0.5 + r() * 0.4), size * (0.8 + r() * 0.6));
    m.compose(pos, q, sc);
    crumbs.setMatrixAt(n, m);
    crumbs.setColorAt(n, tones[(r() * tones.length) | 0]);
    n++;
  }
  crumbs.count = n;
  crumbs.receiveShadow = true;
  g.add(crumbs);

  // faint stains: irregular translucent blotches
  const stainTex = shadowTex('stain', 128, 128, (ctx) => {
    const rr = seeded(7);
    for (let i = 0; i < 9; i++) {
      const x = 40 + rr() * 48, y = 40 + rr() * 48, rad = 12 + rr() * 26;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
  });
  const stains = [[20.5, 3.4, 1.1, '#6b5a3a'], [13.6, 3.5, 0.9, '#4a3a26'], [36.2, 5.6, 0.9, '#c9c2a8'], [35.8, 18.7, 1.0, '#5a4a2a'], [16.4, 13.4, 0.8, '#7a2a20'], [25.2, 3.5, 0.7, '#8a6a3a']];
  for (const [x, z, size, col] of stains) {
    if (!walkable(x, z)) continue;
    const mat = new THREE.MeshBasicMaterial({ color: col, alphaMap: stainTex, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const st = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), mat);
    st.rotation.set(-Math.PI / 2, 0, r() * 6);
    st.position.set(x, 0.011, z);
    st.renderOrder = 1;
    g.add(st);
  }

  // dust bunnies in corners and beside the fridge
  const dust = new THREE.MeshStandardMaterial({ color: '#9a958c', roughness: 1, transparent: true, opacity: 0.85 });
  for (const [x, z] of [[1.35, 3.4], [1.4, 20.6], [38.6, 20.6], [38.6, 6.4], [33.7, 5.35], [36.6, 13.4], [8.6, 20.6]]) {
    if (!walkable(x, z)) continue;
    const b = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.05 + r() * 0.05, 8, 6), dust);
      f.position.set((r() - 0.5) * 0.14, 0.04, (r() - 0.5) * 0.14);
      f.scale.y = 0.6;
      b.add(f);
    }
    b.position.set(x, 0, z);
    g.add(b);
  }
  return g;
}

/** A ragged, gnawed outline: points around an arc with a noisy radius. */
function gnawedShape(r, start, end, rnd, jag = 0.18, n = 28) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = start + ((end - start) * i) / n;
    const k = 1 + (rnd() - 0.5) * jag + Math.sin(a * 7 + rnd()) * jag * 0.3;
    pts.push(new THREE.Vector2(Math.cos(a) * r * k, Math.sin(a) * r * k));
  }
  return pts;
}

function holeInteriorTex() {
  return shadowTex('holeinside', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#000000');
    g.addColorStop(0.55, '#050302');
    g.addColorStop(0.85, '#1c120a');
    g.addColorStop(1, '#2e1e12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Wood shavings / plaster crumbs scattered in front of a hole. */
function debris(rnd, count, spreadX, spreadZ, offsetZ, colors) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), std(colors[i % colors.length], { roughness: 0.95 }));
    const sz = 0.015 + rnd() * 0.03;
    m.scale.set(sz * (1 + rnd()), sz * 0.5, sz);
    m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    m.position.set((rnd() - 0.5) * spreadX, sz * 0.3, offsetZ + rnd() * spreadZ);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function holeMesh(h) {
  const g = new THREE.Group();
  const rnd = seeded([...String(h.id)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const tex = holeInteriorTex().clone(); // own copy: each hole maps the gradient to its own size
  tex.needsUpdate = true;
  const inside = new THREE.MeshBasicMaterial({ color: '#ffffff', map: tex });
  if (h.type === 'floor') {
    // dug through the floor: torn tile edge, broken subfloor, dark shaft
    const rimShape = new THREE.Shape(gnawedShape(0.5, 0, Math.PI * 2, rnd, 0.3));
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(rimShape), std('#6b4c30', { roughness: 1 }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.014;
    const holeShape = new THREE.Shape(gnawedShape(0.33, 0, Math.PI * 2, rnd, 0.25));
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(holeShape), inside);
    hole.material.map.repeat.set(1 / 0.66, 1 / 0.66);
    hole.material.map.offset.set(0.5, 0.5);
    hole.rotation.x = -Math.PI / 2;
    hole.position.y = 0.016;
    g.add(rim, hole, debris(rnd, 14, 1.0, 0.9, -0.45, ['#8a6a44', '#d9cdb8', '#6b4c30']));
    g.position.set(U(h.mx), 0, U(h.my));
    g.userData.hole = hole;
  } else {
    // gnawed through the baseboard / wall: ragged arch, splintered rim, shavings on the floor
    const nx = h.fx - h.tx, nz = h.fy - h.ty;
    const r = h.type === 'nest' ? 0.5 : 0.4;
    const rimPts = gnawedShape(r + 0.13, 0, Math.PI, rnd, 0.28);
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([...rimPts, new THREE.Vector2(-(r + 0.13), 0)])), std('#c9b89a', { roughness: 1 }));
    const holePts = gnawedShape(r, 0, Math.PI, rnd, 0.22);
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([...holePts, new THREE.Vector2(-r, 0)])), inside);
    hole.material.map.repeat.set(1 / (r * 2), 1 / (r * 2));
    hole.material.map.offset.set(0.5, 0.25);
    hole.position.z = 0.005;
    const shavings = debris(rnd, h.type === 'nest' ? 22 : 14, r * 2.4, 0.5, 0.06, ['#c9a26b', '#a07a4a', '#e6d7bf', '#7a5a3a']);
    shavings.rotation.x = 0; // lies on the floor in front of the wall (local +z points into the room)
    g.add(rim, hole, shavings);
    // sit just in front of the baseboard: the rat chewed straight through it
    g.position.set((h.tx + h.fx) / 2 + 0.5 + nx * 0.075, 0, (h.ty + h.fy) / 2 + 0.5 + nz * 0.075);
    g.rotation.y = Math.atan2(nx, nz);
    g.userData.hole = hole;
  }
  const plank = box(1.0, 0.12, 0.08, woodMaterial('light'), 0, 0.2, 0.06);
  plank.rotation.z = 0.4;
  if (h.type === 'floor') { plank.rotation.set(-Math.PI / 2, 0, 0.6); plank.position.set(0, 0.06, 0); }
  plank.visible = false;
  g.add(plank);
  g.userData.plank = plank;
  return g;
}

function trapMesh(t) {
  const g = new THREE.Group();
  if (t.type === 'snap') {
    // classic wooden snap trap (~10 cm long next to a ~20 cm rat)
    const pine = woodMaterial('light', { roughness: 0.7 });
    const metal = new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.9, roughness: 0.3, emissive: '#cfe3ff', emissiveIntensity: 0 });
    g.add(box(0.52, 0.035, 0.24, pine, 0, 0.0175, 0));
    // printed maker's mark on the wood
    const print = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.06), new THREE.MeshStandardMaterial({ color: '#8c2a1e', roughness: 0.8, transparent: true, opacity: 0.75 }));
    print.rotation.x = -Math.PI / 2;
    print.position.set(-0.17, 0.0352, 0);
    g.add(print);
    // staples holding the spring and the hold-down wire
    for (const [sx, sz] of [[-0.02, 0.09], [-0.02, -0.09], [-0.2, 0]]) g.add(box(0.012, 0.012, 0.04, metal, sx, 0.04, sz));
    // coiled spring along the hinge axis
    const coil = [];
    for (let i = 0; i <= 80; i++) {
      const a = i * 0.55, zz = -0.075 + (i / 80) * 0.15;
      coil.push(new THREE.Vector3(-0.02 + Math.cos(a) * 0.018, 0.055 + Math.sin(a) * 0.018, zz));
    }
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 160, 0.0035, 5), metal);
    spring.castShadow = true;
    g.add(spring);
    // the U-shaped kill bar, hinged at the spring (rotates over the top when sprung)
    const bar = new THREE.Group();
    bar.position.set(-0.02, 0.055, 0);
    const u = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(-0.2, -0.01, 0.1), new THREE.Vector3(-0.21, -0.01, 0.06),
      new THREE.Vector3(-0.21, -0.01, -0.06), new THREE.Vector3(-0.2, -0.01, -0.1), new THREE.Vector3(0, 0, -0.1),
    ], false, 'catmullrom', 0.1);
    const ubar = new THREE.Mesh(new THREE.TubeGeometry(u, 40, 0.006, 6), metal);
    ubar.castShadow = true;
    bar.add(ubar);
    g.add(bar);
    // hold-down wire: runs from the far staple over the kill bar to the bait pedal
    const hold = cyl(0.0035, 0.0035, 0.36, metal, 0.0, 0.05, 0, 6);
    hold.rotation.z = Math.PI / 2;
    g.add(hold);
    // bait pedal with a chunk of cheese
    g.add(box(0.075, 0.008, 0.075, new THREE.MeshStandardMaterial({ color: '#cdb07a', metalness: 0.5, roughness: 0.4 }), 0.17, 0.04, 0));
    const cheese = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 0), new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.6, emissive: '#ffb300', emissiveIntensity: 0 }));
    cheese.scale.set(1.1, 0.7, 0.9);
    cheese.position.set(0.17, 0.068, 0);
    cheese.castShadow = true;
    g.add(cheese);
    g.userData = { bar, cheese, metal, sprungRot: -Math.PI * 0.95 };
  } else {
    // cardboard glue tray with a glossy, translucent glue sheet
    const card = new THREE.MeshStandardMaterial({ color: '#b48d58', roughness: 0.95 });
    g.add(box(0.58, 0.012, 0.44, card, 0, 0.006, 0));
    for (const [w, d, x, z] of [[0.58, 0.02, 0, 0.21], [0.58, 0.02, 0, -0.21], [0.02, 0.44, 0.28, 0], [0.02, 0.44, -0.28, 0]]) g.add(box(w, 0.03, d, card, x, 0.015, z));
    const glue = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.008, 0.38), new THREE.MeshPhysicalMaterial({
      color: '#e9c75a', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.72,
    }));
    glue.position.y = 0.017;
    g.add(glue);
    // a few stuck specks, crumbs and a hair
    const r = seeded(t.id * 13 + 5);
    const speck = new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 0.9 });
    for (let i = 0; i < 7; i++) g.add(box(0.008 + r() * 0.012, 0.004, 0.008 + r() * 0.012, speck, (r() - 0.5) * 0.45, 0.022, (r() - 0.5) * 0.32));
    const hair = cyl(0.0012, 0.0012, 0.12, speck, (r() - 0.5) * 0.3, 0.022, (r() - 0.5) * 0.2, 4);
    hair.rotation.set(Math.PI / 2, 0, r() * 3);
    g.add(hair);
  }
  // "whisker sense": a glowing warning ring + ⚠ that shows nearby traps in the dark
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 32),
    new THREE.MeshBasicMaterial({ color: t.type === 'snap' ? '#ff3b30' : '#ffb020', transparent: true, opacity: 0, depthWrite: false, fog: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.renderOrder = 2;
  g.add(ring);
  const warn = emojiSprite('⚠️', 0.32);
  warn.position.y = 0.55;
  warn.material.opacity = 0;
  warn.material.fog = false;
  g.add(warn);
  g.userData = { ...g.userData, ring, warn };
  g.position.set(U(t.x), 0, U(t.y));
  g.rotation.y = (t.id * 1.7) % Math.PI;
  return g;
}

// ---------- renderer ----------
export function createRenderer3D(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Start modest (integrated GPUs) and adapt: see `quality` below.
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const nightColor = new THREE.Color('#070b1c');
  const dayColor = new THREE.Color('#2a2018');
  scene.background = nightColor.clone();
  scene.fog = new THREE.Fog(nightColor.clone(), 6, 34);

  // image-based lighting: soft reflections on tiles, steel and glossy surfaces
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.15;
  const lamps = [[12, 9], [28, 11]].map(([x, z]) => {
    const l = new THREE.PointLight('#ffdcae', 0, 28, 1.3);
    l.position.set(x, 6.6, z);
    scene.add(l);
    return l;
  });
  const hemi = new THREE.HemisphereLight('#cfe0ff', '#3a2a1a', 0.3);
  scene.add(hemi);
  const ceiling = new THREE.DirectionalLight('#fff3dc', 0);
  ceiling.position.set(22, 30, 14);
  ceiling.target.position.set(20, 0, 11);
  ceiling.castShadow = true;
  ceiling.shadow.mapSize.set(1024, 1024);
  Object.assign(ceiling.shadow.camera, { left: -26, right: 26, top: 18, bottom: -18, near: 1, far: 70 });
  ceiling.shadow.bias = -0.0008;
  scene.add(ceiling, ceiling.target);
  const moon = new THREE.DirectionalLight('#7f9cff', 0.7);
  moon.position.set(-12, 9, 9.5);
  moon.target.position.set(14, 0, 11);
  scene.add(moon, moon.target);
  const fridgeLight = new THREE.PointLight('#fff4c2', 0, 9, 1.5);
  scene.add(fridgeLight);
  const ratGlows = [0, 1].map(() => {
    const l = new THREE.PointLight('#ffd9a0', 0, 6, 1.6);
    scene.add(l);
    return l;
  });

  const cameras = [new THREE.PerspectiveCamera(72, 1, 0.05, 120), new THREE.PerspectiveCamera(72, 1, 0.05, 120)];
  const camState = [{}, {}];

  let world = null; // per-game objects
  let models = { rat: null, human: null, cat: null };
  Promise.all(['rat', 'human', 'cat'].map(loadGlb)).then(([rat, human, cat]) => {
    models = { rat, human, cat };
    if (world) world.modelsDirty = true;
  });

  function setup(game) {
    if (world) {
      scene.remove(world.root);
    }
    const root = new THREE.Group();
    scene.add(root);
    const room = buildRoom(root);
    root.add(wallAO());
    root.add(floorDetails(game.grid));
    const apps = game.appliances.map((a) => {
      const built = buildAppliance(a);
      root.add(built.group);
      // contact shadow where it meets the floor (table: a soft pool of shade underneath)
      if (a.kind === 'table') root.add(aoDecal(a.x, a.y, a.w, a.h, 0.8, 0.6));
      else if (a.kind === 'chair') root.add(aoDecal(a.x, a.y, a.w, a.h, 0.3, 0.4));
      else root.add(aoDecal(a.x, a.y, a.w, a.h, a.kind === 'fruit' || a.kind === 'trash' ? 0.45 : 0.65, 0.9));
      let label = null;
      if (a.pool) {
        label = textSprite(0.32);
        const f = frontOf(a);
        const cx = a.x + a.w / 2, cz = a.y + a.h / 2;
        if (f) label.position.set(cx + f.x * (a.w / 2 + 0.25), 1.3, cz + f.z * (a.h / 2 + 0.25));
        else label.position.set(cx, (a.kind === 'table' ? 3.6 : a.kind === 'veg' ? 2.3 : 1.9), cz);
        root.add(label);
      }
      const items = [];
      return { a, ...built, label, items };
    });
    // motion-sensor night lights: a small white puck with a dark PIR lens dome and a status LED
    const sensors = game.sensors.map((s) => {
      const g = new THREE.Group();
      const shell = new THREE.MeshPhysicalMaterial({ color: '#f1efea', roughness: 0.35, clearcoat: 0.4 });
      g.add(cyl(0.2, 0.23, 0.12, shell, 0, 0.06, 0, 28));
      g.add(cyl(0.16, 0.2, 0.05, shell, 0, 0.145, 0, 28));
      const lensMat = new THREE.MeshPhysicalMaterial({ color: '#1a1c22', roughness: 0.08, clearcoat: 1, emissive: '#ffe9c4', emissiveIntensity: 0 });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
      lens.position.y = 0.17;
      g.add(lens);
      const led = sphere(0.018, std('#300', { emissive: '#ff3020', emissiveIntensity: 0 }), 1, 1, 1, 0.17, 0.1, 0, 8);
      g.add(led);
      g.add(blobShadow(0.3, 0.3, 0.35));
      // warm pool of light on the floor when it fires
      const poolTex = shadowTex('sensorpool', 128, 128, (ctx) => {
        const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)');
        gr.addColorStop(0.4, 'rgba(255,255,255,0.35)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, 128, 128);
      });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(U(s.r) * 2.4, U(s.r) * 2.4),
        new THREE.MeshBasicMaterial({ color: '#ffe2b0', alphaMap: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.018;
      g.add(pool);
      // faint range hint, only shown in the dark when your rat is getting close
      const ring = new THREE.Mesh(new THREE.RingGeometry(U(s.r) - 0.03, U(s.r), 64),
        new THREE.MeshBasicMaterial({ color: '#ffb070', transparent: true, opacity: 0, depthWrite: false, fog: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      g.add(ring);
      const light = new THREE.PointLight('#ffe7c2', 0, U(s.r) * 2.2, 1.4);
      light.position.y = 0.6;
      g.add(light);
      g.position.set(U(s.x), 0, U(s.y));
      root.add(g);
      return { s, led, lens, pool, ring, light };
    });
    const cone = new THREE.Group();
    const coneMesh = new THREE.Mesh(
      new THREE.CircleGeometry(game.level.vision, 32, -0.72, 1.44),
      new THREE.MeshBasicMaterial({ color: '#fff08c', transparent: true, opacity: 0.18, depthWrite: false }),
    );
    coneMesh.rotation.x = -Math.PI / 2;
    coneMesh.position.y = 0.03;
    cone.add(coneMesh);
    root.add(cone);
    const nestLabel = textSprite(0.22);
    nestLabel.userData.set('🕳️ NEST', { color: '#ffd34d' });
    nestLabel.position.set(1.15, 1.6, NEST_Z(game));
    root.add(nestLabel);
    const humanSay = textSprite(0.5);
    const humanIcon = textSprite(0.6);
    const catIcon = textSprite(0.35);
    const humanMeter = meterSprite(0.95);
    const catMeter = meterSprite(0.5);
    const search = searchRing();
    root.add(humanSay, humanIcon, catIcon, humanMeter, catMeter, search);
    world = {
      game, root, room, apps, sensors, cone, coneMesh, humanSay, humanIcon, catIcon, humanMeter, catMeter, search,
      rats: new Map(), traps: new Map(), drops: new Map(), holes: new Map(), texts: new Map(),
      human: null, cat: null, modelsDirty: false,
    };
    camState.forEach((c) => (c.init = false));
  }

  const NEST_Z = (game) => U(game.holes[0].my);

  function makeRatModel(r) {
    let m;
    if (models.rat) {
      m = normalizeModel(models.rat, 1.55, 'x', RIGS.rat);
      m.traverse((o) => {
        if (o.isMesh && /fur/i.test(o.material.name)) o.material = furMaterial(r.color, !!o.geometry.attributes.color);
      });
    } else m = buildRat(r.color, r.belly);
    const carry = new THREE.Group(); // holds a 3D food model in the rat's mouth
    carry.visible = false;
    const label = textSprite(0.22);
    label.position.set(0, 0.85, 0);
    const holder = new THREE.Group();
    holder.add(m);
    holder.add(blobShadow(0.55, 0.28, 0.45));
    const tag = new THREE.Group();
    tag.add(carry, label);
    return { holder, model: m, carry, label, tag };
  }

  function syncCreatures(game, t) {
    const w = world;
    if (w.modelsDirty) {
      w.modelsDirty = false;
      for (const v of w.rats.values()) { w.root.remove(v.holder, v.tag); }
      w.rats.clear();
      if (w.human) w.root.remove(w.human);
      if (w.cat) w.root.remove(w.cat);
      w.human = w.cat = null;
    }
    // rats
    for (const r of game.rats) {
      let v = w.rats.get(r.id);
      if (!v) {
        v = makeRatModel(r);
        w.rats.set(r.id, v);
        w.root.add(v.holder, v.tag);
      }
      const visible = r.state === 'active' || r.state === 'stuck';
      v.holder.visible = visible && !(r.invuln > 0 && Math.floor(t * 12) % 2);
      v.tag.visible = visible;
      if (!visible) continue;
      const moving = r.moving;
      const bob = moving ? Math.abs(Math.sin(r.anim * 1.2)) * 0.04 : 0;
      v.holder.position.set(U(r.x), bob, U(r.y));
      v.holder.rotation.y = -r.dir;
      v.holder.rotation.z = r.state === 'stuck' ? Math.sin(t * 20) * 0.05 : 0;
      const rig = v.model.userData.rig;
      if (rig) {
        // scurry: diagonal feet step together, tail swishes faster when running
        rig.feet.forEach((j, i) => {
          const ph = r.anim * 1.6 + TROT[i];
          shift(j, moving ? Math.sin(ph) * 0.05 : 0, moving ? Math.max(0, Math.cos(ph)) * 0.04 : 0);
        });
        swing(rig.tail, AX_Y, moving ? Math.sin(r.anim * 0.9) * 0.4 : Math.sin(t * 1.5 + r.id) * 0.18);
      }
      v.tag.position.set(U(r.x), 0, U(r.y));
      if (r.carrying) {
        const f = FOOD[r.carrying];
        if (v.carry.userData.key !== r.carrying) {
          v.carry.clear();
          v.carry.add(foodMesh(r.carrying));
          v.carry.userData.key = r.carrying;
        }
        v.carry.visible = true;
        // light food is held up in the mouth; heavy food is dragged along the floor in front
        const reach = f.heavy ? 0.72 : 0.56;
        v.carry.position.set(Math.cos(r.dir) * reach, f.heavy ? 0 : 0.07 + bob, Math.sin(r.dir) * reach);
        v.carry.rotation.y = -r.dir + Math.PI / 2;
      } else v.carry.visible = false;
      let lbl = '', color = '#fff', bg = 'rgba(0,0,0,0.45)', bar = null;
      if (r.state === 'stuck') { lbl = r.dizzy ? '💫 dizzy' : `🍯 STUCK ${r.stuck.toFixed(1)}s`; color = '#ffe27a'; }
      else if (r.digging) { lbl = '⛏ digging'; bar = r.digging.progress; }
      else if (r.helping != null) lbl = '🤝';
      else if (r.controller === 'ai') { lbl = r.name; color = '#ddd'; }
      else if (r.controller === 'p2') { lbl = 'P2'; color = '#6fe3ff'; }
      v.label.visible = !!lbl;
      if (lbl) v.label.userData.set(lbl, { color, bg, bar, barColor: '#c9a26b' });
    }
    // human
    const h = game.human;
    if (!w.human) {
      w.human = models.human ? dress(normalizeModel(models.human, 6, 'y', RIGS.human), HUMAN_LOOK) : buildHuman();
      w.human.add(blobShadow(0.9, 1.1, 0.4));
      w.root.add(w.human);
    }
    w.human.visible = h.present;
    if (!h.present) w.humanMeter.visible = false;
    // search area: where the human is looking for a rat (last sighting or a noise)
    w.search.visible = h.present && !!h.searchPos && h.state !== 'chase';
    if (w.search.visible) {
      const p = 0.5 + 0.5 * Math.sin(t * 4);
      w.search.position.set(U(h.searchPos.x), 0, U(h.searchPos.y));
      w.search.userData.ring.scale.setScalar(0.85 + p * 0.2);
      w.search.userData.ring.material.opacity = 0.45 + p * 0.4;
    }
    w.cone.visible = h.present && h.state !== 'leaving';
    w.humanSay.visible = h.present && h.sayT > 0 && !!h.say;
    w.humanIcon.visible = false;
    if (h.present) {
      const prev = w.human.userData.prev || { x: h.x, y: h.y };
      const moved = Math.hypot(h.x - prev.x, h.y - prev.y) > 0.05;
      w.human.userData.prev = { x: h.x, y: h.y };
      w.human.position.set(U(h.x), 0, U(h.y));
      w.human.rotation.y = -h.dir;
      const sw = moved ? Math.sin(h.anim * 0.9) * 0.5 : 0;
      const rig = w.human.userData.rig;
      if (rig) {
        rig.legs.forEach((j, i) => swing(j, AX_Z, i ? sw : -sw));
        // arms swing opposite the legs; reach forward and flail while chasing a rat
        rig.arms.forEach((j, i) => swing(j, AX_Z, h.state === 'chase' ? 1.2 + Math.sin(t * 12 + i * 2) * 0.3 : i ? -sw * 0.8 : sw * 0.8));
      }
      w.cone.position.set(U(h.x), 0, U(h.y));
      w.cone.rotation.y = -h.dir;
      // vision cone turns from yellow to red as they notice a rat
      const alarm = h.state === 'chase' ? 1 : h.alert || 0;
      w.coneMesh.material.color.set('#fff08c').lerp(new THREE.Color('#ff3030'), alarm);
      w.coneMesh.material.opacity = 0.14 + alarm * 0.14;
      if (w.humanSay.visible) {
        w.humanSay.userData.set(`“${h.say}”`, { color: '#222', bg: 'rgba(255,255,255,0.92)' });
        w.humanSay.position.set(U(h.x), 7, U(h.y));
      }
      const chasing = h.state === 'chase';
      w.humanMeter.visible = chasing || (h.alert || 0) > 0.02;
      if (w.humanMeter.visible) {
        w.humanMeter.userData.set(h.alert || 0, chasing);
        w.humanMeter.position.set(U(h.x), 6.9 + (chasing ? Math.sin(t * 14) * 0.06 : 0), U(h.y));
      }
      const icon = h.state === 'plug' ? '🔨' : h.state === 'investigate' && !w.humanMeter.visible ? '🔍' : '';
      if (icon) {
        w.humanIcon.visible = true;
        w.humanIcon.userData.set(icon, { bg: null });
        w.humanIcon.position.set(U(h.x), 6.4, U(h.y));
      }
    }
    // cat
    const c = game.cat;
    if (c) {
      if (!w.cat) {
        w.cat = models.cat ? dress(normalizeModel(models.cat, 2.1, 'x', RIGS.cat), CAT_LOOK) : buildCat();
        w.cat.add(blobShadow(0.75, 0.32, 0.45));
        w.root.add(w.cat);
      }
      const prev = w.cat.userData.prev || { x: c.x, y: c.y };
      const moved = Math.hypot(c.x - prev.x, c.y - prev.y) > 0.05;
      w.cat.userData.prev = { x: c.x, y: c.y };
      w.cat.position.set(U(c.x), c.state === 'nap' ? -0.25 : 0, U(c.y));
      w.cat.rotation.y = -c.dir;
      const crig = w.cat.userData.rig;
      if (crig) {
        crig.legs.forEach((j, i) => swing(j, AX_Z, moved ? Math.sin(c.anim * 1.2 + TROT[i]) * 0.55 : 0));
        swing(crig.tail, AX_Y, Math.sin(t * (c.state === 'chase' ? 9 : 2.5)) * (c.state === 'nap' ? 0.08 : 0.35));
      }
      w.catIcon.visible = c.state === 'nap';
      w.catIcon.userData.set('z z z', { bg: null, color: '#cde' });
      const catChase = c.state === 'chase';
      w.catMeter.visible = c.state !== 'nap' && (catChase || (c.alert || 0) > 0.02);
      if (w.catMeter.visible) {
        w.catMeter.userData.set(c.alert || 0, catChase);
        w.catMeter.position.set(U(c.x), 2.3, U(c.y));
      }
      w.catIcon.position.set(U(c.x), 2.0, U(c.y));
    }
  }

  function syncVacuum(game, t) {
    const v = game.vacuum;
    if (!v) return;
    if (!world.vacuum) {
      world.vacuum = buildVacuum();
      world.vacuum.add(blobShadow(0.7, 0.7, 0.5));
      world.vacIcon = textSprite(0.3);
      world.root.add(world.vacuum, world.vacIcon);
    }
    const m = world.vacuum;
    m.position.set(U(v.x), 0, U(v.y));
    m.rotation.y = -v.dir;
    m.userData.brushes.forEach((b, i) => (b.rotation.y = (i ? -1 : 1) * t * 18));
    m.userData.eye.material.emissive.set(v.bumpT > 0 ? '#ff3030' : '#30ff60');
    world.vacIcon.position.set(U(v.x), 0.9, U(v.y));
    world.vacIcon.visible = v.bumpT > 0 || !!v.chasingDrop;
    world.vacIcon.userData.set(v.bumpT > 0 ? '*bump*' : '*whirr*', { bg: 'rgba(10,10,12,0.45)', color: '#cfe3ff', weight: 500, size: 40 });
  }

  function syncWorld(game, t) {
    const w = world;
    const players = game.rats.filter((r) => r.controller !== 'ai' && r.state === 'active' && !r.carrying);
    for (const v of w.apps) {
      const a = v.a;
      // doors open while being raided
      for (const d of v.doors) {
        const target = a.open > 0 ? (d.max || 1.1) : 0;
        d.cur = (d.cur || 0) + (target - (d.cur || 0)) * 0.2;
        d.pivot.rotation.y = d.base + d.sign * d.cur;
      }
      if (v.burners) v.burners.forEach((b) => b.material.emissive.set(game.human.present ? '#ff4a1a' : '#000'));
      if (v.window) v.window.material.emissive.set(a.open > 0 ? '#ffe9a6' : '#000');
      if (v.inside) v.inside.visible = a.open > 0;
      if (!v.label) continue;
      // labels only appear when your rat is close, and fade in — no floating signs across the room
      let closest = Infinity;
      for (const r of game.rats) if (r.controller !== 'ai' && r.state === 'active') closest = Math.min(closest, distToRect(r, a.rect) / TILE);
      const vis = Math.max(0, Math.min(1, (6 - closest) / 2));
      v.label.visible = vis > 0.02;
      v.label.material.opacity = vis;
      const n = a.items.length;
      const near = n && players.some((r) => distToRect(r, a.rect) <= INTERACT_RANGE);
      // plain, quiet labels: "Microwave · 3", "E · grab Pizza slice", "Cupboard · locked"
      let text;
      if (!n) text = `${a.name} · empty`;
      else if (near) text = a.locked ? 'E · break the lock' : `E · grab ${FOOD[a.items[0]].name}`;
      else text = a.locked ? `${a.name} · locked` : `${a.name} · ${n}`;
      const bar = a.locked ? (a.lockProgress > 0 ? a.lockProgress : null) : a.progress > 0 ? a.progress : null;
      v.label.userData.set(text, {
        color: !n ? 'rgba(255,255,255,0.45)' : near ? '#1e150d' : 'rgba(255,248,236,0.92)',
        bg: near ? 'rgba(255,214,120,0.88)' : 'rgba(12,10,8,0.38)',
        bar, barColor: a.locked ? '#e0a050' : '#9fd88a',
        weight: near ? 700 : 500,
        size: 40,
      });
      // visible food on open shelves
      if (v.itemY != null) {
        const show = a.items.slice(0, a.kind === 'veg' ? 6 : 4);
        if (v.items.length !== show.length || v.items.some((s, i) => s.userData.food !== show[i])) {
          v.items.forEach((s) => w.root.remove(s));
          v.items = show.map((k, i) => {
            const s = foodMesh(k);
            const cx = a.x + a.w / 2, cz = a.y + a.h / 2;
            s.scale.setScalar(1.6); // display food is a bit bigger than a rat-sized bite
            s.rotation.y = i * 1.9 + a.x;
            if (a.kind === 'veg') {
              // two shelves of the crate, three per shelf
              s.position.set(cx + ((i % 3) - 1) * 0.85, i < 3 ? 0.95 : 0.15, cz + (i % 2 ? 0.25 : -0.25));
            } else if (a.kind === 'fruit') {
              s.position.set(cx + ((i % 2) - 0.5) * 0.55, 0.6 + ((i / 2) | 0) * 0.12, cz + (((i / 2) | 0) - 0.5) * 0.45);
            } else {
              // table: food on the plates
              const plates = [[0.2, 0.3], [0.8, 0.3], [0.2, 0.72], [0.8, 0.72]];
              const [px, pz] = plates[i % 4];
              s.position.set(a.x + a.w * px, 2.75, a.y + a.h * pz);
            }
            w.root.add(s);
            return s;
          });
        }
      }
    }
    // fridge light
    const fr = w.apps.find((v) => v.a.kind === 'fridge');
    fridgeLight.intensity = fr.a.open > 0 ? 6 : 0;
    fridgeLight.position.set(fr.a.x + fr.a.w / 2, 2, fr.a.y + fr.a.h + 1);

    // holes
    for (const h of game.holes) {
      let m = w.holes.get(h.id);
      if (!m) {
        m = holeMesh(h);
        w.holes.set(h.id, m);
        w.root.add(m);
      }
      m.userData.plank.visible = !h.open;
      m.userData.hole.material.color.set(h.open ? '#ffffff' : '#8a8a8a');
    }
    // traps
    const seen = new Set();
    for (const tr of game.traps) {
      seen.add(tr.id);
      let m = w.traps.get(tr.id);
      if (!m) {
        m = trapMesh(tr);
        w.traps.set(tr.id, m);
        w.root.add(m);
      }
      if (tr.type === 'snap') {
        m.userData.bar.rotation.z = tr.armed ? 0 : (m.userData.sprungRot ?? Math.PI * 0.95);
        m.userData.cheese.visible = tr.armed;
      }
      // visibility in the dark: strongest when lights are off and a player's rat is close
      const dark = 1 - game.light;
      let near = Infinity;
      for (const r of game.rats) if (r.controller !== 'ai' && r.state === 'active') near = Math.min(near, Math.hypot(r.x - tr.x, r.y - tr.y) / TILE);
      const sense = tr.armed ? Math.max(0, Math.min(1, (7 - near) / 2.5)) : 0; // full within ~4.5 tiles, gone by 7
      const pulse = 0.65 + 0.35 * Math.sin(t * 5 + tr.id);
      const glow = sense * (0.25 + dark * 0.75);
      m.userData.ring.material.opacity = glow * pulse * 0.85;
      m.userData.ring.scale.setScalar(1 + (1 - pulse) * 0.25);
      m.userData.warn.material.opacity = sense * dark * pulse;
      m.userData.warn.position.y = 0.55 + Math.sin(t * 3 + tr.id) * 0.05;
      if (m.userData.metal) m.userData.metal.emissiveIntensity = sense * dark * 0.6 * pulse;
      if (m.userData.cheese) m.userData.cheese.material.emissiveIntensity = sense * dark * 0.5;
    }
    for (const [id, m] of w.traps) if (!seen.has(id)) { w.root.remove(m); w.traps.delete(id); }
    // dropped food
    const dropSeen = new Set(game.drops);
    for (const d of game.drops) {
      if (!w.drops.has(d)) {
        const s = foodMesh(d.key);
        s.add(blobShadow(0.22, 0.22, 0.4));
        s.scale.setScalar(1.3);
        s.position.set(U(d.x), 0, U(d.y));
        s.rotation.y = (d.x * 7 + d.y * 3) % 6.28;
        w.drops.set(d, s);
        w.root.add(s);
      }
    }
    for (const [d, s] of w.drops) if (!dropSeen.has(d)) { w.root.remove(s); w.drops.delete(d); }
    // sensors
    for (const v of w.sensors) {
      const on = v.s.on > 0;
      const armed = !game.human.present;
      // status LED: slow faint blink while armed, solid when triggered
      v.led.material.emissiveIntensity = on ? 4 : armed ? (Math.sin(t * 2.2 + v.s.x) > 0.85 ? 2 : 0.15) : 0;
      v.lens.material.emissiveIntensity = on ? 2.2 : 0;
      v.light.intensity = on ? 14 : 0;
      v.pool.material.opacity = on ? 0.55 : 0;
      let near = Infinity;
      for (const r of game.rats) if (r.controller !== 'ai' && r.state === 'active') near = Math.min(near, Math.hypot(r.x - v.s.x, r.y - v.s.y) - v.s.r);
      const hint = armed && !on ? Math.max(0, Math.min(1, (TILE * 2.5 - near) / (TILE * 2))) : 0;
      v.ring.material.opacity = hint * 0.28 * (1 - game.light);
      v.ring.visible = v.ring.material.opacity > 0.01;
    }
    // floating texts
    const textSeen = new Set(game.texts);
    for (const tx of game.texts) {
      let s = w.texts.get(tx);
      if (!s) {
        s = textSprite(0.3, { depthTest: false });
        s.userData.start = { x: U(tx.x), z: U(tx.y) };
        w.texts.set(tx, s);
        w.root.add(s);
      }
      s.userData.set(tx.text, { color: tx.color });
      s.position.set(s.userData.start.x, 0.9 + (1.6 - tx.t) * 0.5, s.userData.start.z);
      s.material.opacity = Math.min(1, tx.t);
    }
    for (const [tx, s] of w.texts) if (!textSeen.has(tx)) { w.root.remove(s); w.texts.delete(tx); }

    // lighting: lights on when the human is awake
    const L = game.light;
    hemi.intensity = 0.14 + L * 0.5;
    ceiling.intensity = L * 1.5;
    lamps.forEach((l) => (l.intensity = L * 26));
    w.room.fixtures.forEach((f) => (f.material.emissiveIntensity = 0.05 + L * 2.5));
    moon.intensity = 0.9 * (1 - L) + 0.1;
    scene.environmentIntensity = 0.12 + L * 0.45;
    scene.background.copy(nightColor).lerp(dayColor, L);
    scene.fog.color.copy(scene.background);
    w.room.win.material.emissiveIntensity = 0.6 * (1 - L) + 0.1;
  }

  // keep the camera from going inside walls / tall appliances
  function clampCamera(game, from, to) {
    const steps = 12;
    const out = from.clone();
    for (let i = 1; i <= steps; i++) {
      const p = from.clone().lerp(to, i / steps);
      const tile = tileAt(game.grid, Math.floor(p.x), Math.floor(p.z));
      if (tile === WALL || (tile === SOLID && p.y < 3.4)) break;
      out.copy(p);
    }
    return out;
  }

  function updateCamera(game, view, idx, aspect, dt) {
    const cam = cameras[idx];
    const st = camState[idx];
    cam.aspect = aspect;
    if (view.mode === 'free') {
      // debugging / screenshot camera: { mode: 'free', pos: [x,y,z], look: [x,y,z], fov }
      scene.fog.near = 30;
      scene.fog.far = 120;
      cam.fov = view.fov || 40;
      cam.position.set(...view.pos);
      cam.lookAt(...view.look);
      cam.updateProjectionMatrix();
      return;
    }
    if (view.mode === 'top') {
      scene.fog.near = 60;
      scene.fog.far = 160;
      cam.fov = 50;
      const target = new THREE.Vector3(20, 0, 11.6);
      const pos = new THREE.Vector3(20, 25 + (aspect < 1.3 ? 10 : 0), 27);
      cam.position.copy(pos);
      cam.lookAt(target);
      cam.updateProjectionMatrix();
      st.init = false;
      return;
    }
    cam.fov = 72;
    scene.fog.near = 6 + game.light * 8;
    scene.fog.far = 30 + game.light * 30;
    const r = game.rats.find((x) => x.id === view.ratId) || game.rats[0];
    let fx = U(r.x), fz = U(r.y);
    let yaw = view.yaw;
    // pitch > 0 looks up (at counters and the human), < 0 looks down
    const pitch = Math.max(-0.5, Math.min(0.75, view.pitch || 0));
    let back = 2.3, height = Math.max(0.45, 1.15 - pitch * 0.85);
    if (r.state === 'dead') {
      const n = game.holes[0];
      fx = U(n.mx) + 0.8; fz = U(n.my);
      back = 2.5; height = 1.4;
    } else if (r.state === 'hidden') {
      back = 0.1; height = 0.3; // peeking out of the hole
    }
    const desired = new THREE.Vector3(fx - Math.cos(yaw) * back, height, fz - Math.sin(yaw) * back);
    const look = new THREE.Vector3(fx + Math.cos(yaw) * 3, (r.state === 'hidden' ? 0.6 : 0.35) + Math.tan(pitch) * 3, fz + Math.sin(yaw) * 3);
    const pos = clampCamera(game, new THREE.Vector3(fx, height, fz), desired);
    // backed against a wall: rise up and look down over the rat instead of clipping into it
    const got = Math.hypot(pos.x - fx, pos.z - fz);
    if (r.state !== 'hidden' && got < back - 0.05) {
      pos.y = height + (back - got) * 1.1;
      const minBack = 0.35;
      if (got < minBack) {
        pos.x = fx - Math.cos(yaw) * minBack;
        pos.z = fz - Math.sin(yaw) * minBack;
      }
    }
    if (!st.init) {
      st.pos = pos.clone();
      st.look = look.clone();
      st.init = true;
    }
    const k = 1 - Math.exp(-dt * 10);
    st.pos.lerp(pos, k);
    st.look.lerp(look, k);
    cam.position.copy(st.pos);
    cam.lookAt(st.look);
    cam.updateProjectionMatrix();
    const glow = ratGlows[idx];
    glow.position.set(fx, 1.2, fz);
    glow.intensity = (1 - game.light) * 4;
  }

  // Auto quality: drop resolution/shadows on slow GPUs, raise them on fast ones.
  const quality = { level: 2, slow: 0, fast: 0 };
  function adapt(dt) {
    if (dt > 0.045) { quality.slow++; quality.fast = 0; } else if (dt < 0.02) { quality.fast++; quality.slow = 0; }
    if (quality.slow > 30 && quality.level > 0) {
      quality.level--;
      quality.slow = 0;
      if (quality.level === 1) renderer.setPixelRatio(0.75);
      if (quality.level === 0) { renderer.shadowMap.enabled = false; ceiling.castShadow = false; renderer.setPixelRatio(0.6); }
    } else if (quality.fast > 240 && quality.level === 2 && window.devicePixelRatio > 1) {
      quality.level = 3;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    }
  }

  let lastT = performance.now();
  function render(game, views) {
    if (!world || world.game !== game) setup(game);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    adapt(dt);
    const t = game.time;
    syncWorld(game, t);
    syncCreatures(game, t);
    syncVacuum(game, t);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.floor(W * renderer.getPixelRatio()) || canvas.height !== Math.floor(H * renderer.getPixelRatio()))
      renderer.setSize(W, H, false);
    ratGlows.forEach((g) => (g.intensity = 0));
    renderer.setScissorTest(true);
    const n = views.length;
    views.forEach((v, i) => {
      const vw = Math.floor(W / n);
      renderer.setViewport(i * vw, 0, vw, H);
      renderer.setScissor(i * vw, 0, vw, H);
      updateCamera(game, v, i, vw / H, dt);
      renderer.render(scene, cameras[i]);
    });
    renderer.setScissorTest(false);
  }

  return {
    render,
    scene, // exposed for debugging / screenshot tooling
    dispose() {
      renderer.dispose();
    },
  };
}
