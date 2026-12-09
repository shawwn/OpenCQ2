// Outdoor shaping, as the original's Outdoors helper. Prop kinds are the
// original's PropType bit masks, passed straight to Gen.addProp.
import { F } from './core.js';

// The eight neighbours, clockwise from the top left.
const RING_X = [-1, 0, 1, 1, 1, 0, -1, -1];
const RING_Y = [-1, -1, -1, 0, 1, 1, 1, 0];

const solid = (g, x, y) => g.type(x, y) === 'roughwall' || g.type(x, y) === 'wall' || g.hasProp(x, y);

// Whether blocking (x, y) could cut a way through: going round its eight
// neighbours, it counts separate runs of blocked and of open tiles (joining
// the last run to the first) and says yes when either comes to two or more.
export function wouldObstruct(g, x, y) {
  let open = 0, blocked = 0, inBlocked = false;
  for (let k = 0; k < 8; k++) {
    if (solid(g, x + RING_X[k], y + RING_Y[k])) {
      if (k === 0 || !inBlocked) {
        blocked++;
        inBlocked = true;
      }
    } else if (k === 0 || inBlocked) {
      open++;
      inBlocked = false;
    }
  }
  // the run the ring ends in joins the one it started with
  if (inBlocked) blocked--;
  else open--;
  return blocked >= 2 || open >= 2;
}

// A dirt clearing, an ellipse 3 to 5 tiles across by 2.5 to 4 tall around a
// random spot, ragged at the rim, where rough wall turns to bush and bushes
// thin out. With chance `campChance` it is a camp: a campfire in the middle,
// room tiles around it for loot, and 3 or 4 props scattered inside (the first
// usually a cart).
export function addClearing(g, campChance) {
  const R = g.R;
  const cx = Math.trunc(4 + R.float() * (g.w - 8));
  const cy = Math.trunc(4 + R.float() * (g.h - 8));
  const camp = R.float() < campChance;
  const rx = 3 + 2 * R.float();
  const ry = 2.5 + 1.5 * R.float();
  const ix = Math.trunc(rx), iy = Math.trunc(ry);
  for (let x = cx - ix; x < cx + ix + 1; x++) {
    if (x < 1 || x >= g.w - 1) continue;
    for (let y = cy - iy; y < cy + iy + 1; y++) {
      if (y < 1 || y >= g.h - 1) continue;
      const dx = (cx - x) / rx, dy = (cy - y) / ry;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= 0.45 + 0.2 * R.float() && g.type(x, y) !== 'dirt') g.set(x, y, 'dirt');
      else if (d < 1) {
        if (g.type(x, y) === 'roughwall') g.set(x, y, 'bush');
        if (g.type(x, y) === 'bush' && d <= 0.5 + 0.5 * R.float()) g.set(x, y, 'dirt');
      }
      if (camp && d < 0.75 && g.type(x, y) === 'dirt' && !g.hasProp(x, y)) g.setFlag(x, y, F.ROOM);
    }
  }
  if (!camp) return;
  g.addProp(cx, cy, 33792, 0, 1, 1);
  g.clearFlag(cx, cy, F.ROOM);
  const n = Math.trunc(3 + 2 * R.float());
  for (let k = 0; k < n; k++) {
    const x = Math.trunc(cx - ix + 1 + (2 * ix - 1) * R.float());
    const y = Math.trunc(cy - iy + 1 + (2 * iy - 1) * R.float());
    if (g.type(x, y) === 'roughwall' || g.hasProp(x, y) || wouldObstruct(g, x, y)) continue;
    g.set(x, y, 'dirt');
    if (k === 0 && R.float() < 0.6) g.addProp(x, y, 16384, 0, 1, 1);
    else g.addProp(x, y, 32768, 1024, 1, 1);
    g.clearFlag(x, y, F.ROOM);
  }
}

// Between lo and hi clearings, weighted toward the middle.
export function addClearings(g, lo, hi, campChance) {
  const n = Math.trunc(lo + (g.R.float() + g.R.float()) * (hi - lo));
  for (let k = 0; k < n; k++) addClearing(g, campChance);
}

