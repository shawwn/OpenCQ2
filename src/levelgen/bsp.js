// Rooms by binary space partition, and corridors that join them, as the
// original's BSP helper. Rooms and corridors live on the generator
// (g.rooms, g.corridors as {r0, r1}).
import { Room } from './core.js';

// A room in the box x0..x1, y0..y1: one third to all of each side, at least
// minW by minH, anchored at the box's top left.
function roomInBox(g, minW, minH, x0, y0, x1, y1) {
  const bw = x1 - x0, bh = y1 - y0;
  let w = g.R.intRanged(Math.floor(bw / 3), bw - 1);
  let h = g.R.intRanged(Math.floor(bh / 3), bh - 1);
  if (w < minW) w = minW;
  if (h < minH) h = minH;
  return new Room(x0, y0, x0 + w, y0 + h);
}

// Splits the box until it is no bigger than maxW x maxH, then (90% of the
// time, less near the map edges) puts a room in it if it is at least
// minW x minH. Each split links the first room on either side with a
// corridor. `tall` leaves a row under each room (rooms one row shorter).
export function createRoomsInArea(g, minW, minH, maxW, maxH, x0, y0, x1, y1, tall) {
  const R = g.R;
  const bw = x1 - x0, bh = y1 - y0;
  if (bw <= maxW && bh <= maxH) {
    let chance = 0.9;
    if (x0 < 8 || x1 >= g.w - 8) chance *= 0.6;
    if (y0 < 8 || y1 >= g.h - 8) chance *= 0.6;
    if (R.float() < chance && bw >= minW && bh >= minH) g.rooms.push(roomInBox(g, minW, minH, x0, y0, x1, y1));
    return;
  }
  // split across the long way when one side can't be split, else either way
  const vertical = bw < maxW ? false : bh < maxH ? true : R.float() < 0.5;
  const at = vertical ? R.intRanged(minW, bw - minW - 1) : R.intRanged(minH, bh - minH - 1);
  const a = g.rooms.length;
  if (vertical) createRoomsInArea(g, minW, minH, maxW, maxH, x0, y0, x0 + at, y1, tall);
  else createRoomsInArea(g, minW, minH, maxW, maxH, x0, y0, x1, y0 + at, tall);
  const b = g.rooms.length;
  if (vertical) createRoomsInArea(g, minW, minH, maxW, maxH, x0 + at + 1, y0, x1, y1, tall);
  else createRoomsInArea(g, minW, minH, maxW, maxH, x0, y0 + at + 1, x1, y1, tall);
  if (g.rooms.length > b && b > a) g.corridors.push({ r0: g.rooms[a], r1: g.rooms[b] });
}

// The whole map inside its border. With `tall`, the height limit grows by
// one (rooms are made one shorter than the box).
export function createBSPRooms(g, minW, minH, maxW, maxH, tall) {
  createRoomsInArea(g, minW, minH, maxW, maxH + (tall ? 1 : 0), 1, 1, g.w - 2, g.h - 2, tall);
}

// Up to `count` rooms of random size placed at random over ground of type
// `onType` (with a one-tile margin), not touching other rooms; 1000 tries.
export function createRandomRooms(g, minW, minH, maxW, maxH, count, onType) {
  const R = g.R;
  let made = 0;
  for (let tries = 1000; tries > 0 && made < count; tries--) {
    const w = R.intRanged(minW, maxW - 1), h = R.intRanged(minH, maxH - 1);
    const x = R.intRanged(1, g.w - 2 - w), y = R.intRanged(1, g.h - 2 - h);
    let ok = true;
    for (let i = x - 1; ok && i < x + w + 1; i++)
      for (let j = y - 1; j < y + h + 1; j++)
        if (g.type(i, j) !== onType) {
          ok = false;
          break;
        }
    if (!ok) continue;
    for (const r of g.rooms) if (x <= r.x1 && x + w >= r.x0 - 1 && y <= r.y1 && y + h >= r.y0 - 1) ok = false;
    if (ok) {
      g.rooms.push(new Room(x, y, x + w, y + h));
      made++;
    }
  }
  return made;
}

// Removes room `k` and every corridor to it.
export function delRoom(g, k) {
  const r = g.rooms[k];
  for (let i = 0; i < g.corridors.length; ) {
    if (g.corridors[i].r0 === r || g.corridors[i].r1 === r) g.corridors.splice(i, 1);
    else i++;
  }
  g.rooms.splice(k, 1);
}

// Removes rooms overlapping x0..x1, y0..y1, filling them with `fill` if given.
export function delRoomsInArea(g, x0, y0, x1, y1, fill = null) {
  for (let k = 0; k < g.rooms.length; ) {
    const r = g.rooms[k];
    if (r.x0 < x1 && r.x1 > x0 && r.y0 < y1 && r.y1 > y0) {
      if (fill != null) g.fillRect(fill, r.x0, r.y0, r.x1 - 1, r.y1 - 1);
      delRoom(g, k);
    } else k++;
  }
}

