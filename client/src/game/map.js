import { COLS, ROWS, TILE, FLOOR, WALL, SOLID, UNDER } from './constants';

// x, y, w, h in tiles. `pool` = foods it can hold, `time` = seconds to steal one, `noise` = how loud it is.
export const APPLIANCE_DEFS = [
  { id: 'cupA', kind: 'cupboard', name: 'Cupboard', x: 1, y: 1, w: 4, h: 2, pool: ['bread', 'cookie', 'pretzel', 'cereal'], stock: 3, time: 1.5, noise: 10, lockable: true },
  { id: 'cupB', kind: 'cupboard', name: 'Cupboard', x: 5, y: 1, w: 4, h: 2, pool: ['bread', 'cookie', 'pretzel', 'cereal'], stock: 3, time: 1.5, noise: 10, lockable: true },
  { id: 'counter1', kind: 'counter', x: 9, y: 1, w: 3, h: 2 },
  { id: 'stove', kind: 'stove', name: 'Stove', x: 12, y: 1, w: 4, h: 2, pool: ['dumpling', 'egg'], stock: 3, time: 1.4, noise: 8 },
  { id: 'counter2', kind: 'counter', x: 16, y: 1, w: 2, h: 2 },
  { id: 'sink', kind: 'sink', x: 18, y: 1, w: 4, h: 2 },
  { id: 'counter3', kind: 'counter', x: 22, y: 1, w: 2, h: 2 },
  { id: 'micro', kind: 'microwave', name: 'Microwave', x: 24, y: 1, w: 3, h: 2, pool: ['pizza', 'popcorn'], stock: 3, time: 1.8, noise: 26 },
  { id: 'cupC', kind: 'cupboard', name: 'Cupboard', x: 27, y: 1, w: 4, h: 2, pool: ['bread', 'cookie', 'pretzel', 'cereal'], stock: 3, time: 1.5, noise: 10, lockable: true },
  { id: 'counter4', kind: 'counter', x: 31, y: 1, w: 3, h: 2 },
  { id: 'fridge', kind: 'fridge', name: 'Refrigerator', x: 34, y: 1, w: 5, h: 4, pool: ['cheese', 'sausage', 'chicken', 'milk', 'cake'], stock: 5, time: 2.2, noise: 18, lockable: true },
  { id: 'pantry', kind: 'pantry', name: 'Pantry', x: 37, y: 8, w: 2, h: 5, pool: ['bread', 'cookie', 'cereal', 'pretzel', 'cheese'], stock: 4, time: 1.6, noise: 10, lockable: true },
  { id: 'table', kind: 'table', name: 'Dinner Table', x: 15, y: 9, w: 8, h: 4, pool: ['chicken', 'fries', 'cake', 'pizza'], stock: 3, time: 1.0, noise: 5 },
  { id: 'chairL', kind: 'chair', x: 14, y: 10, w: 1, h: 2 },
  { id: 'chairR', kind: 'chair', x: 23, y: 10, w: 1, h: 2 },
  { id: 'fruit', kind: 'fruit', name: 'Fruit Basket', x: 6, y: 14, w: 2, h: 2, pool: ['apple', 'banana', 'grapes', 'watermelon'], stock: 5, time: 0.8, noise: 3 },
  { id: 'veg', kind: 'veg', name: 'Vegetable Rack', x: 28, y: 15, w: 3, h: 3, pool: ['carrot', 'tomato', 'potato', 'cabbage'], stock: 5, time: 0.8, noise: 3 },
  { id: 'trash', kind: 'trash', name: 'Trash Bin', x: 37, y: 17, w: 2, h: 2, pool: ['bone'], stock: 4, time: 0.7, noise: 14 },
];

// Things a rat can knock off a counter (press E next to it). The crash is a loud noise: it can lure the human away
// from where you are heading, or wake them up. x/y = spot on the counter top, land = where it ends up on the floor.
export const PROP_DEFS = [
  { id: 'cans', kind: 'cans', label: 'tin cans', icon: '🥫', on: 'counter1', x: 10.5, y: 1.8, land: { x: 10.6, y: 3.9 }, noise: 26 },
  { id: 'mug', kind: 'mug', label: 'coffee mug', icon: '☕', on: 'counter2', x: 17.0, y: 1.7, land: { x: 16.7, y: 3.8 }, noise: 18 },
  { id: 'plates', kind: 'plates', label: 'stack of plates', icon: '🍽️', on: 'sink', x: 19.0, y: 2.2, land: { x: 19.2, y: 4.0 }, noise: 30 },
  { id: 'jar', kind: 'jar', label: 'cookie jar', icon: '🍪', on: 'counter3', x: 22.9, y: 1.8, land: { x: 22.6, y: 3.9 }, noise: 24 },
  { id: 'glass', kind: 'glass', label: 'water glass', icon: '🥛', on: 'counter4', x: 32.0, y: 1.9, land: { x: 32.3, y: 3.8 }, noise: 20 },
];

