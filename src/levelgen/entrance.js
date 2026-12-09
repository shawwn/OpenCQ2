// Entrances and exits, as the original's EntranceExit helper. The entrance is
// a two-wide gap in the bottom edge whose tiles carry F.ENTRY; the exit is
// stairs on the top row (outdoors) or a door with stairs behind it (indoors).
import { F } from './core.js';

const WALK = F.WALK;

// A road two tiles wide from the top (exit) or bottom (entrance) edge to the
// first spot where the road type already lies two wide. Columns x0..x1-1 are
// tried; a column whose first road tiles are two wide is preferred over one
// that only touched road on one side. Each candidate is kept by reservoir
// sampling (1/n), as the original.
export function entranceExitRoad(g, x0, x1, exit, road) {
  const half = Math.floor(g.h / 2);
  let clean = -1, cleanN = 0, touched = -1, touchedN = 0;
  for (let x = x0; x < x1; x++) {
    let y = exit ? 0 : g.h - 1;
    let ok = false, side = false;
    while (y !== half) {
      const a = g.type(x, y) === road, b = g.type(x + 1, y) === road;
      if (a && b) {
        ok = !side;
        break;
      }
      if (a || b) side = true;
      y += exit ? 1 : -1;
    }
    if (ok && g.R.float() < 1 / ++cleanN) clean = x;
    if (side && g.R.float() < 1 / ++touchedN) touched = x;
  }
  const x = cleanN === 0 ? touched : clean;
  if (exit) {
    g.exitX = x;
    g.set(x, 0, 'stairs');
    g.set(x + 1, 0, 'stairs');
  } else {
    g.entranceX = x;
    const y = g.h - 1;
    g.set(x, y, road);
    g.set(x + 1, y, road);
    g.setFlag(x, y, F.ENTRY);
    g.setFlag(x + 1, y, F.ENTRY);
  }
  for (let y = exit ? 1 : g.h - 2; y !== half; y += exit ? 1 : -1) {
    if (g.type(x, y) === road) return;
    g.set(x, y, road);
    g.set(x + 1, y, road);
  }
}

// Picks a column for a path from the bottom edge: ten random tries for a
// column with two walkable tiles side by side in the lower half, then a
// reservoir pick over every column. Returns -1 when there is none.
function pickColumn(g, x0, x1, yFrom, yTo, step) {
  const ok = (x, y) => g.has(x, y, WALK) && g.has(x + 1, y, WALK);
  const inRange = (y) => (step < 0 ? y > yTo : y < yTo);
  for (let tries = 10; tries > 0; tries--) {
    const x = Math.floor(x0 + g.R.float() * (x1 - x0));
    for (let y = yFrom; inRange(y); y += step) if (ok(x, y)) return x;
  }
  let pick = -1, n = 0;
  for (let x = x0; x < x1; x++)
    for (let y = yFrom; inRange(y); y += step)
      if (g.has(x, y, WALK)) {
        if (g.has(x + 1, y, WALK)) {
          if (g.R.float() <= 1 / ++n) pick = x;
          break;
        }
      }
  return pick;
}

// A dirt path from the bottom edge up to walkable ground, with ragged sides
// (and bushes on them when `bushes`). Returns false when no column works.
export function entrancePath(g, x0, x1, bushes) {
  const x = pickColumn(g, x0, x1, g.h - 2, g.h / 2, -1);
  if (x === -1) return false;
  g.entranceX = x;
  const bottom = g.h - 1;
  g.set(x, bottom, 'dirt');
  g.set(x + 1, bottom, 'dirt');
  g.setFlag(x, bottom, F.ENTRY);
  g.setFlag(x + 1, bottom, F.ENTRY);
  for (let y = g.h - 2; y > g.h / 2; y--) {
    if (g.has(x, y, WALK) && g.has(x + 1, y, WALK)) break;
    g.set(x, y, 'dirt');
    g.set(x + 1, y, 'dirt');
    if (!g.has(x - 1, y, WALK) && g.R.float() < 0.4) g.set(x - 1, y, bushes && g.R.float() < 0.5 ? 'bush' : 'dirt');
    // as the original, the right-hand side is decided by the left-hand tile
    if (!g.has(x - 1, y, WALK) && g.R.float() < 0.4) g.set(x + 2, y, bushes && g.R.float() < 0.5 ? 'bush' : 'dirt');
  }
  return true;
}

