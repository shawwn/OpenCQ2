// Level generation and autotiling.
import { TILESETS } from './tilesets.js';
import { Rng } from './rng.js';

export const BLOCKING = new Set(['wall', 'roughwall', 'fence', 'pit', 'forcefield', 'stairUp', 'stairLocked', 'building', 'specialFeature', 'bwall']);
// tile types the original flags as blocking sight (flag 256)
export const OPAQUE = new Set(['fire', 'wall', 'roughwall', 'fence', 'doorClosed', 'forcefield', 'stairUp', 'stairLocked', 'building', 'bush', 'bwall']);

const STYLE_BY_GENERATOR = {
  Town: 'town', TownFort: 'town', Outpost: 'town', City1: 'town', City2: 'town', MonasteryExt: 'town',
  Forest: 'forest', Mountain: 'forest', Spiders: 'forest', Wasteland: 'forest', Palace1: 'dungeon', Palace2: 'dungeon',
  Dungeon: 'dungeon', MonasteryInt: 'dungeon', Academy1: 'dungeon', Academy2: 'dungeon',
  Cave1: 'cave', Cave2: 'cave', Cave3: 'cave', DragonLair: 'lair', Labyrinth: 'maze', FinalBoss: 'arena',
};

export class LevelMap {
  constructor(w, h, tilesetName) {
    this.w = w;
    this.h = h;
    this.tilesetName = tilesetName;
    this.ts = TILESETS[tilesetName] || TILESETS.Keep;
    this.type = new Array(w * h).fill('floor');
    this.fam = new Int16Array(w * h).fill(-1);
    this.gfx = new Array(w * h).fill(null); // [cx, cy] cell in the tileset sheet
    this.under = new Array(w * h).fill(null); // floor graphic drawn underneath
    this.seen = new Uint8Array(w * h);
    this.vis = new Uint8Array(w * h);
    this.spec = new Array(w * h).fill(null); // explicit autotile variant (building walls)
    this.fixed = new Uint8Array(w * h); // family chosen by the generator
    this.prop = new Array(w * h).fill(null); // [col, row] in the propset sheet
    this.propBlocks = new Uint8Array(w * h);
    this.propView = new Uint16Array(w * h); // prop sight flags: 256 blocks, 512 partly, 32768 seen over when flying
    this.light = new Uint8Array(w * h); // the original's tile brightness, 0..255
    this.deco = new Int16Array(w * h).fill(-1); // decoration cell, or -1
    this.fly = new Uint8Array(w * h); // the original's flag 32768: fliers may cross
    this.drop = new Uint8Array(w * h); // flag 32: nothing below, a fall without flight
  }
  // Fliers can cross here.
  flyable(x, y) {
    return this.inb(x, y) && !!(this.fly && this.fly[this.i(x, y)]);
  }
  // No ground: the tile isn't walkable and has a drop below it.
  noGround(x, y) {
    if (!this.inb(x, y) || !this.drop) return false;
    const k = this.i(x, y);
    return !!this.drop[k] && !(this.walkTile ? this.walkTile[k] : this.passable(x, y));
  }
  // The original's isTileTraversableLethalDrop (without the actor test).
  lethalDrop(x, y) {
    return this.flyable(x, y) && !!this.drop[this.i(x, y)];
  }
  i(x, y) {
    return y * this.w + x;
  }
  inb(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x, y) {
    return this.inb(x, y) ? this.type[this.i(x, y)] : 'wall';
  }
  set(x, y, t) {
    if (this.inb(x, y)) this.type[this.i(x, y)] = t;
  }
  passable(x, y) {
    if (!this.inb(x, y)) return false;
    const k = this.i(x, y);
    const t = this.type[k];
    return (!BLOCKING.has(t) || !!(this.walkTile && this.walkTile[k])) && !(this.propBlocks && this.propBlocks[k]);
  }
  // somewhere an actor or a chest may be put (the original's flag 1): open
  // ground, not a closed door, which is passable only by being opened
  standable(x, y) {
    return this.passable(x, y) && this.type[this.i(x, y)] !== 'doorClosed';
  }
  isDoor(x, y) {
    const t = this.get(x, y);
    return t === 'doorClosed' || t === 'doorOpen';
  }
  opaque(x, y) {
    return !this.inb(x, y) || OPAQUE.has(this.type[this.i(x, y)]) || !!(this.propView && this.propView[this.i(x, y)] & 256);
  }
  // 2 blocks sight, 1 partly blocks it, 0 clear (as the original's tile flags)
  viewFlag(x, y, flying) {
    if (!this.inb(x, y)) return 2;
    const k = this.i(x, y);
    const pv = this.propView ? this.propView[k] : 0;
    // CqLevel.updateFieldOfViewAtRange: a flier sees over any tile it could
    // fly over (flag 32768: bushes, burning ground, fences in town, open air)
    if (flying && ((this.fly && this.fly[k]) || pv & 32768)) return 0;
    if (OPAQUE.has(this.type[k]) || pv & 256) return 2;
    return pv & 512 ? 1 : 0;
  }
  hasType(t) {
    return this.ts.families.some((f) => f.t === t);
  }
}

