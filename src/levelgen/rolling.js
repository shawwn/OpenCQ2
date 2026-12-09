// Rolling-particle terrain, as the original's RollingParticle helper.
//
// Particles are dropped near the middle of the map (the sum of two uniform
// picks per axis) and each takes `steps` steps. At every step the particle
// raises the height where it stands by one, then rolls to a neighbour that is
// no higher, preferring none of them, but staying away from the map edges.
// The finished heightmap is turned into tiles: a tile in a hollow (three or
// more higher neighbours) becomes `low` with chance `pLow`, one in a groove
// (two or more) becomes `mid` with chance `pMid`, and otherwise a tile above
// `threshold` becomes `high` and the rest `low`. With `only`, other tile types
// are left alone.
export function rollingParticles(g, count, steps, threshold, pLow, pMid, low, mid, high, only = null) {
  const R = g.R;
  const w = g.w, h = g.h;
  const height = new Array(w * h).fill(0);
  for (let n = 0; n < count; n++) {
    let x = Math.floor(0.5 * (R.float() + R.float()) * w);
    let y = Math.floor(0.5 * (R.float() + R.float()) * h);
    for (let s = 0; s < steps; s++) {
      const k = y * w + x;
      const here = ++height[k];
      // a neighbour can be taken when it is no higher, and less often the
      // nearer the particle is to that edge
      let left = x > 0 && height[k - 1] <= here;
      let right = x < w - 1 && height[k + 1] <= here;
      let up = y > 0 && height[k - w] <= here;
      let down = y < h - 1 && height[k + w] <= here;
      left = left && 4 * R.float() < x;
      right = right && 4 * R.float() < w - 1 - x;
      up = up && 4 * R.float() < y;
      down = down && 4 * R.float() < h - 1 - y;
      // each open way in turn, with an even share of what is left
      let ways = left + right + up + down;
      if (left) {
        if (R.float() < 1 / ways) {
          x--;
          continue;
        }
        ways--;
      }
      if (right) {
        if (R.float() < 1 / ways) {
          x++;
          continue;
        }
        ways--;
      }
      if (up) {
        if (R.float() < 1 / ways) {
          y--;
          continue;
        }
        ways--;
      }
      if (down && R.float() < 1 / ways) y++;
    }
  }
  // Like the original, neighbours are read straight from the flat array, so a
  // tile on the left or right edge compares with the far end of the row next
  // to it, and reads past the top or bottom count as not higher.
  const at = (k) => (k >= 0 && k < height.length ? height[k] : -Infinity);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (only != null && g.type(x, y) !== only) continue;
      const k = y * w + x;
      const v = height[k];
      const higher = (at(k + w) > v) + (at(k - w) > v) + (at(k - 1) > v) + (at(k + 1) > v);
      if (higher >= 3 && R.float() < pLow) g.set(x, y, low);
      else if (higher >= 2 && R.float() < pMid) g.set(x, y, mid);
      else g.set(x, y, v > threshold ? high : low);
    }
}