// A cart on open dirt where it blocks nothing, with room tiles (for loot)
// on the dirt to its left, right and below.
export function addCart(g) {
  const R = g.R;
  let x, y;
  do {
    x = Math.trunc(4 + R.float() * (g.w - 8));
    y = Math.trunc(4 + R.float() * (g.h - 8));
  } while (g.type(x, y) !== 'dirt' || g.hasProp(x, y) || wouldObstruct(g, x, y));
  g.addProp(x, y, 16384, 0, 1, 1);
  g.clearFlag(x, y, F.ROOM);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1]])
    if (g.type(x + dx, y + dy) === 'dirt' && !g.hasProp(x + dx, y + dy)) g.setFlag(x + dx, y + dy, F.ROOM);
}

export function addCarts(g, lo, hi) {
  const n = Math.trunc(lo + (g.R.float() + g.R.float()) * (hi - lo));
  for (let k = 0; k < n; k++) addCart(g);
}

// How far (x, y) lies outside the rectangle x0..x0+w-1, y0..y0+h-1 in the
// larger of the two directions: 0 on its edge, 1 just outside, negative inside.
const ring = (x, y, x0, y0, w, h) => Math.max(Math.max(x0 - x, x - (x0 + w - 1)), Math.max(y0 - y, y - (y0 + h - 1)));

// The outer walls of a building, all in one wall style picked for it, with
// corner and side graphics (the row above the bottom gets inner corners).
export function drawBuildingWalls(g, x0, y0, w, h) {
  const fam = g.ts.randomFamily('wall');
  for (let x = x0; x < x0 + w; x++)
    for (let y = y0; y < y0 + h; y++) {
      if (ring(x, y, x0, y0, w, h) !== 0) continue;
      g.set(x, y, 'wall');
      g.fam[g.i(x, y)] = fam;
      let spec;
      if (x === x0) spec = y === y0 ? 'SolidCornerExtUL' : y === y0 + h - 2 ? 'SolidCornerIntDL' : y === y0 + h - 1 ? 'SolidCornerExtDL' : 'SolidWallL';
      else if (x === x0 + w - 1) spec = y === y0 ? 'SolidCornerExtUR' : y === y0 + h - 2 ? 'SolidCornerIntDR' : y === y0 + h - 1 ? 'SolidCornerExtDR' : 'SolidWallR';
      else spec = y === y0 ? 'SolidWallU' : 'SolidWallD';
      g.setSpec(x, y, spec);
    }
}

const isDoor = (t) => t === 'doorClosed' || t === 'doorOpen';
export function isAdjacentToDoor(g, x, y) {
  return isDoor(g.type(x - 1, y)) || isDoor(g.type(x + 1, y)) || isDoor(g.type(x, y - 1)) || isDoor(g.type(x, y + 1));
}

// Room tiles (where loot may go) along the inside of the walls, except by
// the door, then up to three props along the back wall: a bed-like piece
// (80%), a table-like one that isn't a light (60%) and a shelf-like one (60%,
// which can go lower on the side wall when it lands on the first one's spot
// in a corner).
export function furnishBuilding(g, x0, y0, w, h) {
  const R = g.R;
  for (let i = 1; i < w - 1; i++)
    for (let j = 1; j < h - 1; j++) {
      if (!(i === 1 || j === 1 || i === w - 2 || j === h - 2)) continue;
      if (!isAdjacentToDoor(g, x0 + i, y0 + j)) g.setFlag(x0 + i, y0 + j, F.ROOM);
    }
  let a = -1;
  if (R.float() < 0.8) {
    a = Math.floor(R.float() * (w - 2));
    if (!isAdjacentToDoor(g, x0 + 1 + a, y0 + 1)) g.addProp(x0 + 1 + a, y0 + 1, 256, 0, 1, 1);
  }
  let b = -1;
  if (R.float() < 0.6) {
    b = Math.floor(R.float() * (w - 2));
    if (b !== a && !isAdjacentToDoor(g, x0 + 1 + b, y0 + 1)) g.addProp(x0 + 1 + b, y0 + 1, 1024, 32768, 1, 1);
  }
  if (R.float() < 0.6) {
    const c = Math.floor(R.float() * (w - 2));
    let px = -1, py = -1;
    if (c !== a && c !== b) {
      px = x0 + 1 + c;
      py = y0 + 1;
    } else if (c === a && (c === 0 || c === w - 3) && h > 3) {
      px = x0 + 1 + c;
      py = y0 + 1 + Math.trunc(R.float() * (h - 2));
    }
    if (px !== -1 && !isAdjacentToDoor(g, px, py)) g.addProp(px, py, 512, 0, 1, 1);
  }
  // keep a way past a blocked back corner clear of loot
  if (g.has(x0 + 1, y0 + 1, F.WALK) && !g.has(x0 + 2, y0 + 1, F.WALK)) g.clearFlag(x0 + 1, y0 + 2, F.ROOM);
  // as the original, this one forgets to add the building's left edge
  if (g.has(x0 + w - 2, y0 + 1, F.WALK) && !g.has(x0 + w - 3, y0 + 1, F.WALK)) g.clearFlag(w - 2, y0 + 2, F.ROOM);
}