function familiesOf(ts, t) {
  const out = [];
  ts.families.forEach((f, k) => {
    if (f.t === t) out.push(k);
  });
  return out;
}

function pickSpec(fam, spec, rng) {
  const opts = [];
  for (const [s, dx, dy, n] of fam.s) if (s === spec) for (let k = 0; k < n; k++) opts.push([fam.x + dx, fam.y + dy]);
  return opts.length ? rng.pick(opts) : null;
}

// Chooses the autotile variant for a cell from which of its 8 neighbours differ.
function specFor(m, x, y, t) {
  const o = (dx, dy) => m.inb(x + dx, y + dy) && m.get(x + dx, y + dy) !== t;
  const L = o(-1, 0), Rr = o(1, 0), U = o(0, -1), D = o(0, 1);
  const UL = o(-1, -1), UR = o(1, -1), DL = o(-1, 1), DR = o(1, 1);
  if (U && Rr && L && D) return 'Single';
  if (U && Rr && L) return 'SinglePathD';
  if (U && Rr && D) return 'SinglePathL';
  if (U && L && D) return 'SinglePathR';
  if (Rr && L && D) return 'SinglePathU';
  if (U && L) return DR ? 'SinglePathDR' : 'SolidCornerExtDR';
  if (U && Rr) return DL ? 'SinglePathDL' : 'SolidCornerExtDL';
  if (D && L) return UR ? 'SinglePathUR' : 'SolidCornerExtUR';
  if (D && Rr) return UL ? 'SinglePathUL' : 'SolidCornerExtUL';
  if (U && D) return 'SinglePathLR';
  if (L && Rr) return 'SinglePathUD';
  if (U) return DL ? (DR ? 'SingleTD' : 'SolidDRSingleL') : DR ? 'SolidDLSingleR' : 'SolidWallU';
  if (D) return UL ? (UR ? 'SingleTU' : 'SolidURSingleL') : UR ? 'SolidULSingleR' : 'SolidWallD';
  if (L) return UR ? (DR ? 'SingleTR' : 'SolidDRSingleU') : DR ? 'SolidURSingleD' : 'SolidWallL';
  if (Rr) return UL ? (DL ? 'SingleTL' : 'SolidDLSingleU') : DL ? 'SolidULSingleD' : 'SolidWallR';
  if (UL && UR && DL && DR) return 'SingleCross';
  if (UL && UR && DL) return 'SolidDRCross';
  if (UL && UR && DR) return 'SolidDLCross';
  if (UL && DL && DR) return 'SolidURCross';
  if (UR && DL && DR) return 'SolidULCross';
  if (UL && UR) return 'SolidWallUSingle';
  if (UL && DL) return 'SolidWallLSingle';
  if (DL && DR) return 'SolidWallDSingle';
  if (UR && DR) return 'SolidWallRSingle';
  if (UL && DR) return 'SolidDiagonalUR';
  if (UR && DL) return 'SolidDiagonalUL';
  if (UL) return 'SolidCornerIntUL';
  if (UR) return 'SolidCornerIntUR';
  if (DL) return 'SolidCornerIntDL';
  if (DR) return 'SolidCornerIntDR';
  return 'Solid';
}

