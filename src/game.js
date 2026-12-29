// Game state, turn loop, combat, AI, spells and items.
import { generateLevel, openDoorGfx, LevelMap } from './mapgen.js';
import { buildLevel } from './levelgen/index.js';
import { TILESETS } from './tilesets.js';
import { installSave } from './save.js';
import { STAT_FORMAT } from './statformat.js';
import { R, Rng } from './rng.js';
import {
  hitChance, critChance, resistChance, effectiveSpeed, biasedRange, xpForNext, xpForLevel,
  statFactor, DIFFICULTY, TOWER_DIFFICULTY, EQUIP_SLOTS, SPELL_SLOTS, BELT_SLOTS,
} from './rules.js';
import { computeFov, tileBrightness } from './fov.js';
import { installLoot } from './loot.js';
import { installSpells } from './spells.js';
import { installMerchant } from './merchant.js';
import { installPopulate } from './populate.js';
import { installBosses } from './bosses.js';
import { makeTowerRow, floorName, floorIntroId, installTower } from './tower.js';
import { installEffects, installNotices, installScore, installRespawn } from './effects.js';
import { installMetaHooks } from './metahooks.js';
import { Meta } from './meta.js';
import { installAct4 } from './act4.js';
import { installAct5 } from './act5.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AP_TURN = 60;
const BASE_STATS = ['attack', 'defense', 'speed', 'stealth', 'intelligence', 'faith', 'spellResist'];
const compoundPct = (x) => Math.floor((100 * x) / (100 + x));
const NEG_STATUS = new Set(['sleep', 'charm', 'fear', 'paralysis', 'blind', 'daze', 'poison', 'bleed', 'polymorph']);

let nextId = 1;

export class Actor {
  constructor(kind) {
    this.id = nextId++;
    this.kind = kind; // player | dog | mob
    this.x = 0;
    this.y = 0;
    this.ap = 0;
    this.timers = [];
    this.spells = [];
    this.intrinsic = {};
    this.faction = 'monster';
    this.alive = true;
    this.facing = 1;
    this.hp = 1;
    this.maxHp = 1;
    this.damageMin = 0;
    this.damageMax = 1;
    this.visionRadius = 8.2;
    for (const s of BASE_STATS) this[s] = 0;
  }
  get isPlayer() {
    return this.kind === 'player';
  }
  buff(stat) {
    if (stat === 'invisible' && this.isMerchant && this.sneaking) return 1;
    let v = this.intrinsic[stat] || 0;
    let scale = 1;
    if (this.kind === 'player' && stat !== 'metabolic') scale += this.buff('metabolic');
    for (const t of this.timers) if (t.buffs[stat]) v += scale * t.buffs[stat];
    if (this.equip) for (const s of EQUIP_SLOTS) {
      const it = this.equip[s];
      if (it && it.buffs[stat]) v += it.buffs[stat];
    }
    if (this.talentBuffs && this.talentBuffs[stat]) v += this.talentBuffs[stat];
    if (this.kind === 'dog') {
      if (stat === 'life') v += this.lifeBuff || 0;
      else if (stat === 'defense' && Actor.world && Actor.world.player) v += Actor.world.player.buff('dog_defense');
    }
    if (this.kind === 'player') {
      // Spitting Blood: one less attack while at 75% health or more
      if (stat === 'attack' && this.buff('spitting_blood') > 0) {
        const life = this.buff('life');
        if (this.hp + life >= 0.75 * (this.maxHp + life)) v -= 1;
      }
      // hp boost (the Dark Rosary, the Blood Sword) scales all of your health
      if (stat === 'life') {
        const boost = this.buff('lifeBoost');
        if (boost) v = Math.ceil((v * 100 + (v + this.maxHp) * boost) / 100);
      }
    }
    // standing in bushes: harder to see, easier to hit (CqActor.getTerrainBuff),
    // unless flying over them (updateTerrainBuff: a flier over a tile it
    // could fly over has no terrain effect)
    const w = Actor.world;
    if (w && w.map && (stat === 'defense' || stat === 'stealth') && w.map.get(this.x, this.y) === 'bush' && !w.overTerrain(this)) v += stat === 'defense' ? -2 : 2;
    return v;
  }
  stat(s) {
    return (this[s] || 0) + this.buff(s);
  }
  get totalMaxHp() {
    return Math.max(1, this.maxHp + this.buff('life'));
  }
  get totalHp() {
    return this.hp + this.buff('life');
  }
  speedEff() {
    return effectiveSpeed(this.stat('speed'));
  }
  has(stat) {
    return this.buff(stat) > 0;
  }
}

export class Game {
  constructor(db) {
    Actor.world = this;
    this.db = db;
    this.events = [];
    this.log = [];
    this.prompt = null;
    this.state = 'idle';
  }

  // ---------- run setup ----------
  newRun({ classId, difficulty = 1, chapter = 1, female = false, skin = 0, seed, perks = [] }) {
    const db = this.db;
    // the endless tower plays at its own difficulty, with Easy's hero stats
    this.isTower = chapter === 4;
    this.towerRows = [];
    if (this.isTower) difficulty = 0;
    this.diff = this.isTower ? { ...TOWER_DIFFICULTY } : DIFFICULTY[difficulty] || DIFFICULTY[1];
    this.difficulty = difficulty;
    this.chapter = chapter;
    this.levelIndex = 0;
    this.runSeed = seed ?? ((Math.random() * 2 ** 31) >>> 0);
    this.resetLootState();
    this.merchantsAngered = 0;
    this.freshRun = true;
    this.merchantsKilled = 0;
    this.merchantDropMask = 0;
    this.vialSpawned = false;
    this.turns = 0;
    this.kills = 0;
    this.shopChance = 0;
    const cls = db.classes.find((c) => c.ID === classId) || db.classes[0];
    const p = new Actor('player');
    p.classId = cls.ID;
    p.classRow = cls;
    p.sprite = cls.Sprite;
    p.female = female;
    p.skin = skin;
    p.faction = 'player';
    p.name = db.str(cls.ID, cls.ID);
    const rows = db.classStats.get(cls.ID) || [];
    const st = rows.find((r) => r.Difficulty === difficulty) || rows[0];
    p.attack = st.Attack;
    p.defense = st.Defense;
    p.spellResist = st.SpellResist;
    p.speed = st.Speed;
    p.stealth = st.Stealth;
    p.intelligence = st.Intelligence;
    p.faith = st.Faith;
    p.maxHp = p.hp = st.HP;
    p.damageMin = st.DamageMin;
    p.damageMax = st.DamageMax;
    if (st.BonusStat) p.intrinsic[st.BonusStat] = st.BonusVal;
    p.level = 1;
    p.xp = 0;
    // every hero sets out with 90 gold (the CqPlayer constructor)
    p.gold = 90;
    p.talentPoints = 0;
    p.talents = {};
    p.talentBuffs = {};
    p.equip = {};
    p.spells = new Array(SPELL_SLOTS).fill(null);
    p.belt = new Array(BELT_SLOTS).fill(null);
    // Class items first; '!' marks a locked spell.
    const start = cls.items.map((raw) => ({ id: raw.replace(/^!/, ''), locked: raw.startsWith('!'), enchant: '' }));
    // Perks, as the original's applyPerk: x removes a starting item, ! and & give a locked
    // spell, + gives an item with the standard enchantment, * one with a magic one.
    const perkRows = perks.map((id) => db.perks.find((r) => r.ID === id)).filter(Boolean);
    for (const pk of perkRows) {
      if (pk.ExtraGold) this.giveMoney(pk.ExtraGold, false, p);
      for (const raw of [pk.Item1, pk.Item2, pk.Item3].filter(Boolean)) {
        const c = raw[0];
        const id = '!&+*x'.includes(c) ? raw.slice(1) : raw;
        if (c === 'x') {
          const k = start.findIndex((e) => e.id === id || (id === 'FANCY_HAT' && e.id.startsWith('FANCY_HAT')));
          if (k >= 0) start.splice(k, 1);
        } else start.push({ id, locked: c === '!' || c === '&', enchant: c === '+' || c === '*' ? c : '' });
      }
      for (const [b, v] of [[pk.Buff1, pk.Buff1Val], [pk.Buff2, pk.Buff2Val], [pk.Buff3, pk.Buff3Val]]) if (b) p.intrinsic[b] = (p.intrinsic[b] || 0) + v;
    }
    p.perks = perkRows.map((r) => r.ID);
    // GameState.finalInitPhase3: Easy (CqDifficultyScheme.m_freeAnkh) starts you with an Ankh
    if (!this.isTower && (this.difficulty || 0) === 0) start.unshift({ id: 'ANKH', locked: false, enchant: '' });
    for (const e of start) {
      let item = this.makeItem(e.id === 'FANCY_HAT' ? (female ? 'FANCY_HAT_F' : 'FANCY_HAT_M') : e.id, 1);
      if (!item) continue;
      if (e.enchant === '+') this.enchantItemStandard(item);
      else if (e.enchant === '*') this.enchantItem(item, false, 1);
      if (item.kind === 'spell') {
        item.spell.locked = e.locked;
        this.learnSpell(p, item.spell);
      } else if (item.kind === 'equip') {
        p.equip[item.slot] = item;
        this.onEquipped(p, item, null);
      } else this.addToBelt(p, item);
    }
    // a fresh hero starts with every spell ready
    for (const s of p.spells) if (s) s.points = s.required;
    // Classicist: one mana pool for Magic spells, starting full
    p.mana = p.manaMax = 10000;
    if (p.buff('classicist') > 0) this.refreshMana(p);
    this.player = p;
    this.dog = null;
    this.buildSpellPool();
    this.enterLevel(0);
  }

  // Only classes that can command a pet (the Ranger) travel with the dog.
  hasPet(p) {
    return p.classId === 'RANGER';
  }

  // A new dog at the player's level (the original's CqDog constructor).
  makeDog() {
    const p = this.player;
    const d = new Actor('dog');
    d.name = 'Dog';
    d.sprite = 'dog';
    d.faction = 'player';
    d.lifeBuff = (p.talentBuffs && p.talentBuffs.dogLife) || 0;
    d.hp = d.maxHp = 1;
    d.dogRage = 0;
    this.setDogLevel(d, p.level);
    // the dog's order spell takes the place of its resurrection spell
    const k = p.spells.findIndex((s) => s && s.id === 'RESURRECT_PET');
    if (k >= 0) {
      const order = this.makeSpell('ORDER_PET');
      order.locked = true;
      p.spells[k] = order;
    }
    return d;
  }

  // Brings the dog back: at full health from the spell, or hurt on a new level.
  resurrectDog(full) {
    if (this.dog && this.dog.alive) return;
    const p = this.player;
    const d = this.makeDog();
    this.dog = d;
    this.placeAlly(d);
    // a dog brought back from death (CqDog.wasResurrected)
    d.wasResurrected = !!this.dogDied;
    if (!full) d.hp -= Math.floor(0.5 * d.maxHp);
    if (p.buff('hellhound') > 0) {
      d.sprite = 'hellhound';
      const poly = this.makeSpell('POLYSELF');
      if (poly) {
        poly.intrinsic = true;
        d.spells.push(poly);
      }
    }
    // CqDog.resurrectDog: a bark half a second later
    this.events.push({ type: 'sfx', name: 'dog_bark', vol: 0.6, delay: 0.5 });
  }

  // CqLevel.placeAlly: a random free tile (open ground, no closed door, no
  // one there) in the square 2 tiles around you, else 4, 6 or 8; in the
  // Labyrinth (Act 1's last level) never beside a closed door.
  placeAlly(a) {
    const p = this.player, m = this.map;
    const door = (x, y) => m.get(x, y) === 'doorClosed';
    const lab = !this.isTower && this.chapter === 1 && this.levelIndex + 1 === 7;
    for (let r = 2; r < 10; r += 2) {
      let pick = null, n = 0;
      for (let x = p.x - r; x <= p.x + r; x++)
        for (let y = p.y - r; y <= p.y + r; y++) {
          if (!m.inb(x, y) || !m.standable(x, y) || this.actorAt(x, y)) continue;
          if (lab && x >= 1 && x < m.w - 1 && y >= 1 && y < m.h - 1 && (door(x - 1, y) || door(x + 1, y) || door(x, y - 1) || door(x, y + 1))) continue;
          if (R.next() <= 1 / ++n) pick = [x, y];
        }
      if (pick) {
        [a.x, a.y] = pick;
        return true;
      }
    }
    return this.placeNear(a, p.x, p.y);
  }

  // Dog stats from the table row at or below the player's level, plus growth beyond it.
  setDogLevel(d, lvl) {
    let r = null;
    for (const row of this.db.dogStats) if (row.ID === 'DOG' && row.Difficulty === this.difficulty && row.Level <= lvl && (!r || row.Level > r.Level)) r = row;
    if (!r) return;
    d.hp += r.HP - d.maxHp;
    d.attack = r.Attack;
    d.defense = r.Defense;
    d.speed = r.Speed;
    d.intelligence = r.Intelligence;
    d.faith = r.Faith;
    d.maxHp = r.HP;
    d.damageMin = r.DamageMin;
    d.damageMax = r.DamageMax;
    if (lvl > r.Level) {
      const n = lvl - r.Level;
      d.attack += Math.ceil(0.5 * n);
      d.defense += n;
      d.speed += Math.floor(0.5 * n);
      d.hp += 2 * n;
      d.maxHp += 2 * n;
      const a = Math.floor(0.5 * n), b = Math.floor(0.334 * a);
      d.damageMin += b;
      d.damageMax += a - b;
    }
    d.level = lvl;
  }