// Stairs `width` wide on the top row and a path of `road` down to walkable
// ground, at least `minLen` rows long, drifting up to `drift` columns either
// way. Rough wall beside the path is broken up, with bushes when `bushes`.
export function exitPath(g, x0, x1, width, drift, minLen, bushes, road) {
  if (drift >= width) drift = width - 1;
  const x = pickColumn(g, x0, x1, 1, g.h - 10, 1);
  if (x === -1) return false;
  g.exitX = x;
  for (let k = 0; k < width; k++) g.set(x + k, 0, 'stairs');
  // the stop test watches the starting column while the path itself drifts
  const lo = x - drift, hi = x + drift;
  let cx = x;
  for (let y = 1; y < g.h - 10; y++) {
    if (y >= minLen && g.has(x, y, WALK) && g.has(x + 1, y, WALK)) break;
    for (let k = 0; k < width; k++) g.set(cx + k, y, road);
    if (g.type(cx - 1, y) === 'roughwall' && g.R.float() < 0.4) g.set(cx - 1, y, bushes && g.R.float() < 0.5 ? 'bush' : road);
    if (g.type(cx + width, y) === 'roughwall' && g.R.float() < 0.4) g.set(cx + width, y, bushes && g.R.float() < 0.5 ? 'bush' : road);
    if (cx > lo && g.R.float() < 0.15) cx--;
    else if (cx < hi && g.R.float() < 0.15) cx++;
  }
  return true;
}

// Two shut doors (that can't be opened) in a wall, set by score: low on the
// map and near column `near`, better still with floor beyond. The entry flag
// goes on the floor just inside.
export function indoorsEntrance(g, near) {
  let bx = -1, by = -1, best = -10000;
  for (let y = Math.floor(g.h / 2); y < g.h - 1; y++)
    for (let x = 1; x < g.w - 3; x++) {
      if (g.type(x, y) !== 'floor' || g.type(x + 1, y) !== 'floor') continue;
      if (![-1, 0, 1, 2].every((d) => g.type(x + d, y + 1) === 'wall')) continue;
      let score = 1000 - Math.trunc(Math.abs(x - near)) + 4 * y;
      if (g.type(x, y - 1) === 'floor' && g.type(x + 1, y - 1) === 'floor') score += 20;
      if (score > best) [bx, by, best] = [x, y, score];
    }
  if (best <= 0) return false;
  for (const x of [bx, bx + 1]) {
    g.set(x, by + 1, 'doorClosed');
    g.setSpec(x, by + 1, 'SinglePathUD');
    g.clearFlag(x, by + 1, F.DOOR);
    g.setFlag(x, by, F.ENTRY);
  }
  return true;
}

// Two shut doors in a wall high on the map near column `near`, with stairs on
// the floor below them.
export function indoorsExit(g, near) {
  let bx = -1, by = -1, best = -10000;
  for (let y = 0; y < g.h - 4; y++)
    for (let x = 1; x < g.w - 3; x++) {
      if (![-1, 0, 1, 2].every((d) => g.type(x + d, y) === 'wall')) continue;
      if (g.type(x, y + 1) !== 'floor' || g.type(x + 1, y + 1) !== 'floor') continue;
      let score = 1000 - Math.trunc(Math.abs(x - near)) - 4 * y;
      if (g.type(x, y + 2) === 'floor' && g.type(x + 1, y + 2) === 'floor') score += 20;
      if (score > best) [bx, by, best] = [x, y, score];
    }
  if (best <= 0) return false;
  for (const x of [bx, bx + 1]) {
    g.set(x, by, 'doorClosed');
    g.setSpec(x, by, 'SinglePathUD');
    g.clearFlag(x, by, F.DOOR);
    g.set(x, by + 1, 'stairs');
  }
  return true;
}
