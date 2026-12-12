// Talent and item effects that hang off kills, injuries, turns, new levels
// and equipping, ported from the original's CqPlayer and CqActor:
// Job Satisfaction, Righteous, Fatality, Tinkerer, the Rage potion, the Dark
// Rosary, Destrid's Ax (timeslip), the Lover's Necklace (autocharm) and the
// Shock Staff (block sparks).
import { R } from './rng.js';
import { PERCENT_STATS, FLAG_STATS } from './loot.js';

const FOREVER = 2147483647;
const intRanged = (a, b) => a + Math.floor(R.next() * (b - a + 1));
const TINKER_SLOTS = ['ARMOR', 'GLOVES', 'HAT', 'JEWELRY', 'WEAPON', 'SHOES'];

export function installEffects(Game) {
  const P = Game.prototype;

  // CqPlayer.isHiddenFromEnemies: no enemy is hunting you or in view.
  P.isHiddenFromEnemies = function (except) {
    for (const m of this.mobs) {
      if (!m.alive || m === except || m.faction === 'player') continue;
      const still = m.behaviour === 'Trap' || m.behaviour === 'Tentacle';
      if ((m.aware >= 1 && m.aware <= m.maxAware && !still) || this.visible(m.x, m.y)) return false;
    }
    return true;
  };

  // CqPlayer.killActor and CqActor.killActor, for kills the player makes.
  P.onPlayerKill = function (a) {
    const p = this.player;
    if (!p || !p.alive) return;
    // Fatality: everything next to you or your victim is paralysed
    if (a.kind === 'mob' && p.buff('fatality') > 0) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        for (const c of [p, a]) {
          const o = this.actorAt(c.x + dx, c.y + dy);
          if (!o || o === p || o === a || !o.alive || this.factionOf(o) === 'player' || o.buff('paralysis') !== 0) continue;
          this.addTimer(o, { name: this.db.str('TIMER_PARALYSIS', 'Paralyzed'), ticks: intRanged(15, 35), buffs: { paralysis: 1 } });
        }
      }
    }
    // Job Satisfaction: a kill nobody saw heals you once you're out of sight
    if (p.buff('jobSatisfaction') > 0) {
      this.removeTimer(p, 'jobSatisfactionActive');
      if (!this.isHiddenFromEnemies(a))
        this.addTimer(p, { name: this.db.str('BUFF_JOBSATISFACTION', 'Job Satisfaction'), ticks: 200, buffs: { jobSatisfactionActive: 1 }, icon: 'satisfaction' });
    }
    // Righteous: a kill makes your next blows certain criticals
    const right = p.buff('righteous');
    if (right > 0) {
      if (p.buff('criticalHit') === 0) {
        this.addTimer(p, { name: this.db.str('BUFF_RIGHTEOUS', 'Righteous'), ticks: right, buffs: { criticalHit: 100 }, icon: 'righteous', magical: true });
        this.float(p, this.db.str('POPUP_RIGHTEOUS', 'Righteous!'), '#ffffff');
      } else for (const t of p.timers) if (t.icon === 'righteous') t.ticks = t.total;
    }
    // the Rage potion grows with every kill
    for (const t of p.timers) {
      if (!('kills_upgrade' in t.buffs)) continue;
      for (const k of Object.keys(t.buffs)) if (k !== 'kills_upgrade') t.buffs[k] += 1;
      this.float(p, this.db.str('POPUP_RAGE', 'Rage!'), '#ff8040');
    }
  };

  // CqPlayer.onTurnComplete
  P.playerTurnComplete = function () {
    const p = this.player;
    if (p.buff('jobSatisfactionActive') > 0 && this.isHiddenFromEnemies(null)) {
      p.hp = Math.min(p.maxHp, p.hp + p.buff('jobSatisfaction'));
      this.float(p, this.db.str('POPUP_HEALED', 'Healed'), '#0080ff');
      this.events.push({ type: 'sfx', name: 'potionequipped' });
      this.removeTimer(p, 'jobSatisfactionActive');
    }
  };

  // CqPlayer.doInjure: Destrid's Ax may stop time, the Lover's Necklace may
  // charm whoever hurt you.
  P.onPlayerInjured = function (src) {
    const p = this.player;
    const slip = p.buff('timeslip');
    if (slip > 0 && intRanged(0, 99) < slip) {
      const it = Object.values(p.equip).find((x) => x && x.buffs.timeslip > 0);
      if (it) {
        this.addTimer(p, { name: this.db.str('STAT_TIMESLIP', 'Timeslip'), ticks: intRanged(20, 60), buffs: { freeze_time: 1 }, icon: it.sprite, isItem: true });
        this.float(p, this.db.str('POPUP_TIMESLIP', 'Timeslip!'), '#ffe040');
        this.events.push({ type: 'sfx', name: 'spellcast' });
      }
    }
    const ch = p.buff('autocharm');
    if (ch > 0 && src && src !== p && src.alive && intRanged(0, 99) < ch) {
      this.float(src, this.db.str('POPUP_AUTOCHARM', 'Smitten!'), '#ffe040');
      this.events.push({ type: 'sfx', name: 'spellcast' });
      this.addTimer(src, { name: this.db.str('TIMER_CHARM', 'Charmed'), ticks: 60, buffs: { charm: 1 } });
    }
  };

  // The Shock Staff: a blocked or missed blow throws sparks at everyone nearby.
  P.blockSparks = function (att, def) {
    const cause = att.buff('block_sparks') > 0 ? att : def.buff('block_sparks') > 0 ? def : null;
    if (!cause) return;
    // the level's monsters (and allies) only: never the hero or the dog
    for (const m of this.mobs) {
      if (m === att || m === def || !m.alive) continue;
      const d = Math.hypot(m.x - def.x, m.y - def.y);
      if (R.next() >= Math.min(0.67, 1 - 0.25 * d)) continue;
      const dmg = Math.floor(1 + R.next() * 2.4);
      this.events.push({ type: 'sparks', from: { x: def.x, y: def.y }, to: { x: m.x, y: m.y } });
      if (m.alive) {
        this.damage(cause, m, dmg, { kind: 'sparks' });
        this.events.push({ type: 'sfx', name: 'enemy_hit', vol: 0.5 });
      }
    }
  };

  // CqPlayer.equipItem: the Dark Rosary brings its curse with it, and takes
  // it away again.
  P.onEquipped = function (p, item, old) {
    // CqBag.equip: weapons changed this run, and the first-weapon achievement
    if (item && item.slot === 'WEAPON' && this.metaRun && p === this.player) {
      this.metaRun.numReplaceWeapon++;
      this.ach('ACH_MISC_EQUIPWEAPON');
    }
    if (old && old.buffs && old.buffs.darkRosary) this.removeTimer(p, 'vampiric');
    if (item && item.buffs && item.buffs.darkRosary)
      this.addTimer(p, { name: item.name, ticks: FOREVER, buffs: { vampiric: -1, blockAutoHealing: -1, shatterRosary: 1 }, icon: item.sprite, isItem: true });
  };

  // CqActor.shatterDarkRosary
  P.shatterDarkRosary = function (a) {
    if (!a.equip) return;
    const alive = a.hp + a.buff('life') > 0;
    const slot = Object.keys(a.equip).find((s) => a.equip[s] && a.equip[s].buffs.darkRosary);
    if (!slot) return;
    a.equip[slot] = null;
    this.float(a, this.db.str('POPUP_ROSARY', 'Rosary shattered!'), '#909090');
    this.removeTimer(a, 'vampiric');
    if (alive && a.hp + a.buff('life') <= 0) a.hp = 1 - a.buff('life');
  };

  // Tinkerer, at the start of each level (each odd floor of the Tower).
  P.tinker = function () {
    const p = this.player;
    const lvl = p.buff('tinkerer');
    if (lvl <= 0) return;
    if (this.isTower && (this.levelIndex + 1) % 2 !== 1) return;
    let pick = null, pickStat = null, total = 0;
    for (const s of TINKER_SLOTS) {
      const it = p.equip[s];
      if (!it || (it.enchantmentCount || 0) >= lvl) continue;
      const w = it.id === 'GOGGLES' || it.id === 'SHADES' ? 15 : it.slot === 'WEAPON' ? 7 : 10;
      let stat = null, seen = 0;
      for (const [k, v] of Object.entries(it.buffs)) {
        if (v > 0 && !FLAG_STATS.has(k)) {
          if (R.next() >= seen / (seen + 1)) stat = k;
          seen++;
        }
      }
      if (it.dmax > 0 && R.next() >= seen / (seen + 2)) stat = 'damage';
      if (!stat) continue;
      if (R.next() >= total / (total + w)) {
        pick = it;
        pickStat = stat;
      }
      total += w;
    }
    if (!pick) return;
    this.float(p, this.db.str('T_TINKERER', 'Tinkerer'), '#ffe040');
    pick.enchantmentCount = (pick.enchantmentCount || 0) + 1;
    if (PERCENT_STATS.has(pickStat)) this.showBuff(p, this.buffItemPercentage(pick, pickStat), pickStat);
    else if (pickStat === 'damage') {
      this.buffWeaponDamage(pick);
      this.showWeaponDamage(p);
    } else {
      const n = pickStat === 'life' ? 2 : 1;
      pick.buffs[pickStat] = (pick.buffs[pickStat] || 0) + n;
      this.showBuff(p, n, pickStat);
    }
    this.nameItem(pick);
    this.msg(this.db.str('T_TINKERER', 'Tinkerer') + ': ' + pick.name);
  };

  // The Tower's own bookkeeping at each floor (CqPlayer.onNewLevel): a lost
  // legendary of a kind you no longer carry may come round again.
  P.towerNewFloor = function () {
    const p = this.player;
    const hasVial = p.belt.some((b) => b && b.id === 'POT_SAMPLEVIAL');
    if (!hasVial) this.vialSpawned = false;
    const all = [...Object.values(p.equip), ...p.belt].filter(Boolean);
    const weapon = all.some((x) => x.legendary && x.slot === 'WEAPON');
    const potion = all.some((x) => x.legendary && x.kind !== 'equip');
    const other = all.some((x) => x.legendary && x.kind === 'equip' && x.slot !== 'WEAPON');
    const drop = (bit, chance, have) => {
      if ((this.legendaryMask & bit) && !have && R.next() <= chance) {
        this.legendariesDropped--;
        this.legendaryMask -= bit;
      }
    };
    drop(2, 0.03, potion);
    drop(4, 0.02, weapon);
    drop(8, 0.02, other);
    if (R.next() <= 0.025) this.merchantsAngered = (this.merchantsAngered || 0) > 1 ? 1 : 0;
  };
}

