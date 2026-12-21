import { TILE, COLS, ROWS, WIDTH, HEIGHT, WALL } from './constants';
import { tileAt } from './map';

// Clean, dark "tactical" minimap: drawn on a WIDTH x HEIGHT canvas that CSS shrinks to ~300px,
// so strokes are drawn thick.

const C = {
  bg: '#0b0e12',
  floor: '#1a1f26',
  grid: 'rgba(255,255,255,0.035)',
  wall: '#3b424c',
  block: '#2b323b',
  blockEdge: 'rgba(255,255,255,0.14)',
  under: 'rgba(255,255,255,0.05)',
  food: '#e8b04a',
  lock: '#d0654a',
  hole: '#e8c25a',
  me: '#ffd34d',
  p2: '#6fe3ff',
  mate: '#d9dde3',
  human: '#f2efe8',
  cat: '#e8923a',
  vac: '#8a929c',
  trap: '#ff4a3a',
  glue: '#ffb020',
  search: '#ff9b2e',
};

let staticLayer = null;
let staticFor = null;

function drawStatic(game) {
  const c = document.createElement('canvas');
  c.width = WIDTH;
  c.height = HEIGHT;
  const ctx = c.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = C.floor;
  ctx.fillRect(TILE, TILE, WIDTH - TILE * 2, HEIGHT - TILE * 2);
  ctx.strokeStyle = C.grid;
  ctx.lineWidth = 2;
  for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, TILE); ctx.lineTo(x * TILE, HEIGHT - TILE); ctx.stroke(); }
  for (let y = 1; y < ROWS; y++) { ctx.beginPath(); ctx.moveTo(TILE, y * TILE); ctx.lineTo(WIDTH - TILE, y * TILE); ctx.stroke(); }
  // walls
  ctx.fillStyle = C.wall;
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) if (tileAt(game.grid, x, y) === WALL) ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
  // furniture
  for (const a of game.appliances) {
    const { x, y, w, h } = a.rect;
    const under = a.kind === 'table' || a.kind === 'chair';
    if (under) {
      // hiding spot: hatched
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      ctx.fillStyle = C.under;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 3;
      for (let k = -h; k < w; k += 14) { ctx.beginPath(); ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); ctx.stroke(); }
      ctx.restore();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = C.block;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.strokeStyle = C.blockEdge;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    }
  }
  return c;
}