// Assigns a family to each connected region of a tile type.
function assignFamilies(m, rng) {
  const ts = m.ts;
  const done = new Uint8Array(m.w * m.h);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const k = m.i(x, y);
      if (done[k]) continue;
      if (m.fixed && m.fixed[k]) {
        done[k] = 1;
        continue;
      }
      const t = m.type[k];
      const lookup = t === 'building' || t === 'bwall' ? 'wall' : t === 'indoor' ? 'floor' : t === 'floor' && m.groundType ? m.groundType : t;
      let fams = familiesOf(ts, lookup);
      if (!fams.length) {
        done[k] = 1;
        continue;
      }
      const perCell = t === 'floor' || t === 'dirt2' || t === 'generic';
      const region = [];
      const stack = [[x, y]];
      done[k] = 1;
      while (stack.length) {
        const [cx, cy] = stack.pop();
        region.push([cx, cy]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (!m.inb(nx, ny)) continue;
          const nk = m.i(nx, ny);
          if (!done[nk] && m.type[nk] === t) {
            done[nk] = 1;
            stack.push([nx, ny]);
          }
        }
      }
      const chosen = rng.pick(fams);
      for (const [cx, cy] of region) {
        let f = chosen;
        if (perCell) f = rng.chance(0.75) ? fams[0] : rng.pick(fams);
        m.fam[m.i(cx, cy)] = f;
      }
    }
}

export function autotile(m, rng) {
  const ts = m.ts;
  m.groundType = m.outdoors && familiesOf(ts, 'dirt2').length ? 'dirt2' : familiesOf(ts, 'floor').length ? 'floor' : 'dirt';
  assignFamilies(m, rng);
  const groundType = m.outdoors && familiesOf(ts, 'dirt2').length ? 'dirt2' : familiesOf(ts, 'floor').length ? 'floor' : 'dirt';
  const groundFams = familiesOf(ts, groundType);
  const baseFloor = groundFams.length ? ts.families[groundFams[0]] : null;
  const groundFam = baseFloor;
  m.groundType = groundType;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const k = m.i(x, y);
      const t = m.type[k];
      const fi = m.fam[k];
      if (groundFam) m.under[k] = pickSpec(groundFam, 'Solid', rng) || [groundFam.x, groundFam.y];
      if (fi < 0) {
        m.gfx[k] = null;
        continue;
      }
      const fam = ts.families[fi];
      const autotiled = fam.s.length > 2;
      let cell = null;
      if (m.spec && m.spec[k]) cell = pickSpec(fam, m.spec[k], rng);
      else if (autotiled) {
        const matchT = t;
        cell = pickSpec(fam, specFor(m, x, y, matchT), rng);
      }
      if (!cell) cell = pickSpec(fam, 'Solid', rng) || [fam.x + (fam.s[0] ? fam.s[0][1] : 0), fam.y + (fam.s[0] ? fam.s[0][2] : 0)];
      m.gfx[k] = cell;
      if (fam === baseFloor) m.under[k] = null;
    }
}