// Level notifications (CqLevel.firstSeen, foundStairs, removeMobFromLevel):
// finding the stairs, meeting a scavenger, clearing a level.
export function installNotices(Game) {
  const P = Game.prototype;

  // share of open ground you have actually seen (CqLevel.getExplorationProgress)
  P.explorationProgress = function () {
    const m = this.map;
    let all = 0, seen = 0;
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        if (!m.passable(x, y)) continue;
        all++;
        if (m.uncovered && m.uncovered[m.i(x, y)]) seen++;
      }
    return all ? seen / all : 0;
  };

  // after each field-of-view update
  P.levelNotices = function () {
    const m = this.map;
    if (!m.uncovered || m.uncovered.length !== m.w * m.h) m.uncovered = Uint8Array.from(m.seen);
    for (let k = 0; k < m.vis.length; k++) if (m.vis[k]) m.uncovered[k] = 1;
    if (this.isTower) {
      const ex = m.towerStairs;
      if (ex && !this.stairsFound) {
        const k = m.i(ex[0], ex[1]);
        // in the Tower, seeing the ground in front of the stairs senses them
        if (!m.seen[k] && m.inb(ex[0], ex[1] + 1) && m.vis[m.i(ex[0], ex[1] + 1)]) m.seen[k] = 1;
        if (m.seen[k]) this.foundStairs(ex[0], ex[1], !m.vis[k]);
      }
    } else if (!this.stairsFound) {
      // CqLevel.firstSeen: any tile with the stairs flag counts, the first time
      // it's seen (a level can have several ways out: the Monastery's two
      // doorways, an outdoor edge several tiles wide)
      if (!m.exitTiles) {
        m.exitTiles = [];
        for (let k = 0; k < m.type.length; k++) if (m.type[k] === 'stairs') m.exitTiles.push(k);
      }
      let hit = -1;
      for (const k of m.exitTiles) {
        if (!m.seen[k]) continue;
        if (m.vis[k]) {
          hit = k;
          break;
        }
        if (hit < 0) hit = k;
      }
      if (hit >= 0) this.foundStairs(hit % m.w, (hit / m.w) | 0, !m.vis[hit]);
    }
    for (const a of this.mobs) {
      if (!a.isMerchant || a.seen || !a.alive || !this.visible(a.x, a.y)) continue;
      if (a.faction === 'neutral') this.msg(this.db.str('NOTIFY_MERCHANT', 'You see a scavenger!'));
      a.seen = true;
    }
  };

  P.foundStairs = function (x, y, sensed) {
    if (this.stairsFound) return;
    this.stairsFound = true;
    const s = (id, d) => this.db.str(id, d);
    if (this.isTower) {
      if (this.map.inb(x, y - 1)) this.map.seen[this.map.i(x, y - 1)] = 1;
      this.msg(this.explorationProgress() > 0.8 ? s('NOTIFY_LATE_STAIRS_TOWER', 'At long last, the path upwards!') : s('NOTIFY_STAIRS', 'You have found the stairs!'));
    } else if (!sensed) {
      if (this.map.outdoors) this.msg(s('NOTIFY_EXIT', 'You have found the exit!'));
      else this.msg(this.explorationProgress() > 0.8 ? s('NOTIFY_LATE_STAIRS', 'At long last, the stairway down!') : s('NOTIFY_STAIRS', 'You have found the stairs!'));
    }
  };

  // how many enemies are left on this level, as the original counts a clear
  // (CqLevel's ACH_MISC_CLEARLEVEL check): monsters worth XP, or ones only
  // charmed for a while
  P.levelEnemiesLeft = function () {
    let n = 0;
    for (const m of this.mobs) if (m.alive && m.kind === 'mob' && m.xpValue > 0 && (m.faction === 'monster' || (m.has('charm') && !m.has('permanentAlly')))) n++;
    return n;
  };

  // a monster worth XP died: was it the last one?
  P.checkLevelClear = function (a) {
    if (!a || a.kind !== 'mob' || this.isLastLevel()) return;
    for (const m of this.mobs) {
      if (!m.alive || m === a || !(m.xpValue > 0)) continue;
      if (m.faction === 'monster' || (m.has('charm') && !m.has('permanentAlly'))) return;
    }
    this.metaLevelCleared();
    if (!(a.xpValue > 0) || this.levelCleared) return;
    this.levelCleared = true;
    const text = this.stairsFound ? this.db.str('NOTIFY_LEVEL_CLEAR2', "That's all of them. Time to move on!") : this.db.str('NOTIFY_LEVEL_CLEAR1', "That's all of them! Where's the exit?");
    this.log.push(text);
    this.events.push({ type: 'msg', text, delay: 1.8 });
  };
}

