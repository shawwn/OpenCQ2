// Act 4 (beta)'s last level (ours): the Ashmother's roost. An oval hall of
// scorched ground in the lava caves, an altar dais near each corner where
// her priests channel her ward, stone pillars to hide behind from her
// breath, lava along the rim, and the way in at the bottom.
import { entrancePath } from './entrance.js';
import * as O from './outdoors.js';

const clearLists = (g) => {
  g.rooms.length = 0;
  g.corridors.length = 0;
};

function hall(g) {
  const cx = Math.floor(g.w / 2), cy = Math.floor(g.h / 2) - 1;
  const rx = g.w / 2 - 2.2, ry = g.h / 2 - 3.2;
  g.fillRect('roughwall', 0, 0, g.w - 1, g.h - 1);
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (e <= 1 + 0.12 * (g.R.float() - 0.5)) g.set(x, y, 'dirt');
    }
  // lava pools along the rim, left and right, and in the top corners
  const pool = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.type(x, y) === 'dirt' || g.type(x, y) === 'floor') g.set(x, y, 'pit');
  };
  pool(2, cy - 1, 3, cy + 2);
  pool(g.w - 4, cy - 1, g.w - 3, cy + 2);
  pool(cx - 6, 2, cx - 4, 3);
  pool(cx + 4, 2, cx + 6, 3);
  // the altars: stone daises near the corners
  const altars = [[cx - 9, cy - 5], [cx + 9, cy - 5], [cx - 9, cy + 6], [cx + 9, cy + 6]];
  for (const [ax, ay] of altars) g.fillRect('floor', ax - 1, ay - 1, ax + 1, ay + 1);
  // pillars, spaced so her 3x3 body still fits between them
  const pillars = [[cx - 5, cy - 1], [cx + 5, cy - 1], [cx, cy + 3], [cx - 10, cy + 2], [cx + 10, cy + 2], [cx - 5, cy + 7], [cx + 5, cy + 7]];
  for (const [px, py] of pillars) g.set(px, py, 'roughwall');
  // her perch, kept clear
  g.fillRect('dirt', cx - 2, cy - 8, cx + 2, cy - 4);
  g.roost = { altars, pillars, boss: [cx, cy - 6], center: [cx, cy] };
}

export const ROOST_SCRIPTS = {
  AshenRoost: [
    clearLists,
    hall,
    (g) => entrancePath(g, Math.floor(g.w / 2) - 2, Math.floor(g.w / 2) + 1, false),
    (g) => g.cullUnconnected('roughwall', Math.floor(g.w / 2), Math.floor(g.h / 2) - 1) > 0.2,
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('pit'),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', 'pit'),
  ],
};