// Things a rat can gnaw its way into (hold G): wood and plastic. The result is a hideout hole that joins the tunnels.
export const GNAW = {
  veg: { mat: 'wood', time: 3.2, label: 'the wooden rack' },
  pantry: { mat: 'wood', time: 3.8, label: 'the pantry door' },
  cupboard: { mat: 'wood', time: 3.8, label: 'the cupboard' },
  fruit: { mat: 'plastic', time: 2.6, label: 'the plastic basket' },
  trash: { mat: 'plastic', time: 2.8, label: 'the plastic bin' },
};

// Flat tops a rat can stand on, in tiles. h = height of the top in 3D units. The counter run is one long surface
// (cupboards, stove, sink and microwave all sit under the same worktop).
export const SURFACES = {
  counter: { id: 'counter', label: 'counter', h: 3.12, x0: 1, y0: 1, x1: 34, y1: 3 },
  table: { id: 'table', label: 'table', h: 2.74, x0: 15, y0: 9, x1: 23, y1: 13 },
};

// Ways up. x/y = where the rat stands to start, `via` = [x, y, height] stops on the way, `top` = where it ends up (tiles).
// The table has no spot: any rat on a chair, under it or beside it can climb a leg (see Game.climbTarget).
export const CLIMB_SPOTS = [
  { id: 'drawers', kind: 'drawers', surface: 'counter', icon: '🗄️', label: 'the open drawers', x: 3.3, y: 4.3, via: [[3.3, 3.8, 0.9], [3.3, 3.5, 1.75], [3.3, 3.2, 2.6]], top: { x: 3.3, y: 2.4 }, dur: 1.5 },
  { id: 'towel', kind: 'towel', surface: 'counter', icon: '🧣', label: 'the dish towel', x: 17.2, y: 3.65, via: [[17.2, 3.25, 1.2], [17.2, 3.1, 2.4]], top: { x: 17.2, y: 2.4 }, dur: 1.3 },
  { id: 'cord', kind: 'cord', surface: 'counter', icon: '🔌', label: 'the power cord', x: 26.6, y: 3.9, via: [[26.6, 3.5, 1.0], [26.6, 3.3, 2.2]], top: { x: 26.6, y: 2.4 }, dur: 1.3 },
];

// Everywhere Roger checks when he searches the kitchen (and patrols, least-recently-visited first).
// k = what he does there: 'under' = crouch and peek under the table, 'top' = look up at the table top...
export const SEARCH_SPOTS = [
  { x: 3, y: 4, k: 'counter' }, { x: 8, y: 4, k: 'counter' }, { x: 11, y: 4, k: 'counter' }, { x: 14, y: 4, k: 'stove' },
  { x: 20, y: 4, k: 'sink' }, { x: 25, y: 4, k: 'micro' }, { x: 29, y: 4, k: 'counter' }, { x: 32, y: 4, k: 'counter' },
  { x: 36, y: 6, k: 'fridge' }, { x: 35, y: 10, k: 'pantry' }, { x: 29, y: 13, k: 'veg' }, { x: 35, y: 19, k: 'trash' },
  { x: 7, y: 17, k: 'fruit' }, { x: 2, y: 18, k: 'nest' }, { x: 3, y: 12, k: 'wall' }, { x: 3, y: 8, k: 'wall' },
  { x: 13, y: 11, k: 'under' }, { x: 24, y: 11, k: 'under' }, { x: 19, y: 14, k: 'under' }, { x: 19, y: 8, k: 'top' },
  { x: 10, y: 9, k: 'open' }, { x: 28, y: 8, k: 'open' }, { x: 12, y: 16, k: 'open' }, { x: 23, y: 17, k: 'open' },
  { x: 19, y: 19, k: 'door' }, { x: 31, y: 19, k: 'open' }, { x: 5, y: 20, k: 'open' },
];

// Places the human likes to walk to.
export const HUMAN_POIS = [
  { x: 36, y: 6, label: 'fridge' }, { x: 20, y: 4, label: 'sink' }, { x: 14, y: 3, label: 'stove' },
  { x: 25, y: 4, label: 'microwave' }, { x: 3, y: 4, label: 'cupboard' }, { x: 19, y: 14, label: 'table' },
  { x: 35, y: 11, label: 'pantry' }, { x: 7, y: 17, label: 'fruit' }, { x: 29, y: 13, label: 'veg' },
  { x: 35, y: 18, label: 'trash' }, { x: 10, y: 10, label: 'middle' }, { x: 27, y: 9, label: 'middle' },
];

export const SENSOR_SPOTS = [
  { x: 36.5, y: 7, r: 2.6 }, { x: 25.5, y: 4.5, r: 2.4 }, { x: 34.5, y: 10.5, r: 2.5 },
  { x: 29.5, y: 13.5, r: 2.4 }, { x: 7, y: 12.5, r: 2.4 }, { x: 4, y: 5, r: 2.5 },
];

export function buildGrid() {
  const g = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++)
      g[y * COLS + x] = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? WALL : FLOOR;
  for (const a of APPLIANCE_DEFS) {
    const t = a.kind === 'table' || a.kind === 'chair' ? UNDER : SOLID;
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) g[y * COLS + x] = t;
  }
  return g;
}

export const tileAt = (g, tx, ty) => (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? WALL : g[ty * COLS + tx]);
export const toTile = (px) => Math.floor(px / TILE);
export const center = (t) => t * TILE + TILE / 2;
