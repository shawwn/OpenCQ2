// The endless tower's way up and way in (the original's Tower helper).
import { F } from './core.js';

const isWall = (t) => t === 'wall' || t === 'roughwall';

// The stairs go into a wall: a walkable tile (no bushes) under three wall
// tiles whose own row above is solid too; scored toward a random slant of
// the map. The walkable tile gets the stairs flag; the wall above shows the
// stairs (locked, on boss floors, until the boss's key opens them). The way
// in is the walkable tile farthest from the stairs along that same slant.
export function placeTowerEntranceExit(g, locked) {
  const R = g.R;
  const sx = R.floatRanged(-1000, 1000) / g.w, sy = R.floatRanged(-1000, 1000) / g.h;
  let bx = 0, by = 0, best = 0;
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      if (!g.has(x, y, F.WALK) || g.has(x, y, F.RUSTLE)) continue;
      if (!isWall(g.type(x - 1, y - 1)) || !isWall(g.type(x, y - 1)) || !isWall(g.type(x + 1, y - 1))) continue;
      if (!(y === 1 || (g.has(x - 1, y - 2, F.VIEW) && g.has(x, y - 2, F.VIEW) && g.has(x + 1, y - 2, F.VIEW) && (y <= 2 || g.has(x, y - 3, F.VIEW))))) continue;
      const s = 5000 - Math.floor(sx * x + sy * y) + R.intRanged(0, 100);
      if (s >= best) {
        bx = x;
        by = y;
        best = s;
      }
    }
  if (best === 0) return false;
  g.set(bx, by - 1, locked ? 'stairLocked' : 'stairUp');
  g.setFlag(bx, by, F.STAIRS);
  let ex = 16, ey = 16, eb = -10000;
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      if (!g.has(x, y, F.WALK)) continue;
      const d = Math.hypot(bx - x, by - y);
      const s = 5000 + Math.round(40 * Math.min(Math.sqrt(d), 20)) + Math.floor(sx * x + sy * y) + R.intRanged(0, 100);
      if (s >= eb) {
        ex = x;
        ey = y;
        eb = s;
      }
    }
  g.setFlag(ex, ey, F.ENTRY);
  return true;
}
