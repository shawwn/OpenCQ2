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
export const ACT5_BUILD = '5K "Patterns"';

// The rule sets to try, picked on the New adventure screen.
export const ACT5_MODES = [
  ['tiles', 'Marked Tiles', 'The core: watch the marks, then dodge, guard, or let them hit each other.'],
  ['facing', 'Facing', 'You face one way. A guard covers only the three tiles in front of you, so each Parry or Absorb takes a direction (tap it, then an arrow or a tile), toward where the attacker stood when it began; your sides and back are open, and a blow from behind is a critical. The Order can strike from the corner tiles beside you too (tap one there to strike back), so three can stand in front of you: herd them there and one guard covers them all. Some swing in patterns: front, then behind you; or round you, front, side, back. A wedge on your tile shows where each blow comes from, numbered. Some of the Order strike and then step round you, to come at you from the side next time. Catch one from its side or back while it winds up, guards or reels, and your blow can\'t miss and lands hard.'],
  ['bubbles', 'Bubbles', 'Guarding takes a quick tap-and-slide pattern, its beat set by the attacks coming at you. All of it: a perfect guard. Less: part of the hit gets through.'],
  ['bell', 'Bell', 'A bell tolls every third move, and every marked attack lands at once on the toll. Between tolls you read the whole board and set it up: get clear, guard, or drag them into each other\'s marks.'],
  ['count', 'Countdown', 'Like Bell, but each fighter keeps its own time: every attack is wound up for three of your moves, counting down from 3 when it begins, and lands after your third.'],
  ['tech', 'Techniques', 'Each class has a technique of its own on a fourth button (T, or the pad\'s top left), to move the fight around: a Fighter\'s chain ball, a Pugilist\'s throw, a Wizard\'s blink and more. It recharges as you move, faster when you guard well.'],
  ['classic', 'Classic', 'The original game\'s rules, for comparison: no marks and no guards. The Order\'s fighters strike as soon as they reach you, and the bowmen and spellcasters shoot and cast as the original\'s archers and mages do. The arena still fills up.'],
  ['styles', 'Styles', 'Each class guards its own way: Fighters drive foes back, Thieves slip behind, Pugilists throw, Rangers vault away, Paladins stagger everyone round them, Wizards double what they reflect, Alchemists make it burst.'],
];

// Techniques: each class's own, on a fourth button. aim: a direction (the
// pad's arrows, or a tile next to you) or a tile up to range away.
export const TECHS = {
  FIGHTER: { name: 'Chain Ball', aim: 'dir', text: 'Swing the ball into the tile in front of you; after your next move it comes round and hits the tile behind you.' },
  THIEF: { name: 'Shadow Swap', aim: 'tile', range: 2, text: 'Trade places with a foe up to two tiles away. It loses its next turn, and its marks stay where they were.' },
  PUGILIST: { name: 'Hip Throw', aim: 'dir', text: 'Throw the foe in front of you over your shoulder, two tiles behind you. It lands staggered.' },
  RANGER: { name: 'Pinning Shot', aim: 'dir', range: 6, text: 'An arrow down a line. The first foe it meets is pinned: it loses its next turn and whatever it was winding up.' },
  CLERIC: { name: 'Shield Bash', aim: 'dir', text: 'Drive the foe in front of you back two tiles. If it hits something, both are staggered and hurt.' },
  WIZARD: { name: 'Blink', aim: 'tile', range: 3, text: 'Step through the air to a free tile you can see, up to three tiles away.' },
  ALCHEMIST: { name: 'Fire Flask', aim: 'tile', range: 4, text: 'Throw a flask that bursts after your next move, on its tile and the eight round it: friend and foe, you too.' },
};
export const TECH_EVERY = 5;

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
  C6_LISTS: 'THE LISTS',
  C6_BARRACKS: 'THE BARRACKS',
  C6_MIRROR: 'THE MIRROR HALL',
  C6_VAULTS: 'THE VAULTS',
  C6_ARENA: 'THE ARENA',
  A5_LANCER: 'Lancer',
  A5_SENTRY: 'Sentry',
  A5_MIRROR: 'Mirror Knight',
  A5_HEXER: 'Hexer',
  A5_JUGGERNAUT: 'Juggernaut',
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
  // Classic rules: the same places, without this act's rules
  C6_YARD_CLASSIC: 'Initiates drill in the yard, with bowmen and adepts among them.',
  C6_HALL_CLASSIC: 'The Order\'s hall, and the fighters who keep it.',
  C6_LISTS_CLASSIC: 'The jousting field. Lancers charge from afar; sentries never move, and shoot.',
  C6_BARRACKS_CLASSIC: 'Where the Order lives between bouts, every one of them armed.',
  C6_VAULTS_CLASSIC: 'Deep under the arena, where Mirror Knights and Hexers keep watch.',
  C6_MIRROR_CLASSIC: 'The Order\'s best.',
  C6_ARENA_CLASSIC: 'The Champion has never lost a bout. While she stands, the Order keeps sending fighters through the gates, more and tougher as she tires.',
  C6_YARD_ALL: 'Initiates drill in the yard. Every attack is wound up first and marks its tiles; the number over a fighter\'s head counts your moves until it lands (1: before your next one). Yellow: Parry it. Red: nothing stops it, get off the tile. Purple follows you wherever you go: you can\'t dodge it, so guard.',
  C6_HALL_ALL: 'Yellow marks are blows: Parry them. Blue are spells: Absorb them. Red can\'t be guarded at all: get out of the marked tiles. Purple can\'t be dodged: guard, either way.',
  C6_LISTS_ALL: 'The jousting field. Lancers charge down whole lines: get out of the row. Sentries never move, and their volleys go through everyone in the way.',
  C6_BARRACKS_ALL: 'Where the Order lives between bouts, every one of them armed. Count the marks before you count the enemies.',
  C6_VAULTS_ALL: 'Deep under the arena. Mirror Knights strike with whatever your last guard could not stop. Hexers ward their friends: wait the wards out.',
  C6_MIRROR_ALL: 'The Order\'s best. They guard too: don\'t swing into a raised guard.',
  C6_ARENA_ALL: 'The Champion has never lost a bout. Her stance turns aside everything you throw at her: find an opening (parry her, make her miss, or wait out her guard). Her flourishes are numbered: 1 lands first. While she stands, the Order keeps sending fighters through the gates, more and tougher as she tires.',
  ChampionDefeated: 'The Champion kneels and offers you her blade. The Silver Order has never been beaten in its own arena. Until now.',
};

// ---------- the act's tables ----------
const PLOT = [
  [1, 'C6_YARD', 2, 'MonasteryExt', 'Mountain', 'Mountain', 48, 32, 1, 3, 0, 85, 'MainThemeFive', 22, 0, '', 8, 5, 2, 2, 1, 40],
  [2, 'C6_HALL', 2, 'MonasteryInt', 'Mountain', 'Mountain', 48, 32, 1, 0, 0, 80, 'MainThemeFive', 24, 0, '', 9, 5, 3, 3, 1, 70],
  [3, 'C6_LISTS', 2, 'Wasteland', 'Wasteland', 'default', 48, 40, 1, 0, 9, 85, 'MainThemeSix', 26, 0, '', 9, 5, 3, 3, 1, 70],
  [4, 'C6_BARRACKS', 2, 'TownFort', 'Town2', 'Town2', 48, 32, 1, 2, 2, 80, 'MainThemeSix', 26, 0, '', 9, 5, 4, 4, 1, 70],
  [5, 'C6_MIRROR', 5, 'Palace1', 'Palace', 'Palace', 48, 32, 1, 0, 0, 80, 'MainThemeSix', 28, 0, '', 9, 6, 4, 4, 1, 80],
  [6, 'C6_VAULTS', 0, 'Dungeon', 'Keep', 'Keep', 48, 32, 0, 0, 0, 75, 'MainThemeThree', 28, 0, '', 9, 6, 5, 5, 1, 80],
  [7, 'C6_ARENA', 5, 'ProvingArena', 'Palace', 'Palace', 25, 21, 0, 0, 0, 100, 'MainThemeFour', 0, 0, '', 0, 0, 6, 6, 0, 0],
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
  ['A5Lancer', 'act5_lancer', 'A5_LANCER', 'Normal', 11, 9, 0, 9, 6, 8, 8, 11, 2, 4, 26, 10, 'SilverOrder', 'attack'],
  ['A5Sentry', 'act5_sentry', 'A5_SENTRY', 'Trap', 9, 12, 1, 7, 6, 8, 8, 10, 1, 3, 20, 5, 'SilverOrder', 'defense'],
  ['A5Mirror', 'act5_mirror', 'A5_MIRROR', 'Normal', 12, 12, 2, 9, 12, 10, 12, 15, 2, 4, 44, 15, 'SilverOrder', 'critBoost'],
  ['A5Hexer', 'act5_hexer', 'A5_HEXER', 'Cautious', 8, 9, 2, 8, 14, 12, 7, 9, 1, 3, 34, 10, 'SilverOrder', 'spellResist'],
  ['A5Juggernaut', 'act5_juggernaut', 'A5_JUGGERNAUT', 'Normal', 13, 14, 1, 5, 4, 8, 22, 28, 3, 5, 60, 15, 'SilverOrder', 'defense'],
  ['A5Champion', 'act5_champion', 'A5_CHAMPION', 'Normal', 14, 13, 2, 9, 14, 12, 40, 44, 2, 4, 0, 1000, 'SilverOrder', 'critBoost'],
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
//   burst (red): an X: the tile you stand on and two out along each diagonal
//   slam (red): every tile round it
//   hexcut (yellow and blue): a cut with a spell behind it: one guard stops only half
//   seek (purple): can't be dodged: it follows you (a fighter dashes up to
//     four tiles to you, a caster's or archer's homes in); either guard stops it
//   spellcut (blue): a spell on the tile in front of it
//   charge (red): runs at you down a straight line of up to four tiles,
//     hitting the first one in the way and stopping there
//   volley (red): bolts down a whole row or column, through everyone in it
//   quake (red): two tiles out from it in each straight direction
//   ward: raises the guard of a friend within four tiles
//   mirror (a Mirror Knight): a spellcut if your last guard was a Parry,
//     a cut if it was an Absorb, a smash before you've guarded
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
  A5Lancer: { moves: ['charge', 'lunge', 'seek'], mult: 2, seek: 'Couched Lance' },
  A5Sentry: { moves: ['volley', 'shot', 'seek'], mult: 2, range: 8, seek: 'Marked Bolt' },
  // a Mirror Knight's 'mirror' is whatever your last guard couldn't stop
  A5Mirror: { moves: ['mirror', 'guard', 'mirror', 'seek'], mult: 2.5, seek: 'Reflection' },
  A5Hexer: { moves: ['seek', 'ward', 'bolt'], mult: 2, range: 6, seek: 'Curse' },
  A5Juggernaut: { moves: ['quake', 'slam', 'seek'], mult: 2.5, seek: 'Crushing Grab', heavy: true },
  // the Champion, in three bouts as she tires (see a5Champion)
  A5Champion: { moves: ['flourish', 'guard', 'cut', 'smash', 'flourish', 'lunge'], mult: 2, seek: 'Champion\'s Mark' },
};
// Facing: routines with a side step, for those who fight up close
const FACING_MOVES = {
  A5Initiate: ['cut', 'smash', 'sidestep', 'seek'],
  A5Duelist: ['sidestep', 'guard', 'whirl', 'lunge', 'pierce', 'seek'],
  A5Spellblade: ['hexcut', 'hexloop', 'bolt', 'sidestep', 'smash', 'seek'],
  A5Brute: ['slam', 'flail', 'cut', 'sidestep', 'seek'],
};
// Facing: patterns of blows on your tile, a move apart, each from its own
// side (relative to the line from the attacker to you)
const PATTERNS = {
  flail: { name: 'Flail', sides: ['front', 'back'] },
  whirl: { name: 'Whirl', sides: ['front', 'side', 'back'] },
  hexloop: { name: 'Hex Loop', sides: ['front', 'back'] },
};
const FACES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// Classic rules: the original's monster spells for each of the Order's
// fighters, after the original's monsters in the same line of work (its
// archers' Bow, its mages' Fireball, its knights' Charge and Uppercut...).
const CLASSIC_SPELLS = {
  A5Adept: ['FIREBALL'],
  A5Bowman: ['BOW'],
  A5Duelist: ['DASH'],
  A5Brute: ['BERSERK'],
  A5Battlemage: ['FIREBALL', 'MAGIC_ARMOR'],
  A5Warden: ['CHARGE', 'ARMOR_ALLY'],
  A5Spellblade: ['BLESS_WEAPON', 'ENFEEBLE_MONSTER'],
  A5Lancer: ['CHARGE'],
  A5Sentry: ['BOW'],
  A5Mirror: ['MAGIC_MIRROR', 'UPPERCUT'],
  A5Hexer: ['ENFEEBLE_MONSTER', 'ARMOR_ALLY'],
  A5Juggernaut: ['STONE_SKIN', 'UPPERCUT'],
  A5Champion: ['CHARGE', 'BLESS_WEAPON'],
};
// anyone else who turns on you in this act (a merchant, say)
const ADOPTED = { moves: ['cut', 'smash', 'cut', 'seek'], mult: 2, seek: 'Wild Lunge' };
// statuses that stop a wind-up (and the Countdown rules' count)
const DISABLES = ['sleep', 'paralysis', 'fear', 'daze', 'blind', 'charm', 'polymorph', 'freeze_time', 'calm_enemy'];
const COUNT_FROM = 3;
const CHAMPION_BOUTS = [
  { moves: ['flourish', 'guard', 'cut', 'smash', 'flourish', 'lunge'], mult: 2, seek: 'Champion\'s Mark' },
  { moves: ['flourish', 'bolt', 'guard', 'sweep', 'flourish', 'seek'], mult: 2, range: 5, seek: 'Champion\'s Mark', crowd: 1 },
  { moves: ['flourish', 'seek', 'flourish', 'burst', 'guard'], mult: 2.5, range: 5, winds: { slam: 1, pierce: 1 }, seek: 'Champion\'s Mark', crowd: 2 },
];
// The Champion's flourishes: three moves wound up at once and marked 1, 2, 3
// on the floor round her, aimed your way, each landing a move after the one
// before. Guard one of them in full and she staggers, which breaks the rest;
// get through them all untouched and the last leaves her off balance.
// Shapes are [forward, sideways] from her, facing you.
const FSHAPE = {
  fan: [[1, -1], [1, 0], [1, 1]],
  fan2: [[2, -1], [2, 0], [2, 1]],
  line: [[1, 0], [2, 0], [3, 0]],
  ring: [[1, -1], [1, 0], [1, 1], [0, -1], [0, 1], [-1, -1], [-1, 0], [-1, 1]],
  wings: [[0, -1], [0, 1], [1, -1], [1, 1], [2, -2], [2, 2]],
  cross: [[1, 0], [2, 0], [0, -1], [0, -2], [0, 1], [0, 2]],
};
const FLOURISHES = [
  { name: 'Crescent', steps: [['fcut', 'fan'], ['fslam', 'line'], ['seek']] },
  { name: 'Whirlwind', steps: [['fslam', 'ring'], ['fcut', 'fan2'], ['fhex', 'line']] },
  { name: 'Hex Spiral', steps: [['fhex', 'fan'], ['fhex', 'wings'], ['fslam', 'fan2']] },
  { name: 'Thousand Cuts', steps: [['fcut', 'fan'], ['fcut', 'wings'], ['fcut', 'line']] },
  { name: 'Falling Star', steps: [['fslam', 'cross'], ['fhex', 'ring'], ['seek']] },
];
// ranged fighters' purple moves fly; the rest dash to you
const SEEK_RANGED = new Set(['A5Adept', 'A5Bowman', 'A5Battlemage', 'A5Spellblade', 'A5Sentry', 'A5Hexer']);
// The arena: the Order keeps sending fighters through the gates while the
// Champion stands. Each bout: how many may be in the ring with her at once,
// and whom it sends. One comes in every ARENA_EVERY of your moves while
// there's room; a new bout sends one through each gate at once.
const ARENA_WAVES = [
  { most: 3, pool: ['A5Initiate', 'A5Initiate', 'A5Bowman', 'A5Duelist'] },
  { most: 5, pool: ['A5Duelist', 'A5Adept', 'A5Warden', 'A5Initiate', 'A5Bowman', 'A5Lancer'] },
  { most: 6, pool: ['A5Brute', 'A5Spellblade', 'A5Hexer', 'A5Duelist', 'A5Lancer', 'A5Battlemage'] },
];
const ARENA_EVERY = 4;
const CHAMPION_LINES = {
  arrive: 'Show me what the dragons taught you.',
  bout2: 'Initiates! Watch closely.',
  bout3: 'Enough sparring.',
};

