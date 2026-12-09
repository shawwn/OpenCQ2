// Mazes, as the original's Maze helper. Passages are `size` tiles wide.

// Carves a maze of `open` through `solid`, starting at the first size x size
// block of `open` (scanning from (2, 2)) that isn't fixed. Cells are picked at
// random from the frontier; from a cell, a run of 4 to 8 tiles is tried in
// each direction (with `margin` tiles of solid on either side, not breaking
// into a fixed area, and ending on a matching pair of tiles), one workable
// run is carved at random and its cells join the frontier. A cell with no
// workable run leaves the frontier. Stops when about `fill` of the map has
// been carved.
export function generateMaze(g, size, margin, fill, open, solid) {
  const R = g.R;
  let x = 2, y = 2;
  for (;;) {
    if (g.testRectType(open, x, y, x + size - 1, y + size - 1) && !g.testRectFixed(x, y, x + size - 1, y + size - 1)) break;
    if (++x > g.w - 2 - size) {
      x = 2;
      if (++y > g.h - 2 - size) throw new Error('No seed area to start generating maze.');
    }
  }
  const fx = [x], fy = [y];
  let budget = Math.floor(fill * g.w * g.h);
  const s = size;
  while (fx.length > 0 && budget > 0) {
    const k = R.intRanged(0, fx.length - 1);
    x = fx[k];
    y = fy[k];
    let left = R.intRanged(4, 8), right = R.intRanged(4, 8), up = R.intRanged(4, 8), down = R.intRanged(4, 8);
    // each length is tried once: it stands if the run fits, else it is 0
    if (!(x - left > 1 && g.testRectType(solid, x - left, y - margin, x - 1, y + margin + s - 1) &&
      g.type(x - left - 1, y) === g.type(x - left - 1, y + s - 1) && !g.testRectFixed(x - left - 1, y - 1, x - 1, y + s))) left = 0;
    if (!(x + right + s - 1 < g.w - 1 && g.testRectType(solid, x + s, y - margin, x + right + s - 1, y + margin + s - 1) &&
      g.type(x + right + s, y) === g.type(x + right + s, y + s - 1) && !g.testRectFixed(x + s, y - 1, x + right + s, y + s))) right = 0;
    if (!(y - up > 1 && g.testRectType(solid, x - margin, y - up, x + margin + s - 1, y - 1) &&
      g.type(x, y - up - 1) === g.type(x + s - 1, y - up - 1) && !g.testRectFixed(x - 1, y - up - 1, x + s, y - 1))) up = 0;
    if (!(y + down + s - 1 < g.h - 1 && g.testRectType(solid, x - margin, y + s, x + margin + s - 1, y + down + s - 1) &&
      g.type(x, y + down + s) === g.type(x + s - 1, y + down + s) && !g.testRectFixed(x - 1, y + s, x + s, y + down + s))) down = 0;
    let ways = (left > 0) + (right > 0) + (up > 0) + (down > 0);
    if (ways === 0) {
      fx[k] = fx[fx.length - 1];
      fy[k] = fy[fy.length - 1];
      fx.pop();
      fy.pop();
      continue;
    }
    // each workable direction in turn, with an even share of what is left
    const carve = [
      [left, () => g.fillRect(open, x - left, y, x - 1, y + s - 1), (i) => [x - i, y]],
      [right, () => g.fillRect(open, x + s, y, x + right + s - 1, y + s - 1), (i) => [x + i, y]],
      [up, () => g.fillRect(open, x, y - up, x + s - 1, y - 1), (i) => [x, y - i]],
      [down, () => g.fillRect(open, x, y + s, x + s - 1, y + down + s - 1), (i) => [x, y + i]],
    ];
    for (const [len, fillRun, cell] of carve) {
      if (len <= 0) continue;
      if (R.float() < 1 / ways) {
        fillRun();
        for (let i = 1; i <= len; i++) {
          const [cx, cy] = cell(i);
          fx.push(cx);
          fy.push(cy);
        }
        budget -= s * len;
        break;
      }
      ways--;
    }
  }
}

