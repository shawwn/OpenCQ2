// Loot generation, following the original game's rules: what drops, at which
// item level, how items get enchanted and plus points, legendaries, merchants.
import { R } from './rng.js';

// Stats whose bonus is shown and scaled as a percentage.
export const PERCENT_STATS = new Set([
  'poisonStrike', 'lifeBoost', 'xp', 'healthRecovery', 'reduceDamage', 'shadowFaster', 'sneak_damage', 'criticalHit',
  'judgementPower', 'orb_drop', 'dodge_reflex', 'effect_duration', 'timeslip', 'polyStrike', 'lifeLeech', 'bleedStrike',
  'autocharm', 'freecast', 'frenzyResist', 'discount',
]);
// Stats that are on/off flags or hidden, which never take plus points.
export const FLAG_STATS = new Set([
  'invisible', 'invincible', 'spellReflect', 'sleep', 'charm', 'fear', 'paralysis', 'blind', 'polymorph', 'poison', 'fire',
  'bleed', 'freeze_time', 'kills_upgrade', 'antivenom', 'flight', 'calm_enemy', 'detectDanger', 'frenzyResistFlag', 'enslave',
  'permanentAlly', 'pickpocket', 'flurry', 'flurry_effect', 'dogLink', 'righteous', 'consecrate', 'unconsecrate',
  'uppercut_knockback', 'fatality', 'daze', 'taunt', 'sweep_marker', 'jobSatisfactionActive', 'magicBurn', 'sneakWeapon',
  'heavyWeapon', 'darkRosary', 'vampiric', 'blockAutoHealing', 'shatterRosary', 'autoCharge', 'preventBlock', 'carapace',
  'magic_cloak', 'windrunning', 'block_sparks', 'wrathsong', 'charm_protect', 'metabolic',
]);
const WEAPON_CLASS_FLAGS = new Set(['sneakWeapon', 'heavyWeapon']);

export const isPercentStat = (s) => PERCENT_STATS.has(s);
export const isFlagStat = (s) => FLAG_STATS.has(s);

// Stats an enchantment favours, per equipment slot.
const SLOT_STATS = {
  SHOES: ['speed', 'stealth', 'defense'],
  ARMOR: ['defense', 'speed', 'spellResist'],
  JEWELRY: ['intelligence', 'faith', 'spellResist'],
  HAT: ['life', 'defense', 'intelligence'],
  GLOVES: ['attack', 'faith', 'spellResist'],
  WEAPON: ['damage', 'speed', 'attack'],
};
const MAGIC_POOL = ['attack', 'defense', 'life', 'intelligence', 'faith', 'speed', 'spellResist'];

const rand = () => R.next();
const randRange = (a, b) => a + rand() * (b - a);
const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));