// A building (farmFam === -1) or a farm plot in style `farmFam`. The ring
// just outside is opened up (mostly dirt, some bush) and the ring beyond that
// thinned where it touches open ground. A building gets a door at a random
// spot in its bottom wall (shut or open, matching its walls) and furniture.
export function drawBuilding(g, x0, y0, w, h, farmFam) {
  const R = g.R;
  for (let x = x0 - 1; x < x0 + w + 1; x++)
    for (let y = y0 - 1; y < y0 + h + 1; y++) {
      const d = ring(x, y, x0, y0, w, h);
      if (d === 1) {
        if (g.type(x, y) === 'roughwall' || g.type(x, y) === 'bush') g.set(x, y, R.float() < 0.7 ? 'dirt' : 'bush');
      } else if (farmFam !== -1) {
        g.set(x, y, 'farm');
        g.fam[g.i(x, y)] = farmFam;
      } else if (d !== 0) g.set(x, y, 'floor');
    }
  if (farmFam === -1) drawBuildingWalls(g, x0, y0, w, h);
  for (let x = x0 - 2; x < x0 + w + 2; x++)
    for (let y = y0 - 2; y < y0 + h + 2; y++) {
      if (ring(x, y, x0, y0, w, h) !== 2) continue;
      if (g.type(x, y) !== 'roughwall' && g.type(x, y) !== 'bush') continue;
      if (!(g.has(x - 1, y, F.WALK) || g.has(x + 1, y, F.WALK) || g.has(x, y - 1, F.WALK) || g.has(x, y + 1, F.WALK))) continue;
      if (R.float() < 0.5) g.set(x, y, R.float() < 0.4 ? 'dirt' : 'bush');
    }
  if (farmFam !== -1) return;
  const dx = x0 + 1 + Math.floor(R.float() * (w - 2));
  const dy = y0 + h - 1;
  const wallFam = g.fam[g.i(x0, y0)];
  const doorType = R.float() < 0.5 ? 'doorClosed' : 'doorOpen';
  const doorFam = g.ts.correspondingFamily(wallFam, doorType);
  g.set(dx, dy, doorType);
  g.fam[g.i(dx, dy)] = doorFam;
  g.gfx[g.i(dx, dy)] = g.ts.solidIndex(doorFam);
  furnishBuilding(g, x0, y0, w, h);
}

// Up to 20 tries for a cabin 4-6 wide and 4 tall, 3-8 tiles in from the left
// or right edge, on ground with some open space, no props and (5% per open
// tile) not rejected.
export function addForestBuilding(g) {
  const R = g.R;
  for (let t = 0; t < 20; t++) {
    const w = Math.floor(4 + R.float() * 3);
    const h = Math.floor(4 + R.float());
    const y0 = 4 + Math.floor(R.float() * (g.h - 8 - h));
    const x0 = R.float() < 0.5 ? 3 + Math.floor(R.float() * 6) : g.w - w - 4 - Math.floor(R.float() * 6);
    let ok = true, open = false;
    for (let x = x0 - 1; x < x0 + w + 1; x++)
      for (let y = y0 - 1; y < y0 + h + 1; y++) {
        if (g.hasProp(x, y)) {
          ok = false;
          break;
        }
        if (g.type(x, y) !== 'roughwall') {
          open = true;
          if (R.float() < 0.05) {
            ok = false;
            break;
          }
        }
      }
    if (open && ok) {
      drawBuilding(g, x0, y0, w, h, -1);
      return;
    }
  }
}

