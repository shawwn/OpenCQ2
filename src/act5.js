// Act 5 (experimental): The Proving Grounds. Ours, not the original's.
//
// An act built to try out guarding. Instead of acting you can Parry (turns
// aside blows and arrows) or Absorb (draws in spells), each until your next
// turn; the Silver Order's fighters wind up their big moves where you can
// see them coming, with a count of how many moves you have left. A blow you
// parry staggers its striker and drives it back a step, and you follow it
// in; a spell you absorb flies back at its caster; either one feeds your
// spells. Inside the game it is chapter 6; players see it as
// "Act 5 (experimental)".
import { R } from './rng.js';

export const ACT5 = 6;
export const ACT5_LABEL = 'Act 5 (experimental)';
// Each playtest build of the act has a name, shown on the New adventure
// screen, so it can be talked about.
export const ACT5_BUILD = '5B "Four Colours"';

// The rule sets to try, picked on the New adventure screen.
export const ACT5_MODES = [
  ['tiles', 'Marked Tiles', 'The core: watch the marks, then dodge, guard, or let them hit each other.'],
  ['bubbles', 'Bubbles', 'Guarding takes a quick tap-and-slide pattern, its beat set by the attacks coming at you. All of it: a perfect guard. Less: part of the hit gets through.'],
  ['styles', 'Styles', 'Each class guards its own way: Fighters drive foes back, Thieves slip behind, Pugilists throw, Rangers vault away, Paladins stagger everyone round them, Wizards double what they reflect, Alchemists make it burst.'],
];

// Styles: what each class's guard does, for the screen and the log.
export const STYLE_TEXT = {
  FIGHTER: 'Drive: a parried foe reels back a step and you follow it in.',
  THIEF: 'Slip: you slip round behind a foe you parry, and your next blow on it is a sneak attack.',
  PUGILIST: 'Throw: you throw a foe you parry over your shoulder, onto the tile behind you.',
  RANGER: 'Vault: you spring back two tiles from a foe you parry.',
  CLERIC: 'Bastion: a parry staggers every foe next to you, and mends you a little.',
  WIZARD: 'Mirror: what you absorb flies back twice as hard (a parry only staggers).',
  ALCHEMIST: 'Catalyst: what you absorb bursts where it lands, on everyone next to it too.',
};

const STRINGS = {
  ACT6: ACT5_LABEL,
  C6_YARD: 'THE TRAINING YARD',
  C6_HALL: 'THE HALL OF BLADES',
  C6_MIRROR: 'THE MIRROR HALL',
  C6_ARENA: 'THE ARENA',
  A5_INITIATE: 'Initiate',
  A5_ADEPT: 'Adept',
  A5_BOWMAN: 'Bowman',
  A5_DUELIST: 'Duelist',
  A5_BRUTE: 'Brute',
  A5_BATTLEMAGE: 'Battlemage',
  A5_WARDEN: 'Warden',
  A5_SPELLBLADE: 'Spellblade',
  A5_CHAMPION: 'The Champion',
  SGG_SilverOrder: 'the Silver Order',
};

const DESCRIPTIONS = {
  ProvingIntro: 'Word of the dragonslayer has reached the Silver Order. They have sent you an invitation, sealed in silver: come and be tested.\n\nTheir fighters show you their big moves before they make them. Parry blows, Absorb spells, and make them pay.\n\n(Act 5 is an experiment: new rules, still being tried out.)',
  C6_YARD_ALL: 'Initiates drill in the yard. Every attack is wound up first and marks its tiles; the number over a fighter\'s head counts your moves until it lands (1: before your next one). Yellow: Parry it. Red: nothing stops it, get off the tile.',
  C6_HALL_ALL: 'Yellow marks are blows: Parry them. Blue are spells: Absorb them. Red can\'t be guarded at all: get out of the marked tiles.',
  C6_MIRROR_ALL: 'The Order\'s best. They guard too: don\'t swing into a raised guard.',
  C6_ARENA_ALL: 'The Champion has never lost a bout.',
  ChampionDefeated: 'The Champion kneels and offers you her blade. The Silver Order has never been beaten in its own arena. Until now.',
};

// ---------- the act's tables ----------
const PLOT = [
  // Level, Intro, MapCol, Generator, Tileset, Propset, W, H, Out, En, Ex, Vision, Music, Enemies, special count, special pack, loot, chests, chest type, loot level, spells, shop %
  [1, 'C6_YARD', 2, 'MonasteryExt', 'Mountain', 'Mountain', 48, 32, 1, 3, 0, 85, 'MainThemeFive', 12, 0, '', 8, 5, 2, 2, 1, 40],
  [2, 'C6_HALL', 2, 'MonasteryInt', 'Mountain', 'Mountain', 48, 32, 1, 0, 0, 80, 'MainThemeFive', 14, 0, '', 9, 5, 3, 3, 1, 70],
  [3, 'C6_MIRROR', 5, 'Palace1', 'Palace', 'Palace', 48, 32, 1, 0, 0, 80, 'MainThemeSix', 15, 0, '', 9, 6, 4, 4, 1, 80],
  [4, 'C6_ARENA', 5, 'ProvingArena', 'Palace', 'Palace', 25, 21, 0, 0, 0, 100, 'MainThemeFour', 0, 0, '', 0, 0, 5, 5, 0, 0],
];
const PLOT_FIELDS = ['Level', 'Intro', 'MapCol', 'Generator', 'Tileset', 'Propset', 'Width', 'Height', 'Outdoors', 'EntranceSprite', 'ExitSprite', 'Vision', 'Music', 'EnemyCount', 'SpecialPack1Count', 'SpecialPack1ID', 'LootCount', 'ChestCount', 'ChestType', 'LootLevel', 'SpellCount', 'ShopPercentage'];

