// Act 4 (beta): The Ashen Cult. Ours, not the original's.
//
// A fourth act built around monster art the original ships but never uses
// (four Dragon Priests, four Dragon Knights, an armed Walker and a fourth
// Palace Guard), played on the original's own level generators and tilesets,
// with new monster tricks and a boss fight of its own: the Ashmother, mate of
// Act 2's Xiatol. Inside the game it is chapter 5 (chapter 4 is the Tower);
// players see it as "Act 4 (beta)".
import { R } from './rng.js';
import { weaponKindFor } from './sprites.js';

export const ACT4 = 5;
export const ACT4_LABEL = 'Act 4 (beta)';

// The name of an act for players: "Act 2", "Act 4 (beta)".
export function actName(chapter) {
  return chapter === ACT4 ? ACT4_LABEL : `Act ${chapter}`;
}

const STRINGS = {
  ACT5: ACT4_LABEL,
  C5_ASHLANDS: 'THE ASHLANDS',
  C5_PASS: 'SMOULDERING PASS',
  C5_TEMPLE: 'TEMPLE OF SCALES',
  C5_INNER: 'THE INNER TEMPLE',
  C5_HATCHERY: 'THE HATCHERY',
  C5_COURT: 'THE ASHEN COURT',
  C5_FINAL: "THE ASHMOTHER'S ROOST",
  ASHMOTHER: 'The Ashmother',
  ZEALOT: 'Ash Zealot',
  FLAME_PRIEST: 'Flame Priest',
  ASH_PRIEST: 'Ash Priest',
  BLOOD_PRIEST: 'Blood Priest',
  MARTYR_PRIEST: 'Martyr',
  ALTAR_PRIEST: 'Altar Priest',
  DRAGON_KNIGHT: 'Dragon Knight',
  SCALE_CAPTAIN: 'Scale Captain',
  STANDARD_BEARER: 'Standard Bearer',
  CUTPURSE: 'Cutpurse',
  MAGMA_SLIME: 'Magma Slime',
  DRAGON_EGG: 'Dragon Egg',
  WYRMLING: 'Wyrmling',
  MIMIC: 'Mimic',
  SHADOW: 'Your Shadow',
  SGG_Cultist: 'Cultists',
  SGG_DragonKnight: 'Dragon Knights',
  SGG_Cutpurse: 'Cutpurses',
  SGG_MagmaSlime: 'Magma Slimes',
  SGG_DragonEgg: 'Dragon Eggs',
  SGG_Ashmother: 'the Ashmother',
  SGG_Mimic: 'Mimics',
  SGG_Shadow: 'your Shadow',
};

const DESCRIPTIONS = {
  AshenIntro: 'Shiurath is dead, but the sky over the mountains still glows red at night.\n\nXiatol had a mate. Her cult has been carrying her eggs up to a roost of fire, and they are singing her awake.\n\n(Act 4 is a beta: new, and still being balanced.)',
  C5_ASHLANDS_ALL: 'Ash falls like snow. Whatever burned here is still burning somewhere up ahead.',
  C5_PASS_ALL: 'Banners of scale and bone line the pass.\nSomeone wants you to know who owns this mountain.',
  C5_TEMPLE_ALL: 'The Temple of Scales. They pray to a dragon you already killed.\nThey don\'t seem to mind.',
  C5_INNER_ALL: 'Deeper in, the knights stop pretending to be monks.\nWatch their shields: they only guard one side at a time.',
  C5_HATCHERY_ALL: 'The air is thick and warm, and something in the dark is ticking.\nEggs. Lots of eggs.',
  C5_COURT_ALL: 'The whole cult stands between you and the roost.\nBreak their banners, and the rest will break too.',
  C5_FINAL_ALL: 'She is enormous, and her priests are singing her awake.\nSilence the altars and her scales will crack.',
  AshmotherDefeated: 'The Ashmother crashes down among her broken altars, and the roost goes cold. Without her song the cult scatters into the ash.',
};

// What each new monster does differently, for the inspect card.
const TRAIT_TEXT = {
  shield: 'Shield: blocks three blows in four from the side it faces (toward you once it has noticed you, then the way it last moved or struck), sneak attacks included. Once it is fighting, a blow to its side or back always lands, and lands hard.',
  explode: 'When it dies it catches fire, and a turn later it bursts, burning everyone still next to it, friend or foe. Even the Ashmother.',
  banner: 'Rallies every monster that can see it: +2 attack and +2 defense. Keeps away from you.',
  thief: 'Steals gold when it hits you, then runs. Catch it to get the gold back with interest.',
  split: 'Splits in two when a blow wounds it. Spells and big hits are the way.',
  martyr: 'When it dies, it heals and rallies the cultists who see it fall.',
  channel: 'Channels a ward onto the Ashmother: each altar priest alive cuts the damage she takes by 15%. Its altar blesses whoever stands on it once it falls.',
  mimic: 'A chest with teeth. Whatever it swallowed is yours if you win.',
  shadow: 'You, as the cult would have you: your health, your strength, your gear and your spells. It carries something of yours.',
};

// What the cult shouts when it notices you.
const BARKS = {
  Zealot: ['For the Mother!', 'Burn with me!', 'Ashes to ashes!'],
  FlamePriest: ['Heretic!', 'Feel her fire!'],
  AshPriest: ['Brothers, to me!', 'Stand firm!'],
  BloodPriest: ['Your blood is hers.', "I'll take that life."],
  Martyr: ['My death serves her!', 'I go gladly!'],
  DragonKnight: ['Halt, heretic!', 'Shields up!', 'None shall pass.'],
  ScaleCaptain: ['Form the wall!', 'Take the dragonslayer!'],
  StandardBearer: ['Rally to me!', 'To the banner!'],
  Cutpurse: ['Ooh, shiny.', 'Your purse, please!'],
  Wyrmling: ['Skreee!'],
  Shadow: ['Hello, me.', 'I fight like you. Only better.', 'Everything you know, I know.'],
};

// The cult's champions, by the monster they are: name, and what they say.
const CHAMPIONS = {
  DragonKnight: [['Varn the Unburnt', 'You will not pass me, heretic.'], ['Ser Kaela Ironscale', 'My shield has never broken.']],
  ScaleCaptain: [['Captain Orsa Redmane', 'Hold the line! Take that one alive!']],
  FlamePriest: [['Hesk the Kindler', 'I will light you like a candle.']],
  AshPriest: [['Brother Cinder', 'The Mother mends what you break.']],
  BloodPriest: [['Sister Veyla', 'Such strong blood. Give it here.']],
  Zealot: [['Pyrrhus the Wick', 'I have waited so long to burn!']],
  StandardBearer: [['Tobin Flagwright', 'To the banner! All of you!']],
  Martyr: [['Saint Oren', 'Kill me. I dare you.']],
  MagmaSlime: [['The Molten King', '...blorp.']],
  Cutpurse: [['Quick Nell', 'Catch me if you can!']],
};

// Your spells your Shadow leaves alone: ones that only mean something for
// you (your dog, your crafting, your map), and ones with nothing to do to
// you (charms, fear, polymorph, the life swap): they would do nothing to you.
const SHADOW_CANT = new Set(['RECRUIT', 'ORDER_PET', 'RESURRECT_PET', 'CRAFT', 'COMBINE', 'CONSTRUCT', 'REVEAL_AREA',
  'CHARM_MONSTER', 'ENSLAVE', 'MANIA', 'FEAR', 'POLYMORPH', 'LIFESWAP']);

