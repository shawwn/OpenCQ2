// Small seeded PRNG so levels can be regenerated from a save.
export class Rng {
  constructor(seed = Date.now() >>> 0) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(a, b) {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  chance(p) {
    return this.next() < p;
  }
  weighted(list, w = (x) => x.weight) {
    let total = 0;
    for (const x of list) total += Math.max(0, w(x));
    if (total <= 0) return null;
    let r = this.next() * total;
    for (const x of list) {
      r -= Math.max(0, w(x));
      if (r < 0) return x;
    }
    return list[list.length - 1];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

// Global gameplay RNG (not seeded per level).
export const R = new Rng((Math.random() * 2 ** 32) >>> 0);