export function delRoomsByChance(g, chance) {
  for (let k = 0; k < g.rooms.length; ) {
    if (g.R.float() < chance) delRoom(g, k);
    else k++;
  }
}

// Rooms touching `type` shrink to one random tile; then each room is removed
// with chance `chance`.
export function shrinkRoomsCrossingType(g, type, chance) {
  for (let k = 0; k < g.rooms.length; ) {
    const r = g.rooms[k];
    let hit = false;
    for (let y = r.y0 - 1; !hit && y < r.y1 + 1; y++)
      for (let x = r.x0 - 1; x < r.x1 + 1; x++)
        if (g.type(x, y) === type) {
          hit = true;
          break;
        }
    if (hit) {
      const x = g.R.intRanged(r.x0, r.x1 - 1), y = g.R.intRanged(r.y0, r.y1 - 1);
      r.x0 = x;
      r.x1 = x + 1;
      r.y0 = y;
      r.y1 = y + 1;
    }
    if (g.R.float() < chance) delRoom(g, k);
    else k++;
  }
}

// Every room in group conn[a] joins group conn[b].
function joinGroups(conn, a, b) {
  const from = conn[a];
  for (let i = 0; i < conn.length; i++) if (conn[i] === from) conn[i] = conn[b];
}

// Adds `extra` corridors between random pairs of rooms, then more between
// rooms in different groups until all are joined. Groups start from the
// corridors already there (matched by which rooms hold their centres).
export function getRandomCorridors(g, extra) {
  const R = g.R, rooms = g.rooms;
  if (rooms.length < 2) return;
  const conn = rooms.map((_, i) => i);
  for (const c of g.corridors) {
    const p = c.r0.center(), q = c.r1.center();
    let a = -1, b = -1;
    for (let i = 0; i < rooms.length; i++) {
      if (rooms[i].contains(p.x, p.y)) a = i;
      else if (rooms[i].contains(q.x, q.y)) b = i;
    }
    if (a !== -1 && b !== -1 && a !== b) joinGroups(conn, a, b);
  }
  for (let n = 0; n < extra; ) {
    const a = R.intRanged(0, rooms.length - 1);
    let b = a, tries = 0;
    while (a === b && tries < rooms.length) {
      b = R.intRanged(0, rooms.length - 1);
      tries++;
    }
    if (tries < rooms.length) {
      g.corridors.push({ r0: rooms[a], r1: rooms[b] });
      joinGroups(conn, a, b);
      n++;
    }
  }
  for (;;) {
    const a = R.intRanged(0, rooms.length - 1);
    // a room in another group, picked evenly (reservoir style)
    let b = -1, n = 0;
    for (let i = 0; i < conn.length; i++) if (conn[i] !== conn[a] && R.float() < 1 / ++n) b = i;
    if (b === -1) break;
    g.corridors.push({ r0: rooms[a], r1: rooms[b] });
    joinGroups(conn, a, b);
  }
}

