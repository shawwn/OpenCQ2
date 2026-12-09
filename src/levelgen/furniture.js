// Dungeon doors and room furniture, as the original's Furniture helper.

const hasNeighbour = (g, x, y, t) => g.type(x, y - 1) === t || g.type(x, y + 1) === t || g.type(x - 1, y) === t || g.type(x + 1, y) === t;

// 3x3 patterns for a doorway: '#' wall, '.' floor, '?' anything. The first
// two are passages up and down through a wall, the last two left and right.
const DOOR_PATTERNS = [
  ['?.?', '#.#', '...'],
  ['...', '#.#', '?.?'],
  ['.#?', '...', '.#?'],
  ['?#.', '...', '?#.'],
];
const fits = (g, x, y, p) => {
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const want = p[j][i];
      if (want === '?') continue;
      // the original's "generic" tile matches either way
      const t = g.type(x + i, y + j);
      if (t === 'generic') continue;
      if (t !== (want === '#' ? 'wall' : 'floor')) return false;
    }
  return true;
};

// Puts a door of type `door` in every narrow gap in a wall that opens onto a
// room, unless a door is already next to it.
export function createDungeonDoors(g, door) {
  DOOR_PATTERNS.forEach((p, k) => {
    for (let y = 0; y < g.h - 3; y++)
      for (let x = 0; x < g.w - 3; x++) {
        if (!fits(g, x, y, p) || hasNeighbour(g, x + 1, y + 1, door)) continue;
        g.set(x + 1, y + 1, door);
        g.setSpec(x + 1, y + 1, k < 2 ? 'SinglePathUD' : 'SinglePathLR');
      }
  });
}

// A spot is fine for furniture if inside the room it is bare floor; outside
// it, it must be wall unless `loose` (corners), and off the map is fine.
function spotOK(g, x0, y0, x1, y1, x, y, loose) {
  if (x >= x0 && x < x1 && y >= y0 && y < y1) return g.type(x, y) === 'floor' && !g.hasProp(x, y);
  if (x >= 0 && x < g.w && y >= 0 && y < g.h) return loose || g.type(x, y) === 'wall';
  return true;
}
const allOK = (g, x0, y0, x1, y1, list) => list.every(([x, y, loose]) => spotOK(g, x0, y0, x1, y1, x, y, loose));

// One try at a piece of furniture in the room x0..x1-1, y0..y1-1: a 2x1 piece
// (20%), a 1x2 piece (20%), or a 1x1 piece. Pieces often go against a wall,
// and each needs clear floor (or wall) around it so it can't block the way.
// A 1x1 piece is a free-standing one, a wall-hung one against the top wall,
// or one that faces away from the walls beside it.
export function addObstruction(g, x0, y0, x1, y1) {
  const R = g.R;
  const r = R.float();
  if (r < 0.2) {
    const x = Math.floor(x0 + R.float() * (x1 - 1 - x0));
    let y = Math.floor(y0 + R.float() * (y1 - y0));
    if (R.float() < 0.5) y = R.float() < 0.5 ? y0 : y1 - 1;
    const near = [[x, y], [x + 1, y], [x + 2, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x + 1, y - 1]].map((p) => [...p, false]);
    const corners = [[x - 1, y - 1], [x + 2, y - 1], [x - 1, y + 1], [x + 2, y + 1]].map((p) => [...p, true]);
    if (allOK(g, x0, y0, x1, y1, [...near, ...corners])) g.addProp(x, y, 0, 0, 2, 1);
  } else if (r < 0.4) {
    let x = Math.floor(x0 + R.float() * (x1 - x0));
    const y = Math.floor(y0 + R.float() * (y1 - 1 - y0));
    if (R.float() < 0.5) x = R.float() < 0.5 ? x0 : x1 - 1;
    const near = [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x + 1, y + 1], [x - 1, y + 1], [x, y + 2], [x, y - 1]].map((p) => [...p, false]);
    const corners = [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 2], [x + 1, y + 2]].map((p) => [...p, true]);
    if (allOK(g, x0, y0, x1, y1, [...near, ...corners])) g.addProp(x, y, 0, 0, 1, 2);
  } else {
    let x = Math.floor(x0 + R.float() * (x1 - x0));
    let y = Math.floor(y0 + R.float() * (y1 - y0));
    if (R.float() < 0.5) {
      if (R.float() < 0.5) x = R.float() < 0.5 ? x0 : x1 - 1;
      else y = R.float() < 0.5 ? y0 : y1 - 1;
    }
    const near = [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map((p) => [...p, false]);
    const corners = [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]].map((p) => [...p, true]);
    if (!allOK(g, x0, y0, x1, y1, [...near, ...corners])) return;
    const wl = g.type(x - 1, y) === 'wall', wr = g.type(x + 1, y) === 'wall', wu = g.type(x, y - 1) === 'wall';
    if (R.float() < 0.2 || (!wl && !wr && !wu)) g.addProp(x, y, 512, 0, 1, 1);
    else if (wu && R.float() < 0.6) g.addProp(x, y, 4096, 0, 1, 1);
    else g.addProp(x, y, 2048, (wl ? 0 : 32) | (wr ? 0 : 64) | (wu ? 0 : 16), 1, 1);
  }
}

// Small rooms (16 tiles or less) are sometimes (30%) packed with up to 20
// tries; otherwise rooms over 12 tiles, and half the smaller ones, get one
// try per 9 tiles.
export function furnishDungeonRoom(g, r) {
  const area = (r.y1 - r.y0) * (r.x1 - r.x0);
  if (area <= 16 && g.R.float() < 0.3) {
    for (let k = 0; k < 20; k++) addObstruction(g, r.x0, r.y0, r.x1, r.y1);
  } else if (area > 12 || g.R.float() < 0.5) {
    const n = Math.ceil(area / 9);
    for (let k = 0; k < n; k++) addObstruction(g, r.x0, r.y0, r.x1, r.y1);
  }
}

export function furnishDungeonRooms(g) {
  for (const r of g.rooms) furnishDungeonRoom(g, r);
}
