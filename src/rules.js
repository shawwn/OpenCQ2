// Core rule formulas: hit and crit chances, speed, spell resistance, XP curve.

const HIT_TABLE = [18.8, 21.6, 24.9, 28.6, 32.9, 37.8, 43.5, 49, 54.8, 60.1, 65.6, 71.1, 76.8, 82.6, 88.7, 94.7, 100];
const CRIT_TABLE = [0, 0, 0, 0, 0, 0, 0, 2, 5, 10, 16, 23, 31, 40, 50];
const RESIST_TABLE = [0, 20, 35, 50, 60, 65, 70];

export function hitChance(atk, def) {
  const d = Math.max(-7, Math.min(9, Math.trunc(atk - def)));
  return HIT_TABLE[d + 7];
}

export function critChance(atk, def) {
  const d = Math.max(-7, Math.min(7, Math.trunc(atk - def)));
  return CRIT_TABLE[d + 7];
}

export function resistChance(res) {
  if (res < 0) return -10;
  return res < RESIST_TABLE.length ? RESIST_TABLE[res] : 75;
}

export function effectiveSpeed(spd) {
  if (spd <= 25) return 10 * Math.pow(1.07, spd - 10);
  return 100 - 10 * Math.pow(1.02675, 100 - spd);
}

// Sum of n uniform draws: gives a gentle bell curve between lo and hi.
export function biasedRange(lo, hi, n, rnd) {
  const span = hi - lo;
  const per = Math.floor(span / n);
  const extra = span - per * n;
  let total = 0;
  for (let k = 0; k < n - extra; k++) total += Math.floor(rnd() * (per + 1));
  for (let k = 0; k < extra; k++) total += Math.floor(rnd() * (per + 2));
  return total + lo;
}

export function xpForLevel(level) {
  if (level <= 1) return 0;
  return 100 * Math.pow(2, 0.5 * (level - 1) + 1) - 200;
}

export function xpForNext(level) {
  return 100 * Math.pow(2, 0.5 * level + 1) - 200;
}

export function statFactor(v) {
  return 10 * Math.pow(1.15, v - 10);
}

export const DIFFICULTY = [
  // (named as the original's ChapterSelectDifficulty: Normal, Hard, Suicide)
  { name: 'Normal', xp: 1, itemDur: 1, protect: true, spellDur: 1.4, orbAge: 0.7, orbLarge: 0.07, aiLevel: 0, enemyResist: 0 },
  { name: 'Hard', xp: 1, itemDur: 1, protect: true, spellDur: 1.2, orbAge: 1, orbLarge: 0.07, aiLevel: 1, enemyResist: 0 },
  { name: 'Suicide', xp: 1, itemDur: 0.75, protect: false, spellDur: 1, orbAge: 1, orbLarge: 0.07, aiLevel: 2, enemyResist: 10 },
];
// The endless tower's own scheme (CqDifficultyScheme with isTower): Easy's
// player stats, 40% XP, no instakill protection, pricier shops, rarer
// legendaries, and monster wits that rise every twenty floors.
export const TOWER_DIFFICULTY = { name: 'Tower', tower: true, xp: 0.4, itemDur: 1, protect: false, spellDur: 1.2, orbAge: 1, orbLarge: 0.03, aiLevel: 0, enemyResist: 0, priceScale: 1.2, firstLegendary: 0.33 * 0.08, secondLegendary: 0.1 * 0.08 };

export const EQUIP_SLOTS = ['WEAPON', 'ARMOR', 'HAT', 'GLOVES', 'SHOES', 'JEWELRY'];
export const SPELL_SLOTS = 5;
export const BELT_SLOTS = 6;