// ---------- helpers ----------
function fill(m, t) {
  m.type.fill(t);
}
function rect(m, x0, y0, w, h, t) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) m.set(x, y, t);
}
function count8(m, x, y, pred) {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (pred(m.get(x + dx, y + dy), x + dx, y + dy)) n++;
    }
  return n;
}
function cellular(m, rng, solid, open, density, iters, keepBorder = 1) {
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const edge = x < keepBorder || y < keepBorder || x >= m.w - keepBorder || y >= m.h - keepBorder;
      m.set(x, y, edge || rng.chance(density) ? solid : open);
    }
  for (let it = 0; it < iters; it++) {
    const next = m.type.slice();
    for (let y = 1; y < m.h - 1; y++)
      for (let x = 1; x < m.w - 1; x++) {
        const n = count8(m, x, y, (t) => t === solid);
        next[m.i(x, y)] = n >= 5 || (it < 2 && n <= 1 && rng.chance(0.15)) ? solid : open;
      }
    m.type = next;
  }
}
function regions(m, pred) {
  const lab = new Int32Array(m.w * m.h).fill(-1);
  const out = [];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const k = m.i(x, y);
      if (lab[k] >= 0 || !pred(x, y)) continue;
      const cells = [];
      const st = [k];
      lab[k] = out.length;
      while (st.length) {
        const c = st.pop();
        cells.push(c);
        const cx = c % m.w, cy = (c / m.w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (!m.inb(nx, ny)) continue;
          const nk = m.i(nx, ny);
          if (lab[nk] < 0 && pred(nx, ny)) {
            lab[nk] = out.length;
            st.push(nk);
          }
        }
      }
      out.push(cells);
    }
  return out;
}
function keepLargest(m, fillWith) {
  const regs = regions(m, (x, y) => !BLOCKING.has(m.get(x, y)) || m.isDoor(x, y));
  regs.sort((a, b) => b.length - a.length);
  for (let r = 1; r < regs.length; r++) for (const c of regs[r]) m.type[c] = fillWith;
  return regs[0] || [];
}
function cleanThinWalls(m, t, open) {
  for (let pass = 0; pass < 3; pass++)
    for (let y = 1; y < m.h - 1; y++)
      for (let x = 1; x < m.w - 1; x++) {
        if (m.get(x, y) !== t) continue;
        const u = m.get(x, y - 1) === t, d = m.get(x, y + 1) === t, l = m.get(x - 1, y) === t, r = m.get(x + 1, y) === t;
        if ((!u && !d) || (!l && !r)) m.set(x, y, open);
      }
  // break diagonal-only contacts
  for (let y = 1; y < m.h - 1; y++)
    for (let x = 1; x < m.w - 1; x++) {
      const a = m.get(x, y) === t, b = m.get(x + 1, y + 1) === t, c = m.get(x + 1, y) === t, d = m.get(x, y + 1) === t;
      if (a && b && !c && !d) m.set(x + 1, y, t);
      const e = m.get(x + 1, y) === t, f = m.get(x, y + 1) === t;
      if (e && f && !a && !b) m.set(x, y, t);
    }
}
function dist(a, b) {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
}
function bfsFrom(m, sx, sy) {
  const d = new Int32Array(m.w * m.h).fill(-1);
  const q = [m.i(sx, sy)];
  d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    const cx = c % m.w, cy = (c / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!m.passable(nx, ny)) continue;
      const nk = m.i(nx, ny);
      if (d[nk] < 0) {
        d[nk] = d[c] + 1;
        q.push(nk);
      }
    }
  }
  return d;
}
function carveLine(m, a, b, t, rng) {
  let [x, y] = a;
  const horizFirst = rng.chance(0.5);
  const stepX = () => {
    while (x !== b[0]) {
      x += Math.sign(b[0] - x);
      if (!m.passable(x, y)) m.set(x, y, t);
    }
  };
  const stepY = () => {
    while (y !== b[1]) {
      y += Math.sign(b[1] - y);
      if (!m.passable(x, y)) m.set(x, y, t);
    }
  };
  if (horizFirst) {
    stepX();
    stepY();
  } else {
    stepY();
    stepX();
  }
}

// ---------- town buildings (ported from the original's Outdoors helpers) ----------
const BLD_TREE = new Set(['roughwall', 'wall']);
function ringDist(x, y, x0, y0, w, h) {
  return Math.max(Math.max(x0 - x, x - (x0 + w - 1)), Math.max(y0 - y, y - (y0 + h - 1)));
}

// One tile thick walls with the original's explicit wall pieces: roof edge on
// top, sides, inner corners one row above the front, and the front wall.
function drawBuildingWalls(m, rng, x0, y0, w, h) {
  const fams = familiesOf(m.ts, 'wall');
  const fam = rng.pick(fams);
  for (let x = x0; x < x0 + w; x++)
    for (let y = y0; y < y0 + h; y++) {
      if (ringDist(x, y, x0, y0, w, h) !== 0) continue;
      let spec = 'SolidWallU';
      if (x === x0) spec = y === y0 ? 'SolidCornerExtUL' : y === y0 + h - 2 ? 'SolidCornerIntDL' : y === y0 + h - 1 ? 'SolidCornerExtDL' : 'SolidWallL';
      else if (x === x0 + w - 1) spec = y === y0 ? 'SolidCornerExtUR' : y === y0 + h - 2 ? 'SolidCornerIntDR' : y === y0 + h - 1 ? 'SolidCornerExtDR' : 'SolidWallR';
      else spec = y === y0 ? 'SolidWallU' : 'SolidWallD';
      const k = m.i(x, y);
      m.type[k] = 'bwall';
      m.fam[k] = fam;
      m.fixed[k] = 1;
      m.spec[k] = spec;
    }
  return fam;
}

