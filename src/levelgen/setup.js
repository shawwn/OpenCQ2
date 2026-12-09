// Where a level starts and ends, as the original's
// CqLevel.determineEntranceAndExit.
import { F } from './core.js';

// Returns { start: {x, y}, exit: {x, y} | null } and turns the exit tile into
// stairs when the script didn't make any.
//  - The start is the walkable entry tile (F.ENTRY) nearest `lastTile`, where
//    the player stood when leaving the previous level. Without one it is a
//    random walkable tile (story mode) or one far along a random slope (the
//    endless tower, `tower`).
//  - Unless the script placed stairs or this is the act's last level, the
//    exit is a walkable tile far from the start: distance capped at 45% of the
//    map width (1000 in the tower), plus up to 5 (20) tiles of randomness.
export function entranceAndExit(g, { lastTile = null, tower = false, lastLevel = false } = {}) {
  const R = g.R;
  const sx = R.floatRanged(-1000, 1000) / g.w;
  const sy = R.floatRanged(-1000, 1000) / g.h;
  let bx = 0, by = 0, best = 0, walkable = 0, stairs = false;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      let score = 0;
      const walk = g.has(x, y, F.WALK);
      if (g.has(x, y, F.ENTRY) && walk) {
        score = 10000;
        if (lastTile) score -= Math.trunc(Math.abs(x - lastTile.x)) + Math.trunc(Math.abs(y - lastTile.y));
      } else if (walk) {
        if (tower) score = 5000 - Math.floor(sx * x + sy * y) + R.intRanged(0, 100);
        else if (R.float() <= 1 / ++walkable) score = 500;
      }
      // ties go to the later tile, as the original
      if (score >= best) [bx, by, best] = [x, y, score];
      if (g.has(x, y, F.STAIRS)) stairs = true;
    }
  const start = { x: bx, y: by };
  if (stairs || lastLevel) return { start, exit: null };
  const cap = tower ? 1000 : Math.trunc(0.45 * g.w);
  let ex = 1, ey = 1, far = -1000;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (!g.has(x, y, F.WALK)) continue;
      const d = Math.sqrt((start.x - x) ** 2 + (start.y - y) ** 2);
      const score = Math.trunc(1000 * (Math.min(d, cap) + (tower ? 20 : 5) * R.float()));
      if (score > far) [ex, ey, far] = [x, y, score];
    }
  g.set(ex, ey, 'stairs');
  return { start, exit: { x: ex, y: ey } };
}
