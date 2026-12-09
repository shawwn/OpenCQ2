// Caves and pits by cellular automaton, as the original's CellularAutomata.
import { F } from './core.js';

// Tiles of `wallT` in the 3x3 block around (x, y), counting off-map as wall.
function wallsAround(g, grid, x, y, wallT) {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    if (y + dy < 0 || y + dy > g.h - 1) {
      n += 3;
      continue;
    }
    for (let dx = -1; dx <= 1; dx++) if (x + dx < 0 || x + dx > g.w - 1 || grid[(y + dy) * g.w + x + dx] === wallT) n++;
  }
  return n;
}

// The map's border stays wall. Inside, each tile starts as wall with a chance
// between `lo` and `hi` that rises and falls along two sine waves across and
// two down the map (random periods of 3 to 10 tiles and phases), then
// `rounds` rounds turn tiles with 5 or more walls around them to wall and the
// rest to `openT`.
function caMap(g, lo, hi, rounds, wallT, openT) {
  const R = g.R;
  let a = new Array(g.w * g.h).fill(wallT);
  let b = new Array(g.w * g.h).fill(wallT);
  const f1 = 1 / (3 + 7 * R.float()), p1 = R.float() * 2 * Math.PI;
  const f2 = 1 / (3 + 7 * R.float()), p2 = R.float() * 2 * Math.PI;
  const f3 = 1 / (3 + 7 * R.float()), p3 = R.float() * 2 * Math.PI;
  const f4 = 1 / (3 + 7 * R.float()), p4 = R.float() * 2 * Math.PI;
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      const wave = (Math.sin(f1 * x + p1) + Math.sin(f2 * x + p2) + Math.sin(f3 * y + p3) + Math.sin(f4 * y + p4) + 4) / 8;
      a[y * g.w + x] = R.float() < lo + (hi - lo) * wave ? wallT : openT;
    }
  for (let r = 0; r < rounds; r++) {
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) b[y * g.w + x] = wallsAround(g, a, x, y, wallT) >= 5 ? wallT : openT;
    [a, b] = [b, a];
  }
  return a;
}

// The whole map becomes the cave; every walkable tile may hold loot.
export function generateMap(g, lo, hi, rounds, wallT, openT) {
  const grid = caMap(g, lo, hi, rounds, wallT, openT);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      g.set(x, y, grid[y * g.w + x]);
      if (g.has(x, y, F.WALK)) g.setFlag(x, y, F.ROOM);
    }
}

// Pits (`pitT`) wherever a second automaton puts them over tiles of `onT`.
export function generatePits(g, lo, hi, rounds, pitT, onT) {
  const grid = caMap(g, lo, hi, rounds, pitT, 'generic');
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) if (grid[y * g.w + x] === pitT && g.type(x, y) === onT) g.set(x, y, pitT);
}
