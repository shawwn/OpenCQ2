// Level generation, rebuilt to behave like Cardinal Quest 2's generator: a
// grid of tiles, each with a type (from its tileset family), a graphic, flags
// and an optional prop or decoration, shaped by staged scripts.
import { TILESETS } from '../tilesets.js';

// Tile flags, as the original uses them.
export const F = {
  WALK: 1, DOOR: 2, STAIRS: 4, RUSTLE: 8, FIRE: 16, DROP: 32,
  VIEW: 256, PARTVIEW: 512, FLY: 32768, ROOM: 65536, ENTRY: 131072, FIXED: 16777216,
};

// The flags a tile type starts with.
const TYPE_FLAGS = {
  floor: F.WALK, dirt: F.WALK, dirt2: F.WALK, farm: F.WALK,
  forcefield: F.VIEW | F.WALK,
  bush: F.VIEW | F.WALK | F.RUSTLE,
  fire: F.VIEW | F.WALK | F.FIRE,
  wall: F.VIEW, roughwall: F.VIEW, fence: F.VIEW,
  doorClosed: F.DOOR | F.VIEW,
  doorOpen: F.WALK,
  stairs: F.STAIRS | F.WALK,
  stairUp: F.VIEW, stairLocked: F.VIEW,
};

// Width in pixels of each tileset sheet (64 px per column: art and depth).
const SHEET_WIDTH = {
  tilesets_academy_png: 512, tilesets_cave_png: 512, tilesets_cavelava_png: 512, tilesets_city_png: 512,
  tilesets_cq1dungeonblue_png: 256, tilesets_finalboss_png: 256, tilesets_keep_png: 256, tilesets_labyrinth_png: 512,
  tilesets_mountain_png: 512, tilesets_outpost_png: 512, tilesets_palace_png: 256, tilesets_spiderden_png: 448,
  tilesets_town1_png: 512, tilesets_town2_png: 512, tilesets_wasteland_png: 512,
};

// The game's random helpers on top of a seeded generator.
export function makeRandom(rng) {
  const float = () => rng.next();
  return {
    float,
    // inclusive at both ends, as the original's intRanged
    intRanged: (a, b) => Math.floor(float() * (b + 0.99999 - a)) + a,
    floatRanged: (a, b) => float() * (b - a) + a,
  };
}

// Families of a tileset: each variant listed once per unit of weight, so a
// uniform pick among the list honours the weights.
export class Tileset {
  constructor(name, R) {
    const def = TILESETS[name];
    this.name = name;
    this.img = def.img;
    this.cols = Math.floor((SHEET_WIDTH[def.img] || 512) / 64);
    this.R = R;
    this.families = def.families.map((f) => {
      const specs = [], idx = [];
      for (const [spec, dx, dy, w] of f.s) {
        for (let k = 0; k < (w || 1); k++) {
          specs.push(spec);
          idx.push(f.x + dx + (f.y + dy) * this.cols);
        }
      }
      return { type: f.t, sx: f.x, sy: f.y, specs, idx };
    });
  }
  familyType(f) {
    return f >= 0 && this.families[f] ? this.families[f].type : null;
  }
  // a random family of this type (reservoir pick, as the original)
  randomFamily(type) {
    let pick = -1, n = 0;
    this.families.forEach((f, k) => {
      if (f.type === type) {
        n++;
        if (this.R.float() <= 1 / n) pick = k;
      }
    });
    return pick;
  }
  hasType(type) {
    return this.families.some((f) => f.type === type);
  }
  // a random graphic index for this family's variant, or -1
  specIndex(f, spec) {
    const fam = this.families[f];
    if (!fam) return -1;
    let pick = -1, n = 0;
    for (let k = 0; k < fam.specs.length; k++) {
      if (fam.specs[k] === spec) {
        n++;
        if (this.R.float() <= 1 / n) pick = fam.idx[k];
      }
    }
    return pick;
  }
  solidIndex(f) {
    return this.specIndex(f, 'Solid');
  }
  // the family of another type that lines up with this one (by order)
  correspondingFamily(f, type) {
    const own = this.familyType(f);
    let pos = 0, ownN = 0, otherN = 0;
    this.families.forEach((x, k) => {
      if (x.type === own) {
        if (k === f) pos = ownN;
        ownN++;
      }
      if (x.type === type) otherN++;
    });
    if (!otherN) return -1;
    let n = 0;
    for (let k = 0; k < this.families.length; k++) {
      if (this.families[k].type === type) {
        if (n === pos % otherN) return k;
        n++;
      }
    }
    return -1;
  }
  // the open door graphic matching a closed door graphic
  openDoorGraphic(gfx) {
    let found = false, closedN = 0, openN = 0, slot = 0;
    for (const f of this.families) {
      if (!found && f.type === 'doorClosed') {
        closedN++;
        f.idx.forEach((g, k) => {
          if (g === gfx) {
            found = true;
            slot = k;
          }
        });
      }
      if (f.type === 'doorOpen') {
        openN++;
        if (found && openN === closedN) return f.idx[slot];
      }
    }
    return 0;
  }
  // graphic index -> [column, row] in the sheet (64 px columns)
  cell(gfx) {
    return [gfx % this.cols, Math.floor(gfx / this.cols)];
  }
}