function isAdjacentToDoor(m, x, y) {
  const d = (t) => t === 'doorClosed' || t === 'doorOpen';
  return d(m.get(x - 1, y)) || d(m.get(x + 1, y)) || d(m.get(x, y - 1)) || d(m.get(x, y + 1));
}

// Beds, chests and tables, as the original furnishes a house.
function furnishBuilding(m, rng, x0, y0, w, h, props) {
  const place = (x, y, type, notType) => {
    if (!props || isAdjacentToDoor(m, x, y)) return;
    const opts = props.entries.filter((e) => (e.type & type) === type && (e.type & notType) === 0);
    if (!opts.length) return;
    const e = rng.pick(opts);
    const k = m.i(x, y);
    m.prop[k] = [e.col, e.row];
    if ((e.flags & 1) === 0) m.propBlocks[k] = 1;
    m.propView[k] = e.flags & (256 | 512 | 32768);
  };
  let a = -1;
  if (rng.next() < 0.8) {
    a = Math.floor(rng.next() * (w - 2));
    place(x0 + 1 + a, y0 + 1, 256, 0);
  }
  let b = -1;
  if (rng.next() < 0.6) {
    b = Math.floor(rng.next() * (w - 2));
    if (b !== a) place(x0 + 1 + b, y0 + 1, 1024, 32768);
  }
  if (rng.next() < 0.6) {
    const c = Math.floor(rng.next() * (w - 2));
    let px = -1, py = -1;
    if (c !== a && c !== b) {
      px = x0 + 1 + c;
      py = y0 + 1;
    } else if (c === a && (c === 0 || c === w - 3) && h > 3) {
      px = x0 + 1 + c;
      py = y0 + 1 + Math.floor(rng.next() * (h - 2));
    }
    if (px !== -1) place(px, py, 512, 0);
  }
}

function drawBuilding(m, rng, x0, y0, w, h, farmFam, props) {
  for (let x = x0 - 1; x < x0 + w + 1; x++)
    for (let y = y0 - 1; y < y0 + h + 1; y++) {
      if (!m.inb(x, y)) continue;
      const d = ringDist(x, y, x0, y0, w, h);
      if (d === 1) {
        const t = m.get(x, y);
        if (BLD_TREE.has(t) || t === 'bush') m.set(x, y, rng.next() < 0.7 ? 'floor' : 'bush');
      } else if (farmFam != null) {
        m.set(x, y, 'farm');
      } else if (d !== 0) m.set(x, y, 'indoor');
    }
  if (farmFam == null) drawBuildingWalls(m, rng, x0, y0, w, h);
  for (let x = x0 - 2; x < x0 + w + 2; x++)
    for (let y = y0 - 2; y < y0 + h + 2; y++) {
      if (!m.inb(x, y) || ringDist(x, y, x0, y0, w, h) !== 2) continue;
      const t = m.get(x, y);
      if (!(BLD_TREE.has(t) || t === 'bush')) continue;
      if (m.passable(x - 1, y) || m.passable(x + 1, y) || m.passable(x, y - 1) || m.passable(x, y + 1)) {
        if (rng.next() < 0.5) m.set(x, y, rng.next() < 0.4 ? 'floor' : 'bush');
      }
    }
  if (farmFam == null) {
    const dx = Math.floor(rng.next() * (w - 2));
    const x = x0 + 1 + dx, y = y0 + h - 1;
    const wallFam = m.fam[m.i(x0, y0)];
    const doorType = rng.next() < 0.5 ? 'doorClosed' : 'doorOpen';
    const k = m.i(x, y);
    m.type[k] = doorType;
    const wallFams = familiesOf(m.ts, 'wall');
    const doorFams = familiesOf(m.ts, doorType);
    m.fam[k] = doorFams.length ? doorFams[Math.max(0, wallFams.indexOf(wallFam)) % doorFams.length] : -1;
    m.fixed[k] = 1;
    m.spec[k] = 'Solid';
    furnishBuilding(m, rng, x0, y0, w, h, props);
  }
}

