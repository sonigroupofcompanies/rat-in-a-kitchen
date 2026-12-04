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
