// The endless tower (chapter 4), as the original: floors described by
// CqLevelDescriptor.loadFromPlot's chapter 4 branch, monster tiers that rise
// every twenty floors, a boss floor every fourth whose stairs need the boss's
// key, packs from towerpacks.txt, and the tower's own rules elsewhere.
import { R } from './rng.js';

// inclusive at both ends, as the original's intRanged
const intRanged = (a, b) => Math.floor(R.next() * (b + 0.99999 - a)) + a;

const MUSIC = ['MainThemeSix', 'MainThemeOne', 'MainThemeTwo', 'MainThemeThree', 'MainThemeFour', 'MainThemeFive'];

// The floor's descriptor, in the shape of a plot row. `Level` is the enemy
// reference level (what the story's plot level is used for); `Floor` the
// floor number (the original's level index).
export function makeTowerRow(db, n, prev) {
  const tier = Math.floor((n - 1) / 20);
  const roll = R.next();
  const d = {
    Chapter: 4, Floor: n, Intro: '', Outdoors: 0, EntranceSprite: 0, ExitSprite: 0, Width: 32, Height: 32, Vision: 65,
    SpecialPack1Count: 0, SpecialPack1ID: '', PackOverride: '', Tier: tier,
  };
  if (n === 1) {
    Object.assign(d, { Family: 1, FamilyLength: 2, Generator: 'Dungeon_Tower', Tileset: 'Keep', Propset: 'Keep', ChestType: 1, Level: 1, EnemyCount: 16 });
  } else if (n % 4 === 0) {
    // a boss floor: a weighted pick from this cycle's bosses
    const cycle = Math.floor((((n - 1) % 20) + 1) / 4);
    let pick = null, total = 0;
    for (const r of db.towerboss) {
      if (r.Cycle !== cycle) continue;
      total += r.Weight;
      if (R.next() * total <= r.Weight) pick = r;
    }
    Object.assign(d, {
      Family: 0, FamilyLength: 1, Generator: pick.Generator, Tileset: pick.Tileset, Propset: 'default', ChestType: 1,
      SpecialPack1Count: 1, SpecialPack1ID: pick.BossPackID, Level: pick.MobLevel, EnemyCount: pick.MobCount, PackOverride: pick.MobPackOverride || '',
    });
  } else {
    const cont = prev && prev.FamilyLength > 1;
    if (cont) {
      Object.assign(d, { Family: prev.Family, FamilyLength: prev.FamilyLength - 1, Generator: prev.Generator, Tileset: prev.Tileset, Propset: prev.Propset, ChestType: prev.ChestType });
    } else {
      d.Family = roll < 0.4 ? 1 : roll < 0.55 ? 2 : roll < 0.7 ? 3 : roll < 0.8 ? 4 : 5;
      if (prev && d.Family === prev.Family) d.Family = ((d.Family + intRanged(0, 3)) % 5) + 1;
      d.FamilyLength = d.Family === 3 || d.Family === 4 ? 1 : 2;
    }
    switch (d.Family) {
      case 1:
        if (!cont) {
          if (R.next() < 0.75) Object.assign(d, { Generator: 'Dungeon_Tower', Tileset: 'Keep', Propset: 'Keep', ChestType: 1 });
          else Object.assign(d, { Generator: 'Academy1_Tower', Tileset: 'Academy', Propset: 'Academy', ChestType: 1 });
        }
        break;
      case 2:
        if (!cont) {
          if (R.next() < 0.5) Object.assign(d, { Generator: 'Forest_Tower', Tileset: 'Town1', Propset: 'Town1', ChestType: 1 });
          else Object.assign(d, { Generator: 'Forest_Tower', Tileset: 'Outpost', Propset: 'City', ChestType: 1 });
        }
        break;
      case 3:
        Object.assign(d, { Generator: 'Town_Tower', Tileset: 'Town1', Propset: 'Town1', ChestType: 1 });
        break;
      case 4:
        Object.assign(d, { Generator: 'Spiders_Tower', Tileset: 'SpiderDen', Propset: 'default', ChestType: 3 });
        break;
      case 5:
        if (R.next() < 0.55) Object.assign(d, { Generator: 'Cave1_Tower', Tileset: 'Cave', Propset: 'default', ChestType: 4 });
        else Object.assign(d, { Generator: 'Cave2_Tower', Tileset: 'Cave', Propset: 'default', ChestType: 4 });
        break;
    }
    d.Level = ((n - 1) % 20) + 1;
    d.EnemyCount = 16;
    if (n > 15) d.EnemyCount += Math.ceil((n - 15) / 6);
  }
  d.Music = MUSIC[Math.ceil(n / 4) % 6];
  const ll = 0.25 * n + 1.25 - tier;
  d.LootLevel = Math.floor(ll);
  d.LootMagicBonus = ll - d.LootLevel + tier;
  d.LootMaxPlus = tier > 0 ? 1 + tier : 0;
  switch (n % 4) {
    case 0:
      Object.assign(d, { LootCount: 3, ChestCount: 2, SpellCount: 0, ShopPercentage: 0 });
      d.LootMagicBonus += 0.5;
      break;
    case 2:
      d.EnemyCount--;
      Object.assign(d, { LootCount: 7, ChestCount: 4, SpellCount: 0, ShopPercentage: 100 });
      break;
    default:
      Object.assign(d, { LootCount: 5, ChestCount: 2, SpellCount: 1, ShopPercentage: 0 });
  }
  if (n > 30) {
    const k = Math.ceil(Math.min((n - 20) / 15, 2));
    d.LootCount -= k;
    d.ChestCount -= Math.floor(0.4 * k);
  }
  return d;
}