function tryAddingTownBuilding(m, rng, xa, xb, ya, yb, farmChance, props) {
  const w = Math.floor(4 + rng.next() * 3.25);
  const h = Math.floor(4 + rng.next() * 1.25);
  const x0 = xa + Math.floor(rng.next() * (xb - w - xa));
  const y0 = ya + Math.floor(rng.next() * (yb - h - ya));
  let open = false;
  for (let x = x0 - 1; x < x0 + w + 1; x++)
    for (let y = y0 - 1; y < y0 + h + 1; y++) {
      const t = m.get(x, y);
      if (t === 'bwall' || t === 'farm' || t === 'indoor' || t === 'doorClosed' || t === 'doorOpen') return false;
      if (BLD_TREE.has(t) && rng.next() < 0.05) return false;
      if (t === 'floor' || t === 'dirt' || t === 'dirt2') open = true;
    }
  if (!open) return false;
  let farm = false;
  if (familiesOf(m.ts, 'farm').length && (x0 < 12 || x0 + w >= m.w - 12 || y0 < 8 || y0 + h >= m.h - 8) && rng.next() < farmChance) farm = true;
  drawBuilding(m, rng, x0, y0, w, h, farm ? 1 : null, props);
  return true;
}

function tryAddingTownBuildings(m, rng, xa, xb, ya, yb, tries, farmChance) {
  const props = PROPSETS[m.propset] || null;
  for (let k = 0; k < tries; k++) tryAddingTownBuilding(m, rng, xa, xb, ya, yb, farmChance, props);
}

// The original's prop sheets: each entry is [type, flags]; cells sit four to a row.
function propSheet(img, cols, list) {
  return { img, entries: list.map(([type, flags], i) => ({ type, flags, col: i % cols, row: Math.floor(i / cols) })).filter((e) => e.type !== 0) };
}
export const PROPSETS = {
  Town1: propSheet('tilesets_props_town1_png', 4, [[256, 0], [256, 0], [256, 0], [256, 0], [1024, 1], [1024, 1], [512, 0], [0, 0], [33792, 0], [32768, 512], [32768, 512], [32768, 512], [8192, 512], [16384, 33024], [65552, 512], [65568, 512]]),
};

// ---------- generators ----------
function genOutdoor(m, rng, town) {
  const tree = m.hasType('roughwall') ? 'roughwall' : 'wall';
  cellular(m, rng, tree, 'floor', town ? 0.3 : 0.44, 4, 2);
  const housey = ['Town1', 'Town2', 'Outpost', 'City'].includes(m.tilesetName);
  if (town && housey && m.hasType('wall')) tryAddingTownBuildings(m, rng, 5, m.w - 5, 4, m.h - 4, 160, 0.4);
  if (m.hasType('dirt')) {
    // dirt paths and patches
    for (let p = 0; p < 6; p++) {
      let x = rng.int(3, m.w - 4), y = rng.int(3, m.h - 4);
      for (let s = 0; s < 40; s++) {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (m.get(x + dx, y + dy) === 'floor') m.set(x + dx, y + dy, 'dirt');
        if (rng.chance(0.5)) x += rng.pick([-1, 1]);
        else y += rng.pick([-1, 1]);
        x = Math.max(2, Math.min(m.w - 4, x));
        y = Math.max(2, Math.min(m.h - 4, y));
      }
    }
    cleanThinWalls(m, 'dirt', 'floor');
  }
  if (housey && m.hasType('bush')) for (let k = 0; k < m.w * m.h * 0.02; k++) {
    const x = rng.int(2, m.w - 3), y = rng.int(2, m.h - 3);
    if (m.get(x, y) === 'floor' && count8(m, x, y, (t) => t === tree) === 0) m.set(x, y, 'bush');
  }
  cleanThinWalls(m, tree, 'floor');
}

