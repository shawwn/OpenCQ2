// Game state, turn loop, combat, AI, spells and items.
import { generateLevel, openDoorGfx } from './mapgen.js';
import { R, Rng } from './rng.js';
import {
  hitChance, critChance, resistChance, effectiveSpeed, biasedRange, xpForNext, xpForLevel,
  statFactor, DIFFICULTY, EQUIP_SLOTS, SPELL_SLOTS, BELT_SLOTS,
} from './rules.js';
import { computeFov } from './fov.js';
import { installLoot } from './loot.js';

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
    let v = this.intrinsic[stat] || 0;
    let scale = 1;
    if (this.kind === 'player' && stat !== 'metabolic') scale += this.buff('metabolic');
    for (const t of this.timers) if (t.buffs[stat]) v += scale * t.buffs[stat];
    if (this.equip) for (const s of EQUIP_SLOTS) {
      const it = this.equip[s];
      if (it && it.buffs[stat]) v += it.buffs[stat];
    }
    if (this.talentBuffs && this.talentBuffs[stat]) v += this.talentBuffs[stat];
    // standing in bushes: harder to see, easier to hit
    const w = Actor.world;
    if (w && w.map && (stat === 'defense' || stat === 'stealth') && w.map.get(this.x, this.y) === 'bush') v += stat === 'defense' ? -2 : 2;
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
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY[1];
    this.difficulty = difficulty;
    this.chapter = chapter;
    this.levelIndex = 0;
    this.runSeed = seed ?? ((Math.random() * 2 ** 31) >>> 0);
    this.resetLootState();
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
    p.gold = 0;
    p.talentPoints = 0;
    p.talents = {};
    p.talentBuffs = {};
    p.equip = {};
    p.spells = new Array(SPELL_SLOTS).fill(null);
    p.belt = new Array(BELT_SLOTS).fill(null);
    // perks: x removes a starting item, + adds and equips, plain adds
    let startItems = cls.items.slice();
    const perkRows = perks.map((id) => db.perks.find((r) => r.ID === id)).filter(Boolean);
    for (const pk of perkRows) {
      for (const raw of [pk.Item1, pk.Item2, pk.Item3].filter(Boolean)) {
        if (raw.startsWith('x')) {
          const id = raw.slice(1);
          startItems = startItems.filter((s) => s.replace(/^!/, '') !== id && !(id === 'FANCY_HAT' && s.startsWith('FANCY_HAT')));
        } else {
          const id = raw.replace(/^\+/, '');
          const isSpell = db.spellsById.has(id) && !db.potionsById.has(id);
          startItems.push(isSpell ? '!' + id : id);
        }
      }
      for (const [b, v] of [[pk.Buff1, pk.Buff1Val], [pk.Buff2, pk.Buff2Val], [pk.Buff3, pk.Buff3Val]]) if (b) p.intrinsic[b] = (p.intrinsic[b] || 0) + v;
    }
    p.perks = perkRows.map((r) => r.ID);
    for (let raw of startItems) {
      const innate = raw.startsWith('!');
      const id = raw.replace(/^!/, '');
      let item = this.makeItem(id === 'FANCY_HAT' ? (female ? 'FANCY_HAT_F' : 'FANCY_HAT_M') : id, 1);
      if (!item) continue;
      if (item.kind === 'spell') {
        item.spell.locked = innate;
        this.learnSpell(p, item.spell);
      } else if (item.kind === 'equip') p.equip[item.slot] = item;
      else this.addToBelt(p, item);
    }
    // a fresh hero starts with every spell ready
    for (const s of p.spells) if (s) s.points = s.required;
    this.player = p;
    this.dog = this.hasPet(p) ? this.makeDog() : null;
    this.enterLevel(0);
  }

  // Only classes that can command a pet (the Ranger) travel with the dog.
  hasPet(p) {
    return p.spells.some((s) => s && (s.id === 'ORDER_PET' || s.row.Effect === 'order_pet'));
  }

  makeDog() {
    const d = new Actor('dog');
    d.name = 'Dog';
    d.sprite = 'dog';
    d.faction = 'player';
    d.level = 0;
    this.setDogLevel(d, this.player.level);
    d.hp = d.maxHp;
    return d;
  }

  setDogLevel(d, lvl) {
    const rows = this.db.dogStats.filter((r) => r.Difficulty === this.difficulty);
    if (!rows.length) return;
    const max = rows[rows.length - 1];
    const r = rows.find((x) => x.Level === lvl) || max;
    const over = Math.max(0, lvl - max.Level);
    const oldMax = d.maxHp || 0;
    d.attack = r.Attack + Math.floor(over * 0.5);
    d.defense = r.Defense + over;
    d.speed = r.Speed + Math.floor(over * 0.5);
    d.intelligence = r.Intelligence;
    d.faith = r.Faith;
    d.maxHp = r.HP + over * 2;
    d.damageMin = r.DamageMin + Math.floor(over * 0.5);
    d.damageMax = r.DamageMax + Math.floor(over * 0.5);
    if (d.alive) d.hp = Math.min(d.maxHp, d.hp + Math.max(0, d.maxHp - oldMax));
    d.level = lvl;
  }

  get plotRows() {
    return this.db.levelsOf(this.chapter);
  }

  // ---------- levels ----------
  enterLevel(index) {
    const rows = this.plotRows;
    this.levelIndex = index;
    const row = rows[index];
    this.plotRow = row;
    const isLast = index === rows.length - 1;
    const seed = (this.runSeed + index * 7919 + this.chapter * 104729) >>> 0;
    const map = generateLevel(row, seed, { noExit: isLast });
    this.map = map;
    this.mobs = [];
    this.loot = [];
    this.vision = Math.max(4.5, 8.2 * (row.Vision || 65) / 100);
    const p = this.player;
    p.x = map.start[0];
    p.y = map.start[1];
    p.ap = AP_TURN;
    p.timers = p.timers.filter((t) => t.permanent);
    for (const s of p.spells) if (s) s.points = Math.max(s.points, 0);
    const lrng = new Rng(seed ^ 0x5bd1e995);
    this.lrng = lrng;
    if (this.dog) {
      if (!this.dog.alive) {
        this.dog.alive = true;
        this.dog.hp = this.dog.maxHp;
        this.dog.timers = [];
      }
      this.placeNear(this.dog, p.x, p.y);
    }
    this.populate(row, lrng, isLast);
    this.updateFov();
    this.events.push({ type: 'newLevel', title: this.db.str(row.Intro, ''), intro: row.Intro });
    this.msg(this.levelTitle());
    this.saveCheckpoint();
  }

  levelTitle() {
    const t = this.plotRow.Intro ? this.db.str(this.plotRow.Intro, '') : '';
    return `${this.db.str('ACT' + this.chapter, 'Act ' + this.chapter)}, level ${this.levelIndex + 1}${t ? ': ' + t : ''}`;
  }

  placeNear(a, x, y) {
    for (let r = 1; r < 8; r++) {
      const opts = [];
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (this.map.passable(nx, ny) && !this.actorAt(nx, ny) && this.map.get(nx, ny) !== 'stairs') opts.push([nx, ny]);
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
    let guard = 0;
    while (count > 0 && packs.length && guard++ < 200) {
      const pp = rng.weighted(packs, (x) => x.Weight);
      if (!pp) break;
      count -= this.spawnPack(pp.PackID, rng, minDist);
    }
    // monsters that will drop loot: exactly LootCount minus ChestCount of them
    let lootCount = Math.max(0, (row.LootCount || 0) - (row.ChestCount || 0));
    const pool = this.mobs.filter((m) => m.faction === 'monster' && !m.isMerchant);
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
        mer.faction = 'neutral';
        mer.isMerchant = true;
        mer.stock = this.makeStock();
      }
    }
  }

  spawnBoss(row, rng) {
    const m = this.map;
    let pos = m.bossRoom ? [m.bossRoom.x + (m.bossRoom.w >> 1), m.bossRoom.y + (m.bossRoom.h >> 1)] : this.freeCellFar(rng, 20);
    if (!m.passable(pos[0], pos[1])) pos = this.freeCellFar(rng, 20);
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

  spawnMob(mobId, x, y, rng, near = false) {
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
    m.speed = r.Speed - 1; // the mobile build ran monsters one point slower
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
      if (sp) m.spells.push(sp);
    }
    if (m.behaviour === 'Trap' || m.behaviour === 'Tentacle') {
      m.aware = m.maxAware;
      m.neverSeen = false;
    }
    if (r.Sprite === 'dragon_boss' && !m.spells.some((s) => s.id === 'FIREBREATH')) {
      const fb = this.makeSpell('FIREBREATH');
      if (fb) m.spells.unshift(fb);
    }
    m.x = x;
    m.y = y;
    if (near || this.actorAt(x, y) || !this.map.passable(x, y)) {
      if (!this.placeNear(m, x, y)) return null;
    }
    m.startX = m.x;
    m.startY = m.y;
    m.lastSawTimer = 0;
    m.inSightTimer = 0;
    this.mobs.push(m);
    return m;
  }

  // ---------- items ----------
  makeSpell(id) {
    const row = this.db.spellsById.get(id);
    if (!row) return null;
    return {
      id,
      row,
      name: this.db.str(id, id),
      sprite: row.Sprite,
      required: Math.max(1, row.StatPoints),
      points: 0,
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
    const max = item.stackMax || 2;
    for (const s of p.belt) if (s && s.id === item.id && s.count < (s.stackMax || max)) {
      s.count += item.count || 1;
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
    spell.points = 0;
    p.spells[slot] = spell;
    return true;
  }

  // ---------- queries ----------
  actorAt(x, y) {
    const p = this.player;
    if (p && p.alive && p.x === x && p.y === y) return p;
    if (this.dog && this.dog.alive && this.dog.x === x && this.dog.y === y) return this.dog;
    for (const m of this.mobs) if (m.alive && m.x === x && m.y === y) return m;
    return null;
  }
  lootAt(x, y) {
    return this.loot.find((l) => l.x === x && l.y === y);
  }
  allActors() {
    const out = [this.player];
    if (this.dog && this.dog.alive) out.push(this.dog);
    for (const m of this.mobs) if (m.alive) out.push(m);
    return out;
  }
  hostile(a, b) {
    if (!a || !b || a === b) return false;
    const fa = this.factionOf(a), fb = this.factionOf(b);
    if (fa === 'neutral' || fb === 'neutral') return false;
    return fa !== fb;
  }
  factionOf(a) {
    if (a.has && a.has('charm')) return a.faction === 'monster' ? 'player' : 'monster';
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

  updateFov() {
    const m = this.map;
    m.vis.fill(0);
    const p = this.player;
    let radius = this.vision + 0.1 * p.buff('vision_boost');
    if (p.has('blind')) radius = 1.5;
    const roofs = [];
    computeFov(m, p.x, p.y, radius, (x, y) => {
      const k = m.i(x, y);
      m.vis[k] = 1;
      m.seen[k] = 1;
      if (m.type[k] === 'building') roofs.push(k);
    });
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
  }

  // ---------- messaging ----------
  msg(text) {
    this.log.push(text);
    if (this.log.length > 60) this.log.shift();
    this.events.push({ type: 'msg', text });
  }
  float(a, text, color = '#fff') {
    if (a.isPlayer || this.visible(a.x, a.y)) this.events.push({ type: 'text', x: a.x, y: a.y, text, color });
  }

  // ---------- player commands ----------
  // Returns true if the command used up the player's turn.
  playerAct(cmd) {
    if (this.state !== 'ready' || this.prompt) return false;
    const p = this.player;
    let used = false;
    if (cmd.type === 'move') used = this.playerMove(cmd.dx, cmd.dy);
    else if (cmd.type === 'wait') {
      used = true;
      this.pickupHere(true);
    } else if (cmd.type === 'cast') used = this.playerCast(cmd.slot, cmd.x, cmd.y);
    else if (cmd.type === 'use') used = this.playerUse(cmd.slot, cmd.x, cmd.y);
    else if (cmd.type === 'descend') used = this.tryDescend();
    if (used) this.endPlayerTurn();
    return used;
  }

  playerMove(dx, dy) {
    const p = this.player;
    const nx = p.x + dx, ny = p.y + dy;
    if (dx) p.facing = dx;
    const a = this.actorAt(nx, ny);
    if (a) {
      if (a.isMerchant) {
        this.prompt = { type: 'shop', merchant: a };
        return false;
      }
      if (this.hostile(p, a)) {
        if (!this.canAttack(p, a)) return false;
        this.attack(p, a);
        return true;
      }
      // swap with allies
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
      this.openDoor(nx, ny);
      return true;
    }
    // bumping a chest breaks it open where it stands
    const chest = this.lootAt(nx, ny);
    if (chest && chest.kind === 'chest') {
      this.bustChest(chest);
      return true;
    }
    if (!this.map.passable(nx, ny)) return false;
    p.x = nx;
    p.y = ny;
    this.events.push({ type: 'step' });
    this.afterPlayerStep();
    return true;
  }

  openDoor(x, y) {
    const m = this.map;
    if (this.visible(x, y)) this.events.push({ type: 'sfx', name: 'dooropen' });
    m.set(x, y, 'doorOpen');
    const g = openDoorGfx(m, x, y);
    m.gfx[m.i(x, y)] = g;
    if (!g) m.fam[m.i(x, y)] = -1;
  }

  afterPlayerStep() {
    const p = this.player;
    if (p.has('invisible') && p.buff('windrunning') <= 0) {
      /* moving keeps shadow walk */
    }
    this.pickupHere(false);
    if (this.map.get(p.x, p.y) === 'stairs') this.events.push({ type: 'onStairs' });
  }

  tryDescend() {
    const p = this.player;
    if (this.map.get(p.x, p.y) !== 'stairs') return false;
    this.nextLevel();
    return false;
  }

  nextLevel() {
    if (this.levelIndex + 1 >= this.plotRows.length) return;
    this.enterLevel(this.levelIndex + 1);
    this.state = 'ready';
  }

  pickupHere(explicit) {
    const p = this.player;
    const l = this.lootAt(p.x, p.y);
    if (!l) return;
    if (l.kind === 'gold') {
      p.gold += l.amount;
      this.float(p, '+' + l.amount + 'g', '#ffd84a');
      this.events.push({ type: 'sfx', name: 'equipment_coins' });
      this.removeLoot(l);
    } else if (l.kind === 'health') {
      const amt = Math.floor(this.orbHeal(l) * (100 + p.buff('healthRecovery')) / 100);
      this.heal(p, amt);
      this.events.push({ type: 'sfx', name: 'pickup' });
      this.removeLoot(l);
    } else if (l.kind === 'chest') {
      this.bustChest(l);
    } else if (l.kind === 'item') {
      this.offerItem(l.item, l);
    }
  }

  bustChest(l) {
    this.removeLoot(l);
    const drop = this.openChest(l);
    this.events.push({ type: 'chest', x: l.x, y: l.y });
    this.events.push({ type: 'sfx', name: 'chestbusted' });
    if (drop) this.loot.push({ x: l.x, y: l.y, ...drop });
  }

  removeLoot(l) {
    const k = this.loot.indexOf(l);
    if (k >= 0) this.loot.splice(k, 1);
  }

  dropLoot(l, placeNear) {
    if (placeNear) {
      const spot = this.findLootSpot(l.x, l.y);
      if (!spot) return;
      [l.x, l.y] = spot;
    }
    this.loot.push(l);
  }

  findLootSpot(x, y) {
    for (let r = 0; r < 5; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx, ny = y + dy;
          if (this.map.passable(nx, ny) && !this.lootAt(nx, ny) && this.map.get(nx, ny) !== 'stairs') return [nx, ny];
        }
    return null;
  }

  offerItem(item, lootEntry) {
    const p = this.player;
    if (item.kind === 'potion') {
      if (this.addToBelt(p, item)) {
        this.float(p, item.name, '#9be7ff');
        this.events.push({ type: 'sfx', name: 'potionequipped' });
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
      this.events.push({ type: 'sfx', name: 'spellequipped' });
      if (lootEntry) this.removeLoot(lootEntry);
      return;
    }
    if (item.kind === 'equip' && !p.equip[item.slot]) {
      p.equip[item.slot] = item;
      this.float(p, item.name, '#ffe08a');
      this.events.push({ type: 'sfx', name: 'itemequipped' });
      if (lootEntry) this.removeLoot(lootEntry);
      this.clampHp(p);
      return;
    }
    if (!lootEntry) {
      lootEntry = { x: p.x, y: p.y, kind: 'item', item };
      this.dropLoot(lootEntry, false);
    }
    this.prompt = { type: 'item', item, loot: lootEntry };
  }

  // Resolution of an item prompt from the UI.
  resolveItem(choice, slot) {
    const pr = this.prompt;
    if (!pr || pr.type !== 'item') return;
    const p = this.player;
    const it = pr.item;
    if (choice === 'take') {
      this.events.push({ type: 'sfx', name: it.kind === 'equip' ? 'itemequipped' : it.kind === 'spell' ? 'spellequipped' : 'potionequipped' });
      if (it.kind === 'equip') {
        const old = p.equip[it.slot];
        p.equip[it.slot] = it;
        this.removeLoot(pr.loot);
        if (old) this.dropLoot({ x: p.x, y: p.y, kind: 'item', item: old }, true);
        this.clampHp(p);
      } else if (it.kind === 'spell') {
        if (slot == null || p.spells[slot]?.locked) return;
        const old = p.spells[slot];
        p.spells[slot] = it.spell;
        it.spell.points = 0;
        this.removeLoot(pr.loot);
        if (old) this.dropLoot({ x: p.x, y: p.y, kind: 'item', item: { kind: 'spell', id: old.id, name: old.name, sprite: old.sprite, spell: old } }, true);
      } else if (it.kind === 'potion') {
        if (slot == null) return;
        p.belt[slot] = { ...it, count: it.count || 1 };
        this.removeLoot(pr.loot);
      }
    } else if (choice === 'sell') {
      const g = this.monetaryValue(it);
      p.gold += g;
      this.float(p, '+' + g + 'g', '#ffd84a');
      this.removeLoot(pr.loot);
    }
    this.prompt = null;
  }

  buy(merchant, idx) {
    const p = this.player;
    const it = merchant.stock[idx];
    if (!it || p.gold < it.price) return false;
    p.gold -= it.price;
    merchant.stock.splice(idx, 1);
    this.prompt = null;
    this.offerItem(it, null);
    return true;
  }

  clampHp(a) {
    if (a.hp > a.maxHp + 0) a.hp = Math.min(a.hp, a.maxHp);
  }

  healPct(a, pct) {
    this.heal(a, Math.ceil(pct * a.totalMaxHp));
  }
  heal(a, amt, quiet) {
    const before = a.hp;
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
    p.ap -= AP_TURN;
    this.turns++;
    this.startOfTurn(p);
    this.state = 'running';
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
        if (p.has('sleep') || p.has('paralysis')) {
          p.ap -= AP_TURN;
          this.startOfTurn(p);
          continue;
        }
        this.updateFov();
        this.state = 'ready';
        return;
      }
      const frozen = p.has('freeze_time');
      p.ap += p.speedEff();
      for (const a of this.allActors()) {
        if (a === p) continue;
        if (frozen) continue;
        a.ap += a.speedEff();
        while (a.alive && a.ap >= AP_TURN) {
          a.ap -= AP_TURN;
          this.startOfTurn(a);
          if (!a.alive) break;
          if (a.has('sleep')) continue;
          if (a.kind === 'dog' && a.has('paralysis')) continue;
          if (a.kind === 'dog') this.allyTurn(a);
          else this.mobTurn(a);
          if (!p.alive) break;
        }
      }
      this.mobs = this.mobs.filter((m) => m.alive);
      this.tickLoot();
    }
    this.state = 'ready';
  }

  tickLoot() {
    for (const l of this.loot) {
      if (l.kind !== 'health') continue;
      l.age = (l.age || 0) + 10 * this.diff.orbAge / 6;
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
      if (frozen && !a.isPlayer && !t.buffs.freeze_time) continue;
      if (!t.permanent) t.ticks -= dt;
      if (!t.permanent && t.ticks <= 0) {
        a.timers.splice(k, 1);
        if (t.onEnd) t.onEnd(a);
        if (a.isPlayer && t.name) this.float(a, t.name + ' ends', '#aaa');
      } else this.ongoing(a, t);
      if (!a.alive) return;
    }
    this.chargeSpells(a);
  }

  // Per-turn effects of a running timer: poison, bleeding, burning.
  ongoing(a, t) {
    if (t.buffs.poison && a.has('antivenom')) {
      this.removeStat(a, 'poison');
      return;
    }
    const scale = a.isPlayer ? 1 + a.buff('metabolic') : 1;
    for (const [stat, v0] of Object.entries(t.buffs)) {
      if (!['poison', 'fire', 'bleed', 'vampiric'].includes(stat) || a.has('invincible')) continue;
      let dmg = -v0 * scale;
      let hits = true;
      if (stat === 'poison') hits = R.next() < 0.5;
      else if (stat === 'vampiric') hits = R.next() < 0.17;
      else if (stat === 'bleed') {
        const r = R.next();
        if (r < 0.33) hits = false;
        else if (r > 0.67) dmg *= 2;
      }
      if (hits && dmg > 0) this.damage(t.source || null, a, dmg, { ongoing: true, kind: stat });
      if (!a.alive) return;
    }
  }

  chargeSpells(a) {
    const intF = statFactor(a.stat('intelligence'));
    const faiF = statFactor(a.stat('faith'));
    const classicist = a.isPlayer && a.buff('classicist') > 0;
    for (const s of a.spells) {
      if (!s) continue;
      if (classicist && s.unholy && !s.holy) continue;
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
      s.points = Math.max(0, Math.min(s.required * 2, s.points + pts));
    }
    a.justDidDamage = false;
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
    att.justActed = true;
    if (def.x !== att.x) att.facing = Math.sign(def.x - att.x);
    const p = this.player;
    let forced = !!opts.autoHit;
    const atk = att.stat('attack');
    let dfn = def.stat('defense');
    let sneak = false;
    if (att.has('invisible')) {
      dfn = 0;
      sneak = true;
      this.breakInvisible(att);
    } else if ((att.isPlayer || forced) && def.kind === 'mob' && def.aware <= 0) {
      dfn = 0;
      sneak = true;
    }
    // you cannot strike what you have not noticed, or cannot see
    if (def.has('invisible') || (att.kind === 'mob' && att.aware <= 0 && !forced)) {
      if (forced) this.breakInvisible(def);
      else if (!def.isPlayer) {
        this.breakInvisible(def);
        if (att.isPlayer) this.float(def, 'bump', '#bbb');
        return false;
      } else {
        if (def.timers.some((t) => t.buffs.invisible && t.ticks === t.total)) return false;
        if (att.kind === 'mob') {
          if (100 * R.next() < hitChance(atk + 5, dfn)) {
            this.breakInvisible(def);
            this.float(def, 'bumped', '#bbb');
            this.alert(att, def, false);
          }
          return false;
        }
      }
    }
    if (def.has('sleep') || def.has('paralysis')) forced = true;
    if (att.has('preventBlock') || def.has('preventBlock')) forced = true;
    let missed = true;
    let dmg = 0;
    if ((forced || sneak || 100 * R.next() < hitChance(atk, dfn)) && !def.has('invincible')) {
      let mult = 1 + att.buff('damageMultiplier');
      const sneakDaze = att.buff('sneak_daze');
      if (sneak && !sneakDaze) {
        mult += 0.5;
        if (att.has('sneakWeapon')) mult += 1;
      }
      const critBuff = att.buff('criticalHit');
      let spit = 0;
      if (att.isPlayer) {
        spit = att.buff('spitting_blood');
        if (att.totalHp > 0.5 * att.totalMaxHp) spit = 0;
      }
      const roll = 100 * R.next();
      const cc = critChance(atk, dfn) + critBuff;
      let crit = !!opts.forceCrit || (!sneak && roll < cc);
      if (!crit && !sneak && roll < cc + spit) {
        this.addTimer(def, { name: 'Blinded', ticks: Math.floor(25 + R.next() * 25), buffs: { blind: 1 } });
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
        if (att.isPlayer) {
          const u = (att.talentBuffs.unarmedDamage || 0) + (att.intrinsic.unarmedDamage || 0);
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
      if (opts.bonus) {
        lo += opts.bonus;
        hi += opts.bonus;
      }
      if ((sneak || crit) && att.has('flurry') && def.has('flurry_effect')) mult *= 2;
      if (att.has('sneakWeapon')) mult *= (100 + att.buff('sneak_damage')) / 100;
      if (def.buff('reduceDamage') > 0) mult *= (100 - def.buff('reduceDamage')) / 100;
      if (def.has('frenzyResistFlag')) mult *= (100 - compoundPct(def.buff('frenzyResist'))) / 100;
      dmg = biasedRange(Math.floor(lo * mult), Math.floor(hi * mult), 2, () => R.next());
      if (dmg > 0 && def.isPlayer) {
        if (def.hasDodged) dmg = 0;
        else if (100 * R.next() < def.buff('dodge_reflex')) {
          const sides = att.x === def.x ? [[def.x - 1, def.y], [def.x + 1, def.y]] : [[def.x, def.y - 1], [def.x, def.y + 1]];
          if (R.next() < 0.5) sides.reverse();
          const spot = sides.find(([x, y]) => this.map.passable(x, y) && !this.actorAt(x, y));
          if (spot) {
            [def.x, def.y] = spot;
            def.hasDodged = true;
            dmg = 0;
            this.float(def, 'dodge', '#9cf');
          }
        }
        if (dmg >= def.totalHp && def.buff('charm_protect') > 0) {
          dmg = 0;
          for (const sl of EQUIP_SLOTS) if (def.equip[sl] && def.equip[sl].buffs.charm_protect) {
            this.float(def, def.equip[sl].name + ' shatters!', '#ff9ad5');
            delete def.equip[sl];
          }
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
            def.hp = 1 - def.buff('life');
            total = 1;
          }
        }
        this.events.push({ type: 'hit', a: att, d: def, crit, sneak, dmg });
        this.float(def, (crit ? 'crit ' : '') + dmg, def.isPlayer || def.kind === 'dog' ? '#ff6060' : crit ? '#ffcf3a' : '#fff');
        if (total > 0) {
          this.injure(att, def, dmg, false);
          if (critBuff > 0) att.timers = att.timers.filter((t) => !t.buffs.criticalHit);
          if (sneak && sneakDaze > 0) this.addTimer(def, { name: 'Dazed', ticks: Math.floor((0.35 + 0.65 * R.next()) * sneakDaze), buffs: { daze: 1 } });
          const poly = att.buff('polyStrike'), bleed = att.buff('bleedStrike'), pois = att.buff('poisonStrike');
          if (poly > 0 && R.int(0, 99) < poly && def.kind === 'mob' && !def.isBoss) this.polymorph(def, Math.floor(30 + 40 * R.next()));
          if (bleed > 0 && R.int(0, 99) < bleed) {
            this.removeStat(def, 'bleed');
            this.addTimer(def, { name: 'Bleeding', ticks: Math.floor(6 * (1 / def.speedEff() + (5 + 5 * R.next()))), buffs: { bleed: -1 }, source: att });
          }
          if (pois > 0 && R.int(0, 99) < pois) {
            this.removeStat(def, 'poison');
            this.addTimer(def, { name: 'Poisoned', ticks: Math.floor(6 * (1 / def.speedEff() + (6 + 6 * R.next()))), buffs: { poison: -1 }, source: att });
          }
          if ((sneak || crit) && att.has('flurry')) {
            const ft = def.timers.find((t) => t.buffs.flurry_effect);
            if (ft) ft.ticks = ft.total;
            else this.addTimer(def, { name: 'Flurry', ticks: R.int(65, 85), buffs: { defense: -4, flurry_effect: 1 } });
          }
        } else {
          if (att.isPlayer && att.has('wrathsong')) this.wrathsongKill(att);
          this.kill(att, def);
        }
        const leech = att.buff('lifeLeech');
        if (leech > 0) {
          const amt = ((dmg + def.totalHp) * leech) / 100;
          const whole = Math.floor(amt);
          this.heal(att, whole + (R.next() < amt - whole ? 1 : 0));
        }
        const thorns = def.buff('thorns');
        if (thorns > 0 && !att.has('invincible') && att.alive) {
          this.damage(def, att, biasedRange(Math.floor(0.5 * thorns), Math.ceil(1.5 * thorns), 2, () => R.next()), { kind: 'thorns' });
        }
      }
    }
    // noticing: a monster that attacks or gets attacked becomes aware
    if (att.kind === 'mob' && this.factionOf(def) === 'player' && att.aware <= 0 && !def.has('invisible')) this.alert(att, def, false);
    if (def.kind === 'mob' && def.alive && this.factionOf(att) === 'player' && def.aware <= 0) this.alert(def, att);
    if (missed) {
      this.events.push({ type: dmg === 0 && !def.has('invincible') ? 'miss' : 'block', a: att, d: def });
      this.float(def, 'miss', '#bbb');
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
    } else this.addTimer(p, { name: 'Wrathsong', ticks: 180, buffs: { damage: 1, wrathsong: 1 } });
  }

  // Direct damage from spells, poison, thorns and the like.
  damage(src, a, dmg, opts = {}) {
    if (!a.alive) return false;
    if (a.has('invincible')) return true;
    a.hp -= dmg;
    const color = a.isPlayer || a.kind === 'dog' ? '#ff6060' : opts.crit ? '#ffcf3a' : '#fff';
    this.float(a, (opts.crit ? 'crit ' : '') + dmg, color);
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
    if (src && src.isPlayer) this.breakCharm(a);
    if (!a.alive) return;
    if (!ongoing) {
      this.removeStat(a, 'fear');
      this.removeStat(a, 'paralysis');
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
          if (t.ticks <= AP_TURN / a.speedEff()) a.timers.splice(k, 1);
        } else t.ticks = Math.max(t.ticks, 1);
      }
    }
  }

  breakCharm(a) {
    if (a.has('charm') && !a.has('permanentAlly')) {
      this.removeStat(a, 'charm');
      this.float(a, 'charm broken', '#ff9ad5');
      if (a.kind === 'mob') this.alert(a, this.player);
    }
  }

  kill(src, a) {
    a.alive = false;
    this.events.push({ type: 'death', a });
    if (a.isPlayer) {
      this.msg('You have died.');
      return;
    }
    if (a.kind === 'dog') {
      this.msg('Your dog has fallen! It will rejoin you on the next level.');
      return;
    }
    this.float(a, a.name + ' dies', '#ff9a9a');
    if (a.faction === 'monster' || (src && this.factionOf(src) === 'player')) {
      this.kills++;
      if (a.xpValue) this.gainXp(a.xpValue);
      if (a.behaviour === 'Civilian') this.dropLoot({ x: a.x, y: a.y, kind: 'gold', amount: this.goldDrop() }, true);
      else if (a.dropsLoot) {
        const drop = this.rollRandomLoot({ gold: true, potion: true, bonus: a.isBoss ? 1 : 0 });
        if (drop) this.dropLoot({ x: a.x, y: a.y, ...drop }, true);
      }
      this.dropOrbsOnKill(a);
    }
    if (a.isFinal) {
      this.won = true;
      this.events.push({ type: 'victory', chapter: this.chapter });
    }
  }

  gainXp(amount) {
    const p = this.player;
    const mult = (100 + p.buff('xp')) / 100;
    const xp = this.diff.xp * amount * mult;
    p.xp += xp;
    for (const s of p.spells) {
      if (!s || s.chargeStat !== 'xp') continue;
      let pts = 3200 * amount / Math.max(1, xpForNext(p.level) - xpForLevel(p.level));
      if (s.holy) pts *= Math.pow(1.15, p.stat('faith') - 10);
      else if (s.unholy) pts *= Math.pow(1.15, p.stat('intelligence') - 10);
      s.points = Math.min(s.required, s.points + pts);
    }
    while (p.xp >= xpForNext(p.level)) {
      p.level++;
      p.talentPoints++;
      if (this.dog) this.setDogLevel(this.dog, p.level);
      this.float(p, 'Level up!', '#ffe14a');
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
    if (m.behaviour !== 'Trap' && m.behaviour !== 'Tentacle') m.skipNextTurn = true;
    if (this.visible(m.x, m.y)) this.float(m, '!', '#ff4040');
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

  breakInvisible(a) {
    a.timers = a.timers.filter((t) => !t.buffs.invisible);
  }

  removeStat(a, stat) {
    a.timers = a.timers.filter((t) => !t.buffs[stat]);
  }

  addTimer(a, t) {
    const buffs = { ...(t.buffs || {}) };
    if (buffs.poison && a.has('antivenom')) return null;
    if (buffs.faith_thorns) {
      delete buffs.faith_thorns;
      buffs.thorns = Math.max(0, Math.floor((a.stat('faith') - 7) / 2));
    }
    let ticks = t.ticks;
    if (a.isPlayer && buffs.daze) ticks = Math.floor((ticks * (100 - a.buff('daze_reduce'))) / 100);
    const timer = { name: t.name || '', ticks, total: ticks, buffs, spellId: t.spellId, icon: t.icon, onEnd: t.onEnd, source: t.source, permanent: t.permanent };
    if (t.spellId) a.timers = a.timers.filter((x) => x.spellId !== t.spellId);
    // a negative life buff doesn't reduce current health; keep at least 1 HP
    if (buffs.life) {
      if (buffs.life < 0) a.hp -= buffs.life;
      const life = a.buff('life') + buffs.life;
      if (a.hp <= -life) a.hp = -life + 1;
      else if (a.hp > a.maxHp) a.hp = a.maxHp;
    }
    a.timers.push(timer);
    if (buffs.charm && a.kind === 'mob') a.aware = a.maxAware;
    return timer;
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
    if (a.isMerchant || b.isMerchant) return false;
    return this.factionOf(a) !== this.factionOf(b) || a.has('blind') || a.has('daze');
  }

  closestEnemy(m) {
    const p = this.player;
    let best = null, bd = this.map.w;
    if (m.aware > 0 && this.factionOf(m) !== 'player' && p.alive) {
      best = p;
      bd = this.distance(m, p) - 2;
    }
    const smart = m.intelligence - (m.tier || 0) + (m.isBoss ? 1 : 0) >= 8;
    const others = [];
    if (this.dog && this.dog.alive) others.push(this.dog);
    for (const o of this.mobs) if (o.alive) others.push(o);
    for (const o of others) {
      if (o === m || !this.canAttack(m, o) || o.has('invisible')) continue;
      let d = this.distance(m, o);
      if (smart && o.kind === 'mob' && o.behaviour === 'Ranged') d -= m.intelligence - 6;
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (best === p && !this.canAttack(m, p)) return null;
    return best;
  }

  updateAwareness(m) {
    const p = this.player;
    let stealth = p.stat('stealth') - Math.floor(((m.tier || 0) + 1) / 2);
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
    if (seen) {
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
          if (m.aware > 0 && this.visible(m.x, m.y)) this.events.push({ type: 'sfx', name: 'enemy_alert', vol: 0.6 });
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

  visionMult() {
    return (this.plotRow.Vision || 65) / 100;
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
        const st = p.stat('stealth');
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

  mobTurn(m) {
    if (m.isMerchant) return;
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
      const toPlayer = this.distance(m, p);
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
    if (m.behaviour === 'Civilian' && !m.has('fear')) this.addTimer(m, { name: 'Afraid', ticks: 60, buffs: { fear: 1 } });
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

  actUnaware(m) {
    if (m.behaviour === 'Boss' && m.neverSeen) return;
    if (R.next() < 0.4) return;
    if (m.lastSawTimer > 0) return this.pathToLastSeen(m, false);
    return this.wander(m);
  }

  returnToPlayer(m) {
    const p = this.player;
    const path = this.findPath(m, m.x, m.y, p.x, p.y, 2000);
    if (!path || !path.length) return;
    if (!this.mobStep(m, path[0][0] - m.x, path[0][1] - m.y)) this.wander(m);
  }

  // Random step, drifting back toward where the monster started.
  wander(m) {
    const boss = m.behaviour === 'Boss';
    const base = boss ? 0.4 : 1, slack = boss ? 0 : 1;
    const sx = m.startX ?? m.x, sy = m.startY ?? m.y;
    const can = (x, y) => this.map.passable(x, y) && this.map.get(x, y) !== 'doorClosed';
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
    const path = this.findPath(m, m.x, m.y, goal[0], goal[1], 2000);
    let dx = 0, dy = 0;
    if (path && path.length) {
      dx = path[0][0] - m.x;
      dy = path[0][1] - m.y;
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
    const ai = this.diff.aiLevel;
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

  // A monster moves one tile, or attacks/opens what is in the way.
  mobStep(m, dx, dy) {
    if (!dx && !dy) return false;
    const x = m.x + dx, y = m.y + dy;
    if (!this.map.inb(x, y)) return false;
    const occ = this.actorAt(x, y);
    if (occ && occ !== m) {
      if (this.canAttack(m, occ)) {
        if (dx) m.facing = dx;
        this.attack(m, occ);
        return true;
      }
      return false;
    }
    if (this.map.get(x, y) === 'doorClosed') {
      if (m.aware > 0) {
        this.openDoor(x, y);
        return true;
      }
      return false;
    }
    if (!this.map.passable(x, y)) return false;
    const l = this.lootAt(x, y);
    if (l && l.kind === 'chest') return false;
    if (dx) m.facing = dx;
    m.x = x;
    m.y = y;
    return true;
  }

  // The dog: guards the player, fetches health orbs, fights nearby enemies.
  allyTurn(a) {
    const p = this.player;
    const target = this.nearestEnemy(a, a.kind === 'dog' ? 6 : 8);
    // a hurt dog with nothing biting it goes for a visible health orb
    if (a.kind === 'dog' && a.hp < a.maxHp * 0.7 && !(target && this.distance(a, target) < 1.1)) {
      let orb = null, best = 9;
      for (const l of this.loot) {
        if (l.kind !== 'health' || !this.visible(l.x, l.y)) continue;
        const d = Math.abs(l.x - a.x) + Math.abs(l.y - a.y);
        if (d < best) {
          best = d;
          orb = l;
        }
      }
      if (orb) return this.stepToward(a, [orb.x, orb.y]);
    }
    if (target && !(target.kind === 'mob' && target.aware <= 0 && this.distance(a, target) > 1.5 && a.kind === 'dog' && this.distance(p, target) > 3)) {
      if (this.distance(a, target) < 1.1) return this.attack(a, target);
      if (this.distance(a, p) < 9) return this.stepToward(a, [target.x, target.y]);
    }
    if (this.distance(a, p) > 2.5) return this.stepToward(a, [p.x, p.y]);
    if (R.chance(0.3)) this.stepRandom(a);
  }

  canEnter(a, x, y) {
    if (!this.map.passable(x, y)) return false;
    if (this.actorAt(x, y)) return false;
    if (a.kind === 'mob' && this.map.get(x, y) === 'doorClosed') return true;
    return true;
  }

  moveActor(a, x, y) {
    if (x !== a.x) a.facing = Math.sign(x - a.x);
    if (this.map.get(x, y) === 'doorClosed') {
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
    this.heal(d, this.orbHeal(l) * 2);
    this.removeLoot(l);
    if (this.visible(d.x, d.y)) this.events.push({ type: 'sfx', name: 'pickup' });
  }

  stepRandom(a) {
    const opts = DIRS.map(([dx, dy]) => [a.x + dx, a.y + dy]).filter(([x, y]) => this.canEnter(a, x, y));
    if (!opts.length) return false;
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
    return false;
  }

  dispelValue(caster, a) {
    let v = 0;
    for (const t of a.timers) {
      if (t.permanent) continue;
      const sign = Object.values(t.buffs).reduce((s, x) => s + x, 0);
      if (this.hostile(caster, a) ? sign > 0 : sign < 0) v++;
    }
    return v;
  }

  tryCastSpell(m, target, s) {
    if (s.id === 'HEAL' && m.hp > 0.5 * m.maxHp) return false;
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
      for (const o of this.allActors()) {
        if (o === m || !this.visible(o.x, o.y) || manhattan(m, o) > s.row.Range || !this.los(m.x, m.y, o.x, o.y)) continue;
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
    const targetsOther = t === 1 || t === 3 || t === 5;
    if (targetsOther && (scared || blind)) return false;
    if (t === 5) {
      let best = null, bd = 1000;
      for (const o of this.allActors()) {
        if (this.factionOf(o) !== this.factionOf(m) || !this.visible(o.x, o.y) || !this.los(m.x, m.y, o.x, o.y)) continue;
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
      if (target !== this.player && !this.los(m.x, m.y, target.x, target.y)) return false;
      if (manhattan(m, target) > s.row.Range) return false;
      this.cast(m, s, target.x, target.y);
    } else if (t === 2) {
      const r = Math.min(s.row.Range, 6);
      const opts = [];
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = m.x + dx, y = m.y + dy;
          if ((dx || dy) && Math.hypot(dx, dy) <= r && this.map.passable(x, y) && !this.actorAt(x, y) && this.map.get(x, y) !== 'doorClosed') opts.push([x, y]);
        }
      if (!opts.length) return false;
      const [x, y] = R.pick(opts);
      if (target && m.behaviour === 'Normal' && Math.hypot(x - target.x, y - target.y) > 0.5 * this.distance(m, target) + 1.1) return false;
      if (!this.los(m.x, m.y, x, y)) return false;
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
    switch (s.target) {
      case 0: case 7: return 'self';
      case 1: return 'enemy';
      case 2: return 'tile';
      case 3: return 'enemyOrTile';
      case 4: return 'adjacent';
      case 5: return 'ally';
      case 6: return 'area';
      default: return 'self';
    }
  }

  validTarget(caster, s, x, y) {
    const kind = this.spellTargetKind(s);
    if (kind === 'self') return true;
    const d = Math.hypot(x - caster.x, y - caster.y);
    if (!this.visible(x, y)) return false;
    const a = this.actorAt(x, y);
    if (kind === 'adjacent') return d < 1.1 && a && this.hostile(caster, a);
    if (d > s.range) return false;
    if (!this.los(caster.x, caster.y, x, y)) return false;
    if (kind === 'enemy') return !!a && this.hostile(caster, a);
    if (kind === 'ally') return !!a && !this.hostile(caster, a);
    if (kind === 'tile') return !a && this.map.passable(x, y);
    if (kind === 'enemyOrTile') return (a && this.hostile(caster, a)) || (!a && this.map.passable(x, y));
    return true;
  }

  playerCast(slot, x, y) {
    const p = this.player;
    const s = p.spells[slot];
    if (!this.spellReady(s)) return false;
    if (x == null) {
      x = p.x;
      y = p.y;
    }
    if (!this.validTarget(p, s, x, y)) return false;
    this.cast(p, s, x, y);
    if (p.buff('freecast') > 0 && R.int(0, 99) < p.buff('freecast')) {
      this.float(p, 'Free cast!', '#c9a2ff');
      return false;
    }
    return true;
  }

  cast(caster, s, x, y) {
    s.points = 0;
    caster.justActed = true;
    if (caster.has('invisible') && s.target !== 0) this.breakInvisible(caster);
    if (caster !== this.player && this.visible(caster.x, caster.y)) this.float(caster, s.name, '#d7b8ff');
    else if (caster === this.player) this.float(caster, s.name, '#d7b8ff');
    this.events.push({ type: 'cast', a: caster, s, x, y });
    const row = s.row;
    const targets = [];
    const kind = this.spellTargetKind(s);
    if (kind === 'self') targets.push(caster);
    else {
      const t = this.actorAt(x, y);
      if (s.aoe > 0) {
        for (const o of this.allActors()) if (Math.hypot(o.x - x, o.y - y) <= s.aoe + 0.01 && (o !== caster || kind === 'area')) targets.push(o);
      } else if (t) targets.push(t);
    }
    const dur = Math.round((row.Duration || 0) * (caster.isPlayer || caster.kind === 'dog' ? this.diff.spellDur : 1));
    const buffs = {};
    for (const [b, v] of [[row.Buff1, row.Buff1Val], [row.Buff2, row.Buff2Val], [row.Buff3, row.Buff3Val]]) if (b) buffs[b] = (buffs[b] || 0) + v;
    // spells with a damage table
    const dmgRows = this.db.spellDamage.get(s.id);
    for (const t of targets) {
      const enemy = this.hostile(caster, t);
      if (enemy) {
        if (s.magical) {
          let res = t.stat('spellResist') - caster.buff('antiSpellResist');
          let pct = resistChance(res) + (t.kind === 'mob' ? this.diff.enemyResist : 0);
          if (t.has('spellReflect') || R.next() * 100 < pct) {
            this.float(t, 'resisted', '#9ad');
            if (t.kind === 'mob') this.alert(t, caster);
            continue;
          }
        } else if (/^(BOW|BOW_POISON|FIREBREATH|CHAKRAM|THROW)$/.test(s.id)) {
          const atk = caster.stat('attack') + caster.buff('bow_hit_bonus');
          if (!(t.kind === 'mob' && t.aware <= 0) && R.next() * 100 >= hitChance(atk, t.stat('defense'))) {
            this.float(t, 'miss', '#bbb');
            if (t.kind === 'mob') this.alert(t, caster);
            continue;
          }
        }
      }
      if (dmgRows && enemy) {
        const lvlStat = dmgRows[0].Stat;
        const lvl = caster.isPlayer ? (lvlStat && lvlStat !== 'none' ? Math.max(0, caster.buff(lvlStat)) : 0) : Math.floor(0.33 * (this.levelIndex + 1));
        const r = dmgRows.find((q) => q.Level === lvl) || dmgRows[dmgRows.length - 1];
        const dmg = biasedRange(r.DamageMin, r.DamageMax, 2, () => R.next());
        if (s.id === 'LEECH') this.heal(caster, dmg);
        this.damage(caster, t, Math.max(1, dmg), {});
        if (!t.alive) continue;
      }
      if (Object.keys(buffs).length && dur > 0 && t.alive) {
        this.addTimer(t, { name: s.name, ticks: dur, buffs, spellId: s.id, icon: s.sprite });
        if (buffs.sleep && t.kind === 'mob') t.aware = Math.min(t.aware, 0);
        if (t.kind === 'mob' && enemy) this.alert(t, caster);
      }
      if (row.Effect) this.effect(caster, t, row.Effect, row.EffectVal, s, x, y);
    }
    if (!targets.length && row.Effect) this.effect(caster, null, row.Effect, row.EffectVal, s, x, y);
  }

  // Special effects shared by spells and consumables.
  effect(user, target, name, val, src, x, y) {
    const p = this.player;
    const v = parseInt(val, 10) || 0;
    switch (name) {
      case 'heal':
        if (target) this.healPct(target, v / 100);
        break;
      case 'blink': {
        const opts = [];
        for (let dy = -8; dy <= 8; dy++)
          for (let dx = -8; dx <= 8; dx++) {
            const nx = user.x + dx, ny = user.y + dy;
            const d = Math.hypot(dx, dy);
            if (d >= 3 && d <= 8 && this.map.passable(nx, ny) && !this.actorAt(nx, ny)) opts.push([nx, ny]);
          }
        if (opts.length) [user.x, user.y] = R.pick(opts);
        break;
      }
      case 'teleport':
        if (this.map.passable(x, y) && !this.actorAt(x, y)) {
          user.x = x;
          user.y = y;
        }
        break;
      case 'teleport_away':
        if (target && target !== user) {
          const opts = [];
          for (let dy = -v; dy <= v; dy++)
            for (let dx = -v; dx <= v; dx++) {
              const nx = target.x + dx, ny = target.y + dy;
              if (Math.hypot(dx, dy) >= v * 0.5 && this.map.passable(nx, ny) && !this.actorAt(nx, ny)) opts.push([nx, ny]);
            }
          if (opts.length) [target.x, target.y] = R.pick(opts);
        }
        break;
      case 'charge':
        if (target) {
          const path = this.findPath(user, user.x, user.y, target.x, target.y, 200);
          if (path && path.length) {
            for (let k = 0; k < path.length - 1; k++) {
              if (this.actorAt(path[k][0], path[k][1])) break;
              [user.x, user.y] = path[k];
            }
          }
          if (this.distance(user, target) < 1.1) this.attack(user, target, { autoHit: true, bonus: 1 });
        }
        break;
      case 'sweep':
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const a = this.actorAt(user.x + dx, user.y + dy);
          if (a && this.hostile(user, a)) this.attack(user, a);
        }
        break;
      case 'uppercut':
      case 'headbutt':
        if (target && this.hostile(user, target)) {
          const hit = this.attack(user, target, { autoHit: true, forceCrit: name === 'uppercut' });
          if (hit && target.alive) {
            if (name === 'uppercut') {
              const dx = Math.sign(target.x - user.x), dy = Math.sign(target.y - user.y);
              for (let k = 0; k < 2; k++) if (this.canEnter(target, target.x + dx, target.y + dy)) {
                target.x += dx;
                target.y += dy;
              }
            }
            this.addTimer(target, { name: 'Dazed', ticks: v * 2, buffs: { daze: 1 } });
          }
        }
        break;
      case 'leech':
        break;
      case 'reveal_map':
      case 'reveal_walls':
        this.map.seen.fill(1);
        break;
      case 'reveal_loot':
        this.revealLoot = true;
        for (const l of this.loot) this.map.seen[this.map.i(l.x, l.y)] = 1;
        break;
      case 'summon':
      case 'elemental_pact': {
        const els = this.db.mobsById.get('Elemental');
        if (!els) break;
        const ally = this.spawnMob('Elemental', user.x, user.y, R, true);
        if (ally) {
          ally.faction = this.factionOf(user) === 'player' ? 'player' : 'monster';
          ally.summoned = this.factionOf(user) === 'player';
          ally.ally = ally.summoned;
          ally.aware = ally.maxAware;
          ally.xpValue = 0;
          this.addTimer(ally, { name: 'Summoned', ticks: v || 200, buffs: {}, onEnd: (a) => this.kill(null, a) });
        }
        break;
      }
      case 'summon_c1minions':
      case 'summon_c2spiderminions': {
        const id = name === 'summon_c1minions' ? 'Minotaur' : 'SpiderBaby';
        for (let k = 0; k < 2; k++) {
          const mm = this.spawnMob(id, user.x, user.y, R, true);
          if (mm) {
            mm.aware = mm.maxAware;
            mm.lastSaw = [p.x, p.y];
            mm.lastSawTimer = 10;
            mm.xpValue = Math.floor(mm.xpValue / 2);
          }
        }
        break;
      }
      case 'alert_pack':
      case 'alert_all':
        for (const o of this.mobs) if (o.alive && o !== user && o.faction === user.faction && (name === 'alert_all' || o.packId === user.packId)) this.huntTo(o, p.x, p.y, p);
        break;
      case 'recharge':
        for (const s of (target || user).spells) if (s) s.points = v === 1 ? Math.min(s.required, s.points + s.required * 0.5) : s.required;
        break;
      case 'enchant_weapon': {
        const w = user.equip && user.equip.WEAPON;
        if (w) {
          w.buffs.damage = (w.buffs.damage || 0) + 1;
          this.float(user, w.name + ' sharpened', '#ffe08a');
        } else user.intrinsic.unarmedDamage = (user.intrinsic.unarmedDamage || 0) + 1;
        break;
      }
      case 'enchant_armour': {
        const a = user.equip && user.equip.ARMOR;
        if (a) {
          a.buffs.defense = (a.buffs.defense || 0) + 1;
          this.float(user, a.name + ' reinforced', '#ffe08a');
        } else user.intrinsic.defense = (user.intrinsic.defense || 0) + 1;
        break;
      }
      case 'calm_enemies':
        for (const o of this.mobs) if (o.alive && o.faction === 'monster' && this.visible(o.x, o.y)) o.aware = -1;
        break;
      case 'aoe_blind':
        for (const o of this.enemiesOf(user)) if (this.visible(o.x, o.y) && this.distance(o, user) < 5) this.addTimer(o, { name: 'Blind', ticks: v, buffs: { blind: 1 } });
        break;
      case 'wrath_of_god':
        for (const o of this.enemiesOf(user)) if (this.visible(o.x, o.y)) {
          const dmg = Math.max(1, Math.round(R.int(3, 8) * statFactor(user.stat('faith')) / 10));
          this.damage(user, o, dmg, {});
        }
        break;
      case 'judgement':
        if (target && this.hostile(user, target)) {
          this.addTimer(target, { name: 'Judgement', ticks: 90, buffs: { defense: -3, attack: -2 } });
          this.damage(user, target, Math.max(1, Math.round(R.int(2, 6) * statFactor(user.stat('faith')) / 10)), {});
        }
        break;
      case 'polymorph':
        if (target && target.kind === 'mob' && !target.isBoss) this.polymorph(target, v);
        break;
      case 'enslave':
        if (target && target.kind === 'mob' && !target.isBoss) {
          target.faction = 'player';
          target.ally = true;
          target.summoned = true;
          target.xpValue = 0;
          this.float(target, 'enslaved', '#c9a2ff');
        }
        break;
      case 'poison_arrow':
        if (target && target.alive) this.addTimer(target, { name: 'Poisoned', ticks: 90, buffs: { poison: -1, speed: -2 } });
        break;
      case 'intimidateNear':
        for (const o of this.enemiesOf(user)) if (this.distance(o, user) <= v && o.alive) this.addTimer(o, { name: 'Afraid', ticks: 40, buffs: { fear: 1 } });
        break;
      case 'dispel':
        if (target) target.timers = target.timers.filter((t) => t.permanent);
        break;
      case 'order_pet':
        if (this.dog && this.dog.alive) {
          this.addTimer(this.dog, { name: 'Ordered', ticks: 45, buffs: { attack: 3, speed: 3 } });
          if (target && this.hostile(user, target)) this.dog.orderTarget = target;
        }
        break;
      case 'resurrect_pet':
        if (this.dog && !this.dog.alive) {
          this.dog.alive = true;
          this.dog.hp = this.dog.maxHp;
          this.placeNear(this.dog, user.x, user.y);
        }
        break;
      case 'craft_item':
      case 'combine_item': {
        const tier = v + 1;
        const opts = this.db.potions.filter((r) => r.Craftable > 0 && r.CraftTier <= tier + 1);
        const r = R.weighted(opts, (q) => q.CraftTier === tier ? 3 : 1);
        if (r) {
          const it = this.makeItem(r.ID);
          if (it && !this.addToBelt(p, it)) this.dropLoot({ x: p.x, y: p.y, kind: 'item', item: it }, true);
          if (it) this.float(p, 'Crafted ' + it.name, '#9be7ff');
        }
        break;
      }
      case 'tome': {
        const sp = this.randomSpellItem();
        if (sp) this.offerItem(sp, null);
        break;
      }
      case 'spyglass':
        if (target) this.float(target, `Atk ${target.stat('attack')} Def ${target.stat('defense')} HP ${target.hp}`, '#ffffaa');
        break;
      case 'form_wisp':
        this.addTimer(user, { name: 'Wisp form', ticks: 60, buffs: { invisible: 1, speed: 4, flight: 1 } });
        break;
      case 'lifeswap':
        if (target && target !== user) {
          const a = user.hp / user.totalMaxHp, b = target.hp / target.totalMaxHp;
          user.hp = Math.max(1, Math.round(b * user.totalMaxHp));
          target.hp = Math.max(1, Math.round(a * target.totalMaxHp));
        }
        break;
      case 'magic_mirror': {
        const ally = this.spawnMob('Wisp', x, y, R, true);
        if (ally) {
          ally.faction = 'player';
          ally.ally = ally.summoned = true;
          ally.xpValue = 0;
          ally.name = 'Mirror image';
          this.addTimer(ally, { name: 'Mirror', ticks: 90, buffs: {}, onEnd: (a) => this.kill(null, a) });
        }
        break;
      }
      case 'recruit':
        if (target && target.kind === 'mob' && !target.isBoss && target.loyalty > 0) {
          const cost = target.loyalty * 10;
          if (p.gold >= cost) {
            p.gold -= cost;
            target.faction = 'player';
            target.ally = target.summoned = true;
            target.xpValue = 0;
            this.float(target, 'recruited', '#ffd84a');
          } else this.float(p, 'Need ' + cost + 'g', '#ffd84a');
        }
        break;
      case 'strikeAdjacent':
      case 'riposte':
      case 'intimidate':
        break;
      default:
        break;
    }
  }

  polymorph(t, dur) {
    const chicken = this.db.mobsById.get('Chicken');
    if (!chicken) return;
    const c = chicken[0];
    const saved = { sprite: t.sprite, attack: t.attack, defense: t.defense, damageMin: t.damageMin, damageMax: t.damageMax, spells: t.spells, name: t.name };
    t.sprite = c.Sprite;
    t.attack = c.Attack;
    t.defense = c.Defense;
    t.damageMin = c.DamageMin;
    t.damageMax = c.DamageMax;
    t.spells = [];
    t.name = this.db.str(c.NameID, 'Chicken');
    this.addTimer(t, { name: 'Polymorphed', ticks: dur || 100, buffs: { polymorph: 1 }, onEnd: (a) => Object.assign(a, saved) });
  }

  // ---------- consumables ----------
  playerUse(slot, x, y) {
    const p = this.player;
    const it = p.belt[slot];
    if (!it) return false;
    const row = it.row;
    if (row.Target === 1) {
      if (x == null) return false;
      const t = this.actorAt(x, y);
      if (!t || !this.hostile(p, t) || !this.visible(x, y) || Math.hypot(t.x - p.x, t.y - p.y) > 6.5) return false;
      this.applyConsumable(p, t, it);
    } else this.applyConsumable(p, p, it);
    it.count--;
    if (it.count <= 0) p.belt[slot] = null;
    return true;
  }

  applyConsumable(user, target, it) {
    const row = it.row;
    this.events.push({ type: 'sfx', name: row.Target === 1 ? 'combat_bow_fire' : 'potionquaffed' });
    this.float(user, it.name, '#9be7ff');
    const buffs = {};
    for (const [b, v] of [[row.Buff1, row.Buff1Val], [row.Buff2, row.Buff2Val]]) if (b) buffs[b] = (buffs[b] || 0) + v;
    if (Object.keys(buffs).length && row.Duration > 0) {
      this.addTimer(target, { name: it.name, ticks: Math.floor(row.Duration * (this.diff.itemDur || 1)), buffs, icon: it.sprite, spellId: 'item:' + it.id });
      if (target.kind === 'mob') {
        if (buffs.sleep) target.aware = Math.min(target.aware, 0);
        else this.alert(target, user);
      }
    }
    if (row.Effect) this.effect(user, target, row.Effect, row.EffectVal, null, target.x, target.y);
    if (it.id === 'POWDER_BOMB' || it.id === 'TOME_THROW' || it.id === 'CHAKRAM') {
      const dr = this.db.spellDamage.get(it.id);
      if (dr) this.damage(user, target, biasedRange(dr[0].DamageMin, dr[0].DamageMax, 2, () => R.next()), {});
    }
  }

  // ---------- talents ----------
  talentList() {
    return (this.db.talents.get(this.player.classId) || []).slice().sort((a, b) => a.Index - b.Index);
  }

  canLearnTalent(t) {
    const p = this.player;
    const have = p.talents[t.Talent] || 0;
    if (p.talentPoints <= 0) return false;
    if (have >= t.Tiers || have >= t.TierCap) return false;
    if (p.level < t.MinLevel) return false;
    const list = this.talentList();
    const byIdx = (i) => list.find((x) => x.Index === i);
    for (const pre of [t.Precursor1, t.Precursor2]) {
      if (pre < 0) continue;
      const pt = byIdx(pre);
      if (pt && !p.talents[pt.Talent]) return false;
    }
    if (t.Exclusive >= 0) {
      const ex = byIdx(t.Exclusive);
      if (ex && p.talents[ex.Talent]) return false;
    }
    return true;
  }

  learnTalent(t) {
    if (!this.canLearnTalent(t)) return false;
    const p = this.player;
    p.talents[t.Talent] = (p.talents[t.Talent] || 0) + 1;
    p.talentPoints--;
    for (const [b, v] of [[t.Buff1, t.Buff1Val], [t.Buff2, t.Buff2Val]]) if (b) {
      p.talentBuffs[b] = (p.talentBuffs[b] || 0) + v;
    }
    if (t.NewSkill) {
      const sp = this.makeSpell(t.NewSkill);
      if (sp) {
        sp.locked = true;
        const oldIdx = t.OldSkill ? p.spells.findIndex((s) => s && s.id === t.OldSkill) : -1;
        if (oldIdx >= 0) p.spells[oldIdx] = sp;
        else if (!this.learnSpell(p, sp)) {
          // replace the last unlocked slot
          const k = p.spells.findIndex((s) => s && !s.locked);
          if (k >= 0) p.spells[k] = sp;
        }
        sp.points = sp.required;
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
    this.dog = this.hasPet(p) ? this.makeDog() : null;
    if (this.dog && s.dog) {
      this.dog.hp = Math.max(1, s.dog.hp);
    }
    this.enterLevel(s.levelIndex);
  }
}

installLoot(Game);