// Fills in dead-end stubs: walking the map row by row (in a direction that is
// reshuffled now and then after a change), a passage segment `size` long
// with solid at both ends and on one side is filled. Stops after about
// `amount` of the map is filled, or after a full pass with no change.
export function pruneMaze(g, size, amount, open, solid) {
  const R = g.R;
  let dx = 1, dy = 1, quiet = 0, changed = false;
  let budget = Math.floor(amount * g.w * g.h);
  let x = 1, y = 1;
  const s = size;
  while (budget > 0 && quiet < g.h) {
    if (g.type(x, y) === open) {
      if (g.testRectType(open, x + 1, y, x + s - 1, y) && !g.testRectFixed(x, y, x + s - 1, y) &&
        g.type(x - 1, y) === solid && g.type(x + s, y) === solid &&
        (g.testRectType(solid, x, y - 1, x + s - 1, y - 1) || g.testRectType(solid, x, y + 1, x + s - 1, y + 1))) {
        g.fillRect(solid, x, y, x + s - 1, y);
        budget -= s;
        changed = true;
      }
      if (g.testRectType(open, x, y + 1, x, y + s - 1) && !g.testRectFixed(x, y, x, y + s - 1) &&
        g.type(x, y - 1) === solid && g.type(x, y + s) === solid &&
        (g.testRectType(solid, x - 1, y, x - 1, y + s - 1) || g.testRectType(solid, x + 1, y, x + 1, y + s - 1))) {
        g.fillRect(solid, x, y, x, y + s - 1);
        budget -= s;
        changed = true;
      }
    }
    if (changed) {
      quiet = 0;
      if (R.float() < 0.25) {
        dx = R.float() < 0.5 ? 1 : -1;
        dy = R.float() < 0.5 ? 1 : -1;
        x = R.intRanged(1, g.w - 2);
        y = R.intRanged(1, g.h - 2);
      }
      changed = false;
    }
    x += dx;
    if (x > g.w - 1) {
      x = 1;
      y += dy;
      quiet++;
    } else if (x < 1) {
      x = g.w - 1;
      y += dy;
      quiet++;
    }
    if (y > g.h - 1) y = 1;
    else if (y < 1) y = g.h - 1;
  }
}

const FIXED = 16777216;
const ROOM = 65536;

// A 5x5 lieutenant's room somewhere in x0..x1, y0..y1: on ground that is not
// all wall and not fixed, ideally with wall at all four outer corners. All
// fitting spots are counted first, then one is picked evenly. If none fit,
// the corner rule is dropped, then the search widens to the whole map width,
// then it gives up (and the script restarts). The lieutenant (key 1 or, with
// `second`, key 2) stands at its middle.
export function addSubBossRoom(g, x0, y0, x1, y1, second) {
  const W = 5, H = 5;
  let corners = true, count = 0, picking = false;
  for (let pass = 0; ; pass++) {
    if (count > 0) picking = true;
    else if (pass === 1) corners = false;
    else if (pass === 2) {
      x0 = 2;
      x1 = 46;
    } else if (pass === 3) return false;
    for (let y = y0; y < y1 - 2 - H; y++)
      for (let x = x0; x < x1 - W; x++) {
        if (g.testRectFixed(x - 1, y - 1, x + W, y + H) || g.testRectType('wall', x, y, x + W - 1, y + H - 1)) continue;
        if (corners && !(g.type(x - 1, y - 1) === 'wall' && g.type(x + W, y - 1) === 'wall' && g.type(x - 1, y + H) === 'wall' && g.type(x + W, y + H) === 'wall')) continue;
        if (!picking) {
          count++;
          continue;
        }
        if (g.R.float() <= 1 / count) {
          g.replaceInRect('floor', 'dirt', x - 1, y - 1, x + W, y + H);
          g.fillRect('floor', x, y, x + W - 1, y + H - 1);
          g.fillRect('dirt', x + 1, y + 1, x + W - 2, y + H - 2);
          // the original weighs up an exit to the left or right here and
          // then never uses it; the coin toss stays so the dice match
          const left = g.testRectType('wall', x - 2, y, x - 1, y + H - 1) && !g.testRectFixed(x - 2, y, x - 1, y + H - 1);
          const right = g.testRectType('wall', x + W, y, x + W + 1, y + H - 1) && !g.testRectFixed(x + W, y, x + W + 1, y + H - 1);
          if (left && right) g.R.float();
          g.addSpawn(x + 2, y + 2, 'C1Lieutenant', second ? 'KEY_2' : 'KEY_1');
          g.setRectFlag(x, y, x + W - 1, y + W - 1, FIXED);
          return true;
        }
        count--;
      }
  }
}