// "1st FLOOR", "12th FLOOR" and so on, as the original's floor headline.
export function floorName(n) {
  const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return n + suffix + ' FLOOR';
}

// The floor's story line (the original's TWR_ strings, per class).
export function floorIntroId(n, classId) {
  let key = '';
  if (n % 4 === 0) {
    if (n / 4 === 1) key = 'BOSS1';
    else key = 'BOSS' + intRanged(1, 3);
  } else if (n === 1) key = 'START';
  else if (n % 20 === 1) key = 'LOOP';
  return key ? 'TWR_' + key + '_' + classId : '';
}

// A pack from towerpacks.txt: rows within 2 + 0.1·L of the level (capped at
// 25) weigh more the closer they are.
export function towerPack(game, rng, level) {
  const L = Math.min(level, 25);
  let id = '', total = 0;
  for (const r of game.db.towerpacks) {
    const d = Math.abs(r.Level - L);
    const reach = 2 + 0.1 * L;
    const w0 = reach * reach - d * d;
    if (w0 <= 0) continue;
    const w = Math.round(10 * r.Weight * w0);
    total += w;
    if (rng.next() * total <= w) id = r.PackID;
  }
  return game.packOfType(rng, id);
}

export function installTower(Game) {
  const P = Game.prototype;

  // A new floor (GameState's chapter 4 floor start and the difficulty
  // scheme's setNewFloor): monster wits rise every twenty floors (to 2), and
  // each twenty floors, the first included, bring a talent point and a rank
  // more for every talent.
  P.towerFloorStart = function (n) {
    this.diff.aiLevel = Math.floor(Math.min((n - 1) / 20, 2));
    const p = this.player;
    if (n % 20 === 1 && p && (p.towerLoopFloor || 0) < n) {
      p.towerLoopFloor = n;
      p.talentPoints++;
      p.tierBonus = (p.tierBonus || 0) + 1;
      this.merchantDropMask &= ~4;
      this.msg(this.db.str('UI_TOWERUP1', 'Tower Block Cleared') + ': ' + this.db.str('UI_TOWERUP2', 'Free skill point. Talent limits increased.'));
    }
  };

  // Standing at the tower's stairs.
  P.onTowerStairs = function () {
    const p = this.player, s = this.map.towerStairs;
    return !!s && p.x === s[0] && p.y === s[1];
  };

  // Up the stairs. On a boss floor the stairs are locked until you carry the
  // boss's key, which they take.
  P.climbTower = function () {
    const p = this.player;
    if ((this.levelIndex + 1) % 4 === 0) {
      const k = p.belt.findIndex((b) => b && b.id === 'KEY_TOWER');
      if (k < 0) {
        this.msg(this.db.str('NOTIFY_LOCKED_1', 'Locked.'));
        this.events.push({ type: 'sfx', name: 'furniture_doorlocked' });
        return false;
      }
      p.belt[k].count = (p.belt[k].count || 1) - 1;
      if (p.belt[k].count <= 0) p.belt[k] = null;
    }
    this.nextLevel();
    return false;
  };
}