// The Ashmother's words.
const TAUNTS = {
  wake: 'You killed my Xiatol.',
  ward: 'My priests! You will pay for every one.',
  fly1: 'Burn, little dragonslayer!',
  fly2: 'If I fall, this roost falls with me!',
  zealots: 'My faithful! Burn it!',
};

// ---------- the act's tables ----------
const PLOT = [
  // Level, Intro, MapCol, Generator, Tileset, Propset, W, H, Out, En, Ex, Vision, Music, Enemies, special count, special pack, loot, chests, chest type, loot level, spells, shop %
  [1, 'C5_ASHLANDS', 2, 'Wasteland', 'Wasteland', 'default', 48, 48, 1, 0, 9, 80, 'MainThemeSix', 14, 0, '', 8, 5, 2, 2, 1, 30],
  [2, 'C5_PASS', 1, 'Mountain', 'Mountain', 'default', 32, 48, 1, 3, 3, 80, 'MainThemeThree', 16, 0, '', 9, 5, 2, 3, 1, 60],
  [3, 'C5_TEMPLE', 2, 'MonasteryExt', 'Mountain', 'Mountain', 48, 32, 1, 3, 0, 65, 'MainThemeFive', 18, 0, '', 10, 5, 3, 4, 1, 70],
  [4, 'C5_INNER', 2, 'MonasteryInt', 'Mountain', 'Mountain', 48, 32, 1, 0, 0, 65, 'MainThemeFive', 18, 0, '', 10, 6, 4, 5, 2, 80],
  [5, 'C5_HATCHERY', 0, 'Cave3', 'CaveLava', 'default', 48, 32, 0, 0, 0, 60, 'MainThemeFour', 14, 3, 'A4Clutch', 9, 6, 5, 6, 1, 50],
  [6, 'C5_COURT', 5, 'Palace1', 'Palace', 'Palace', 48, 32, 1, 0, 0, 65, 'MainThemeSix', 18, 0, '', 8, 5, 6, 7, 2, 100],
  [7, 'C5_FINAL', 4, 'AshenRoost', 'CaveLava', 'default', 31, 27, 0, 5, 0, 65, 'MainThemeFour', 0, 0, '', 0, 0, 6, 7, 0, 0],
];
const PLOT_FIELDS = ['Level', 'Intro', 'MapCol', 'Generator', 'Tileset', 'Propset', 'Width', 'Height', 'Outdoors', 'EntranceSprite', 'ExitSprite', 'Vision', 'Music', 'EnemyCount', 'SpecialPack1Count', 'SpecialPack1ID', 'LootCount', 'ChestCount', 'ChestType', 'LootLevel', 'SpellCount', 'ShopPercentage'];

// MobID, sprite, name, behaviour, atk, def, res, spd, int, fth, hp min, hp max, dmg min, dmg max, xp, loyalty, spyglass group, outcome, spells, trait
const MOBS = [
  ['Zealot', 'act4_zealot', 'ZEALOT', 'Normal', 10, 8, 0, 10, 6, 8, 3, 5, 1, 3, 10, 5, 'Cultist', 'attack', [], 'explode'],
  ['FlamePriest', 'act4_flame_priest', 'FLAME_PRIEST', 'Ranged', 8, 8, 1, 8, 12, 10, 3, 5, 1, 2, 18, 5, 'Cultist', 'spellResist', ['FIREBALL'], ''],
  ['AshPriest', 'act4_ash_priest', 'ASH_PRIEST', 'Cautious', 8, 9, 1, 8, 12, 12, 4, 6, 1, 2, 20, 5, 'Cultist', 'spellResist', ['HEAL_ALLY', 'ARMOR_ALLY'], ''],
  ['BloodPriest', 'act4_blood_priest', 'BLOOD_PRIEST', 'Ranged', 10, 10, 2, 8, 14, 10, 6, 9, 1, 3, 32, 5, 'Cultist', 'spellResist', ['LIFESWAP', 'ENFEEBLE_MONSTER'], ''],
  ['Martyr', 'act4_martyr', 'MARTYR_PRIEST', 'Cautious', 9, 10, 1, 8, 12, 12, 6, 8, 1, 3, 28, 5, 'Cultist', 'spellResist', ['ENFEEBLE_MONSTER'], 'martyr'],
  ['DragonKnight', 'dragonknight_1', 'DRAGON_KNIGHT', 'Normal', 12, 12, 1, 8, 8, 10, 9, 12, 2, 5, 40, 15, 'DragonKnight', 'critBoost', [], 'shield'],
  ['DragonKnight', 'dragonknight_2', 'DRAGON_KNIGHT', 'Normal', 12, 12, 1, 8, 8, 10, 9, 12, 2, 5, 40, 15, 'DragonKnight', 'critBoost', [], 'shield'],
  ['DragonKnight', 'dragonknight_3', 'DRAGON_KNIGHT', 'Normal', 12, 12, 1, 8, 8, 10, 9, 12, 2, 5, 40, 15, 'DragonKnight', 'critBoost', [], 'shield'],
  ['ScaleCaptain', 'act4_scale_captain', 'SCALE_CAPTAIN', 'Normal', 13, 13, 1, 8, 9, 10, 12, 16, 3, 6, 60, 15, 'DragonKnight', 'critBoost', ['CHARGE'], 'shield'],
  ['StandardBearer', 'act4_standard_bearer', 'STANDARD_BEARER', 'Ranged', 8, 11, 1, 9, 8, 10, 6, 9, 1, 3, 30, 10, 'Cultist', 'attack', [], 'banner'],
  ['Cutpurse', 'act4_cutpurse', 'CUTPURSE', 'Normal', 11, 10, 0, 13, 9, 8, 3, 5, 1, 2, 12, 0, 'Cutpurse', 'speed', [], 'thief'],
  ['MagmaSlime', 'act4_magma_slime', 'MAGMA_SLIME', 'Normal', 12, 9, 0, 7, 2, 10, 10, 13, 2, 4, 40, 0, 'MagmaSlime', 'critImmunity', [], 'split'],
  ['DragonEgg', 'act4_egg', 'DRAGON_EGG', 'Trap', 0, 4, 0, 6, 1, 1, 5, 7, 0, 0, 8, 0, 'DragonEgg', 'none', [], 'egg'],
  ['Wyrmling', 'dragonling_ash', 'WYRMLING', 'Normal', 11, 9, 1, 11, 10, 10, 7, 10, 2, 4, 30, 5, 'Dragonling', 'critImmunity', ['FLIGHT_SHORT'], ''],
  ['AltarFlame', 'dragonpriest_1', 'ALTAR_PRIEST', 'Trap', 0, 11, 2, 8, 13, 12, 9, 12, 0, 0, 40, 5, 'Cultist', 'spellResist', ['FIREBALL'], 'channel'],
  ['AltarAsh', 'dragonpriest_2', 'ALTAR_PRIEST', 'Trap', 0, 11, 2, 8, 13, 12, 9, 12, 0, 0, 40, 5, 'Cultist', 'spellResist', ['ARMOR_ALLY', 'HASTE_ALLY'], 'channel'],
  ['Mimic', 'chest_1', 'MIMIC', 'Normal', 12, 11, 1, 9, 4, 10, 12, 16, 2, 5, 40, 0, 'Mimic', 'attack', [], 'mimic'],
  ['Shadow', 'goblin_dark', 'SHADOW', 'Normal', 10, 10, 1, 8, 8, 8, 10, 10, 1, 3, 80, 0, 'Shadow', 'none', [], 'shadow'],
  ['Ashmother', 'dragon_boss', 'ASHMOTHER', 'Dragon', 16, 14, 2, 6, 20, 20, 130, 140, 3, 7, 0, 1000, 'Ashmother', 'critBoost', [], 'ashmother'],
];