function genDungeon(m, rng, opts = {}) {
  fill(m, 'wall');
  const rooms = [];
  const target = opts.rooms || rng.int(9, 14);
  for (let tries = 0; tries < 400 && rooms.length < target; tries++) {
    const w = rng.int(4, 9), h = rng.int(3, 7);
    const x = rng.int(2, m.w - w - 3), y = rng.int(2, m.h - h - 3);
    if (rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
    rooms.push({ x, y, w, h, c: [x + (w >> 1), y + (h >> 1)] });
  }
  for (const r of rooms) rect(m, r.x, r.y, r.w, r.h, 'floor');
  rooms.sort((a, b) => a.c[0] - b.c[0]);
  for (let k = 1; k < rooms.length; k++) carveLine(m, rooms[k - 1].c, rooms[k].c, 'floor', rng);
  for (let k = 0; k < Math.floor(rooms.length / 3); k++) carveLine(m, rng.pick(rooms).c, rng.pick(rooms).c, 'floor', rng);
  cleanThinWalls(m, 'wall', 'floor');
  if (m.hasType('doorClosed')) {
    for (const r of rooms)
      for (let x = r.x; x < r.x + r.w; x++)
        for (const y of [r.y - 1, r.y + r.h]) {
          if (m.get(x, y) === 'floor' && m.get(x - 1, y) === 'wall' && m.get(x + 1, y) === 'wall' && rng.chance(0.6)) m.set(x, y, 'doorClosed');
        }
  }
  if (m.hasType('dirt') && rng.chance(0.6)) for (const r of rooms) if (rng.chance(0.3)) rect(m, r.x + 1, r.y + 1, Math.max(2, r.w - 2), Math.max(2, r.h - 2), 'dirt');
  return rooms;
}

function genCave(m, rng) {
  cellular(m, rng, 'wall', 'floor', 0.45, 5, 1);
  keepLargest(m, 'wall');
  cleanThinWalls(m, 'wall', 'floor');
  if (m.hasType('roughwall'))
    for (let k = 0; k < m.w * m.h * 0.01; k++) {
      const x = rng.int(2, m.w - 3), y = rng.int(2, m.h - 3);
      if (m.get(x, y) === 'floor' && count8(m, x, y, (t) => t !== 'floor') === 0) m.set(x, y, 'roughwall');
    }
  if (m.hasType('dirt'))
    for (let y = 1; y < m.h - 1; y++)
      for (let x = 1; x < m.w - 1; x++) if (m.get(x, y) === 'floor' && rng.chance(0.08)) rect(m, x, y, 2, 2, 'dirt');
  cleanThinWalls(m, 'dirt', 'floor');
}

function genMaze(m, rng) {
  fill(m, 'wall');
  // cells are 2x2 floor separated by 2-thick walls
  const S = 4;
  const cw = Math.floor((m.w - 2) / S), ch = Math.floor((m.h - 2) / S);
  const cellX = (cx) => 2 + cx * S, cellY = (cy) => 2 + cy * S;
  const seen = new Uint8Array(cw * ch);
  const first = [0, (ch / 2) | 0];
  const st = [first];
  seen[first[1] * cw] = 1;
  rect(m, cellX(first[0]), cellY(first[1]), 2, 2, 'floor');
  while (st.length) {
    const [cx, cy] = st[st.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !seen[y * cw + x]);
    if (!nb.length) {
      st.pop();
      continue;
    }
    const [nx, ny] = rng.pick(nb);
    seen[ny * cw + nx] = 1;
    const x0 = Math.min(cellX(cx), cellX(nx)), y0 = Math.min(cellY(cy), cellY(ny));
    rect(m, x0, y0, Math.abs(cellX(nx) - cellX(cx)) + 2, Math.abs(cellY(ny) - cellY(cy)) + 2, 'floor');
    st.push([nx, ny]);
  }
  // a few extra openings so it is not a pure tree
  for (let k = 0; k < cw * ch * 0.15; k++) {
    const cx = rng.int(0, cw - 2), cy = rng.int(0, ch - 1);
    rect(m, cellX(cx), cellY(cy), S + 2, 2, 'floor');
  }
  // boss hall on the far side
  const hw = 10, hh = 10;
  const hx = m.w - hw - 2, hy = ((m.h - hh) / 2) | 0;
  rect(m, hx, hy, hw, hh, 'floor');
  cleanThinWalls(m, 'wall', 'floor');
  return { bossRoom: { x: hx, y: hy, w: hw, h: hh } };
}

function genArena(m, rng) {
  fill(m, m.hasType('pit') ? 'pit' : 'wall');
  const cx = m.w / 2, cy = m.h / 2;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const d = Math.hypot((x - cx) / (m.w * 0.42), (y - cy) / (m.h * 0.42));
      if (d < 1 - rng.next() * 0.06) m.set(x, y, 'floor');
    }
  keepLargest(m, m.hasType('pit') ? 'pit' : 'wall');
}

