// Act 5 (experimental)'s last level (ours): the Proving Arena. A palace hall
// with a sanded ring, four pillars to put between you and a bolt, gates on
// each side where the Order sends in its initiates, the Champion waiting at
// the top, and the way in at the bottom.
import { indoorsEntrance } from './entrance.js';
import * as O from './outdoors.js';

const clearLists = (g) => {
  g.rooms.length = 0;
  g.corridors.length = 0;
};

function hall(g) {
  const cx = Math.floor(g.w / 2), cy = Math.floor(g.h / 2);
  g.fillRect('wall', 0, 0, g.w - 1, g.h - 1);
  g.fillRect('floor', 2, 2, g.w - 3, g.h - 3);
  g.fillRect('dirt2', 4, 4, g.w - 5, g.h - 5);
  // a pillar in each quarter of the ring (a small one: the fight is close)
  const pillars = [[cx - 3, cy - 2], [cx + 3, cy - 2], [cx - 3, cy + 2], [cx + 3, cy + 2]];
  for (const [x, y] of pillars) g.set(x, y, 'wall');
  // the gates the Order's fighters come through, halfway down each side
  const gates = [[2, cy], [g.w - 3, cy]];
  g.arena = { boss: [cx, 3], pillars, gates, center: [cx, cy] };
}

export const ARENA_SCRIPTS = {
  ProvingArena: [
    clearLists,
    hall,
    (g) => indoorsEntrance(g, Math.floor(g.w / 2)),
    (g) => g.specialiseBorders('wall'),
    (g) => O.markFlyableTiles(g, null, 'forcefield', null),
  ],
};