// Up to `n` treasure nooks (200 tries): from a floor tile, a door into solid
// wall on a random walled side, a loot tile behind it, and sometimes a second
// door onward when floor lies beyond.
export function addTreasureRooms(g, n) {
  const R = g.R;
  for (let tries = 200; tries > 0 && n > 0; tries--) {
    const x = R.intRanged(3, g.w - 5), y = R.intRanged(3, g.h - 5);
    if (g.type(x, y) !== 'floor' || g.testRectFixed(x - 2, y - 2, x + 2, y + 2)) continue;
    const up = g.testRectType('wall', x - 1, y - 3, x + 1, y - 1);
    const down = g.testRectType('wall', x - 1, y + 1, x + 1, y + 3);
    const left = g.testRectType('wall', x - 3, y - 1, x - 1, y + 1);
    const right = g.testRectType('wall', x + 1, y - 1, x + 3, y + 1);
    const sides = up + down + left + right;
    // drawn before the check, as the original
    let pick = R.intRanged(0, sides - 1);
    if (sides <= 0) continue;
    // the pick'th walled side, in the order up, down, left, right
    if (!up) pick++;
    if (!down && pick >= 1) pick++;
    if (!left && pick >= 2) pick++;
    if (!right && pick >= 3) pick++;
    const [dx, dy] = [[0, -1], [0, 1], [-1, 0], [1, 0]][pick] || [0, 0];
    const tx = x + 2 * dx, ty = y + 2 * dy;
    g.set(x + dx, y + dy, 'doorClosed');
    g.set(tx, ty, 'floor');
    g.setFlag(tx, ty, ROOM);
    if (tx > 3 && ty > 3 && tx < g.w - 4 && ty < g.h - 4 &&
      g.type(tx + dx, ty + dy) === 'wall' && g.type(tx + 2 * dx, ty + 2 * dy) === 'floor' && !g.testRectFixed(tx - 2, ty - 2, tx + 2, ty + 2))
      g.set(tx + dx, ty + dy, 'doorClosed');
    g.setRectFlag(tx - 1, ty - 1, tx + 1, ty + 1, FIXED);
    n--;
  }
}

// Patches of `patchT` grown over `onT`, as the original's generatePatches:
// up to 25 seeds on open ground, then a frontier picked from its oldest
// quarter grows each patch a tile at a time, only where the patch stays one
// piece around the tile, mostly not where it would touch another patch.
export function generatePatches(g, onT, patchT) {
  const R = g.R;
  const fx = [], fy = [];
  for (let k = 0; k < 25; k++) {
    const x = R.intRanged(2, g.w - 3), y = R.intRanged(2, g.h - 3);
    if (!g.testRectType(onT, x - 1, y - 1, x + 1, y + 1)) continue;
    g.set(x, y, patchT);
    fx.push(x - 1, x + 1, x, x);
    fy.push(y, y, y - 1, y + 1);
  }
  const T = (x, y) => g.type(x, y);
  while (fx.length) {
    const i = R.intRanged(0, Math.trunc(0.25 * fx.length));
    const x = fx[i], y = fy[i];
    fx.splice(i, 1);
    fy.splice(i, 1);
    if (T(x, y) !== onT) continue;
    const ul = T(x - 1, y - 1), u = T(x, y - 1), ur = T(x + 1, y - 1);
    const l = T(x - 1, y), r = T(x + 1, y);
    const dl = T(x - 1, y + 1), d = T(x, y + 1), dr = T(x + 1, y + 1);
    // changes of type going round the eight neighbours: 2 means one run
    const changes = (ul !== u) + (u !== ur) + (ur !== r) + (l !== ul) + (r !== dr) + (dl !== l) + (d !== dl) + (dr !== d);
    if (changes !== 2) continue;
    const touch = (l === onT && T(x - 2, y) === patchT) + (r === onT && T(x + 2, y) === patchT) +
      (u === onT && T(x, y - 2) === patchT) + (d === onT && T(x, y + 2) === patchT) +
      (ul === onT && T(x - 2, y - 2) === patchT) + (ur === onT && T(x + 2, y - 2) === patchT) +
      (dl === onT && T(x - 2, y + 2) === patchT) + (dr === onT && T(x + 2, y + 2) === patchT);
    if (touch > 0 && R.float() < 0.75) continue;
    g.set(x, y, patchT);
    if (R.float() < 0.8) {
      fx.push(x);
      fy.push(y - 1);
    }
    if (R.float() < 0.8) {
      fx.push(x);
      fy.push(y + 1);
    }
    if (R.float() < 0.8) {
      fx.push(x - 1);
      fy.push(y);
    }
    if (R.float() < 0.8) {
      fx.push(x + 1);
      fy.push(y);
    }
  }
}