// Builds a level for one entry of the plot table.
export function generateLevel(plotRow, seed, opts = {}) {
  const rng = new Rng(seed);
  const style = STYLE_BY_GENERATOR[plotRow.Generator] || 'dungeon';
  const w = Math.max(24, plotRow.Width || 48), h = Math.max(24, plotRow.Height || 32);
  const m = new LevelMap(w, h, plotRow.Tileset);
  m.outdoors = !!plotRow.Outdoors;
  m.propset = plotRow.Propset || 'default';
  let extra = {};
  let solid = 'wall';
  if (style === 'town' || style === 'forest') {
    genOutdoor(m, rng, style === 'town');
    solid = m.hasType('roughwall') ? 'roughwall' : 'wall';
  } else if (style === 'cave' || style === 'lair') genCave(m, rng);
  else if (style === 'maze') extra = genMaze(m, rng);
  else if (style === 'arena') genArena(m, rng);
  else extra.rooms = genDungeon(m, rng);
  // keep everything reachable
  const main = keepLargest(m, solid);
  const cells = main.map((c) => [c % w, (c / w) | 0]).filter(([x, y]) => m.get(x, y) !== 'doorClosed');
  // entrance on the left-most side, exit as far as possible
  cells.sort((a, b) => a[0] - b[0]);
  let start = cells[Math.min(cells.length - 1, rng.int(0, Math.min(8, cells.length - 1)))];
  if (extra.bossRoom) start = cells[0];
  const d = bfsFrom(m, start[0], start[1]);
  let exit = start;
  for (const c of cells) if (d[m.i(c[0], c[1])] > d[m.i(exit[0], exit[1])]) exit = c;
  if (m.hasType('stairUp')) m.set(start[0], start[1], 'stairUp');
  if (!opts.noExit) m.set(exit[0], exit[1], 'stairs');
  // convert decorative doors on buildings
  for (let k = 0; k < m.type.length; k++) if (m.type[k] === 'doorDecor') m.type[k] = 'building';
  autotile(m, rng);
  // doors drawn on building walls
  if (m.hasType('doorClosed')) {
    const doorFam = familiesOf(m.ts, 'doorClosed')[0];
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++)
        if (m.get(x, y) === 'building' && m.get(x, y + 1) !== 'building' && m.get(x - 1, y) === 'building' && m.get(x + 1, y) === 'building' && rng.chance(0.12)) {
          const f = m.ts.families[doorFam];
          m.gfx[m.i(x, y)] = [f.x, f.y];
        }
  }
  m.start = start;
  m.exit = opts.noExit ? null : exit;
  m.distFromStart = d;
  m.floorCells = cells.filter((c) => m.passable(c[0], c[1]) && m.get(c[0], c[1]) !== 'stairs' && m.get(c[0], c[1]) !== 'stairUp');
  m.bossRoom = extra.bossRoom || null;
  m.rooms = extra.rooms || null;
  m.style = style;
  m.rng = rng;
  return m;
}

export function openDoorGfx(m, x, y) {
  const fams = familiesOf(m.ts, 'doorOpen');
  if (!fams.length) return null;
  // the open door that matches this closed door's family
  const k = m.i(x, y);
  const closed = familiesOf(m.ts, 'doorClosed');
  const idx = Math.max(0, closed.indexOf(m.fam[k]));
  const fi = fams[idx % fams.length];
  const f = m.ts.families[fi];
  m.fam[k] = fi;
  const spec = m.spec && m.spec[k];
  for (const [s, dx, dy] of f.s) if (!spec || s === spec) return [f.x + dx, f.y + dy];
  return [f.x + f.s[0][1], f.y + f.s[0][2]];
}