// One try at a house 4-7 wide and 4-5 tall inside x0..x1, y0..y1, where no
// wall or farm is in the way, rough wall rejects it 5% of the time per tile,
// and some ground is open. Near the map edges it becomes a farm plot with
// chance `farmChance`; plots get a scarecrow-like prop (30%) or, when `crops`,
// rows of crop props.
export function tryAddingTownBuilding(g, x0, x1, y0, y1, farmChance, crops) {
  const R = g.R;
  const w = Math.floor(4 + R.float() * 3.25);
  const h = Math.floor(4 + R.float() * 1.25);
  const bx = x0 + Math.floor(R.float() * (x1 - w - x0));
  const by = y0 + Math.floor(R.float() * (y1 - h - y0));
  let ok = true, open = false;
  for (let x = bx - 1; x < bx + w + 1; x++)
    for (let y = by - 1; y < by + h + 1; y++) {
      const t = g.type(x, y);
      if (t === 'wall' || t === 'farm') {
        ok = false;
        break;
      }
      if (t === 'roughwall' && R.float() < 0.05) {
        ok = false;
        break;
      }
      if (t === 'floor' || t === 'dirt' || t === 'dirt2') open = true;
    }
  if (!(ok && open)) return false;
  let farm = false;
  const farmFam = g.ts.randomFamily('farm');
  if ((bx < 12 || bx + w >= g.w - 12 || by < 8 || by + h >= g.h - 8) && R.float() < farmChance) farm = true;
  drawBuilding(g, bx, by, w, h, farm ? farmFam : -1);
  if (!farm) return true;
  const jitter = () => Math.trunc(0.65 + R.float());
  if (!crops) {
    if (R.float() < 0.3) g.addProp(bx + 1 + Math.floor(R.float() * (w - 2)), by + 1 + Math.floor(R.float() * (h - 2)), 8192, 0, 1, 1);
    return true;
  }
  const r = R.float();
  if (r < 0.35) {
    let px = bx + jitter(), py = by + jitter();
    g.addProp(px, py, 65552, 0, 1, 1);
    px = bx + w - 1 - jitter();
    if (R.float() < 0.5) py = by + jitter();
    g.addProp(px, py, 65552, 0, 1, 1);
    if (w >= 6 || (w === 5 && R.float() < 0.5)) g.addProp(bx + 2 + Math.trunc(0.5 + R.float()), by + jitter(), 65552, 0, 1, 1);
  } else if (r < 0.7) {
    let px = bx + jitter(), py = by + jitter();
    g.addProp(px, py, 65568, 0, 1, 1);
    py = by + h - 1 - jitter();
    if (R.float() < 0.5) px = bx + jitter();
    g.addProp(px, py, 65568, 0, 1, 1);
  }
  return true;
}

export function tryAddingTownBuildings(g, x0, x1, y0, y1, n, farmChance, crops) {
  for (let k = 0; k < n; k++) tryAddingTownBuilding(g, x0, x1, y0, y1, farmChance, crops);
}

// Thins the edges between `solidT` and the ground `openT`: a solid tile with
// at most one solid neighbour turns to ground, and a ground tile with three
// or more solid neighbours fills in, each with chance `chance` (and only
// where something walkable is next to it when `reachable`).
export function clearAreas(g, solidT, openT, chance, reachable) {
  const R = g.R;
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      const n = (g.type(x - 1, y) === solidT) + (g.type(x + 1, y) === solidT) + (g.type(x, y - 1) === solidT) + (g.type(x, y + 1) === solidT);
      if (g.type(x, y) === solidT) {
        if (n <= 1 && R.float() < chance && (!reachable || g.isReachable(x, y))) g.set(x, y, openT);
      } else if (n >= 3 && R.float() < chance && (!reachable || g.isReachable(x, y))) g.set(x, y, solidT);
    }
}