const PACKS = {
  A4Zealots: [[50, 'Zealot'], [30, 'Zealot', 'Zealot'], [20, 'Zealot', 'Raider']],
  A4Cutpurse: [[70, 'Cutpurse'], [30, 'Cutpurse', 'Raider']],
  A4FlameLow: [[60, 'FlamePriest'], [40, 'FlamePriest', 'Zealot']],
  A4Priests: [[30, 'FlamePriest', 'Zealot'], [30, 'AshPriest', 'Raider', 'Raider'], [20, 'FlamePriest', 'AshPriest'], [20, 'AshPriest', 'Zealot', 'Zealot']],
  A4Rally: [[60, 'StandardBearer', 'Raider', 'Raider'], [40, 'StandardBearer', 'Zealot', 'Zealot']],
  A4Knights: [[50, 'DragonKnight'], [30, 'DragonKnight', 'DragonKnight'], [20, 'DragonKnight', 'Zealot']],
  A4KnightPriest: [[50, 'DragonKnight', 'AshPriest'], [50, 'DragonKnight', 'FlamePriest']],
  A4Blood: [[40, 'BloodPriest'], [30, 'BloodPriest', 'Zealot', 'Zealot'], [30, 'BloodPriest', 'DragonKnight']],
  A4Martyr: [[50, 'Martyr', 'DragonKnight'], [50, 'Martyr', 'Zealot', 'Zealot']],
  A4RallyKnights: [[60, 'StandardBearer', 'DragonKnight', 'DragonKnight'], [40, 'StandardBearer', 'DragonKnight', 'FlamePriest']],
  A4Clutch: [[50, 'DragonEgg', 'DragonEgg', 'DragonEgg'], [30, 'DragonEgg', 'DragonEgg', 'AshPriest'], [20, 'DragonEgg', 'DragonEgg', 'DragonEgg', 'DragonEgg']],
  A4Magma: [[70, 'MagmaSlime'], [30, 'MagmaSlime', 'MagmaSlime']],
  A4Wyrmling: [[60, 'Wyrmling'], [40, 'Wyrmling', 'Wyrmling']],
  A4Captain: [[50, 'ScaleCaptain', 'DragonKnight'], [30, 'ScaleCaptain', 'AshPriest'], [20, 'ScaleCaptain', 'StandardBearer', 'DragonKnight']],
};

// Which packs each level draws from, by weight (existing packs mixed in).
const PLOT_PACKS = {
  1: [[300, 'Raider'], [120, 'Wolf'], [200, 'A4Zealots'], [150, 'A4Cutpurse'], [150, 'A4FlameLow']],
  2: [[150, 'Raider'], [150, 'A4Zealots'], [100, 'A4Cutpurse'], [200, 'A4Priests'], [200, 'A4Rally'], [100, 'OgreLow']],
  3: [[250, 'A4Knights'], [200, 'A4Priests'], [150, 'A4Rally'], [150, 'A4Zealots'], [50, 'A4Cutpurse'], [200, 'A4KnightPriest']],
  4: [[120, 'A4Knights'], [200, 'A4KnightPriest'], [200, 'A4Blood'], [150, 'A4Martyr'], [150, 'A4RallyKnights'], [100, 'A4Zealots']],
  5: [[300, 'A4Magma'], [80, 'A4Wyrmling'], [150, 'A4Zealots'], [150, 'A4KnightPriest'], [100, 'A4Blood'], [100, 'Elemental']],
  6: [[250, 'A4RallyKnights'], [200, 'A4Captain'], [150, 'A4KnightPriest'], [150, 'A4Blood'], [150, 'A4Martyr'], [100, 'A4Zealots']],
  7: [],
};

// Adds the act to the tables read from the SWF. The rows go at the ends of
// the lists, after the original's, so saves keep finding them.
export function patchAct4(db) {
  for (const [k, v] of Object.entries(STRINGS)) if (!db.strings.has(k)) db.strings.set(k, v);
  for (const [k, v] of Object.entries(DESCRIPTIONS)) if (!db.descriptions.has(k)) db.descriptions.set(k, v);
  if (db.plot.some((r) => r.Chapter === ACT4)) return;
  for (const row of PLOT) {
    const r = { Chapter: ACT4 };
    PLOT_FIELDS.forEach((f, k) => (r[f] = row[k]));
    db.plot.push(r);
  }
  for (const m of MOBS) {
    const [MobID, Sprite, NameID, Behaviour, Attack, Defense, SpellResist, Speed, Intelligence, Faith, VitalityMin, VitalityMax, DamageMin, DamageMax, XP, Loyalty, SpyglassGroup, SpyglassOutcome, spells, Trait] = m;
    const r = { MobID, Weight: 1, Sprite, NameID, Behaviour, Attack, Defense, SpellResist, Speed, Intelligence, Faith, VitalityMin, VitalityMax, DamageMin, DamageMax, XP, Loyalty, SpyglassGroup, SpyglassOutcome, Spell1: spells[0] || '', Spell2: spells[1] || '', Spell3: spells[2] || '', Trait };
    db.mobs.push(r);
    if (!db.mobsById.has(MobID)) db.mobsById.set(MobID, []);
    db.mobsById.get(MobID).push(r);
    // (sprites the original already uses keep pointing at its own monsters)
    if (!db.mobsBySprite.has(Sprite)) db.mobsBySprite.set(Sprite, r);
  }
  for (const [PackID, variants] of Object.entries(PACKS)) {
    const rows = variants.map(([Weight, ...ids]) => {
      const r = { PackID, Weight };
      for (let k = 1; k <= 5; k++) r['MobID' + k] = ids[k - 1] || '';
      return r;
    });
    db.mobpacks.set(PackID, rows);
  }
  for (const [lvl, list] of Object.entries(PLOT_PACKS)) {
    db.plotpacks.set(ACT4 + ':' + lvl, list.map(([Weight, PackID]) => ({ Chapter: ACT4, Level: Number(lvl), Weight, PackID })));
  }
}