export class Room {
  constructor(x0, y0, x1, y1) {
    this.x0 = x0;
    this.y0 = y0;
    this.x1 = x1;
    this.y1 = y1;
  }
  width() {
    return this.x1 - this.x0;
  }
  height() {
    return this.y1 - this.y0;
  }
  randomPoint(R) {
    return { x: R.intRanged(this.x0, this.x1 - 1), y: R.intRanged(this.y0, this.y1 - 1) };
  }
  center() {
    return { x: Math.round(this.x0 + this.width() / 2), y: Math.round(this.y0 + this.height() / 2) };
  }
  contains(x, y) {
    return x >= this.x0 && x < this.x1 && y >= this.y0 && y < this.y1;
  }
}

export class Gen {
  constructor(w, h, tileset, propset, R) {
    this.w = w;
    this.h = h;
    this.ts = tileset;
    this.props = propset;
    this.R = R;
    const n = w * h;
    this.fam = new Int16Array(n).fill(-1);
    this.gfx = new Int32Array(n);
    this.flags = new Uint32Array(n);
    this.prop = new Int32Array(n).fill(-1);
    this.deco = new Int32Array(n).fill(-1);
    this.rooms = [];
    this.corridors = [];
    this.spawns = null;
    this.entranceX = -1;
    this.exitX = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
          this.fam[k] = tileset.randomFamily('wall');
          this.flags[k] = F.VIEW;
        } else {
          this.fam[k] = tileset.randomFamily('floor');
          this.flags[k] = F.WALK;
        }
      }
  }
  i(x, y) {
    return y * this.w + x;
  }
  type(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return undefined;
    return this.ts.familyType(this.fam[y * this.w + x]);
  }
  has(x, y, flag) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return (this.flags[y * this.w + x] & flag) !== 0;
  }
  setFlag(x, y, flag) {
    this.flags[y * this.w + x] |= flag;
  }
  clearFlag(x, y, flag) {
    this.flags[y * this.w + x] &= ~flag;
  }
  // Retypes a tile: random family of the type, its plain graphic, fresh flags.
  set(x, y, type) {
    const k = y * this.w + x;
    const f = this.ts.randomFamily(type);
    this.fam[k] = f;
    this.prop[k] = -1;
    this.deco[k] = -1;
    this.gfx[k] = this.ts.solidIndex(f);
    this.flags[k] = TYPE_FLAGS[type] || 0;
  }
  setSpec(x, y, spec) {
    const k = y * this.w + x;
    if (this.ts.specIndex(this.fam[k], spec) !== -1) this.gfx[k] = this.ts.specIndex(this.fam[k], spec);
  }
  testRectType(type, x0, y0, x1, y1) {
    if (x0 < 0 || x1 >= this.w || y0 < 0 || y1 >= this.h) return false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.type(x, y) !== type) return false;
    return true;
  }
  testRectFixed(x0, y0, x1, y1) {
    if (x0 < 0 || x1 >= this.w || y0 < 0 || y1 >= this.h) return true;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.has(x, y, F.FIXED)) return true;
    return false;
  }
  setRectFlag(x0, y0, x1, y1, flag) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.setFlag(x, y, flag);
  }
  clearRectFlag(x0, y0, x1, y1, flag) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.clearFlag(x, y, flag);
  }
  setFlagOnType(type, flag, chance) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.type(x, y) === type && this.R.float() < chance) this.setFlag(x, y, flag);
  }
  clearFlagOnType(type, flag, chance) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.type(x, y) === type && this.R.float() < chance) this.clearFlag(x, y, flag);
  }
  replaceInRect(from, to, x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.type(x, y) === from) this.set(x, y, to);
  }
  fillRect(type, x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, type);
  }
  fillRectWithoutFlag(type, x0, y0, x1, y1, flag) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!this.has(x, y, flag)) this.set(x, y, type);
  }
  fillBorder(type) {
    for (let y = 0; y < this.h; y++) {
      this.set(0, y, type);
      this.set(this.w - 1, y, type);
    }
    for (let x = 0; x < this.w; x++) {
      this.set(x, 0, type);
      this.set(x, this.h - 1, type);
    }
  }
  // next to walkable ground
  isReachable(x, y) {
    return (x > 0 && this.has(x - 1, y, F.WALK)) || (x < this.w - 1 && this.has(x + 1, y, F.WALK)) ||
      (y > 0 && this.has(x, y - 1, F.WALK)) || (y < this.h - 1 && this.has(x, y + 1, F.WALK));
  }
  isConnected(x, y, pass) {
    if (x < 1 || x > this.w - 2 || y < 1 || y > this.h - 2) {
      return x >= 0 && x < this.w && y >= 0 && y < this.h && (this.has(x, y, F.ENTRY) || this.has(x, y, F.STAIRS));
    }
    return pass(this.flags[y * this.w + x]);
  }
  // the nearest tile (by straight distance) with one flag and without another
  nearestPoint(px, py, withFlag, withoutFlag) {
    let bx = 1, by = 1, best = 10000;
    for (let y = 1; y < this.h - 1; y++)
      for (let x = 1; x < this.w - 1; x++) {
        if (this.has(x, y, withFlag) && !this.has(x, y, withoutFlag)) {
          const d = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
          if (d < best) {
            bx = x;
            by = y;
            best = d;
          }
        }
      }
    return by * this.w + bx;
  }
  randomTile(pred) {
    let k;
    do k = this.R.intRanged(0, this.w * this.h - 1);
    while (!pred(this.flags[k], k));
    return { x: k % this.w, y: Math.floor(k / this.w) };
  }
  countTiles(pred) {
    let n = 0;
    for (let k = 0; k < this.w * this.h; k++) if (pred(this.flags[k], k)) n++;
    return n;
  }
  // Thickens one-tile walls: a tile of type a that isn't part of a solid
  // block of a is replaced by b, unless it forms a clean corner or edge.
  forceDoubleWidth(a, b) {
    for (;;) {
      let changed = 0;
      for (let x = 1; x < this.w - 1; x++)
        for (let y = 1; y < this.h - 1; y++) {
          if (this.type(x, y) !== a) continue;
          const t = (dx, dy) => this.type(x + dx, y + dy) === a;
          const ul = t(-1, -1), u = t(0, -1), ur = t(1, -1), l = t(-1, 0), r = t(1, 0), dl = t(-1, 1), d = t(0, 1), dr = t(1, 1);
          if (u && d && l && r && ul + ur + dl + dr >= 3) continue;
          if (u && d) {
            if (ul && l && dl && !r) continue;
            if (ur && r && dr && !l) continue;
          }
          if (l && r) {
            if (ul && u && ur && !d) continue;
            if (dl && d && dr && !u) continue;
          }
          if (u && ul && l && !d && !r) continue;
          if (u && ur && r && !d && !l) continue;
          if (d && dl && l && !u && !r) continue;
          if (d && dr && r && !u && !l) continue;
          this.set(x, y, b);
          changed++;
        }
      if (!changed) return;
    }
  }
  eliminateSingleHeightWalls(a, b) {
    for (let x = 1; x < this.w - 1; x++)
      for (let y = 1; y < this.h - 1; y++)
        if (this.type(x, y) === a && this.type(x, y - 1) !== a && this.type(x, y + 1) !== a) this.set(x, y, b);
  }
  // Breaks diagonal-only contacts between tiles of type a, turning one of the
  // pair into b (picking by which side of the map it is on).
  eliminateDiagonals(a, b, reachableOnly) {
    for (let x = 0; x < this.w - 1; x++)
      for (let y = 0; y < this.h - 1; y++) {
        const p = this.type(x, y) === a, q = this.type(x + 1, y) === a, r = this.type(x, y + 1) === a, s = this.type(x + 1, y + 1) === a;
        if (p && !q && !r && s) {
          if (x / this.w + y / this.h < 1 && (!reachableOnly || this.isReachable(x, y))) this.set(x, y, b);
          else if (!reachableOnly || this.isReachable(x + 1, y + 1)) this.set(x + 1, y + 1, b);
        } else if (!p && q && r && !s) {
          if (x / this.w + 1 - y / this.h < 1 && (!reachableOnly || this.isReachable(x, y + 1))) this.set(x, y + 1, b);
          else if (!reachableOnly || this.isReachable(x + 1, y)) this.set(x + 1, y, b);
        }
      }
  }
  drawRooms(type, flag, chance = 1) {
    for (const r of this.rooms) if (this.R.float() < chance) this.drawRoom(r, type, flag);
  }
  drawRoom(r, type, flag) {
    if (r.x1 === r.x0 + 1 && r.y1 === r.y0 + 1) return;
    for (let y = r.y0; y < r.y1; y++)
      for (let x = r.x0; x < r.x1; x++) {
        this.set(x, y, type);
        this.setFlag(x, y, flag);
      }
  }
  drawCorridors(type, smart) {
    for (const c of this.corridors) {
      const a = c.r0.randomPoint(this.R), b = c.r1.randomPoint(this.R);
      if (Math.abs(a.x - b.x) > 10 || Math.abs(a.y - b.y) > 10) {
        // long ones bend through a jittered midpoint
        let mx = Math.trunc(0.5 * (a.x + b.x)), my = Math.trunc(0.5 * (a.y + b.y));
        mx += this.R.float() < 0.5 ? 2 : -2;
        my += this.R.float() < 0.5 ? 2 : -2;
        mx = Math.max(1, Math.min(this.w - 2, mx));
        my = Math.max(1, Math.min(this.h - 2, my));
        const m = { x: mx, y: my };
        this.drawCorridor(a, m, type, smart);
        this.drawCorridor(m, b, type, smart);
      } else this.drawCorridor(a, b, type, smart);
    }
  }
  drawCorridor(a, b, type, smart) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (smart) {
      // vertical, then a horizontal run at the row that hugs existing
      // corridors least, then vertical again
      const sx = dx < 0 ? -1 : 1;
      const bend = dx !== 0;
      let lo = Math.min(a.y, b.y) - 2, hi = Math.max(a.y, b.y) + 2;
      if (lo < 1) lo = 1;
      if (hi > this.h - 2) hi = this.h - 2;
      const mid = 0.5 * (hi + lo);
      let row = Math.trunc(mid), bestRow = row, best = this.w;
      if (bend) {
        for (;;) {
          let x = a.x + sx, n = 0;
          while (x !== b.x) {
            if (row >= 2 && this.type(x, row - 2) === type && this.type(x, row - 1) !== type) n++;
            if (row < this.h - 2 && this.type(x, row + 2) === type && this.type(x, row + 1) !== type) n++;
            x += sx;
          }
          if (n === 0) {
            bestRow = row;
            break;
          }
          if (n < best) {
            bestRow = row;
            best = n;
          }
          if (row === hi) break;
          row = row > mid - 0.25 ? hi - (row + 1 - lo) : hi - (row - lo);
        }
      }
      if (bestRow > a.y) this.fillRectWithoutFlag(type, a.x, a.y, a.x, bestRow, F.WALK);
      else this.fillRectWithoutFlag(type, a.x, bestRow, a.x, a.y, F.WALK);
      if (bend) {
        if (b.x > a.x) this.fillRectWithoutFlag(type, a.x, bestRow, b.x, bestRow, F.WALK);
        else this.fillRectWithoutFlag(type, b.x, bestRow, a.x, bestRow, F.WALK);
      }
      if (bestRow > b.y) this.fillRectWithoutFlag(type, b.x, b.y, b.x, bestRow, F.WALK);
      else this.fillRectWithoutFlag(type, b.x, bestRow, b.x, b.y, F.WALK);
      return;
    }
    const dig = (x, y) => {
      if (!this.has(x, y, F.WALK)) this.set(x, y, type);
    };
    if (Math.abs(dx) > Math.abs(dy)) {
      const turn = dy !== 0, sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
      let x = a.x, y = a.y, n = 0;
      while (x !== b.x) {
        dig(x, y);
        if (turn && n >= Math.abs(dx) / 2 - 1) {
          while (y !== b.y) {
            y += sy;
            dig(x, y);
          }
        }
        x += sx;
        n++;
      }
    } else {
      const turn = dx !== 0, sy = dy < 0 ? -1 : 1, sx = dx < 0 ? -1 : 1;
      let y = a.y, x = a.x, n = 0;
      while (y !== b.y) {
        dig(x, y);
        if (turn && n >= Math.abs(dy) / 2 - 1) {
          while (x !== b.x) {
            x += sx;
            dig(x, y);
          }
        }
        y += sy;
        n++;
      }
    }
  }
  // Floods from one walkable tile (or a given start); walkable tiles it
  // can't reach become `wall`. Returns the share of the map reached.
  cullUnconnected(wall, sx = -1, sy = -1) {
    const pass = (fl) => (fl & F.WALK) !== 0 || (fl & F.DOOR) !== 0;
    const mark = new Uint8Array(this.w * this.h);
    const start = sx !== -1 ? { x: sx, y: sy } : this.randomTile((fl) => pass(fl));
    const stack = [start.y * this.w + start.x];
    mark[stack[0]] = 1;
    let reached = 0;
    while (stack.length) {
      const k = stack.pop();
      const x = k % this.w, y = Math.floor(k / this.w);
      mark[k] = 2;
      for (const [nx, ny] of [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]) {
        if (!this.isConnected(nx, ny, pass)) continue;
        const nk = ny * this.w + nx;
        if (mark[nk] === 0) {
          stack.push(nk);
          mark[nk] = 1;
        }
      }
      reached++;
    }
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const k = y * this.w + x;
        if (mark[k] === 0 && this.has(x, y, F.WALK)) this.set(x, y, wall);
      }
    return reached / (this.w * this.h);
  }
  convertBorders(a, b, c) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.type(x, y) !== a) continue;
        for (let nx = x - 1; nx < x + 2; nx++)
          for (let ny = y - 1; ny < y + 2; ny++)
            if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h && this.type(nx, ny) === b) this.set(nx, ny, c);
      }
  }
  addSpawn(x, y, spawn, dropItem) {
    if (!this.spawns) this.spawns = [];
    if (this.has(x, y, F.WALK)) this.spawns.push({ x, y, spawn, dropItem });
    else {
      const k = this.nearestPoint(x, y, F.WALK, F.FIXED);
      this.spawns.push({ x: k % this.w, y: Math.floor(k / this.w), spawn, dropItem });
    }
  }
  // Places a w x h prop of a matching kind; its flags decide walking and sight.
  addProp(x, y, kind, notKind, pw = 1, ph = 1) {
    const p = this.props ? this.props.randomProp(pw, ph, kind, notKind, this.R) : -1;
    if (p === -1) return;
    for (let dx = 0; dx < pw; dx++)
      for (let dy = 0; dy < ph; dy++) {
        const k = (y + dy) * this.w + x + dx;
        const off = this.props.offset(p, dx, dy);
        const fl = this.props.flags(off);
        this.prop[k] = off;
        if ((fl & 1) === 0) this.flags[k] &= ~F.WALK;
        if ((fl & F.ROOM) === 0) this.flags[k] &= ~F.ROOM;
        if (fl & F.VIEW) this.flags[k] |= F.VIEW;
        if (fl & F.PARTVIEW) this.flags[k] |= F.PARTVIEW;
        if (fl & F.FLY) this.flags[k] |= F.FLY;
      }
  }
  hasProp(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.prop[y * this.w + x] !== -1;
  }
  addEntranceNearestPoint(x, y) {
    const k = this.nearestPoint(x, y, F.WALK, F.FIXED);
    this.flags[k] |= F.ENTRY;
  }
  // Scatters floor or wall decorations on tiles of a type; on walls only the
  // shapes with a visible face are used.
  addDecorations(onType, kind, chance, facesOnly) {
    const faces = ['SinglePathLR', 'SinglePathR', 'SinglePathL', 'SinglePathU', 'SinglePathUR', 'SinglePathUL', 'SingleTU', 'SolidULSingleR', 'SolidURSingleL', 'SolidWallD', 'SolidCornerExtUR', 'SolidCornerExtUL'];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.type(x, y) !== onType || !(this.R.float() < chance)) continue;
        const k = y * this.w + x;
        if (facesOnly) {
          const g = this.gfx[k], f = this.fam[k];
          if (!faces.some((s) => this.ts.specIndex(f, s) === g)) continue;
        }
        if (kind === 'floor') this.deco[k] = { kind: 'floor', n: Math.trunc(this.R.float() * (DECO_FLOOR.length - 1)) };
        else if (kind === 'wall') this.deco[k] = { kind: 'wall', n: Math.trunc(this.R.float() * (DECO_WALL.length - 1)) };
      }
  }
  // Picks each tile's graphic from how its neighbours match its type.
  specialiseBorders(type, edgesMatch = true, rounded = false) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.type(x, y) !== type) continue;
        const k = y * this.w + x;
        const W = this.w, H = this.h, e = !edgesMatch;
        const diff = (nx, ny) => this.type(nx, ny) !== type;
        let L = (x > 0 && diff(x - 1, y)) || (e && x === 0);
        let Rt = (x < W - 1 && diff(x + 1, y)) || (e && x === W - 1);
        let U = (y > 0 && diff(x, y - 1)) || (e && y === 0);
        let D = (y < H - 1 && diff(x, y + 1)) || (e && y === H - 1);
        let UL = (x > 0 && y > 0 && diff(x - 1, y - 1)) || (e && (x === 0 || y === 0));
        let UR = (x < W - 1 && y > 0 && diff(x + 1, y - 1)) || (e && (x === W - 1 || y === 0));
        let DL = (x > 0 && y < H - 1 && diff(x - 1, y + 1)) || (e && (x === 0 || y === H - 1));
        let DR = (x < W - 1 && y < H - 1 && diff(x + 1, y + 1)) || (e && (x === W - 1 || y === H - 1));
        if (rounded) {
          const a = !L && !UL && !U && !UR && !Rt;
          const b = !U && !UR && !Rt && !DR && !D;
          const c = !Rt && !DR && !D && !DL && !L;
          const d = !D && !DL && !L && !UL && !U;
          L = L || d;
          Rt = Rt || b;
          U = U || a;
          D = D || c;
          UL = UR = DL = DR = true;
        }
        let s;
        if (U && Rt && L && D) s = 'Single';
        else if (U && Rt && L) s = 'SinglePathD';
        else if (U && Rt && D) s = 'SinglePathL';
        else if (U && L && D) s = 'SinglePathR';
        else if (Rt && L && D) s = 'SinglePathU';
        else if (U && L) s = DR ? 'SinglePathDR' : 'SolidCornerExtDR';
        else if (U && Rt) s = DL ? 'SinglePathDL' : 'SolidCornerExtDL';
        else if (D && L) s = UR ? 'SinglePathUR' : 'SolidCornerExtUR';
        else if (D && Rt) s = UL ? 'SinglePathUL' : 'SolidCornerExtUL';
        else if (U && D) s = 'SinglePathLR';
        else if (L && Rt) s = 'SinglePathUD';
        else if (U) s = DL ? (DR ? 'SingleTD' : 'SolidDRSingleL') : DR ? 'SolidDLSingleR' : 'SolidWallU';
        else if (D) s = UL ? (UR ? 'SingleTU' : 'SolidURSingleL') : UR ? 'SolidULSingleR' : 'SolidWallD';
        else if (L) s = UR ? (DR ? 'SingleTR' : 'SolidDRSingleU') : DR ? 'SolidURSingleD' : 'SolidWallL';
        else if (Rt) s = UL ? (DL ? 'SingleTL' : 'SolidDLSingleU') : DL ? 'SolidULSingleD' : 'SolidWallR';
        else if (UL && UR && DL && DR) s = 'SingleCross';
        else if (UL && UR && DL) s = 'SolidDRCross';
        else if (UL && UR && DR) s = 'SolidDLCross';
        else if (UL && DL && DR) s = 'SolidURCross';
        else if (UR && DL && DR) s = 'SolidULCross';
        else if (UL && UR) s = 'SolidWallUSingle';
        else if (UL && DL) s = 'SolidWallLSingle';
        else if (DL && DR) s = 'SolidWallDSingle';
        else if (UR && DR) s = 'SolidWallRSingle';
        else if (UL && DR) s = 'SolidDiagonalUR';
        else if (UR && DL) s = 'SolidDiagonalUL';
        else if (UL) s = 'SolidCornerIntUL';
        else if (UR) s = 'SolidCornerIntUR';
        else if (DL) s = 'SolidCornerIntDL';
        else if (DR) s = 'SolidCornerIntDR';
        else s = 'Solid';
        let g = this.ts.solidIndex(this.fam[k]);
        const v = this.ts.specIndex(this.fam[k], s);
        if (v !== -1) g = v;
        this.gfx[k] = g;
      }
  }
}

// Decoration sprite names, in sheet order (the last of each list is never
// picked, as in the original).
export const DECO_WALL = ['pic0', 'pic1', 'wall_pile', 'wall_skull', 'wall_skeleton', 'tapestry0', 'tapestry1', 'tapestry2', 'tapestry3', 'crack0', 'crack1', 'wall_blood0', 'wall_blood1', 'wall_green_blood0', 'wall_green_blood1', 'wall_green_blood2'];
export const DECO_FLOOR = ['floor_pile', 'floor_skulls', 'floor_skeleton', 'floor_crack0', 'floor_crack1', 'floor_crack2', 'floor_blood0', 'floor_blood1', 'floor_blood2', 'floor_green_blood0', 'floor_green_blood1', 'floor_green_blood2', 'rocks0', 'rocks1', 'baricade0', 'baricade1', 'baricade2'];
