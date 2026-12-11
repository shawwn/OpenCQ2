import { R as GameR } from './rng.js';
import { towerPack } from './tower.js';

// Monsters, chests and spells for a level, as the original's CqLevel
// population (populateMobsPhase1..3 and populateLoot), for levels made by the
// ported level scripts. Story mode: enemy tier 0, reference level = level.

const BOSSES = new Set(['C1Boss', 'DragonBoss', 'FinalBoss']);

export function installPopulate(Game) {
  const P = Game.prototype;

  // No actor or loot there, and at least `minDist` steps (Manhattan) from the
  // start.
  P.validMobPos = function (x, y, minDist = 5) {
    const s = this.map.start;
    return !this.actorAt(x, y) && !this.lootAt(x, y) && Math.abs(s[0] - x) + Math.abs(s[1] - y) >= minDist;
  };

  // A uniformly random tile of the whole map passing `ok` (as MapUtil).
  P.randomTileWhere = function (rng, ok) {
    const m = this.map;
    for (;;) {
      const k = Math.floor(rng.next() * (m.w * m.h - 1 + 0.99999)); // intRanged
      const x = k % m.w, y = Math.floor(k / m.w);
      if (ok(x, y)) return [x, y];
    }
  };

  // A random tile passing `ok` within `r` of (cx, cy) (reservoir pick).
  P.randomTileNear = function (rng, cx, cy, r, ok) {
    const m = this.map;
    const x0 = Math.ceil(Math.max(1, cx - r)), x1 = Math.floor(Math.min(m.w - 2, cx + r));
    const y0 = Math.ceil(Math.max(1, cy - r)), y1 = Math.floor(Math.min(m.h - 2, cy + r));
    let n = 0, pick = null;
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        if (ok(x, y) && rng.next() < 1 / ++n) pick = [x, y];
    return pick;
  };

  // A pack definition of this id, weighted (as getRandomMobPackOfType).
  P.packOfType = function (rng, id) {
    let pick = null, total = 0;
    for (const v of this.db.mobpacks.get(id) || []) {
      total += v.Weight;
      if (rng.next() * total <= v.Weight) pick = v;
    }
    return pick;
  };

  // CqMob.promoteToBoss: tougher from tier 1, a tier higher, a third the XP.
  P.promoteToBoss = function (m) {
    m.isBoss = true;
    if ((m.tier || 0) >= 1) m.hp = m.maxHp = Math.round(m.maxHp * (1 + 0.25 * m.tier));
    m.tier = (m.tier || 0) + 1;
    m.xpValue = Math.ceil(m.xpValue / 3);
  };

  // A pack for this level from the plot packs, weighted (the tower: its own
  // pack, or one from towerpacks.txt).
  P.packForLevel = function (rng, level) {
    if (this.isTower) {
      if (this.plotRow.PackOverride) return this.packOfType(rng, this.plotRow.PackOverride);
      return towerPack(this, rng, Math.max(1, level));
    }
    const rows = this.plotRows;
    level = Math.max(1, Math.min(rows.length, level));
    let id = '', total = 0;
    for (const pp of this.db.plotpacks.get(this.chapter + ':' + level) || []) {
      total += pp.Weight;
      if (rng.next() * total <= pp.Weight) id = pp.PackID;
    }
    return this.packOfType(rng, id);
  };

  // Up to `max` of a pack's monsters, each on a random walkable spot within 3
  // steps of `at` that is valid (5 or more from the start unless `nearStart`).
  // Returns how many were placed.
  P.addPack = function (rng, pack, max, packId, at, nearStart = false) {
    if (!pack) return 0;
    const m = this.map;
    let block = nearStart ? 0 : 5;
    // deep in the tower packs may start a little closer to you
    const idx = this.levelNumber();
    if (idx > 20) block -= Math.min(2, (idx - 1) / 30);
    block = Math.round(block);
    const ok = (x, y) => Math.abs(at[0] - x) + Math.abs(at[1] - y) <= 3 && m.standable(x, y) && this.validMobPos(x, y, block);
    let n = 0;
    for (let k = 1; k < 6; k++) {
      let id = pack['MobID' + k];
      if (!id) continue;
      let boss = false;
      if (id[0] === '!') {
        id = id.slice(1);
        boss = true;
      }
      const pos = this.randomTileNear(rng, at[0], at[1], 3, ok);
      if (!pos) break;
      const mob = this.spawnMob(id, pos[0], pos[1], rng);
      if (!mob) continue;
      mob.packId = packId;
      if (boss) {
        this.promoteToBoss(mob);
        mob.dropItem = 'KEY_TOWER';
      }
      if (BOSSES.has(mob.mobId)) {
        mob.isBoss = true;
        mob.isFinal = true;
        this.boss = mob;
      }
      if (++n >= max) break;
    }
    return n;
  };

  // Ghost Run's alarm (the original's addAlarmMobs): two monsters from a pack a
  // little above this level, more so the more you have killed, placed 10 to 17
  // tiles from you, hunting toward the monster that called them.
  P.addAlarmMobs = function (caller) {
    const m = this.map, p = this.player, R = GameR;
    let level = this.plotRow.Level;
    for (let c = 0.4 + 0.2 * (this.kills - (this.killsAtAreaStart || 0)) + 0.05 * this.kills; c > 0; c -= 1) if (R.next() < c) level++;
    let packId = 0;
    for (const o of this.mobs) if (o.packId != null && o.packId >= packId) packId = o.packId + 1;
    const before = new Set(this.mobs);
    let left = 2;
    for (let guard = 0; left > 0 && guard < 50; guard++) {
      const pack = this.packForLevel(R, level);
      let at = null;
      for (let t = 0; t < 5000; t++) {
        const c = this.randomTileWhere(R, (x, y) => m.standable(x, y));
        const d = Math.hypot(c[0] - p.x, c[1] - p.y);
        if (this.validMobPos(c[0], c[1]) && d >= 10 && d <= 17) {
          at = c;
          break;
        }
      }
      if (!at) break;
      left -= this.addPack(R, pack, left, packId, at, false);
    }
    for (const o of this.mobs) if (!before.has(o) && o.packId === packId) this.huntTo(o, caller.x, caller.y, p, false);
  };

  // A spot for a pack: weighted pick among tiles whose weight is at least
  // `min`, then tiles within `r` lose weight so packs spread out.
  P.choosePackLocation = function (rng, weights, min, r) {
    const m = this.map;
    let count = 0, at = [0, 0];
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const k = y * m.w + x;
        if (weights[k] >= min) count++;
        if (rng.next() * count < weights[k]) at = [x, y];
      }
    if (count === 0) {
      do at = this.randomTileWhere(rng, (x, y) => m.standable(x, y));
      while (!this.validMobPos(at[0], at[1]));
    }
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const k = y * m.w + x;
        if (Math.abs(x - at[0]) < r && Math.abs(y - at[1]) < r && weights[k] >= min) weights[k] = min - 1;
      }
    return at;
  };

  // A generator spawn: gold, a pack (a "SpecialPack" uses up one of the
  // level's special packs), or an item; the pack's first monster carries the
  // spawn's drop item.
  P.addGeneratorSpawn = function (rng, sp, packId, row) {
    if (sp.spawn === 'GOLD') {
      this.loot.push({ x: sp.x, y: sp.y, kind: 'gold', amount: this.goldDrop() });
      return;
    }
    let id = sp.spawn;
    if (id === 'SpecialPack') {
      this.specialPacksLeft--;
      id = row.SpecialPack1ID;
    }
    const pack = this.packOfType(rng, id);
    if (pack) {
      const before = this.mobs.length;
      const n = this.addPack(rng, pack, 100, packId, [sp.x, sp.y], false);
      if (n > 0 && sp.dropItem) this.mobs[this.mobs.length - n].dropItem = sp.dropItem;
      if (this.mobs.length === before && sp.dropItem) {
        // nowhere to stand: leave the item where the monster would have been
        const it = this.makeItem(sp.dropItem);
        if (it) this.loot.push({ x: sp.x, y: sp.y, kind: 'item', item: it });
      }
      return;
    }
    const it = this.makeItem(id);
    if (it) this.loot.push({ x: sp.x, y: sp.y, kind: 'item', item: it });
  };

  P.populateOriginal = function (row, rng) {
    const m = this.map;
    const s = m.start;
    // phase 1: the generator's spawns (last first), a merchant, special packs
    this.specialPacksLeft = row.SpecialPack1Count || 0;
    const spawns = (m.spawns || []).slice();
    let k = 0;
    while (spawns.length) this.addGeneratorSpawn(rng, spawns.pop(), k++, row);
    this.shopChance += row.ShopPercentage || 0;
    if (rng.next() * 100 < this.shopChance) {
      this.shopChance -= 100;
      let at;
      do at = this.randomTileWhere(rng, (x, y) => m.standable(x, y));
      while (!this.validMobPos(at[0], at[1]));
      const mer = this.spawnMob('Merchant', at[0], at[1], rng, false, row.Tier || 0);
      if (mer) {
        this.initMerchant(mer);
        mer.stock = this.makeStock();
      }
    }
    let packId = 50;
    // no packs right by the start (a wider berth when it's near an edge)
    let clear = 8;
    if (s[0] < 4 || s[0] >= m.w - 4 || s[1] < 4 || s[1] >= m.w - 4) clear += 4;
    // deep tower floors let packs start a little nearer
    if (this.levelNumber() > 20) clear -= Math.floor(Math.min(4, (this.levelNumber() - 1) / 20));
    const weights = new Int8Array(m.w * m.h);
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++)
        if (m.standable(x, y) && !(m.noPack && m.noPack[y * m.w + x])) weights[y * m.w + x] = Math.abs(x - s[0]) + Math.abs(y - s[1]) < clear ? 0 : 2;
    for (let n = 0; n < this.specialPacksLeft; n++) {
      const pack = this.packOfType(rng, row.SpecialPack1ID);
      const at = this.choosePackLocation(rng, weights, 2, 8.5);
      this.addPack(rng, pack, 100, packId++, at, false);
    }
    const afterPhase1 = this.mobs.length;
    // phase 2: random packs for this level until the enemy count is met
    let made = 0;
    // Ghost Run: half as many
    const enemies = this.player && this.player.buff('ghost_run') > 0 ? Math.ceil(0.5 * (row.EnemyCount || 0)) : row.EnemyCount || 0;
    for (let guard = 0; made < enemies && guard < 500; guard++) {
      const pack = this.packForLevel(rng, row.Level);
      const at = this.choosePackLocation(rng, weights, 1, 2.5);
      made += this.addPack(rng, pack, enemies - made, packId++, at, false);
    }
    // phase 3: loot carriers among the random packs
    let carry = Math.max(0, (row.LootCount || 0) - (row.ChestCount || 0));
    let left = this.mobs.length - afterPhase1;
    for (let i = afterPhase1; i < this.mobs.length; i++) {
      if (rng.next() < carry / left) {
        this.mobs[i].dropsLoot = true;
        carry--;
      }
      left--;
    }
    // chests on room tiles, spread out; any that don't fit become carriers
    const chests = row.ChestCount || 0;
    let placed = 0;
    // the Tower's squire chest: a challenge rank brings one on the first
    // floor, and a rank-in-100 chance on every later one; it does not count
    const rank = this.isTower ? (this.meta ? this.meta.highestRank : this.challengeRank || 0) : 0;
    let squire = rank >= 1 && (this.levelNumber() === 1 || Math.floor(rng.next() * 100) < rank);
    if (chests > 0) {
      const room = (x, y) => m.roomFlag && m.roomFlag[y * m.w + x] === 1 && m.standable(x, y);
      if (m.roomTiles && m.roomTiles.length) {
        let fails = 0, spacing = 5;
        do {
          fails++;
          const at = this.randomTileWhere(rng, room);
          if (fails > 15) spacing = 4;
          if (fails > 40) spacing = 2;
          const near = this.loot.filter((l) => Math.hypot(l.x - at[0], l.y - at[1]) < spacing).length;
          // (ours) never under a monster: the original's addChests doesn't
          // check, so a chest could start out beneath one
          if (near === 0 && (at[0] !== s[0] || at[1] !== s[1]) && !this.actorAt(at[0], at[1])) {
            if (squire) {
              this.loot.push({ x: at[0], y: at[1], kind: 'chest', sprite: 'chest_squire' });
              squire = false;
            } else {
              const sprite = this.rollLegendaryChest() ? 'chest_legendary' : 'chest_' + Math.min(6, Math.max(1, row.ChestType || 1));
              this.loot.push({ x: at[0], y: at[1], kind: 'chest', sprite });
              placed++;
            }
            fails = 0;
          }
        } while (placed < chests && fails < 100);
      }
      let extra = chests - placed;
      const can = this.mobs.filter((mb) => mb.faction !== 'player' && !mb.dropsLoot && mb.behaviour !== 'Civilian');
      let n = can.length;
      for (const mb of can) {
        if (rng.next() < extra / n) {
          mb.dropsLoot = true;
          extra--;
        }
        n--;
      }
    }
    // spells on open walkable tiles (not stairs, not the start, no loot)
    for (let n = 0; n < (row.SpellCount || 0); n++) {
      let at;
      do at = this.randomTileWhere(rng, (x, y) => m.passable(x, y) && !m.opaque(x, y) && m.get(x, y) !== 'stairs');
      while (this.lootAt(at[0], at[1]) || (at[0] === s[0] && at[1] === s[1]));
      const sp = this.randomSpellItem();
      if (sp) this.loot.push({ x: at[0], y: at[1], kind: 'item', item: sp });
    }
  };
}