const MOVE_KIND = { flail: 'blow', whirl: 'blow', hexloop: 'spell', sidestep: 'blow', fcut: 'blow', fslam: 'heavy', fhex: 'spell', seek: 'seek', spellcut: 'spell', charge: 'heavy', volley: 'heavy', quake: 'heavy', cut: 'blow', cleave: 'blow', lunge: 'blow', shot: 'blow', bolt: 'spell', hexcut: 'mixed', smash: 'heavy', sweep: 'heavy', pierce: 'heavy', burst: 'heavy', slam: 'heavy' };

const PACKS = {
  A5Lancers: [[60, 'A5Lancer'], [40, 'A5Lancer', 'A5Bowman']],
  A5Sentries: [[50, 'A5Sentry', 'A5Sentry'], [50, 'A5Sentry', 'A5Initiate']],
  A5Joust: [[40, 'A5Lancer', 'A5Lancer'], [30, 'A5Lancer', 'A5Adept'], [30, 'A5Lancer', 'A5Sentry']],
  A5Mirrors: [[60, 'A5Mirror'], [40, 'A5Mirror', 'A5Hexer']],
  A5Hexers: [[50, 'A5Hexer', 'A5Warden'], [50, 'A5Hexer', 'A5Duelist']],
  A5Juggernauts: [[60, 'A5Juggernaut'], [40, 'A5Juggernaut', 'A5Hexer']],
  A5Deep: [[30, 'A5Mirror', 'A5Spellblade'], [30, 'A5Juggernaut', 'A5Bowman', 'A5Bowman'], [40, 'A5Hexer', 'A5Brute', 'A5Initiate']],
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
  3: [[250, 'A5Lancers'], [200, 'A5Sentries'], [250, 'A5Joust'], [150, 'A5Bowmen'], [150, 'A5Drill']],
  4: [[150, 'A5Duelists'], [150, 'A5Brutes'], [150, 'A5Lancers'], [150, 'A5Mixed'], [100, 'A5Drill'], [100, 'A5Wardens'], [100, 'A5Sentries']],
  5: [[150, 'A5Wardens'], [150, 'A5Spellblades'], [150, 'A5Mages'], [200, 'A5Mixed'], [250, 'A5Elite'], [100, 'A5Lancers']],
  6: [[200, 'A5Mirrors'], [200, 'A5Hexers'], [150, 'A5Juggernauts'], [200, 'A5Deep'], [150, 'A5Elite']],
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
  // Act 5 has as many monsters as any of Acts 1 to 3 (their plot rows' own
  // counts, from your file): say so in the console if that ever stops being so
  const count = (ch) => db.plot.filter((r) => r.Chapter === ch).reduce((n, r) => n + (Number(r.EnemyCount) || 0), 0);
  const most = Math.max(count(1), count(2), count(3));
  if (count(ACT5) < most) console.warn(`Act 5 has ${count(ACT5)} monsters, fewer than the ${most} of Acts 1 to 3`);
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
const X_SHAPE = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 2], [2, -2], [-2, 2], [-2, -2]];
const MOVE_TEXT = {
  flail: 'flail (front, then behind you)',
  whirl: 'whirl (front, side, behind you)',
  hexloop: 'hex loop (front, then behind you)',
  sidestep: 'side step',
  flourish: 'a flourish',
  seek: 'its purple move',
  spellcut: 'spell cut',
  charge: 'charge',
  volley: 'volley',
  quake: 'quake',
  ward: 'wards a friend',
  mirror: 'whatever your last guard can\'t stop',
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

  // ---------- Facing ----------
  P.a5Facing = function () {
    return this.isAct5() && this.a5Mode === 'facing';
  };
  // Act 5's own rules in force: every rule set but Classic
  P.a5Rules = function () {
    return this.isAct5() && this.a5Mode !== 'classic';
  };
  // Is (dx, dy), from you, among the three tiles in front of you facing
  // face (or further out along those lines)?
  P.a5Covers = function (face, dx, dy) {
    if (!face) return true;
    const [fx, fy] = face;
    const along = dx * fx + dy * fy, side = Math.abs(dx * fy - dy * fx);
    return along > 0 && side <= along;
  };
  P.a5FaceToward = function (dx, dy) {
    if (!dx && !dy) return null;
    return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  };
  // The guard you have up against something coming from (sx, sy): in
  // Facing, none unless that's in front of you.
  // (judged from where you raised it, so a parry's step after the
  // attacker doesn't turn the rest)
  P.a5G = function (def, sx, sy) {
    if (!def.guard) return null;
    if (!this.a5Facing() || sx == null) return def.guard;
    const [gx, gy] = def.guardAt || [def.x, def.y];
    return this.a5Covers(def.guardFace || def.a5Face, sx - gx, sy - gy) ? def.guard : null;
  };
  // From behind (the three tiles at your back, or further out along them).
  P.a5Behind = function (def, sx, sy) {
    if (!this.a5Facing() || !def.a5Face) return false;
    const [fx, fy] = def.a5Face;
    return this.a5Covers([-fx, -fy], sx - def.x, sy - def.y);
  };
  // A monster that's committed (winding up, guarding, reeling) can't turn
  // to meet you; one that's free always faces whoever it's after.
  P.a5Committed = function (m) {
    return !!(m.windup || m.guardUp || m.skipNextTurn || m.a5Exposed);
  };
  P.a5Flanks = function (att, def) {
    if (!this.a5Facing() || def.kind !== 'mob' || !att.isPlayer || !def.a5Face || !this.a5Committed(def)) return false;
    return !this.a5Covers(def.a5Face, att.x - def.x, att.y - def.y);
  };
  // Where a side step ends up after its blow: beside you, off the line it
  // strikes along, behind your facing if it can be, else to your side.
  P.a5SideSpot = function (m, t) {
    const dx = t.x - m.x, dy = t.y - m.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
    const free = (x, y) => this.map.standable(x, y) && !this.actorAt(x, y) && !(this.map.get(x, y) || '').startsWith('door') && !this.loot.some((l) => l.kind === 'chest' && l.x === x && l.y === y);
    const spots = [[t.x + dy, t.y + dx], [t.x - dy, t.y - dx]].filter(([x, y]) => free(x, y));
    if (!spots.length) return null;
    const face = t.a5Face;
    const along = ([x, y]) => (face ? (x - t.x) * face[0] + (y - t.y) * face[1] : 0);
    spots.sort((a, b) => along(a) - along(b));
    return spots[0];
  };
  // A pattern's steps: [{ move, kind, tiles, src }], each on your tile and
  // coming from its side (src: the tile it comes from); null if not here.
  P.a5Pattern = function (m, move, t) {
    const P_ = PATTERNS[move];
    const dx = t.x - m.x, dy = t.y - m.y;
    if (!P_ || Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return null;
    const [fx, fy] = this.a5FaceToward(dx, dy);
    const at = { front: [t.x - fx, t.y - fy], back: [t.x + fx, t.y + fy], side: [t.x - fy, t.y + fx] };
    const steps = P_.sides.map((side) => ({ move, kind: MOVE_KIND[move], tiles: [[t.x, t.y]], src: at[side] }));
    steps.name = P_.name;
    return steps;
  };

  // Would a guard of this kind, raised now, meet anything before your next
  // move? (A guard that catches nothing leaves you off balance.)
  P.a5GuardUseful = function (kind) {
    const p = this.player;
    return this.mobs.some((m) => {
      const w = m.alive && m.windup;
      if (!w || this.a5Eta(m) !== 1) return false;
      const [sx, sy] = w.src || [m.x, m.y];
      if (this.a5Facing() && !this.a5Covers(p.guardFace || p.a5Face, sx - p.x, sy - p.y)) return false;
      if (w.kind === 'seek') return w.target === p;
      if (!(w.kind === kind || w.kind === 'mixed')) return false;
      if (w.move === 'bolt' || w.move === 'shot') {
        const first = w.tiles.find(([x, y]) => this.actorAt(x, y) && this.actorAt(x, y) !== m);
        return !!first && first[0] === p.x && first[1] === p.y;
      }
      return w.tiles.some(([x, y]) => x === p.x && y === p.y);
    });
  };

  // ---------- the act's monsters: their traits wrap Act 4's ----------
  const baseSpawn = P.traitSpawn, baseTurn = P.traitTurn, baseText = P.traitText, baseHit = P.traitHit, baseDeath = P.traitDeath;
  P.traitSpawn = function (m) {
    if (m.trait !== 'a5') return baseSpawn.call(this, m);
    // Classic rules: the original's spells instead of a routine
    if (this.a5Mode === 'classic') {
      for (const sid of CLASSIC_SPELLS[m.mobId] || []) {
        const sp = this.makeSpell(sid);
        if (sp) {
          sp.intrinsic = true;
          m.spells.push(sp);
        }
      }
      // The Order's fighters were made for this act's rules, where they hurt
      // you only through attacks you see coming. Under the original's they
      // strike every turn, and at their own stats they'd be twice as tough
      // as its monsters at the same depth (Act 1's first level: Bandits of 3
      // life hitting for 1 at speed 5; this act's: Initiates of 7 hitting for
      // 1 to 3 at speed 7): halved, and two steps slower, to its curve. The
      // Champion keeps hers.
      if (m.mobId !== 'A5Champion') {
        m.maxHp = m.hp = Math.max(1, Math.round(m.maxHp / 2));
        m.damageMin = Math.max(1, Math.round(m.damageMin / 2));
        m.damageMax = Math.max(m.damageMin, Math.round(m.damageMax / 2));
        m.speed = Math.max(2, m.speed - 2);
      }
    }
    m.a5 = KINDS[m.mobId] || KINDS.A5Initiate;
    m.a5i = 0;
    m.windup = null;
    m.guardUp = null;
  };
  P.traitTurn = function (m) {
    if (m.trait !== 'a5') return baseTurn.call(this, m);
    // Classic rules: the original's monster turn
    if (!this.a5Rules()) return false;
    return this.a5Turn(m);
  };
  P.traitText = function (m) {
    if (this.isAct5() && !this.a5Rules() && (m.trait === 'a5' || m.a5)) return '';
    if (m.trait !== 'a5' && !(m.a5 && this.isAct5())) return baseText.call(this, m);
    const k = m.a5 || KINDS[m.mobId];
    if (!k) return '';
    const list = (this.a5Facing() && FACING_MOVES[m.mobId]) || k.moves;
    const parts = list.map((mv) => MOVE_TEXT[mv]);
    const big = list.filter((mv) => mv !== 'guard' && mv !== 'ward' && mv !== 'flourish');
    const lines = [`Routine, in your reach: ${parts.join(', then ')}${list.length > 1 ? ', and again' : ', again and again'}.`];
    for (const mv of new Set(big)) {
      const w = (k.winds && k.winds[mv]) || k.wind || (MOVE_KIND[mv] === 'heavy' ? 2 : 1);
      const what = { flail: 'Its flail (yellow) strikes your tile from the front, then, a move later, from behind you', whirl: 'Its whirl (yellow) strikes your tile three times, a move apart: from the front, from your side, then from behind', hexloop: 'Its hex loop (blue) strikes your tile from the front, then, a move later, from behind you', sidestep: 'Its side step (yellow) strikes your tile from where it stands, then steps to the outlined tile beside you', spellcut: 'Its spell cut (blue) hits the tile in front of it', charge: 'Its charge (red) runs at you down a line of up to four tiles, into the first one in its way', volley: 'Its volley (red) goes down the whole row or column, through everyone in it', quake: 'Its quake (red) hits two tiles out from it in each straight direction', mirror: 'Its mirrored strike is a blue spell cut if your last guard was a Parry, a yellow cut if it was an Absorb, and a red smash before you have guarded', seek: `Its ${k.seek || 'seeking strike'} (purple) can't be dodged: it ${SEEK_RANGED.has(m.mobId) ? 'homes in on you' : 'dashes to you, up to four tiles'}`, smash: 'Its smash (red) hits the tile in front of it', sweep: 'Its sweep (red) hits the tile in front and both beside it', pierce: 'Its pierce (red) runs three tiles straight ahead', burst: 'Its burst (red) blasts an X: the tile you stand on and two out along each diagonal', hexcut: 'Its hex cut is a blow and a spell at once, on the tile in front of it', cut: 'Its cut (yellow) hits the tile in front of it', cleave: 'Its cleave (yellow) hits the tile in front and both beside it', lunge: 'Its lunge (yellow) hits two tiles straight ahead', bolt: 'Its bolt (blue) flies along a line through you', shot: 'Its arrow (yellow) flies along a line through you', slam: 'Its slam (red) hits every tile round it' }[mv];
      const answer = { flail: 'Parry each toward the side its wedge comes from, turning between them, or step off the tile; parry the last and it reels.', whirl: 'Parry each toward the side its wedge comes from, turning between them, or step off the tile; parry the last and it reels.', hexloop: 'Absorb each toward the side its wedge comes from, or step off the tile; absorb the last and it reels.', sidestep: 'Parry it where it stands. Next time it comes at you from the side: turn, move, or have that tile taken (a wall or another fighter) and it stays put.', spellcut: 'Absorb it.', charge: 'Nothing stops it: get out of the line.', volley: 'Nothing stops it: get out of the line.', quake: 'Nothing stops it: step off the cross.', mirror: 'Switch guards to keep up.', seek: 'Either guard stops it.', smash: 'Nothing stops it: step off the tile.', sweep: 'Nothing stops it: step out of the way.', pierce: 'Nothing stops it: step off the line.', burst: 'Nothing stops it: one straight step gets you out.', hexcut: 'One guard stops only its half: get out of the way, or choose which half to take.', cut: 'Parry it and it staggers back a step; you follow.', cleave: 'Parry it and it staggers back a step; you follow.', lunge: 'Parry it up close and it staggers back a step; you follow.', bolt: 'Absorb it and it flies back the way it came.', shot: 'Parry it and it flies back the way it came.', slam: 'No guard stops it.' }[mv];
      lines.push(`${what}, ${k.mult} times as hard as an ordinary blow, wound up ${w === 1 ? 'a turn' : w + ' turns'} ahead.${mv === 'seek' ? '' : ' It hits whoever stands in the marked tiles when it lands, its friends too.'} ${answer}`);
    }
    if (this.a5Facing()) lines.push('It can strike you from a corner tile beside you as well as from the four straight beside you.');
    if (this.a5Facing()) lines.push('It turns to face you whenever it is free. Winding up, guarding or reeling, it can\'t: catch it from its side or back then, and your blow can\'t miss and lands hard.');
    if (list.includes('guard')) lines.push('Its raised guard turns aside your blows until its next turn, staggering you back. Wait it out instead and it is left open: it loses a turn, and your next blow on it lands hard.');
    if (k.moves.includes('ward')) lines.push('Its ward raises a friend\'s guard against your blows until that friend\'s next turn: wait it out.');
    if (k.heavy) lines.push('Too heavy to drive back: a parry only staggers it.');
    if (m.stance) lines.push('Her stance turns aside every blow and spell unless she is open: staggered by a parry, off balance after a miss, or left open after a guard you waited out. While she is open, your blows can\'t miss.');
    if (k.moves.includes('flourish')) lines.push('Her flourishes wind up three moves at once, marked 1, 2 and 3 on the floor, a move apart. Parry the first and the rest are broken.');
    if (k.crowd) lines.push('The crowd throws things onto marked tiles round you (they land after your second move, on whoever stands there).');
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
    // (Facing: from a corner tile too)
    const near = ad === 1 || (this.a5Facing() && Math.abs(dx) === 1 && Math.abs(dy) === 1);
    if (move === 'cut' || move === 'smash' || move === 'hexcut' || move === 'spellcut' || move === 'guard') return near ? [[tx, ty]] : null;
    if (move === 'sidestep') {
      const t = this.actorAt(tx, ty);
      return ad === 1 && t && this.a5SideSpot(m, t) ? [[tx, ty]] : null;
    }
    if (move === 'charge' || move === 'volley') {
      const reach = move === 'charge' ? 4 : (m.a5 && m.a5.range) || 8;
      if (!(dx === 0 || dy === 0) || ad < 1 || ad > reach) return null;
      if (move === 'volley' && ad < 2) return null;
      const sx = Math.sign(dx), sy = Math.sign(dy), out = [];
      for (let k = 1; k <= reach; k++) {
        const x = m.x + k * sx, y = m.y + k * sy;
        if (!open(x, y)) break;
        out.push([x, y]);
      }
      return out.some(([x, y]) => x === tx && y === ty) ? out : null;
    }
    if (move === 'quake') {
      const out = [];
      for (const [ex, ey] of ORTHO) for (let k = 1; k <= 2; k++) {
        const x = m.x + k * ex, y = m.y + k * ey;
        if (!open(x, y)) break;
        out.push([x, y]);
      }
      return out.some(([x, y]) => x === tx && y === ty) ? out : null;
    }
    if (move === 'ward') {
      // (not one winding up: lowering the guard would cost it the turn its
      // attack was due, and the counts over its head would be wrong)
      const f = this.mobs.find((o) => o.alive && o !== m && o.trait === 'a5' && !o.guardUp && !o.windup && o.faction === m.faction && Math.abs(o.x - m.x) + Math.abs(o.y - m.y) <= 4 && this.los(m.x, m.y, o.x, o.y) && Math.abs(o.x - tx) + Math.abs(o.y - ty) <= 2);
      return f ? [[f.x, f.y]] : null;
    }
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
      // an X: the tile you stand on and two out along each diagonal (one
      // straight step always gets you out)
      return X_SHAPE.map(([ex, ey]) => [tx + ex, ty + ey]).filter(([x, y]) => open(x, y) && !(x === m.x && y === m.y));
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

  // ---------- nothing unavoidable ----------
  // Whether you could still come through every wound-up attack unhurt, by
  // some run of moves and guards (staying put, a guard of either kind, or a
  // step), with everyone else where they stand now. Monsters check this
  // before they wind up an attack or step somewhere, and don't if it would
  // leave you no way out.
  P.a5Avoidable = function (first = null) {
    const p = this.player;
    if (!p || !p.alive) return true;
    const bell = this.a5Mode === 'bell';
    const facing = this.a5Facing();
    const threats = [];
    for (const o of this.mobs) {
      const w = o.alive && o.windup;
      // (a counter you earned by swinging into a guard isn't meant to be
      // got out of: it doesn't count against what others may do)
      if (!w || w.counter) continue;
      const eta = bell ? Math.max(1, this.bell || 1) : this.a5Eta(o);
      // (where it comes from: where it stood when it began, or a pattern
      // step's own side)
      const from = w.src || [o.x, o.y];
      // (a bolt or arrow stops at the first one in its way, you aside)
      let tiles = w.tiles;
      if (w.move === 'bolt' || w.move === 'shot') {
        const i = tiles.findIndex(([x, y]) => this.actorAt(x, y) && this.actorAt(x, y) !== p && this.actorAt(x, y) !== o);
        if (i >= 0) tiles = tiles.slice(0, i + 1);
      }
      threats.push({ eta, kind: w.kind, move: w.move, from, to: w.to || null, tiles: new Set(tiles.map(([x, y]) => x + ',' + y)), seek: w.kind === 'seek' && w.target === p });
      // a flourish's later moves, a move apart (a toll apart under the bell)
      (w.chain || []).forEach((st, i) => threats.push({ eta: eta + (i + 1) * (bell ? this.a5BellEvery() : 1), kind: st.kind, move: st.move, from: st.src || [o.x, o.y], tiles: new Set(st.tiles.map(([x, y]) => x + ',' + y)), seek: st.kind === 'seek' && st.target === p }));
    }
    for (const f of this.a5Flasks || []) threats.push({ eta: Math.max(1, f.due - this.turns + 1), kind: 'heavy', tiles: new Set(f.tiles.map(([x, y]) => x + ',' + y)) });
    if (!threats.length) return true;
    const depth = Math.min(4, Math.max(...threats.map((t) => t.eta)));
    const blocked = (x, y, k) => {
      if (!this.map.standable(x, y) || (this.map.get(x, y) || '').startsWith('door')) return true;
      // (a step into a chest breaks it open and leaves you where you were)
      if (this.loot.some((l) => l.kind === 'chest' && l.x === x && l.y === y)) return true;
      // (a side step's tile is taken once it has struck)
      if (threats.some((t) => t.to && t.eta < k && t.to[0] === x && t.to[1] === y)) return true;
      const a = this.actorAt(x, y);
      return a && a !== p;
    };
    // a guard of this kind facing face, at (x, y), meets t
    const meets = (t, x, y, guard, face, at = null) => {
      if (!guard) return false;
      const [gx, gy] = at || [x, y];
      if (facing && t.from && !this.a5Covers(face, t.from[0] - gx, t.from[1] - gy)) return false;
      if (t.seek) return true;
      return t.tiles.has(x + ',' + y) && (t.kind === guard || t.kind === 'mixed');
    };
    const safe = (t, x, y, guard, face, at = null) => {
      if (t.seek) return meets(t, x, y, guard, face, at);
      if (!t.tiles.has(x + ',' + y)) return true;
      if (t.kind === 'blow' || t.kind === 'spell') return meets(t, x, y, guard, face, at);
      return false;
    };
    const moves = [[0, 0, null, null], [1, 0, null, null], [-1, 0, null, null], [0, 1, null, null], [0, -1, null, null]];
    const guards = facing ? ['blow', 'spell'].flatMap((g) => FACES.map((f) => [0, 0, g, f])) : [[0, 0, 'blow', null], [0, 0, 'spell', null]];
    // anything landing before you can move meets you as you are
    if (!threats.every((t) => t.eta !== 0 || safe(t, p.x, p.y, p.guard || null, p.guardFace || p.a5Face, p.guard ? p.guardAt : null))) return false;
    // (a guard that meets nothing is never worth trying: staying put does
    // as well without losing the next turn; only a first move given to
    // check is tried as it is, and then it costs you that turn)
    const useful = (x, y, k, g, f) => threats.some((t) => t.eta === k && meets(t, x, y, g, f));
    const go = (x, y, k, stunned) => {
      if (k > depth) return true;
      const opts = stunned ? [[0, 0, null, null]] : k === 1 && first ? [first] : moves.concat(guards.filter(([, , g, f]) => useful(x, y, k, g, f)));
      for (const [dx, dy, guard, face] of opts) {
        const nx = x + dx, ny = y + dy;
        if ((dx || dy) && blocked(nx, ny, k)) continue;
        if (!threats.every((t) => t.eta !== k || safe(t, nx, ny, guard, face))) continue;
        if (go(nx, ny, k + 1, !!guard && !useful(nx, ny, k, guard, face))) return true;
      }
      return false;
    };
    return go(p.x, p.y, 1, false);
  };

  // As your turn begins (when the counts are exact): if the wind-ups would
  // leave you no way through unhurt, the newest are called off, one at a
  // time, until they don't. The monster hesitates: its turn was wasted.
  P.a5Settle = function () {
    if (!this.isAct5()) return;
    this.a5Sweep();
    // only ones begun since your last move: one that began with a way out
    // stands, even if you've since walked into trouble
    for (let guard = 0; guard < 12 && !this.a5Avoidable(); guard++) {
      const list = this.mobs.filter((m) => m.alive && m.windup && m.windup.at >= this.turns).sort((a, b) => (b.windup.seq || 0) - (a.windup.seq || 0));
      const m = list[0];
      if (!m) break;
      this.a5Drop(m);
      if (this.visible(m.x, m.y)) this.float(m, 'Hesitates', '#c0c0c0');
      this.a5Hesitated = (this.a5Hesitated || 0) + 1;
    }
  };

  // A flourish that fits where she and you stand: [{ move, kind, tiles, target }]
  P.a5Flourish = function (m, t) {
    const dx = t.x - m.x, dy = t.y - m.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 3 || !this.los(m.x, m.y, t.x, t.y)) return null;
    const [fx, fy] = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    const [sx, sy] = [fy, fx];
    const open = (x, y) => this.map.inb(x, y) && this.map.passable(x, y);
    const order = FLOURISHES.map((f, i) => [R.next(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => FLOURISHES[i]);
    for (const f of order) {
      const steps = f.steps.map(([mv, shape]) => ({
        move: mv,
        kind: MOVE_KIND[mv],
        tiles: shape ? FSHAPE[shape].map(([k, j]) => [m.x + k * fx + j * sx, m.y + k * fy + j * sy]).filter(([x, y]) => open(x, y)) : [[t.x, t.y]],
        target: mv === 'seek' ? t : null,
      }));
      // only one that reaches you somewhere
      if (!steps.every((st) => st.tiles.length)) continue;
      if (!steps.some((st) => st.move !== 'seek' && st.tiles.some(([x, y]) => x === t.x && y === t.y))) continue;
      steps.name = f.name;
      return steps;
    }
    return null;
  };

  // Its wind-up's marks, and a flourish's next ones numbered.
  P.a5Mark = function (m) {
    const src = 'a5w' + m.id, w = m.windup;
    this.clearDanger(src);
    if (!w) return;
    const add = (tiles, kind, step, later) => {
      for (const [x, y] of tiles) this.danger.push({ x, y, src, kind, step, later });
    };
    // (a pattern's steps all land on one tile: the wedges on it carry the
    // numbers instead)
    const n = w.src ? 0 : w.stepNo || 0;
    add(w.tiles, w.kind, n, false);
    (w.chain || []).forEach((st, i) => {
      if (st.kind !== 'seek') add(st.tiles, st.kind, st.src ? 0 : n + i + 1, true);
    });
  };

  // The Champion's stance: everything you throw at her is turned aside
  // unless she's open (staggered, off balance, or left open by a guard).
  P.a5Open = function (m) {
    return !!(this.a5Disabled(m) || (m.a5OpenTurn != null && this.turns <= m.a5OpenTurn));
  };
  P.a5Stance = function (att, def) {
    if (!def.stance || !this.a5Rules() || this.a5Open(def) || !att || this.factionOf(att) !== 'player') return false;
    // (Facing: caught from her side or back mid-move, she's open too)
    if (this.a5Flanks(att, def)) return false;
    if (this.visible(def.x, def.y)) {
      this.float(def, 'Deflected', '#ffd84a');
      this.events.push({ type: 'block', a: att, d: def });
    }
    this.a5StanceTips = (this.a5StanceTips || 0) + 1;
    if (this.a5StanceTips === 1 || this.a5StanceTips === 4) this.msg(`${def.name}'s stance turns it aside. Make an opening: guard one of her moves in full, make her miss, or wait out her guard. Then strike.`);
    return true;
  };

  // The crowd (the Champion's later bouts): things thrown onto tiles near
  // you, landing after your second move, on whoever stands there.
  P.a5Crowd = function (m, n) {
    const p = this.player;
    for (let k = 0; k < n; k++) {
      for (let tries = 0; tries < 12; tries++) {
        const x = p.x + R.int(-3, 3), y = p.y + R.int(-3, 3);
        if (!this.map.inb(x, y) || !this.map.passable(x, y) || (x === m.x && y === m.y)) continue;
        const id = 'a5crowd' + this.turns + '_' + k;
        const f = { id, tiles: [[x, y]], due: this.turns + 1, dmg: Math.max(1, Math.round((m.damageMin + m.damageMax) / 2)), src: m, crowd: true };
        this.a5Flasks = (this.a5Flasks || []).concat([f]);
        if (!this.a5Avoidable()) {
          this.a5Flasks.pop();
          continue;
        }
        this.markDanger(id, f.tiles);
        for (const d of this.danger) if (d.src === id) d.kind = 'heavy';
        if (this.visible(x, y)) this.events.push({ type: 'ball', from: [m.x, m.y - 6], to: [x, y], colors: ['#ffffff', '#ffd060', '#c08030'] });
        break;
      }
    }
  };

  // Flasks and the crowd's throws land after your move when due.
  P.a5Bursts = function () {
    const p = this.player;
    for (const f of this.a5Flasks || []) {
      if (this.turns <= f.due) continue;
      f.done = true;
      this.clearDanger(f.id);
      for (const [x, y] of f.tiles) {
        if (this.visible(x, y)) this.events.push({ type: 'smoke', x, y, n: 3 });
        const a = this.actorAt(x, y);
        if (a && a.alive) this.damage(f.src && f.src.alive ? f.src : p, a, f.dmg);
      }
    }
    this.a5Flasks = (this.a5Flasks || []).filter((f) => !f.done);
  };

  // Act 5: a monster that isn't one of the Order (a merchant turned on you)
  // takes up a routine. False for anything on your side.
  P.a5Adopt = function (m) {
    if (m.kind !== 'mob' || !m.alive || m.big || m.isBoss) return false;
    if (this.factionOf(m) === 'player' || (m.isMerchant && !m.hostileMerchant)) return false;
    if (!m.a5) {
      m.a5 = KINDS[m.mobId] || ADOPTED;
      m.a5i = 0;
    }
    return true;
  };

  // Whether something stops it winding up (asleep, scared, stunned,
  // charmed and so on).
  P.a5Disabled = function (m) {
    return !m.alive || DISABLES.some((k) => m.has(k)) || this.factionOf(m) === 'player';
  };

  // Calls off wind-ups that can't happen any more: their owner was put to
  // sleep, scared, stunned, charmed, or moved off the spot it wound up on
  // (knocked back, teleported); and clears the marks of the dead.
  P.a5Sweep = function () {
    for (const m of this.mobs) {
      // a raised guard (its own or a ward) drops the same way: no one asleep,
      // stunned, scared or the like holds one up (Shawn). (A stagger
      // already dropped it.)
      if (m.guardUp && m.alive && this.a5Disabled(m)) {
        m.guardUp = null;
        m.guardHit = false;
        if (this.visible(m.x, m.y)) this.float(m, 'Guard down', '#c0c0c0');
      }
      const w = m.windup;
      if (!w) continue;
      const moved = w.ox != null && (m.x !== w.ox || m.y !== w.oy);
      if (this.a5Disabled(m) || moved) {
        this.a5Drop(m);
        if (m.alive && this.visible(m.x, m.y)) this.float(m, 'Interrupted', '#c0c0c0');
      }
    }
    const live = new Set(this.mobs.filter((m) => m.alive && m.windup).map((m) => 'a5w' + m.id));
    if (this.danger && this.danger.some((d) => String(d.src).startsWith('a5w') && !live.has(d.src))) this.danger = this.danger.filter((d) => !String(d.src).startsWith('a5w') || live.has(d.src));
  };

  // A tile some wound-up attack (or a flask) is marked on: riposte steps and
  // shoves don't move anyone onto one, so a guard never drags you into harm.
  P.a5Marked = function (x, y) {
    return (this.danger || []).some((d) => d.x === x && d.y === y && d.kind !== 'seek');
  };

  // The first moves that keep a way through unhurt: [dx, dy, guard].
  P.a5SafeSteps = function () {
    const guards = this.a5Facing() ? ['blow', 'spell'].flatMap((g) => FACES.map((f) => [0, 0, g, f])) : [[0, 0, 'blow', null], [0, 0, 'spell', null]];
    const steps = [[0, 0, null, null], ...guards, [1, 0, null, null], [-1, 0, null, null], [0, 1, null, null], [0, -1, null, null]];
    return steps.filter((s) => this.a5Avoidable(s));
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
    // the Champion, open, reels until you've had your move
    if (m.stance) {
      if (m.a5OpenTurn != null && this.turns <= m.a5OpenTurn) return true;
      m.a5Exposed = false;
    }
    // a guard nobody swung into: it lowers it, open, and spends this turn
    // finding its feet (your next blow on it lands hard)
    if (m.guardUp && !m.guardHit && !m.skipNextTurn) {
      m.guardUp = null;
      m.a5Exposed = true;
      if (m.stance) m.a5OpenTurn = this.turns;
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
      // (a counter: it lands in the turn you lose, not before)
      if (w.counter) return true;
      // Bell and Countdown: it holds it for the toll, or its count
      if (this.a5Mode === 'bell' || this.a5Mode === 'count') return true;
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
    // Facing: free, it turns to meet you
    if (this.a5Facing()) m.a5Face = this.a5FaceToward(t.x - m.x, t.y - m.y) || m.a5Face;
    if (m.mobId === 'A5Champion') {
      this.a5Champion(m);
      if (m.a5.crowd) this.a5Crowd(m, m.a5.crowd);
    }
    const k = m.a5;
    // the next move of its routine it can make from here (one it can't is
    // passed over); none, and it walks to you or backs off instead
    let move = null, tiles = null, chain = null;
    const moves = (this.a5Facing() && FACING_MOVES[m.mobId]) || k.moves;
    for (let j = 0; j < moves.length && !tiles; j++) {
      move = moves[(m.a5i + j) % moves.length];
      chain = null;
      // a Mirror Knight answers your last guard with what it can't stop
      if (move === 'mirror') move = { blow: 'spellcut', spell: 'cut' }[this.player.a5LastGuard] || 'smash';
      // the Champion's flourish: three moves marked 1, 2, 3
      if (PATTERNS[move]) {
        const steps = this.a5Facing() ? this.a5Pattern(m, move, t) : null;
        if (steps) {
          tiles = steps[0].tiles;
          chain = steps.slice(1);
          chain.name = steps.name;
          chain.src0 = steps[0].src;
        } else tiles = null;
      } else if (move === 'flourish') {
        const steps = this.a5Flourish(m, t);
        if (steps) {
          move = steps[0].move;
          tiles = steps[0].tiles;
          chain = steps.slice(1);
          chain.name = steps.name;
        } else tiles = null;
      } else tiles = this.a5Tiles(m, move, t.x, t.y);
      if (tiles && !tiles.length) tiles = null;
      // never one that would leave you no way through unhurt
      if (tiles && move !== 'guard' && move !== 'ward' && t.isPlayer) {
        const kind = MOVE_KIND[move];
        m.windup = { move, kind, left: (k.winds && k.winds[move]) || k.wind || (kind === 'heavy' ? 2 : 1), at: this.turns, tiles, target: kind === 'seek' ? t : null, cd: COUNT_FROM, chain, to: move === 'sidestep' ? this.a5SideSpot(m, t) : null, src: chain && chain.src0 };
        const ok = this.a5Avoidable();
        m.windup = null;
        if (!ok) tiles = null;
      }
      if (tiles) m.a5i += j + 1;
    }
    if (!tiles) return false;
    this.perceive(m);
    this.alertPackmates(m, t);
    if (t.x !== m.x) m.facing = Math.sign(t.x - m.x);
    if (move === 'guard') {
      m.guardUp = 'blow';
      if (this.visible(m.x, m.y)) {
        this.float(m, 'Guard', '#d8e4f0');
        this.events.push({ type: 'sfx', name: 'equipment_armour', vol: this.farVol(m.x, m.y) * 0.7 });
      }
      if (this.a5Facing() && t.isPlayer) this.a5FaceTip('guard');
      return true;
    }
    if (move === 'ward') {
      const f = this.actorAt(tiles[0][0], tiles[0][1]);
      if (f) {
        f.guardUp = 'blow';
        f.guardHit = false;
        if (this.visible(f.x, f.y)) {
          this.float(f, 'Warded', '#d8e4f0');
          this.events.push({ type: 'sfx', name: 'equipment_armour', vol: this.farVol(f.x, f.y) * 0.7 });
          this.events.push({ type: 'ball', from: [m.x, m.y], to: [f.x, f.y], colors: ['#ffffff', '#d8e4f0', '#a0b0c0'] });
        }
      }
      return true;
    }
    const kind = MOVE_KIND[move];
    const wind = (k.winds && k.winds[move]) || k.wind || (kind === 'heavy' ? 2 : 1);
    m.windup = { move, kind, left: chain ? 1 : wind, mult: k.mult || 2, at: this.turns, tiles, seq: (this.a5Seq = (this.a5Seq || 0) + 1), ox: m.x, oy: m.y, chain, stepNo: chain ? 1 : 0, to: move === 'sidestep' ? this.a5SideSpot(m, t) : null, src: chain && chain.src0 };
    if (this.a5Mode === 'count') m.windup.cd = COUNT_FROM;
    if (chain && this.visible(m.x, m.y)) this.float(m, (chain.name || 'Flourish') + '!', '#ffd84a');
    if (move === 'sidestep' && t.isPlayer) this.a5FaceTip('side');
    // a purple move follows whoever it's aimed at
    if (kind === 'seek') {
      m.windup.target = t;
      m.windup.name = k.seek || 'Seeking Strike';
      if (this.visible(m.x, m.y)) {
        this.float(m, m.windup.name, COLOR.seek);
        // the first few times: what purple means
        this.a5PurpleTips = (this.a5PurpleTips || 0) + 1;
        if (this.a5PurpleTips <= 3 && t.isPlayer) {
          this.float(t, "Can't dodge: guard!", COLOR.seek, true);
          this.msg(`${m.name}'s ${m.windup.name} (purple) follows you wherever you go: guard against it, with either guard.`);
        }
      }
    }
    this.a5Mark(m);
    if (this.visible(m.x, m.y)) {
      this.events.push({ type: 'sfx', name: kind === 'spell' ? 'spellcast' : 'enemy_alert', vol: this.farVol(m.x, m.y) });
      this.events.push({ type: 'startle', a: m });
    }
    return true;
  };

  // A wound-up attack that hit nothing leaves it off balance: it loses its
  // next turn.
  P.a5Whiff = function (m) {
    if (!m.alive || m.a5Chaining) return;
    m.skipNextTurn = true;
    if (m.stance) m.a5OpenTurn = this.turns;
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
    // (Facing: it comes from where it set off)
    const [sx0, sy0] = [m.x, m.y];
    const g = t.isPlayer ? this.a5G(t, sx0, sy0) : null;
    const ranged = SEEK_RANGED.has(m.mobId);
    if (ranged) {
      const r = ((m.a5 && m.a5.range) || 6) + 2;
      if (Math.abs(t.x - m.x) + Math.abs(t.y - m.y) > r || !this.los(m.x, m.y, t.x, t.y)) return this.a5Whiff(m);
      const spellish = m.mobId !== 'A5Bowman';
      this.events.push({ type: 'ball', from: [m.x, m.y], to: [t.x, t.y], colors: ['#e0b0ff', '#c070ff', '#7020c0'] });
      const dmg = this.a5Roll(m, w.mult);
      if (!spellish) this.events.push({ type: 'sfx', name: 'combat_bow_fire', vol: this.farVol(m.x, m.y) });
      if (t.isPlayer && g && t.guardQ >= 1) {
        this.float(t, 'Guarded!', COLOR.seek, true);
        this.a5GuardSfx(g);
        if (!spellish) this.events.push({ type: 'sfx', name: 'combat_bow_fire', delay: 0.08 });
        this.events.push({ type: 'ball', from: [t.x, t.y], to: [m.x, m.y], colors: ['#ffffff', '#e0b0ff', '#c070ff'] });
        this.a5Reflect(t, m, dmg, spellish);
        this.a5Guarded(t, m);
        return;
      }
      const left = t.isPlayer && g ? Math.round(dmg * (1 - (t.guardQ || 0))) : dmg;
      if (left > 0) {
        this.a5HitSfx(t, m.x, m.y);
        this.damage(m, t, left);
      }
      return;
    }
    // dash to a tile next to it, if not there already
    if (Math.abs(t.x - m.x) + Math.abs(t.y - m.y) > 1) {
      const spots = ORTHO.map(([dx, dy]) => [t.x + dx, t.y + dy]).filter(([x, y]) => this.map.standable(x, y) && !this.actorAt(x, y));
      spots.sort((a, b) => Math.abs(a[0] - m.x) + Math.abs(a[1] - m.y) - (Math.abs(b[0] - m.x) + Math.abs(b[1] - m.y)));
      const reach = spots.filter(([x, y]) => {
        const path = this.findPath(m, m.x, m.y, x, y, 400);
        return path && path.length && path.length <= 4;
      });
      if (!reach.length) return this.a5Whiff(m);
      // (where it lands mustn't cut off your way out of anything else: if
      // every landing would, it falls short)
      const [ox, oy] = [m.x, m.y];
      const keeps = ([x, y]) => {
        m.x = x;
        m.y = y;
        const ok = this.a5Avoidable();
        m.x = ox;
        m.y = oy;
        return ok;
      };
      let spot = reach.find(keeps);
      if (!spot && t.isPlayer && this.a5Avoidable()) {
        if (this.visible(m.x, m.y)) this.float(m, 'Falls short', '#c0c0c0');
        return this.a5Whiff(m);
      }
      spot = spot || reach[0];
      const from = [m.x, m.y];
      [m.x, m.y] = spot;
      this.events.push({ type: 'actorSlide', a: m, from });
    }
    if (t.x !== m.x) m.facing = Math.sign(t.x - m.x);
    if (t.isPlayer && g === 'spell' && t.guardQ >= 1) {
      // an absorb holds it too, without the riposte
      this.float(t, 'Guarded!', COLOR.seek, true);
      this.a5GuardSfx('spell');
      this.stagger(m);
      this.a5Guarded(t, m);
      return;
    }
    this.attack(m, t, { autoHit: true, mult: w.mult, a5: 'seek', anyGuard: true, a5From: [sx0, sy0] });
  };

  // How hard a wound-up move hits.
  P.a5Roll = function (m, mult) {
    return Math.max(1, Math.round(R.int(m.damageMin, m.damageMax) * mult));
  };

  // The wound-up move lands on its marked tiles, on whoever stands there now.
  P.a5Release = function (m) {
    if (this.a5Disabled(m)) return this.a5Drop(m);
    const w = m.windup;
    // (a flourish's earlier moves don't leave her off balance: only the last;
    // and a pattern's earlier blows, guarded, don't make it reel: you have
    // to turn and guard the rest)
    m.a5Chaining = !!(w.chain && w.chain.length);
    m.a5PatternMid = !!(w.src && m.a5Chaining);
    this.a5ReleaseOne(m);
    m.a5Chaining = false;
    m.a5PatternMid = false;
    // a flourish goes on to its next move, a move later
    if (w.chain && w.chain.length && m.alive && !m.windup && !m.skipNextTurn && !this.a5Disabled(m)) {
      const [next, ...rest] = w.chain;
      m.windup = { move: next.move, kind: next.kind, left: 1, mult: w.mult, at: this.turns, tiles: next.tiles, target: next.target, src: next.src, name: next.kind === 'seek' ? (m.a5 && m.a5.seek) || 'Seeking Strike' : undefined, seq: (this.a5Seq = (this.a5Seq || 0) + 1), ox: m.x, oy: m.y, chain: rest.length ? rest : null, cd: 1, stepNo: (w.stepNo || 1) + 1 };
      this.a5Mark(m);
    }
  };

  P.a5ReleaseOne = function (m) {
    const w = m.windup;
    this.clearDanger('a5w' + m.id);
    m.windup = null;
    const p = this.player;
    if (w.kind === 'seek') return this.a5Seek(m, w);
    if (w.move === 'charge') {
      // down the line, into the first one in the way, and stop there
      let at = null, hit = null;
      for (const [x, y] of w.tiles) {
        const a = this.actorAt(x, y);
        if (a && a !== m && a.alive) {
          hit = a;
          break;
        }
        at = [x, y];
      }
      if (at) {
        const from = [m.x, m.y];
        [m.x, m.y] = at;
        this.events.push({ type: 'actorSlide', a: m, from });
      }
      if (hit) this.damage(m, hit, this.a5Roll(m, w.mult));
      else this.a5Whiff(m);
      return;
    }
    if (w.kind === 'heavy') {
      for (const [x, y] of w.tiles) {
        if (this.visible(x, y)) this.events.push({ type: 'smoke', x, y, n: 3 });
        const a = this.actorAt(x, y);
        if (a && a !== m && a.alive) this.damage(m, a, this.a5Roll(m, w.mult));
      }
      this.events.push({ type: 'sfx', name: ['combat_metal_crit1', 'combat_metal_crit2'], vol: this.farVol(m.x, m.y) });
      if (w.move === 'volley') this.events.push({ type: 'sfx', name: 'combat_bow_fire', vol: this.farVol(m.x, m.y) });
      if (!w.tiles.some(([x, y]) => this.actorAt(x, y) && this.actorAt(x, y) !== m)) this.a5Whiff(m);
      return;
    }
    if (w.kind === 'mixed') {
      // half a blow, half a spell: a guard stops its half, the rest lands
      const a = this.actorAt(w.tiles[0][0], w.tiles[0][1]);
      if (!a || a === m || !a.alive) return this.a5Whiff(m);
      const half = w.mult / 2;
      const ag = a.isPlayer ? this.a5G(a, m.x, m.y) : null;
      if (a.isPlayer && ag === 'spell' && a.guardQ < 1) {
        const left = this.a5Roll(m, half * (1 - a.guardQ));
        if (left > 0) {
          this.a5HitSfx(a, m.x, m.y);
          this.damage(m, a, left);
        }
        if (m.alive) this.attack(m, a, { autoHit: true, mult: half, a5: 'hexcut' });
        return;
      }
      if (a.isPlayer && ag === 'spell') {
        this.float(a, 'Absorbed!', COLOR.spell, true);
        this.a5GuardSfx('spell');
        this.events.push({ type: 'ball', from: [a.x, a.y], to: [m.x, m.y], colors: ['#ffffff', '#9fd0ff', '#4f9dff'] });
        this.a5Reflect(a, m, this.a5Roll(m, half), true);
        this.a5Guarded(a, m);
        if (m.alive) this.attack(m, a, { autoHit: true, mult: half, a5: 'hexcut' });
        return;
      }
      this.attack(m, a, { autoHit: true, mult: half, a5: 'hexcut' });
      if (a.alive && m.alive) {
        this.events.push({ type: 'ball', from: [m.x, m.y], to: [a.x, a.y], colors: ['#9fd0ff', '#4f9dff', '#2050ff'] });
        this.a5HitSfx(a, m.x, m.y);
        this.damage(m, a, this.a5Roll(m, half));
      }
      return;
    }
    if (w.move === 'fhex') {
      // a hex on every marked tile: Absorb sends it back
      let any = false;
      this.events.push({ type: 'sfx', name: 'spellcast', vol: this.farVol(m.x, m.y) });
      for (const [x, y] of w.tiles) {
        if (this.visible(x, y)) this.events.push({ type: 'sparkle', x, y, n: 4 });
        const a = this.actorAt(x, y);
        if (!a || a === m || !a.alive) continue;
        any = true;
        let dmg = this.a5Roll(m, w.mult);
        const ag = a.isPlayer ? this.a5G(a, m.x, m.y) : null;
        if (a.isPlayer && ag === 'spell' && a.guardQ < 1) {
          this.float(a, a.guardQ > 0 ? 'Partly guarded' : 'Missed the guard', '#d8c890', true);
          dmg = Math.max(a.guardQ > 0 ? 0 : 1, Math.round(dmg * (1 - a.guardQ)));
          if (dmg > 0) {
            this.a5HitSfx(a, a.x, a.y);
            this.damage(m, a, dmg);
          }
        } else if (a.isPlayer && ag === 'spell') {
          this.float(a, 'Absorbed!', COLOR.spell, true);
          this.a5GuardSfx('spell');
          this.events.push({ type: 'ball', from: [a.x, a.y], to: [m.x, m.y], colors: ['#ffffff', '#9fd0ff', '#4f9dff'] });
          this.a5Reflect(a, m, dmg, true);
          this.a5Guarded(a, m);
          if (m.stance && m.alive) this.stagger(m);
        } else {
          this.a5HitSfx(a, a.x, a.y);
          this.damage(m, a, dmg);
        }
        if (!m.alive) return;
      }
      if (!any) this.a5Whiff(m);
      return;
    }
    if (w.kind === 'blow' && w.move !== 'shot') {
      let any = false;
      for (const [x, y] of w.tiles) {
        const a = this.actorAt(x, y);
        if (!a || a === m || !a.alive) continue;
        any = true;
        this.attack(m, a, { autoHit: true, mult: w.mult, a5: w.move, a5From: w.src || null });
        if (!m.alive) return;
      }
      if (!any) this.a5Whiff(m);
      // a side step: the blow from where it stood, then a step to the
      // outlined tile beside you (not if it missed, reeled, or the tile's
      // been taken)
      else if (w.move === 'sidestep' && w.to && m.alive && !m.skipNextTurn && !(m.x !== w.ox || m.y !== w.oy)) {
        const [sx, sy] = w.to;
        if (this.map.standable(sx, sy) && !this.actorAt(sx, sy)) {
          const from = [m.x, m.y];
          [m.x, m.y] = [sx, sy];
          this.events.push({ type: 'actorSlide', a: m, from });
          const [tx, ty] = w.tiles[0];
          m.a5Face = this.a5FaceToward(tx - m.x, ty - m.y) || m.a5Face;
          if (tx !== m.x) m.facing = Math.sign(tx - m.x);
        }
      }
      return;
    }
    // a bolt or an arrow: the first one in its line takes it
    const spell = w.kind === 'spell';
    const hit = w.tiles.map(([x, y]) => this.actorAt(x, y)).find((a) => a && a !== m && a.alive);
    const end = hit ? [hit.x, hit.y] : w.tiles[w.tiles.length - 1];
    this.events.push({ type: 'ball', from: [m.x, m.y], to: end, colors: spell ? ['#9fd0ff', '#4f9dff', '#2050ff'] : ['#e8e0d0', '#b0a080', '#806040'] });
    // (an arrow's loosing; a bolt's casting was heard as it wound up)
    if (!spell) this.events.push({ type: 'sfx', name: 'combat_bow_fire', vol: this.farVol(m.x, m.y) });
    if (!hit) return this.a5Whiff(m);
    let dmg = this.a5Roll(m, w.mult);
    const [hsx, hsy] = w.src || [m.x, m.y];
    const hg = hit.isPlayer ? this.a5G(hit, hsx, hsy) : null;
    if (hit.isPlayer && hg === (spell ? 'spell' : 'blow') && hit.guardQ < 1) {
      // Bubbles: played partly, the guard only takes some of it
      this.float(hit, hit.guardQ > 0 ? 'Partly guarded' : 'Missed the guard', '#d8c890', true);
      dmg = Math.max(hit.guardQ > 0 ? 0 : 1, Math.round(dmg * (1 - hit.guardQ)));
      if (dmg > 0) {
        this.a5HitSfx(hit, m.x, m.y);
        this.damage(m, hit, dmg);
      }
      return;
    }
    if (hit.isPlayer && hg === (spell ? 'spell' : 'blow')) {
      if (w.src && m.alive && !m.a5PatternMid) this.stagger(m);
      {
        // back the way it came, into the first one in its way
        this.float(hit, spell ? 'Absorbed!' : 'Deflected!', spell ? COLOR.spell : '#e8e0d0', true);
        this.a5GuardSfx(spell ? 'spell' : 'blow');
        if (!spell) this.events.push({ type: 'sfx', name: 'combat_bow_fire', delay: 0.08 });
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
    this.a5HitSfx(hit, m.x, m.y);
    this.damage(m, hit, dmg);
  };

  // ---------- your guard ----------
  // ---------- sounds (all the original's, from your SWF) ----------
  // A bolt, arrow or hex striking someone, as it arrives (a thrown ball
  // takes up to a quarter of a second): playerhit on you, enemyhit on them.
  P.a5HitSfx = function (who, fx, fy) {
    const d = Math.max(Math.abs(who.x - fx), Math.abs(who.y - fy));
    this.events.push({ type: 'sfx', name: who.isPlayer ? 'playerhit' : 'enemyhit', vol: who.isPlayer ? 1 : this.farVol(who.x, who.y), delay: Math.min(0.25, d * 0.1) });
  };
  // Your guard doing its job: a Parry's clang, an Absorb's chime (full
  // volume: it's yours).
  P.a5GuardSfx = function (kind) {
    if (kind === 'spell') this.events.push({ type: 'sfx', name: 'spellequipped' });
    else this.events.push({ type: 'sfx', name: ['combat_metal_blocked1', 'combat_metal_blocked2', 'combat_metal_blocked4', 'combat_metal_blocked5'] });
  };
  // Someone driven into a wall or another fighter.
  P.a5ThudSfx = function (a) {
    this.events.push({ type: 'sfx', name: ['combat_unarmed_hit1', 'combat_unarmed_hit2', 'combat_unarmed_hit3'], vol: this.farVol(a.x, a.y) });
  };

  P.raiseGuard = function (kind, quality = 1, face = null) {
    if (!this.a5Rules()) return false;
    const p = this.player;
    // Facing: it turns you, and covers the three tiles in front of you
    if (this.a5Facing()) {
      p.a5Face = face || p.a5Face || [0, -1];
      p.guardFace = p.a5Face;
      p.guardAt = [p.x, p.y];
    }
    p.guard = kind;
    // (a Mirror Knight reads it)
    p.a5LastGuard = kind;
    // Bubbles: how much of its pattern you hit (1: all of it)
    p.guardQ = quality == null ? 1 : quality;
    p.lastTile = [p.x, p.y];
    // (Facing: with the way it's turned, ↑ → ↓ ←)
    const arrow = this.a5Facing() ? ' ' + ({ '0,-1': '↑', '1,0': '→', '0,1': '↓', '-1,0': '←' }[p.guardFace.join(',')] || '') : '';
    const useful = this.a5GuardUseful(kind);
    // (one word over you at a time: a wasted guard says only Off balance!,
    // since everything at that spot at once runs together)
    if (useful) this.float(p, (kind === 'blow' ? 'Parry' : 'Absorb') + arrow, kind === 'blow' ? '#d8e4f0' : '#9fd0ff', true);
    if (this.a5Facing()) this.msg(`${kind === 'blow' ? 'Parry' : 'Absorb'} ${{ '0,-1': 'up', '1,0': 'right', '0,1': 'down', '-1,0': 'left' }[p.guardFace.join(',')] || ''}.`);
    // (it used to ask for 'swing' and 'spellcharge', sounds the SWF hasn't
    // got, so guarding was silent)
    this.events.push({ type: 'sfx', name: kind === 'blow' ? 'equipment_armour' : 'potionequipped', vol: kind === 'blow' ? 0.7 : 1 });
    // a guard that meets nothing before your next move leaves you off
    // balance: you lose your next turn
    if (!useful) {
      p.a5Stagger = true;
      // (and the lost turn it costs shows no Stunned over it, nor its beep)
      p.a5StunQuiet = true;
      this.float(p, 'Off balance!', '#ffb040', true);
      this.events.push({ type: 'sfx', name: 'playermiss', delay: 0.15 });
      this.a5WhiffTips = (this.a5WhiffTips || 0) + 1;
      if (this.a5WhiffTips <= 2) this.msg(`Nothing ${this.a5Facing() ? 'in front of you ' : ''}was about to hit you there, so your ${kind === 'blow' ? 'Parry' : 'Absorb'} left you off balance: you lose your next turn. Guard only against an attack that lands before your next move.`);
    }
    return true;
  };

  // Facing's first tips
  P.a5FaceTip = function (what) {
    this.a5FaceTips = this.a5FaceTips || {};
    if (this.a5FaceTips[what]) return;
    this.a5FaceTips[what] = true;
    if (what === 'guard') this.msg('A raised guard covers only the tiles in front of its owner: step to its side, or wait it out.');
    if (what === 'side') this.msg('A side step strikes from where it stands, then steps to the outlined tile beside you, to come at you from there next time.');
  };

  // A guard that did its job: every spell you know gains a third of a charge.
  P.a5Guarded = function (p, from) {
    // Techniques: a guard that works takes two moves off the wait
    if (this.a5Mode === 'tech') p.a5TechCd = Math.max(0, (p.a5TechCd || 0) - 2);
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
    for (const o of hitList) if (o.alive) {
      this.a5HitSfx(o, p.x, p.y);
      this.damage(p, o, dmg, { reflect: true });
    }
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
  P.guardBlocks = function (att, def, from) {
    if (!this.a5Rules()) return false;
    const adjacent = Math.abs(att.x - def.x) + Math.abs(att.y - def.y) === 1 || (this.a5Facing() && Math.abs(att.x - def.x) === 1 && Math.abs(att.y - def.y) === 1);
    const dg = def.isPlayer ? this.a5G(def, from ? from[0] : att.x, from ? from[1] : att.y) : null;
    if (def.isPlayer && dg === 'blow' && def.guardQ < 1) {
      this.float(def, def.guardQ > 0 ? 'Partly parried' : 'Missed the parry', '#d8c890', true);
      return 1 - def.guardQ;
    }
    if (def.isPlayer && dg === 'blow') {
      this.float(def, 'Parried!', '#d8e4f0', true);
      this.events.push({ type: 'block', a: att, d: def, parry: true });
      // (a pattern's blow from another side: it reels where it stands)
      const indirect = from && (from[0] !== att.x || from[1] !== att.y);
      if (att.a5PatternMid) {
        // (a pattern's earlier blow: turned aside, and the next one comes)
      } else if (adjacent && !indirect) this.a5Riposte(def, att);
      else if (att.stance || indirect) this.stagger(att);
      this.a5Guarded(def, att);
      return true;
    }
    // (Facing: its guard covers only the tiles in front of it)
    if (def.kind === 'mob' && def.guardUp === 'blow' && adjacent && !this.a5Disabled(def) && (!this.a5Facing() || this.a5Covers(def.a5Face, att.x - def.x, att.y - def.y))) {
      def.guardHit = true;
      this.float(def, 'Parried!', '#d8e4f0', true);
      if (att.isPlayer) {
        this.a5GuardHitTips = (this.a5GuardHitTips || 0) + 1;
        if (this.a5GuardHitTips <= 2) this.msg(`You swung into ${def.name}'s raised guard: it throws you back a step and stuns you. You lose your next turn, and its counter lands in it.`);
      }
      this.events.push({ type: 'block', a: att, d: def });
      this.a5Riposte(def, att);
      if (att.isPlayer) this.a5CounterWind(def, att);
      return true;
    }
    return false;
  };

  // A raised guard you swung into: its owner winds up a counter on you at
  // once, marked like any other blow, and it lands in the turn you lose
  // (a5PassStun). It never lets it go on its own.
  P.a5CounterWind = function (m, p) {
    if (!m.alive || !p.alive || this.a5Disabled(m) || m.skipNextTurn || m.windup) return;
    const dx = p.x - m.x, dy = p.y - m.y;
    if (!(Math.abs(dx) + Math.abs(dy) === 1 || (this.a5Facing() && Math.abs(dx) === 1 && Math.abs(dy) === 1))) return;
    p.a5StunBy = m;
    if (this.a5Facing()) m.a5Face = this.a5FaceToward(dx, dy) || m.a5Face;
    if (dx) m.facing = Math.sign(dx);
    m.windup = { move: 'cut', kind: 'blow', left: 1, mult: (m.a5 && m.a5.mult) || 2, at: this.turns, tiles: [[p.x, p.y]], seq: (this.a5Seq = (this.a5Seq || 0) + 1), ox: m.x, oy: m.y, chain: null, stepNo: 0, to: null, counter: true };
    this.a5Mark(m);
  };

  // The parried striker reels back a step and the parrier follows it in;
  // if something stands behind it they crash together, and both lose a turn.
  // (a5Riposte, not riposte: that name is Vital Strike's, in spells.js)
  P.a5Riposte = function (by, att) {
    this.stagger(att);
    if (att.big || (att.a5 && att.a5.heavy)) return;
    if (by.isPlayer && this.a5Mode === 'styles' && by.classId !== 'FIGHTER' && this.styleRiposte(by, att)) return;
    const dx = att.x - by.x, dy = att.y - by.y;
    const bx = att.x + dx, by2 = att.y + dy;
    const behind = this.actorAt(bx, by2);
    if (behind && behind !== att) {
      this.stagger(behind);
      if (this.visible(bx, by2)) this.float(behind, 'Clash!', '#ffd060');
      this.a5ThudSfx(behind);
      return;
    }
    if (!this.map.standable(bx, by2) || (this.map.get(bx, by2) || '').startsWith('door')) {
      // (you: 'Stunned' is what shows over you; one word there at a time)
      if (this.visible(att.x, att.y) && !att.isPlayer) this.float(att, 'Slammed!', '#ffd060');
      this.a5ThudSfx(att);
      return;
    }
    // (you aren't shoved onto a marked tile: you just reel where you stand)
    if (att.isPlayer && this.a5Marked(bx, by2)) return;
    const [ox, oy] = [att.x, att.y];
    att.x = bx;
    att.y = by2;
    this.events.push({ type: 'actorSlide', a: att, from: [ox, oy] });
    // and you don't follow it in onto a marked tile (in Facing your guard
    // still covers what was in front of you where you raised it)
    if (by.isPlayer && this.a5Marked(ox, oy)) return;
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
        if (free(bx, by) && !this.a5Marked(bx, by)) slide(p, bx, by);
        else if (this.a5Marked(att.x, att.y)) {
          // (no slipping onto a marked tile: it only reels)
        } else {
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
          this.a5ThudSfx(there);
        } else if (free(bx, by)) {
          slide(att, bx, by);
          this.float(att, 'Thrown!', '#ffd060');
          this.a5ThudSfx(att);
        } else {
          this.float(att, 'Slammed!', '#ffd060');
          this.a5ThudSfx(att);
        }
        break;
      }
      case 'RANGER': {
        let moved = 0;
        for (let k = 0; k < 2 && free(p.x - dx, p.y - dy) && !this.a5Marked(p.x - dx, p.y - dy); k++) {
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
      if (a.stance) a.a5OpenTurn = this.turns;
    }
    // (you: 'Stunned' shows when the turn you lose comes)
    if (!a.isPlayer && this.visible(a.x, a.y)) this.float(a, 'Staggered', '#ffb040');
  };

  // How many moves you have before a wound-up move lands: 1 means it lands
  // before your next one (the turn loop: a monster whose points reach a turn
  // in the same tick as yours goes first). On your turn the move you're
  // about to make counts; between turns (a monster checking whether you'd
  // have a way out) only the ones still to come do, and 0 means it lands
  // before you can move at all.
  P.a5Eta = function (m) {
    const w = m.windup;
    if (!w) return null;
    if (w.counter) return 1;
    if (this.a5Mode === 'bell') return Math.max(1, this.bell || 1);
    if (this.a5Mode === 'count') return Math.max(1, w.cd || COUNT_FROM);
    const p = this.player;
    const ps = p.speedEff(), ms = m.speedEff();
    const ready = this.state === 'ready';
    const ap0 = ready ? p.ap - 60 : p.ap;
    const km = Math.ceil((60 * Math.max(1, w.left) - m.ap) / ms);
    let n = ready ? 1 : 0;
    for (let j = 1; j < 40; j++) {
      if (Math.ceil((60 * j - ap0) / ps) < km) n++;
      else break;
    }
    // (one begun since your last move waits until you've made another)
    if (n < 1 && w.at >= this.turns) n = 1;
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
    // a new bout: one through each gate at once (if there's room)
    if (this.map.arena) {
      for (const gate of this.map.arena.gates) this.a5ArenaSend(gate);
      this.a5ArenaWait = ARENA_EVERY;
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
    b.stance = true;
    this.boss = b;
    // her first bout's fighters, at her side
    const W = ARENA_WAVES[0];
    let n = 0;
    for (const [dx, dy] of [[-2, 1], [2, 1], [0, 2], [-3, 2], [3, 2]]) {
      if (n >= W.most) break;
      const x = bx + dx, y = by + dy;
      if (!this.map.standable(x, y) || this.actorAt(x, y)) continue;
      if (this.spawnMob(W.pool[rng.int(0, W.pool.length - 1)], x, y, rng, 'exact')) n++;
    }
    this.a5ArenaWait = ARENA_EVERY;
    this.a5ArenaGate = 0;
  };

  // The ring's fighters besides the Champion (not yours, nor charmed ones).
  P.a5ArenaCount = function () {
    return this.mobs.filter((m) => m.alive && m.kind === 'mob' && m !== this.boss && this.factionOf(m) !== 'player').length;
  };

  // One fighter through a gate (or just inside it): false if there's no room
  // in the ring for this bout, or the gate's blocked.
  P.a5ArenaSend = function (gate) {
    const b = this.boss, a = this.map.arena;
    if (!a || !b || !b.alive || b.mobId !== 'A5Champion') return false;
    const W = ARENA_WAVES[b.bout || 0];
    if (this.a5ArenaCount() >= W.most) return false;
    const p = this.player, inward = gate[0] < a.center[0] ? 1 : -1;
    const spots = [gate, [gate[0] + inward, gate[1]], [gate[0], gate[1] + 1], [gate[0], gate[1] - 1]];
    for (const [x, y] of spots) {
      if (!this.map.standable(x, y) || this.actorAt(x, y) || this.a5Marked(x, y)) continue;
      if (Math.abs(x - p.x) <= 1 && Math.abs(y - p.y) <= 1) continue;
      const rng = this.lrng || R;
      const m = this.spawnMob(W.pool[rng.int(0, W.pool.length - 1)], x, y, rng, 'exact');
      if (!m) return false;
      m.neverSeen = false;
      this.alert(m, p, false);
      if (this.visible(x, y)) this.events.push({ type: 'sparkle', x, y, n: 10 });
      this.events.push({ type: 'sfx', name: 'fortressgate', vol: this.farVol(x, y) });
      this.msg(`The Order sends in ${/^[AEIOU]/.test(m.name) ? 'an' : 'a'} ${m.name}.`);
      return true;
    }
    return false;
  };

  // After each of your moves in the arena: the next fighter, when it's due
  // and there's room, through the gates in turn.
  P.a5Arena = function () {
    const a = this.map.arena, b = this.boss;
    if (!a || !b || !b.alive || b.mobId !== 'A5Champion') return;
    this.a5ArenaWait = (this.a5ArenaWait == null ? ARENA_EVERY : this.a5ArenaWait) - 1;
    if (this.a5ArenaWait > 0) return;
    const gates = a.gates;
    for (let k = 0; k < gates.length; k++) {
      this.a5ArenaGate = ((this.a5ArenaGate || 0) + 1) % gates.length;
      if (this.a5ArenaSend(gates[this.a5ArenaGate])) {
        this.a5ArenaWait = ARENA_EVERY;
        return;
      }
    }
    // (no room: try again after your next move)
    this.a5ArenaWait = 1;
  };

  // Bell: after each of your moves the bell counts down; on the toll every
  // wound-up attack lands, in the order they were begun.
  const BELL_EVERY = 3;
  // Moves between tolls: quicker in the Champion's last bout.
  P.a5BellEvery = function () {
    const fast = this.boss && this.boss.alive && this.boss.bout === 2 && this.visible(this.boss.x, this.boss.y);
    return fast ? 2 : BELL_EVERY;
  };

  P.a5AfterMove = function () {
    if (!this.isAct5()) return;
    const p = this.player;
    this.a5Arena();
    // Classic rules: only the arena's fighters (and her bouts, which bring
    // more of them: her own turns don't track them under these rules)
    if (!this.a5Rules()) {
      if (this.boss && this.boss.alive && this.boss.mobId === 'A5Champion') this.a5Champion(this.boss);
      return;
    }
    this.a5Sweep();
    this.a5Bursts();
    if (this.a5Mode === 'tech') this.a5TechTick();
    if (this.a5Mode === 'count') {
      // Countdown: each wind-up's own count, landing after your third move
      const due = [];
      for (const m of this.mobs) if (m.alive && m.windup) {
        m.windup.cd = (m.windup.cd || COUNT_FROM) - 1;
        if (m.windup.cd <= 0) due.push(m);
      }
      due.sort((a, b) => a.windup.seq - b.windup.seq);
      for (const m of due) if (m.alive && m.windup) this.a5Release(m);
      return;
    }
    if (this.a5Mode !== 'bell') return;
    this.bell = (this.bell || BELL_EVERY) - 1;
    if (this.bell > 0) return;
    this.bell = this.a5BellEvery();
    this.float(p, 'Bell!', '#ffe080', true);
    this.events.push({ type: 'sfx', name: 'fortressgate', vol: 0.5 });
    this.a5Sweep();
    const ready = this.mobs.filter((m) => m.alive && m.windup).sort((a, b) => a.windup.seq - b.windup.seq);
    for (const m of ready) if (m.alive && m.windup) this.a5Release(m);
  };

  // ---------- Techniques ----------
  P.a5TechReady = function () {
    return this.isAct5() && this.a5Mode === 'tech' && !(this.player.a5TechCd > 0);
  };

  // cmd: { dx, dy } or { x, y }. True when it was used.
  P.a5Tech = function (cmd) {
    const p = this.player;
    if (!this.a5TechReady()) return false;
    const T = TECHS[p.classId] || TECHS.FIGHTER;
    let dx = cmd.dx, dy = cmd.dy;
    if (cmd.x != null && Math.abs(cmd.x - p.x) + Math.abs(cmd.y - p.y) === 1) [dx, dy] = [cmd.x - p.x, cmd.y - p.y];
    const free = (x, y) => this.map.standable(x, y) && !this.actorAt(x, y) && !(this.map.get(x, y) || '').startsWith('door');
    const slide = (a, x, y) => {
      const from = [a.x, a.y];
      a.x = x;
      a.y = y;
      this.events.push({ type: 'actorSlide', a, from });
    };
    const foeAt = (x, y) => {
      const a = this.actorAt(x, y);
      return a && a !== p && a.alive && this.hostile(p, a) ? a : null;
    };
    const roll = (mult) => {
      const [lo, hi] = this.weaponDamageRange(p);
      return Math.max(1, Math.round(R.int(lo, Math.max(lo, hi)) * mult));
    };
    let ok = false;
    if (T.aim === 'dir') {
      if (dx == null || Math.abs(dx) + Math.abs(dy) !== 1) return false;
      const [fx, fy] = [p.x + dx, p.y + dy];
      const f = foeAt(fx, fy);
      switch (p.classId) {
        case 'PUGILIST': {
          if (!f || f.big || (f.a5 && f.a5.heavy)) return false;
          const one = [p.x - dx, p.y - dy], two = [p.x - 2 * dx, p.y - 2 * dy];
          const there = this.actorAt(one[0], one[1]);
          if (there) {
            this.stagger(there);
            this.stagger(f);
            this.float(there, 'Crash!', '#ffd060');
          } else if (free(one[0], one[1])) {
            slide(f, ...(free(two[0], two[1]) ? two : one));
            this.stagger(f);
            this.float(f, 'Thrown!', '#ffd060');
          } else return false;
          ok = true;
          break;
        }
        case 'RANGER': {
          let hit = null;
          for (let k = 1; k <= (T.range || 6); k++) {
            const [x, y] = [p.x + k * dx, p.y + k * dy];
            if (!this.map.inb(x, y) || !this.map.passable(x, y)) break;
            const a = this.actorAt(x, y);
            if (a && a !== p) {
              hit = a;
              break;
            }
          }
          this.events.push({ type: 'ball', from: [p.x, p.y], to: hit ? [hit.x, hit.y] : [p.x + dx, p.y + dy], colors: ['#ffffff', '#e8e0d0', '#b0a080'] });
          if (hit && this.hostile(p, hit)) {
            this.stagger(hit);
            this.float(hit, 'Pinned!', '#ffd060');
            this.damage(p, hit, roll(0.5));
          }
          ok = true;
          break;
        }
        case 'CLERIC': {
          if (!f) return false;
          let stopped = null;
          for (let k = 0; k < 2 && f.alive; k++) {
            const [x, y] = [f.x + dx, f.y + dy];
            if (free(x, y) && !f.big) slide(f, x, y);
            else {
              stopped = this.actorAt(x, y);
              this.stagger(f);
              this.damage(p, f, roll(1));
              if (stopped && stopped.alive) {
                this.stagger(stopped);
                this.damage(p, stopped, roll(1));
                this.float(stopped, 'Crash!', '#ffd060');
              }
              break;
            }
          }
          if (!stopped && f.alive) this.stagger(f);
          ok = true;
          break;
        }
        default: {
          // the chain ball: the tile in front now, the tile behind after your next move
          if (f) this.attack(p, f, { autoHit: true, mult: 1.5 });
          else this.events.push({ type: 'miss', a: p, d: p });
          p.a5Chain = { dx, dy, due: this.turns + 1 };
          ok = true;
        }
      }
    } else {
      const { x, y } = cmd;
      if (x == null || !this.map.inb(x, y) || !this.visible(x, y)) return false;
      const d = Math.abs(x - p.x) + Math.abs(y - p.y);
      if (d < 1 || d > (T.range || 3) || !this.los(p.x, p.y, x, y)) return false;
      switch (p.classId) {
        case 'THIEF': {
          const f = foeAt(x, y);
          if (!f || f.big) return false;
          const [px, py] = [p.x, p.y];
          slide(p, f.x, f.y);
          slide(f, px, py);
          this.stagger(f);
          this.float(f, 'Swapped!', '#b0ffb0');
          ok = true;
          break;
        }
        case 'WIZARD': {
          if (!free(x, y)) return false;
          this.events.push({ type: 'sparkle', x: p.x, y: p.y, n: 10 });
          p.x = x;
          p.y = y;
          this.events.push({ type: 'sparkle', x, y, n: 10 });
          ok = true;
          break;
        }
        case 'ALCHEMIST': {
          const tiles = [[0, 0], ...RING].map(([ex, ey]) => [x + ex, y + ey]).filter(([tx, ty]) => this.map.inb(tx, ty) && this.map.passable(tx, ty));
          const id = 'a5flask' + this.turns;
          this.a5Flasks = (this.a5Flasks || []).concat([{ id, tiles, due: this.turns + 1, dmg: roll(1.5) }]);
          this.markDanger(id, tiles);
          for (const dz of this.danger) if (dz.src === id) dz.kind = 'heavy';
          this.events.push({ type: 'ball', from: [p.x, p.y], to: [x, y], colors: ['#ffd060', '#ff8040', '#c04020'] });
          ok = true;
          break;
        }
        default:
          return false;
      }
    }
    if (!ok) return false;
    // (the tick after this move takes the first one off)
    p.a5TechCd = TECH_EVERY + 1;
    p.lastTile = [p.x, p.y];
    this.float(p, T.name, '#ffe080', true);
    this.updateFov();
    return true;
  };

  // After each of your moves: the wait goes down, a chain ball comes round,
  // a flask bursts.
  P.a5TechTick = function () {
    const p = this.player;
    if (p.a5TechCd > 0) p.a5TechCd--;
    if (p.a5Chain && this.turns > p.a5Chain.due) {
      const { dx, dy } = p.a5Chain;
      p.a5Chain = null;
      const a = this.actorAt(p.x - dx, p.y - dy);
      this.events.push({ type: 'swing', a: p, d: a || p });
      if (a && a !== p && a.alive && this.hostile(p, a)) {
        this.float(p, 'Chain Ball!', '#ffe080', true);
        this.attack(p, a, { autoHit: true, mult: 1.5 });
      }
    }
  };

  P.act5Arrive = function () {
    this.bell = BELL_EVERY;
    if (this.levelIndex === 0 && this.a5Mode === 'tech') {
      const T = TECHS[this.player.classId] || TECHS.FIGHTER;
      this.msg(`Technique: ${T.name} (T, or the pad's top left). ${T.text}`);
    }
    if (this.levelIndex === 0 && this.a5Mode === 'count') this.msg('Countdown: every attack lands after three of your moves; the number over its owner counts them down.');
    if (this.levelIndex === 0 && this.a5Mode === 'bell') this.msg('Bell: every marked attack lands at once when the bell tolls, every third move. The count over their heads is the moves you have left.');
    if (this.levelIndex === 0 && this.a5Mode === 'styles') this.msg(`Styles: ${STYLE_TEXT[this.player.classId] || STYLE_TEXT.FIGHTER}`);
    if (this.levelIndex === 0 && this.a5Mode === 'bubbles') this.msg('Bubbles: when you guard, tap each circle as its ring closes, and trace each slide from its numbered end to the other, at your own pace.');
    if (this.boss && this.boss.mobId === 'A5Champion' && this.boss.alive) this.msg(`The Champion: "${CHAMPION_LINES.arrive}"`);
    if (this.levelIndex === 0 && this.a5Mode === 'classic') this.msg('Classic: the original game\'s rules. The Order\'s fighters strike as soon as they reach you; its bowmen and spellcasters shoot and cast.');
    if (this.levelIndex === 0 && this.freshArrival5 !== false && this.a5Rules()) {
      this.msg('Yellow marks are blows: Parry (Q). Blue are spells: Absorb (E). Red: nothing stops it, get off those tiles. Purple follows you: you can\'t dodge it, so guard (either guard). A guard lasts until your next move.');
      this.freshArrival5 = false;
    }
  };
}