const isDragon = (a) => a.sprite === 'dragon_boss' || String(a.sprite || '').startsWith('dragonling');
const NEAR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function installAct4(Game) {
  const P = Game.prototype;

  P.isAct4 = function () {
    return this.chapter === ACT4 && !this.isTower;
  };

  // ---------- danger marks: tiles about to be hit, shown on the map ----------
  P.markDanger = function (src, tiles) {
    this.danger = (this.danger || []).filter((d) => d.src !== src).concat(tiles.map(([x, y]) => ({ x, y, src })));
  };
  P.clearDanger = function (src) {
    if (this.danger) this.danger = this.danger.filter((d) => d.src !== src);
  };

  // ---------- new monsters ----------
  P.traitSpawn = function (m) {
    if (m.trait === 'martyr') m.martyrLine = R.pick(['For the Mother...', 'I die gladly!', 'Rise, brothers!']);
    if (m.trait === 'shield') m.faceDir = [R.next() < 0.5 ? 1 : -1, 0];
    if (m.trait === 'egg') {
      m.hatch = R.int(10, 15);
      m.hatchOn = false;
    }
    if (m.trait === 'ashmother') {
      m.ashmother = true;
      m.big = true;
      m.isBoss = true;
      m.isFinal = true;
      m.faceDir = [0, 1];
      m.ash = { breathCd: 3, breath: null, air: null, flown: 0, lava: null };
    }
  };

  P.traitText = function (m) {
    if (m.trait === 'egg') return `Hatches into a Wyrmling ${m.hatchOn ? `in about ${Math.max(1, m.hatch)} turns` : 'once it senses you'}. Smash it first.`;
    if (m.trait === 'ashmother') {
      const n = this.channelers().length;
      return `${n ? `Warded by ${n} altar priest${n > 1 ? 's' : ''}: she takes ${Math.round(100 * (1 - this.wardMult(m)))}% less damage. ` : ''}Draws breath before she breathes fire in a line: get out of the marked tiles, or behind a pillar. Wounded, she takes to the air, and calls her zealots, whose bursts scorch her too.`;
    }
    return TRAIT_TEXT[m.trait] || '';
  };

  // Its turn, before the usual: true when the trait used the whole turn.
  P.traitTurn = function (m) {
    const p = this.player;
    switch (m.trait) {
      case 'egg': {
        if (!m.alive) return true;
        if (!m.hatchOn) {
          if (Math.abs(p.x - m.x) + Math.abs(p.y - m.y) <= 8 && this.los(m.x, m.y, p.x, p.y)) m.hatchOn = true;
          return true;
        }
        m.hatch--;
        if (m.hatch === 3) {
          m.sprite = 'act4_egg_cracked';
          if (this.visible(m.x, m.y)) this.float(m, 'Crack!', '#ffd060');
        }
        if (m.hatch <= 0) this.hatchEgg(m);
        return true;
      }
      case 'banner':
        this.rally(m, 6);
        return false;
      case 'channel': {
        const b = this.boss;
        return !b || !b.alive || !b.awake;
      }
      case 'ashmother':
        this.ashTurn(m);
        return true;
    }
    return false;
  };

  P.hatchEgg = function (m) {
    const { x, y } = m;
    m.alive = false;
    m.removed = true;
    const k = this.mobs.indexOf(m);
    if (k >= 0) this.mobs.splice(k, 1);
    const w = this.spawnMob('Wyrmling', x, y, this.lrng || R, 'exact');
    if (!w) return;
    this.huntTo(w, this.player.x, this.player.y, this.player, false);
    if (this.visible(x, y)) {
      this.events.push({ type: 'sparkle', x, y, n: 12 });
      this.events.push({ type: 'sfx', name: 'chestbusted', vol: this.farVol(x, y) });
      this.float(w, 'Hatched!', '#ff8040');
    }
  };

  // The banner: every monster in sight of it within r tiles fights harder.
  P.rally = function (src, r, show = true) {
    for (const o of this.mobs) {
      if (o === src || !o.alive || o.faction !== 'monster' || o.isMerchant || o.trait === 'egg' || o.ashmother) continue;
      if (Math.hypot(o.x - src.x, o.y - src.y) > r || !this.los(src.x, src.y, o.x, o.y)) continue;
      const t = o.timers.find((q) => q.buffs.rallied);
      if (t) t.ticks = Math.max(t.ticks, 30);
      else {
        this.addTimer(o, { name: 'Rallied', ticks: 30, buffs: { attack: 2, defense: 2, rallied: 1 } });
        if (show && this.visible(o.x, o.y)) this.float(o, 'Rallied!', '#ffb040');
      }
    }
  };

  // A shield turns aside most blows from in front: the side it faces, the
  // way it last moved or struck. Asleep, stunned, blind, dazed, scared or
  // caught unaware, it can't.
  P.shieldBlocks = function (att, def) {
    if (def.trait !== 'shield' || !def.alive || !def.faceDir) return false;
    // (unaware or not: the shield is up on the side it faces)
    if (['sleep', 'paralysis', 'blind', 'daze', 'fear', 'charm'].some((k) => def.has(k))) return false;
    const dx = att.x - def.x, dy = att.y - def.y;
    const [fx, fy] = def.faceDir;
    const along = dx * fx + dy * fy, across = Math.abs(dx * fy - dy * fx);
    if (along <= 0 || across > along) return false;
    if (R.next() >= 0.75) return false;
    this.events.push({ type: 'swing', a: att, d: def, hard: false });
    this.events.push({ type: 'block', a: att, d: def });
    this.float(def, 'Blocked!', '#c8d8ff', true);
    // it turns toward whoever it fends off
    def.faceDir = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    if (def.faceDir[0]) def.facing = def.faceDir[0];
    return true;
  };

  P.faceToward = function (a, x, y) {
    const dx = x - a.x, dy = y - a.y;
    if (!dx && !dy) return;
    a.faceDir = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  };

  // After a blow lands and the victim lives.
  P.traitHit = function (att, def, dmg) {
    // a cutpurse's hit takes gold, once, and then it runs
    if (att.trait === 'thief' && def.isPlayer && !att.stolen && def.gold > 0) {
      const take = Math.min(def.gold, Math.max(5, Math.round(def.gold * (0.12 + 0.08 * R.next()))));
      def.gold -= take;
      att.stolen = take;
      this.float(def, `-${take} gold`, '#c2881d');
      this.float(att, R.pick(['Mine now!', 'Thanks!', 'Stolen!']), '#ffd060');
      this.events.push({ type: 'sfx', name: 'equipment_coins' });
      this.forceFear(att, 600);
    }
    // a magma slime wounded by a blow splits in two (twice at most)
    if (def.trait === 'split' && def.alive && def.hp >= 4 && (def.gen || 0) < 2) {
      const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [def.x + dx, def.y + dy]).filter(([x, y]) => this.map.standable(x, y) && !this.actorAt(x, y));
      if (!spots.length) return;
      const [sx, sy] = R.pick(spots);
      const c = this.spawnMob(def.mobId, sx, sy, this.lrng || R, 'exact');
      if (!c) return;
      c.hp = Math.floor(def.hp / 2);
      def.hp -= c.hp;
      c.maxHp = def.maxHp = Math.max(def.hp, c.hp, Math.ceil(def.maxHp / 2));
      c.gen = def.gen = (def.gen || 0) + 1;
      c.xpValue = def.xpValue = Math.ceil(def.xpValue / 2);
      c.packId = def.packId;
      this.huntTo(c, att.x, att.y, att, false);
      c.skipNextTurn = true;
      this.events.push({ type: 'actorSlide', a: c, from: [def.x, def.y] });
      if (this.visible(def.x, def.y)) this.float(def, 'Splits!', '#ff8040');
    }
  };

  // As it dies.
  P.traitDeath = function (src, a) {
    if (a.champion) this.championDrop(a);
    if (a.trait === 'mimic') this.mimicDrop(a);
    if (a.trait === 'shadow') this.shadowDrop(a);
    // a smashed egg sometimes spills a little life
    if (a.trait === 'egg' && !a.removed && src && src.faction === 'player' && R.next() < 0.3) this.dropHealthNearby(a, false);
    if (a.martyrLine) this.bark(a, a.martyrLine, true);
    if (a.trait === 'explode' && !a.burst) {
      a.burst = true;
      this.lightPyre(a, src);
    }
    if (a.trait === 'martyr') {
      let any = false;
      for (const o of this.mobs) {
        if (o === a || !o.alive || o.faction !== 'monster' || o.isMerchant || o.trait === 'egg') continue;
        if (Math.hypot(o.x - a.x, o.y - a.y) > 6 || !this.los(o.x, o.y, a.x, a.y)) continue;
        any = true;
        this.heal(o, Math.ceil(0.5 * o.maxHp), true);
        const t = o.timers.find((q) => q.buffs.rallied);
        if (t) t.ticks = Math.max(t.ticks, 40);
        else this.addTimer(o, { name: 'Rallied', ticks: 40, buffs: { attack: 2, defense: 2, rallied: 1 } });
        if (this.visible(o.x, o.y)) this.float(o, 'Blessed!', '#ffd060');
      }
      if (any && this.visible(a.x, a.y)) this.events.push({ type: 'sparkle', x: a.x, y: a.y, n: 14 });
    }
    if (a.trait === 'thief' && a.stolen > 0) {
      this.dropLoot({ x: a.x, y: a.y, kind: 'gold', amount: Math.round(1.5 * a.stolen) }, 'mob');
      a.stolen = 0;
    }
    if (a.trait === 'channel') {
      const b = this.boss;
      if (b && b.alive) {
        const n = this.channelers().length;
        this.float(b, n ? 'Ward weakened!' : 'Ward broken!', '#d0a0ff');
        this.events.push({ type: 'sfx', name: 'spellcast' });
        if (!b.ash.tauntWard) {
          b.ash.tauntWard = true;
          this.bark(b, TAUNTS.ward, true);
        }
      }
      // its altar burns gold now: a blessing for whoever stands on it
      if (a.altar) this.boons = (this.boons || []).concat([{ x: a.altar[0], y: a.altar[1] }]);
    }
    if (a.ashmother) {
      this.clearDanger('breath');
      this.clearDanger('ember');
      this.clearDanger('land');
      this.clearDanger('lava');
    }
  };

  // ---------- the Zealots' pyres ----------
  // A fallen Zealot catches fire, and the tiles around it are marked; it
  // bursts after your next move, burning everyone still next to it, friend
  // or foe, the Ashmother too. One that falls to your own blow waits for the
  // move after it; one set off by another burst goes on the next.
  P.lightPyre = function (a, src, fuse = null) {
    const id = (this.pyreSeq = (this.pyreSeq || 0) + 1);
    const py = { id, x: a.x, y: a.y, src: a, lvl: this.levelIndex || 0, byPlayer: !!(src && src.isPlayer), fuse: fuse || (this.inBurst ? 1 : this.inPlayerAct ? 2 : 1) };
    (this.pyres || (this.pyres = [])).push(py);
    const tiles = [[0, 0], ...NEAR8].map(([dx, dy]) => [a.x + dx, a.y + dy]).filter(([x, y]) => this.map.inb(x, y) && !this.map.opaque(x, y));
    this.markDanger('pyre' + id, tiles);
    if (this.visible(a.x, a.y)) this.events.push({ type: 'text', x: a.x, y: a.y, text: 'Ignites!', color: '#ff8040' });
    this.events.push({ type: 'smoke', x: a.x, y: a.y, n: 6 });
  };
  P.tickPyres = function () {
    for (const py of this.pyres.slice()) if (--py.fuse <= 0) this.burstPyre(py);
  };
  P.burstPyre = function (py) {
    this.pyres = this.pyres.filter((q) => q !== py);
    this.clearDanger('pyre' + py.id);
    const p = this.player;
    if (this.visible(py.x, py.y)) {
      this.events.push({ type: 'text', x: py.x, y: py.y, text: 'Burst!', color: '#ff8040' });
      this.events.push({ type: 'spellBurst', x: py.x, y: py.y, s: { isSpell: true, sprite: 'explosion' } });
      this.events.push({ type: 'sfx', name: 'spellcastnegative', vol: this.farVol(py.x, py.y) });
    }
    this.events.push({ type: 'smoke', x: py.x, y: py.y, n: 12 });
    this.inBurst = true;
    const hit = new Set();
    for (const [dx, dy] of [[0, 0], ...NEAR8]) {
      const o = this.actorAt(py.x + dx, py.y + dy);
      if (!o || !o.alive || hit.has(o)) continue;
      hit.add(o);
      // a burst you set off counts as yours, so its kills give you XP
      const by = py.byPlayer && !o.isPlayer && p.alive ? p : py.src;
      // her own zealots' bursts split the Ashmother's scales; her brood shrugs them off
      if (o.ashmother) {
        this.damage(by, o, 8 + py.lvl, { spell: true, kind: 'fire' });
        if (o.alive) this.float(o, 'Scorched!', '#ff8040');
        continue;
      }
      if (isDragon(o)) continue;
      this.damage(by, o, R.int(2, 4) + Math.floor(py.lvl / 2), { spell: true, kind: 'fire' });
      // (a Zealot it kills catches at once, and goes after your next move)
      if (!o.alive && !o.isPlayer) this.float(o, 'Chain!', '#ffd060');
    }
    this.inBurst = false;
  };

  // ---------- barks: what the cult shouts ----------
  // A line over a monster's head when it first notices you (not every one,
  // and not two in the same couple of turns), and on a few other moments.
  P.bark = function (m, line, force = false) {
    if (!line || !m || m.x < 0 || (!m.alive && !force)) return;
    if (!force && this.turns - (this.lastBark == null ? -99 : this.lastBark) < 3) return;
    if (!m.big && !this.visible(m.x, m.y)) return;
    if (m.big && !this.actorInSight(m)) return;
    this.lastBark = this.turns;
    this.float(m, line, '#ffe9b0');
  };
  P.barkNotice = function (m) {
    if (m.barked || !this.isAct4()) return;
    m.barked = true;
    if (m.champion) return this.bark(m, m.championLine, true);
    const lines = BARKS[m.mobId];
    if (lines && R.next() < 0.6) this.bark(m, R.pick(lines));
  };

  // A blow to a shield-bearer's side or back: it can't turn its shield in
  // time, so the blow lands and lands hard.
  P.flanks = function (att, def) {
    if (def.trait !== 'shield' || !def.alive || !def.faceDir) return false;
    if (def.aware <= 0 || ['sleep', 'paralysis', 'blind', 'daze', 'fear', 'charm'].some((k) => def.has(k))) return false;
    const dx = att.x - def.x, dy = att.y - def.y;
    const [fx, fy] = def.faceDir;
    const along = dx * fx + dy * fy, across = Math.abs(dx * fy - dy * fx);
    return !(along > 0 && across <= along);
  };

  // ---------- champions ----------
  // On every level but the first and the last, one monster is a champion
  // of the cult, with a name, more of everything, a golden glow and a
  // treasure it drops.
  P.makeChampion = function (rng) {
    const pool = this.mobs.filter((m) => m.alive && m.faction === 'monster' && CHAMPIONS[m.mobId] && !m.champion);
    if (!pool.length) return null;
    const m = pool[Math.floor(rng.next() * pool.length)];
    const [name, line] = CHAMPIONS[m.mobId][Math.floor(rng.next() * CHAMPIONS[m.mobId].length)];
    m.champion = true;
    m.name = name;
    m.championLine = line;
    m.maxHp = m.hp = Math.ceil(m.maxHp * 2.5);
    m.attack += 2;
    m.defense += 2;
    m.damageMin += 1;
    m.damageMax += 2;
    m.speed += 1;
    m.xpValue *= 3;
    m.dropsLoot = false;
    return m;
  };
  P.championDrop = function (a) {
    const it = this.rollRandomLoot({ gold: false, potion: false, bonus: 2 });
    if (it && it.item) this.dropLoot({ x: a.x, y: a.y, kind: 'item', item: it.item }, 'mob');
    this.dropLoot({ x: a.x, y: a.y, kind: 'gold', amount: 3 * this.goldDrop() }, 'mob');
    this.float(a, 'Champion slain!', '#ffd84a');
    this.events.push({ type: 'sparkle', x: a.x, y: a.y, n: 18 });
    this.events.push({ type: 'sfx', name: 'chestbusted' });
    this.msg(`${a.name} has fallen.`);
  };

  // ---------- mimics ----------
  // Some chests from the temple on are hungry. They hop every few seconds,
  // for those who watch; opened, one springs up and you get the first move.
  P.markMimics = function (rng) {
    const chests = this.loot.filter((l) => l.kind === 'chest' && l.sprite !== 'chest_legendary' && l.sprite !== 'chest_squire');
    let n = 0;
    for (const l of chests) if (n < 2 && rng.next() < 0.3) {
      l.mimic = true;
      n++;
    }
  };
  P.springMimic = function (l) {
    const { x, y } = l;
    this.removeLoot(l);
    const m = this.spawnMob('Mimic', x, y, this.lrng || R, 'exact');
    if (!m) return;
    // the chest it was, gone red: it no longer looks like any chest
    m.sprite = /^chest_[1-6]$/.test(l.sprite) ? 'mimic_' + l.sprite.slice(6) : l.sprite;
    // stronger the deeper you are
    const k = Math.max(0, (this.levelIndex || 0) - 2);
    m.maxHp = m.hp = m.maxHp + 4 * k;
    m.attack += k;
    m.defense += k;
    m.damageMax += k;
    m.xpValue += 15 * k;
    this.huntTo(m, this.player.x, this.player.y, this.player);
    m.barked = true;
    // it springs up, but you get the first move: fight or run
    m.skipNextTurn = true;
    m.ap = 0;
    this.float(m, 'It\'s a Mimic!', '#ff8040', true);
    this.events.push({ type: 'sfx', name: 'enemy_alert' });
  };
  P.mimicDrop = function (a) {
    for (let k = 0; k < 2; k++) {
      const d = this.rollRandomLoot({ gold: true, potion: true, bonus: 1 });
      if (d) this.dropLoot({ x: a.x, y: a.y, ...d }, 'mob');
    }
  };

  // ---------- your Shadow ----------
  // In the Ashen Court the Blood Priests have made a copy of you. It fights
  // as you would and carries something you'd want.
  P.shapeShadow = function (m) {
    const p = this.player;
    m.sprite = null;
    const held = p.equip && p.equip.WEAPON && !(p.buff('refuse_weapon') > 0) ? weaponKindFor(p.equip.WEAPON.sprite) : '';
    m.playerLook = { sprite: p.sprite, female: p.female, skin: p.skin, weapon: held, shade: 'shadow' };
    m.name = 'Your Shadow';
    // you, exactly: your numbers, your health, your gear and talents, your spells
    for (const k of ['attack', 'defense', 'speed', 'stealth', 'intelligence', 'faith', 'spellResist']) m[k] = p[k] || 0;
    m.damageMin = p.damageMin;
    m.damageMax = p.damageMax;
    m.intrinsic = { ...p.intrinsic };
    m.talentBuffs = { ...(p.talentBuffs || {}) };
    m.equip = {};
    for (const [sl, it] of Object.entries(p.equip || {})) if (it) m.equip[sl] = { ...it, buffs: { ...(it.buffs || {}) } };
    // the same full health as yours, gear and all
    m.maxHp = Math.max(1, p.totalMaxHp - m.buff('life'));
    m.hp = m.maxHp;
    m.spells = p.spells.filter((sp) => sp && !SHADOW_CANT.has(sp.id)).map((sp) => ({ ...sp, points: sp.required, intrinsic: true, locked: false }));
    m.dropsLoot = false;
    return m;
  };
  P.shadowDrop = function (a) {
    const it = this.rollRandomLoot({ gold: false, potion: false, bonus: 3 });
    if (it && it.item) this.dropLoot({ x: a.x, y: a.y, kind: 'item', item: it.item }, 'mob');
    this.float(a, 'It fades...', '#c0a0ff');
  };

  // What you hear as you arrive.
  P.act4Arrive = function () {
    if (this.champion && this.champion.alive) this.msg(`A champion of the cult is here: ${this.champion.name}.`);
    if (this.mobs.some((m) => m.alive && m.trait === 'shadow')) this.msg('Something here looks very like you.');
  };

  // ---------- altar blessings ----------
  // When an altar priest falls, its altar burns gold: whoever stands on it
  // first is healed and blessed.
  P.takeBoon = function () {
    const p = this.player;
    const b = (this.boons || []).find((q) => q.x === p.x && q.y === p.y);
    if (!b) return;
    this.boons = this.boons.filter((q) => q !== b);
    this.heal(p, Math.ceil(0.35 * p.maxHp));
    // +3 attack and defense for 15 of your turns (a timer runs down 60 /
    // speed each of your turns, so it's sized to your speed now); a second
    // altar renews it rather than stacking
    p.timers = p.timers.filter((t) => t.name !== 'Altar\'s Blessing');
    this.addTimer(p, { name: 'Altar\'s Blessing', ticks: Math.floor((15 * 60) / p.speedEff()), buffs: { attack: 3, defense: 3 } });
    this.float(p, 'Altar\'s Blessing!', '#ffd84a');
    this.events.push({ type: 'sparkle', x: p.x, y: p.y, n: 18 });
    this.events.push({ type: 'sfx', name: 'potionequipped' });
  };

  // ---------- the Ashmother ----------
  P.channelers = function () {
    return this.mobs.filter((o) => o.alive && o.trait === 'channel');
  };
  // Each living altar priest takes 15% off the damage she takes.
  P.wardMult = function (b) {
    if (!b || !b.ashmother) return 1;
    return Math.max(0.4, 1 - 0.15 * this.channelers().length);
  };

  // The roost's own monsters: her, asleep on her perch, and a priest at each
  // altar.
  P.act4Level = function (isLast, rng) {
    this.danger = [];
    this.boons = [];
    this.champion = null;
    const li = this.levelIndex || 0;
    if (!isLast) {
      if (li >= 1) this.champion = this.makeChampion(rng);
      if (li >= 2) this.markMimics(rng);
      if (li === 5) {
        // (placed by distance from the way in: you aren't on the map yet)
        const at = this.freeCellFar(rng, 22);
        const sh = at ? this.spawnMob('Shadow', at[0], at[1], rng, 'exact') : null;
        if (sh) this.shapeShadow(sh);
      }
    }
    const r = this.map.roost;
    if (!isLast || !r) return;
    const kinds = ['AltarFlame', 'AltarFlame', 'AltarAsh', 'AltarAsh'];
    r.altars.forEach(([x, y], k) => {
      const m = this.spawnMob(kinds[k], x, y, rng, 'exact');
      if (m) m.altar = [x, y];
    });
    const [bx, by] = r.boss;
    const b = this.spawnMob('Ashmother', bx, by, rng, 'exact');
    if (!b) return;
    this.clearArea(bx - 1, by - 1, bx + 1, by + 1, b);
    b.awake = false;
    b.startX = bx;
    b.startY = by;
    this.boss = b;
    // how deep in the hall each floor tile lies, for the rising lava
    const m = this.map, depth = new Int16Array(m.w * m.h).fill(-1);
    const pillar = new Set(r.pillars.map(([x, y]) => y * m.w + x));
    const q = [];
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        if (!m.passable(x, y)) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !m.passable(x + dx, y + dy) && !pillar.has((y + dy) * m.w + x + dx))) {
          depth[y * m.w + x] = 1;
          q.push(y * m.w + x);
        }
      }
    for (let qi = 0; qi < q.length; qi++) {
      const k = q[qi], x = k % m.w, y = (k / m.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, nk = ny * m.w + nx;
        if (!m.passable(nx, ny) || depth[nk] !== -1) continue;
        depth[nk] = depth[k] + 1;
        q.push(nk);
      }
    }
    r.depth = depth;
    r.pillarHp = r.pillars.map(() => 2);
  };

  // She wakes when you come near her perch, or when her priests or she are hurt.
  P.ashShouldWake = function (m) {
    const p = this.player;
    if (m.hp < m.maxHp) return true;
    if (this.channelers().some((o) => o.hp < o.maxHp)) return true;
    return Math.hypot(p.x - m.x, p.y - m.y) <= 6.5 && this.los(p.x, p.y, m.x, m.y);
  };
  P.ashWake = function (m) {
    const p = this.player;
    m.awake = true;
    m.neverSeen = false;
    this.bossScriptFlag = true;
    this.music(null);
    this.panTo(m, 0.3, 3);
    this.float(m, TAUNTS.wake, '#ffe9b0');
    this.events.push({ type: 'sfx', name: 'fortressgate' });
    for (const o of this.mobs) if (o.alive && o.faction === 'monster') this.huntTo(o, p.x, p.y, p, false);
    this.music('BossTheme', 2);
  };

  P.ashTurn = function (m) {
    const st = m.ash;
    if (!m.awake) {
      if (this.ashShouldWake(m)) this.ashWake(m);
      return;
    }
    if (st.air) return this.ashAirTurn(m);
    // a breath drawn holds for a turn, then goes off
    if (st.breath && st.breath.hold > 0) {
      st.breath.hold--;
      return;
    }
    if (st.breath) return this.ashBreathe(m);
    if (m.has('paralysis')) return;
    const f = m.hp / m.maxHp;
    if ((st.flown === 0 && f <= 0.66) || (st.flown === 1 && f <= 0.33)) return this.ashTakeOff(m);
    if (st.lava) this.ashLavaTick(m);
    st.breathCd--;
    if (st.breathCd <= 0 && this.ashInhale(m)) return;
    // otherwise Xiatol's ways: swipes and steps (never his own fire)
    m.frustration = -50;
    this.dragonTurn(m);
  };

  // Breath: she faces you along the nearer axis and marks a band three wide
  // from her jaws to the first wall (a pillar stops one lane and takes a
  // crack). She holds it a turn and it goes off on the one after, time
  // enough for two steps.
  P.ashInhale = function (m) {
    const p = this.player, map = this.map;
    const dx0 = p.x - m.x, dy0 = p.y - m.y;
    const d = Math.hypot(dx0, dy0);
    if (d < 2 || d > 8.5 || !this.los(m.x, m.y, p.x, p.y)) return false;
    const [dx, dy] = Math.abs(dx0) >= Math.abs(dy0) ? [Math.sign(dx0), 0] : [0, Math.sign(dy0)];
    // you must be inside her band (or close to it)
    const off = dx ? Math.abs(dy0) : Math.abs(dx0);
    if (off > 3) return false;
    const tiles = [], pillars = [];
    for (let k = -1; k <= 1; k++) {
      let x = m.x + 2 * dx + (dy ? k : 0), y = m.y + 2 * dy + (dx ? k : 0);
      for (let n = 0; n < 12; n++) {
        if (!map.inb(x, y)) break;
        if (!map.passable(x, y)) {
          const pi = this.pillarAt(x, y);
          if (pi >= 0) pillars.push(pi);
          break;
        }
        tiles.push([x, y]);
        x += dx;
        y += dy;
      }
    }
    if (!tiles.length) return false;
    this.dragonFace(m, dx, dy);
    m.ash.breath = { tiles, pillars, hold: 1 };
    m.ash.breathCd = R.int(4, 6);
    this.markDanger('breath', tiles);
    this.float(m, this.db.str('POPUP_DRAGONFIRE_1', 'Inhale'), '#ff8040');
    this.events.push({ type: 'sfx', name: 'spellcast' });
    return true;
  };
  P.ashBreathe = function (m) {
    const b = m.ash.breath;
    m.ash.breath = null;
    this.clearDanger('breath');
    this.float(m, this.db.str('POPUP_DRAGONFIRE_2', 'Fire Breath'), '#ff8040');
    this.events.push({ type: 'sfx', name: 'spellcastnegative' });
    const hit = new Set();
    for (const [x, y] of b.tiles) {
      if (R.next() < 0.5) this.events.push({ type: 'smoke', x, y, n: 5 });
      const o = this.actorAt(x, y);
      if (!o || o === m || hit.has(o) || isDragon(o) || !o.alive) continue;
      hit.add(o);
      this.damage(m, o, R.int(5, 8), { spell: true, kind: 'fire' });
    }
    for (const pi of new Set(b.pillars)) this.crackPillar(pi);
    this.updateFov();
  };
  // Slowed, stunned, put to sleep or charmed mid-breath, she chokes on it.
  P.ashInterrupt = function (m, buffs) {
    if (!m.ash || !m.ash.breath) return;
    if (buffs.speed < 0 || buffs.sleep || buffs.charm || buffs.paralysis || buffs.daze) {
      this.float(m, this.db.str('POPUP_INTERRUPTED', 'Interrupted'), '#ff8040');
      m.ash.breath = null;
      this.clearDanger('breath');
    }
  };

  P.pillarAt = function (x, y) {
    const r = this.map.roost;
    if (!r) return -1;
    return r.pillars.findIndex(([px, py], k) => px === x && py === y && r.pillarHp[k] > 0);
  };
  // Two breaths bring a pillar down.
  P.crackPillar = function (k) {
    const r = this.map.roost;
    if (!r || r.pillarHp[k] <= 0) return;
    const [x, y] = r.pillars[k];
    r.pillarHp[k]--;
    this.events.push({ type: 'smoke', x, y, n: 10 });
    if (r.pillarHp[k] > 0) {
      if (this.visible(x, y)) this.events.push({ type: 'text', x, y, text: 'Crack!', color: '#d0c0b0' });
      return;
    }
    this.setTileType(x, y, 'dirt');
    if (r.depth) r.depth[this.map.i(x, y)] = 99;
    this.events.push({ type: 'smoke', x, y, n: 18 });
    this.events.push({ type: 'sfx', name: 'fortressgate', vol: 0.6 });
    if (this.visible(x, y)) this.events.push({ type: 'text', x, y, text: 'Crumbles!', color: '#d0c0b0' });
  };

  // ---------- flight ----------
  // Wounded, she climbs into the smoke. Embers rain where she aims (marked
  // a turn ahead), and then she drops back down, marking where her shadow
  // falls first.
  P.ashTakeOff = function (m) {
    const st = m.ash;
    st.flown++;
    st.breath = null;
    this.clearDanger('breath');
    st.air = { turns: 4, embers: null, landing: null };
    this.float(m, st.flown >= 2 ? TAUNTS.fly2 : TAUNTS.fly1, '#ffe9b0');
    this.msg('She takes flight!');
    this.events.push({ type: 'flyOut', a: m, at: [m.x, m.y], face: m.faceDir });
    this.events.push({ type: 'sfx', name: 'fortressgate' });
    m.x = m.y = -100;
    // the second time, the roost starts to burn
    if (st.flown >= 2 && !st.lava) st.lava = { ring: 0, timer: 2, marked: null };
    // her zealots pour in from the way in while she's up, three of them
    this.ashCallZealots(m, 3);
  };
  P.ashAirTurn = function (m) {
    const a = m.ash.air, p = this.player, map = this.map;
    if (!a) return;
    if (a.embers) {
      for (const [x, y] of a.embers) {
        this.events.push({ type: 'smoke', x, y, n: 6 });
        const o = this.actorAt(x, y);
        if (o && o.alive && !isDragon(o)) this.damage(m, o, R.int(3, 5), { spell: true, kind: 'fire' });
      }
      a.embers = null;
      this.clearDanger('ember');
      this.events.push({ type: 'sfx', name: 'spellcastnegative', vol: 0.6 });
    }
    if (a.landing) return this.ashLand(m);
    if (m.ash.lava) this.ashLavaTick(m);
    a.turns--;
    if (a.turns > 0) {
      const pick = [];
      if (R.next() < 0.7 && map.passable(p.x, p.y)) pick.push([p.x, p.y]);
      for (let tries = 0; pick.length < 8 && tries < 80; tries++) {
        const x = p.x + R.int(-3, 3), y = p.y + R.int(-3, 3);
        if (map.passable(x, y) && !pick.some(([i, j]) => i === x && j === y)) pick.push([x, y]);
      }
      a.embers = pick;
      this.markDanger('ember', pick);
      return;
    }
    // where she comes down: a clear 3x3 three to six tiles from you
    let best = null, n = 0;
    for (let y = 2; y < map.h - 2; y++)
      for (let x = 2; x < map.w - 2; x++) {
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < 2.5 || d > 6.5 || !this.dragonFits(x, y)) continue;
        if (R.next() < 1 / ++n) best = [x, y];
      }
    if (!best) best = [m.startX, m.startY];
    a.landing = best;
    const sq = [];
    for (let j = best[1] - 1; j <= best[1] + 1; j++) for (let i = best[0] - 1; i <= best[0] + 1; i++) sq.push([i, j]);
    this.markDanger('land', sq);
    this.msg('Her shadow falls across the roost!');
  };
  P.ashCallZealots = function (m, n) {
    const r = this.map.roost, map = this.map;
    if (!r) return;
    const cx = r.center[0];
    let got = 0;
    for (let y = map.h - 2; y > map.h / 2 && got < n; y--)
      for (let x = cx - 3; x <= cx + 3 && got < n; x++) {
        if (!map.standable(x, y) || this.actorAt(x, y)) continue;
        const z = this.spawnMob('Zealot', x, y, this.lrng || R, 'exact');
        if (!z) continue;
        z.barked = true;
        this.huntTo(z, this.player.x, this.player.y, this.player, false);
        got++;
      }
    if (got) this.msg(`"${TAUNTS.zealots}" Zealots rush in from below.`);
  };
  P.ashLand = function (m) {
    const st = m.ash, [lx, ly] = st.air.landing;
    st.air = null;
    this.clearDanger('land');
    for (let j = ly - 1; j <= ly + 1; j++)
      for (let i = lx - 1; i <= lx + 1; i++) {
        const o = this.actorAt(i, j);
        if (o && o !== m && o.alive && !isDragon(o)) this.damage(m, o, R.int(6, 9), { kind: 'crush' });
      }
    m.x = lx;
    m.y = ly;
    this.clearArea(lx - 1, ly - 1, lx + 1, ly + 1, m);
    this.dragonFace(m, this.player.x - lx, this.player.y - ly);
    this.events.push({ type: 'flyIn', a: m, delay: 0 });
    this.events.push({ type: 'sfx', name: 'fortressgate' });
    st.breathCd = 2;
    // the first time, two of her brood come down with her
    if (st.flown === 1) {
      const r = this.map.roost;
      for (const [x, y] of r ? r.altars.slice(0, 2) : []) {
        const w = this.spawnMob('Wyrmling', x, y + 2, this.lrng || R);
        if (w) {
          this.huntTo(w, this.player.x, this.player.y, this.player, false);
          this.events.push({ type: 'flyIn', a: w, delay: 0.3 });
        }
      }
    }
    this.updateFov();
  };

  // ---------- the rising lava ----------
  // From her second flight on, every few of her turns the outermost ring of
  // the hall is marked, then turns to lava; whoever stands there is thrown
  // inward, burned.
  P.ashLavaTick = function (m) {
    const L = m.ash.lava, r = this.map.roost, map = this.map;
    if (!L || !r || !r.depth) return;
    if (L.marked) {
      const inner = (x, y) => map.passable(x, y) && !L.marked.some(([i, j]) => i === x && j === y);
      for (const [x, y] of L.marked) {
        // (not under her own body: she'd be stuck in it)
        if (m.x >= 0 && Math.abs(x - m.x) <= 1 && Math.abs(y - m.y) <= 1) continue;
        const o = this.actorAt(x, y);
        if (o && o !== m && o.alive) {
          let to = null, bd = 99;
          for (let j = y - 4; j <= y + 4; j++)
            for (let i = x - 4; i <= x + 4; i++) {
              if (!inner(i, j) || this.actorAt(i, j)) continue;
              const d = Math.hypot(i - x, j - y);
              if (d < bd) [to, bd] = [[i, j], d];
            }
          if (to) {
            this.events.push({ type: 'actorSlide', a: o, from: [o.x, o.y] });
            [o.x, o.y] = to;
          }
          this.damage(m, o, 4, { spell: true, kind: 'fire' });
        }
        this.toLava(x, y);
      }
      L.marked = null;
      L.timer = 5;
      this.clearDanger('lava');
      this.events.push({ type: 'sfx', name: 'fortressgate', vol: 0.7 });
      this.updateFov();
      return;
    }
    if (--L.timer > 0 || L.ring >= 3) return;
    L.ring++;
    const tiles = [];
    for (let k = 0; k < r.depth.length; k++) {
      if (r.depth[k] !== L.ring) continue;
      const x = k % map.w, y = (k / map.w) | 0;
      if (map.passable(x, y)) tiles.push([x, y]);
    }
    if (!tiles.length) return;
    L.marked = tiles;
    this.markDanger('lava', tiles);
    this.msg('The lava is rising!');
  };
  P.toLava = function (x, y) {
    const m = this.map, k = m.i(x, y);
    m.set(x, y, 'pit');
    if (m.walkTile) m.walkTile[k] = 0;
    if (m.fly) m.fly[k] = 1;
    if (m.drop) m.drop[k] = 1;
    const fi = m.ts.families.findIndex((f) => f.t === 'pit');
    if (fi >= 0) {
      const f = m.ts.families[fi];
      const solid = f.s.find((s) => s[0] === 'Solid') || f.s[0];
      m.fam[k] = fi;
      m.gfx[k] = [f.x + solid[1], f.y + solid[2]];
    }
    if (R.next() < 0.4) this.events.push({ type: 'smoke', x, y, n: 4 });
  };
}