// A courtyard in x0..x1-1, y0..y1-1 (spreading up to `spread` beyond): wall
// is laid first, then a flood fill from the middle turns ground into open
// yard (dirt2) where few floor tiles are around, thinning out past the box
// edges. A tidy-up pass squares off walls against rooms and cuts doors of
// type `door` where the yard meets a room; with `rough`, the yard gets dirt
// patches and the odd rock. With no door cut, two minor entrances are made.
export function generateCourtyard(g, x0, y0, x1, y1, spread, door, rough) {
  const R = g.R;
  g.fillRect('wall', x0, y0, x1 - 1, y1 - 1);
  const qx = [Math.trunc(0.5 * (x0 + x1))], qy = [Math.trunc(0.5 * (y0 + y1))];
  const T = (x, y) => g.type(x, y);
  while (qx.length) {
    const x = qx.shift(), y = qy.shift();
    if (x < x0 - spread || x >= x1 + spread || y < y0 - spread || y >= y1 + spread || x < 1 || x > g.w - 2 || y < 1 || y > g.h - 2) continue;
    const t = T(x, y);
    if (t === 'dirt2') continue;
    const floors = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].filter(([dx, dy]) => T(x + dx, y + dy) === 'floor').length;
    let open = t === 'floor' ? floors < 3 : floors < 2;
    if (t === 'roughwall') open = R.float() < 0.5;
    if (open && t !== 'floor' && (x < x0 || x >= x1 || y < y0 || y >= y1)) open = R.float() < 0.4;
    if (!open) continue;
    g.set(x, y, 'dirt2');
    qx.push(x - 1, x + 1, x, x);
    qy.push(y, y, y - 1, y + 1);
  }
  let doors = 0;
  let y = y0 - spread;
  while (y < y1 + spread) {
    let x = x0 - spread;
    while (x < x1 + spread) {
      if (T(x, y) === 'dirt2') {
        if (T(x - 1, y - 1) === 'floor' && T(x - 1, y) === 'wall' && T(x, y - 1) === 'wall') g.set(x, y, 'wall');
        else if (T(x + 1, y - 1) === 'floor' && T(x + 1, y) === 'wall' && T(x, y - 1) === 'wall') g.set(x, y, 'wall');
        else if (T(x - 1, y + 1) === 'floor' && T(x - 1, y) === 'wall' && T(x, y + 1) === 'wall') g.set(x, y, 'wall');
        else if (T(x + 1, y + 1) === 'floor' && T(x + 1, y) === 'wall' && T(x, y + 1) === 'wall') g.set(x, y, 'wall');
        else if (T(x, y - 1) === 'wall' && T(x, y - 2) !== 'wall') g.set(x, y, 'wall');
        else if (T(x, y + 1) === 'wall' && T(x, y + 2) !== 'wall') g.set(x, y, 'wall');
        else if ((T(x - 1, y) === 'floor' && T(x + 1, y) === 'dirt2') || (T(x - 1, y) === 'dirt2' && T(x + 1, y) === 'floor')) {
          g.set(x, y - 1, 'wall');
          g.set(x, y + 1, 'wall');
          g.set(x, y, door);
          g.setSpec(x, y, 'SinglePathLR');
          doors++;
          x -= 1;
          y -= 2;
        } else if ((T(x, y - 1) === 'floor' && T(x, y + 1) === 'dirt2') || (T(x, y - 1) === 'dirt2' && T(x, y + 1) === 'floor')) {
          g.set(x - 1, y, 'wall');
          g.set(x + 1, y, 'wall');
          g.set(x, y, door);
          g.setSpec(x, y, 'SinglePathUD');
          doors++;
          x -= 2;
          y -= 1;
        } else if (T(x + 1, y) === 'floor' || T(x - 1, y) === 'floor' || T(x, y + 1) === 'floor' || T(x, y - 1) === 'floor') {
          g.set(x, y, 'floor');
          x -= 2;
          y--;
        }
      }
      x++;
    }
    y++;
  }
  if (rough)
    for (let yy = y0 - spread; yy < y1 + spread; yy++)
      for (let xx = x0 - spread; xx < x1 + spread; xx++) {
        if (T(xx, yy) !== 'dirt2') continue;
        if (R.float() < 0.75) g.set(xx, yy, 'dirt');
        const W = (dx, dy) => g.has(xx + dx, yy + dy, 1);
        if (W(-1, -1) && W(0, -1) && W(1, -1) && W(-1, 0) && W(1, 0) && W(-1, 1) && W(0, 1) && W(1, 1) && R.float() < 0.2) g.set(xx, yy, 'roughwall');
      }
  if (doors < 1) {
    createMinorEntrance(g, 12, door);
    createMinorEntrance(g, 12, door);
  }
}

// Double doors from a room down through a two-thick wall onto open ground
// (dirt or dirt2) below, from row `fromY` down, as near the middle of the
// map as possible.
export function createMainEntrance(g, fromY) {
  const T = (x, y) => g.type(x, y);
  const ground = (t) => t === 'dirt' || t === 'dirt2';
  let bx = -1, by = -1, best = -10000;
  for (let y = fromY; y < g.h - 4; y++)
    for (let x = 1; x < g.w - 3; x++) {
      if (!(T(x, y - 1) === 'floor' && T(x + 1, y - 1) === 'floor' && T(x, y) === 'floor' && T(x + 1, y) === 'floor')) continue;
      if (![-1, 0, 1, 2].every((d) => T(x + d, y + 1) === 'wall') || T(x, y + 2) !== 'wall' || T(x + 1, y + 2) !== 'wall') continue;
      if (!ground(T(x, y + 3)) || !ground(T(x + 1, y + 3))) continue;
      const score = 50 - Math.trunc(Math.abs(x - g.w / 2));
      if (score > best) [bx, by, best] = [x, y, score];
    }
  if (best <= 0) return;
  for (const x of [bx, bx + 1]) {
    g.set(x, by + 1, 'doorClosed');
    g.setSpec(x, by + 1, 'SinglePathUD');
    g.set(x, by + 2, 'dirt2');
  }
}

// A single door the same way, preferring spots away from the middle.
export function createMinorEntrance(g, fromY, door) {
  const T = (x, y) => g.type(x, y);
  const ground = (t) => t === 'dirt' || t === 'dirt2';
  let bx = -1, by = -1, best = -10000;
  for (let y = fromY; y < g.h - 4; y++)
    for (let x = 1; x < g.w - 3; x++) {
      if (!(T(x, y - 1) === 'floor' && T(x, y) === 'floor' && T(x - 1, y + 1) === 'wall' && T(x, y + 1) === 'wall' && T(x + 1, y + 1) === 'wall' && T(x, y + 2) === 'wall' && ground(T(x, y + 3)))) continue;
      const score = Math.trunc(Math.abs(x - g.w / 2) + 8 * g.R.float());
      if (score > best) [bx, by, best] = [x, y, score];
    }
  if (best <= 0) return;
  g.set(bx, by + 1, door);
  g.setSpec(bx, by + 1, 'SinglePathUD');
  g.set(bx, by + 2, 'dirt2');
}