export function installLoot(Game) {
  const P = Game.prototype;

  P.resetLootState = function () {
    this.recentItems = [];
    this.legendariesDropped = 0;
    this.legendaryMask = 0;
    this.spellPool = null;
  };

  // ---------- item construction ----------
  P.makeItem = function (id) {
    const db = this.db;
    const it = db.itemsById.get(id);
    if (it) {
      const item = {
        kind: 'equip', id, baseName: db.str(id, id), sprite: it.Sprite, slot: it.Slot,
        dmin: it.DamageMin, dmax: it.DamageMax, buffs: {}, minLevel: it.LevelMin,
        mainBuff: 0, magicBuff: 0, magicBuffStat: null, enchantmentCount: 0, legendary: false,
      };
      for (const [b, v] of [[it.Buff1, it.Buff1Val], [it.Buff2, it.Buff2Val], [it.Buff3, it.Buff3Val]]) {
        if (!b) continue;
        if (b === 'damageMin') item.dmin = v;
        else if (b === 'damageMax') item.dmax = v;
        else item.buffs[b] = (item.buffs[b] || 0) + v;
      }
      if (it.WeaponClass === 1) item.buffs.sneakWeapon = 1;
      if (it.WeaponClass === 2) item.buffs.heavyWeapon = 1;
      this.nameItem(item);
      return item;
    }
    const po = db.potionsById.get(id);
    if (po) return { kind: 'potion', id, name: db.str(id, id), sprite: po.Sprite, row: po, count: 1, stackMax: 2 };
    const sp = this.makeSpell(id);
    if (sp) return { kind: 'spell', id, name: sp.name, sprite: sp.sprite, spell: sp };
    return null;
  };

  P.nameItem = function (item) {
    if (item.kind !== 'equip') return item;
    const db = this.db;
    let prefix = '';
    const s = item.magicBuffStat;
    if (item.magicBuff >= 2 && s) prefix = db.str('PREFIX_' + s + '_3', '');
    else if (item.magicBuff === 1 && item.mainBuff >= 1 && s) prefix = db.str('PREFIX_' + s + '_2', '');
    else if (item.magicBuff === 1 && s) prefix = db.str('PREFIX_' + s + '_1', '');
    else if (item.mainBuff >= 2) prefix = db.str('PREFIX_MAIN_2', '');
    else if (item.mainBuff === 1) prefix = db.str('PREFIX_MAIN_1', '');
    const plus = item.enchantmentCount > 0 ? '+' + item.enchantmentCount + ' ' : '';
    // a consecrated weapon keeps the name the talent gave it
    item.name = plus + (item.fixedName != null ? item.fixedName : (prefix ? prefix + ' ' : '') + item.baseName);
    return item;
  };

  const addBuff = (item, stat, v) => {
    item.buffs[stat] = (item.buffs[stat] || 0) + v;
  };

  // Raises a weapon's damage range, keeping the shape of its base range.
  P.buffWeaponDamage = function (item) {
    const avg = 0.5 * (item.dmin + item.dmax);
    let steps = Math.floor(Math.max(1, 1.55 + 0.15 * avg));
    let ratio = 3;
    const base = this.db.itemsById.get(item.id);
    if (base) ratio = (base.DamageMax - 0.5) / base.DamageMin;
    while (steps-- > 0) {
      if (item.dmin + 1 >= item.dmax || item.dmax / (item.dmin + 1) < ratio) item.dmax++;
      else item.dmin++;
    }
  };

  P.buffItemPercentage = function (item, stat) {
    const base = this.db.itemsById.get(item.id);
    let v = item.buffs[stat] || 0;
    if (base) {
      if (base.Buff1 === stat) v = base.Buff1Val;
      else if (base.Buff2 === stat) v = base.Buff2Val;
      else if (base.Buff3 === stat) v = base.Buff3Val;
    }
    const add = Math.floor(Math.max(1, 0.1 * v));
    addBuff(item, stat, add);
    return add;
  };

  // mainFlag strengthens a stat the item already has; magicLevel adds a new one.
  P.enchantItem = function (item, mainFlag, magicLevel) {
    if (item.kind !== 'equip') return;
    const slotStats = SLOT_STATS[item.slot] || [];
    if (magicLevel === 2) {
      item.mainBuff = 0;
      item.magicBuff = 2;
    } else if (mainFlag && magicLevel === 1) {
      item.mainBuff = 1;
      item.magicBuff = 1;
    } else if (magicLevel === 1) item.magicBuff = 1;
    else if (mainFlag) item.mainBuff = 1;
    else return;
    let pool = MAGIC_POOL.slice();
    let existing = [];
    let offSlot = false;
    let count = 0;
    for (const [stat, v] of Object.entries(item.buffs)) {
      count++;
      const k = pool.indexOf(stat);
      if (k >= 0) {
        pool.splice(k, 1);
        if (v > 0) existing.push(stat);
      }
      if (!offSlot && !WEAPON_CLASS_FLAGS.has(stat) && !slotStats.includes(stat)) offSlot = true;
    }
    if (!existing.length) for (const [stat, v] of Object.entries(item.buffs)) if (v > 0 && !WEAPON_CLASS_FLAGS.has(stat)) existing.push(stat);
    if (item.dmin > 0 || item.dmax > 0) {
      count++;
      existing.push('damage');
      if (item.slot !== 'WEAPON') offSlot = true;
    }
    if (count >= 3) pool = existing;
    else if (offSlot) pool = pool.filter((s) => slotStats.includes(s));
    let converted = false;
    for (let i = 0; item.mainBuff > i && existing.length; i++) {
      const stat = existing[randInt(0, existing.length - 1)];
      if (stat === 'damage') {
        this.buffWeaponDamage(item);
        if (item.magicBuff === 0) {
          item.mainBuff--;
          item.magicBuff++;
          item.magicBuffStat = 'damage';
          i--;
          converted = true;
        }
      } else addBuff(item, stat, stat === 'life' ? 2 : 1);
    }
    if (item.magicBuff > 0 && !converted && pool.length) {
      const stat = pool[randInt(0, pool.length - 1)];
      if (stat === 'damage') this.buffWeaponDamage(item);
      else addBuff(item, stat, stat === 'life' ? 2 * item.magicBuff : item.magicBuff);
      item.magicBuffStat = stat;
    }
    this.nameItem(item);
  };

  // The original's enchantItemStandard: one point of the slot's own stat (two of life),
  // strengthening it if the item has it already, else as a new magic stat.
  const STANDARD_STAT = { SHOES: 'speed', ARMOR: 'defense', JEWELRY: 'intelligence', HAT: 'life', GLOVES: 'attack', WEAPON: 'attack' };
  P.enchantItemStandard = function (item) {
    if (item.kind !== 'equip') return;
    const stat = STANDARD_STAT[item.slot];
    if (!stat) return;
    if (item.buffs[stat]) item.mainBuff = 1;
    else {
      item.magicBuff = 1;
      item.magicBuffStat = stat;
    }
    addBuff(item, stat, stat === 'life' ? 2 : 1);
    this.nameItem(item);
  };

  P.givePlusPoints = function (item, n) {
    if (item.kind !== 'equip') return;
    const weaponChance = n / (n + 1);
    while (n > 0) {
      let chosen = null;
      let seen = 0;
      for (const [stat, v] of Object.entries(item.buffs)) {
        if (v > 0 && !FLAG_STATS.has(stat)) {
          if (rand() >= seen / (seen + 1)) chosen = stat;
          seen++;
        }
      }
      if ((item.slot === 'WEAPON' && rand() < weaponChance) || ((item.dmin > 0 || item.dmax > 0) && rand() >= seen / (seen + 1))) chosen = 'damage';
      if (!chosen) break;
      item.enchantmentCount++;
      if (PERCENT_STATS.has(chosen)) this.buffItemPercentage(item, chosen);
      else if (chosen === 'damage') this.buffWeaponDamage(item);
      else addBuff(item, chosen, chosen === 'life' ? 2 : 1);
      n--;
    }
    this.nameItem(item);
  };

  // ---------- random picks ----------
  P.randomItemOfLevel = function (level) {
    level = Math.max(1, level);
    if (this.recentItems.length > 3) this.recentItems.splice(0, this.recentItems.length - 3);
    let pick = null;
    let total = 0;
    for (const r of this.db.items) {
      if (!(r.LevelMin <= level && r.LevelMax >= level)) continue;
      const w = r.Weight / (r.LevelMax + 1 - Math.max(1, r.LevelMin));
      if (this.recentItems.includes(r.ID)) continue;
      if (rand() > total / (total + w)) pick = r;
      total += w;
    }
    if (!pick) return null;
    this.recentItems.push(pick.ID);
    return this.makeItem(pick.ID);
  };

  P.randomPotionOfLevel = function (level) {
    level = Math.max(1, level);
    const p = this.player;
    let pick = null;
    let total = 0;
    for (const r of this.db.potions) {
      if ((p && p.buff('refuse_weapon') > 0 && r.ID === 'WHETSTONE') || (p && p.buff('refuse_armor') > 0 && r.ID === 'ARMOUR_PATCH')) continue;
      if (r.LevelMin > level || r.LevelMax < level) continue;
      if (rand() > total / (total + r.Weight)) pick = r;
      total += r.Weight;
    }
    if (!pick) return null;
    let id = pick.ID;
    if (p && p.classId === 'PUGILIST' && id === 'TOME') id = 'TOME_THROW';
    return this.makeItem(id);
  };

  P.randomLegendaryOfLevel = function (level) {
    const p = this.player;
    let pick = null;
    let total = 0;
    for (const r of this.db.legendaries) {
      if (r.LevelMin > level || r.LevelMax < level) continue;
      if (this.legendaryMask & (1 << r.LClass)) continue;
      const refuseWeapon = p && p.buff('refuse_weapon') > 0;
      if (refuseWeapon && r.LClass === 2) continue;
      if (p && p.classId === 'ALCHEMIST' && r.LClass === 1 && !refuseWeapon) continue;
      if (rand() > total / (total + r.Weight)) pick = r;
      total += r.Weight;
    }
    if (!pick) return null;
    const it = this.makeItem(pick.ID);
    if (!it) return null;
    it.legendary = true;
    if (it.kind === 'potion') it.stackMax = 1;
    this.legendaryMask |= 1 << pick.LClass;
    return it;
  };

  // A spell from a shuffled bag that refills (per act weights) when empty.
  // CqSpellFactory.resetRemainingSpells: roll the act's spells, less the
  // ones you hold and the ones lying on the level. The original rolls the
  // first pool as the run starts (less your class's and perks' own) and a new
  // one only when the last runs dry.
  P.buildSpellPool = function () {
    const col = 'SpawnAct' + Math.min(4, this.chapter);
    for (let tries = 0; tries < 50; tries++) {
      this.spellPool = this.db.spells.filter((r) => r[col] >= randInt(1, 100)).map((r) => r.ID);
      const owned = new Set((this.player?.spells || []).filter(Boolean).map((s) => s.id));
      for (const l of this.loot || []) if (l.kind === 'item' && l.item.kind === 'spell') owned.add(l.item.id);
      if (owned.has('SHADOW_MASTERY')) owned.add('SHADOW_WALK');
      this.spellPool = this.spellPool.filter((id) => !owned.has(id));
      if (this.spellPool.length) break;
    }
  };
  P.randomSpellItem = function () {
    if (!this.spellPool || !this.spellPool.length) this.buildSpellPool();
    if (!this.spellPool.length) return null;
    const id = this.spellPool.splice(randInt(0, this.spellPool.length - 1), 1)[0];
    return this.makeItem(id);
  };

  // The original's CqSpellFactory.canDropSpell / removeSpell, on our spell pool.
  // only asks: a pool that has run dry says no until the next spell refills it
  P.canDropSpell = function (id) {
    if (!this.spellPool) this.buildSpellPool();
    return this.spellPool.includes(id);
  };
  P.removeSpellFromPool = function (id) {
    if (!this.spellPool) return;
    this.spellPool = this.spellPool.filter((s) => s !== id && !(id === 'SHADOW_MASTERY' && s === 'SHADOW_WALK'));
  };

  // The alchemist's sample vial: at most once a run, a small chance with every
  // random drop, growing through the act (the original's addRandomItem).
  P.maybeDropSampleVial = function () {
    // only while the Alchemist still needs samples (fewer than five)
    if (this.vialSpawned || !this.lootDropAt || !this.meta || this.meta.vials >= 5) return;
    const ch = Math.min(4, this.chapter) - 1;
    let chance = [0.021, 0.024, 0.04, 0.015][ch] + [0.017, 0.017, 0.022, 0][ch] * (this.difficulty || 0);
    chance *= Math.min(1, [0.2, 0.2, 0.15, 0.15][ch] * (this.levelNumber() - 1));
    if (rand() < chance) {
      const v = this.makeItem('POT_SAMPLEVIAL');
      // which sample this is: one found after a later one was recorded doesn't count
      if (v) v.vialIndex = this.meta.vials;
      if (v) {
        this.dropLoot({ x: this.lootDropAt[0], y: this.lootDropAt[1], kind: 'item', item: v }, true);
        this.vialSpawned = true;
      }
    }
  };

  P.goldDrop = function () {
    return 5 * Math.floor((15 + Math.floor(rand() * 40)) / 5);
  };

  // ---------- drops ----------
  P.lootLevel = function () {
    return this.plotRow.LootLevel || 1;
  };
  P.levelNumber = function () {
    return this.levelIndex + 1;
  };
  // The level descriptor's loot numbers: story levels are their plot level
  // past the loot level; tower floors carry their own.
  P.lootMagicBonus = function () {
    const r = this.plotRow;
    return r.LootMagicBonus != null ? r.LootMagicBonus : this.levelNumber() - this.lootLevel();
  };
  P.lootMaxPlus = function () {
    return this.plotRow.LootMaxPlus || 0;
  };
  P.enemyTier = function () {
    return this.plotRow.Tier || 0;
  };
  // The level monsters are pitched at (the plot level; a tower floor's own).
  P.refLevel = function () {
    return this.isTower ? this.plotRow.Level : this.levelNumber();
  };

  // What a monster carrying loot, or an ordinary chest, leaves behind.
  // Returns a loot entry (gold or an item) or null.
  P.rollRandomLoot = function ({ gold, potion, bonus = 0, squire = false }) {
    let tries = squire ? 10 : 1;
    this.maybeDropSampleVial();
    const magicBonus = this.lootMagicBonus();
    const maxPlusBase = this.lootMaxPlus();
    while (tries > 0) {
      const r = rand();
      const top = this.lootLevel() + bonus + magicBonus;
      const lo = Math.max(1, Math.min(top - 2 * maxPlusBase - magicBonus, 7));
      const hi = Math.min(top, 7);
      let level = Math.floor(randRange(lo, hi + 0.5));
      let item;
      if (gold && r < 0.17) return { kind: 'gold', amount: this.goldDrop() };
      if (potion && (r < 0.4 || (squire && tries === 0))) {
        // the tower keeps most potions to its floor's band
        if (this.isTower && rand() < 0.65) level = Math.round(Math.min(level, 1 + 0.4 * ((this.levelNumber() - 1) % 20)));
        item = this.randomPotionOfLevel(level);
      } else {
        if (rand() < 0.1) level += 1;
        if (rand() < 0.25) level = Math.max(level - 1, 1);
        item = this.randomItemOfLevel(level);
        if (!item) return null;
        const m = level - item.minLevel + magicBonus + bonus;
        const magic = rand() < 0.05 + m * 0.07;
        const main = rand() < 0.05 + m * 0.05;
        if (magic && rand() < -0.1 + m * 0.1) this.enchantItem(item, false, 2);
        else this.enchantItem(item, main, magic ? 1 : 0);
        const maxPlus = maxPlusBase + bonus;
        const cap = 0.33 * maxPlus + 0.335 * (top - item.minLevel);
        this.givePlusPoints(item, Math.floor(randRange(0, Math.min(maxPlus + 0.5, cap + 0.25))));
      }
      if (!item) return null;
      // the squire's drops skip gear that what you wear already beats
      const worn = item.kind === 'equip' ? this.player.equip[item.slot] : null;
      const redundant = squire && worn && this.makesRedundant(worn, item);
      if (!redundant) return { kind: 'item', item };
      tries--;
    }
    return null;
  };

  // The chance that a chest on this level holds a legendary.
  P.rollLegendaryChest = function () {
    if (this.levelNumber() <= 1) return false;
    const first = this.diff.firstLegendary != null ? this.diff.firstLegendary : [0.55, 0.75, 1][this.difficulty] * 0.08;
    const second = this.diff.secondLegendary != null ? this.diff.secondLegendary : [0, 0.15, 0.4][this.difficulty] * 0.08;
    let c = this.legendariesDropped === 0 ? first : this.legendariesDropped === 1 ? second : 0;
    if (c > 0) c += 0.01 * this.player.buff('legendary_drop');
    if (rand() < c) {
      this.legendariesDropped++;
      return true;
    }
    return false;
  };

  P.rollLegendary = function () {
    const ll = this.lootLevel();
    const tier = this.enemyTier();
    const lo = this.isTower ? 2 : Math.max(1, Math.min(ll - 2 * tier, 7));
    const hi = Math.min(ll, 7);
    const it = this.randomLegendaryOfLevel(Math.floor(randRange(lo, hi + 0.5)));
    // tiered floors' legendaries come with plus points (addRandomLegendary)
    if (it) {
      const cap = 0.33 * tier + 0.335 * (ll - (it.minLevel || 0));
      const n = Math.floor(randRange(0, Math.min(tier + 0.99, cap + 0.25)));
      if (n > 0) this.givePlusPoints(it, n);
    }
    return it;
  };

  P.openChest = function (chest) {
    let drop;
    if (chest.sprite === 'chest_legendary') {
      const it = this.rollLegendary();
      drop = it ? { kind: 'item', item: it } : this.rollRandomLoot({ gold: true, potion: true });
    } else if (chest.sprite === 'chest_squire') drop = this.rollRandomLoot({ gold: false, potion: true, bonus: 1, squire: true });
    else drop = this.rollRandomLoot({ gold: true, potion: true });
    return drop;
  };

  // ---------- health orbs ----------
  P.orbHeal = function (orb) {
    return orb.large ? 5 : 2;
  };

  P.dropOrbsOnKill = function (a) {
    const p = this.player;
    let frac = p.totalHp / p.totalMaxHp;
    if (this.dog && this.dog.alive) frac = Math.min(frac, this.dog.totalHp / this.dog.totalMaxHp);
    const mult = (100 + p.buff('orb_drop')) / 100;
    const n = this.levelNumber();
    const orb = (large) => this.dropHealthNearby(a, large);
    if (frac < 0.25) {
      if (rand() < 0.35 * mult) {
        orb(rand() < Math.min(0.6, this.diff.orbLarge * n));
        if (rand() < 0.1) orb(false);
      }
    } else if (frac < 0.6) {
      if (rand() < 0.2 * mult) {
        orb(rand() < Math.min(0.4, 0.67 * this.diff.orbLarge * n));
        if (rand() < 0.15) orb(false);
      }
    }
  };

  // ---------- merchants ----------
  P.makeStock = function () {
    const lv = Math.floor(Math.min(this.lootLevel(), 7));
    // tiered floors trade lower item levels for plus points (CqMerchant)
    const mp = this.lootMaxPlus();
    const plus2 = Math.floor(randRange(0.33 * mp, mp + 0.5));
    const plus3 = Math.floor(randRange(0.5 + 0.5 * mp, mp + 0.99));
    const stock = [];
    const potion = this.randomPotionOfLevel(lv + 1);
    if (potion) {
      potion.slotKey = 1;
      stock.push(potion);
    }
    const item2 = this.randomItemOfLevel(lv + 1 - plus2);
    if (item2) {
      if (rand() < 0.4) this.enchantItem(item2, true, 0);
      else if (rand() < 0.7) this.enchantItem(item2, false, 1);
      this.givePlusPoints(item2, plus2);
      item2.slotKey = 2;
      stock.push(item2);
    }
    if (rand() < 0.5 + Math.min(0.3, 0.15 * this.enemyTier())) {
      let item3 = this.randomItemOfLevel(lv + 1 - plus3);
      for (let k = 0; item3 && item2 && item3.slot === item2.slot && k < 20; k++) item3 = this.randomItemOfLevel(lv + 1 - plus3);
      if (item3) {
        if (rand() < 0.3) this.enchantItem(item3, true, 0);
        else if (rand() < 0.6) this.enchantItem(item3, false, 1);
        else if (rand() < 0.8) this.enchantItem(item3, true, 1);
        else this.enchantItem(item3, false, 2);
        this.givePlusPoints(item3, plus3);
        item3.slotKey = 3;
        stock.push(item3);
      }
    } else {
      const sp = this.randomSpellItem();
      if (sp) {
        sp.slotKey = 3;
        stock.push(sp);
      }
    }
    for (const it of stock) it.price = this.priceOf(it);
    return stock;
  };

  P.monetaryValue = function (it) {
    if (it.kind === 'spell') return 0;
    let v = 0;
    const buffs = it.kind === 'equip' ? it.buffs : potionBuffs(it);
    for (const [stat, b] of Object.entries(buffs)) {
      if (stat === 'life') v += b / 2;
      else if (PERCENT_STATS.has(stat)) v += Math.ceil(b / 100);
      else v += b;
    }
    if (it.legendary) v += 10;
    const dmg = it.kind === 'equip' ? (it.dmin + it.dmax) / 2 : 0;
    return 5 * Math.ceil(v + dmg);
  };

  P.priceOf = function (it) {
    // a tier's worth of floors comes off, and the tower's prices rise faster
    const lv = this.levelNumber() - 6 * this.enemyTier();
    const sc = this.diff.priceScale || 1;
    let price;
    if (it.kind === 'potion') price = it.id === 'RED_POTION' ? 100 : it.id === 'ANKH' ? 200 : 50;
    else if (it.kind === 'spell') price = 125 + Math.floor(sc * 25 * lv);
    else if (it.slot === 'WEAPON') price = 80 + Math.floor(sc * 10 * lv) + 3 * this.monetaryValue(it);
    else price = 50 + Math.floor(sc * 10 * lv) + 2 * this.monetaryValue(it);
    price = 5 * Math.floor(price / 5);
    const disc = this.player.buff('discount');
    if (disc > 0) price = Math.floor(price * (100 - Math.floor((100 * disc) / (100 + disc))) / 100);
    if (this.hasSpy('', 'merchant')) price = Math.floor(price * 0.8);
    // word of trouble with merchants raises everyone's prices
    if ((this.merchantsAngered || 0) > 0) price = Math.floor(price * 1.5);
    return price;
  };
}

function potionBuffs(it) {
  const r = it.row || {};
  const out = {};
  if (r.Buff1) out[r.Buff1] = r.Buff1Val;
  if (r.Buff2) out[r.Buff2] = (out[r.Buff2] || 0) + r.Buff2Val;
  return out;
}
