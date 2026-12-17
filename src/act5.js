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
export const ACT5_BUILD = '5A "Marked Tiles"';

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
  C6_YARD_ALL: 'Initiates drill in the yard. Every big swing starts with a wind-up: watch for the number over their heads, and Parry when it reaches !',
  C6_HALL_ALL: 'Red marks are blows: Parry them. Blue are spells: Absorb them. Purple can\'t be guarded at all: get out of the marked tiles.',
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
//   cut: the tile in front of it
//   cleave: the tile in front and the two beside that one
//   lunge: two tiles straight ahead (so it reaches you from two away)
//   bolt: a spell along a line through you; the first one in the way takes it
//   shot: an arrow, the same, but a blow (Parry turns it aside)
//   slam: every tile round it; no guard stops it
//   hexcut: a cut with a spell behind it: one guard stops only half
//   guard: raises its own guard against blows until its next turn
// wind: how many of its turns a wind-up takes; mult: how hard the move hits,
// in its ordinary blows; range: for bolts and arrows.
export const KINDS = {
  A5Initiate: { moves: ['cut'], mult: 2 },
  A5Adept: { moves: ['bolt'], mult: 2, range: 6 },
  A5Bowman: { moves: ['shot'], mult: 2, range: 7 },
  A5Duelist: { moves: ['lunge', 'guard'], mult: 2 },
  A5Brute: { moves: ['slam'], mult: 2.5, wind: 2 },
  A5Battlemage: { moves: ['bolt'], mult: 3.5, range: 7, wind: 2 },
  A5Warden: { moves: ['guard', 'cleave'], mult: 2 },
  A5Spellblade: { moves: ['hexcut', 'bolt'], mult: 2.5, range: 4 },
  // the Champion, in three bouts as she tires (see a5Champion)
  A5Champion: { moves: ['cut', 'guard', 'lunge', 'cleave'], mult: 2 },
};
const CHAMPION_BOUTS = [
  { moves: ['cut', 'guard', 'lunge', 'cleave'], mult: 2 },
  { moves: ['cleave', 'bolt', 'guard', 'lunge'], mult: 2, range: 5 },
  { moves: ['hexcut', 'slam', 'bolt', 'cleave', 'guard'], mult: 2.5, range: 5, winds: { slam: 1 } },
];
const CHAMPION_LINES = {
  arrive: 'Show me what the dragons taught you.',
  bout2: 'Initiates! Watch closely.',
  bout3: 'Enough sparring.',
};

