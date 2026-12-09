// Field of view, as the original computes it (CqLevel.updateFieldOfView and
// updateFieldOfViewAtRange): rings of tiles around the viewer are walked in
// angle order, and opaque tiles narrow the arc that the next ring may see.
// Each tile gets a visibility amount that later shades it.

const REACH = 24; // the original's table reaches 11; a larger one gives the same values
const SIDE = 2 * REACH + 1;
const ANGLES = new Float64Array(SIDE * SIDE * 3);
(function buildAngles() {
  const c = REACH;
  let k = 0;
  for (let row = 0; row < SIDE; row++)
    for (let col = 0; col < SIDE; col++) {
      let a = 0, b = 0;
      const d = Math.sqrt((col - c) ** 2 + (row - c) ** 2);
      if (col < c) {
        if (row < c) {
          a = Math.atan2(col + 0.5 - c, row - 0.5 - c);
          b = Math.atan2(col - 0.5 - c, row + 0.5 - c);
        } else if (row > c) {
          a = Math.atan2(col - 0.5 - c, row - 0.5 - c);
          b = Math.atan2(col + 0.5 - c, row + 0.5 - c);
        } else {
          a = Math.atan2(col + 0.5 - c, row - 0.5 - c);
          b = Math.atan2(col + 0.5 - c, row + 0.5 - c);
        }
      } else if (col > c) {
        if (row < c) {
          a = Math.atan2(col + 0.5 - c, row + 0.5 - c);
          b = Math.atan2(col - 0.5 - c, row - 0.5 - c);
        } else if (row > c) {
          a = Math.atan2(col - 0.5 - c, row + 0.5 - c);
          b = Math.atan2(col + 0.5 - c, row - 0.5 - c);
        } else {
          a = Math.atan2(col - 0.5 - c, row + 0.5 - c);
          b = Math.atan2(col - 0.5 - c, row - 0.5 - c);
        }
      } else if (row < c) {
        a = Math.atan2(col + 0.5 - c, row + 0.5 - c);
        b = Math.atan2(col - 0.5 - c, row + 0.5 - c) + 2 * Math.PI;
      } else {
        a = Math.atan2(col - 0.5 - c, row - 0.5 - c);
        b = Math.atan2(col + 0.5 - c, row - 0.5 - c);
      }
      ANGLES[k++] = a;
      ANGLES[k++] = b;
      ANGLES[k++] = d;
    }
})();

// view(x, y) returns 2 for a tile that blocks sight, 1 for one that partly
// blocks it, 0 for clear (out of bounds must return 2).
// see(x, y, amount) marks a tile in sight; amounts add up, capped at 1.
export function computeFov(ox, oy, radius, view, see) {
  see(ox, oy, 1);
  atRange(ox, oy, 1, radius, -Math.PI, Math.PI, view, see);
}

function atRange(ox, oy, range, radius, from, to, view, see) {
  if (range > radius || range > REACH) return;
  let x = ox, y = oy - range, dx = -1, dy = 0;
  let first = true, wasBlocked = true, start = from;
  if (from > 0.5 * Math.PI) {
    x = ox + range; y = oy + 1; dx = 0; dy = -1; first = false;
  } else if (from > 0) {
    x = ox - 1; y = oy + range; dx = 1; dy = 0; first = false;
  } else if (from > -0.5 * Math.PI) {
    x = ox - range; y = oy - 1; dx = 0; dy = 1; first = false;
  }
  for (;;) {
    const rx = x - ox, ry = y - oy;
    const k = ((ry + REACH) * SIDE + (rx + REACH)) * 3;
    let lo = ANGLES[k], hi = ANGLES[k + 1];
    const dist = ANGLES[k + 2];
    if (first && rx === 0 && ry < 0) {
      lo -= 2 * Math.PI;
      hi -= 2 * Math.PI;
    }
    if (hi > from && lo < to) {
      const part = (Math.min(hi, to) - Math.max(lo, from)) / (hi - lo);
      const v = view(x, y);
      if (v === 2) {
        if (dist < radius + 0.2) see(x, y, 0.5 + part);
        if (!wasBlocked) atRange(ox, oy, range + 1, radius, start, lo, view, see);
        wasBlocked = true;
        start = hi;
      } else if (v === 1) {
        if (dist < radius + 0.2) see(x, y, 0.3 + 0.7 * part);
        const a = lo + 0.3 * (hi - lo), b = lo + 0.7 * (hi - lo);
        if (!wasBlocked) atRange(ox, oy, range + 1, radius, start, a, view, see);
        wasBlocked = false;
        start = b;
      } else {
        if (dist < radius + 0.2) see(x, y, 0.3 + 0.7 * part);
        wasBlocked = false;
      }
    }
    if (hi > to) break;
    x += dx;
    y += dy;
    if (Math.abs(x - ox) === Math.abs(y - oy)) {
      const t = dx;
      dx = dy;
      dy = -t;
    }
    first = false;
  }
  if (!wasBlocked) atRange(ox, oy, range + 1, radius, start, to, view, see);
}

// The original's tile brightness (0..255): remembered tiles sit at 64, tiles in
// sight brighten with how much of them is seen and fade toward the edge of sight.
export function tileBrightness(amount, dist, radius) {
  const c = Math.trunc(64 + (255 - 64) * (0.1 + 0.9 * amount));
  const f = Math.sqrt(Math.max(0, (radius - dist) / radius));
  return Math.round(64 + (c - 64) * f);
}