  get plotRows() {
    if (this.isTower) return this.towerRows;
    return this.db.levelsOf(this.chapter);
  }
  // Is this the act's last level? (The tower has none.)
  // CqWorld.hasRouteToExit: a walkable path (doors count) from start to stairs
  hasRouteToExit(m, to = m.exit) {
    const [sx, sy] = m.start, [ex, ey] = to;
    const seen = new Uint8Array(m.w * m.h);
    const q = [sy * m.w + sx];
    seen[q[0]] = 1;
    while (q.length) {
      const k = q.pop();
      const x = k % m.w, y = (k / m.w) | 0;
      if (x === ex && y === ey) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
        const j = ny * m.w + nx;
        if (seen[j] || !(m.passable(nx, ny) || m.isDoor(nx, ny) || (nx === ex && ny === ey))) continue;
        seen[j] = 1;
        q.push(j);
      }
    }
    return false;
  }

  // CqLevel.onEnslaveMonster: a dragonling turned may bring the dragon, and
  // the act's boss turned to your side ends the act as if it had died
  onEnslaveMonster(t) {
    this.dragonTrigger(t, 'enslave');
    if (['minotaur_boss', 'dragon_boss', 'final_boss'].includes(t.sprite) && this.isLastLevel() && !this.won) {
      this.won = true;
      this.events.push({ type: 'victory', chapter: this.chapter });
    }
  }

  isLastLevel(index = this.levelIndex) {
    return !this.isTower && index === this.plotRows.length - 1;
  }

  // ---------- levels ----------
  enterLevel(index) {
    const rows = this.plotRows;
    this.levelIndex = index;
    // a tower floor is described as it is reached, following the last
    if (this.isTower && !rows[index]) rows[index] = makeTowerRow(this.db, index + 1, rows[index - 1] || null);
    const row = rows[index];
    this.plotRow = row;
    this.stairsFound = false;
    this.metaEnterArea();
    this.levelCleared = false;
    if (this.isTower) this.towerFloorStart(index + 1);
    const isLast = this.isLastLevel(index);
    const seed0 = (this.runSeed + index * 7919 + this.chapter * 104729) >>> 0;
    // the original's staged level scripts where they are ported; the start is
    // the entry tile nearest where the player left the last level
    // (on the first level the player has no tile yet: the original's -1, -1
    // makes the entry tile nearest the top left corner the start)
    const lastTile = index > 0 && this.player && Number.isFinite(this.player.x) ? { x: this.player.x, y: this.player.y } : { x: -1, y: -1 };
    // as the original's goToNextLevel: permanent allies come along, healed in full
    const allies = (this.mobs || []).filter((m) => m.alive && m.has('permanentAlly'));
    // (healPercentage(100, true): quietly, no popup)
    for (const m of allies) this.healPct(m, 1, true);
    // the whole level is made again if the failsafe below finds it unfit
    for (let attempt = 0; ; attempt++) {
      const seed = attempt ? (seed0 + attempt * 40503 * 65537) >>> 0 : seed0;
      let map = buildLevel(row, seed, { lastTile, lastLevel: isLast }) || generateLevel(row, seed, { noExit: isLast });
      // CqWorld.runRouteToExitFailsafe: a level with no way from the start to
      // the stairs is made again
      for (let k = 1; k <= 10 && !isLast && map.exit && !this.hasRouteToExit(map); k++) {
        const s2 = (seed + k * 2654435761) >>> 0;
        map = buildLevel(row, s2, { lastTile, lastLevel: isLast }) || generateLevel(row, s2, { noExit: isLast });
      }
      this.map = map;
      this.mobs = [];
      this.loot = [];
      this.boss = null;
      this.danger = [];
      this.pyres = [];
      this.hiddenBoss = null;
      this.bossScriptFlag = false;
      this.inCutscene = false;
      this.bossMusic = null;
      this.vision = 8.2 * this.visionMult();
      const p = this.player;
      p.x = map.start[0];
      p.y = map.start[1];
      this.lootCheckedAt = null;
      p.ap = AP_TURN;
      // buffs, their countdowns and spell charges all carry over, as in the original
      for (const s of p.spells) if (s) s.points = Math.max(s.points, 0);
      const lrng = new Rng(seed ^ 0x5bd1e995);
      this.lrng = lrng;
      // the dog follows you down; a ranger without one gets a new, wounded dog
      if (this.dog && this.dog.alive) this.placeAlly(this.dog);
      else {
        this.dog = null;
        if (this.hasPet(p)) this.resurrectDog(!!this.freshRun); // new run: full health; died earlier: half
      }
      // levels from the ported scripts are populated as the original does
      if (map.script) {
        this.populateOriginal(row, lrng);
        // the dragon and the final boss make scripted entrances (bosses.js)
      }
      else this.populate(row, lrng, isLast);
      // Act 4 (beta)'s roost: the boss and her altar priests
      if (this.isAct4()) this.act4Level(isLast, lrng);
      // Act 5 (experimental)'s arena: the Champion
      if (this.isAct5()) this.act5Level(isLast, lrng);
      // CqWorld.runRouteToExitFailsafe, Act 1's last level: at least two
      // minotaurs must have a way to you
      if (this.chapter === 1 && !this.isTower && isLast && attempt < 10) {
        const mins = this.mobs.filter((m) => m.alive && m.sprite !== 'minotaur_boss' && /minotaur/.test(m.sprite || ''));
        if (mins.filter((m) => this.hasRouteToExit(map, [m.x, m.y])).length < 2) continue;
      }
      break;
    }
    for (const m of allies) {
      this.placeAlly(m);
      this.mobs.push(m);
    }
    this.killsAtAreaStart = this.kills;
    // the level's monsters as they started out, so a find can still be
    // weighed against them once they're all dead (ui swapEffectLines)
    this.levelFoes = this.statFoes().map((m) => ({ name: m.name, attack: m.stat('attack'), defense: m.stat('defense'), speed: m.stat('speed'), summoned: !!m.summoned }));
    this.onNewLevelPerks();
    this.updateFov();
    if (this.isTower) this.events.push({ type: 'newLevel', title: floorName(index + 1), towerText: floorIntroId(index + 1, this.player.classId) });
    else this.events.push({ type: 'newLevel', title: this.db.str(row.Intro, ''), intro: row.Intro });
    this.freshRun = false;
    this.msg(this.levelTitle());
    if (this.isAct4()) this.act4Arrive();
    if (this.isAct5()) this.act5Arrive();
    this.saveCheckpoint();
  }

  // Monsters that fight you, for weighing your stats against (not merchants,
  // allies, traps, tentacles or the harmless).
  statFoes() {
    return this.mobs.filter((m) => m.alive && m.kind === 'mob' && m.faction === 'monster' && !m.isMerchant && m.behaviour !== 'Trap' && m.behaviour !== 'Tentacle' && m.attack > 0);
  }

  // The original's CqPlayer.onNewLevel and populateLoot, for traits.
  onNewLevelPerks() {
    const p = this.player;
    const rent = p.buff('earn_rent');
    // (CqPlayer.giveMoney shows what came in: "+N coins")
    if (rent > 0) this.float(p, this.goldText(this.giveMoney(this.isTower ? Math.round(0.5 * rent) : rent)), '#c2881d');
    this.tinker();
    if (p.buff('carapace') > 0 && p.classId !== 'PUGILIST' && R.next() < 0.2)
      this.float(p, this.db.str(R.next() < 0.5 ? 'CARAPACE_CHAT1' : 'CARAPACE_CHAT2', ''), '#ffffff');
    if (p.buff('sense_legendary') > 0) {
      const n = this.showLoot(1, 1, 1000, (l) => (l.kind === 'item' && l.item && l.item.legendary) || (l.kind === 'chest' && l.sprite === 'chest_legendary'));
      if (n > 0) this.msg(this.db.str('NOTIFY_LEGENDARY', 'I sense something of great value!'));
    }
    if (this.isTower) this.towerNewFloor();
    if (p.buff('ghost_run') > 0) this.checkGhostRunAllLoot(true);
  }

  // Ghost Run: says when there are no chests left on the level.
  checkGhostRunAllLoot(start) {
    if (this.loot.some((l) => l.kind === 'chest')) return;
    this.msg(this.db.str(start ? 'NOTIFY_LEVEL_LEMPTY' : 'NOTIFY_LEVEL_LCLEAR', start ? "There's no loot on this level!" : "That's all the loot on this level!"));
  }

  levelTitle() {
    if (this.isTower) return floorName(this.levelIndex + 1);
    const t = this.plotRow.Intro ? this.db.str(this.plotRow.Intro, '') : '';
    return `${this.db.str('ACT' + this.chapter, 'Act ' + this.chapter)}, level ${this.levelIndex + 1}${t ? ': ' + t : ''}`;
  }

  placeNear(a, x, y) {
    for (let r = 1; r < 8; r++) {
      const opts = [];
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (this.map.standable(nx, ny) && !this.actorAt(nx, ny) && this.map.get(nx, ny) !== 'stairs') opts.push([nx, ny]);
        }
      if (opts.length) {
        const [nx, ny] = R.pick(opts);
        a.x = nx;
        a.y = ny;
        return true;
      }
    }
    return false;
  }

  freeCellFar(rng, minDist, avoid = []) {
    const m = this.map;
    for (let tries = 0; tries < 300; tries++) {
      const [x, y] = rng.pick(m.floorCells);
      if (this.actorAt(x, y) || this.lootAt(x, y)) continue;
      if (m.distFromStart[m.i(x, y)] < minDist) continue;
      if (avoid.some((a) => Math.abs(a[0] - x) + Math.abs(a[1] - y) < 3)) continue;
      return [x, y];
    }
    return rng.pick(m.floorCells);
  }

  populate(row, rng, isLast) {
    const db = this.db;
    const packs = db.plotpacks.get(row.Chapter + ':' + row.Level) || [];
    let count = row.EnemyCount;
    const minDist = 8;
    // boss encounters
    if (isLast) this.spawnBoss(row, rng);
    for (let k = 0; k < (row.SpecialPack1Count || 0); k++) this.spawnPack(row.SpecialPack1ID, rng, minDist);
    const phase2Start = this.mobs.length;
    let guard = 0;
    while (count > 0 && packs.length && guard++ < 200) {
      const pp = rng.weighted(packs, (x) => x.Weight);
      if (!pp) break;
      count -= this.spawnPack(pp.PackID, rng, minDist);
    }
    // monsters that will drop loot: exactly LootCount minus ChestCount of them
    let lootCount = Math.max(0, (row.LootCount || 0) - (row.ChestCount || 0));
    // as the original's addMobsPhase3: only monsters from the random packs carry it
    const pool = this.mobs.slice(phase2Start);
    let left = pool.length;
    for (const m of pool) {
      if (rng.next() < lootCount / left) {
        m.dropsLoot = true;
        lootCount--;
      }
      left--;
    }
    // chests; past the first level one may turn out to be legendary
    for (let k = 0; k < (row.ChestCount || 0); k++) {
      const [x, y] = this.freeCellFar(rng, 4);
      const sprite = this.rollLegendaryChest() ? 'chest_legendary' : 'chest_' + Math.min(6, Math.max(1, row.ChestType || 1));
      this.loot.push({ x, y, kind: 'chest', sprite });
    }
    for (let k = 0; k < (row.SpellCount || 0); k++) {
      const [x, y] = this.freeCellFar(rng, 4);
      const sp = this.randomSpellItem();
      if (sp) this.loot.push({ x, y, kind: 'item', item: sp });
    }
    // merchant
    this.shopChance += row.ShopPercentage || 0;
    if (rng.next() * 100 < this.shopChance) {
      this.shopChance -= 100;
      const [x, y] = this.freeCellFar(rng, 5);
      const mer = this.spawnMob('Merchant', x, y, rng);
      if (mer) {
        this.initMerchant(mer);
        mer.stock = this.makeStock();
      }
    }
  }

  spawnBoss(row, rng) {
    const m = this.map;
    let pos = m.bossRoom ? [m.bossRoom.x + (m.bossRoom.w >> 1), m.bossRoom.y + (m.bossRoom.h >> 1)] : this.freeCellFar(rng, 20);
    if (!m.standable(pos[0], pos[1])) pos = this.freeCellFar(rng, 20);
    const byChapter = { 1: ['C1Boss', ['Minotaur', 'Minotaur']], 2: ['DragonBoss', ['Dragonling']], 3: ['FinalBoss', ['FinalBossTen', 'FinalBossTen', 'FinalBossEye', 'FinalBossEye']] };
    const [bossId, minions] = byChapter[row.Chapter] || ['C1Boss', []];
    const boss = this.spawnMob(bossId, pos[0], pos[1], rng);
    if (boss) {
      boss.isBoss = true;
      boss.isFinal = true;
      this.boss = boss;
    }
    for (const mid of minions) {
      const mob = this.spawnMob(mid, pos[0], pos[1], rng, true);
      if (mob && boss) mob.packId = boss.id;
    }
  }

  spawnPack(packId, rng, minDist) {
    const variants = this.db.mobpacks.get(packId);
    if (!variants) {
      // allow plain mob ids
      const [x, y] = this.freeCellFar(rng, minDist);
      return this.spawnMob(packId, x, y, rng) ? 1 : 0;
    }
    const v = rng.weighted(variants, (r) => r.Weight) || variants[0];
    const ids = [v.MobID1, v.MobID2, v.MobID3, v.MobID4, v.MobID5].filter(Boolean);
    const [x, y] = this.freeCellFar(rng, minDist);
    const pid = nextId++;
    let n = 0;
    for (const id of ids) {
      const mob = this.spawnMob(id, x, y, rng, true);
      if (mob) {
        mob.packId = pid;
        n++;
      }
    }
    return Math.max(1, n);
  }

  spawnMob(mobId, x, y, rng, near = false, tier = null) {
    const db = this.db;
    const rows = db.mobsById.get(mobId) || (db.mobsBySprite.get(mobId) ? [db.mobsBySprite.get(mobId)] : null);
    if (!rows) return null;
    const r = rng.weighted(rows, (q) => Math.max(1, q.Weight)) || rows[0];
    const m = new Actor('mob');
    m.row = r;
    m.mobId = r.MobID;
    m.sprite = r.Sprite;
    m.name = db.str(r.NameID, r.MobID);
    m.behaviour = r.Behaviour;
    m.attack = r.Attack;
    m.defense = r.Defense;
    m.spellResist = r.SpellResist;
    m.speed = r.Speed;
    // the original's mobile build makes every monster a step slower (CqMobFactory)
    m.speed -= 1;
    if (this.player && this.hasSpy(r.SpyglassGroup || '', 'speed')) m.speed -= 3;
    m.intelligence = r.Intelligence;
    m.faith = r.Faith;
    m.maxHp = m.hp = rng.int(r.VitalityMin, Math.max(r.VitalityMin, r.VitalityMax));
    m.damageMin = r.DamageMin;
    m.damageMax = r.DamageMax;
    m.xpValue = r.XP;
    m.loyalty = r.Loyalty;
    m.faction = 'monster';
    m.aware = -1;
    m.maxAware = 6 + this.diff.aiLevel;
    m.lastSawTimer = 0;
    m.inSightTimer = 0;
    m.neverSeen = true;
    for (const sid of [r.Spell1, r.Spell2, r.Spell3]) {
      if (!sid) continue;
      if (sid === 'ALLY') {
        m.faction = 'player';
        m.ally = true;
        continue;
      }
      const sp = this.makeSpell(sid);
      if (sp) {
        sp.intrinsic = true;
        m.spells.push(sp);
      }
    }
    // traps and tentacles start watching (setAware(false)), unless you calm enemies
    if ((m.behaviour === 'Trap' || m.behaviour === 'Tentacle') && !(this.player && this.player.buff('calm_enemy') !== 0)) {
      m.aware = m.maxAware;
      m.neverSeen = false;
      if (this.metaRun) this.metaRun.numEnemiesAlerted++;
    }
    // the tower's tiers: stronger, tougher, harder hitting (CqMobFactory)
    if (tier == null) tier = (this.plotRow && this.plotRow.Tier) || 0;
    m.tier = tier;
    if (tier > 0) {
      m.attack += 2 * tier;
      m.defense += 2 * tier;
      m.spellResist += Math.floor((tier + 1) / 2);
      m.speed += 3 * tier;
      m.intelligence += Math.floor((tier + 1) / 2);
      m.faith += Math.floor((tier + 1) / 2);
      m.maxHp = m.hp = Math.ceil(m.maxHp * (1 + 0.9 * tier) * Math.pow(1.25, tier));
      m.damageMin = Math.round(m.damageMin * (1 + 0.6 * tier));
      m.damageMax = Math.round(m.damageMax * (1 + 0.6 * tier));
      for (let k = 0; k < tier; k++) {
        const r4 = Math.floor(rng.next() * 3.99999);
        if (r4 === 0) m.attack++;
        else if (r4 === 1) m.defense++;
        else if (r4 === 2) m.spellResist++;
        else m.speed++;
      }
    }
    m.x = x;
    m.y = y;
    // near 'exact': right there, whatever stands in the way (the caller clears it)
    if (near !== 'exact' && (near || this.actorAt(x, y) || !this.map.standable(x, y))) {
      if (!this.placeNear(m, x, y)) return null;
    }
    m.startX = m.x;
    m.startY = m.y;
    m.lastSawTimer = 0;
    m.inSightTimer = 0;
    // Act 4 (beta)'s monsters each have a trick of their own (act4.js)
    if (r.Trait) {
      m.trait = r.Trait;
      this.traitSpawn(m);
    }
    this.mobs.push(m);
    return m;
  }

  // ---------- items ----------
  makeSpell(id) {
    // Headbutt has a male and a female version (CqSpellFactory)
    if (id === 'HEADBUTT') id = this.player && this.player.female ? 'HEADBUTT_F' : 'HEADBUTT_M';
    const row = this.db.spellsById.get(id);
    if (!row) return null;
    return {
      id,
      row,
      name: this.db.str(id, id),
      sprite: row.Sprite,
      required: Math.max(1, row.StatPoints),
      // as in the original, a spell comes into the world fully charged
      points: Math.max(1, row.StatPoints),
      locked: false,
      target: row.Target,
      range: row.Range + 0.5,
      aoe: 0.1 * row.AoE,
      magical: row.Magical === 1,
      holy: row.Holy === 1 || row.Holy === 3,
      unholy: row.Holy === 0 || row.Holy === 3,
      chargeStat: row.Stat || 'none',
    };
  }

  addToBelt(p, item) {
    const max = item.stackMax || 2, n = item.count || 1;
    // (CqItemSlot.canStackItem: only while the whole lot still fits the
    // stack; it took any lot into a slot short of full, so a pair picked up
    // onto a single made three)
    for (const s of p.belt) if (s && s.id === item.id && s.count + n <= (s.stackMax || max)) {
      s.count += n;
      return true;
    }
    const k = p.belt.indexOf(null);
    if (k < 0) return false;
    p.belt[k] = { ...item, count: item.count || 1 };
    return true;
  }

  learnSpell(p, spell, slot) {
    if (slot == null) slot = p.spells.indexOf(null);
    if (slot < 0) return false;
    p.spells[slot] = spell;
    if (p.isPlayer && p.buff('classicist') > 0) this.refreshMana(p);
    if (p.isPlayer && this.meta) this.metaSpellsEquipped();
    return true;
  }

  // ---------- Classicist mana (the original's CqPlayer mana pool) ----------
  // How far mana goes: grows with intelligence and each Magic spell carried.
  manaScale(p) {
    const s = Math.sqrt(statFactor(p.stat('intelligence')) / 10);
    let f = 0.67;
    for (const sp of p.spells) if (sp && sp.unholy) f += 0.33;
    return 0.236 * s * f;
  }
  // A spell's mana cost (CqSpell.getManaCost).
  manaCost(p, s) {
    let base = s.required * 6, k = 0.11;
    if (s.chargeStat === 'xp') {
      base = s.required * 3;
      if (s.row.Effect === 'enslave') base *= 6;
    }
    if (s.holy) k = 2 * k * (10 / statFactor(p.stat('faith')));
    return 600 + Math.ceil(k * base);
  }
  // Each Magic spell shows as charged when the pool can pay for it, partly
  // charged in proportion otherwise.
  refreshMana(p) {
    if (p.mana == null) p.mana = p.manaMax = 10000;
    const scale = this.manaScale(p), unit = 150;
    const have = (p.mana * scale) / unit;
    for (const s of p.spells) {
      if (!s || !s.unholy) continue;
      const need = Math.ceil(this.manaCost(p, s) / unit);
      s.points = need <= have - 0.01 ? s.required : (have / need) * s.required;
      if (s.id === 'ENSLAVE' && this.mobs && this.mobs.some((m) => m.alive && m.has('enslave'))) s.points = 0;
    }
  }
  adjustMana(p, n) {
    p.mana = Math.round(Math.max(0, Math.min(p.mana + n, p.manaMax)));
    this.refreshMana(p);
  }
  adjustMaxMana(p, n) {
    p.manaMax = Math.round(Math.max(0, Math.min(p.manaMax + n, 10000)));
    this.refreshMana(p);
  }
  // The bar's numbers: what the pool holds, in spell units.
  manaShown(p) {
    const scale = this.manaScale(p);
    return [Math.floor((p.mana * scale) / 150), Math.floor((p.manaMax * scale) / 150)];
  }
  // What the pool gains each turn (chargeSpells), raw, and in the bar's units.
  manaRegen(p) {
    return Math.round((Math.sqrt(statFactor(p.stat('intelligence')) / 10) * p.buff('classicist')) / this.manaScale(p));
  }
  manaRegenShown(p) {
    return (this.manaRegen(p) * this.manaScale(p)) / 150;
  }
  // A Magic spell's price for a Classicist, in the bar's units (the number the
  // original prints on the spell's slot), what the pool holds now, how much it
  // refills each turn (chargeSpells), and the turns until it can pay (null if
  // it never can until the max grows).
  manaInfo(p, s) {
    const scale = this.manaScale(p), unit = 150;
    const cost = Math.ceil(this.manaCost(p, s) / unit);
    const [have, max] = this.manaShown(p);
    const regen = this.manaRegen(p);
    const perTurn = (regen * scale) / unit;
    let turns = 0;
    if (cost > (p.mana * scale) / unit - 0.01) {
      const need = ((cost + 0.01) * unit) / scale;
      turns = need > p.manaMax || regen <= 0 ? null : Math.ceil((need - p.mana) / regen);
    }
    return { cost, have, max, perTurn, turns };
  }

  // ---------- queries ----------
  actorAt(x, y) {
    const p = this.player;
    if (p && p.alive && p.x === x && p.y === y) return p;
    if (this.dog && this.dog.alive && this.dog.x === x && this.dog.y === y) return this.dog;
    for (const m of this.mobs) if (m.alive && m.x === x && m.y === y) return m;
    // the dragon and the shown final boss fill more than one tile
    for (const m of this.mobs) if (m.alive && m.big && Game.footprintHas(m, x, y)) return m;
    return null;
  }
  lootAt(x, y) {
    return this.loot.find((l) => l.x === x && l.y === y);
  }
  allActors() {
    const out = [this.player];
    if (this.dog && this.dog.alive) out.push(this.dog);
    for (const m of this.mobs) if (m.alive) out.push(m);
    if (this.hiddenBoss && this.hiddenBoss.alive) out.push(this.hiddenBoss);
    return out;
  }
  hostile(a, b) {
    if (!a || !b || a === b) return false;
    const fa = this.factionOf(a), fb = this.factionOf(b);
    if (fa === 'neutral' || fb === 'neutral') return false;
    return fa !== fb;
  }
  factionOf(a) {
    return a.faction;
  }
  visible(x, y) {
    return this.map.inb(x, y) && this.map.vis[this.map.i(x, y)] === 1;
  }
  los(ax, ay, bx, by) {
    let x = ax, y = ay;
    const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
    const sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
    let err = dx - dy;
    while (!(x === bx && y === by)) {
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
      if (x === bx && y === by) break;
      if (this.map.opaque(x, y)) return false;
    }
    return true;
  }
  distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  // CqActor.checkLineOfSight: what a monster needs to aim a spell. It must be
  // within the monster's sight, and points every half tile along the line
  // must be clear of anything that blocks or even partly blocks the view
  // (bushes and the like).
  sightLine(a, tx, ty) {
    const dx = tx - a.x, dy = ty - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > (a.visionRadius || 8.2) * this.visionMult()) return false;
    for (let t = 0.5; t < d; t += 0.5) {
      const x = Math.round(a.x + dx * (t / d)), y = Math.round(a.y + dy * (t / d));
      if (this.map.viewFlag(x, y, false) !== 0) return false;
    }
    return true;
  }

  updateFov() {
    const m = this.map;
    m.vis.fill(0);
    const p = this.player;
    // as the original's mobile build: extra vision helps, up to 65% of full sight
    let radius = Math.max(this.vision, Math.min(8.2 * 0.65, this.vision + 0.1 * p.buff('vision_boost')));
    if (p.has('blind')) radius = 1.5;
    const roofs = [];
    const amt = new Float32Array(m.w * m.h);
    const flying = p.buff('flight') > 0;
    // standing in tall cover (a partly see-through prop) cuts sight to 2.5
    if (!flying && m.viewFlag(p.x, p.y, false) === 1) radius = 2.5;
    this.sightRadius = radius;
    computeFov(p.x, p.y, radius, (x, y) => m.viewFlag(x, y, flying), (x, y, a) => {
      if (!m.inb(x, y)) return;
      const k = m.i(x, y);
      amt[k] = Math.min(1, amt[k] + a);
      if (m.vis[k]) return;
      m.vis[k] = 1;
      m.seen[k] = 1;
      if (m.type[k] === 'building') roofs.push(k);
    });
    // during a boss's entrance the view also opens around it
    if (this.panView) {
      const [vx, vy] = this.panView;
      computeFov(vx, vy, 8.2, (x, y) => m.viewFlag(x, y, false), (x, y, a) => {
        if (!m.inb(x, y)) return;
        const k = m.i(x, y);
        amt[k] = Math.min(1, amt[k] + a);
        m.vis[k] = 1;
        m.seen[k] = 1;
      });
    }

    // a building is seen whole once any of its walls is in view
    const done = new Set();
    for (const start of roofs) {
      if (done.has(start)) continue;
      const st = [start];
      done.add(start);
      while (st.length) {
        const c = st.pop();
        m.vis[c] = 1;
        m.seen[c] = 1;
        const cx = c % m.w, cy = (c / m.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy;
          if (!m.inb(nx, ny)) continue;
          const nk = m.i(nx, ny);
          if (!done.has(nk) && m.type[nk] === 'building') {
            done.add(nk);
            st.push(nk);
          }
        }
      }
    }
    if (!m.light || m.light.length !== m.w * m.h) m.light = new Uint8Array(m.w * m.h);
    for (let k = 0; k < m.light.length; k++) {
      if (m.vis[k]) {
        const x = k % m.w, y = (k / m.w) | 0;
        const pd = Math.hypot(x - p.x, y - p.y);
        const vd = this.panView ? Math.hypot(x - this.panView[0], y - this.panView[1]) : Infinity;
        m.light[k] = pd <= radius || !this.panView ? tileBrightness(amt[k], pd, radius) : tileBrightness(amt[k], vd, 8.2);
      } else m.light[k] = m.seen[k] ? 64 : 0;
    }
    this.levelNotices();
  }

  // ---------- messaging ----------
  msg(text) {
    this.log.push(text);
    if (this.log.length > 60) this.log.shift();
    this.events.push({ type: 'msg', text });
  }
  // As the original's showDamageText: red by default, gold for the player's
  // crits, green for poison, cyan for thorns; big for crits, sneak attacks,
  // spells and self harm.
  damageText(src, a, dmg, opts = {}) {
    if (!(dmg > 0) || !(a.isPlayer || this.visible(a.x, a.y))) return;
    const color = opts.kind === 'poison' ? '#28a921' : opts.kind === 'thorns' ? '#00ffff' : opts.crit && src && src.isPlayer ? '#ffe140' : '#ff2222';
    const big = opts.big != null ? opts.big : !!(opts.crit || opts.sneak || opts.spell || opts.self);
    this.events.push({ type: 'text', x: a.x, y: a.y, text: (opts.crit ? 'crit ' : '') + dmg, color, dmg: big ? 'big' : 'small' });
  }
  // now: shown at once rather than waiting its turn over that spot
  float(a, text, color = '#fff', now = false) {
    if (a.isPlayer || this.visible(a.x, a.y)) this.events.push({ type: 'text', x: a.x, y: a.y, text, color, ...(now && { now: true }) });
  }

  // CqActor.showBuff: a stat change, in the original's words and colours
  showBuff(a, n, stat, color = null) {
    const f = STAT_FORMAT[stat];
    const name = this.db.str(stat, stat);
    let text;
    if (f === 'PERCENTAGE') text = `${n > 0 ? '+' : ''}${n}% ${name}`;
    else if (f === 'PERCENTAGE_COMPOUND') {
      const c = Math.trunc((100 * n) / (100 + n));
      text = `${c > 0 ? '+' : ''}${c}% ${name}`;
    } else text = `${n > 0 ? '+' : ''}${n} ${name}`;
    this.float(a, text, color || { attack: '#4be916', defense: '#3c1cff', speed: '#edd112' }[stat] || '#ffffff');
  }

  // CqActor.showWeaponDamage: the player's damage range after a change
  showWeaponDamage(a = this.player) {
    const [lo, hi] = this.weaponDamageRange(a);
    this.float(a, `${lo} - ${hi} ${this.db.str('damage', 'damage')}`, '#ed7922');
  }

  // Your melee damage range with what you wear now (CqActor.showWeaponDamage)
  weaponDamageRange(a = this.player) {
    let lo = 0, hi = 0;
    for (const sl of EQUIP_SLOTS) {
      const it = a.equip && a.equip[sl];
      if (it) {
        lo += it.dmin || 0;
        hi += it.dmax || 0;
      }
    }
    if (lo <= 0) {
      lo = a.damageMin;
      hi = a.damageMax;
    }
    const minB = a.buff('minDamage');
    if (minB > 0) {
      lo += minB;
      while (lo > hi) {
        lo--;
        hi++;
      }
    }
    const flat = a.buff('damage');
    if (flat > 0) {
      lo += flat;
      hi += flat;
    }
    if (a.buff('sneakWeapon') > 0 && a.buff('sneak_damage') !== 0) {
      const m = (100 + a.buff('sneak_damage')) / 100;
      lo = Math.floor(lo * m);
      hi = Math.floor(hi * m);
    }
    return [lo, hi];
  }

  // The found-item dialog's Equip: each stat that changes (CqMobileItemDialog.equipItem)
  showEquipBuffs(p, item, old, skipHidden = true) {
    const shown = (k) => !skipHidden || STAT_FORMAT[k] !== 'HIDE';
    if (old) for (const k of Object.keys(old.buffs)) {
      const d = (item.buffs[k] || 0) - (old.buffs[k] || 0);
      if (d !== 0 && shown(k)) this.showBuff(p, d, k);
    }
    for (const [k, v] of Object.entries(item.buffs)) if ((!old || !(old.buffs[k] || 0)) && shown(k)) this.showBuff(p, v, k);
  }

  // ---------- player commands ----------
  // Returns true if the command used up the player's turn.
  playerAct(cmd) {
    if (this.state !== 'ready' || this.prompt) return false;
    const p = this.player;
    let used = false;
    // (Act 4 (beta): a Zealot that falls to your own blow burns a turn longer)
    this.inPlayerAct = true;
    if (cmd.type === 'move') {
      let { dx, dy } = cmd;
      // Act 5 (experimental), Facing: a step to a corner only as a blow at a
      // foe standing there
      if (dx && dy && this.a5Rules && this.a5Rules()) {
        const a = this.actorAt(p.x + dx, p.y + dy);
        if (!(this.a5Facing && this.a5Facing() && a && a !== p && this.hostile(p, a) && Math.abs(dx) === 1 && Math.abs(dy) === 1)) {
          this.inPlayerAct = false;
          return false;
        }
      }
      // GameState's move: dazed, you stumble a random way two times in three
      if (p.has('daze') && R.next() < 0.67) [dx, dy] = [[-1, 0], [1, 0], [0, -1], [0, 1]][R.int(0, 3)];
      used = this.playerMoveTracked(dx, dy);
      // Act 5 (experimental), Facing: a step or a blow turns you that way
      if (used && this.a5Rules()) p.a5Face = dx && dy ? this.a5FaceToward(dx, dy) : [Math.sign(dx), Math.sign(dy)];
      // pushing into a wall slides you along it toward the nearest opening
      if (!used && this.state === 'ready' && !this.prompt) {
        const s = this.pickBestSlide(dx, dy, cmd.hint || null);
        if (s) used = this.playerMoveTracked(s[0], s[1]);
        if (used && this.a5Rules()) p.a5Face = [Math.sign(s[0]), Math.sign(s[1])];
      }
    }
    else if (cmd.type === 'wait') {
      used = true;
      // GameState.playerActInPlace: you stand still, so where you're heading is here
      p.lastTile = [p.x, p.y];
      this.breakWindrunner(p);
      this.float(p, this.db.str('POPUP_WAIT', 'Skip Turn'), '#c2881d', true);
      // GameState.playerActInPlace: the two ticks by turns
      this.events.push({ type: 'sfx', name: this.waitTick ? 'movement_tick2' : 'movement_tick1' });
      this.waitTick = !this.waitTick;
      this.pickupHere(true);
      this.restCharge(p);
    } else if (cmd.type === 'guard') used = this.raiseGuard(cmd.kind, cmd.quality, cmd.dx != null && (cmd.dx || cmd.dy) ? [Math.sign(cmd.dx), Math.sign(cmd.dy)] : null);
    else if (cmd.type === 'tech') used = this.a5Tech(cmd);
    else if (cmd.type === 'cast') used = this.playerCast(cmd.slot, cmd.x, cmd.y);
    else if (cmd.type === 'use') used = this.playerUse(cmd.slot, cmd.x, cmd.y);
    else if (cmd.type === 'useLoot') used = this.playerUseLoot(cmd.loot, cmd.x, cmd.y);
    else if (cmd.type === 'descend') used = this.tryDescend();
    else if (cmd.type === 'combine') used = this.combineItems(cmd.a, cmd.b);
    // a skill or item that moved you onto something
    if (used && !this.prompt) this.checkLandedOn();
    if (used) this.endPlayerTurn();
    // Act 5 (experimental): the bell, a technique's after-swing
    if (used) this.a5AfterMove();
    this.inPlayerAct = false;
    return used;
  }

  // GameState.pickBestSlide: blocked going (dx, dy), look along the wall both
  // ways for the nearest gap that leads on in that direction, preferring not
  // to go back the way you came; on a tie, the gap that runs deeper wins.
  // hint, if given, is the side the input leaned toward.
  pickBestSlide(dx, dy, hint) {
    const p = this.player, m = this.map;
    const blocks = (ox, oy) => {
      const x = p.x + ox, y = p.y + oy;
      if (!m.inb(x, y)) return true;
      const t = m.get(x, y);
      return !m.passable(x, y) && t !== 'doorClosed' && t !== 'doorOpen';
    };
    const a = [-dy, -dx], b = [dy, dx];
    let goA = true, goB = true, foundA = false, foundB = false, cameA = false, cameB = false;
    if (p.lastTile) {
      cameA = p.lastTile[0] === p.x + a[0] && p.lastTile[1] === p.y + a[1];
      cameB = p.lastTile[0] === p.x + b[0] && p.lastTile[1] === p.y + b[1];
    }
    if (hint) {
      if (hint[0] === a[0] && hint[1] === a[1]) { goB = false; cameA = false; }
      else if (hint[0] === b[0] && hint[1] === b[1]) { goA = false; cameB = false; }
    }
    let oa = [0, 0], ob = [0, 0], ta = [0, 0], tb = [0, 0];
    for (let guard = 0; (goA || goB) && !((foundA && !cameA) || (foundB && !cameB)) && guard < 200; guard++) {
      if (goA) {
        oa = [oa[0] + a[0], oa[1] + a[1]];
        if (blocks(oa[0], oa[1])) goA = false;
        else {
          ta = [oa[0] + dx, oa[1] + dy];
          if (!blocks(ta[0], ta[1])) foundA = true;
        }
      }
      if (goB) {
        ob = [ob[0] + b[0], ob[1] + b[1]];
        if (blocks(ob[0], ob[1])) goB = false;
        else {
          tb = [ob[0] + dx, ob[1] + dy];
          if (!blocks(tb[0], tb[1])) foundB = true;
        }
      }
    }
    if (cameA || cameB) {
      if (goA && cameB) { foundA = true; foundB = goB = false; }
      if (goB && cameA) { foundB = true; foundA = goA = false; }
    }
    if (foundA && foundB) {
      for (let guard = 0; goA && goB && guard < 200; guard++) {
        ta = [ta[0] + dx, ta[1] + dy];
        tb = [tb[0] + dx, tb[1] + dy];
        if (blocks(ta[0], ta[1])) goA = false;
        if (blocks(tb[0], tb[1])) goB = false;
      }
      if (goA || goB) {
        foundA = foundA && goA;
        foundB = foundB && goB;
      }
    }
    if (foundA) return a;
    if (foundB) return b;
    return null;
  }

  // Resting (the original's playerActInPlace) reloads skills that charge by
  // rest, the Pistol: 60 points a rest, faster with gun_reload.
  restCharge(p) {
    for (const s of p.spells) {
      if (!s || s.chargeStat !== 'rest' || s.points >= s.required) continue;
      let add = 60;
      if (s.id === 'PISTOL') add *= (100 + p.buff('gun_reload')) / 100;
      s.points = Math.min(s.required, s.points + add);
      if (s.points >= s.required && s.id === 'PISTOL') this.events.push({ type: 'sfx', name: 'combat_gun_reload' });
    }
  }

  // The original tracks the last two tiles for windrunners and for where a
  // pet expects you to be heading.
  playerMoveTracked(dx, dy) {
    const p = this.player;
    if (!p.lastTile) p.lastTile = [p.x, p.y];
    if (!p.lastLastTile) p.lastLastTile = [p.x, p.y];
    const cl = (v) => Math.max(-1, Math.min(v, 1));
    const x0 = p.x, y0 = p.y;
    const d6 = cl(p.x - p.lastTile[0]), d7 = cl(p.y - p.lastTile[1]);
    const d8 = cl(p.lastTile[0] - p.lastLastTile[0]), d9 = cl(p.lastTile[1] - p.lastLastTile[1]);
    if (dx !== d6 || dy !== d7) this.breakWindrunner(p);
    if (!this.playerMove(dx, dy)) return false;
    const mx = p.x - x0, my = p.y - y0;
    if (p.buff('windrunning') > 0 && mx === d6 && my === d7 && d6 === d8 && d7 === d9 && (mx || my)) this.activateWindrunner(p);
    else this.breakWindrunner(p, false);
    p.lastLastTile = [...p.lastTile];
    p.lastTile = [x0, y0];
    return true;
  }

  playerMove(dx, dy) {
    const p = this.player;
    const nx = p.x + dx, ny = p.y + dy;
    if (dx) p.facing = dx;
    if (p.buff('autoCharge') > 0 && this.autoCharge(dx, dy)) return true;
    // in the tower you go up by stepping into the stairs from the floor before them
    if (this.isTower && dx === 0 && dy === -1 && this.onTowerStairs()) return this.climbTower();
    const a = this.actorAt(nx, ny);
    if (a) {
      if (a.isMerchant && a.faction === 'neutral') {
        // as the original: you trade places with a friendly merchant
        a.x = p.x;
        a.y = p.y;
        p.x = nx;
        p.y = ny;
        this.afterPlayerStep();
        return true;
      }
      if (this.hostile(p, a)) {
        if (!this.canAttack(p, a)) return false;
        this.attack(p, a);
        return true;
      }
      // swap with allies, but not one too big to fit where you stand
      // (CqActor.actInDirection: never the dragon or the final boss)
      if (a.sprite === 'dragon_boss' || a.sprite === 'final_boss') return false;
      if (this.map.passable(nx, ny)) {
        a.x = p.x;
        a.y = p.y;
        p.x = nx;
        p.y = ny;
        this.afterPlayerStep();
        return true;
      }
      return false;
    }
    const t = this.map.get(nx, ny);
    if (t === 'doorClosed') {
      if (this.doorLocked(nx, ny, nx - p.x)) return true;
      this.openDoor(nx, ny);
      // GameState: opening a door takes half a turn (30 ticks, not 60)
      this.halfTurn = true;
      return true;
    }
    // bumping a chest breaks it open where it stands
    const chest = this.lootAt(nx, ny);
    if (chest && chest.kind === 'chest') {
      this.events.push({ type: 'sfx', name: 'furniture_chest' });
      this.bustChest(chest);
      return true;
    }
    if (!this.canMoveTo(p, nx, ny)) return false;
    p.x = nx;
    p.y = ny;
    // CqActor's player move: footsteps, a rustle in bushes, none in flight
    this.events.push({ type: 'step', bush: this.map.get(nx, ny) === 'bush', flying: p.buff('flight') > 0 });
    this.afterPlayerStep();
    return true;
  }

  // Auto Charge (the Dash Dagger), as the original's player move: looking up
  // to ten tiles ahead while they stay in sight, the first creature found
  // further off is leapt at, landing beside it and striking. The leap is
  // blocked only by the very first tile (a door, or no floor and no air).
  autoCharge(dx, dy) {
    const p = this.player, m = this.map;
    const fx = p.x + dx, fy = p.y + dy;
    let px = 0, py = 0;
    for (let k = 0; k < 10; k++) {
      const ox = px + dx, oy = py + dy;
      const x = p.x + ox, y = p.y + oy;
      if (!m.inb(x, y) || !this.visible(x, y)) return false;
      const o = this.actorAt(x, y);
      if (o) {
        if (px === 0 && py === 0) return false; // an adjacent one: the usual bump
        // it leaps at anyone, but strikes only enemies (the original would
        // strike allies too; kept to enemies by request)
        p.x += px;
        p.y += py;
        // (the leap makes no footstep: GameState.tryToActInDirection moves you silently)
        if (p.buff('windrunning') > 0 && this.activateWindrunner) this.activateWindrunner(p);
        this.updateFov();
        // GameState.tryToActInDirection: the blow lands 0.2 s after the leap
        if (this.hostile(p, o) && this.canAttack(p, o)) {
          this.events.push({ type: 'wait', t: 0.2 });
          this.attack(p, o);
          this.events.push({ type: 'flyEnd' });
        }
        if (p.alive && !(p.buff('flight') > 0) && m.drop && m.drop[m.i(p.x, p.y)]) this.fallToDeath(p);
        return true;
      }
      if (m.get(fx, fy) === 'doorClosed' || m.isDoor(fx, fy) && m.get(fx, fy) === 'doorClosed' || (!m.passable(fx, fy) && !m.flyable(fx, fy))) return false;
      px = ox;
      py = oy;
    }
    return false;
  }

  // The original's canMoveToTile: walkable ground, or for a flying player
  // anything fliers can cross. With `noActor`, also no one standing there.
  canMoveTo(a, x, y, noActor = false) {
    const m = this.map;
    if (!m.inb(x, y)) return false;
    if (noActor && this.actorAt(x, y)) return false;
    if (m.passable(x, y)) return true;
    return !!a.isPlayer && a.buff('flight') > 0 && m.flyable(x, y);
  }

  // CqActor.updateTerrainBuff: flying over a tile fliers can cross, an actor
  // feels nothing of it (no bush, no fire)
  overTerrain(a) {
    return a.buff('flight') > 0 && this.map.flyable(a.x, a.y);
  }

  // Lethal drops (isTileTraversableLethalDrop): open air over a pit, which
  // knockbacks may push anyone but the dragon and the final boss into.
  lethalDropFor(a, x, y) {
    if (a.sprite === 'dragon_boss' || a.sprite === 'final_boss') return false;
    const o = this.actorAt(x, y);
    return this.map.lethalDrop(x, y) && (!o || o === a);
  }

  // Without flight over open air, down it goes.
  fallCheck(a) {
    if (!a.alive || a.buff('flight') > 0 || !this.map.noGround(a.x, a.y)) return false;
    this.fallToDeath(a);
    return true;
  }
  fallToDeath(a) {
    a.hp = -1000;
    a.fellToDeath = true;
    this.kill(null, a);
  }

  // As the original: in the Labyrinth doors are locked. A double door (the
  // boss's) needs both keys; a single door needs one, except that a door in a
  // corridor (walls on both sides) unlatches from the inside. Keys aren't
  // used up. Returns true when the door stays shut.
  doorLocked(x, y, dx) {
    const m = this.map;
    if (m.tilesetName !== 'Labyrinth') return false;
    const keys = this.player.belt.filter((b) => b && b.row && b.row.Effect === 'key').length;
    const isDoor = (i, j) => m.get(i, j) === 'doorClosed';
    let msg = null;
    if (isDoor(x - 1, y) || isDoor(x + 1, y) || isDoor(x, y - 1) || isDoor(x, y + 1)) {
      if (keys === 0) msg = 'NOTIFY_LOCKED_1';
      else if (keys === 1) msg = 'NOTIFY_LOCKED_2';
    } else if (keys === 0) {
      const p = this.player;
      const [a, b] = dx !== 0 ? [[p.x, p.y - 1], [p.x, p.y + 1]] : [[p.x - 1, p.y], [p.x + 1, p.y]];
      if (!m.passable(a[0], a[1]) && !m.passable(b[0], b[1])) this.msg(this.db.str('NOTIFY_LOCKED_BYPASS', 'The latch on the inside clicks open!'));
      else msg = 'NOTIFY_LOCKED_1';
    }
    if (!msg) return false;
    this.msg(this.db.str(msg, "It's locked. I'll need a key."));
    this.events.push({ type: 'sfx', name: 'furniture_doorlocked' });
    return true;
  }

  openDoor(x, y) {
    const m = this.map;
    if (this.visible(x, y)) this.events.push({ type: 'sfx', name: 'dooropen' });
    m.set(x, y, 'doorOpen');
    const g = openDoorGfx(m, x, y);
    m.gfx[m.i(x, y)] = g;
    if (!g) m.fam[m.i(x, y)] = -1;
    // as CqTile.dirtyArea: a door beside it opens too (a double door), and
    // that wakes the boss
    let both = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (m.get(x + dx, y + dy) === 'doorClosed') {
        this.openDoor(x + dx, y + dy);
        both = true;
      }
    if (both && !this.inCutscene) this.awakenBoss();
  }

  afterPlayerStep() {
    const p = this.player;
    // Act 4 (beta): an altar's blessing, once its priest has fallen
    if (this.boons && this.boons.length) this.takeBoon();
    if (p.has('invisible') && p.buff('windrunning') <= 0) {
      /* moving keeps shadow walk */
    }
    this.pickupHere(false);
    if (this.atExit()) this.events.push({ type: 'onStairs' });
  }

  // Standing where the level is left (the tower: before its stairs).
  atExit() {
    const p = this.player;
    return this.isTower ? this.onTowerStairs() : this.map.get(p.x, p.y) === 'stairs';
  }

  tryDescend() {
    const p = this.player;
    if (this.isTower) return this.onTowerStairs() ? this.climbTower() : false;
    if (this.map.get(p.x, p.y) !== 'stairs') return false;
    this.nextLevel();
    return false;
  }

  nextLevel() {
    if (!this.isTower && this.levelIndex + 1 >= this.plotRows.length) return;
    this.levelExit();
    this.enterLevel(this.levelIndex + 1);
    this.state = 'ready';
  }

  // The original's level ending (runLevelExit): healed in full unless something
  // blocks it, and a Noncombatant earns double XP for every monster left alive.
  levelExit() {
    this.metaLevelExit();
    const p = this.player;
    // for the "Area Cleared" banner (GameUI.showLevelEnding)
    this.lastExit = { blocked: p.buff('blockAutoHealing') !== 0 };
    if (p.buff('blockAutoHealing') === 0) {
      p.hp = p.maxHp;
      if (this.dog && this.dog.alive) this.dog.hp = this.dog.maxHp;
      // (the screen has already shown it when the stairs' sequence ran)
      if (!this.quietExit) {
        this.float(p, this.db.str('POPUP_HEALED', 'Healed'), '#0080ff');
        this.events.push({ type: 'sfx', name: 'potionequipped' });
      }
    }
    this.refillManaAtExit();
    if (p.buff('noncombatant') > 0)
      for (const m of this.mobs) if (m.alive && m.faction === 'monster' && m.xpValue) this.gainXp(2 * m.xpValue * Math.pow(3, m.tier || 0));
  }

  // Ours (the original's level end restores health only): a Classicist's MP
  // fills up to its current max, Rosary or not, since that blocks healing
  refillManaAtExit() {
    const p = this.player;
    if (p.buff('classicist') > 0 && p.mana < p.manaMax) this.adjustMana(p, p.manaMax - p.mana);
  }

  // GameState adds GameUI.checkTileItems to your onMove: every move that
  // puts you on a new tile (a step, but also a teleport, a charge, a dash,
  // a gun's recoil, being thrown) looks at what lies there. Steps already
  // do; this catches the rest, once per tile you land on.
  checkLandedOn() {
    const p = this.player;
    if (!p || !p.alive || this.state === 'dead') return;
    const at = p.x + ',' + p.y;
    if (this.lootCheckedAt === at) return;
    this.lootCheckedAt = at;
    if (this.lootAt(p.x, p.y)) this.pickupHere(false);
  }

  pickupHere(explicit) {
    this.lootCheckedAt = this.player.x + ',' + this.player.y;
    const l = this.lootAt(this.player.x, this.player.y);
    if (!l) return;
    // something you just put down stays down while you wait on it; walking
    // back onto it picks it up as usual
    if (l.dropped) {
      if (explicit) return;
      l.dropped = false;
    }
    this.pickupLoot(l, explicit);
  }

  // The original's giveMoney: Transmute turns gains into 30% more. Returns
  // what was actually given.
  // "+5 gold", as CqPlayer.giveMoney shows it
  goldText(n) {
    return (n > 0 ? '+' : '') + n + ' ' + this.db.str(Math.abs(n) > 1 ? 'POPUP_COINS' : 'POPUP_COIN', 'gold');
  }

  giveMoney(n, show = true, p = this.player) {
    const t = p.buff('transmute_gold');
    if (n > 0 && t > 0) {
      n = Math.ceil((n * (100 + t)) / 100);
      if (this.player) this.float(p, this.db.str('POPUP_TRANSMUTE', 'Transmute'), '#ffe140');
    }
    p.gold += n;
    if (p === this.player) {
      if (p.gold >= 500) this.ach('ACH_MISC_GOLD500');
      if (show && n > 0 && this.metaRun) {
        this.metaRun.moraleEarnedGold += Meta.moraleBonus(n, this.metaRun.moraleEarnedGold, this.difficulty || 0);
        this.statAdd('total_gold_collected', n);
      }
    }
    return n;
  }

  pickupLoot(l, explicit) {
    const p = this.player;
    if (l.kind === 'gold') {
      const amt = this.giveMoney(l.amount);
      this.givePerkMoraleBonus(l.amount * p.buff('morale_goldbonus'));
      this.float(p, this.goldText(amt), '#c2881d');
      this.events.push({ type: 'sfx', name: 'equipment_coins' });
      this.pickupFx(l);
      this.removeLoot(l);
    } else if (l.kind === 'health') {
      // an orb heals only you; with Dog Link your dog gets twice as much
      const stack = Math.floor(this.orbHeal(l) * (100 + p.buff('healthRecovery')) / 100);
      const got = Math.min(stack, p.maxHp - p.hp);
      p.hp += got;
      this.showBuff(p, got, 'life', '#ff4422');
      this.updateMinHp(p);
      if (this.dog && this.dog.alive && p.buff('dogLink') > 0) {
        if (p.classId === 'RANGER') this.statAdd('ranger_doglink', stack, false);
        this.dog.hp = Math.min(this.dog.maxHp, this.dog.hp + stack * 2);
      }
      this.events.push({ type: 'sfx', name: 'pickup' });
      this.removeLoot(l);
    } else if (l.kind === 'chest') {
      this.bustChest(l);
    } else if (l.kind === 'item') {
      this.offerItem(l.item, l);
    }
  }

  // As the original's doPickupEffect: what you take rises and fades.
  pickupFx(l) {
    if (!l) return;
    const sprite = l.kind === 'gold' ? 'gold' : l.item ? l.item.sprite : null;
    if (sprite) this.events.push({ type: 'pickupFx', x: l.x, y: l.y, sheet: l.item && l.item.kind === 'spell' ? 'spells' : 'items', sprite });
  }

  bustChest(l) {
    // Act 4 (beta): some chests bite back
    if (l.mimic) return this.springMimic(l);
    // as CqChest: a grey sparkle where it breaks
    if (this.visible(l.x, l.y)) this.events.push({ type: 'sparkle', x: l.x, y: l.y, n: 10 });
    this.removeLoot(l);
    // Ghost Run: XP for chests instead of kills (story formula of CqChest)
    const p = this.player;
    if (p.buff('ghost_run') > 0) {
      let xp;
      if (this.isTower) {
        // the tower's formula: by reference level, enemy count and tier
        const r = this.plotRow;
        const lv = Math.round(1 + ((r.Level - 1) * 6) / 19);
        xp = Math.round(20 * Math.pow(1.9 - 0.05 * lv, lv - 1));
        // (an int there: each step drops the fraction)
        xp = Math.trunc(xp * (r.EnemyCount / 15));
        xp = Math.trunc(xp * Math.pow(3, r.Tier || 0));
      } else {
        const n = this.levelIndex + 1;
        xp = Math.round((30 - 5 * this.chapter) * Math.pow(1.9 - 0.05 * n, n - 1));
      }
      if (l.sprite === 'chest_legendary') xp *= 2;
      this.gainXp(Math.round(xp));
      this.float(p, this.db.str('POPUP_GHOSTRUN', 'Looter'), '#ff8040');
      this.checkGhostRunAllLoot(false);
    }
    const drop = this.openChest(l);
    this.events.push({ type: 'chest', x: l.x, y: l.y });
    // (its sound is the bump's, furniture/chest: chestbusted is never played)
    if (drop) this.loot.push({ x: l.x, y: l.y, ...drop });
  }

  removeLoot(l) {
    const k = this.loot.indexOf(l);
    if (k >= 0) this.loot.splice(k, 1);
  }

  // CqMob.getBloodDropTile: a random clear floor tile within two steps, off
  // the monster's own row and column, with nothing in the way between
  bloodDropTile(a) {
    const m = this.map;
    for (let k = 0; k < 20; k++) {
      const x = a.x - 2 + Math.floor(R.next() * 5);
      const y = a.y - 2 + Math.floor(R.next() * 5);
      if (!m.inb(x, y) || x === a.x || y === a.y) continue;
      if (!m.standable(x, y) || this.lootAt(x, y) || this.actorAt(x, y)) continue;
      if (Math.abs(x - a.x) > 1 || Math.abs(y - a.y) > 1) {
        const mx1 = Math.floor(0.5 * (x + a.x)), my1 = Math.floor(0.5 * (y + a.y));
        const mx2 = Math.ceil(0.5 * (x + a.x)), my2 = Math.ceil(0.5 * (y + a.y));
        if (!m.standable(mx1, my1) || !m.standable(mx2, my2)) continue;
      }
      return [x, y];
    }
    return null;
  }

  // CqMob.dropHealthNearby: no spot, no orb
  // It flies out of the monster for 0.6 s and settles a few pixels off the
  // tile's centre, where it stays.
  dropHealthNearby(a, large) {
    const at = this.bloodDropTile(a);
    if (!at) return;
    const l = { x: at[0], y: at[1], kind: 'health', large, age: 0, jx: (-4 + 8 * Math.random()) / 32, jy: (-3 + 6 * Math.random()) / 32 };
    this.loot.push(l);
    this.events.push({ type: 'lootFly', l, from: [a.x, a.y], dur: 0.6, orb: true });
  }

  dropLoot(l, placeNear) {
    if (placeNear === 'mob') {
      const from = [l.x, l.y];
      const spot = this.mobDropSpot(l.x, l.y);
      if (!spot) return;
      [l.x, l.y] = spot;
      // CqMob.tweenDroppedLoot: it flies from the monster to its tile
      this.events.push({ type: 'lootFly', l, from, dur: 0.6 });
    } else if (placeNear) {
      const spot = this.findLootSpot(l.x, l.y);
      if (!spot) return;
      [l.x, l.y] = spot;
    }
    this.loot.push(l);
  }

  // CqFoundConsumableDialog.dropDiscardedItem: a stack goes down one at a
  // time on the tile, whatever lies there sliding aside first
  // (CqLevel.moveItemUnderPlayer), so it lands as singles side by side.
  dropDiscarded(item, x, y) {
    for (let n = item.count || 1; n > 0; n--) {
      this.slideLootAside(x, y);
      this.loot.push({ x, y, kind: 'item', item: { ...item, count: 1 } });
    }
  }

  // CqLevel.moveItemUnderXY: what lies on the tile slides aside to the
  // nearest free one over 0.4 s.
  slideLootAside(x, y) {
    const here = this.lootAt(x, y);
    if (!here) return;
    const spot = this.mobDropSpot(x, y);
    if (!spot) return;
    [here.x, here.y] = spot;
    this.events.push({ type: 'lootFly', l: here, from: [x, y], dur: 0.4 });
  }

  // CqMobileItemDialog.dropItem: put a spell or belt item down on your tile
  // (whatever lies there moves aside); it takes no turn
  dropHere(kind, slot) {
    const p = this.player;
    let item;
    if (kind === 'spell') {
      const s = p.spells[slot];
      if (!s || s.locked) return false;
      p.spells[slot] = null;
      item = { kind: 'spell', id: s.id, name: s.name, sprite: s.sprite, spell: s };
      this.metaSpellsEquipped();
    } else {
      item = p.belt[slot];
      if (!item) return false;
      p.belt[slot] = null;
    }
    // CqLevel.moveItemUnderXY: what lay here slides aside to the nearest free
    // tile over 0.4 s
    const here = this.lootAt(p.x, p.y);
    if (here) {
      const spot = this.mobDropSpot(p.x, p.y);
      if (spot) {
        [here.x, here.y] = spot;
        this.events.push({ type: 'lootFly', l: here, from: [p.x, p.y], dur: 0.4 });
      }
    }
    this.loot.push({ x: p.x, y: p.y, kind: 'item', item, dropped: true });
    return true;
  }

  // Where a dying monster's loot lands (CqMob.getDropTile): its own tile if
  // that is free of loot, else CqLevel.pickClosestEmptyTile: in the nearest
  // square ring that has one, the free tile (no loot, nobody standing there)
  // fewest steps away. We keep loot off the stairs.
  mobDropSpot(x, y) {
    const m = this.map;
    const free = (i, j) => m.inb(i, j) && m.standable(i, j) && !this.lootAt(i, j) && m.get(i, j) !== 'stairs';
    if (free(x, y)) return [x, y];
    for (let r = 0; r < 48; r++) {
      let best = null, bd = 200;
      const consider = (i, j) => {
        if (!free(i, j) || this.actorAt(i, j)) return;
        const d = Math.abs(x - i) + Math.abs(y - j);
        if (d < bd) {
          best = [i, j];
          bd = d;
        }
      };
      for (let i = x - r; i <= x + r; i++) {
        consider(i, y - r);
        consider(i, y + r);
      }
      for (let j = y - r + 1; j < y + r; j++) {
        consider(x - r, j);
        consider(x + r, j);
      }
      if (best) return best;
    }
    return null;
  }

  findLootSpot(x, y) {
    for (let r = 0; r < 5; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx, ny = y + dy;
          if (this.map.standable(nx, ny) && !this.lootAt(nx, ny) && this.map.get(nx, ny) !== 'stairs') return [nx, ny];
        }
    return null;
  }

  offerItem(item, lootEntry) {
    const p = this.player;
    if (item.kind === 'potion') {
      if (this.addToBelt(p, item)) {
        this.float(p, item.name, '#9be7ff');
        // CqPlayer.pickup: anything not gold or armour-like sounds "pickup"
        this.events.push({ type: 'sfx', name: 'pickup' });
        this.pickupFx(lootEntry);
        if (lootEntry) this.removeLoot(lootEntry);
        return;
      }
    }
    if (item.kind === 'spell' && p.spells.some((s) => s && s.id === item.id)) {
      // duplicate spell: refill its charge
      const s = p.spells.find((x) => x && x.id === item.id);
      s.points = s.required;
      this.float(p, item.name + ' charged', '#c9a2ff');
      if (lootEntry) this.removeLoot(lootEntry);
      return;
    }
    if (item.kind === 'spell' && p.spells.indexOf(null) >= 0) {
      this.learnSpell(p, item.spell);
      this.float(p, item.name, '#c9a2ff');
      // (CqFoundSpellDialog.selectSlot)
      this.events.push({ type: 'sfx', name: 'pickup' });
      this.pickupFx(lootEntry);
      if (lootEntry) this.removeLoot(lootEntry);
      return;
    }
    if (item.kind === 'equip') {
      const s = (id, fb) => this.db.str(id, fb);
      const autoSell = (note, it = item) => {
        const gold = this.giveMoney(this.monetaryValue(it));
        this.msg(note);
        this.float(p, this.goldText(gold), '#c2881d');
        this.events.push({ type: 'sfx', name: 'equipment_coins' });
      };
      const slot = item.slot;
      const cur = p.equip[slot];
      // what this hero refuses to wear is sold on the spot
      let refuse = null;
      if (p.buff('refuse_weapon') > 0 && slot === 'WEAPON') refuse = s('NOTIFY_GET_PUGILIST', "I don't need this.");
      else if (p.buff('refuse_armor') > 0 && (slot === 'ARMOR' || slot === 'HAT')) refuse = s('NOTIFY_GET_PUGILIST2', 'I travel light.');
      else if (p.buff('carapace') > 0 && ['ARMOR', 'HAT', 'GLOVES', 'SHOES'].includes(slot)) refuse = s('NOTIFY_GET_CARAPACE', "I can't wear this now.");
      else if (p.buff('consecrate') > 0 && slot === 'WEAPON' && cur) refuse = s('NOTIFY_GET_CONSECRATE1', 'Nothing can replace ') + cur.name + s('NOTIFY_GET_CONSECRATE2', '.');
      // no better than what you already wear: sold
      if (!refuse && cur) {
        if (this.itemsEqual(cur, item)) refuse = cur.name === item.name ? s('NOTIFY_GET_DUPLICATE', 'I already have one just like this.') : s('NOTIFY_GET_EQUAL1', 'My') + ' ' + cur.name + s('NOTIFY_GET_EQUAL2', ' is just as good as this.');
        else if (this.makesRedundant(cur, item)) refuse = cur.name === item.name ? s('NOTIFY_GET_DUPLICATE', 'I already have one just like this.') : s('NOTIFY_GET_SELLNEW1', 'Ha! Not half as good as my') + ' ' + cur.name + s('NOTIFY_GET_SELLNEW2', '.');
      }
      if (refuse) {
        autoSell(refuse);
        if (lootEntry) this.removeLoot(lootEntry);
        return;
      }
      // anything else opens the found-item dialog, empty slot or not: the
      // original's mobile build never puts gear on you unasked
    }
    if (!lootEntry) {
      lootEntry = { x: p.x, y: p.y, kind: 'item', item };
      this.dropLoot(lootEntry, false);
    }
    this.prompt = { type: 'item', item, loot: lootEntry };
  }

  // Gear this hero can't use (e.g. a pugilist's sword from an older version) is sold.
  sellRefusedGear() {
    const p = this.player;
    const bad = (slot) => (p.buff('refuse_weapon') > 0 && slot === 'WEAPON') || (p.buff('refuse_armor') > 0 && (slot === 'ARMOR' || slot === 'HAT'));
    for (const slot of EQUIP_SLOTS) {
      const it = p.equip[slot];
      if (it && bad(slot)) {
        delete p.equip[slot];
        this.giveMoney(this.monetaryValue(it));
      }
    }
  }

  // The original's mobile shop rule: standing next to a friendly merchant opens
  // their shop, unless a monster is in sight, when they shush you instead.
  checkShop() {
    const p = this.player;
    if (this.prompt) return;
    let mer = null;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const a = this.actorAt(p.x + dx, p.y + dy);
      if (a && a.isMerchant) mer = a; // the last one found wins, as in the original
    }
    const onLoot = !!this.lootAt(p.x, p.y);
    if (!mer || mer.faction !== 'neutral' || onLoot) {
      this.shopNear = null;
      return;
    }
    const danger = this.mobs.some((m) => m.alive && m.faction === 'monster' && this.visible(m.x, m.y));
    if (danger) {
      this.shopNear = null;
      if (!(mer.refuseUntil > this.turns)) this.float(mer, this.db.str('MERCHANT_REFUSE' + (1 + Math.floor(R.next() * 3)), 'Sshh!'), '#edd012');
      mer.refuseUntil = this.turns + 3;
      return;
    }
    if (this.shopNear === mer) return; // already open for this visit
    this.shopNear = mer;
    this.prompt = { type: 'shop', merchant: mer };
  }

  // ---------- spyglass (the original's spyglass observations) ----------
  // A monster's spyglass group; a polymorphed actor counts as what it looks like.
  spyGroup(a) {
    if (!a) return '';
    if (a.has && a.has('polymorph') && a.polySprite) {
      const r = this.db.mobsBySprite.get(a.polySprite);
      return (r && r.SpyglassGroup) || '';
    }
    if (a.kind === 'mob' && a.mirrorOf === 'player') return ''; // no mobs.txt row for player_mirror
    if (a.kind === 'mob' && a.row) return a.row.SpyglassGroup || '';
    return '';
  }
  hasSpy(group, outcome) {
    const list = this.player && this.player.spyglass;
    return !!list && list.some(([g, o]) => (group === '' || g === group) && o === outcome);
  }
  giveChickenBuff() {
    const p = this.player;
    const t = p.timers.find((x) => x.buffs.chicken);
    if (t) {
      t.ticks = t.total;
      return;
    }
    this.addTimer(p, { name: this.db.str('BUFF_CHICKEN', 'Chicken'), ticks: 250, buffs: { speed: 3, chicken: 1 }, icon: 'chicken' });
  }
  // What a spyglass shows, and the lasting insight it gives against that kind of monster.
  spyglassLook(t) {
    const p = this.player;
    const poly = t.has('polymorph');
    let outcome = 'none';
    if (poly && this.spyGroup(t) === 'Chicken') outcome = 'chicken';
    else if (t.kind === 'dog') outcome = 'dog';
    else if (t.kind === 'mob' && t.has('magicMirror') && t.mirrorOf === 'player') outcome = 'magicMirror';
    else if (t.kind === 'mob' && t.row) outcome = t.row.SpyglassOutcome || 'none';
    const group = this.spyGroup(t);
    const gname = this.db.str('SGG_' + group, group);
    let line = this.db.str('SGO_' + outcome, '');
    let effect = this.db.str('SGE_' + outcome, '');
    if (['seeInvisible', 'chicken', 'asterion', 'xiatol', 'shiurath', 'dog', 'merchant', 'magicMirror'].includes(outcome)) {
      /* their text stands alone */
    } else if (outcome === 'dodge' || outcome === 'defense') effect += gname;
    else if (outcome !== 'none') {
      effect += gname;
      line = gname + line;
    }
    if (poly && outcome !== 'chicken') line = this.db.str('SGO_polymorph', 'This looks all wrong!');
    const life = t.buff('life');
    const dmin = poly && t.polyDamageMin != null ? t.polyDamageMin : t.damageMin;
    const dmax = poly && t.polyDamageMax != null ? t.polyDamageMax : t.damageMax;
    let resist = resistChance(t.stat('spellResist'));
    if (t.kind === 'mob') resist += this.diff.enemyResist;
    const info = {
      name: (poly ? 'Polymorphed ' : '') + t.name, sprite: t, line, effect: outcome === 'none' ? '' : effect,
      stats: [
        [this.db.str('STAT_HEALTH', 'Health'), `${t.hp + life}/${t.maxHp + life}`],
        [this.db.str('STAT_DAMAGE', 'Damage'), `${dmin + t.buff('damage')} - ${dmax + t.buff('damage')}`],
        [this.db.str('STAT_ATTACK', 'Attack'), String(t.stat('attack'))],
        [this.db.str('STAT_DEFENSE', 'Defense'), String(t.stat('defense'))],
        [this.db.str('STAT_SPEED', 'Speed'), String(t.stat('speed'))],
        [this.db.str('STAT_SPELLRESIST', 'Spell resist'), resist + '%'],
      ],
    };
    if (group !== '' && outcome !== 'none' && !this.hasSpy(group, outcome)) {
      if (!p.spyglass) p.spyglass = [];
      p.spyglass.push([group, outcome]);
      if (outcome === 'speed') for (const m of this.mobs) if (m.alive && this.spyGroup(m) === group) m.speed -= 3;
      if (outcome === 'chicken') this.giveChickenBuff();
    }
    this.prompt = { type: 'spyglass', info };
  }

  // The shop marks what this hero can't use (the original's canPlayerUseItem).
  canUseItem(it) {
    const p = this.player, s = it.slot;
    if (s === 'WEAPON' && (p.buff('refuse_weapon') > 0 || p.buff('consecrate') > 0)) return false;
    if (p.buff('refuse_armor') > 0 && (s === 'ARMOR' || s === 'HAT')) return false;
    if (p.buff('carapace') > 0 && ['ARMOR', 'HAT', 'GLOVES', 'SHOES'].includes(s)) return false;
    return true;
  }

  // Same damage and the same stats.
  itemsEqual(a, b) {
    if ((a.dmin || 0) !== (b.dmin || 0) || (a.dmax || 0) !== (b.dmax || 0)) return false;
    for (const k of new Set([...Object.keys(a.buffs), ...Object.keys(b.buffs)])) if ((a.buffs[k] || 0) !== (b.buffs[k] || 0)) return false;
    return true;
  }

  // a is at least as good as b in damage and every stat.
  makesRedundant(a, b) {
    if ((b.dmin || 0) + (b.dmax || 0) > (a.dmin || 0) + (a.dmax || 0)) return false;
    for (const [k, v] of Object.entries(b.buffs)) if (v > (a.buffs[k] || 0)) return false;
    for (const [k, v] of Object.entries(a.buffs)) if ((b.buffs[k] || 0) > v) return false;
    return true;
  }

  // Resolution of an item prompt from the UI.
  resolveItem(choice, slot) {
    const pr = this.prompt;
    if (!pr || pr.type !== 'item') return;
    const p = this.player;
    const it = pr.item;
    if (choice === 'take') {
      // the found item dialogs: gear but a weapon clanks (EquipmentArmour);
      // a weapon, a spell or a potion is a "pickup"
      this.events.push({ type: 'sfx', name: it.kind === 'equip' && it.slot !== 'WEAPON' ? 'equipment_armour' : 'pickup' });
      if (it.kind === 'equip') {
        const old = p.equip[it.slot];
        p.equip[it.slot] = it;
        this.onEquipped(p, it, old);
        if ((old && old.dmin) || it.dmax) this.showWeaponDamage(p);
        this.showEquipBuffs(p, it, old);
        this.pickupFx(pr.loot);
        this.removeLoot(pr.loot);
        // the old piece is sold, as the original's found-item Equip button
        if (old) {
          const got = this.giveMoney(this.monetaryValue(old));
          this.float(p, this.goldText(got), '#c2881d');
          this.events.push({ type: 'sfx', name: 'equipment_coins' });
        }
        this.clampHp(p);
      } else if (it.kind === 'spell') {
        if (slot == null || p.spells[slot]?.locked) return;
        const old = p.spells[slot];
        p.spells[slot] = it.spell;
        this.metaSpellsEquipped();
        this.pickupFx(pr.loot);
        this.removeLoot(pr.loot);
        // the spell you replace goes to the floor empty (CqFoundSpellDialog
        // and CqMobileItemDialog.selectSlot set its statPoints to 0)
        if (old) {
          old.points = 0;
          this.dropLoot({ x: p.x, y: p.y, kind: 'item', item: { kind: 'spell', id: old.id, name: old.name, sprite: old.sprite, spell: old } }, true);
        }
      } else if (it.kind === 'potion') {
        if (slot == null) return;
        const old = p.belt[slot];
        p.belt[slot] = { ...it, count: it.count || 1 };
        this.pickupFx(pr.loot);
        this.removeLoot(pr.loot);
        // the item you swapped out is left where the new one was, one at a
        // time (CqFoundConsumableDialog.dropDiscardedItem): a pair goes down
        // as two singles, the first slid aside for the second
        if (old) this.dropDiscarded(old, pr.loot ? pr.loot.x : p.x, pr.loot ? pr.loot.y : p.y);
      }
    } else if (choice === 'sell') {
      const g = this.giveMoney(this.monetaryValue(it));
      this.float(p, this.goldText(g), '#c2881d');
      this.events.push({ type: 'sfx', name: 'equipment_coins' });
      this.removeLoot(pr.loot);
    }
    this.prompt = null;
  }

  buy(merchant, idx) {
    const p = this.player;
    const it = merchant.stock[idx];
    if (!it) return false;
    // as the original: you can't buy what you can't use
    if (it.kind === 'equip' && !this.canUseItem(it)) return false;
    let paid = 0;
    if (p.buff('scavenger_steal') > 0) {
      // the thief's perk: take it, and the merchant turns on you
      this.makeHostile(merchant, false);
      if (p.classId === 'THIEF') this.ach('ACH_THIEF_DISCOUNT');
    } else {
      const price = this.priceOf(it);
      if (p.gold < price) return false;
      p.gold -= price;
      paid = price;
      // giveMoney(-price, true): "-N coins", and the coins' sound (payForItem)
      this.float(p, this.goldText(-price), '#c2881d');
      this.events.push({ type: 'sfx', name: 'equipment_coins' });
      this.barkThanks(merchant);
    }
    merchant.stock.splice(idx, 1);
    if (paid !== 0) {
      this.ach('ACH_MISC_BUY');
      if (!merchant.stock.length) this.ach('ACH_MISC_BUYALL');
    }
    this.prompt = null;
    this.offerItem(it, null);
    return true;
  }

  clampHp(a) {
    if (a.hp > a.maxHp + 0) a.hp = Math.min(a.hp, a.maxHp);
  }

  healPct(a, pct, quiet) {
    this.heal(a, Math.ceil(pct * a.totalMaxHp), quiet);
  }
  heal(a, amt, quiet) {
    const before = a.hp;
    if (amt > 0 && a.isPlayer && a.hp + a.buff('life') === 1) this.ach('ACH_MISC_CLOSEHEAL');
    a.hp = Math.min(a.maxHp, a.hp + amt);
    const got = a.hp - before;
    if (got > 0 && !quiet) this.float(a, '+' + got, '#7dff7d');
    if (a.isPlayer) {
      this.updateMinHp(a);
      if (this.dog && this.dog.alive) this.heal(this.dog, amt, quiet);
    }
  }

  // While healthy, a hit can't take the player below a random floor (Easy/Normal).
  updateMinHp(p) {
    if (p.totalHp >= 0.5 * p.totalMaxHp) p.minHp = 1 + Math.floor(R.next() * Math.max(1, Math.floor(0.25 * p.totalMaxHp)));
    else p.minHp = 0;
  }

  // ---------- turn loop ----------
  endPlayerTurn() {
    const p = this.player;
    // GameState.passTurn(needToRunTicks): 60 ticks a turn, 30 after opening a
    // door; your timers and charging run only as your points reach a full turn
    const cost = this.halfTurn ? AP_TURN / 2 : AP_TURN;
    this.halfTurn = false;
    // the score's clock (GameState.passTurn): the ticks a full turn would take,
    // even after a door, as the original counts it
    if (!p.has('freeze_time')) this.tickCount = (this.tickCount || 0) + Math.max(0, Math.ceil((2 * AP_TURN - p.ap) / p.speedEff()));
    p.ap -= cost;
    // Act 4 (beta): fallen Zealots burst a turn after they catch fire
    if (this.pyres && this.pyres.length) this.tickPyres();
    this.turns++;
    // CqLevel.tick runs your timers, burning, charging and onTurnComplete in
    // the world tick where your points reach a full turn, before the dog and
    // the monsters move in it: at the end of the wait, not right after you act.
    // So a curse a monster lays on you starts running down before your next go.
    this.playerTickDue = cost === AP_TURN && p.ap < AP_TURN;
    if (p.alive) this.metaStatCheck();
    this.state = 'running';
  }

  // Act 5 (experimental): the turn you lose to a stun, once the screen has
  // shown it: it passes as if you'd stood still, and whatever was about to
  // land on you lands; a raised guard's counter you swung into, at once.
  a5PassStun() {
    if (this.state !== 'stunned') return false;
    const p = this.player;
    p.a5Stagger = false;
    p.a5StunQuiet = false;
    p.lastTile = [p.x, p.y];
    this.endPlayerTurn();
    this.a5AfterMove();
    const by = p.a5StunBy;
    p.a5StunBy = null;
    if (by && by.alive && by.windup && by.windup.counter) {
      if (this.visible(by.x, by.y)) this.float(by, 'Counter!', '#ffd060', true);
      this.a5Release(by);
    }
    this.run();
    return true;
  }

  // Advances the world until the player is ready to act again.
  run() {
    if (this.state !== 'running') return;
    const p = this.player;
    let guard = 0;
    while (guard++ < 5000) {
      if (!p.alive) {
        this.state = 'dead';
        this.events.push({ type: 'death' });
        return;
      }
      if (this.won) {
        this.state = 'won';
        return;
      }
      if (p.ap >= AP_TURN) {
        // Act 5 (experimental): a raised guard lasts until your next turn;
        // a blow you swung into a raised guard costs you this one
        p.guard = null;
        // (a lost turn: the world stops on it so you can see it, and you
        // can't act; the screen passes it a moment later: a5PassStun)
        if (p.a5Stagger) {
          if (!p.a5StunQuiet) {
            this.float(p, 'Stunned', '#ffb040', true);
            this.events.push({ type: 'sfx', name: 'beeps_fail', vol: 0.8 });
          }
          this.updateFov();
          this.state = 'stunned';
          return;
        }
        if (p.has('sleep') || p.has('paralysis')) {
          p.ap -= AP_TURN;
          this.playerTickDue = true;
          continue;
        }
        this.finalBossCheck();
        this.updateFov();
        this.state = 'ready';
        // Act 5 (experimental): never a turn with no way through unhurt
        if (this.a5Rules()) this.a5Settle();
        // a monster that moved you onto something (thrown, sent away)
        if (!this.prompt) this.checkLandedOn();
        this.checkShop();
        return;
      }
      const frozen = p.has('freeze_time');
      // CqLevel.tick: the loot ages first, then you, the dog and the monsters
      if (!frozen) this.tickLoot();
      p.ap += p.speedEff();
      if (this.playerTickDue && p.ap >= AP_TURN) {
        this.playerTickDue = false;
        this.startOfTurn(p);
        if (p.alive) this.playerTurnComplete();
        if (!p.alive) continue;
      }
      // (the original has a bug here: with a dog along, its count of actors
      // comes up one short once anyone acts, so the last monster in the list
      // loses ticks; we fixed it, see docs/todo.md)
      for (const a of this.allActors()) {
        if (a === p) continue;
        if (frozen) continue;
        a.ap += a.speedEff();
        while (a.alive && a.ap >= AP_TURN) {
          a.ap -= AP_TURN;
          if (a.hiddenBoss) {
            this.hiddenBossTurn(a);
            continue;
          }
          this.startOfTurn(a);
          if (!a.alive) break;
          if (a.has('sleep')) continue;
          if (a.kind === 'dog' && a.has('paralysis')) continue;
          if (a.kind === 'dog') this.dogTurn(a);
          else this.mobTurn(a);
          if (!p.alive) break;
        }
      }
      this.mobs = this.mobs.filter((m) => m.alive);
    }
    this.state = 'ready';
  }

  tickLoot() {
    for (const l of this.loot) {
      if (l.kind !== 'health') continue;
      // CqHealthPickup.tick: 10 a world tick (7 on Easy); gone at 1000
      l.age = (l.age || 0) + Math.round(10 * this.diff.orbAge);
    }
    this.loot = this.loot.filter((l) => l.kind !== 'health' || l.age < 1000);
  }

  startOfTurn(a) {
    const dt = AP_TURN / a.speedEff();
    if (a.isPlayer) a.hasDodged = false;
    const frozen = this.player.has('freeze_time');
    for (let k = a.timers.length - 1; k >= 0; k--) {
      const t = a.timers[k];
      if (!t) continue;
      // frozen time (CqLevel.tick): only the freeze itself runs down
      if (frozen && !t.buffs.freeze_time) continue;
      if (!t.permanent) t.ticks -= dt;
      if (!t.permanent && t.ticks <= 0) {
        a.timers.splice(k, 1);
        this.applyTimerEffect(a, t, false);
      } else this.ongoing(a, t);
      if (!a.alive) return;
    }
    // with time frozen nothing burns and nothing charges
    if (frozen) return;
    // standing in fire burns (the terrain's fire -3), unless flying over it
    if (this.map.get(a.x, a.y) === 'fire' && !this.overTerrain(a)) this.burnOngoing(a, 3);
    if (!a.alive) return;
    this.chargeSpells(a);
  }

  burnOngoing(a, dmg) {
    if (a.sprite === 'dragon_boss' || String(a.sprite || '').startsWith('dragonling') || a.has('invincible')) return;
    // CqActor.applyOngoingStatEffect: each burn gives off eight puffs of smoke
    this.events.push({ type: 'smoke', x: a.x, y: a.y, n: 8 });
    this.damage(null, a, dmg, { ongoing: true, kind: 'fire' });
  }

  // Per-turn effects of a running timer: poison, bleeding, burning.
  ongoing(a, t) {
    // the Dark Rosary shatters rather than take your last point of health
    if (t.buffs.shatterRosary && a.hp + a.buff('life') === 1) {
      this.shatterDarkRosary(a);
      return;
    }
    if (t.buffs.poison && a.has('antivenom')) {
      this.removeStat(a, 'poison');
      if (a.isPlayer) this.ach('ACH_MISC_ANTIVENOM');
      return;
    }
    const scale = a.isPlayer ? 1 + a.buff('metabolic') : 1;
    for (const [stat, v0] of Object.entries(t.buffs)) {
      if (!['poison', 'fire', 'bleed', 'vampiric'].includes(stat) || a.has('invincible')) continue;
      // the dragon and its dragonlings don't burn
      if (stat === 'fire' && (a.sprite === 'dragon_boss' || String(a.sprite || '').startsWith('dragonling'))) continue;
      let dmg = -v0 * scale;
      let hits = true;
      let doubled = false;
      if (stat === 'poison') hits = R.next() < 0.5;
      else if (stat === 'vampiric') hits = R.next() < 0.17;
      else if (stat === 'bleed') {
        const r = R.next();
        if (r < 0.33) hits = false;
        else if (r > 0.67) {
          dmg *= 2;
          doubled = true;
        }
      }
      // a burn gives off eight puffs of smoke (CqActor.applyOngoingStatEffect)
      if (hits && dmg > 0 && stat === 'fire') this.events.push({ type: 'smoke', x: a.x, y: a.y, n: 8 });
      if (hits && dmg > 0) this.damage(t.source || null, a, dmg, { ongoing: true, kind: stat, big: doubled });
      // CqActor.applyOngoingStatEffect: what it kills (not you) makes enemyHit
      if (!a.alive && !a.isPlayer) this.events.push({ type: 'sfx', name: 'enemy_hit', vol: this.farVol(a.x, a.y) });
      if (!a.alive) {
        // the Ranger's poison arrows finishing the job
        if (stat === 'poison' && !a.isPlayer && t.source && t.source.isPlayer && t.source.classId === 'RANGER') this.ach('ACH_RANGER_POISONARROW');
        return;
      }
    }
  }

  chargeSpells(a) {
    const intF = statFactor(a.stat('intelligence'));
    const faiF = statFactor(a.stat('faith'));
    const classicist = a.isPlayer && a.buff('classicist') > 0;
    for (const s of a.polySpells ? [...a.spells, ...a.polySpells] : a.spells) {
      if (!s) continue;
      if (classicist && s.unholy && !s.holy) continue;
      const pts = this.chargeRate(a, s, intF, faiF);
      s.points = Math.max(0, Math.min(s.required * 2, s.points + pts));
    }
    // the pool refills a little every turn
    if (classicist) this.adjustMana(a, Math.round((Math.sqrt(intF / 10) * a.buff('classicist')) / this.manaScale(a)));
    a.justDidDamage = false;
  }

  // Points a spell gains on one of its owner's turns (what chargeSpells adds).
  chargeRate(a, s, intF = statFactor(a.stat('intelligence')), faiF = statFactor(a.stat('faith'))) {
    let pts = 0;
      switch (s.chargeStat) {
        case 'none': pts = AP_TURN; break;
        case 'life': pts = 6 * Math.max(0, a.totalMaxHp); break;
        case 'attack': pts = AP_TURN * Math.pow(1.15, a.stat('attack') - 10); break;
        case 'defense': pts = AP_TURN * Math.pow(1.15, a.stat('defense') - 10); break;
        case 'speed': pts = 6 * a.speedEff(); break;
        case 'intelligence': pts = 6 * intF; break;
        case 'faith': pts = 6 * faiF; break;
        case 'hits': pts = a.justDidDamage ? 100 : 0; break;
        default: pts = 0; // xp and pain charge elsewhere
      }
      // self buffs don't charge while their effect is running
      if (s.chargeStat !== 'xp' && [0, 4, 7].includes(s.target) && a.timers.some((t) => t.spellId === s.id)) pts = 0;
      if (s.id === 'ENSLAVE' && this.mobs.some((m) => m.alive && m.has('enslave'))) pts = 0;
      else if (s.id === 'BOW') pts *= (7 / (7 - Math.min(4, a.buff('bowDamage')))) * ((100 + a.buff('bow_speed')) / 100);
      else if (s.id === 'PISTOL') pts *= (100 + a.buff('gun_reload')) / 100;
      else if (s.id === 'SHADOW_MASTERY') pts *= (100 + a.buff('shadowFaster')) / 100;
      else if (s.id === 'BERSERK' || s.id === 'FRENZY') pts *= (100 + a.buff('berserk_speed')) / 100;
      if (s.holy && s.unholy) pts *= (faiF + intF) / 20;
      else if (s.holy) pts *= faiF / 10;
      else if (s.unholy) pts *= intF / 10;
    return pts;
  }

  chargeOnHit(a, kind, amount) {
    for (const s of a.spells) {
      if (!s) continue;
      if (kind === 'hits' && s.chargeStat === 'hits') s.points = Math.min(s.required, s.points + 100);
      if (kind === 'pain' && s.chargeStat === 'pain') s.points = Math.min(s.required, s.points + amount);
    }
  }

  // ---------- combat ----------
  // Melee attack, following the original rules. opts.autoHit: cannot miss
  // (and counts as a sneak attack on unaware monsters); opts.forceCrit.
  attack(att, def, opts = {}) {
    if (!att.alive || !def.alive) return false;
    // Act 5 (experimental): whatever fights you there only strikes with
    // moves it has wound up where you can see them
    if (!opts.a5 && att.a5 && this.a5Rules() && this.factionOf(att) !== 'player') return false;
    att.justActed = true;
    // a shield-bearer faces whoever it strikes (Act 4 (beta))
    if (att.trait === 'shield') this.faceToward(att, def.x, def.y);
    // for the combat hint, which the original dismisses on your first attack
    if (att.isPlayer) this.playerAttacks = (this.playerAttacks || 0) + 1;
    if (def.x !== att.x) att.facing = Math.sign(def.x - att.x);
    const p = this.player;
    let forced = !!opts.autoHit;
    let atk = att.stat('attack');
    let dfn = def.stat('defense');
    if (att.isPlayer && this.hasSpy(this.spyGroup(def), 'attack')) atk += 3;
    else if (def.isPlayer && this.hasSpy(this.spyGroup(att), 'defense')) dfn += 3;
    if (def.isPlayer && this.hasSpy('', 'asterion') && this.spyGroup(att) !== 'Minotaur') dfn += 3;
    let sneak = false;
    if (att.has('invisible')) {
      dfn = 0;
      sneak = true;
      this.breakInvisible(att, att.isPlayer ? '' : undefined);
    } else if ((att.isPlayer || forced) && def.kind === 'mob' && def.aware <= 0) {
      dfn = 0;
      sneak = true;
    }
    // you cannot strike what you have not noticed, or cannot see
    if (def.has('invisible') || (att.kind === 'mob' && att.aware <= 0 && !forced)) {
      if (forced) this.breakInvisible(def, '');
      else if (!def.isPlayer) {
        if (!att.isPlayer) {
          this.breakInvisible(def);
          return false;
        }
        // a spyglass insight lets you see through their invisibility
        if (!this.hasSpy(this.spyGroup(def), 'seeInvisible')) {
          this.breakInvisible(def, this.db.str('POPUP_BUMP1', 'You stumble into an invisible ') + def.name + this.db.str('POPUP_BUMP2', '.'));
          return false;
        }
      } else {
        if (def.timers.some((t) => t.buffs.invisible && t.ticks === t.total)) return false;
        if (att.kind === 'mob') {
          if (100 * R.next() < hitChance(atk + 5, dfn)) {
            this.breakInvisible(def, this.db.str('POPUP_BUMPED', 'You have been discovered!'));
            this.alert(att, def, false);
          }
          return false;
        }
      }
    }
    // Act 5 (experimental): a raised guard turns the blow aside (Bubbles: a
    // guard played partly lets the rest of the blow through)
    const guarded = this.guardBlocks(att, def, opts.a5From);
    if (guarded === true) return false;
    // Act 5 (experimental): the Champion's stance, closed, turns it aside
    if (this.a5Stance && this.a5Stance(att, def)) return false;
    // (open, your blows can't miss)
    if (def.stance && att.isPlayer) forced = true;
    // Act 5 (experimental), Facing: a blow from behind you is a critical;
    // yours on a committed monster's side or back can't miss and lands hard
    if (this.a5Facing && this.a5Facing()) {
      const [sx, sy] = opts.a5From || [att.x, att.y];
      if (def.isPlayer && this.a5Behind(def, sx, sy)) {
        opts = { ...opts, forceCrit: true };
        this.float(def, 'From behind!', '#ff8060', true);
      } else if (this.a5Flanks(att, def)) {
        forced = true;
        opts = { ...opts, forceCrit: true };
        this.float(def, 'Flanked!', '#ffe140', true);
      }
    }
    const guardLeft = typeof guarded === 'number' ? guarded : 1;
    if (def.has('sleep') || def.has('paralysis')) forced = true;
    if (att.has('preventBlock') || def.has('preventBlock')) forced = true;
    // Act 4 (beta)'s Dragon Knights turn aside blows from in front, even a
    // sneak attack, and can't turn in time for one from the side or behind
    // once they're fighting: that one lands hard
    if (!forced && def.trait === 'shield') {
      if (!sneak && this.flanks(att, def)) {
        forced = true;
        opts = { ...opts, forceCrit: true };
        this.float(def, 'Flanked!', '#ffe140', true);
      } else if (this.shieldBlocks(att, def)) {
        // a sneak attack turned aside gives you away
        if (def.aware <= 0 && this.factionOf(att) === 'player') this.alert(def, att);
        return false;
      }
    }
    // Act 5 (experimental): an opening (a guard waited out, a Thief behind
    // it) can't be missed
    if (att.isPlayer && def.a5Exposed) forced = true;
    let missed = true;
    let dmg = 0;
    let landed = false;
    if ((forced || sneak || 100 * R.next() < hitChance(atk, dfn)) && !def.has('invincible')) {
      landed = true;
      let mult = 1 + att.buff('damageMultiplier');
      const sneakDaze = att.buff('sneak_daze');
      if (sneak && !sneakDaze) {
        mult += 0.5;
        if (att.has('sneakWeapon')) mult += 1;
      }
      let critBuff = att.buff('criticalHit');
      let spit = 0;
      if (att.isPlayer) {
        const grp = this.spyGroup(def);
        if (this.hasSpy(grp, 'critBoost') || this.hasSpy(grp, 'shiurath')) critBuff += 50;
        if (def.sprite === 'dragon_boss' && def.fireCharge > 0 && this.hasSpy(grp, 'xiatol')) critBuff += 100;
        spit = att.buff('spitting_blood');
        if (att.totalHp > 0.5 * att.totalMaxHp) spit = 0;
      }
      if (def.isPlayer && this.hasSpy(this.spyGroup(att), 'critImmunity')) critBuff = -1000;
      const roll = 100 * R.next();
      const cc = critChance(atk, dfn) + critBuff;
      let crit = !!opts.forceCrit || (!sneak && roll < cc);
      // Act 5 (experimental), Styles: a Thief who slipped behind it
      if (att.isPlayer && def.a5Exposed) {
        def.a5Exposed = false;
        if (!crit) {
          crit = true;
          this.float(def, 'Exposed!', '#b0ffb0');
        }
      }
      if (!crit && !sneak && roll < cc + spit) {
        this.float(att, this.db.str('POPUP_SPITTINGBLOOD', 'Spitting Blood'), '#ff8040');
        this.addTimer(def, { name: this.db.str('POPUP_SPITTINGBLOOD', 'Spitting Blood'), ticks: Math.floor(25 + R.next() * 25), buffs: { blind: 1 } });
        crit = true;
      }
      if (crit) {
        mult += 0.5;
        if (att.has('heavyWeapon')) mult += 0.5;
      }
      // damage range: everything equipped, plus natural damage when unarmed
      let lo = 0, hi = 0;
      if (att.equip) for (const sl of EQUIP_SLOTS) {
        const it = att.equip[sl];
        if (it) {
          lo += it.dmin || 0;
          hi += it.dmax || 0;
        }
      }
      if (!(att.equip && att.equip.WEAPON)) {
        let bmin = att.damageMin, bmax = att.damageMax;
        if (att.kind === 'dog') {
          const dd = (p.talentBuffs && p.talentBuffs.dogDamage) || 0;
          lo += bmin * dd;
          hi += bmax * dd;
        }
        if (att.has('polymorph') && att.polyDamageMin != null) {
          bmin = att.polyDamageMin;
          bmax = att.polyDamageMax;
        }
        if (att.isPlayer || att.trait === 'shadow') {
          const u = ((att.talentBuffs && att.talentBuffs.unarmedDamage) || 0) + (att.intrinsic.unarmedDamage || 0);
          if (u > 3) {
            bmin = Math.round((bmin + 3) * Math.pow(1.25, u - 3));
            bmax = Math.round((bmax + 3 + 0.3) * Math.pow(1.25, u - 3));
          } else {
            bmin += u;
            bmax += u;
          }
        }
        lo += bmin;
        hi += bmax;
      }
      const minB = att.buff('minDamage');
      if (minB > 0) {
        lo += minB;
        while (lo > hi) {
          lo--;
          hi++;
        }
      }
      const flat = att.buff('damage');
      if (flat > 0) {
        lo += flat;
        hi += flat;
      }
      if ((sneak || crit) && att.has('flurry') && def.has('flurry_effect')) mult *= 2;
      if (att.has('sneakWeapon')) mult *= (100 + att.buff('sneak_damage')) / 100;
      if (def.buff('reduceDamage') > 0) mult *= (100 - def.buff('reduceDamage')) / 100;
      // the Ashmother's ward (Act 4 (beta))
      if (def.ashmother) mult *= this.wardMult(def);
      // Act 5 (experimental): a wound-up blow
      if (opts.mult) mult *= opts.mult;
      mult *= guardLeft;
      if (def.has('frenzyResistFlag')) mult *= (100 - compoundPct(def.buff('frenzyResist'))) / 100;
      dmg = biasedRange(Math.floor(lo * mult), Math.floor(hi * mult), 2, () => R.next());
      // CqActor.attackOther: the blow's sound, as soon as the roll succeeds
      // (a dodge or the Lover's Necklace still hears it, then the miss too)
      this.events.push({ type: 'swing', a: att, d: def, hard: sneak || crit });
      if (dmg > 0 && def.isPlayer) {
        if (def.hasDodged) dmg = 0;
        else if (100 * R.next() < def.buff('dodge_reflex') + (this.hasSpy(this.spyGroup(att), 'dodge') ? 30 : 0)) {
          // a sidestep across the line of the blow: none from a diagonal attacker
          const sides = att.x === def.x ? [[def.x - 1, def.y], [def.x + 1, def.y]] : att.y === def.y ? [[def.x, def.y - 1], [def.x, def.y + 1]] : [];
          if (sides.length && R.next() < 0.5) sides.reverse();
          const spot = sides.find(([x, y]) => this.map.standable(x, y) && !this.actorAt(x, y));
          if (spot) {
            [def.x, def.y] = spot;
            def.hasDodged = true;
            dmg = 0;
            this.float(def, this.db.str('POPUP_DODGE', 'Dodged'), '#fff');
            this.updateFov();
            if (this.metaRun && ++this.metaRun.dodgeStreak >= 3 && def.classId === 'PUGILIST') this.ach('ACH_PUGILIST_DODGE');
          }
        } else if (this.metaRun) this.metaRun.dodgeStreak = 0;
        if (dmg >= def.totalHp && def.buff('charm_protect') > 0) {
          dmg = 0;
          this.shatterLoversNecklace(def, att);
        }
      }
      if (dmg > 0) {
        missed = false;
        att.justDidDamage = true;
        def.hp -= dmg;
        let total = def.totalHp;
        if (this.diff.protect && def.isPlayer) {
          if (def.minHp && total < def.minHp) {
            def.hp += def.minHp - total;
            total = def.minHp;
          }
          if (total <= 0 && total + dmg > 1 && sneak) {
            def.hp = 1;
            total = 1;
          }
        }
        this.events.push({ type: 'hit', a: att, d: def, crit, sneak, dmg });
        this.damageText(att, def, dmg, { crit, sneak });
        if (def.bossEye) this.onBossEyeHurt(def, dmg, total <= 0);
        if (total > 0) {
          this.injure(att, def, dmg, false);
          if (att.trait || def.trait) this.traitHit(att, def, dmg);
          if (critBuff > 0) att.timers = att.timers.filter((t) => !t.buffs.criticalHit);
          if (sneak && sneakDaze > 0) this.addTimer(def, { name: this.db.str('POPUP_SNEAKDAZE', 'Daze'), ticks: Math.floor((0.35 + 0.65 * R.next()) * sneakDaze), buffs: { daze: 1 } });
          const poly = att.buff('polyStrike'), bleed = att.buff('bleedStrike'), pois = att.buff('poisonStrike');
          if (poly > 0 && R.int(0, 99) < poly) {
            this.events.push({ type: 'sfx', name: 'spellcast' });
            this.applyPolymorph(def, Math.floor(30 + 40 * R.next()));
          }
          if (bleed > 0 && R.int(0, 99) < bleed) {
            this.events.push({ type: 'sfx', name: 'spellcast' });
            this.removeStat(def, 'bleed');
            this.addTimer(def, { name: this.db.str('TIMER_BLEED', 'Bleed'), ticks: Math.floor(6 * (1 / def.speedEff() + (5 + 5 * R.next()))), buffs: { bleed: -1 }, source: att });
          }
          if (pois > 0 && R.int(0, 99) < pois) {
            this.events.push({ type: 'sfx', name: 'spellcast' });
            this.removeStat(def, 'poison');
            this.addTimer(def, { name: this.db.str('TIMER_POISON', 'Poison'), ticks: Math.floor(6 * (1 / def.speedEff() + (6 + 6 * R.next()))), buffs: { poison: -1 }, source: att });
          }
          if ((sneak || crit) && att.has('flurry')) {
            const ft = def.timers.find((t) => t.buffs.flurry_effect);
            if (ft) {
              ft.ticks = ft.total;
              this.float(def, this.db.str('POPUP_FLURRYSTRIKE', 'Flurry Strike'), '#ff8040');
            } else {
              this.float(def, this.db.str('POPUP_FLURRY', 'Flurry'), '#ff8040');
              this.showBuff(def, -4, 'defense');
              this.addTimer(def, { name: this.db.str('POPUP_FLURRY', 'Flurry'), ticks: R.int(65, 85), buffs: { defense: -4, flurry_effect: 1 } });
            }
          }
        } else {
          if (att.isPlayer && att.has('wrathsong')) this.wrathsongKill(att);
          if (att.isPlayer) this.metaPlayerKillBlow(def, sneak);
          // Backstab!: a Thief's kill with a sneak attack
          if (sneak && att.isPlayer && att.classId === 'THIEF') this.ach('ACH_THIEF_SNEAKATTACK');
          this.kill(att, def);
          // and the killing blow's own: enemyHit for yours, playerHit for any other
          this.events.push({ type: 'killBlow', a: att, d: def });
        }
        const leech = att.buff('lifeLeech');
        if (leech > 0) {
          const amt = ((dmg + def.totalHp) * leech) / 100;
          const whole = Math.floor(amt);
          this.heal(att, whole + (R.next() < amt - whole ? 1 : 0));
        }
        const thorns = def.buff('thorns');
        if (thorns > 0 && !att.has('invincible') && att.alive) {
          const td = biasedRange(Math.floor(0.5 * thorns), Math.ceil(1.5 * thorns), 2, () => R.next());
          this.damage(def, att, td, { kind: 'thorns', big: td > thorns });
        }
      }
    }
    // noticing: a monster that attacks or gets attacked becomes aware
    if (att.kind === 'mob' && this.factionOf(def) === 'player' && att.aware <= 0 && !def.has('invisible')) this.alert(att, def, false);
    if (def.kind === 'mob' && def.alive && this.factionOf(att) === 'player' && def.aware <= 0) this.alert(def, att);
    // a sneak attack, or a blow on a sleeping or blinded monster, knocks loose
    // what it carries (a lieutenant's key, say) (CqActor.attackOther)
    // (asleep or blind as the blow leaves it: a hit that wakes a sleeper doesn't)
    if (!missed && def.kind === 'mob' && def.alive && (sneak || def.has('sleep') || def.has('blind'))) this.forceDropItem(def, false);
    if (missed) {
      this.blockSparks(att, def);
      this.events.push({ type: dmg === 0 && !def.has('invincible') ? 'miss' : 'block', a: att, d: def });
      // (a blow the Ashmother's ward soaks up entirely: Act 4 (beta))
      const warded = landed && def.ashmother && this.wardMult(def) < 1;
      this.float(def, warded ? 'Warded' : dmg === 0 && !def.has('invincible') ? this.db.str('POPUP_MISSED', 'Missed') : this.db.str('POPUP_BLOCKED', 'Blocked'), warded ? '#d0a0ff' : '#bbb', true);
      return false;
    }
    return true;
  }

  wrathsongKill(p) {
    const t = p.timers.find((x) => x.buffs.wrathsong);
    if (t) {
      const d = t.buffs.damage || 0;
      t.buffs.damage = d + 1;
      t.buffs.stealth = -((d + 1) >> 1);
      t.ticks = Math.min(t.total, t.ticks + (t.total * 0.9) / (d + 1));
    } else this.addTimer(p, { name: this.db.str('WRATHSONG', 'Wrathsong'), ticks: 180, buffs: { damage: 1, wrathsong: 1 }, icon: 'wrathsong', magical: true });
    // the new damage range floats up after each kill
    this.showWeaponDamage(p);
  }

  // The original's volume for a sound from somewhere else on the level: 70%,
  // less with distance from you beyond 3 tiles.
  farVol(x, y) {
    const p = this.player;
    const d = p ? Math.hypot(x - p.x, y - p.y) : 0;
    return 0.7 * (d > 3 ? 3 / d : 1);
  }

  // Direct damage from spells, poison, thorns and the like.
  damage(src, a, dmg, opts = {}) {
    if (!a.alive) return false;
    if (a.has('invincible')) return true;
    // Act 5 (experimental): the Champion's stance turns aside spells too
    if (a.stance && !opts.ongoing && !opts.reflect && this.a5Stance && this.a5Stance(src, a)) return true;
    if (a.ashmother) dmg = Math.max(1, Math.round(dmg * this.wardMult(a)));
    a.hp -= dmg;
    this.damageText(src, a, dmg, opts);
    if (a.bossEye) this.onBossEyeHurt(a, dmg, a.totalHp <= 0);
    if (a.totalHp > 0) {
      this.injure(src, a, dmg, !!opts.ongoing);
      if (a.kind === 'mob' && src && !opts.ongoing && a.aware < 1) this.alert(a, src);
      return true;
    }
    this.kill(src, a);
    return false;
  }

  // What getting hurt does: breaks fear and paralysis, charges pain spells,
  // feeds enrage, and shortens sleep.
  injure(src, a, dmg, ongoing) {
    if (a.isPlayer) this.events.push({ type: 'playerInjured' });
    if (a.isPlayer && this.metaRun) this.metaRun.totalDamageTaken += dmg;
    if (a.isPlayer && !ongoing && a.alive) this.onPlayerInjured(src);
    if (a.sprite !== 'final_boss' && (a.isPlayer || this.visible(a.x, a.y))) this.events.push({ type: 'injured', a });
    if (src && src.isPlayer) this.breakCharm(a);
    // hurting a merchant (you or your allies) turns them against you
    if (a.isMerchant && !ongoing && src && this.factionOf(src) === 'player' && !a.hostileMerchant) this.makeHostile(a, false);
    if (!a.alive) return;
    if (!ongoing) {
      // CqActor.doInjure: a blow ends fear and paralysis, and says so
      if (this.removeStat(a, 'fear') > 0) this.float(a, this.db.str('POPUP_FEAR_BREAK', 'Fear broken!'), '#909090');
      if (this.removeStat(a, 'paralysis') > 0) this.float(a, this.db.str('POPUP_PARALYSIS_BREAK', 'Paralysis broken!'), '#909090');
      this.chargeOnHit(a, 'pain', dmg);
      const enrage = a.buff('enrage');
      if (enrage > 0) {
        let raging = false;
        for (const t of a.timers) if (t.spellId === 'BERSERK' || t.spellId === 'FRENZY') {
          raging = true;
          t.ticks = Math.min(t.total, t.ticks + 10 * enrage);
        }
        for (const s of a.spells) if (s && ['BERSERK', 'FRENZY', 'CHARGE', 'INTIMIDATE'].includes(s.id)) {
          const add = raging && (s.id === 'BERSERK' || s.id === 'FRENZY') ? 0 : 150 * enrage;
          s.points = Math.min(s.required, s.points + add);
        }
      }
      const frozen = this.player.has('freeze_time') && a !== this.player;
      for (let k = a.timers.length - 1; k >= 0; k--) {
        const t = a.timers[k];
        if (!t.buffs.sleep) continue;
        t.ticks -= 8;
        if (!frozen) {
          if (t.ticks <= AP_TURN / a.speedEff()) {
            a.timers.splice(k, 1);
            this.applyTimerEffect(a, t, true);
            if (!a.has('sleep')) this.float(a, this.db.str('POPUP_SLEEP_BREAK', 'Sleep broken!'), '#909090');
          }
        } else t.ticks = Math.max(t.ticks, 1);
      }
    }
  }



  kill(src, a) {
    a.alive = false;
    this.events.push({ type: 'death', a, loot: !!a.dropsLoot && a.kind === 'mob' });
    if (a.trait || a.champion) this.traitDeath(src, a);
    if (a.kind === 'mob' && a.faction === 'monster') this.dragonTrigger(a, 'kill');
    if (a.buff && a.buff('shatterRosary') > 0) this.shatterDarkRosary(a);
    if (src && src.isPlayer && a !== src) this.onPlayerKill(a);
    if (a.kind === 'mob') this.checkLevelClear(a);
    // the score's kill count: anything not on your side, save mirror images
    if (a.kind === 'mob' && a.faction !== 'player' && !a.has('magicMirror')) this.killCount = (this.killCount || 0) + 1;
    this.metaOnDeath(a);
    if (a.isPlayer) {
      this.events.push({ type: 'playerInjured' });
      // who did it, for the high score list
      const by = src && src !== a ? src : null;
      this.killer = by ? { name: by.name, sprite: by.isPlayer ? '' : by.sprite } : null;
      if (this.tryAnkh()) {
        this.float(a, this.db.str('ANKH', 'Ankh'), '#ffe040');
        return;
      }
      this.msg('You have died.');
      return;
    }
    if (a.kind === 'dog') {
      this.dogDied = true;
      this.msg('Your dog has fallen!');
      // its order spell turns back into resurrection, uncharged
      const p = this.player;
      const k = p.spells.findIndex((s) => s && s.id === 'ORDER_PET');
      if (k >= 0) {
        const res = this.makeSpell('RESURRECT_PET');
        res.required = Math.max(1, Math.floor(res.required * (100 / (100 + p.buff('dog_resurrect_speed')))));
        res.points = 0;
        res.locked = true;
        p.spells[k] = res;
      }
      this.dog = null;
      return;
    }
    this.float(a, a.name + ' dies', '#ff9a9a');
    // Judgement (CqActor.doKill): whoever lands the blow, a marked monster's
    // death heals you by its mark, up to your full health, and rerolls your
    // health floor
    const judged = a.buff('judgement');
    if (judged > 0 && this.player && this.player.alive) {
      const p = this.player;
      p.hp = Math.min(p.hp + judged, p.maxHp);
      this.float(a, this.db.str('POPUP_JUDGEMENT', 'Judgement'), '#0080ff');
      this.events.push({ type: 'sfx', name: 'pickup' });
      this.updateMinHp(p);
    }
    if (a.isMerchant) {
      this.merchantsKilled = (this.merchantsKilled || 0) + 1;
      if (this.merchantsKilled >= 1) this.ach('ACH_MISC_KILLSCV');
      if ((this.difficulty || 0) >= 1 && this.merchantsKilled >= 3) this.ach('ACH_MISC_KILLSCV3');
      // like any monster, nothing falls where the floor is open air
      if (!(this.map.drop && this.map.drop[this.map.i(a.x, a.y)])) this.merchantDropLoot(a);
      this.dropOrbsOnKill(a);
      this.killXp(a);
      this.kills++;
      return;
    }
    // XP for anything not on your side, whoever killed it, save mirror images
    // (CqActor.doKill); your own allies give none, even by your hand
    if (a.faction !== 'player' && !a.has('magicMirror')) {
      this.kills++;
      this.killXp(a);
    }
    // drops follow the original's CqMob.doKill, whoever made the kill
    const p = this.player;
    const randomDrop = (gold) => {
      this.lootDropAt = [a.x, a.y];
      const drop = this.rollRandomLoot({ gold, potion: gold, bonus: a.isBoss ? 1 : 0 });
      this.lootDropAt = null;
      if (drop) this.dropLoot({ x: a.x, y: a.y, ...drop }, 'mob');
    };
    const mirror = a.has('magicMirror');
    // nothing is left by a monster that died over open air, save a tower
    // boss's (CqMob.doKill)
    const overDrop = this.map.drop && this.map.drop[this.map.i(a.x, a.y)];
    const towerBoss = this.isTower && a.isBoss;
    if (!overDrop || towerBoss) {
      if (a.behaviour === 'Civilian') {
        // a civilian leaves only coin (CqMob.dropLoot): no roll of the loot
        // table, so no sample vial either
        this.dropLoot({ x: a.x, y: a.y, kind: 'gold', amount: this.goldDrop() }, 'mob');
      } else if (a.dropsLoot) randomDrop(true);
      // a set drop, such as a lieutenant's key; a tower boss also leaves gear
      if (a.dropItem) {
        if (towerBoss) randomDrop(false);
        const it = this.makeItem(a.dropItem);
        if (it) this.dropLoot({ x: a.x, y: a.y, kind: 'item', item: it }, 'mob');
      }
      if (!a.dropsLoot && a.behaviour !== 'Civilian' && !mirror && !a.dropItem && p && R.next() < p.buff('salvage_gear') / 100 && this.map.passable(a.x, a.y)) {
        // the salvager's perk: gear (never gold or potions) from a monster that carried nothing
        randomDrop(false);
        this.float(a, this.db.str('POPUP_SALVAGE', 'Salvaged!'), '#ffff00');
      }
    }
    if (!mirror) {
      this.dropOrbsOnKill(a);
      // knockout blows with the orb perk shake loose extra health
      let bonus = a.has('daze') ? p.buff('orb_kill') : a.bonusOrbRate || 0;
      const orb = (large) => this.dropHealthNearby(a, large);
      if (bonus >= 4 || (bonus >= 3 && R.next() < 0.5)) {
        orb(true);
        bonus -= 3;
      }
      while (bonus >= 1) {
        orb(false);
        bonus--;
      }
    }
    if (a.isFinal) {
      this.won = true;
      this.events.push({ type: 'victory', chapter: this.chapter });
    }
  }

  // XP for a kill; Noncombatant and Ghost Run earn none (as the original's doKill).
  killXp(a) {
    const p = this.player;
    if (p.buff('noncombatant') > 0) this.float(a, this.db.str('POPUP_NOXP', 'No XP'), '#0080ff');
    else if (p.buff('ghost_run') > 0) this.float(a, this.db.str('POPUP_NOXP', 'No XP'), '#ff8040');
    else if (a.xpValue) this.gainXp(a.xpValue * Math.pow(3, a.tier || 0));
  }

  gainXp(amount) {
    const p = this.player;
    const mult = (100 + p.buff('xp')) / 100;
    const xp = this.diff.xp * amount * mult;
    p.xp += xp;
    for (const s of p.spells) {
      if (!s || s.chargeStat !== 'xp') continue;
      let pts = 3200 * amount / Math.max(1, xpForNext(p.level) - xpForLevel(p.level));
      // Enslave doesn't charge while you already have a slave
      if (s.id === 'ENSLAVE' && this.mobs.some((m) => m.alive && m.buff('enslave') > 0)) pts = 0;
      if (s.holy) pts *= Math.pow(1.15, p.stat('faith') - 10);
      else if (s.unholy) pts *= Math.pow(1.15, p.stat('intelligence') - 10);
      s.points = Math.min(s.required, s.points + pts);
    }
    if (p.buff('classicist') > 0) {
      const add = (3200 * amount) / Math.max(1, xpForNext(p.level) - xpForLevel(p.level)) * Math.pow(1.15, p.stat('intelligence') - 10);
      this.adjustMaxMana(p, Math.round(2 * add));
    }
    while (p.xp >= xpForNext(p.level)) {
      p.level++;
      this.statMin('highest_xplevel', p.level);
      p.talentPoints++;
      if (this.dog) {
        this.float(this.dog, this.db.str('UI_LEVEL', 'Level') + ' ' + p.level, '#ffff66');
        this.setDogLevel(this.dog, p.level);
      }
      this.float(p, this.db.str('UI_LEVELUP1', 'Level Up!'), '#ffe14a');
      // a consecrated weapon grows with you (its new damage after the news)
      const w = p.equip.WEAPON;
      if (p.buff('consecrate') > 0 && w && (w.buffs.consecrate || 0) > 0) {
        this.buffWeaponDamage(w);
        this.showWeaponDamage(p);
      }
      this.msg(`You reached level ${p.level}. Spend your talent point.`);
      this.events.push({ type: 'levelup' });
    }
  }

  // A monster notices you. Unless forced, calming effects prevent it. A newly
  // alerted monster spends its next turn reacting.
  alert(m, src, forced = true) {
    if (!m || m.kind !== 'mob' || m.aware > 0) return;
    if (!forced && this.player.buff('calm_enemy') !== 0) return;
    m.aware = m.maxAware;
    if (this.metaRun) this.metaRun.numEnemiesAlerted++;
    if (m.behaviour !== 'Trap' && m.behaviour !== 'Tentacle') m.skipNextTurn = true;
    m.alertedAt = Date.now();
    // Act 4 (beta): a shield-bearer turns its shield to you as it notices
    // you, before its startled pause (or your first blow is a flank)
    if (m.trait === 'shield') {
      const t = src && src.x != null ? src : this.player;
      this.faceToward(m, t.x, t.y);
    }
    if (m.behaviour !== 'Trap' && m.behaviour !== 'Tentacle') {
      this.events.push({ type: 'startle', a: m });
      // CqMob.setAware: its cry, however it noticed you, seen or not
      this.events.push({ type: 'sfx', name: 'enemy_alert' });
    }
    // the first time a tower boss (a key carrier) notices you, the camera
    // goes to it (CqMob.setAware)
    if (!m.everSeenPlayer) {
      m.everSeenPlayer = true;
      if (this.isTower && m.dropItem && !this.inCutscene) this.panTo(m, 0, 3.4);
    }
    // Act 4 (beta)'s cult shouts as it comes for you
    if (m.row && 'Trait' in m.row) this.barkNotice(m);
  }

  // Sends a monster after a position for as long as it takes.
  huntTo(m, x, y, src, forced = true) {
    if (!forced && this.player.buff('calm_enemy') !== 0) return;
    this.alert(m, src, true);
    m.neverSeen = false;
    m.lastSawActor = src;
    m.lastSaw = [x, y];
    m.lastSawTimer = 2000;
    m.inSightTimer = 0;
  }







  // ---------- AI ----------
  enemiesOf(a) {
    return this.allActors().filter((o) => o !== a && o.alive && this.hostile(a, o));
  }

  nearestEnemy(a, maxDist = 99) {
    let best = null, bd = maxDist;
    for (const o of this.enemiesOf(a)) {
      if (o.isPlayer && o.has('invisible') && this.distance(a, o) > 1.5) continue;
      if (o.kind === 'mob' && o.neverSeen) continue;
      const d = this.distance(a, o);
      if (d < bd && this.los(a.x, a.y, o.x, o.y)) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  // Who may hit whom: nobody fights a monster the player has never seen,
  // merchants are off limits, and blind or dazed actors lash out at anyone.
  canAttack(a, b) {
    if (!b || a === b || !b.alive) return false;
    if (a.isPlayer) return true;
    if (a.kind === 'mob' && a.neverSeen) return false;
    if (b.kind === 'mob' && b.neverSeen) return false;
    if (a.faction === 'neutral' || b.faction === 'neutral') return false;
    return this.factionOf(a) !== this.factionOf(b) || a.has('blind') || a.has('daze');
  }

  // The original's getClosestEnemy, for monsters, the dog and the player.
  closestEnemy(a) {
    const p = this.player;
    let best = null, bd = this.map.w;
    if (a.kind === 'mob' && a.aware > 0 && a.faction !== 'player' && p.alive) {
      best = p;
      bd = this.distance(a, p) - 2;
    }
    const seeInvis = a.isPlayer && p.buff('detectDanger') > 0;
    const smartVal = a.intelligence - ((a.tier || 0) - (a.isBoss ? 1 : 0));
    const smart = smartVal >= 8 && !a.isPlayer;
    for (const o of this.mobs) {
      if (!o.alive || o === a) continue;
      const ok = a.isPlayer ? !o.isMerchant && o.faction !== a.faction : this.canAttack(a, o);
      if (!ok || (o.has('invisible') && !seeInvis)) continue;
      let x0 = o.x, x1 = o.x, y0 = o.y, y1 = o.y;
      if (o.sprite === 'dragon_boss') {
        x0--; x1++; y0--; y1++;
      } else if (o.isFinal && o.sprite === 'final_boss') {
        x0 -= 2; x1 += 2; y0--; y1 += 2;
      }
      const cx = Math.max(x0, Math.min(a.x, x1)), cy = Math.max(y0, Math.min(a.y, y1));
      let d = Math.hypot(a.x - cx, a.y - cy);
      if (smart && o.kind === 'mob' && o.behaviour === 'Ranged') d -= smartVal - 6;
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (best === p && a.kind === 'mob' && !this.canAttack(a, p)) return null;
    return best;
  }

  updateAwareness(m) {
    const p = this.player;
    let stealth = p.stat('stealth') + (this.hasSpy(this.spyGroup(m), 'stealth') ? 4 : 0) - Math.floor(((m.tier || 0) + 1) / 2);
    const d = this.distance(m, p);
    let chance = Math.pow(0.78, stealth + 1);
    if (p.has('invisible')) {
      if (m.aware > 2) m.aware = 2;
      else if (m.aware > -1) m.aware--;
      return;
    }
    const hurt = m.hp < m.maxHp;
    if (m.behaviour === 'Trap' || m.behaviour === 'Tentacle') {
      this.alert(m, p, false);
      m.aware = m.maxAware;
      m.neverSeen = false;
      return;
    }
    let seen = this.visible(m.x, m.y);
    if (d > m.visionRadius * this.visionMult()) seen = false;
    // the dragon and the final boss: seen when any of their body is
    if (m.big) seen = this.actorInSight(m);
    if (seen && m.sprite === 'minotaur_boss' && !m.revealed && !this.inCutscene) this.awakenBoss();
    if (seen) {
      // the mobile build's distance (9; the desktop one used 10)
      if (d / this.visionMult() >= 9 - stealth) chance *= 0.5;
      if (hurt) chance = 0.5 * (1 + chance);
      m.neverSeen = false;
      if (m.aware > 0) {
        m.aware = m.maxAware;
        return;
      }
      while (R.next() < chance) {
        if (!(stealth > 0 && m.aware < 0)) {
          this.alert(m, p, false);
          return;
        }
        m.aware++;
      }
    } else if (m.aware > -1) {
      chance -= 0.05 * d;
      if (!hurt || R.next() > chance) {
        if (m.aware === 1) m.aware = 0;
        else m.aware--;
      }
    }
  }

  // the level's sight (CqLevel.visionMultiplier); the mobile build stretches
  // anything over 40% toward a 65% ceiling
  visionMult() {
    const v = (this.plotRow.Vision || 65) / 100;
    return v > 0.4 ? Math.min(0.65, v + (v - 0.4) * 0.625) : v;
  }

  // What the monster can currently see of its enemies.
  perceive(m) {
    const p = this.player;
    const t = this.closestEnemy(m);
    if (m.neverSeen || !t) return null;
    if ((t !== p || this.visible(m.x, m.y)) && !t.has('invisible')) {
      m.lastSawActor = t;
      m.lastSaw = [t.x, t.y];
      m.lastSawTimer = 10;
      m.inSightTimer++;
    } else if (t === p && m.lastSawTimer === 9 && !t.has('invisible') && R.next() < 0.5 * this.diff.aiLevel) {
      m.lastSawActor = t;
      m.lastSaw = [t.x, t.y];
    } else {
      if (this.diff.aiLevel > 1 && m.aware > 0 && t === p && (R.next() < 0.3 || m.hp < m.maxHp)) {
        const st = p.stat('stealth') + (this.hasSpy(this.spyGroup(m), 'stealth') ? 4 : 0);
        const ch = Math.pow(0.85, st + 1) - 0.05 * this.distance(m, p);
        if (R.next() < ch) {
          m.lastSawTimer = Math.max(m.lastSawTimer, 9);
          if (!t.has('invisible')) {
            m.lastSawActor = t;
            m.lastSaw = [t.x, t.y];
          }
          if (m.aware < m.maxAware) m.aware++;
        }
      }
      m.inSightTimer = 0;
    }
    return t;
  }

  // The act's end (GameState.scareMob, advanceMob): a monster in sight takes
  // fright and turns to you, then keeps fleeing until the clear screen.
  scareMob(m) {
    if (!m.alive) return;
    this.alert(m, this.player, true);
    this.addTimer(m, { name: this.db.str('TIMER_FEAR', 'Fear'), ticks: 1000, buffs: { fear: 1 } });
    if (this.player.x !== m.x) m.facing = Math.sign(this.player.x - m.x);
  }
  advanceMob(m) {
    if (m.alive) this.mobTurn(m);
  }

  mobTurn(m) {
    if (m.isMerchant) return this.merchantTurn(m);
    return this.mobTurnCore(m);
  }

  mobTurnCore(m) {
    if (m.trait && this.traitTurn(m)) return;
    // Act 5 (experimental): anything else that turns on you (a merchant, say)
    // fights the Order's way too, with wound-up attacks
    if (!m.trait && this.a5Rules() && this.a5Adopt(m) && this.a5Turn(m)) return;
    if (m.sprite === 'dragon_boss') return this.dragonTurn(m);
    if (m.sprite === 'final_boss') return this.finalBossTurn(m);
    const p = this.player;
    m.lastSawTimer--;
    if (m.lastSaw && m.x === m.lastSaw[0] && m.y === m.lastSaw[1]) m.lastSawTimer = 0;
    const ally = this.factionOf(m) === 'player';
    if (!ally) this.updateAwareness(m);
    else {
      m.aware = m.maxAware;
      if (this.visible(m.x, m.y)) m.neverSeen = false;
    }
    if (m.has('paralysis')) {
      const t = this.perceive(m);
      if (t && t.x !== m.x) m.facing = Math.sign(t.x - m.x);
      return;
    }
    let target = this.perceive(m);
    if (ally && m.behaviour !== 'Trap' && m.behaviour !== 'Tentacle') {
      // how far from where you are heading (your tile plus your last step)
      const ll = p.lastLastTile || [p.x, p.y];
      const toPlayer = Math.hypot(m.x - (2 * p.x - ll[0]), m.y - (2 * p.y - ll[1]));
      if (target && this.distance(m, target) > 1.7 && !this.visible(target.x, target.y)) target = null;
      if (!this.visible(m.x, m.y) || (!target && toPlayer >= 0.5 * m.visionRadius * this.visionMult())) return this.returnToPlayer(m);
    }
    if (!target || m.aware < 1 || m.lastSawTimer <= 0) {
      if (m.behaviour === 'Trap') return;
      if (m.behaviour === 'Tentacle' && R.next() < 0.8) return;
      if (ally) return this.wander(m);
      return this.actUnaware(m);
    }
    if (m.skipNextTurn) {
      if (m.aware > 0 && target.x !== m.x) m.facing = Math.sign(target.x - m.x);
      m.skipNextTurn = false;
      return;
    }
    this.alertPackmates(m, target);
    if (m.aware === m.maxAware && m.inSightTimer >= 2 && this.tryCastSpells(m, target)) return;
    if (m.behaviour === 'Trap' || m.behaviour === 'Tentacle') {
      if (m.attack > 0 && !m.has('blind') && !m.has('fear') && Math.abs(target.x - m.x) + Math.abs(target.y - m.y) === 1) return this.mobStep(m, target.x - m.x, target.y - m.y);
      if (m.behaviour === 'Tentacle' && R.next() < 0.15) return this.wander(m);
      return;
    }
    if (m.has('blind') || (m.has('daze') && R.next() < 0.67)) return this.wander(m);
    if (m.behaviour === 'Civilian') this.forceFear(m, 60);
    if (m.has('fear')) return this.pathToLastSeen(m, true);
    if (m.has('taunt')) return this.pathToLastSeen(m, false);
    switch (m.behaviour) {
      case 'Cautious':
        return this.confident(m) || m.hp < m.maxHp ? this.pathToLastSeen(m, false) : this.maintainRange(m);
      case 'Ranged':
        return this.maintainRange(m);
      default:
        return this.pathToLastSeen(m, false);
    }
  }

  // The original's forceFear: stretch any fear to at least this long, or add some.
  forceFear(m, ticks) {
    let found = false;
    for (const t of m.timers) if ('fear' in t.buffs) {
      found = true;
      if (t.ticks < ticks) t.ticks = ticks;
    }
    if (!found) this.addTimer(m, { name: this.db.str('TIMER_FEAR', 'Fear'), ticks, buffs: { fear: 1 } });
  }

  actUnaware(m) {
    if (m.behaviour === 'Boss' && m.neverSeen) return;
    if (R.next() < 0.4) return;
    // the dragon's own pathfindLastSeen, and its body-sized steps
    if (m.sprite === 'dragon_boss') return m.lastSawTimer > 0 ? this.dragonPath(m, false) : this.dragonRandom(m);
    if (m.lastSawTimer > 0) return this.pathToLastSeen(m, false);
    return this.wander(m);
  }

  returnToPlayer(m) {
    const p = this.player;
    const step = this.monsterStep(m.x, m.y, p.x, p.y);
    if (!step) return;
    if (!this.mobStep(m, step[0] - m.x, step[1] - m.y)) this.wander(m);
  }

  // Random step, drifting back toward where the monster started.
  wander(m) {
    const boss = m.behaviour === 'Boss';
    const base = boss ? 0.4 : 1, slack = boss ? 0 : 1;
    const sx = m.startX ?? m.x, sy = m.startY ?? m.y;
    const can = (x, y) => this.map.passable(x, y) || this.map.get(x, y) === 'doorClosed';
    const w = { right: 0, left: 0, up: 0, down: 0 };
    if (can(m.x + 1, m.y)) w.right += base + (m.x < sx - slack ? 1 : 0);
    if (can(m.x - 1, m.y)) w.left += base + (m.x > sx + slack ? 1 : 0);
    if (can(m.x, m.y + 1)) w.down += base + (m.y < sy - slack ? 1 : 0);
    if (can(m.x, m.y - 1)) w.up += base + (m.y > sy + slack ? 1 : 0);
    const total = w.up + w.down + w.left + w.right;
    if (total <= 0.01) return false;
    let r = R.next() * total;
    if (r < w.up) return this.mobStep(m, 0, -1);
    r -= w.up;
    if (r < w.down) return this.mobStep(m, 0, 1);
    r -= w.down;
    if (r < w.left) return this.mobStep(m, -1, 0);
    return this.mobStep(m, 1, 0);
  }

  // Step toward (or away from) where the monster last saw its target.
  pathToLastSeen(m, flee) {
    const goal = m.lastSaw || [m.x, m.y];
    const step = this.monsterStep(m.x, m.y, goal[0], goal[1], m.lastSawActor);
    let dx = 0, dy = 0;
    if (step) {
      dx = step[0] - m.x;
      dy = step[1] - m.y;
    } else {
      dx = goal[0] - m.x;
      dy = goal[1] - m.y;
      if (dx || dy) {
        if (dy === 0 || R.next() < Math.abs(dx) / (Math.abs(dx) + Math.abs(dy))) {
          dx = Math.sign(dx);
          dy = 0;
        } else {
          dx = 0;
          dy = Math.sign(dy);
        }
      }
    }
    if (flee) {
      dx = -dx;
      dy = -dy;
    }
    if (!this.mobStep(m, dx, dy)) return this.wander(m);
    return true;
  }

  maintainRange(m) {
    const goal = m.lastSaw || [m.x, m.y];
    const d = Math.abs(goal[0] - m.x) + Math.abs(goal[1] - m.y);
    if (d >= 5 || (!this.visible(m.x, m.y) && m.lastSawTimer < 4)) return R.next() < 0.75 ? this.pathToLastSeen(m, false) : this.wander(m);
    if (d === 1 && R.next() < 0.5) return this.pathToLastSeen(m, false);
    if (d <= 3 && this.pathToLastSeen(m, true)) return true;
    return this.wander(m);
  }

  confident(m) {
    if (m.timers.length) {
      let good = 0, bad = 0;
      for (const t of m.timers) for (const [k, v] of Object.entries(t.buffs)) {
        if (k === 'invisible') return true;
        if (['sleep', 'charm', 'fear', 'paralysis', 'magicMirror'].includes(k)) continue;
        if (v > 0) good += v;
        else if (v < 0) bad -= v;
      }
      if (good > bad) return true;
      if (bad > good) return false;
    }
    const goal = m.lastSaw || [m.x, m.y];
    const mine = Math.abs(goal[0] - m.x) + Math.abs(goal[1] - m.y);
    let n = 0;
    for (const o of this.mobs) if (o.alive && o.faction === m.faction && Math.abs(goal[0] - o.x) + Math.abs(goal[1] - o.y) <= mine) n++;
    return (n >= 1 && mine <= 2) || n > 2 * R.next();
  }

  alertPackmates(m, target) {
    if (!(m.lastSawTimer > 8 && m.lastSawTimer <= 10 && R.next() < 0.5)) return;
    if (this.factionOf(target) !== 'player') return;
    // Ghost Run: a hurt, clever monster may raise the alarm and call two packs
    if (!m.isBoss && m.hp < m.maxHp && !m.hasRaisedAlarm) {
      const iq = m.intelligence - 2 * ((m.tier || 0) - (m.isBoss ? 1 : 0));
      if (iq >= 5 && this.player.buff('ghost_run') > 0) {
        m.hasRaisedAlarm = true;
        this.float(m, this.db.str('POPUP_ALARM', 'Alarm'), '#ffffff');
        // the original's onRaiseAlarm: on the last level a dragonling's alarm
        // summons the dragon instead
        const dragonling = this.isLastLevel() && String(m.sprite || '').includes('dragonling');
        if (dragonling) this.dragonTrigger(m, 'alarm');
        else this.addAlarmMobs(m);
      }
    }
    const ai = this.diff.aiLevel;
    // (the original's packless monsters all carry pack ID -1, so on Hard one
    // that spots you treats every other packless monster, and merchant, as its
    // pack, wherever they are. Ours instead: on Hard a packless monster's
    // alarm spreads to monsters near it, and on from them: see cascadeAlarm)
    if (m.packId == null && ai > 1) this.cascadeAlarm(m, target);
    if (m.packId == null && ai <= 1) return;
    for (const o of this.mobs) {
      if (o === m || !o.alive || o.kind !== 'mob') continue;
      let go = false;
      if (m.packId != null && o.packId === m.packId) go = R.next() < 0.5 + 0.1 * ai;
      else if (ai > 1) go = R.next() < 0.01 && this.distance(m, target) < 6;
      if (go && o.behaviour === 'Boss') go = !o.neverSeen;
      if (!go) continue;
      if ((o.lastSawTimer || 0) < m.lastSawTimer) {
        o.lastSawActor = m.lastSawActor;
        o.lastSaw = m.lastSaw ? m.lastSaw.slice() : null;
        o.lastSawTimer = m.lastSawTimer - 3;
        o.neverSeen = false;
      }
      this.alert(o, target, false);
    }
  }

  // Ours (see docs/todo.md): a packless monster that spots you on Hard has a
  // 70% chance (the original's Hard pack chance) to alert each monster within
  // 6 tiles of it, and each one alerted passes it on the same way, the news of
  // where you were growing staler (3 turns) with each step. Merchants and
  // allies aren't told; a boss that hasn't appeared yet stays put.
  cascadeAlarm(m, target) {
    const told = new Set([m]);
    const queue = [m];
    while (queue.length) {
      const src = queue.shift();
      for (const o of this.mobs) {
        if (told.has(o) || !o.alive || o.kind !== 'mob' || o.isMerchant || o.faction !== 'monster') continue;
        if (this.distance(src, o) > 6) continue;
        if (o.behaviour === 'Boss' && o.neverSeen) continue;
        if (R.next() >= 0.7) continue;
        told.add(o);
        if ((o.lastSawTimer || 0) < src.lastSawTimer) {
          o.lastSawActor = src.lastSawActor;
          o.lastSaw = src.lastSaw ? src.lastSaw.slice() : null;
          o.lastSawTimer = src.lastSawTimer - 3;
          o.neverSeen = false;
        }
        this.alert(o, target, false);
        queue.push(o);
      }
    }
  }

  // A monster moves one tile, or attacks/opens what is in the way.
  mobStep(m, dx, dy) {
    if (!dx && !dy) return false;
    const x = m.x + dx, y = m.y + dy;
    if (!this.map.inb(x, y)) return false;
    // Act 5 (experimental): a fighter won't step where it would leave you
    // no way through its friends' wound-up attacks unhurt
    // (unless you'd already walked into trouble yourself)
    if (m.a5 && this.a5Rules() && this.danger && this.danger.length && !this.actorAt(x, y) && this.map.passable(x, y) && this.a5Avoidable()) {
      const [ox, oy] = [m.x, m.y];
      m.x = x;
      m.y = y;
      const ok = this.a5Avoidable();
      m.x = ox;
      m.y = oy;
      if (!ok) return false;
    }
    const occ = this.actorAt(x, y);
    const door = this.map.get(x, y) === 'doorClosed';
    // as the original's actInDirection: a wall is a dead end unless someone to hit stands in it
    if (!this.map.passable(x, y) && !door && !(occ && occ !== m && this.canAttack(m, occ))) return false;
    if (dx) m.facing = dx;
    // Act 4 (beta): a shield-bearer turns its shield the way it steps
    if (m.trait === 'shield') this.faceToward(m, x, y);
    if (occ && occ !== m) {
      if (!occ.isMerchant) {
        if (!this.canAttack(m, occ)) return false;
        this.attack(m, occ);
        return true;
      }
      // monsters shoulder past merchants, trading places
      if (occ.sprite === 'dragon_boss' || occ.sprite === 'final_boss') return false;
      [occ.x, occ.y] = [m.x, m.y];
      m.x = x;
      m.y = y;
      return true;
    }
    if (door) {
      // awake monsters open doors (never in the Labyrinth, whose doors are locked)
      if (m.aware > 0 && this.map.ts.img !== 'tilesets_labyrinth_png') {
        this.openDoor(x, y);
        return true;
      }
      return false;
    }
    m.x = x;
    m.y = y;
    return true;
  }

  // ---------- the dog (the original's CqDog.act) ----------
  dogStep(d, dx, dy) {
    if (!dx && !dy) return false;
    const x = d.x + dx, y = d.y + dy;
    if (!this.map.inb(x, y)) return false;
    const occ = this.actorAt(x, y);
    if (occ && occ !== d) {
      if (occ.isMerchant) {
        if (occ.sprite === 'dragon_boss' || occ.sprite === 'final_boss') return false;
        [occ.x, occ.y, d.x, d.y] = [d.x, d.y, x, y];
        this.dogEat(d);
        return true;
      }
      if (this.canAttack(d, occ)) {
        if (dx) d.facing = dx;
        this.dogAttack(d, occ);
        return true;
      }
      return false;
    }
    if (!this.map.passable(x, y)) return false;
    if (dx) d.facing = dx;
    d.x = x;
    d.y = y;
    this.dogEat(d);
    return true;
  }

  // Dog bites can distract: the victim's defense drops for a while.
  dogAttack(d, t) {
    const hit = this.attack(d, t);
    const p = this.player;
    const distract = p.buff('dogDistract');
    if (distract > 0) {
      const tm = t.timers.find((x) => x.icon === 'dog_distract');
      if (tm) tm.ticks = tm.total;
      else if (hit) {
        this.addTimer(t, { name: this.db.str('TIMER_DISTRACT', 'Distraction'), ticks: 20, icon: 'dog_distract', isItem: true, buffs: { defense: -(1 + 2 * distract) } });
        this.showBuff(t, -(1 + 2 * distract), 'defense');
      }
    }
    return hit;
  }

  dogClose(d) {
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => this.map.passable(d.x + dx, d.y + dy) || this.actorAt(d.x + dx, d.y + dy));
    if (!opts.length) return true;
    const [dx, dy] = R.pick(opts);
    return this.dogStep(d, dx, dy);
  }

  dogTurn(d) {
    const p = this.player;
    d.justDidDamage = false;
    const toPlayer = this.distance(d, p);
    const seen = (a) => this.visible(a.x, a.y);
    if (d.orderTarget && (!d.orderTarget.alive || d.orderTarget.totalHp <= 0)) {
      d.hasTarget = false;
      d.orderTarget = null;
    }
    if (!seen(d)) d.hasTarget = false;
    // ordered to stay
    if (d.hasTarget && d.orderTarget === d) {
      const e = this.closestEnemy(d);
      if (!((e && seen(e)) || toPlayer > 6.5)) {
        if (R.next() < 0.9) d.facing = -d.facing;
        return true;
      }
      d.hasTarget = false;
    }
    const lowLife = d.hp + (d.lifeBuff || 0) < 0.25 * (d.maxHp + (d.lifeBuff || 0));
    if (lowLife && d.hasTarget && d.orderTarget && d.buff('speed') === 0) d.hasTarget = false;
    if (d.hasTarget) {
      d.dogRage = 3;
      let tx = d.orderPoint ? d.orderPoint[0] : d.x, ty = d.orderPoint ? d.orderPoint[1] : d.y;
      if (d.orderTarget) {
        tx = d.orderTarget.x;
        ty = d.orderTarget.y;
        if (d.orderTarget.faction === 'monster' && this.tryCastSpells(d, d.orderTarget)) return true;
      }
      const step = this.monsterStep(d.x, d.y, tx, ty, d.orderTarget || null);
      if (step && this.dogStep(d, step[0] - d.x, step[1] - d.y)) {
        if (d.x === tx && d.y === ty) d.hasTarget = false;
        return true;
      }
      return this.dogClose(d);
    }
    if (seen(d) && toPlayer < 8) {
      const pe = this.closestEnemy(p), de = this.closestEnemy(d);
      if (pe && de) {
        const dp = this.distance(p, pe), dd = this.distance(d, de);
        let tgt = null;
        if (dd < 2.5 && seen(de)) tgt = de;
        else if ((dp < 2.5 || dp < 2 * dd) && seen(pe)) tgt = pe;
        else if (seen(de)) tgt = de;
        if (tgt) {
          d.dogRage = Math.min((d.dogRage || 0) + 1, 3);
          if (d.dogRage === 3) {
            if (tgt.faction === 'monster' && this.tryCastSpells(d, tgt)) return true;
            const step = this.monsterStep(d.x, d.y, tgt.x, tgt.y, tgt);
            if (step) {
              let dx = step[0] - d.x, dy = step[1] - d.y;
              if (lowLife) {
                const a = this.distance(d, tgt), b = this.distance(p, tgt);
                if (a < 2.5 && a < b) {
                  dx = -dx;
                  dy = -dy;
                }
              }
              if (this.dogStep(d, dx, dy)) return true;
            }
          }
        } else d.dogRage = Math.max((d.dogRage || 0) - 1, 0);
      } else d.dogRage = 0;
    }
    // hurt (or linked to you), it heads for the nearest health orb in view
    if (seen(d) && (lowLife || p.buff('dogLink') > 0)) {
      let orb = null, best = this.map.w;
      for (const l of this.loot) {
        if (l.kind !== 'health' || !seen(l)) continue;
        const m = Math.abs(d.x - l.x) + Math.abs(d.y - l.y);
        if (m < best) {
          best = m;
          orb = l;
        }
      }
      if (orb) {
        const step = this.monsterStep(d.x, d.y, orb.x, orb.y);
        if (step && this.dogStep(d, step[0] - d.x, step[1] - d.y)) return true;
      }
    }
    if (toPlayer < (R.next() < 0.65 ? 1.5 : 2.5)) {
      if (R.next() < 0.7) return this.dogClose(d);
      if (R.next() < 0.5) d.facing = -d.facing;
      return true;
    }
    const step = this.monsterStep(d.x, d.y, p.x, p.y, p);
    if (!step) return true;
    if (!this.dogStep(d, step[0] - d.x, step[1] - d.y)) return this.dogClose(d);
    return true;
  }


  canEnter(a, x, y) {
    if (a.sprite === 'dragon_boss') {
      // as CqDragon.canMoveToTile: its whole 3x3 must be clear
      for (let j = y - 1; j <= y + 1; j++)
        for (let i = x - 1; i <= x + 1; i++) {
          if (!this.map.passable(i, j) && this.map.get(i, j) !== 'doorClosed') return false;
          const o = this.actorAt(i, j);
          if (o && o !== a) return false;
        }
      return true;
    }
    if (!this.map.passable(x, y)) return false;
    if (this.actorAt(x, y)) return false;
    if (a.kind === 'mob' && this.map.get(x, y) === 'doorClosed') return true;
    return true;
  }

  moveActor(a, x, y) {
    if (x !== a.x) a.facing = Math.sign(x - a.x);
    if (a.trait === 'shield') this.faceToward(a, x, y);
    if (this.map.get(x, y) === 'doorClosed') {
      // as mobStep: only an aware monster opens a door, never in the Labyrinth
      if (a.kind !== 'mob' || !(a.aware > 0) || this.map.ts.img === 'tilesets_labyrinth_png') return false;
      this.openDoor(x, y);
      return true;
    }
    a.x = x;
    a.y = y;
    if (a.kind === 'dog') this.dogEat(a);
    return true;
  }

  // The dog eats health orbs it steps on.
  dogEat(d) {
    const l = this.lootAt(d.x, d.y);
    if (!l || l.kind !== 'health') return;
    if (this.player.buff('dogLink') > 0) {
      // linked: the orb counts as the player's own pickup
      this.pickupLoot(l);
      return;
    }
    d.hp = Math.min(d.maxHp, d.hp + this.orbHeal(l) * 2);
    this.removeLoot(l);
    // CqDog.checkHealthGlobes: "pickup" at 70%, seen or not
    this.events.push({ type: 'sfx', name: 'pickup', vol: 0.7 });
  }

  stepRandom(a) {
    let opts = DIRS.map(([dx, dy]) => [a.x + dx, a.y + dy]).filter(([x, y]) => this.canEnter(a, x, y));
    if (!opts.length) return false;
    // (ours) a wandering monster doesn't settle on a chest if it has a choice
    const clear = opts.filter(([x, y]) => !this.loot.some((l) => l.kind === 'chest' && l.x === x && l.y === y));
    if (clear.length) opts = clear;
    const [x, y] = R.pick(opts);
    return this.moveActor(a, x, y);
  }

  stepAway(a, from) {
    let best = null, bd = this.distance(a, from);
    for (const [dx, dy] of DIRS) {
      const x = a.x + dx, y = a.y + dy;
      if (!this.canEnter(a, x, y)) continue;
      const d = Math.hypot(x - from.x, y - from.y);
      if (d > bd) {
        bd = d;
        best = [x, y];
      }
    }
    if (best) return this.moveActor(a, best[0], best[1]);
    return false;
  }

  stepToward(a, goal) {
    if (!goal) return false;
    const path = this.findPath(a, a.x, a.y, goal[0], goal[1], 400);
    if (path && path.length) {
      const [x, y] = path[0];
      const occ = this.actorAt(x, y);
      if (occ) {
        if (this.hostile(a, occ)) return this.attack(a, occ);
        return false;
      }
      return this.moveActor(a, x, y);
    }
    return this.stepRandom(a);
  }

  // A* on the 4-connected grid; other actors count as costly obstacles.
  // The original's A*: a binary heap, Manhattan heuristic, and neighbours
  // tried in one of two orders picked at random, so ties break differently
  // from turn to turn. Doors cost 10, bushes 4, other floor 1. Actors are
  // ignored. Returns the first step [x, y] or null.
  // via: the actor being hunted (the original's pathfindTarget), whose own
  // tile always counts as one step, even a doorway or a burning tile
  monsterStep(sx, sy, tx, ty, via = null) {
    const m = this.map;
    if (!m.inb(sx, sy) || !m.inb(tx, ty)) return null;
    const W = m.w, H = m.h;
    const N = W * H;
    if (!this._astar || this._astar.n !== N) this._astar = { n: N, idx: new Int32Array(N), g: new Int32Array(N), f: new Int32Array(N), parent: new Int32Array(N), search: 0 };
    const A = this._astar;
    A.search++;
    const cost = (x, y) => (via && x === via.x && y === via.y ? 1 : tileCost(x, y));
    // ours: a chest costs as much as a closed door, so monsters go round
    // rather than stand on one, yet are never shut in behind one (the
    // original lets them walk over chests freely)
    const chests = new Set();
    for (const l of this.loot) if (l.kind === 'chest') chests.add(l.y * W + l.x);
    const tileCost = (x, y) => {
      const t = m.get(x, y);
      // CqLevel.updateWalkable: bushes 4, closed doors 10, burning tiles off limits
      if (t === 'doorClosed') return 10;
      if (t === 'fire') return -1;
      if (!m.passable(x, y)) return -1;
      if (chests.has(y * W + x)) return 10;
      return t === 'bush' ? 4 : 1;
    };
    const h = (x, y) => Math.abs(x - tx) + Math.abs(y - ty);
    const open = [];
    const push = (k) => {
      let i = open.push(k) - 1;
      while (i > 0) {
        const p = ((i + 1) >> 1) - 1;
        if (A.f[open[i]] >= A.f[open[p]]) return;
        [open[i], open[p]] = [open[p], open[i]];
        i = p;
      }
    };
    const pop = () => {
      const top = open[0];
      const last = open.pop();
      if (!open.length) return top;
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = ((i + 1) << 1) - 1, r = l + 1;
        if (open.length <= l) return top;
        if (open.length <= r) {
          if (A.f[open[i]] > A.f[open[l]]) [open[i], open[l]] = [open[l], open[i]];
          return top;
        }
        const c = A.f[open[l]] < A.f[open[r]] ? l : r;
        if (A.f[open[i]] <= A.f[open[c]]) return top;
        [open[i], open[c]] = [open[c], open[i]];
        i = c;
      }
    };
    const start = sy * W + sx, goal = ty * W + tx;
    A.idx[start] = A.search;
    A.g[start] = 0;
    A.f[start] = h(sx, sy);
    A.parent[start] = -1;
    push(start);
    const consider = (cur, x, y) => {
      const c = cost(x, y);
      if (c < 0) return;
      const k = y * W + x;
      if (A.idx[k] !== A.search) {
        A.idx[k] = A.search;
        A.parent[k] = cur;
        A.g[k] = A.g[cur] + c;
        A.f[k] = A.g[k] + h(x, y);
        push(k);
      } else if (A.g[cur] + c < A.g[k]) {
        A.parent[k] = cur;
        A.g[k] = A.g[cur] + c;
        A.f[k] = A.g[k] + h(x, y);
      }
    };
    while (open.length) {
      const cur = pop();
      if (cur === goal) {
        let k = cur;
        if (k === start) return null;
        while (A.parent[k] !== start) k = A.parent[k];
        return [k % W, (k / W) | 0];
      }
      const x = cur % W, y = (cur / W) | 0;
      if (Math.random() < 0.5) {
        if (x > 0) consider(cur, x - 1, y);
        if (y > 0) consider(cur, x, y - 1);
        if (x < W - 1) consider(cur, x + 1, y);
        if (y < H - 1) consider(cur, x, y + 1);
      } else {
        if (y < H - 1) consider(cur, x, y + 1);
        if (x < W - 1) consider(cur, x + 1, y);
        if (y > 0) consider(cur, x, y - 1);
        if (x > 0) consider(cur, x - 1, y);
      }
    }
    return null;
  }

  findPath(a, sx, sy, tx, ty, limit = 2000, opts = {}) {
    const m = this.map;
    if (!m.inb(tx, ty)) return null;
    const W = m.w;
    const start = sy * W + sx, goal = ty * W + tx;
    const g = new Map([[start, 0]]);
    const came = new Map();
    const open = [[Math.abs(tx - sx) + Math.abs(ty - sy), start]];
    let n = 0;
    while (open.length && n++ < limit) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, cur] = open.splice(bi, 1)[0];
      if (cur === goal) break;
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (!m.inb(nx, ny)) continue;
        const nk = ny * W + nx;
        if (nk !== goal && !m.passable(nx, ny)) continue;
        if (opts.known && !m.seen[nk]) continue;
        let cost = 1;
        const occ = nk !== goal && this.actorAt(nx, ny);
        if (occ && occ !== a) cost += opts.avoidActors ? 50 : 6;
        // (ours) only the hero breaks chests: anyone else goes round one if it can
        if (nk !== goal && !(a && a.isPlayer) && this.loot.some((l) => l.kind === 'chest' && l.x === nx && l.y === ny)) cost += 9;
        const ng = g.get(cur) + cost;
        if (!g.has(nk) || ng < g.get(nk)) {
          g.set(nk, ng);
          came.set(nk, cur);
          open.push([ng + Math.abs(tx - nx) + Math.abs(ty - ny), nk]);
        }
      }
    }
    if (!came.has(goal)) return null;
    const path = [];
    let c = goal;
    while (c !== start) {
      path.push([c % W, (c / W) | 0]);
      c = came.get(c);
    }
    return path.reverse();
  }

  // ---------- spells ----------
  spellReady(s) {
    return s && s.points >= s.required;
  }

  // Monsters try their charged spells 40% of the time.
  tryCastSpells(m, target) {
    if (m.has('daze') || m.has('taunt')) return false;
    if (R.next() >= 0.4) return false;
    const poly = m.has('polymorph');
    for (const s of m.spells) {
      if (!this.spellReady(s)) continue;
      if (poly && !(s.holy || s.unholy)) continue;
      if (this.tryCastSpell(m, target, s)) return true;
    }
    if (poly && m.polySpells) for (const s of m.polySpells) {
      if (!this.spellReady(s) || s.holy || s.unholy) continue;
      if (this.tryCastSpell(m, target, s)) return true;
    }
    return false;
  }

  // A monster casting: victim for targeted spells, a point for tile spells.
  cast(m, s, x, y) {
    const S = this.srcFromSpell(s, m);
    if (S.targetsOther || S.targetsAdjacent || S.targetsArea) {
      const v = this.actorAt(x, y);
      if (v) return this.activate(m, S, v);
      if (S.targetsEmptyTile) return this.activate(m, S, null, [x, y]);
      return false;
    }
    if (S.targetsEmptyTile) return this.activate(m, S, null, [x, y]);
    return this.activate(m, S);
  }

  // CqActor.calculateDispelEV: what dispelling a's magic is worth to the caster
  dispelValue(caster, a) {
    if (!a.alive || !a.timers) return 0;
    const W = { invisible: 5, sleep: -10, charm: 10, fear: -10, paralysis: -10, blind: -10, polymorph: -10, daze: -5, taunt: -5, magicMirror: 10 };
    let v = 0;
    for (const t of a.timers) {
      if (!t.magical) continue;
      for (const [k, b] of Object.entries(t.buffs)) v += k in W ? W[k] : b;
    }
    return this.factionOf(a) === this.factionOf(caster) ? -v : v;
  }

  // CqActor.assessThreat: how dangerous `foe` is to `me`, as a share of my health
  assessThreat(me, foe) {
    if (foe.has('sleep') || me.has('invincible')) return 0.01;
    if (me.isPlayer && me.has('invisible')) return 0.01;
    const fHp = foe.hp + foe.buff('life'), fAtk = foe.stat('attack'), fDef = foe.stat('defense');
    const fSpd = effectiveSpeed(foe.stat('speed'));
    const mHp = me.hp + me.buff('life'), mAtk = me.stat('attack'), mDef = me.stat('defense');
    const mSpd = effectiveSpeed(me.stat('speed'));
    const fDps = fSpd * 0.5 * (foe.damageMin + foe.damageMax) * (0.01 * hitChance(fAtk, mDef) + 0.005 * critChance(fAtk, mDef));
    const mDps = mSpd * 0.5 * (me.damageMin + me.damageMax) * (0.01 * hitChance(mAtk, fDef) + 0.005 * critChance(mAtk, fDef));
    let r = Math.max(1.5 * foe.damageMax, fDps * (fHp / mDps)) / mHp;
    if (foe.has('magicMirror')) r *= 2;
    return foe.isPlayer ? r * 3 : r;
  }

  tryCastSpell(m, target, s) {
    if (s.id === 'HEAL' && m.hp > 0.5 * m.maxHp) return false;
    // Act 4 (beta): your Shadow doesn't vanish again while it's already unseen
    if (m.trait === 'shadow' && (s.id === 'SHADOW_WALK' || s.id === 'SHADOW_MASTERY') && m.has('invisible')) return false;
    const scared = m.has('fear') || m.has('paralysis');
    const blind = m.has('blind');
    const t = s.target;
    const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (s.id === 'DISPEL') {
      let best = null, bv = 0;
      if (manhattan(m, target) <= s.row.Range) {
        best = target;
        bv = this.dispelValue(m, target);
      }
      // the target, then every visible monster (the caster too, for its own curses)
      for (const o of this.mobs) {
        if (!o.alive || !this.visible(o.x, o.y) || manhattan(m, o) > s.row.Range || !this.sightLine(m, o.x, o.y)) continue;
        const v = this.dispelValue(m, o);
        if (v > bv) {
          best = o;
          bv = v;
        }
      }
      if (bv <= 0) return false;
      this.cast(m, s, best.x, best.y);
      return true;
    }
    // a monster saves its pact for a real threat
    if (s.id === 'ELEMENTAL_PACT' && this.assessThreat(m, target) < 0.7) return false;
    const targetsOther = t === 1 || t === 3 || t === 5;
    if (targetsOther && (scared || blind)) return false;
    if (t === 5) {
      let best = null, bd = 1000;
      // the player and the dog count only for a visible ally caster
      const pool = m.faction === 'player' && this.visible(m.x, m.y) ? this.allActors() : this.mobs;
      for (const o of pool) {
        if (!o.alive || this.factionOf(o) !== this.factionOf(m) || !this.visible(o.x, o.y) || !this.sightLine(m, o.x, o.y)) continue;
        if (s.id === 'HEAL_ALLY' && o.hp > 0.5 * o.maxHp) continue;
        const d = manhattan(target, o);
        if (!best || d < bd) {
          best = o;
          bd = d;
        }
      }
      if (!best) return false;
      this.cast(m, s, best.x, best.y);
    } else if (targetsOther) {
      if (target !== this.player && !this.sightLine(m, target.x, target.y)) return false;
      if (manhattan(m, target) > s.row.Range) return false;
      this.cast(m, s, target.x, target.y);
    } else if (t === 2) {
      // any free tile in sight within a square around the caster
      const spot = this.randomUnblockedTile(m.x, m.y, Math.min(s.row.Range, 6), true);
      if (!spot) return false;
      const [x, y] = spot;
      if (target && m.behaviour === 'Normal' && Math.hypot(x - target.x, y - target.y) > 0.5 * this.distance(m, target) + 1.1) return false;
      if (!this.sightLine(m, x, y)) return false;
      this.cast(m, s, x, y);
    } else if (t === 4) {
      if (manhattan(m, target) !== 1) return false;
      this.cast(m, s, target.x, target.y);
    } else this.cast(m, s, m.x, m.y);
    if (target && target.x !== m.x) m.facing = Math.sign(target.x - m.x);
    return true;
  }

  // Player-facing: what a spell would need as a target.
  spellTargetKind(s) {
    const S = this.srcFromSpell(s, this.player);
    const k = this.srcTargetKind(S);
    return k === 'pick' ? (S.targetsEmptyTile && !S.targetsOther ? 'tile' : 'enemy') : k;
  }

  validTarget(caster, s, x, y) {
    const S = s.row && s.required !== undefined && !s.count ? this.srcFromSpell(s, caster) : s;
    if (this.srcTargetKind(S) === 'self') return true;
    return !!this.resolvePlayerTarget(S, x, y, false);
  }


  playerCast(slot, x, y) {
    const p = this.player;
    const s = p.spells[slot];
    if (!this.spellReady(s)) return false;
    if (p.classId === 'CLERIC' && s.unholy && p.totalHp <= 2) {
      this.msg(this.db.str('NOTIFY_CAST_CLERIC', "I don't have enough health to cast this."));
      return false;
    }
    if (s.id === 'SHADOW_WALK' && !this.canShadowWalk(p)) {
      this.msg(this.db.str('NOTIFY_CAST_SEEN', "I can't do this when I'm already seen."));
      return false;
    }
    const S = this.srcFromSpell(s, p);
    const ok = this.playerActivate(S, x, y);
    if (ok) this.metaItemUsed(S, true, s.locked);
    return ok;
  }

  playerActivate(S, x, y) {
    const p = this.player;
    // the Pugilist's Tome of Throwing: no time to read, so it's thrown
    if (S.id === 'TOME_THROW') {
      this.msg(this.db.str('TOME_PUGILIST', "I don't have time to read!"));
      const k = R.int(0, 3);
      this.float(p, this.db.str(['TOME_PUGILIST_THROW', 'TOME_PUGILIST_THROW2', 'TOME_PUGILIST_THROW3', 'TOME_PUGILIST_THROW4'][k], 'Catch!'), '#ffffff');
    }
    if (S.effect === 'enchant_weapon' && !(p.equip && p.equip.WEAPON)) {
      this.msg(this.db.str('NOTIFY_STONE_NOWEAPON', "I don't have a weapon to improve."));
      return false;
    }
    if (S.effect === 'enchant_armour' && !(p.equip && p.equip.ARMOR)) {
      this.msg(this.db.str('NOTIFY_PATCH_NOARMOUR', 'I have no item to improve.'));
      return false;
    }
    // the Alchemist's Combine opens its screen; the skill is spent on confirming
    if (S.effect === 'combine_item') {
      this.events.push({ type: 'sfx', name: 'menuitemmouseover' });
      this.prompt = { type: 'combine' };
      return false;
    }
    const kind = this.srcTargetKind(S);
    if (kind === 'self') return this.activate(p, S);
    if (x == null) return false;
    const t = this.resolvePlayerTarget(S, x, y);
    if (!t) return false;
    return this.activate(p, S, t.victim || null, t.point || null);
  }

  // Shadow walk needs no enemy to be watching you.
  canShadowWalk(p) {
    if (p.has('invisible')) return true;
    for (const m of this.mobs) {
      if (!m.alive || m.faction !== 'monster') continue;
      if (m.aware >= 1 && !m.has('blind') && !m.has('sleep') && m.behaviour !== 'Tentacle' && this.visible(m.x, m.y)) return false;
    }
    return true;
  }








  // ---------- consumables ----------
  playerUse(slot, x, y) {
    const p = this.player;
    const it = p.belt[slot];
    if (!it || it.row.Target === 7) return false;
    const S = this.srcFromItem(it);
    const ok = this.playerActivate(S, x, y);
    if (!ok) return false;
    this.metaItemUsed({ id: it.id, legendary: it.legendary, kind: 'potion' }, false, false);
    // a blood sample from a boss, toward the Alchemist
    if (S.effect === 'samplevial') this.recordVial(it);
    it.count--;
    if (it.count <= 0 && p.belt[slot] === it) p.belt[slot] = null;
    return true;
  }



  // ---------- talents ----------
  // As the original's found-consumable dialog: use a potion or scroll
  // straight off the floor without taking it into the belt.
  playerUseLoot(loot, x, y) {
    const p = this.player;
    if (!loot || !this.loot.includes(loot) || loot.x !== p.x || loot.y !== p.y) return false;
    const it = loot.item;
    if (!it || it.kind !== 'potion' || it.row.Target === 7) return false;
    if (!this.playerActivate(this.srcFromItem(it), x, y)) return false;
    if ((it.count || 1) > 1) it.count--;
    else this.removeLoot(loot);
    return true;
  }

  // ---------- the Alchemist's Combine (CqAlchemistCombineDialog) ----------
  // Whether a belt item may go into a combine slot; `other` is the slot
  // already filled (the same stack needs two of it).
  combineEligible(it, other) {
    if (!it || it.kind !== 'potion') return false;
    if (it === other && (it.count || 1) <= 1) return false;
    return (it.row.CraftClass || 0) !== 3;
  }

  // What two items would make: tier, class, and the chance of success.
  combineOutcome(a, b) {
    const ta = a.row.CraftTier || 0, tb = b.row.CraftTier || 0;
    const tier = Math.floor(Math.min(5, 1.5 + 0.25 * (ta + tb) + 0.5 * Math.max(ta, tb)));
    const cls = Math.round(Math.max((a.row.CraftClass || 0) % 4, (b.row.CraftClass || 0) % 4));
    const need = Math.round(-11 + 12 * tier - 3 * (ta + tb) - 2 * Math.max(ta, tb));
    const d = Math.round(Math.max(-8, Math.min(this.player.stat('intelligence') - need, 7)));
    const TABLE = [5, 8, 12, 17, 23, 29, 35, 42, 50, 59, 67, 75, 82, 88, 92, 95];
    let pct = TABLE[d + 8];
    if (a.id === b.id) pct = Math.round(Math.max(0, pct - 10));
    else if ((a.row.CraftClass || 0) === (b.row.CraftClass || 0)) pct += 3;
    pct += this.player.buff('combine_chance');
    return { tier, cls, pct };
  }

  // Mixes belt slots a and b. A success makes a random item of that tier and
  // class (other than the two used), using both; a failure makes junk and
  // uses up the lesser one. Over 100% can make two.
  combineItems(sa, sb) {
    const p = this.player;
    const A = p.belt[sa], B = p.belt[sb];
    if (!A || !B || !this.combineEligible(A, null) || !this.combineEligible(B, sa === sb ? A : null)) return false;
    const spell = p.spells.find((s) => s && s.row.Effect === 'combine_item');
    const { tier, cls, pct } = this.combineOutcome(A, B);
    let made = false;
    let out = 'JUNK_DRY';
    if (100 * R.next() < pct) {
      let n = 0;
      for (const r of this.db.potions) {
        if (r.CraftTier !== tier || r.CraftClass !== cls) continue;
        if (r.ID === A.id || r.ID === B.id) {
          if (n === 0) {
            out = r.ID;
            made = true;
          }
        } else {
          if (R.next() >= n / (n + 1)) {
            out = r.ID;
            made = true;
          }
          n++;
        }
      }
      this.events.push({ type: 'sfx', name: 'spellcast' });
      if (made && out === 'SPELLBOOK') this.ach('ACH_ALCHEMIST_SPELLBOOK');
      // the Combine morale perk pays out once the dialog closes
      if (made) this.givePerkMoraleBonus(p.buff('morale_combine'));
    } else {
      out = cls === 2 ? 'JUNK_WET' : 'JUNK_DRY';
      if ((A.row.CraftTier || 0) === 0 || (B.row.CraftTier || 0) === 0) out = '';
      this.events.push({ type: 'sfx', name: 'spellcastnegative' });
    }
    const use = (slot) => {
      const it = p.belt[slot];
      it.count = (it.count || 1) - 1;
      if (it.count <= 0) p.belt[slot] = null;
    };
    const ta = A.row.CraftTier || 0, tb = B.row.CraftTier || 0;
    if (made) {
      use(sa);
      use(sb);
    } else if (ta < tb || (ta === tb && R.next() < 0.5)) use(sa);
    else use(sb);
    let result = null;
    if (out) {
      const under = () => {
        const l = this.lootAt(p.x, p.y);
        if (!l) return;
        const spot = this.findLootSpot(p.x, p.y);
        if (spot) [l.x, l.y] = spot;
      };
      under();
      if (pct > 100 && 100 + 100 * R.next() < pct) {
        const extra = this.makeItem(out);
        if (extra) this.loot.push({ x: p.x, y: p.y, kind: 'item', item: extra });
        under();
      }
      result = this.makeItem(out);
      if (result) this.loot.push({ x: p.x, y: p.y, kind: 'item', item: result });
    }
    this.combineResult = { made, name: result ? result.name : '', sprite: result ? result.sprite : '' };
    if (spell) this.exhaustSpell(p, spell);
    this.pickupHere(false);
    return true;
  }

  // A talent's ranks: in the tower each twenty floors adds one, up to its cap
  // (CqCharacterTalent.increaseTierCap).
  talentTiers(t) {
    if (t.Tiers === 99) return 99;
    const n = t.Tiers + (this.player.tierBonus || 0);
    return t.TierCap === 99 ? n : Math.min(n, t.TierCap);
  }

  talentList() {
    return (this.db.talents.get(this.player.classId) || []).slice().sort((a, b) => a.Index - b.Index);
  }

  canLearnTalent(t) {
    const p = this.player;
    const have = p.talents[t.Talent] || 0;
    if (p.talentPoints <= 0) return false;
    if (have >= this.talentTiers(t)) return false;
    if (p.level < t.MinLevel) return false;
    const list = this.talentList();
    const byIdx = (i) => list.find((x) => x.Index === i);
    // as the original: a rank in either prerequisite opens the talent
    if (t.Precursor1 !== -1 || t.Precursor2 !== -1) {
      const ok = [t.Precursor1, t.Precursor2].some((pre) => {
        const pt = pre >= 0 ? byIdx(pre) : null;
        return pt && p.talents[pt.Talent] > 0;
      });
      if (!ok) return false;
    }
    if (t.Exclusive >= 0) {
      const ex = byIdx(t.Exclusive);
      if (ex && p.talents[ex.Talent]) return false;
    }
    // a talent that upgrades a skill needs that skill in your spell bar
    if (!have && t.OldSkill && !p.spells.some((s) => s && s.id === t.OldSkill)) return false;
    if ((t.Buff1 === 'consecrate' || t.Buff2 === 'consecrate') && p.buff('unconsecrate') > 0) return false;
    return true;
  }

  // CqPlayer.getWeaponClass, from the weapon's sprite
  weaponClass(w) {
    if (!w) return '';
    const s = w.sprite;
    if (['dagger', 'stiletto', 'athame', 'hunters_barb', 'dash_dagger'].includes(s)) return 'dagger';
    if (['short_sword', 'rune_sword'].includes(s)) return 'short_sword';
    if (['long_sword', 'claymore', 'broad_sword', 'jewelled_sword', 'blood_sword', 'wrathsong'].includes(s)) return 'long_sword';
    if (['staff', 'holy_staff', 'sceptre', 'polystaff', 'shock_staff'].includes(s)) return 'staff';
    if (['axe', 'battle_axe', 'golden_axe', 'gouge_axe'].includes(s)) return 'axe';
    return 'mace';
  }

  // The Consecrate talent remakes your weapon: its other numeric stats go
  // into two the weapon class favours, and it takes a legendary name.
  consecrateWeapon(p, v) {
    const w = p.equip.WEAPON;
    if (!w) return;
    if (v > 0) {
      const [a, b, key] = {
        dagger: ['stealth', 'speed', 'CONSECRATE_DAGGER'],
        short_sword: ['faith', 'speed', 'CONSECRATE_SHORTSWORD'],
        long_sword: ['faith', 'attack', 'CONSECRATE_LONGSWORD'],
        staff: ['faith', 'damage', 'CONSECRATE_STAFF'],
        axe: ['speed', 'damage', 'CONSECRATE_AXE'],
        mace: ['damage', 'attack', 'CONSECRATE_MACE'],
      }[this.weaponClass(w)];
      let n = 1;
      if (!w.mainBuff && !w.magicBuff) n++;
      for (const k of Object.keys(w.buffs).reverse()) {
        if (['speed', 'attack', 'sneakWeapon', 'heavyWeapon', a, b].includes(k)) continue;
        if (STAT_FORMAT[k]) continue; // only numerical stats are melted down
        this.showBuff(p, -w.buffs[k], k);
        n += w.buffs[k];
        delete w.buffs[k];
      }
      const grow = (stat, amt) => {
        if (stat === 'damage') {
          w.dmin += 1;
          w.dmax += amt - 1;
          if (w.dmin >= w.dmax) {
            w.dmin--;
            w.dmax++;
          }
          this.showWeaponDamage(p);
        } else if (amt !== 0) {
          w.buffs[stat] = (w.buffs[stat] || 0) + amt;
          this.showBuff(p, amt, stat);
        }
      };
      grow(a, Math.ceil(n / 2));
      grow(b, Math.floor(n / 2));
      w.buffs.consecrate = (w.buffs.consecrate || 0) + 1;
      w.fixedName = this.db.str(key, '');
    } else {
      w.fixedName = this.db.str('CONSECRATE_RENEWAL', 'Fallen') + ' ' + (w.fixedName != null ? w.fixedName : w.name);
      w.buffs.consecrate = (w.buffs.consecrate || 0) - 1;
      w.legendary = true;
      p.talentBuffs.unconsecrate = (p.talentBuffs.unconsecrate || 0) + 1;
    }
    this.nameItem(w);
  }

  learnTalent(t) {
    if (!this.canLearnTalent(t)) return false;
    const p = this.player;
    p.talents[t.Talent] = (p.talents[t.Talent] || 0) + 1;
    p.talentPoints--;
    this.ach('ACH_MISC_LEVELUP');
    if (t.NewSkill && p.talents[t.Talent] === 1) this.ach('ACH_MISC_TALENTSKILL');
    if (p.classId === 'FIGHTER' && p.talents.T_ENRAGE > 0 && p.talents.T_FRENZY > 0) this.ach('ACH_FIGHTER_TALENTS');
    if (p.classId === 'PUGILIST' && t.Talent === 'T_UNARMED' && p.talents[t.Talent] === this.talentTiers(t)) this.ach('ACH_PUGILIST_UNARMED');
    for (const [b, v] of [[t.Buff1, t.Buff1Val], [t.Buff2, t.Buff2Val]]) if (b) {
      p.talentBuffs[b] = (p.talentBuffs[b] || 0) + v;
      // CqCharacterTalent.applyTalentBuff's side effects
      if (b === 'sneak_damage') this.showWeaponDamage(p);
      if (b === 'consecrate') this.consecrateWeapon(p, v);
      // (applyStatUpgrade) the dog you have now gets the extra health at once
      if (b === 'dogLife' && this.dog) this.dog.lifeBuff = p.talentBuffs.dogLife;
    }
    // CqCharacterTalent: the skill comes with the first rank only
    if (t.NewSkill && p.talents[t.Talent] === 1) {
      const sp = this.makeSpell(t.NewSkill);
      if (sp && t.OldSkill) {
        // an upgrade takes the old skill's place, keeping its charge and
        // whether it was locked (canLearnTalent already asks that you carry it)
        const k = p.spells.findIndex((s) => s && s.id === t.OldSkill);
        if (k >= 0) {
          sp.points = p.spells[k].points;
          sp.locked = p.spells[k].locked;
          p.spells[k] = sp;
          this.metaSpellsEquipped();
          if (p.buff('classicist') > 0) this.refreshMana(p);
        }
      } else if (sp) {
        // a new skill lands at your feet fully charged, what lay there
        // sliding aside, and the found spell dialog asks which slot it takes
        // (or leave it there); nothing is replaced unasked
        sp.points = sp.required;
        const here = this.lootAt(p.x, p.y);
        if (here) {
          const spot = this.mobDropSpot(p.x, p.y);
          if (spot) {
            [here.x, here.y] = spot;
            this.events.push({ type: 'lootFly', l: here, from: [p.x, p.y], dur: 0.4 });
          }
        }
        const item = { kind: 'spell', id: sp.id, name: sp.name, sprite: sp.sprite, spell: sp };
        const loot = { x: p.x, y: p.y, kind: 'item', item, dropped: true };
        this.loot.push(loot);
        this.prompt = { type: 'item', item, loot, back: 'talents' };
      }
    }
    return true;
  }

  // ---------- save ----------
  snapshot() {
    const p = this.player;
    return {
      v: 1,
      chapter: this.chapter,
      levelIndex: this.levelIndex,
      difficulty: this.difficulty,
      runSeed: this.runSeed,
      turns: this.turns,
      kills: this.kills,
      killsAtAreaStart: this.killsAtAreaStart,
      shopChance: this.shopChance,
      lootState: { legendariesDropped: this.legendariesDropped, legendaryMask: this.legendaryMask, spellPool: this.spellPool, recentItems: this.recentItems },
      player: {
        classId: p.classId, female: p.female, skin: p.skin, hp: p.hp, level: p.level, xp: p.xp, gold: p.gold,
        talentPoints: p.talentPoints, talents: p.talents, talentBuffs: p.talentBuffs, intrinsic: p.intrinsic, perks: p.perks,
        equip: p.equip, belt: p.belt,
        spells: p.spells.map((s) => (s ? { id: s.id, points: s.points, locked: s.locked } : null)),
      },
      dog: this.dog ? { hp: this.dog.hp, alive: this.dog.alive } : null,
    };
  }

  saveCheckpoint() {
    this.events.push({ type: 'save', data: this.snapshot() });
  }

  restore(snap) {
    this.newRunFromSnapshot(snap);
  }

  newRunFromSnapshot(s) {
    this.diff = DIFFICULTY[s.difficulty] || DIFFICULTY[1];
    this.difficulty = s.difficulty;
    this.chapter = s.chapter;
    this.runSeed = s.runSeed;
    this.turns = s.turns || 0;
    this.kills = s.kills || 0;
    this.killsAtAreaStart = s.killsAtAreaStart || 0;
    this.shopChance = s.shopChance || 0;
    this.resetLootState();
    if (s.lootState) Object.assign(this, s.lootState);
    const db = this.db;
    const sp = s.player;
    const cls = db.classes.find((c) => c.ID === sp.classId) || db.classes[0];
    const p = new Actor('player');
    const rows = db.classStats.get(cls.ID) || [];
    const st = rows.find((r) => r.Difficulty === s.difficulty) || rows[0];
    Object.assign(p, {
      classId: cls.ID, classRow: cls, sprite: cls.Sprite, female: sp.female, skin: sp.skin, faction: 'player', name: db.str(cls.ID, cls.ID),
      attack: st.Attack, defense: st.Defense, spellResist: st.SpellResist, speed: st.Speed, stealth: st.Stealth,
      intelligence: st.Intelligence, faith: st.Faith, maxHp: st.HP, damageMin: st.DamageMin, damageMax: st.DamageMax,
      level: sp.level, xp: sp.xp, gold: sp.gold, talentPoints: sp.talentPoints, talents: sp.talents || {}, talentBuffs: sp.talentBuffs || {},
      intrinsic: sp.intrinsic || {}, equip: sp.equip || {}, belt: sp.belt || new Array(BELT_SLOTS).fill(null), hp: sp.hp,
    });
    // a hero who became the carapace keeps its look (the original saves
    // metadata_carapace for this)
    if ((p.talentBuffs.carapace || 0) > 0) {
      p.sprite = 'carapace';
      p.skin = 0;
    }
    for (const b of p.belt) if (b && !b.row) b.row = db.potionsById.get(b.id);
    p.spells = sp.spells.map((x) => {
      if (!x) return null;
      const spl = this.makeSpell(x.id);
      if (spl) {
        spl.points = x.points;
        spl.locked = x.locked;
      }
      return spl;
    });
    while (p.spells.length < SPELL_SLOTS) p.spells.push(null);
    this.player = p;
    this.dog = null;
    this.enterLevel(s.levelIndex);
  }
}

installLoot(Game);
installSpells(Game);
installMerchant(Game);
installPopulate(Game);
installBosses(Game);
installTower(Game);
installEffects(Game);
installNotices(Game);
installScore(Game);
installRespawn(Game);
installMetaHooks(Game);
installAct4(Game);
installAct5(Game);
installSave(Game, { Actor, LevelMap, Rng }, TILESETS);
Game.prototype.diffTable = DIFFICULTY;
// after loading a save, new actors must not reuse saved ids
export function bumpActorIds(n) {
  if (n >= nextId) nextId = n + 1;
}