// MobID, sprite, name, behaviour, atk, def, res, spd, int, fth, hp min, hp max, dmg min, dmg max, xp, loyalty, spyglass group, outcome
const MOBS = [
  ['A5Initiate', 'act5_initiate', 'A5_INITIATE', 'Normal', 9, 8, 0, 8, 6, 8, 5, 7, 1, 3, 12, 5, 'SilverOrder', 'attack'],
  ['A5Adept', 'act5_adept', 'A5_ADEPT', 'Ranged', 8, 7, 1, 8, 12, 10, 6, 8, 1, 3, 14, 5, 'SilverOrder', 'spellResist'],
  ['A5Bowman', 'act5_bowman', 'A5_BOWMAN', 'Ranged', 9, 8, 0, 8, 8, 8, 6, 8, 1, 3, 14, 5, 'SilverOrder', 'defense'],
  ['A5Duelist', 'act5_duelist', 'A5_DUELIST', 'Normal', 11, 10, 1, 9, 8, 10, 8, 11, 2, 4, 30, 10, 'SilverOrder', 'critBoost'],
  ['A5Brute', 'act5_brute', 'A5_BRUTE', 'Normal', 11, 8, 0, 7, 4, 8, 14, 18, 2, 4, 36, 10, 'SilverOrder', 'defense'],
  ['A5Battlemage', 'act5_battlemage', 'A5_BATTLEMAGE', 'Ranged', 9, 9, 2, 8, 14, 12, 6, 8, 2, 3, 32, 10, 'SilverOrder', 'spellResist'],
  ['A5Warden', 'act5_warden', 'A5_WARDEN', 'Normal', 11, 13, 1, 8, 8, 10, 12, 15, 2, 4, 40, 15, 'SilverOrder', 'critBoost'],
  ['A5Spellblade', 'act5_spellblade', 'A5_SPELLBLADE', 'Normal', 12, 11, 2, 9, 12, 10, 10, 13, 2, 4, 44, 15, 'SilverOrder', 'spellResist'],
  ['A5Champion', 'act5_champion', 'A5_CHAMPION', 'Normal', 14, 13, 2, 9, 14, 12, 42, 46, 2, 4, 0, 1000, 'SilverOrder', 'critBoost'],
];

// Each fighter's routine: once you're in its reach it makes these moves in
// turn, round and round (it walks to you, or keeps its distance, without
// using one up). Every attack is wound up first, and marks the tiles it will
// hit: when it lands it hits whoever stands there then, friend or foe.
// Yellow marks are blows (Parry stops them), blue are spells (Absorb stops
// them), red are heavy attacks that nothing stops: get off those tiles.
//   cut (yellow): the tile in front of it
//   smash (red): the tile in front of it
//   cleave (yellow): the tile in front and the two beside that one
//   sweep (red): the same three
//   lunge (yellow): two tiles straight ahead (it reaches you from two away)
//   pierce (red): three tiles straight ahead
//   shot (yellow): an arrow along a line through you; the first one in the way takes it
//   bolt (blue): a spell, the same
//   burst (red): a blast on the tile you stand on and the eight round it
//   slam (red): every tile round it
//   hexcut (yellow and blue): a cut with a spell behind it: one guard stops only half
//   seek (purple): can't be dodged: it follows you (a fighter dashes up to
//     four tiles to you, a caster's or archer's homes in); either guard stops it
//   guard: raises its own guard against blows until its next turn
// wind: how many of its turns a wind-up takes (red ones take two unless
// winds says otherwise); mult: how hard the move hits, in its ordinary
// blows; range: for arrows, bolts and bursts.
export const KINDS = {
  A5Initiate: { moves: ['cut', 'smash', 'cut', 'seek'], mult: 2, seek: 'Pinning Thrust' },
  A5Adept: { moves: ['bolt', 'burst', 'seek'], mult: 2, range: 6, seek: 'Seeker Bolt' },
  A5Bowman: { moves: ['shot', 'pierce', 'seek'], mult: 2, range: 7, seek: 'Aimed Shot' },
  A5Duelist: { moves: ['lunge', 'guard', 'pierce', 'seek'], mult: 2, seek: 'Fleche' },
  A5Brute: { moves: ['slam', 'cut', 'seek'], mult: 2.5, seek: 'Grab' },
  A5Battlemage: { moves: ['bolt', 'burst', 'seek'], mult: 3, range: 7, winds: { bolt: 2 }, seek: 'Chain Lightning' },
  A5Warden: { moves: ['guard', 'cleave', 'sweep', 'seek'], mult: 2, seek: 'Shield Charge' },
  A5Spellblade: { moves: ['hexcut', 'bolt', 'smash', 'seek'], mult: 2.5, range: 4, seek: 'Hex' },
  // the Champion, in three bouts as she tires (see a5Champion)
  A5Champion: { moves: ['cut', 'smash', 'lunge', 'guard', 'seek'], mult: 2, seek: 'Champion\'s Mark' },
};
const CHAMPION_BOUTS = [
  { moves: ['cut', 'smash', 'lunge', 'guard', 'seek'], mult: 2, seek: 'Champion\'s Mark' },
  { moves: ['cleave', 'bolt', 'sweep', 'guard', 'seek', 'lunge'], mult: 2, range: 5, seek: 'Champion\'s Mark' },
  { moves: ['hexcut', 'slam', 'seek', 'burst', 'pierce', 'guard'], mult: 2.5, range: 5, winds: { slam: 1, pierce: 1 }, seek: 'Champion\'s Mark' },
];
// ranged fighters' purple moves fly; the rest dash to you
const SEEK_RANGED = new Set(['A5Adept', 'A5Bowman', 'A5Battlemage', 'A5Spellblade']);
const CHAMPION_LINES = {
  arrive: 'Show me what the dragons taught you.',
  bout2: 'Initiates! Watch closely.',
  bout3: 'Enough sparring.',
};

const MOVE_KIND = { seek: 'seek', cut: 'blow', cleave: 'blow', lunge: 'blow', shot: 'blow', bolt: 'spell', hexcut: 'mixed', smash: 'heavy', sweep: 'heavy', pierce: 'heavy', burst: 'heavy', slam: 'heavy' };