// HighScoreRecord.calcScore, for a saved record or a live one
export function scoreOf(r) {
  const areas = r.finished ? r.area : r.area - 1;
  const base = r.finished ? areas * 5000 + 10000 : areas * 5000 + 50 * r.explore;
  const kills = 100 * r.kills;
  const gold = 10 * r.gold;
  const time = r.ticks;
  const mult = (1 + 0.5 * r.difficulty) * Math.pow(0.9, r.continues);
  return { areas, explore: r.explore, base, kills, gold, time, mult, total: Math.floor((base + kills + gold - time) * mult) };
}

// Score, as the original's HighScoreRecord.calcScore: areas reached, how much
// of this area you have seen, kills and gold, less the time taken, scaled up
// by difficulty and down by continues.
export function installScore(Game) {
  const P = Game.prototype;

  // CqPlayer.calculateExplorePercentage: seen share of every tile that is not
  // walled in on all four sides
  P.explorePercent = function () {
    const m = this.map;
    if (!m) return 0;
    const block = (x, y) => !m.inb(x, y) || !m.passable(x, y);
    let seen = 0, unseen = 0;
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        if (block(x - 1, y) && block(x + 1, y) && block(x, y + 1) && block(x, y - 1)) continue;
        const k = m.i(x, y);
        if ((m.uncovered && m.uncovered[k]) || m.vis[k]) seen++;
        else unseen++;
      }
    return seen + unseen ? Math.floor((100 * seen) / (seen + unseen)) : 0;
  };

  P.scoreParts = function (finished = false) {
    return scoreOf(this.scoreRecord(finished));
  };

  // HighScoreRecord, as CqPlayer.recordScore fills it in
  P.scoreRecord = function (finished = false) {
    const p = this.player;
    const k = this.killer;
    return {
      chapter: this.chapter, tower: !!this.isTower, finished, area: this.levelIndex + 1,
      explore: finished ? 0 : this.explorePercent(),
      kills: this.killCount || 0, gold: p ? p.gold : 0, ticks: this.tickCount || 0,
      difficulty: this.difficulty || 0, continues: this.continueCount || 0,
      classId: p.classId, sprite: p.sprite, female: !!p.female, skin: p.skin || 0, level: p.level,
      perks: (p.perks || []).map((id) => (this.db.perks.find((r) => r.ID === id) || {}).Sprite).filter(Boolean),
      spells: p.spells.filter(Boolean).map((x) => x.sprite),
      items: p.belt.filter(Boolean).map((x) => x.sprite),
      cause: p.alive ? 'Alive' : 'Killed', killerName: (!p.alive && k && k.name) || '', killerSprite: (!p.alive && k && k.sprite) || '',
      date: Date.now(),
    };
  };
  P.score = function (finished = false) {
    return this.scoreParts(finished).total;
  };
}

