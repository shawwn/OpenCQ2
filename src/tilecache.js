// The map's tiles composited as the original's FlxCqTilemap.renderTileToBuffer:
// each 16px cell is built from its own tile art and its eight neighbours'
// (each 32px piece of art overlaps half a cell all round), plus their props,
// using the depth image that sits beside every tile in the sheet. A pixel is
// drawn only where its depth is at least the depth already there
// (DepthTestShader), and the depth kept is the larger of the two
// (DepthWriteShader). That is what makes neighbouring blobs of snow, grass or
// rock merge into one surface instead of showing every tile's fringe.
// Decorations are drawn last, against the cell's own tile depth, unwritten.

const CELL = 16;
// own tile first, then the neighbours in the original's order (row, column)
const ORDER = [[0, 0], [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

function pixelsOf(img) {
  if (!img) return null;
  if (img.__px) return img.__px;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  img.__px = { w: c.width, h: c.height, d: d.data };
  return img.__px;
}

export class TileCache {
  constructor() {
    this.map = null;
  }

  // the whole level's tiles, rebuilt when the map or its sheets change
  ensure(m, tiles, props, decos) {
    if (this.map !== m || this.tiles !== tiles || this.props !== props || !this.canvas) {
      this.map = m;
      this.tiles = tiles;
      this.props = props;
      this.decos = decos;
      this.tp = pixelsOf(tiles);
      this.pp = pixelsOf(props);
      this.dp = pixelsOf(decos);
      const W = m.w * CELL, H = m.h * CELL;
      this.canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
      this.ctx = this.canvas.getContext('2d');
      this.img = this.ctx.createImageData(W, H);
      this.depth = new Uint8Array(W * H);
      this.sig = new Array(m.w * m.h).fill(null);
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) this.sig[m.i(x, y)] = this.sigOf(m, m.i(x, y));
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) this.renderCell(x, y);
      this.ctx.putImageData(this.img, 0, 0);
      return;
    }
    // a tile that changed (a door opened, ground burnt) redraws itself and its neighbours
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const i = m.i(x, y);
        const s = this.sigOf(m, i);
        if (s === this.sig[i]) continue;
        this.sig[i] = s;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
            this.renderCell(nx, ny);
            x0 = Math.min(x0, nx); y0 = Math.min(y0, ny); x1 = Math.max(x1, nx); y1 = Math.max(y1, ny);
          }
      }
    if (x1 >= 0) this.ctx.putImageData(this.img, 0, 0, x0 * CELL, y0 * CELL, (x1 - x0 + 1) * CELL, (y1 - y0 + 1) * CELL);
  }

  sigOf(m, i) {
    const g = m.gfx[i], u = m.under && m.under[i], p = m.prop && m.prop[i], d = m.deco ? m.deco[i] : -1;
    return (g ? g[0] + ',' + g[1] : '-') + '|' + (u ? u[0] + ',' + u[1] : '-') + '|' + (p ? p[0] + ',' + p[1] : '-') + '|' + d;
  }

  renderCell(cx, cy) {
    const m = this.map;
    const W = m.w * CELL;
    const out = this.img.data;
    const col = new Float32Array(CELL * CELL * 4);
    const dep = new Uint8Array(CELL * CELL);
    // the ground under the cell, where nothing else covers it
    const i0 = m.i(cx, cy);
    const u = m.under && m.under[i0];
    const tp = this.tp;
    for (let py = 0; py < CELL; py++)
      for (let px = 0; px < CELL; px++) {
        const o = (py * CELL + px) * 4;
        if (u && tp) {
          const so = ((u[1] * 32 + 8 + py) * tp.w + u[0] * 64 + 8 + px) * 4;
          col[o] = tp.d[so]; col[o + 1] = tp.d[so + 1]; col[o + 2] = tp.d[so + 2]; col[o + 3] = 255;
        } else {
          col[o] = col[o + 1] = col[o + 2] = 0; col[o + 3] = 255;
        }
      }
    const draw = (sheet, ax, ay, ox, oy, depthAx, depthAy, write) => {
      // ox, oy: where the 32px art's corner sits relative to this cell
      for (let py = 0; py < CELL; py++) {
        const sy = py - oy;
        if (sy < 0 || sy >= 32) continue;
        for (let px = 0; px < CELL; px++) {
          const sx = px - ox;
          if (sx < 0 || sx >= 32) continue;
          const so = ((ay + sy) * sheet.w + ax + sx) * 4;
          const a = sheet.d[so + 3];
          if (!a) continue;
          const dsheet = depthAx === ax + 32 ? sheet : this.tp;
          const dso = ((depthAy + sy) * dsheet.w + depthAx + sx) * 4;
          const d = Math.min(255, dsheet.d[dso] + 2);
          const k = py * CELL + px;
          if (d >= dep[k]) {
            const f = a / 255, o = k * 4;
            col[o] = sheet.d[so] * f + col[o] * (1 - f);
            col[o + 1] = sheet.d[so + 1] * f + col[o + 1] * (1 - f);
            col[o + 2] = sheet.d[so + 2] * f + col[o + 2] * (1 - f);
          }
          if (write && a >= 3 && d > dep[k]) dep[k] = d;
        }
      }
    };
    for (const [dr, dc] of ORDER) {
      const nx = cx + dc, ny = cy + dr;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const i = m.i(nx, ny);
      const ox = dc * CELL - CELL / 2, oy = dr * CELL - CELL / 2;
      const g = m.gfx[i];
      if (g && tp) draw(tp, g[0] * 64, g[1] * 32, ox, oy, g[0] * 64 + 32, g[1] * 32, true);
      const p = m.prop && m.prop[i];
      if (p && this.pp) draw(this.pp, p[0] * 64, p[1] * 32, ox, oy, p[0] * 64 + 32, p[1] * 32, true);
    }
    // the cell's decoration, kept to where its own tile is on top
    const dcx = m.deco ? m.deco[i0] : -1;
    const g0 = m.gfx[i0];
    if (dcx >= 0 && g0 && this.dp && tp) draw(this.dp, (dcx % 22) * 32, Math.floor(dcx / 22) * 32, -CELL / 2, -CELL / 2, g0[0] * 64 + 32, g0[1] * 32, false);
    for (let py = 0; py < CELL; py++)
      for (let px = 0; px < CELL; px++) {
        const o = (py * CELL + px) * 4;
        const t = ((cy * CELL + py) * W + cx * CELL + px) * 4;
        out[t] = col[o]; out[t + 1] = col[o + 1]; out[t + 2] = col[o + 2]; out[t + 3] = 255;
        this.depth[t >> 2] = dep[py * CELL + px];
      }
  }
}

// CharDepthTestShader: a character's pixel shows only where the scenery's depth
// there is no more than 0.75 at the top of the sprite, falling by 1/32 every
// two rows to 0.25, so tall scenery covers whoever stands behind it while
// flat ground never does. off is the row the sprite's own 16px body starts.
export function charMask(cache, data, w, h, artX, artY, off) {
  const m = cache.map;
  if (!m || !cache.depth) return;
  const W = m.w * CELL, H = m.h * CELL;
  for (let sy = 0; sy < h; sy++) {
    const t = 0.75 - Math.min(0.5, Math.max(0, Math.floor((sy - off) / 2) / 16));
    const lim = t * 255;
    const ay = Math.round(artY + sy);
    for (let sx = 0; sx < w; sx++) {
      const o = (sy * w + sx) * 4;
      if (!data[o + 3]) continue;
      const ax = Math.round(artX + sx);
      const d = ax >= 0 && ay >= 0 && ax < W && ay < H ? cache.depth[ay * W + ax] : 0;
      if (d > lim) data[o + 3] = 0;
    }
  }
}