const PACKS = {
  A5Initiates: [[50, 'A5Initiate'], [35, 'A5Initiate', 'A5Initiate'], [15, 'A5Initiate', 'A5Initiate', 'A5Initiate']],
  A5Adepts: [[60, 'A5Adept'], [40, 'A5Adept', 'A5Initiate']],
  A5Bowmen: [[60, 'A5Bowman'], [40, 'A5Bowman', 'A5Initiate']],
  A5Drill: [[40, 'A5Initiate', 'A5Adept'], [30, 'A5Initiate', 'A5Bowman'], [30, 'A5Initiate', 'A5Initiate', 'A5Adept']],
  A5Duelists: [[60, 'A5Duelist'], [40, 'A5Duelist', 'A5Initiate']],
  A5Brutes: [[60, 'A5Brute'], [40, 'A5Brute', 'A5Adept']],
  A5Mages: [[50, 'A5Battlemage'], [50, 'A5Battlemage', 'A5Initiate']],
  A5Mixed: [[30, 'A5Duelist', 'A5Adept'], [30, 'A5Brute', 'A5Bowman'], [20, 'A5Duelist', 'A5Battlemage'], [20, 'A5Brute', 'A5Initiate', 'A5Initiate']],
  A5Wardens: [[50, 'A5Warden'], [50, 'A5Warden', 'A5Adept']],
  A5Spellblades: [[60, 'A5Spellblade'], [40, 'A5Spellblade', 'A5Bowman']],
  A5Elite: [[30, 'A5Warden', 'A5Battlemage'], [30, 'A5Spellblade', 'A5Duelist'], [20, 'A5Warden', 'A5Brute'], [20, 'A5Spellblade', 'A5Battlemage']],
};

const PLOT_PACKS = {
  1: [[300, 'A5Initiates'], [200, 'A5Adepts'], [150, 'A5Bowmen'], [250, 'A5Drill']],
  2: [[150, 'A5Initiates'], [200, 'A5Duelists'], [150, 'A5Brutes'], [100, 'A5Mages'], [250, 'A5Mixed'], [100, 'A5Drill']],
  3: [[150, 'A5Wardens'], [150, 'A5Spellblades'], [150, 'A5Mages'], [200, 'A5Mixed'], [250, 'A5Elite']],
};

// Adds the act to the tables read from the SWF, after the original's rows.
export function patchAct5(db) {
  for (const [k, v] of Object.entries(STRINGS)) if (!db.strings.has(k)) db.strings.set(k, v);
  for (const [k, v] of Object.entries(DESCRIPTIONS)) if (!db.descriptions.has(k)) db.descriptions.set(k, v);
  if (db.plot.some((r) => r.Chapter === ACT5)) return;
  for (const row of PLOT) {
    const r = { Chapter: ACT5 };
    PLOT_FIELDS.forEach((f, k) => (r[f] = row[k]));
    db.plot.push(r);
  }
  for (const m of MOBS) {
    const [MobID, Sprite, NameID, Behaviour, Attack, Defense, SpellResist, Speed, Intelligence, Faith, VitalityMin, VitalityMax, DamageMin, DamageMax, XP, Loyalty, SpyglassGroup, SpyglassOutcome] = m;
    const r = { MobID, Weight: 1, Sprite, NameID, Behaviour, Attack, Defense, SpellResist, Speed, Intelligence, Faith, VitalityMin, VitalityMax, DamageMin, DamageMax, XP, Loyalty, SpyglassGroup, SpyglassOutcome, Spell1: '', Spell2: '', Spell3: '', Trait: 'a5' };
    db.mobs.push(r);
    if (!db.mobsById.has(MobID)) db.mobsById.set(MobID, []);
    db.mobsById.get(MobID).push(r);
    if (!db.mobsBySprite.has(Sprite)) db.mobsBySprite.set(Sprite, r);
  }
  for (const [PackID, variants] of Object.entries(PACKS)) {
    db.mobpacks.set(PackID, variants.map(([Weight, ...ids]) => {
      const r = { PackID, Weight };
      for (let k = 1; k <= 5; k++) r['MobID' + k] = ids[k - 1] || '';
      return r;
    }));
  }
  for (const [lvl, list] of Object.entries(PLOT_PACKS)) {
    db.plotpacks.set(ACT5 + ':' + lvl, list.map(([Weight, PackID]) => ({ Chapter: ACT5, Level: Number(lvl), Weight, PackID })));
  }
}

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const MOVE_TEXT = {
  seek: 'its purple move',
  cut: 'cut',
  smash: 'smash',
  sweep: 'sweep',
  pierce: 'pierce',
  burst: 'burst',
  hexcut: 'hex cut',
  cleave: 'cleave',
  lunge: 'lunge',
  bolt: 'spell bolt',
  shot: 'arrow',
  slam: 'slam',
  guard: 'raises its guard',
};
const COLOR = { blow: '#f0c020', spell: '#4f9dff', heavy: '#ff4a3a', seek: '#c070ff' };

