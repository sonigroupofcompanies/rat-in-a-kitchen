import { COLS, ROWS } from './constants';

/**
 * Grid A*. `walkable(x,y)` decides passable tiles, `cost(x,y)` adds extra cost (e.g. traps).
 * diagonal=true allows 8-way moves without cutting corners.
 */
export function findPath(sx, sy, gx, gy, walkable, { diagonal = false, cost = null, maxIter = 4000 } = {}) {
  if (!walkable(gx, gy)) return null;
  if (sx === gx && sy === gy) return [];
  const N = COLS * ROWS;
  const g = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = [];
  const h = (x, y) => {
    const dx = Math.abs(x - gx), dy = Math.abs(y - gy);
    return diagonal ? Math.max(dx, dy) + 0.414 * Math.min(dx, dy) : dx + dy;
  };
  const push = (n, f) => {
    heap.push([f, n]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const start = sy * COLS + sx;
  g[start] = 0;
  push(start, h(sx, sy));
  const dirs = diagonal
    ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
    : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let iter = 0;
  while (heap.length && iter++ < maxIter) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % COLS, cy = (cur / COLS) | 0;
    if (cx === gx && cy === gy) {
      const path = [];
      let n = cur;
      while (n !== start) {
        path.push({ x: n % COLS, y: (n / COLS) | 0 });
        n = came[n];
      }
      return path.reverse();
    }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (!walkable(nx, ny)) continue;
      if (dx && dy && (!walkable(cx + dx, cy) || !walkable(cx, cy + dy))) continue;
      const ni = ny * COLS + nx;
      if (closed[ni]) continue;
      const step = (dx && dy ? 1.414 : 1) + (cost ? cost(nx, ny) : 0);
      const ng = g[cur] + step;
      if (ng < g[ni]) {
        g[ni] = ng;
        came[ni] = cur;
        push(ni, ng + h(nx, ny));
      }
    }
  }
  return null;
}
