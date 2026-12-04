import * as THREE from 'three';

// Realistic little 3D food models (sizes are relative to a rat ≈ 0.78 units long).
// Each model's bottom sits at y = 0 and it is centred on x/z. Built once, then cloned.

const mats = new Map();
function M(key, color, extra = {}) {
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra }));
  return mats.get(key);
}

function stripes(key, base, stripe, n = 9) {
  if (!mats.has(key)) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = stripe;
    for (let i = 0; i < n; i++) {
      const x = (i / n) * 256;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= 64; y += 8) ctx.lineTo(x + Math.sin(y * 0.3 + i) * 4 + 6, y);
      ctx.lineTo(x + 14, 64);
      ctx.lineTo(x, 64);
      ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    mats.set(key, new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }));
  }
  return mats.get(key);
}

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const sph = (r, mat, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, seg = 16) => {
  const m = mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.75)), mat, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
};
const cyl = (rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 18) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

/** A triangular prism (cheese, pizza) from a 2D outline extruded upward. */
function prism(points, depth, mat, bevel = 0.006) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.rotateX(-Math.PI / 2);
  return mesh(g, mat);
}

const BUILD = {
  cheese() {
    const g = new THREE.Group();
    const wedge = prism([[-0.16, -0.1], [0.16, -0.1], [-0.16, 0.12]], 0.13, M('cheese', '#f2c14e', { roughness: 0.55 }));
    g.add(wedge);
    for (const [x, y, z, r] of [[-0.05, 0.06, 0.08, 0.025], [0.04, 0.05, 0.1, 0.018], [-0.1, 0.09, 0.02, 0.02], [0.0, 0.1, -0.03, 0.022]])
      g.add(sph(r, M('cheesehole', '#c9922a', { roughness: 0.8 }), 1, 1, 0.5, x, y, z));
    return g;
  },
  sausage() {
    const g = new THREE.Group();
    const s = mesh(new THREE.CapsuleGeometry(0.05, 0.26, 6, 14), M('sausage', '#8c3b24', { roughness: 0.3 }), 0, 0.05, 0);
    s.rotation.z = Math.PI / 2;
    g.add(s);
    return g;
  },
  chicken() {
    const g = new THREE.Group();
    g.add(sph(0.1, M('roast', '#a5622b', { roughness: 0.4 }), 1.3, 0.85, 0.95, 0.04, 0.085, 0));
    const bone = cyl(0.018, 0.022, 0.16, M('bone', '#efe6d3', { roughness: 0.5 }), -0.12, 0.06, 0);
    bone.rotation.z = Math.PI / 2 - 0.25;
    g.add(bone);
    g.add(sph(0.03, M('bone'), 1, 1, 1, -0.2, 0.04, 0));
    return g;
  },
  milk() {
    const g = new THREE.Group();
    g.add(box(0.2, 0.36, 0.2, M('carton', '#f5f5f2', { roughness: 0.5 }), 0, 0.18, 0));
    g.add(box(0.205, 0.12, 0.205, M('cartonblue', '#2d6cb5', { roughness: 0.5 }), 0, 0.2, 0));
    const roof = prism([[-0.1, 0], [0.1, 0], [0, 0.08]], 0.2, M('carton'));
    roof.rotation.y = Math.PI / 2;
    roof.position.set(0.1, 0.36, 0);
    g.add(roof);
    return g;
  },
  cake() {
    const g = new THREE.Group();
    g.add(cyl(0.26, 0.26, 0.12, M('sponge', '#e9c48f', { roughness: 0.8 }), 0, 0.06, 0, 32));
    g.add(cyl(0.265, 0.265, 0.03, M('jam', '#b8323f', { roughness: 0.4 }), 0, 0.135, 0, 32));
    g.add(cyl(0.26, 0.26, 0.1, M('sponge'), 0, 0.2, 0, 32));
    g.add(cyl(0.27, 0.27, 0.03, M('icing', '#fbf3ea', { roughness: 0.3 }), 0, 0.265, 0, 32));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(sph(0.03, M('cherry', '#b0102a', { roughness: 0.15 }), 1, 1, 1, Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2));
    }
    return g;
  },
  pizza() {
    const g = new THREE.Group();
    g.add(prism([[0, -0.16], [0.13, 0.12], [-0.13, 0.12]], 0.02, M('pizzabase', '#e2a54f', { roughness: 0.7 })));
    g.add(prism([[0, -0.13], [0.11, 0.1], [-0.11, 0.1]], 0.026, M('sauce', '#c8451f', { roughness: 0.5 })));
    const crust = mesh(new THREE.CapsuleGeometry(0.022, 0.24, 4, 10), M('crust', '#c98a3a', { roughness: 0.75 }), 0, 0.022, 0.125);
    crust.rotation.z = Math.PI / 2;
    g.add(crust);
    for (const [x, z] of [[0, 0.04], [-0.05, -0.03], [0.05, -0.02], [0, -0.09]]) g.add(cyl(0.022, 0.022, 0.008, M('pepperoni', '#9c2a1c', { roughness: 0.4 }), x, 0.032, -z));
    return g;
  },
  popcorn() {
    const g = new THREE.Group();
    g.add(cyl(0.1, 0.075, 0.2, stripes('popcup', '#f4f1ea', '#c8202a', 8), 0, 0.1, 0));
    for (let i = 0; i < 14; i++) g.add(sph(0.032, M('pop', '#fff6dc', { roughness: 0.9 }), 1, 0.9, 1, (Math.random() - 0.5) * 0.13, 0.2 + Math.random() * 0.06, (Math.random() - 0.5) * 0.13, 8));
    return g;
  },
  dumpling() {
    const g = new THREE.Group();
    g.add(sph(0.1, M('dough', '#f1e3c4', { roughness: 0.55 }), 1.2, 0.7, 0.9, 0, 0.04, 0));
    g.add(sph(0.06, M('dough'), 1.6, 0.5, 0.4, 0, 0.1, 0));
    return g;
  },
  egg() {
    const g = new THREE.Group();
    const white = sph(0.15, M('eggwhite', '#fbfaf5', { roughness: 0.25 }), 1.1, 0.12, 0.9, 0, 0.012, 0);
    g.add(white);
    g.add(sph(0.05, M('yolk', '#f5a40c', { roughness: 0.15 }), 1, 0.55, 1, 0.02, 0.025, 0));
    return g;
  },
  bread() {
    const g = new THREE.Group();
    g.add(sph(0.16, M('crustbread', '#b9783a', { roughness: 0.85 }), 1.5, 0.75, 0.95, 0, 0.11, 0));
    for (let i = -1; i <= 1; i++) {
      const cut = box(0.02, 0.01, 0.16, M('crumb', '#e8c88f', { roughness: 0.9 }), i * 0.08, 0.215, 0);
      cut.rotation.y = 0.5;
      g.add(cut);
    }
    return g;
  },
  cookie() {
    const g = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      g.add(cyl(0.1, 0.1, 0.025, M('cookie', '#c88b48', { roughness: 0.8 }), k * 0.03, 0.0125 + k * 0.027, k * 0.02, 20));
      for (let i = 0; i < 5; i++)
        g.add(sph(0.014, M('choc', '#3d2412', { roughness: 0.5 }), 1, 0.6, 1, k * 0.03 + Math.cos(i * 1.3) * 0.06, 0.027 + k * 0.027, k * 0.02 + Math.sin(i * 1.3) * 0.06, 8));
    }
    return g;
  },
  pretzel() {
    const g = new THREE.Group();
    const m = M('pretzel', '#7e4518', { roughness: 0.35 });
    for (const [x, rot] of [[-0.045, 0.3], [0.045, -0.3]]) {
      const t = mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 20), m, x, 0.02, 0);
      t.rotation.x = Math.PI / 2;
      t.rotation.z = rot;
      g.add(t);
    }
    for (let i = 0; i < 8; i++) g.add(box(0.008, 0.006, 0.008, M('salt', '#ffffff'), (Math.random() - 0.5) * 0.18, 0.04, (Math.random() - 0.5) * 0.12));
    return g;
  },
  cereal() {
    const g = new THREE.Group();
    g.add(box(0.3, 0.44, 0.1, stripes('cerealbox', '#e3b21b', '#d2431f', 5), 0, 0.22, 0));
    g.add(sph(0.06, M('cerealbowl', '#ffffff', { roughness: 0.2 }), 1, 0.6, 0.3, 0, 0.25, 0.05));
    return g;
  },
  fries() {
    const g = new THREE.Group();
    g.add(box(0.14, 0.13, 0.08, M('friesbox', '#c8202a', { roughness: 0.5 }), 0, 0.065, 0));
    for (let i = 0; i < 10; i++) {
      const f = box(0.018, 0.14, 0.018, M('fry', '#f2c14e', { roughness: 0.6 }), (Math.random() - 0.5) * 0.11, 0.17, (Math.random() - 0.5) * 0.05);
      f.rotation.z = (Math.random() - 0.5) * 0.4;
      g.add(f);
    }
    return g;
  },
  apple() {
    const g = new THREE.Group();
    g.add(sph(0.1, M('apple', '#b5161e', { roughness: 0.28 }), 1, 0.92, 1, 0, 0.092, 0, 20));
    g.add(cyl(0.006, 0.008, 0.05, M('stem', '#4b3017'), 0, 0.19, 0, 6));
    const leaf = sph(0.025, M('leaf', '#4f8a2b', { roughness: 0.5 }), 1.6, 0.2, 0.8, 0.03, 0.2, 0);
    leaf.rotation.z = 0.4;
    g.add(leaf);
    return g;
  },
  banana() {
    const g = new THREE.Group();
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.17, 0.08, 0), new THREE.Vector3(0, 0.0, 0), new THREE.Vector3(0.17, 0.08, 0));
    const geo = new THREE.TubeGeometry(curve, 20, 0.035, 6, false);
    g.add(mesh(geo, M('banana', '#e8c53a', { roughness: 0.5 }), 0, 0.03, 0));
    g.add(sph(0.012, M('bananatip', '#3b2a12'), 1, 1, 1, 0.17, 0.11, 0, 6));
    g.add(cyl(0.012, 0.016, 0.04, M('bananastem', '#6b6a2a'), -0.18, 0.12, 0, 6));
    return g;
  },
  grapes() {
    const g = new THREE.Group();
    const m = M('grape', '#4a1c4f', { roughness: 0.2 });
    let n = 0;
    for (let layer = 0; layer < 4; layer++) {
      const cnt = 5 - layer;
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2 + layer;
        g.add(sph(0.034, m, 1, 1, 1, Math.cos(a) * 0.045 * (cnt / 5), 0.035 + layer * 0.045, Math.sin(a) * 0.045 * (cnt / 5) + layer * 0.01, 10));
        n++;
      }
    }
    g.add(cyl(0.006, 0.006, 0.06, M('stem'), 0, 0.22, 0.03, 5));
    return g;
  },
  watermelon() {
    const g = new THREE.Group();
    g.add(sph(0.3, stripes('melon', '#2f6b1f', '#173f10', 12), 1.25, 0.85, 0.9, 0, 0.25, 0, 28));
    return g;
  },
  carrot() {
    const g = new THREE.Group();
    const c = mesh(new THREE.ConeGeometry(0.04, 0.28, 12), M('carrot', '#e2701b', { roughness: 0.6 }), 0, 0.04, 0);
    c.rotation.z = Math.PI / 2;
    g.add(c);
    for (let i = -1; i <= 1; i++) {
      const l = mesh(new THREE.ConeGeometry(0.012, 0.12, 5), M('leaf'), 0.18, 0.06 + i * 0.012, i * 0.015);
      l.rotation.z = -Math.PI / 2 + i * 0.3;
      g.add(l);
    }
    return g;
  },
  tomato() {
    const g = new THREE.Group();
    g.add(sph(0.085, M('tomato', '#d02a17', { roughness: 0.2 }), 1, 0.82, 1, 0, 0.07, 0, 18));
    for (let i = 0; i < 5; i++) {
      const s = sph(0.02, M('leaf'), 1.8, 0.25, 0.6, Math.cos(i * 1.26) * 0.022, 0.138, Math.sin(i * 1.26) * 0.022);
      s.rotation.y = -i * 1.26;
      g.add(s);
    }
    return g;
  },
  potato() {
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.1, 14, 10);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + Math.sin(p.getX(i) * 40) * 0.05 + Math.cos(p.getZ(i) * 33) * 0.05;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const m = mesh(geo, M('potato', '#a77f4c', { roughness: 0.9 }), 0, 0.065, 0);
    m.scale.set(1.35, 0.7, 0.9);
    g.add(m);
    return g;
  },
  cabbage() {
    const g = new THREE.Group();
    g.add(sph(0.24, M('cabbage', '#8fbf62', { roughness: 0.55 }), 1, 0.9, 1, 0, 0.22, 0, 24));
    for (let i = 0; i < 6; i++) {
      const leaf = sph(0.2, M('cabbageleaf', '#6fa344', { roughness: 0.6, side: THREE.DoubleSide }), 1, 0.85, 0.35, Math.cos(i) * 0.12, 0.2, Math.sin(i) * 0.12, 16);
      leaf.rotation.y = -i;
      g.add(leaf);
    }
    return g;
  },
  bone() {
    const g = new THREE.Group();
    const m = M('bone', '#efe6d3', { roughness: 0.5 });
    const shaft = cyl(0.022, 0.022, 0.22, m, 0, 0.03, 0, 10);
    shaft.rotation.z = Math.PI / 2;
    g.add(shaft);
    for (const x of [-0.11, 0.11]) for (const z of [-0.022, 0.022]) g.add(sph(0.03, m, 1, 1, 1, x, 0.03, z, 10));
    return g;
  },
};

const protos = new Map();
/** A fresh 3D model of a food (falls back to cheese for unknown keys). */
export function foodMesh(key) {
  const k = BUILD[key] ? key : 'cheese';
  if (!protos.has(k)) protos.set(k, BUILD[k]());
  const g = protos.get(k).clone();
  g.userData.food = key;
  return g;
}