function arrow(ctx, x, y, dir, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, -size * 0.65);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, size * 0.65);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function dot(ctx, x, y, r, color, ring = false) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (ring) {
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

export function drawMinimap(ctx, game) {
  if (staticFor !== game) {
    staticLayer = drawStatic(game);
    staticFor = game;
  }
  const t = game.time;
  ctx.drawImage(staticLayer, 0, 0);

  // food sources that still have something: a small amber pip (red if locked)
  for (const a of game.appliances) {
    if (!a.pool || !a.items.length) continue;
    const cx = a.rect.x + a.rect.w / 2, cy = a.rect.y + a.rect.h / 2;
    dot(ctx, cx, cy, 9, a.locked ? C.lock : C.food, true);
  }
  // tunnel network: curved earth-coloured paths from the nest to every open hole
  const nestHole = game.holes[0];
  ctx.save();
  ctx.lineCap = 'round';
  for (const h of game.holes) {
    if (h === nestHole || !h.open) continue;
    const mx = (nestHole.mx + h.mx) / 2, my = (nestHole.my + h.my) / 2;
    const dx = h.mx - nestHole.mx, dy = h.my - nestHole.my, len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(60, len * 0.18);
    const cx = mx + (-dy / len) * bend, cy = my + (dx / len) * bend;
    ctx.strokeStyle = 'rgba(70,44,22,0.8)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(nestHole.mx, nestHole.my); ctx.quadraticCurveTo(cx, cy, h.mx, h.my); ctx.stroke();
    ctx.strokeStyle = 'rgba(205,160,104,0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.moveTo(nestHole.mx, nestHole.my); ctx.quadraticCurveTo(cx, cy, h.mx, h.my); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  // holes
  for (const h of game.holes) {
    if (!h.open) {
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(h.mx - 8, h.my - 8); ctx.lineTo(h.mx + 8, h.my + 8); ctx.moveTo(h.mx + 8, h.my - 8); ctx.lineTo(h.mx - 8, h.my + 8); ctx.stroke();
      continue;
    }
    if (h.type === 'nest') {
      ctx.strokeStyle = C.hole;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(h.mx, h.my, 20 + Math.sin(t * 3) * 3, 0, Math.PI * 2); ctx.stroke();
    }
    dot(ctx, h.mx, h.my, 9, C.hole, true);
  }
  // sensors light up when triggered
  for (const s of game.sensors) {
    if (s.on > 0) {
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
      g.addColorStop(0, 'rgba(255,226,170,0.45)');
      g.addColorStop(1, 'rgba(255,226,170,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    dot(ctx, s.x, s.y, 6, s.on > 0 ? '#ffe2aa' : '#59606a');
  }
  // traps your rat can sense (close by) — or all of them when the lights are on
  const players = game.rats.filter((r) => r.controller !== 'ai' && r.state === 'active');
  for (const tr of game.traps) {
    if (!tr.armed) continue;
    const sensed = game.light > 0.5 || players.some((r) => Math.hypot(r.x - tr.x, r.y - tr.y) < TILE * 6);
    if (!sensed) continue;
    ctx.strokeStyle = tr.type === 'snap' ? C.trap : C.glue;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(tr.x - 9, tr.y - 9); ctx.lineTo(tr.x + 9, tr.y + 9); ctx.moveTo(tr.x + 9, tr.y - 9); ctx.lineTo(tr.x - 9, tr.y + 9); ctx.stroke();
  }
  for (const d of game.drops) dot(ctx, d.x, d.y, 6, C.food);

  // human: vision cone (yellow → red as they notice) and position
  const h = game.human;
  if (h.present) {
    if (h.state !== 'leaving') {
      const range = game.level.vision * TILE;
      const alarm = h.state === 'chase' || h.state === 'aim' ? 1 : h.alert || 0;
      const r = Math.round(255), gg = Math.round(230 - alarm * 170), b = Math.round(140 - alarm * 100);
      ctx.fillStyle = `rgba(${r},${gg},${b},${0.16 + alarm * 0.14})`;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.arc(h.x, h.y, range, h.dir - 0.72, h.dir + 0.72); ctx.closePath(); ctx.fill();
    }
    if (h.searchPos && h.state !== 'chase') {
      ctx.strokeStyle = C.search;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 9]);
      ctx.beginPath(); ctx.arc(h.searchPos.x, h.searchPos.y, TILE * 1.5, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (h.state === 'aim' && h.aim) {
      // the pellet's aim point: a red ring that tightens, and a line from the gun
      const k = Math.min(1, h.aim.t / h.aim.time);
      ctx.strokeStyle = h.aim.lock ? '#ff3b30' : '#ffb04a';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.aim.px, h.aim.py); ctx.stroke();
      ctx.beginPath(); ctx.arc(h.aim.px, h.aim.py, 34 - k * 20, 0, Math.PI * 2); ctx.stroke();
    }
    dot(ctx, h.x, h.y, 16, h.state === 'chase' || h.state === 'aim' ? '#ff5a4a' : C.human, true);
  }
  if (game.cat) dot(ctx, game.cat.x, game.cat.y, 11, game.cat.state === 'chase' ? '#ff5a4a' : C.cat, true);
  if (game.vacuum) dot(ctx, game.vacuum.x, game.vacuum.y, 12, C.vac, true);

  // rats: teammates as dots, players as arrows
  for (const r of game.rats) {
    if (r.state === 'dead' || r.state === 'tunnel') continue;
    const hidden = r.state === 'hidden';
    if (r.controller === 'ai') {
      dot(ctx, r.x, r.y, 9, hidden ? 'rgba(217,221,227,0.35)' : C.mate, true);
      if (r.carrying) dot(ctx, r.x, r.y, 4, C.food);
    } else {
      const col = r.controller === game.localSlot ? C.me : C.p2;
      if (hidden) dot(ctx, r.x, r.y, 10, col);
      else arrow(ctx, r.x, r.y, r.dir, 22, col);
      if (r.carrying) dot(ctx, r.x, r.y, 5, C.food);
    }
  }
}
