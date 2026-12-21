import * as THREE from 'three';

// Procedural PBR-ish surfaces (colour + roughness + bump) drawn on canvases — no texture downloads.
// Everything is cached, so each texture is generated once per page load.

const cache = new Map();

// small deterministic RNG so the kitchen looks the same every night
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** Adds per-pixel grain to whatever is drawn on the canvas. */
function grain(ctx, w, h, amount, seed = 1) {
  const r = rng(seed);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function toTex(c, { srgb = true, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function once(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

// ---------------------------------------------------------------- floor tiles
function floorSet() {
  return once('floor', () => {
    const N = 6, S = 256, W = N * S; // 6x6 tiles per texture: 40 and 22 are both whole multiples, so tiles stay aligned
    const r = rng(42);
    const [cc, c] = canvas(W, W);
    const [rc, rgh] = canvas(W, W);
    const [bc, bmp] = canvas(W, W);
    c.fillStyle = '#7d7366';
    c.fillRect(0, 0, W, W);
    rgh.fillStyle = '#e6e6e6';
    rgh.fillRect(0, 0, W, W);
    bmp.fillStyle = '#000';
    bmp.fillRect(0, 0, W, W);
    const G = 7; // grout width
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const px = x * S + G / 2, py = y * S + G / 2, sz = S - G;
        const l = 71 + r() * 8, sat = 16 + r() * 12;
        c.fillStyle = `hsl(${36 + r() * 8}, ${sat}%, ${l}%)`;
        c.fillRect(px, py, sz, sz);
        // marble veins
        for (let v = 0; v < 4; v++) {
          c.strokeStyle = `rgba(120,100,75,${0.04 + r() * 0.08})`;
          c.lineWidth = 0.6 + r() * 2.2;
          c.beginPath();
          let vx = px + r() * sz, vy = py;
          c.moveTo(vx, vy);
          for (let k = 0; k < 6; k++) {
            vx += (r() - 0.5) * 70;
            vy += sz / 6;
            c.lineTo(Math.min(px + sz, Math.max(px, vx)), vy);
          }
          c.stroke();
        }
        // bevel: light top-left edge, dark bottom-right edge
        c.fillStyle = 'rgba(255,255,255,0.25)';
        c.fillRect(px, py, sz, 3);
        c.fillRect(px, py, 3, sz);
        c.fillStyle = 'rgba(0,0,0,0.12)';
        c.fillRect(px, py + sz - 3, sz, 3);
        c.fillRect(px + sz - 3, py, 3, sz);
        const gr = 60 + r() * 25; // glossy glaze, slightly uneven
        rgh.fillStyle = `rgb(${gr},${gr},${gr})`;
        rgh.fillRect(px, py, sz, sz);
        bmp.fillStyle = '#fff';
        bmp.fillRect(px + 2, py + 2, sz - 4, sz - 4);
      }
    // wear: soft grime pooling, duller (rougher) where it sits, plus fine scuffs.
    // Drawn at wrapped offsets so the texture still tiles without seams, and it breaks up the repeat.
    const wrap = [-W, 0, W];
    for (let i = 0; i < 110; i++) {
      const x = r() * W, y = r() * W, rad = 28 + r() * 120, a = 0.035 + r() * 0.07;
      for (const dx of wrap) for (const dy of wrap) {
        const cx = x + dx, cy = y + dy;
        if (cx + rad < 0 || cy + rad < 0 || cx - rad > W || cy - rad > W) continue;
        const gd = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gd.addColorStop(0, `rgba(58,44,30,${a})`);
        gd.addColorStop(1, 'rgba(58,44,30,0)');
        c.fillStyle = gd;
        c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        const gr2 = rgh.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gr2.addColorStop(0, `rgba(255,255,255,${a * 3})`);
        gr2.addColorStop(1, 'rgba(255,255,255,0)');
        rgh.fillStyle = gr2;
        rgh.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
    }
    c.lineCap = 'round';
    for (let i = 0; i < 160; i++) {
      const x = r() * W, y = r() * W, len = 10 + r() * 34, ang = r() * Math.PI;
      c.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`;
      c.lineWidth = 0.6 + r() * 0.8;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      c.stroke();
    }
    grain(c, W, W, 10, 3);
    grain(rgh, W, W, 18, 4);
    bmp.filter = 'blur(2px)';
    bmp.drawImage(bc, 0, 0);
    const rep = [40 / N, 22 / N];
    return { map: toTex(cc, { repeat: rep }), roughnessMap: toTex(rc, { srgb: false, repeat: rep }), bumpMap: toTex(bc, { srgb: false, repeat: rep }) };
  });
}

export function floorMaterial() {
  const t = floorSet();
  return new THREE.MeshStandardMaterial({ ...t, roughness: 1, metalness: 0, bumpScale: 1.2 });
}

// ---------------------------------------------------------------- wood
const WOOD = {
  light: ['#a87a4a', '#8a5f35', '#c39463'],
  dark: ['#6e4a2c', '#4f331d', '#86603d'],
  table: ['#7d5232', '#5c3a20', '#9a6c45'],
  upper: ['#b48552', '#916538', '#cfa070'],
};

function woodSet(tone) {
  return once(`wood-${tone}`, () => {
    const [base, dark, lite] = WOOD[tone];
    const S = 512;
    const r = rng(tone.length * 97);
    const [cc, c] = canvas(S, S);
    const [bc, b] = canvas(S, S);
    c.fillStyle = base;
    c.fillRect(0, 0, S, S);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, S, S);
    // grain: long wavy fibres running along U
    for (let i = 0; i < 220; i++) {
      const y0 = r() * S, amp = 2 + r() * 6, freq = 0.005 + r() * 0.02, ph = r() * 6;
      const col = r() < 0.6 ? dark : lite;
      c.strokeStyle = col;
      c.globalAlpha = 0.08 + r() * 0.22;
      c.lineWidth = 0.5 + r() * 2.5;
      c.beginPath();
      b.strokeStyle = col === dark ? '#5a5a5a' : '#a0a0a0';
      b.globalAlpha = 0.5;
      b.lineWidth = c.lineWidth;
      b.beginPath();
      for (let x = 0; x <= S; x += 8) {
        const y = y0 + Math.sin(x * freq + ph) * amp;
        if (x === 0) { c.moveTo(x, y); b.moveTo(x, y); } else { c.lineTo(x, y); b.lineTo(x, y); }
      }
      c.stroke();
      b.stroke();
    }
    // a couple of knots
    for (let k = 0; k < 2; k++) {
      const kx = r() * S, ky = r() * S;
      for (let ring = 10; ring > 0; ring--) {
        c.globalAlpha = 0.12;
        c.strokeStyle = dark;
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(kx, ky, ring * 4.5, ring * 1.6, 0, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    b.globalAlpha = 1;
    grain(c, S, S, 8, 9);
    return { map: toTex(cc), bumpMap: toTex(bc, { srgb: false }) };
  });
}

export function woodMaterial(tone = 'light', extra = {}) {
  return new THREE.MeshStandardMaterial({ ...woodSet(tone), roughness: 0.55, bumpScale: 0.6, ...extra });
}

// ---------------------------------------------------------------- brushed steel
function steelSet() {
  return once('steel', () => {
    const S = 512;
    const r = rng(7);
    const [cc, c] = canvas(S, S);
    c.fillStyle = '#c3c9cf';
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 3500; i++) {
      c.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(60,70,80,0.12)';
      c.lineWidth = r() * 1.2;
      const y = r() * S, x = r() * S;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 40 + r() * 160, y);
      c.stroke();
    }
    const [rc, rg] = canvas(S, S);
    rg.drawImage(cc, 0, 0);
    grain(rg, S, S, 30, 2);
    return { map: toTex(cc), roughnessMap: toTex(rc, { srgb: false }) };
  });
}

export function steelMaterial(extra = {}) {
  return new THREE.MeshStandardMaterial({ ...steelSet(), metalness: 0.85, roughness: 0.42, ...extra });
}

// ---------------------------------------------------------------- granite worktop
export function graniteMaterial() {
  const t = once('granite', () => {
    const S = 512;
    const r = rng(11);
    const [cc, c] = canvas(S, S);
    c.fillStyle = '#5c544c';
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const v = r();
      c.fillStyle = v < 0.45 ? 'rgba(25,20,18,0.8)' : v < 0.85 ? 'rgba(150,140,128,0.7)' : 'rgba(220,210,195,0.8)';
      const s = 0.6 + r() * 2.6;
      c.fillRect(r() * S, r() * S, s, s);
    }
    grain(c, S, S, 12, 5);
    return { map: toTex(cc) };
  });
  return new THREE.MeshStandardMaterial({ ...t, roughness: 0.25, metalness: 0.05 });
}

// ---------------------------------------------------------------- painted plaster
export function paintMaterial(color = '#d8ccb2', repeat = [6, 2]) {
  const t = once('paint', () => {
    const S = 512;
    const [cc, c] = canvas(S, S);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, S, S);
    const r = rng(23);
    for (let i = 0; i < 400; i++) {
      c.fillStyle = `rgba(0,0,0,${r() * 0.026})`;
      c.beginPath();
      c.arc(r() * S, r() * S, 4 + r() * 30, 0, Math.PI * 2);
      c.fill();
    }
    // faint vertical streaks (old drips / roller marks), drawn wrapped so the tile stays seamless
    for (let i = 0; i < 26; i++) {
      const x = r() * S, w = 2 + r() * 10, h = 80 + r() * 330, y = r() * S;
      const gd = c.createLinearGradient(0, y, 0, y + h);
      gd.addColorStop(0, 'rgba(70,52,30,0)');
      gd.addColorStop(0.35, `rgba(70,52,30,${0.025 + r() * 0.035})`);
      gd.addColorStop(1, 'rgba(70,52,30,0)');
      c.fillStyle = gd;
      for (const dy of [-S, 0, S]) c.fillRect(x, y + dy, w, h);
    }
    grain(c, S, S, 14, 6);
    return cc;
  });
  const map = toTex(t, { repeat });
  return new THREE.MeshStandardMaterial({ color, map, roughness: 0.92, bumpMap: map, bumpScale: 0.4 });
}

// ---------------------------------------------------------------- satin cabinet paint
export function satinMaterial(color) {
  const t = once('satin', () => {
    const S = 256;
    const [cc, c] = canvas(S, S);
    c.fillStyle = '#fff';
    c.fillRect(0, 0, S, S);
    grain(c, S, S, 10, 8);
    return cc;
  });
  return new THREE.MeshStandardMaterial({ color, map: toTex(t), roughness: 0.45 });
}

// ---------------------------------------------------------------- subway-tile backsplash
export function backsplashMaterial() {
  const t = once('splash', () => {
    const W = 512, H = 256, tw = 64, th = 32;
    const r = rng(31);
    const [cc, c] = canvas(W, H);
    c.fillStyle = '#9aa6a6';
    c.fillRect(0, 0, W, H);
    for (let row = 0; row < H / th; row++)
      for (let col = -1; col < W / tw + 1; col++) {
        const x = col * tw + (row % 2 ? tw / 2 : 0), y = row * th;
        const l = 86 + r() * 6;
        c.fillStyle = `hsl(190, 18%, ${l}%)`;
        c.fillRect(x + 2, y + 2, tw - 4, th - 4);
        c.fillStyle = 'rgba(255,255,255,0.45)';
        c.fillRect(x + 4, y + 4, tw - 12, 3);
      }
    grain(c, W, H, 8, 12);
    return cc;
  });
  const map = toTex(t, { repeat: [10, 1.4] });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.15, bumpMap: map, bumpScale: 0.5 });
}

// ---------------------------------------------------------------- woven rug
export function rugMaterial() {
  const t = once('rug', () => {
    const W = 1024, H = 580;
    const r = rng(77);
    const [cc, c] = canvas(W, H);
    c.fillStyle = '#7e2a1f';
    c.fillRect(0, 0, W, H);
    // border bands
    const band = (inset, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.strokeRect(inset, inset, W - inset * 2, H - inset * 2); };
    band(18, 22, '#1f2a44');
    band(40, 6, '#c9a25a');
    band(70, 10, '#1f2a44');
    // repeating diamond pattern
    c.strokeStyle = 'rgba(201,162,90,0.55)';
    c.lineWidth = 3;
    for (let x = 120; x < W - 100; x += 70)
      for (let y = 120; y < H - 100; y += 70) {
        c.beginPath();
        c.moveTo(x, y - 22); c.lineTo(x + 22, y); c.lineTo(x, y + 22); c.lineTo(x - 22, y); c.closePath();
        c.stroke();
      }
    // central medallion
    c.fillStyle = '#1f2a44';
    c.beginPath();
    c.ellipse(W / 2, H / 2, 150, 95, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#c9a25a';
    c.lineWidth = 5;
    c.stroke();
    // weave texture
    for (let x = 0; x < W; x += 3) { c.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; c.fillRect(x, 0, 1, H); }
    for (let y = 0; y < H; y += 3) { c.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`; c.fillRect(0, y, W, 1); }
    grain(c, W, H, 20, 13);
    return cc;
  });
  const map = toTex(t);
  return new THREE.MeshStandardMaterial({ map, roughness: 1, bumpMap: map, bumpScale: 0.8 });
}

// ---------------------------------------------------------------- fur
function furSet() {
  return once('fur', () => {
    const S = 512;
    const r = rng(101);
    const [cc, c] = canvas(S, S);
    c.fillStyle = '#c4c4c4';
    c.fillRect(0, 0, S, S);
    // thousands of short hair strands, mostly lying the same way
    for (let i = 0; i < 26000; i++) {
      const x = r() * S, y = r() * S, len = 3 + r() * 9, a = (r() - 0.5) * 0.7;
      const v = r();
      c.strokeStyle = v < 0.45 ? 'rgba(70,64,58,0.35)' : v < 0.85 ? 'rgba(235,232,226,0.35)' : 'rgba(20,18,16,0.4)';
      c.lineWidth = 0.6 + r() * 0.8;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.stroke();
    }
    grain(c, S, S, 16, 14);
    return { map: toTex(cc, { repeat: [3, 3] }), bumpMap: toTex(cc, { srgb: false, repeat: [3, 3] }) };
  });
}

/** Furry coat: hair-strand texture, soft sheen at grazing angles, tinted per rat. */
export function furMaterial(color, vertexColors = false) {
  return new THREE.MeshPhysicalMaterial({
    ...furSet(),
    color,
    vertexColors,
    roughness: 0.88,
    bumpScale: 1.4,
    sheen: 1,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5),
  });
}

// ---------------------------------------------------------------- flannel (pyjamas)
function flannelSet() {
  return once('flannel', () => {
    const S = 512;
    const r = rng(55);
    const [cc, c] = canvas(S, S);
    c.fillStyle = '#5f7fb8';
    c.fillRect(0, 0, S, S);
    // tartan: wide dark bands, thin light lines, both directions with transparency
    const band = (pos, w, col, vertical) => {
      c.fillStyle = col;
      if (vertical) c.fillRect(pos, 0, w, S); else c.fillRect(0, pos, S, w);
    };
    for (const v of [true, false]) {
      band(40, 70, 'rgba(30,45,85,0.45)', v);
      band(296, 70, 'rgba(30,45,85,0.45)', v);
      band(170, 12, 'rgba(235,240,250,0.35)', v);
      band(426, 12, 'rgba(235,240,250,0.35)', v);
      band(120, 5, 'rgba(180,40,50,0.4)', v);
      band(376, 5, 'rgba(180,40,50,0.4)', v);
    }
    // twill weave
    for (let i = -S; i < S; i += 3) {
      c.strokeStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + S, S);
      c.stroke();
    }
    grain(c, S, S, 18, 56);
    return { map: toTex(cc, { repeat: [2, 2] }), bumpMap: toTex(cc, { srgb: false, repeat: [2, 2] }) };
  });
}

/** Soft brushed-cotton plaid with fabric sheen. */
export function flannelMaterial() {
  return new THREE.MeshPhysicalMaterial({ ...flannelSet(), roughness: 0.92, bumpScale: 0.6, sheen: 0.8, sheenRoughness: 0.6, sheenColor: new THREE.Color('#c9d6f0') });
}

export function skinMaterial(color = '#e3b496') {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, sheen: 0.25, sheenColor: new THREE.Color('#ffd9c4'), clearcoat: 0.08 });
}