// Continues and the Ankh, both the original's CqPlayer.respawn: back at the
// level's start at full health, every timer gone, spells recharged, the map
// forgotten, and a moment of invincibility.
export function installRespawn(Game) {
  const P = Game.prototype;

  P.respawnPlayer = function (ankh) {
    const p = this.player;
    const m = this.map;
    this.resurrectCount = (this.resurrectCount || 0) + 1;
    let [x, y] = m.start;
    if (this.actorAt(x, y)) {
      let best = null, bd = 10000;
      for (let r = 2; r < 20 && !best; r += 2)
        for (let i = x - r; i <= x + r; i++)
          for (let j = y - r; j <= y + r; j++) {
            if (!m.inb(i, j) || !m.standable(i, j) || this.actorAt(i, j)) continue;
            const d = (i - x) * (i - x) + (j - y) * (j - y);
            if (d < bd) {
              bd = d;
              best = [i, j];
            }
          }
      if (best) [x, y] = best;
    }
    p.x = x;
    p.y = y;
    p.alive = true;
    p.hp = p.maxHp;
    for (const t of p.timers.splice(0)) this.applyTimerEffect(p, t, true);
    // CqPlayer.rechargeSpells: everything refills, but Enslave stays empty
    // while you already have a slave
    const slave = this.mobs.some((m) => m.alive && m.buff('enslave') > 0);
    for (const s of p.spells) if (s) s.points = s.id === 'ENSLAVE' && slave ? 0 : s.required;
    if (p.buff('classicist') > 0) {
      p.mana = p.manaMax = 10000;
      this.refreshMana(p);
    }
    if (this.hasPet(p)) {
      if (this.dog) this.dog.alive = false;
      this.dog = null;
      this.resurrectDog(true);
    }
    // CqLevel.hideAll: what was in sight becomes remembered ground; the rest
    // of the map is kept (updateFov below does that)
    this.addTimer(p, { name: this.db.str(ankh ? 'ANKH' : 'BUFF_CONTINUE', ankh ? 'Ankh' : 'Continue'), ticks: 60, buffs: { invincible: 1 }, icon: 'ankh', isItem: true });
    this.updateFov();
    this.state = 'ready';
  };

  // the Continue button on the game over screen
  P.useContinue = function () {
    this.continueCount = (this.continueCount || 0) + 1;
    this.respawnPlayer(false);
  };

  // dying with an Ankh on your belt uses it up and brings you back
  P.tryAnkh = function () {
    const p = this.player;
    const k = p.belt.findIndex((b) => b && b.id === 'ANKH');
    if (k < 0) return false;
    const b = p.belt[k];
    b.count = (b.count || 1) - 1;
    if (b.count <= 0) p.belt[k] = null;
    // for the screen: where you fell, and what you could see from there
    // (CqPlayer.deathEffectComplete runs the Ankh only once your death spin
    // is over, and resurrect a second after that)
    const from = [p.x, p.y], vis = this.map.vis.slice(), light = this.map.light ? this.map.light.slice() : null;
    this.respawnPlayer(true);
    // GameUI.flashAnkh: the giant ankh over the screen
    this.events.push({ type: 'ankh', from, vis, light });
    this.ach('ACH_MISC_RESURRECT');
    this.events.push({ type: 'sfx', name: 'potionequipped' });
    return true;
  };
}