// Squares off `solidT` against `openT`: lone and one-neighbour solid tiles
// go, two-tile stubs sticking out of an edge go, and ground with three or
// more solid neighbours fills in. After any change the scan resumes from the
// row above, as the original, so the result settles.
export function straightenEdges(g, solidT, openT) {
  const is = (x, y) => g.type(x, y) === solidT;
  let y = 1;
  while (y < g.h - 1) {
    let x = 1;
    while (x < g.w - 1) {
      const n = is(x - 1, y) + is(x + 1, y) + is(x, y - 1) + is(x, y + 1);
      let changed = false;
      if (is(x, y)) {
        if (n <= 1) {
          g.set(x, y, openT);
          changed = true;
        } else if (n === 2) {
          if (x < g.w - 2 && !is(x - 1, y) && is(x + 1, y) && !is(x + 2, y) && ((!is(x, y - 1) && !is(x + 1, y - 1)) || (!is(x, y + 1) && !is(x + 1, y + 1)))) {
            g.set(x, y, openT);
            g.set(x + 1, y, openT);
            changed = true;
          }
          if (y < g.h - 2 && !is(x, y - 1) && is(x, y + 1) && !is(x, y + 2) && ((!is(x - 1, y) && !is(x - 1, y + 1)) || (!is(x + 1, y) && !is(x + 1, y + 1)))) {
            g.set(x, y, openT);
            g.set(x, y + 1, openT);
            changed = true;
          }
        }
      } else if (n >= 3) {
        g.set(x, y, solidT);
        changed = true;
      }
      if (changed && y > 1) {
        y--;
        x = 0;
      }
      x++;
    }
    y++;
  }
}

// Makes `solidT` regions solid: a tile of it that is only one thick in either
// direction, or that sits in a notch (an inside corner with too few solid
// tiles in its 3x3 block), becomes `reachT` if something walkable is next to
// it and `farT` otherwise. Rescans from the row above after a change.
export function enforceSolidRegion(g, solidT, reachT, farT) {
  const is = (x, y) => g.type(x, y) === solidT;
  let y = 1;
  while (y < g.h - 1) {
    let x = 1;
    while (x < g.w - 1) {
      let thin = false, changed = false;
      if (is(x, y)) {
        if ((!is(x - 1, y) && !is(x + 1, y)) || (!is(x, y - 1) && !is(x, y + 1))) thin = true;
        const ul = is(x - 1, y - 1), u = is(x, y - 1), ur = is(x + 1, y - 1);
        const l = is(x - 1, y), r = is(x + 1, y);
        const dl = is(x - 1, y + 1), d = is(x, y + 1), dr = is(x + 1, y + 1);
        if ((!ul && u && l) || (!ur && u && r) || (!dl && d && l) || (!dr && d && r)) {
          const count = ul + u + ur + l + 1 + r + dl + d + dr;
          if (count <= 6) thin = true;
          else if (count === 7 && ((!ul && !dr) || (!ur && !dl))) thin = true;
        }
        if (thin) {
          const to = g.isReachable(x, y) ? reachT : farT;
          if (g.type(x, y) !== to) {
            g.set(x, y, to);
            changed = true;
          }
        }
      }
      if (changed && y > 1) {
        y--;
        x = 0;
      }
      x++;
    }
    y++;
  }
}

// Marks what fliers can cross: every tile except `skipT` that is walkable,
// doesn't block sight, or is of type `alsoT`; tiles of `dropT` also let
// fliers drop down (F.DROP).
export function markFlyableTiles(g, alsoT, skipT, dropT) {
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const t = g.type(x, y);
      if (t === skipT) continue;
      if (g.has(x, y, F.WALK) || !g.has(x, y, F.VIEW) || t === alsoT) g.setFlag(x, y, F.FLY);
      if (t === dropT) g.setFlag(x, y, F.DROP);
    }
}

// Lone tiles of `t` (no neighbour of the same type) can be flown over.
export function markSingleTilesFlyable(g, t) {
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++)
      if (g.type(x, y) === t && g.type(x - 1, y) !== t && g.type(x + 1, y) !== t && g.type(x, y - 1) !== t && g.type(x, y + 1) !== t) g.setFlag(x, y, F.FLY);
}