export function installAct5(Game) {
  const P = Game.prototype;

  P.isAct5 = function () {
    return this.chapter === ACT5 && !this.isTower;
  };

  // ---------- the act's monsters: their traits wrap Act 4's ----------
  const baseSpawn = P.traitSpawn, baseTurn = P.traitTurn, baseText = P.traitText, baseHit = P.traitHit, baseDeath = P.traitDeath;
  P.traitSpawn = function (m) {
    if (m.trait !== 'a5') return baseSpawn.call(this, m);
    m.a5 = KINDS[m.mobId] || KINDS.A5Initiate;
    m.a5i = 0;
    m.windup = null;
    m.guardUp = null;
  };
  P.traitTurn = function (m) {
    if (m.trait !== 'a5') return baseTurn.call(this, m);
    return this.a5Turn(m);
  };
  P.traitText = function (m) {
    if (m.trait !== 'a5') return baseText.call(this, m);
    const k = m.a5 || KINDS[m.mobId];
    if (!k) return '';
    const parts = k.moves.map((mv) => MOVE_TEXT[mv]);
    const big = k.moves.filter((mv) => mv !== 'guard');
    const lines = [`Routine, in your reach: ${parts.join(', then ')}${k.moves.length > 1 ? ', and again' : ', again and again'}.`];
    for (const mv of new Set(big)) {
      const w = (k.winds && k.winds[mv]) || k.wind || (MOVE_KIND[mv] === 'heavy' ? 2 : 1);
      const what = { seek: `Its ${k.seek || 'seeking strike'} (purple) can't be dodged: it ${SEEK_RANGED.has(m.mobId) ? 'homes in on you' : 'dashes to you, up to four tiles'}`, smash: 'Its smash (red) hits the tile in front of it', sweep: 'Its sweep (red) hits the tile in front and both beside it', pierce: 'Its pierce (red) runs three tiles straight ahead', burst: 'Its burst (red) blasts the tile you stand on and the eight round it', hexcut: 'Its hex cut is a blow and a spell at once, on the tile in front of it', cut: 'Its cut (yellow) hits the tile in front of it', cleave: 'Its cleave (yellow) hits the tile in front and both beside it', lunge: 'Its lunge (yellow) hits two tiles straight ahead', bolt: 'Its bolt (blue) flies along a line through you', shot: 'Its arrow (yellow) flies along a line through you', slam: 'Its slam (red) hits every tile round it' }[mv];
      const answer = { seek: 'Either guard stops it.', smash: 'Nothing stops it: step off the tile.', sweep: 'Nothing stops it: step out of the way.', pierce: 'Nothing stops it: step off the line.', burst: 'Nothing stops it: get two tiles away.', hexcut: 'One guard stops only its half: get out of the way, or choose which half to take.', cut: 'Parry it and it staggers back a step; you follow.', cleave: 'Parry it and it staggers back a step; you follow.', lunge: 'Parry it up close and it staggers back a step; you follow.', bolt: 'Absorb it and it flies back the way it came.', shot: 'Parry it and it flies back the way it came.', slam: 'No guard stops it.' }[mv];
      lines.push(`${what}, ${k.mult} times as hard as an ordinary blow, wound up ${w === 1 ? 'a turn' : w + ' turns'} ahead.${mv === 'seek' ? '' : ' It hits whoever stands in the marked tiles when it lands, its friends too.'} ${answer}`);
    }
    if (k.moves.includes('guard')) lines.push('Its raised guard turns aside your blows until its next turn, staggering you back. Wait it out instead and it is left open: it loses a turn, and your next blow on it lands hard.');
    lines.push('Any wound-up attack that hits nothing leaves it off balance for a turn.');
    return lines.join(' ');
  };
  if (baseHit) P.traitHit = function (att, def, dmg) {
    if (att.trait === 'a5' || def.trait === 'a5') return;
    return baseHit.call(this, att, def, dmg);
  };
  if (baseDeath) P.traitDeath = function (src, a) {
    if (a.trait === 'a5') {
      this.clearDanger('a5w' + a.id);
      return;
    }
    return baseDeath.call(this, src, a);
  };

  // The foe it's after, and whether it can see it now (no side effects).
  P.a5Target = function (m) {
    if (m.aware < 1 || m.neverSeen) return null;
    const t = this.closestEnemy(m);
    if (!t || t.has('invisible')) return null;
    if (t === this.player && !this.visible(m.x, m.y)) return null;
    return t;
  };

  // The tiles a move would hit, aimed at (tx, ty), or null when it can't be
  // aimed there from where it stands.
  P.a5Tiles = function (m, move, tx, ty) {
    const dx = tx - m.x, dy = ty - m.y, ad = Math.abs(dx) + Math.abs(dy);
    const open = (x, y) => this.map.inb(x, y) && this.map.passable(x, y);
    if (move === 'cut' || move === 'smash' || move === 'hexcut' || move === 'guard') return ad === 1 ? [[tx, ty]] : null;
    if (move === 'seek') {
      if (SEEK_RANGED.has(m.mobId)) {
        const r = (m.a5 && m.a5.range) || 6;
        return ad >= 2 && ad <= r && this.los(m.x, m.y, tx, ty) ? [[tx, ty]] : null;
      }
      return ad >= 1 && ad <= 3 ? [[tx, ty]] : null;
    }
    if (move === 'cleave' || move === 'sweep') {
      if (ad !== 1) return null;
      // the tile in front and the two beside it
      return [[tx, ty], [tx + dy, ty + dx], [tx - dy, ty - dx]].filter(([x, y]) => open(x, y));
    }
    if (move === 'lunge') {
      if (!(dx === 0 || dy === 0) || ad < 1 || ad > 2) return null;
      const sx = Math.sign(dx), sy = Math.sign(dy);
      if (!open(m.x + sx, m.y + sy)) return null;
      if (ad === 2 && this.actorAt(m.x + sx, m.y + sy)) return null;
      return [[m.x + sx, m.y + sy], [m.x + 2 * sx, m.y + 2 * sy]].filter(([x, y]) => open(x, y));
    }
    if (move === 'pierce') {
      if (!(dx === 0 || dy === 0) || ad < 1 || ad > 2) return null;
      const sx = Math.sign(dx), sy = Math.sign(dy), out = [];
      for (let k = 1; k <= 3; k++) {
        if (!open(m.x + k * sx, m.y + k * sy)) break;
        out.push([m.x + k * sx, m.y + k * sy]);
      }
      return out;
    }
    if (move === 'burst') {
      const r = (m.a5 && m.a5.range) || 6;
      if (ad > r || ad < 2 || !this.los(m.x, m.y, tx, ty)) return null;
      return [[0, 0], ...RING].map(([ex, ey]) => [tx + ex, ty + ey]).filter(([x, y]) => open(x, y) && !(x === m.x && y === m.y));
    }
    if (move === 'slam') {
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return null;
      return RING.map(([ex, ey]) => [m.x + ex, m.y + ey]).filter(([x, y]) => open(x, y));
    }
    // bolts and arrows: a straight line through where you stand, on to the
    // end of its range or the first wall; it hits the first one in its way
    const r = (m.a5 && m.a5.range) || 6;
    // (not point-blank: up close it has to back off first)
    if (ad > r || ad < 2 || !this.los(m.x, m.y, tx, ty)) return null;
    const line = [];
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    for (let k = 1; k <= r + 2 && line.length < r; k++) {
      const x = m.x + Math.round((dx * k) / n), y = m.y + Math.round((dy * k) / n);
      if (!open(x, y)) break;
      // (it won't loose one through a friend standing in the way)
      const a = this.actorAt(x, y);
      if (a && k < n && this.factionOf(a) === this.factionOf(m)) return null;
      line.push([x, y]);
    }
    return line.some(([x, y]) => x === tx && y === ty) ? line : null;
  };

  P.a5Drop = function (m) {
    if (!m.windup) return;
    this.clearDanger('a5w' + m.id);
    m.windup = null;
  };

  // Its turn: true when it used it. Anything else (walking to you, keeping
  // its distance, wandering, being staggered or scared) is left to the
  // usual monster turn.
  P.a5Turn = function (m) {
    // a guard nobody swung into: it lowers it, open, and spends this turn
    // finding its feet (your next blow on it lands hard)
    if (m.guardUp && !m.guardHit && !m.skipNextTurn) {
      m.guardUp = null;
      m.a5Exposed = true;
      if (this.visible(m.x, m.y)) this.float(m, 'Open!', '#b0ffb0');
      return true;
    }
    m.guardUp = null;
    m.guardHit = false;
    if (m.skipNextTurn || m.has('paralysis') || m.has('fear') || m.has('blind') || m.has('daze') || m.has('taunt')) {
      this.a5Drop(m);
      return false;
    }
    if (m.windup) {
      const w = m.windup;
      this.perceive(m);
      // a fast fighter still lets you see it coming: it holds its wind-up
      // until you've had a move since it began
      if (this.turns <= w.at) return true;
      if (w.left > 1) {
        w.left--;
        return true;
      }
      this.a5Release(m);
      return true;
    }
    const t = this.a5Target(m);
    if (!t) return false;
    if (m.mobId === 'A5Champion') this.a5Champion(m);
    const k = m.a5;
    // the next move of its routine it can make from here (one it can't is
    // passed over); none, and it walks to you or backs off instead
    let move = null, tiles = null;
    for (let j = 0; j < k.moves.length && !tiles; j++) {
      move = k.moves[(m.a5i + j) % k.moves.length];
      tiles = this.a5Tiles(m, move, t.x, t.y);
      if (tiles && !tiles.length) tiles = null;
      if (tiles) m.a5i += j + 1;
    }
    if (!tiles) return false;
    this.perceive(m);
    this.alertPackmates(m, t);
    if (t.x !== m.x) m.facing = Math.sign(t.x - m.x);
    if (move === 'guard') {
      m.guardUp = 'blow';
      if (this.visible(m.x, m.y)) this.float(m, 'Guard', '#d8e4f0');
      return true;
    }
    const kind = MOVE_KIND[move];
    const wind = (k.winds && k.winds[move]) || k.wind || (kind === 'heavy' ? 2 : 1);
    m.windup = { move, kind, left: wind, mult: k.mult || 2, at: this.turns, tiles };
    // a purple move follows whoever it's aimed at
    if (kind === 'seek') {
      m.windup.target = t;
      m.windup.name = k.seek || 'Seeking Strike';
      if (this.visible(m.x, m.y)) this.float(m, m.windup.name, COLOR.seek);
    }
    this.markDanger('a5w' + m.id, tiles.map(([x, y]) => [x, y]));
    for (const d of this.danger) if (d.src === 'a5w' + m.id) d.kind = kind;
    if (this.visible(m.x, m.y)) {
      this.events.push({ type: 'sfx', name: kind === 'spell' ? 'spellcast' : 'enemy_alert', vol: this.farVol(m.x, m.y) });
      this.events.push({ type: 'startle', a: m });
    }
    return true;
  };

  // A wound-up attack that hit nothing leaves it off balance: it loses its
  // next turn.
  P.a5Whiff = function (m) {
    if (!m.alive) return;
    m.skipNextTurn = true;
    if (this.visible(m.x, m.y)) {
      this.float(m, 'Off balance!', '#ffb040');
      this.events.push({ type: 'miss', a: m, d: m });
    }
  };

  // A purple move: it finds whoever it was aimed at, wherever they went (a
  // fighter dashes to them, up to four tiles; a bolt or arrow homes in),
  // and either guard stops it.
  P.a5Seek = function (m, w) {
    const t = w.target;
    if (!t || !t.alive) return this.a5Whiff(m);
    const ranged = SEEK_RANGED.has(m.mobId);
    if (ranged) {
      const r = ((m.a5 && m.a5.range) || 6) + 2;
      if (Math.abs(t.x - m.x) + Math.abs(t.y - m.y) > r || !this.los(m.x, m.y, t.x, t.y)) return this.a5Whiff(m);
      const spellish = m.mobId !== 'A5Bowman';
      this.events.push({ type: 'ball', from: [m.x, m.y], to: [t.x, t.y], colors: ['#e0b0ff', '#c070ff', '#7020c0'] });
      const dmg = this.a5Roll(m, w.mult);
      if (t.isPlayer && t.guard && t.guardQ >= 1) {
        this.float(t, 'Guarded!', COLOR.seek, true);
        this.events.push({ type: 'ball', from: [t.x, t.y], to: [m.x, m.y], colors: ['#ffffff', '#e0b0ff', '#c070ff'] });
        this.a5Reflect(t, m, dmg, spellish);
        this.a5Guarded(t, m);
        return;
      }
      const left = t.isPlayer && t.guard ? Math.round(dmg * (1 - (t.guardQ || 0))) : dmg;
      if (left > 0) this.damage(m, t, left);
      return;
    }
    // dash to a tile next to it, if not there already
    if (Math.abs(t.x - m.x) + Math.abs(t.y - m.y) > 1) {
      const spots = ORTHO.map(([dx, dy]) => [t.x + dx, t.y + dy]).filter(([x, y]) => this.map.standable(x, y) && !this.actorAt(x, y));
      spots.sort((a, b) => Math.abs(a[0] - m.x) + Math.abs(a[1] - m.y) - (Math.abs(b[0] - m.x) + Math.abs(b[1] - m.y)));
      const spot = spots.find(([x, y]) => {
        const path = this.findPath(m, m.x, m.y, x, y, 400);
        return path && path.length && path.length <= 4;
      });
      if (!spot) return this.a5Whiff(m);
      const from = [m.x, m.y];
      [m.x, m.y] = spot;
      this.events.push({ type: 'actorSlide', a: m, from });
    }
    if (t.x !== m.x) m.facing = Math.sign(t.x - m.x);
    if (t.isPlayer && t.guard === 'spell' && t.guardQ >= 1) {
      // an absorb holds it too, without the riposte
      this.float(t, 'Guarded!', COLOR.seek, true);
      this.stagger(m);
      this.a5Guarded(t, m);
      return;
    }
    this.attack(m, t, { autoHit: true, mult: w.mult, a5: 'seek', anyGuard: true });
  };

  // How hard a wound-up move hits.
  P.a5Roll = function (m, mult) {
    return Math.max(1, Math.round(R.int(m.damageMin, m.damageMax) * mult));
  };

  // The wound-up move lands on its marked tiles, on whoever stands there now.
  P.a5Release = function (m) {
    const w = m.windup;
    this.clearDanger('a5w' + m.id);
    m.windup = null;
    const p = this.player;
    if (w.kind === 'seek') return this.a5Seek(m, w);
    if (w.kind === 'heavy') {
      for (const [x, y] of w.tiles) {
        if (this.visible(x, y)) this.events.push({ type: 'smoke', x, y, n: 3 });
        const a = this.actorAt(x, y);
        if (a && a !== m && a.alive) this.damage(m, a, this.a5Roll(m, w.mult));
      }
      this.events.push({ type: 'sfx', name: ['combat_metal_crit1', 'combat_metal_crit2'], vol: this.farVol(m.x, m.y) });
      if (!w.tiles.some(([x, y]) => this.actorAt(x, y) && this.actorAt(x, y) !== m)) this.a5Whiff(m);
      return;
    }
    if (w.kind === 'mixed') {
      // half a blow, half a spell: a guard stops its half, the rest lands
      const a = this.actorAt(w.tiles[0][0], w.tiles[0][1]);
      if (!a || a === m || !a.alive) return this.a5Whiff(m);
      const half = w.mult / 2;
      if (a.isPlayer && a.guard === 'spell' && a.guardQ < 1) {
        const left = this.a5Roll(m, half * (1 - a.guardQ));
        if (left > 0) this.damage(m, a, left);
        if (m.alive) this.attack(m, a, { autoHit: true, mult: half, a5: 'hexcut' });
        return;
      }
      if (a.isPlayer && a.guard === 'spell') {
        this.float(a, 'Absorbed!', COLOR.spell, true);
        this.events.push({ type: 'ball', from: [a.x, a.y], to: [m.x, m.y], colors: ['#ffffff', '#9fd0ff', '#4f9dff'] });
        this.a5Reflect(a, m, this.a5Roll(m, half), true);
        this.a5Guarded(a, m);
        if (m.alive) this.attack(m, a, { autoHit: true, mult: half, a5: 'hexcut' });
        return;
      }
      this.attack(m, a, { autoHit: true, mult: half, a5: 'hexcut' });
      if (a.alive && m.alive) {
        this.events.push({ type: 'ball', from: [m.x, m.y], to: [a.x, a.y], colors: ['#9fd0ff', '#4f9dff', '#2050ff'] });
        this.damage(m, a, this.a5Roll(m, half));
      }
      return;
    }
    if (w.kind === 'blow' && w.move !== 'shot') {
      let any = false;
      for (const [x, y] of w.tiles) {
        const a = this.actorAt(x, y);
        if (!a || a === m || !a.alive) continue;
        any = true;
        this.attack(m, a, { autoHit: true, mult: w.mult, a5: w.move });
        if (!m.alive) return;
      }
      if (!any) this.a5Whiff(m);
      return;
    }
    // a bolt or an arrow: the first one in its line takes it
    const spell = w.kind === 'spell';
    const hit = w.tiles.map(([x, y]) => this.actorAt(x, y)).find((a) => a && a !== m && a.alive);
    const end = hit ? [hit.x, hit.y] : w.tiles[w.tiles.length - 1];
    this.events.push({ type: 'ball', from: [m.x, m.y], to: end, colors: spell ? ['#9fd0ff', '#4f9dff', '#2050ff'] : ['#e8e0d0', '#b0a080', '#806040'] });
    if (!hit) return this.a5Whiff(m);
    let dmg = this.a5Roll(m, w.mult);
    if (hit.isPlayer && hit.guard === (spell ? 'spell' : 'blow') && hit.guardQ < 1) {
      // Bubbles: played partly, the guard only takes some of it
      this.float(hit, hit.guardQ > 0 ? 'Partly guarded' : 'Missed the guard', '#d8c890', true);
      dmg = Math.max(hit.guardQ > 0 ? 0 : 1, Math.round(dmg * (1 - hit.guardQ)));
      if (dmg > 0) this.damage(m, hit, dmg);
      return;
    }
    if (hit.isPlayer && hit.guard === (spell ? 'spell' : 'blow')) {
      {
        // back the way it came, into the first one in its way
        this.float(hit, spell ? 'Absorbed!' : 'Deflected!', spell ? COLOR.spell : '#e8e0d0', true);
        const back = [];
        const n = Math.max(Math.abs(m.x - hit.x), Math.abs(m.y - hit.y));
        for (let k = 1; k <= n; k++) back.push([hit.x + Math.round(((m.x - hit.x) * k) / n), hit.y + Math.round(((m.y - hit.y) * k) / n)]);
        const victim = back.map(([x, y]) => this.actorAt(x, y)).find((a) => a && a !== hit && a.alive) || null;
        this.events.push({ type: 'ball', from: [hit.x, hit.y], to: victim ? [victim.x, victim.y] : back[back.length - 1], colors: spell ? ['#ffffff', '#9fd0ff', '#4f9dff'] : ['#ffffff', '#e8e0d0', '#b0a080'] });
        if (victim) this.a5Reflect(hit, victim, dmg, spell);
      }
      this.a5Guarded(hit, m);
      return;
    }
    this.damage(m, hit, dmg);
  };

  // ---------- your guard ----------
  P.raiseGuard = function (kind, quality = 1) {
    if (!this.isAct5()) return false;
    const p = this.player;
    p.guard = kind;
    // Bubbles: how much of its pattern you hit (1: all of it)
    p.guardQ = quality == null ? 1 : quality;
    p.lastTile = [p.x, p.y];
    this.float(p, kind === 'blow' ? 'Parry' : 'Absorb', kind === 'blow' ? '#d8e4f0' : '#9fd0ff', true);
    this.events.push({ type: 'sfx', name: kind === 'blow' ? 'swing' : 'spellcharge' });
    return true;
  };

  // A guard that did its job: every spell you know gains a third of a charge.
  P.a5Guarded = function (p, from) {
    for (const s of p.spells) if (s && s.required > 0) s.points = Math.min(s.required, s.points + Math.ceil(s.required / 3));
    this.a5Stats = this.a5Stats || { guarded: 0, hurt: 0 };
    this.a5Stats.guarded++;
  };

  // A guarded bolt or arrow come back: Styles' Wizard doubles it, and its
  // Alchemist makes it burst on everyone next to where it lands.
  P.a5Reflect = function (p, victim, dmg, spell) {
    const style = this.a5Mode === 'styles' && spell ? p.classId : '';
    if (style === 'WIZARD') dmg *= 2;
    const hitList = [victim];
    if (style === 'ALCHEMIST') {
      for (const [ox, oy] of RING) {
        const o = this.actorAt(victim.x + ox, victim.y + oy);
        if (o && o !== p && o.alive && !hitList.includes(o)) hitList.push(o);
      }
      if (this.visible(victim.x, victim.y)) this.events.push({ type: 'sparkle', x: victim.x, y: victim.y, n: 14 });
    }
    for (const o of hitList) if (o.alive) this.damage(p, o, dmg);
  };

  // The wound-up attacks that would meet your guard of this kind before
  // your next move: on your tile, or the first one in their line.
  P.a5Incoming = function (kind) {
    const p = this.player;
    return this.mobs.filter((m) => {
      const w = m.alive && m.windup;
      if (!w || this.a5Eta(m) !== 1) return false;
      if (!(w.kind === kind || w.kind === 'mixed')) return false;
      if (w.move === 'bolt' || w.move === 'shot') {
        const first = w.tiles.find(([x, y]) => this.actorAt(x, y) && this.actorAt(x, y) !== m);
        return first && first[0] === p.x && first[1] === p.y;
      }
      return w.tiles.some(([x, y]) => x === p.x && y === p.y);
    });
  };

  // Called from attack(): true when a raised guard turned the blow aside;
  // a number (Bubbles, a guard played partly) for the share that gets through.
  P.guardBlocks = function (att, def) {
    if (!this.isAct5()) return false;
    const adjacent = Math.abs(att.x - def.x) + Math.abs(att.y - def.y) === 1;
    if (def.isPlayer && def.guard === 'blow' && def.guardQ < 1) {
      this.float(def, def.guardQ > 0 ? 'Partly parried' : 'Missed the parry', '#d8c890', true);
      return 1 - def.guardQ;
    }
    if (def.isPlayer && def.guard === 'blow') {
      this.float(def, 'Parried!', '#d8e4f0', true);
      this.events.push({ type: 'block', a: att, d: def });
      if (adjacent) this.riposte(def, att);
      this.a5Guarded(def, att);
      return true;
    }
    if (def.kind === 'mob' && def.guardUp === 'blow' && adjacent) {
      def.guardHit = true;
      this.float(def, 'Parried!', '#d8e4f0', true);
      this.events.push({ type: 'block', a: att, d: def });
      this.riposte(def, att);
      return true;
    }
    return false;
  };

  // The parried striker reels back a step and the parrier follows it in;
  // if something stands behind it they crash together, and both lose a turn.
  P.riposte = function (by, att) {
    this.stagger(att);
    if (att.big) return;
    if (by.isPlayer && this.a5Mode === 'styles' && by.classId !== 'FIGHTER' && this.styleRiposte(by, att)) return;
    const dx = att.x - by.x, dy = att.y - by.y;
    const bx = att.x + dx, by2 = att.y + dy;
    const behind = this.actorAt(bx, by2);
    if (behind && behind !== att) {
      this.stagger(behind);
      if (this.visible(bx, by2)) this.float(behind, 'Clash!', '#ffd060');
      return;
    }
    if (!this.map.standable(bx, by2) || (this.map.get(bx, by2) || '').startsWith('door')) {
      if (this.visible(att.x, att.y)) this.float(att, 'Slammed!', '#ffd060');
      return;
    }
    const [ox, oy] = [att.x, att.y];
    att.x = bx;
    att.y = by2;
    this.events.push({ type: 'actorSlide', a: att, from: [ox, oy] });
    const [px, py] = [by.x, by.y];
    by.x = ox;
    by.y = oy;
    this.events.push({ type: 'actorSlide', a: by, from: [px, py] });
    if (by.isPlayer) this.updateFov();
  };

  // Styles: the other classes' answers to a parried blow. False: do the
  // Fighter's drive instead.
  P.styleRiposte = function (p, att) {
    const dx = att.x - p.x, dy = att.y - p.y;
    const free = (x, y) => this.map.standable(x, y) && !this.actorAt(x, y) && !(this.map.get(x, y) || '').startsWith('door');
    const slide = (a, x, y) => {
      const from = [a.x, a.y];
      a.x = x;
      a.y = y;
      this.events.push({ type: 'actorSlide', a, from });
    };
    switch (p.classId) {
      case 'THIEF': {
        // through to the far side of it, or a swap if that's blocked
        const [bx, by] = [att.x + dx, att.y + dy];
        if (free(bx, by)) slide(p, bx, by);
        else {
          const [ax, ay] = [att.x, att.y];
          slide(att, p.x, p.y);
          slide(p, ax, ay);
        }
        att.a5Exposed = true;
        this.float(p, 'Slip!', '#b0ffb0', true);
        break;
      }
      case 'PUGILIST': {
        const [bx, by] = [p.x - dx, p.y - dy];
        const there = this.actorAt(bx, by);
        if (there) {
          this.stagger(there);
          this.float(there, 'Crash!', '#ffd060');
        } else if (free(bx, by)) {
          slide(att, bx, by);
          this.float(att, 'Thrown!', '#ffd060');
        } else this.float(att, 'Slammed!', '#ffd060');
        break;
      }
      case 'RANGER': {
        let moved = 0;
        for (let k = 0; k < 2 && free(p.x - dx, p.y - dy); k++) {
          slide(p, p.x - dx, p.y - dy);
          moved++;
        }
        this.float(p, moved ? 'Vault!' : 'Pinned!', '#b0ffb0', true);
        break;
      }
      case 'CLERIC': {
        for (const [ox, oy] of ORTHO) {
          const o = this.actorAt(p.x + ox, p.y + oy);
          if (o && o !== att && this.hostile(p, o)) this.stagger(o);
        }
        this.heal(p, 1 + Math.floor(p.totalMaxHp / 10));
        this.float(p, 'Bastion!', '#ffe680', true);
        break;
      }
      case 'WIZARD':
        break;
      default:
        return false;
    }
    if (p.isPlayer) this.updateFov();
    return true;
  };

  // Loses its next turn, and whatever it was winding up.
  P.stagger = function (a) {
    if (!a.alive) return;
    if (a.isPlayer) a.a5Stagger = true;
    else {
      a.skipNextTurn = true;
      this.a5Drop(a);
      a.guardUp = null;
    }
    if (this.visible(a.x, a.y)) this.float(a, 'Staggered', '#ffb040');
  };

  // How many moves you have before a wound-up move lands: 1 means it lands
  // before your next one (the turn loop: a monster whose points reach a turn
  // in the same tick as yours goes first). null when it's out of reach.
  P.a5Eta = function (m) {
    const w = m.windup;
    if (!w) return null;
    const p = this.player;
    const ps = p.speedEff(), ms = m.speedEff();
    const ap0 = this.state === 'ready' ? p.ap - 60 : p.ap;
    const km = Math.ceil((60 * Math.max(1, w.left) - m.ap) / ms);
    let n = 1;
    for (let j = 1; j < 40; j++) {
      if (Math.ceil((60 * j - ap0) / ps) < km) n++;
      else break;
    }
    return n;
  };

  // The Champion fights in three bouts: at two thirds of her health she calls
  // in two initiates and starts casting, at one third she slams too.
  P.a5Champion = function (m) {
    const f = m.totalHp / m.totalMaxHp;
    const bout = f > 2 / 3 ? 0 : f > 1 / 3 ? 1 : 2;
    if ((m.bout || 0) >= bout) return;
    m.bout = bout;
    m.a5 = CHAMPION_BOUTS[bout];
    m.a5i = 0;
    const line = bout === 1 ? CHAMPION_LINES.bout2 : CHAMPION_LINES.bout3;
    this.float(m, line, '#ffd84a');
    this.msg(`${m.name}: "${line}"`);
    if (bout === 1 && this.map.arena) {
      for (const [x, y] of this.map.arena.gates) {
        const at = this.actorAt(x, y) ? [x, y + 1] : [x, y];
        if (this.actorAt(at[0], at[1])) continue;
        const i = this.spawnMob('A5Initiate', at[0], at[1], this.lrng || R, 'exact');
        if (i) {
          i.neverSeen = false;
          this.alert(i, this.player, false);
          if (this.visible(at[0], at[1])) this.events.push({ type: 'sparkle', x: at[0], y: at[1], n: 10 });
        }
      }
    }
    if (bout === 2) this.addTimer(m, { name: 'Second Wind', ticks: 100000, buffs: { speed: 2 } });
  };

  P.act5Level = function (isLast, rng) {
    const a = this.map.arena;
    if (!isLast || !a) return;
    const [bx, by] = a.boss;
    const b = this.spawnMob('A5Champion', bx, by, rng, 'exact');
    if (!b) return;
    b.isBoss = true;
    b.isFinal = true;
    b.bout = 0;
    this.boss = b;
  };

  P.act5Arrive = function () {
    if (this.levelIndex === 0 && this.a5Mode === 'styles') this.msg(`Styles: ${STYLE_TEXT[this.player.classId] || STYLE_TEXT.FIGHTER}`);
    if (this.levelIndex === 0 && this.a5Mode === 'bubbles') this.msg('Bubbles: when you guard, tap the bubbles and trace the slides before their rings close.');
    if (this.boss && this.boss.mobId === 'A5Champion' && this.boss.alive) this.msg(`The Champion: "${CHAMPION_LINES.arrive}"`);
    if (this.levelIndex === 0 && this.freshArrival5 !== false) {
      this.msg('Yellow marks are blows: Parry (Q). Blue are spells: Absorb (E). Red: nothing stops it, get off those tiles. A guard lasts until your next move.');
      this.freshArrival5 = false;
    }
  };
}