const MOVE_KIND = { cut: 'blow', cleave: 'blow', lunge: 'blow', shot: 'blow', bolt: 'spell', slam: 'slam', hexcut: 'mixed' };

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
  cut: 'cut',
  hexcut: 'hex cut',
  cleave: 'cleave',
  lunge: 'lunge',
  bolt: 'spell bolt',
  shot: 'arrow',
  slam: 'slam',
  guard: 'raises its guard',
};
const COLOR = { blow: '#ff5a4a', spell: '#4f9dff', slam: '#c07bff' };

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
      const w = k.wind || 1;
      const what = { hexcut: 'Its hex cut is a blow and a spell at once, on the tile in front of it', cut: 'Its cut hits the tile in front of it', cleave: 'Its cleave hits the tile in front and both beside it', lunge: 'Its lunge hits two tiles straight ahead', bolt: 'Its bolt flies along a line through you', shot: 'Its arrow flies along a line through you', slam: 'Its slam hits every tile round it' }[mv];
      const answer = { hexcut: 'One guard stops only its half: get out of the way, or choose which half to take.', cut: 'Parry it and it staggers back a step; you follow.', cleave: 'Parry it and it staggers back a step; you follow.', lunge: 'Parry it up close and it staggers back a step; you follow.', bolt: 'Absorb it and it flies back the way it came.', shot: 'Parry it and it flies back the way it came.', slam: 'No guard stops it.' }[mv];
      lines.push(`${what}, ${k.mult} times as hard as an ordinary blow, wound up ${w === 1 ? 'a turn' : w + ' turns'} ahead. It hits whoever stands in the marked tiles when it lands, its friends too. ${answer}`);
    }
    if (k.moves.includes('guard')) lines.push('Its raised guard turns aside your blows until its next turn, staggering you back: hit it with a spell, or wait.');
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
    if (move === 'cut' || move === 'hexcut' || move === 'guard') return ad === 1 ? [[tx, ty]] : null;
    if (move === 'cleave') {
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
    m.guardUp = null;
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
    m.windup = { move, kind, left: (k.winds && k.winds[move]) || k.wind || 1, mult: k.mult || 2, at: this.turns, tiles };
    this.markDanger('a5w' + m.id, tiles.map(([x, y]) => [x, y]));
    for (const d of this.danger) if (d.src === 'a5w' + m.id) d.kind = kind;
    if (this.visible(m.x, m.y)) {
      this.events.push({ type: 'sfx', name: kind === 'spell' ? 'spellcast' : 'enemy_alert', vol: this.farVol(m.x, m.y) });
      this.events.push({ type: 'startle', a: m });
    }
    return true;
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
    if (w.move === 'slam') {
      for (const [x, y] of w.tiles) {
        if (this.visible(x, y)) this.events.push({ type: 'smoke', x, y, n: 3 });
        const a = this.actorAt(x, y);
        if (a && a !== m && a.alive) this.damage(m, a, this.a5Roll(m, w.mult));
      }
      this.events.push({ type: 'sfx', name: 'smash', vol: this.farVol(m.x, m.y) });
      return;
    }
    if (w.kind === 'mixed') {
      // half a blow, half a spell: a guard stops its half, the rest lands
      const a = this.actorAt(w.tiles[0][0], w.tiles[0][1]);
      if (!a || a === m || !a.alive) {
        if (this.visible(m.x, m.y)) this.float(m, 'Whiff!', '#c0c0c0');
        return;
      }
      const half = w.mult / 2;
      if (a.isPlayer && a.guard === 'spell') {
        this.float(a, 'Absorbed!', COLOR.spell, true);
        this.events.push({ type: 'ball', from: [a.x, a.y], to: [m.x, m.y], colors: ['#ffffff', '#9fd0ff', '#4f9dff'] });
        this.damage(a, m, this.a5Roll(m, half));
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
      if (!any && this.visible(m.x, m.y)) {
        this.float(m, 'Whiff!', '#c0c0c0');
        this.events.push({ type: 'miss', a: m, d: m });
      }
      return;
    }
    // a bolt or an arrow: the first one in its line takes it
    const spell = w.kind === 'spell';
    const hit = w.tiles.map(([x, y]) => this.actorAt(x, y)).find((a) => a && a !== m && a.alive);
    const end = hit ? [hit.x, hit.y] : w.tiles[w.tiles.length - 1];
    this.events.push({ type: 'ball', from: [m.x, m.y], to: end, colors: spell ? ['#9fd0ff', '#4f9dff', '#2050ff'] : ['#e8e0d0', '#b0a080', '#806040'] });
    if (!hit) return;
    const dmg = this.a5Roll(m, w.mult);
    if (hit.isPlayer && hit.guard === (spell ? 'spell' : 'blow')) {
      {
        // back the way it came, into the first one in its way
        this.float(hit, spell ? 'Absorbed!' : 'Deflected!', spell ? COLOR.spell : '#e8e0d0', true);
        const back = [];
        const n = Math.max(Math.abs(m.x - hit.x), Math.abs(m.y - hit.y));
        for (let k = 1; k <= n; k++) back.push([hit.x + Math.round(((m.x - hit.x) * k) / n), hit.y + Math.round(((m.y - hit.y) * k) / n)]);
        const victim = back.map(([x, y]) => this.actorAt(x, y)).find((a) => a && a !== hit && a.alive) || null;
        this.events.push({ type: 'ball', from: [hit.x, hit.y], to: victim ? [victim.x, victim.y] : back[back.length - 1], colors: spell ? ['#ffffff', '#9fd0ff', '#4f9dff'] : ['#ffffff', '#e8e0d0', '#b0a080'] });
        if (victim) this.damage(hit, victim, dmg);
      }
      this.a5Guarded(hit, m);
      return;
    }
    this.damage(m, hit, dmg);
  };

  // ---------- your guard ----------
  P.raiseGuard = function (kind) {
    if (!this.isAct5()) return false;
    const p = this.player;
    p.guard = kind;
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

  // Called from attack(): true when a raised guard turned the blow aside.
  P.guardBlocks = function (att, def) {
    if (!this.isAct5()) return false;
    const adjacent = Math.abs(att.x - def.x) + Math.abs(att.y - def.y) === 1;
    if (def.isPlayer && def.guard === 'blow') {
      this.float(def, 'Parried!', '#d8e4f0', true);
      this.events.push({ type: 'block', a: att, d: def });
      if (adjacent) this.riposte(def, att);
      this.a5Guarded(def, att);
      return true;
    }
    if (def.kind === 'mob' && def.guardUp === 'blow' && adjacent) {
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
    if (this.boss && this.boss.mobId === 'A5Champion' && this.boss.alive) this.msg(`The Champion: "${CHAMPION_LINES.arrive}"`);
    if (this.levelIndex === 0 && this.freshArrival5 !== false) {
      this.msg('Parry (Q) turns aside blows, Absorb (E) draws in spells, each until your next move.');
      this.freshArrival5 = false;
    }
  };
}
