// Where play feeds the meta game (see meta.js): the per-run counters of the
// original's CqPlayerRunData, the morale a run earns (kills, gold, score and
// the morale perks), the play stats, and the in-play achievement checks,
// each at the point the original makes it.
import { Meta } from './meta.js';

const newRunData = () => ({
  moraleEarnedScore: 0, moraleEarnedPerk: 0, moraleEarnedKills: 0, moraleEarnedGold: 0, moraleEarnedAchievements: 0,
  totalDamageTaken: 0, tickCountAtAreaStart: 0, skillsUsedThisArea: 0, numReplaceWeapon: 0, numEnemiesAlerted: 0,
  darkPaladinKills: 0, inspirationStreak: 0, dodgeStreak: 0, contFullLevelClears: 0, clearedThisLevel: false,
});

export function installMetaHooks(Game) {
  const P = Game.prototype;

  P.ach = function (id) {
    if (this.meta) this.meta.completeAchievement(id);
  };
  P.isAch = function (id) {
    const a = this.meta && this.meta.achs.find((x) => x.id === id);
    return !!(a && a.cleared);
  };
  // class, act and difficulty, for the play stats
  P.metaCtx = function () {
    const p = this.player;
    // (Act 4 (beta), chapter 5, has no column of its own: it counts toward the totals only)
    return { cls: this.meta ? this.meta.classStatIdx(p.classId) : 0, act: this.isTower ? 4 : this.chapter > 4 ? 0 : this.chapter, diff: this.difficulty || 0 };
  };
  P.statAdd = function (name, v, byRun = true) {
    if (!this.meta) return;
    const c = byRun ? this.metaCtx() : { cls: 0, act: 0, diff: 0 };
    this.meta.stat(name).addValue(v, c.cls, c.act, c.diff);
  };
  P.statMin = function (name, v, byRun = true) {
    if (!this.meta) return;
    const c = byRun ? this.metaCtx() : { cls: 0, act: 0, diff: 0 };
    this.meta.stat(name).setMinimum(v, c.cls, c.act, c.diff);
  };
  // the meta game follows this run
  P.attachMeta = function (meta) {
    this.meta = meta;
    if (!this.metaRun) this.metaRun = newRunData();
    if (meta) {
      meta.metaRun = this.metaRun;
      meta.runCtx = this.player ? this.metaCtx() : null;
    }
  };

  // CqPlayer.givePerkMoraleBonus
  P.givePerkMoraleBonus = function (n, quiet = false) {
    if (!this.meta || n <= 0) return;
    this.metaRun.moraleEarnedPerk += n;
    this.meta.addMorale(false, n, this.metaCtx());
    // "+N Morale", in cyan
    if (!quiet && this.player) this.float(this.player, `+${n} Morale`, '#00ffff');
  };

  // GameState.finalInitPhase8: a new run
  P.metaRunStart = function () {
    this.metaRun = newRunData();
    if (this.meta) this.meta.metaRun = this.metaRun;
    this.statAdd('total_plays', 1);
  };

  // CqWorld: entering an area
  P.metaEnterArea = function () {
    this.statMin('furthest_area', this.levelIndex + 1);
  };

  // GameState.levelEnding
  P.metaLevelExit = function () {
    const p = this.player, r = this.metaRun;
    if (!r) return;
    // (given on the stairs already when the level ending played there)
    if (!this.levelClearMoraleGiven) this.givePerkMoraleBonus(p.buff('morale_levelclear'));
    this.levelClearMoraleGiven = false;
    if (this.explorePercent() === 100) this.statAdd('total_100percent_explore', 1);
    const secs = Math.floor(((this.tickCount || 0) - r.tickCountAtAreaStart) / 6);
    const area = this.levelIndex + 1;
    if (this.chapter === 1 && !this.isTower && secs <= 90) this.ach('ACH_SPEEDRUN_LEVEL_ACT1');
    if (this.chapter === 2 && area === 3 && p.classId === 'CLERIC' && r.darkPaladinKills === 0) this.ach('ACH_CLERIC_ACT2');
    if (this.chapter === 1 && area === 1 && p.classId === 'THIEF' && r.numEnemiesAlerted === 0) this.ach('ACH_THIEF_STEALTH');
    r.tickCountAtAreaStart = this.tickCount || 0;
    r.skillsUsedThisArea = 0;
    if (!r.clearedThisLevel) r.contFullLevelClears = 0;
    r.clearedThisLevel = false;
  };

  // CqLevel: the last monster worth XP died
  P.metaLevelCleared = function () {
    const p = this.player, r = this.metaRun;
    if (!r) return;
    if (!r.clearedThisLevel) {
      r.clearedThisLevel = true;
      r.contFullLevelClears++;
    }
    this.ach('ACH_MISC_CLEARLEVEL');
    const area = this.levelIndex + 1, d = this.difficulty || 0;
    if (p.classId === 'WIZARD' && this.chapter === 3 && area === 4 && d === 2) this.ach('ACH_WIZARD_ACT3_SCD');
    if (p.classId === 'RANGER' && this.chapter === 1 && area === 3 && d === 2 && r.contFullLevelClears === 3) this.ach('ACH_RANGER_ACT1_SCD');
    if (p.classId === 'ALCHEMIST' && this.chapter === 3 && area === 3 && d >= 1 && r.contFullLevelClears >= 2) this.ach('ACH_ALCHEMIST_ACT3_HARD');
  };

  // CqActor.doKill: any death but the hero's and the dog's
  P.metaOnDeath = function (a) {
    if (!this.meta || a.isPlayer || a.kind === 'dog') return;
    const p = this.player, r = this.metaRun;
    if (a.faction !== 'player' && !a.has('magicMirror')) {
      r.moraleEarnedKills += Meta.moraleBonus(10, r.moraleEarnedKills, this.difficulty || 0);
      if (a.kind === 'mob' && a.sprite) this.meta.recordKill(a.sprite);
    }
    if (a.kind === 'mob') {
      const t = a.sprite || '';
      if (t.startsWith('darkpaladin')) r.darkPaladinKills++;
      else if (t === 'dire_wolf') {
        if (p.timers.some((x) => { const k = Object.keys(x.buffs); return k.length === 1 && k[0] === 'speed' && x.buffs.speed === -4; })) this.ach('ACH_ACT2_MISC1');
      } else if (t === 'spider_boss' || t === 'tb_spiderboss') this.ach('ACH_ACT2_MISC2');
      else if (t.startsWith('bandit')) {
        if (this.chapter === 3 && this.levelIndex + 1 >= 2 && this.levelIndex + 1 <= 3) this.ach('ACH_ACT3_MISC1');
      } else if (a.behaviour === 'Civilian') this.ach('ACH_MISC_KILLCIV');
      if (this.isTower && a.isBoss) {
        this.ach('ACH_TOWER_KILLBOSS');
        if (this.levelIndex + 1 === 12) this.meta.stat('fastest_threeboss').setMinimum(36000 - Math.floor((this.tickCount || 0) / 6), -1, -1, -1);
      }
    }
    this.statAdd('total_kills', 1);
  };

  // the hero's own blows that kill (CqActor.attackOther): the morale perks
  P.metaPlayerKillBlow = function (def, sneak, critOrJudged) {
    const p = this.player;
    if (sneak) this.givePerkMoraleBonus(p.buff('morale_stealthkill'));
    if (def.has('sleep') || def.has('paralysis') || def.has('daze')) this.givePerkMoraleBonus(p.buff('morale_stunnedkill'));
    if (def.buff('judgement') > 0 || p.buff('criticalHit') > 0) {
      let n = p.buff('morale_paladinkill');
      if (p.buff('criticalHit') > 0) n *= 2;
      this.givePerkMoraleBonus(n);
    }
  };

  // CqPlayer.onStatChange
  P.metaStatCheck = function () {
    const p = this.player;
    if (!p || !this.meta) return;
    if (p.classId === 'FIGHTER' && p.stat('attack') >= 20) this.ach('ACH_FIGHTER_ATTACK20');
    if (p.classId === 'THIEF' && p.stat('speed') >= 20) this.ach('ACH_THIEF_SPEED20');
    if (p.classId === 'RANGER' && p.stat('stealth') >= 5) this.ach('ACH_RANGER_STEALTH5');
  };

  // CqPlayer.onGainAlly, called when a charm takes hold (CqActor.addTimer's
  // charm case): five allies at once. Only then, as the original: summons
  // alone don't earn it.
  P.metaGainAlly = function () {
    const p = this.player;
    if (!p || !this.meta || p.classId !== 'WIZARD') return;
    if (this.mobs.filter((m) => m !== p && m.alive && m.faction === 'player').length >= 5) this.ach('ACH_WIZARD_ALLIES');
  };

  // CqActor.addTimer, for the hero: two Rage potions at once, four good effects at once
  P.metaTimerAdded = function (a) {
    if (!a.isPlayer || !this.meta) return;
    if (!this.isAch('ACH_MISC_RAGE2') && a.timers.filter((t) => t.isItem && t.icon === 'pot_rage').length >= 2) this.ach('ACH_MISC_RAGE2');
    if (!this.isAch('ACH_MISC_FOURBUFFS')) {
      let n = 0;
      a.timers.forEach((t, i) => {
        let bad = false, sum = 0;
        for (const [k, v] of Object.entries(t.buffs)) {
          if (k === 'daze' || k === 'poison' || k === 'fire' || k === 'bleed' || k === 'vampiric') { bad = true; break; }
          sum += v;
        }
        if (sum < 0) bad = true;
        if (!bad) for (let j = 0; j < i; j++) if (a.timers[j].name === t.name) { bad = true; break; }
        if (!bad) n++;
      });
      if (n >= 4) this.ach('ACH_MISC_FOURBUFFS');
    }
  };

  // CqItem.activate, as the hero uses a spell or an item
  P.metaItemUsed = function (S, isSpell, locked) {
    const p = this.player;
    if (!this.meta) return;
    if (isSpell && !locked) this.ach('ACH_MISC_FOUNDSKILL');
    if (p.classId === 'FIGHTER' && S.id === 'BERSERK') {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const o = this.actorAt(p.x + dx, p.y + dy);
        if (o && o.alive && o.faction === 'monster') { this.ach('ACH_FIGHTER_BERSERK'); break; }
      }
    }
    if (p.classId === 'THIEF' && S.id === 'SHADOW_WALK') {
      if (this.mobs.some((m) => m.alive && m.faction !== 'player' && this.visible(m.x, m.y) && m.has('blind'))) this.ach('ACH_THIEF_NINJA');
    }
    if (isSpell) this.metaRun.skillsUsedThisArea++;
    if (p.classId === 'ALCHEMIST' && S.legendary && S.kind === 'potion') {
      const gear = Object.values(p.equip).filter((x) => x && x.legendary);
      if (gear.some((x) => x.slot === 'WEAPON') && gear.some((x) => x.slot !== 'WEAPON')) this.ach('ACH_ALCHEMIST_LEGENDARIES');
    }
  };

  // CqItem: a projectile spell's kill
  P.metaSpellKill = function (S, t, fullHp, dist) {
    const p = this.player;
    if (!this.meta) return;
    if (S.id === 'PISTOL' && fullHp && p.classId === 'ALCHEMIST') this.statAdd('alchemist_pistolkill', 1, false);
    if (S.id === 'FIREBALL' || S.id === 'ICEBOLT') {
      if (fullHp && p.classId === 'WIZARD') this.ach('ACH_WIZARD_FIREBALL');
      if (!t.has('magicMirror')) this.givePerkMoraleBonus(p.buff('morale_fireballkill'));
    }
    if (S.id === 'BOW' && p.classId === 'RANGER' && dist > 0.75 * p.visionRadius * this.visionMult()) this.ach('ACH_RANGER_BOW');
  };

  // CqBag.equipSpell: a full bar of one kind
  P.metaSpellsEquipped = function () {
    const p = this.player;
    if (p.classId === 'WIZARD' && p.spells.length && p.spells.every((s) => s && s.unholy && !s.holy)) this.ach('ACH_WIZARD_MAGICSPELLS');
    if (p.classId === 'FIGHTER' && (p.perks || []).includes('PERK_FT5') && p.spells.every((s) => s)) this.ach('ACH_FIGHTER_BUBBLINGRAGE');
  };

  // the run is over: its record goes on the high score list and into the stats
  // (CqPlayer.saveHighScoreRecord), and the score earns morale beyond your best
  P.metaRecordRun = function (rec, total, best) {
    if (!this.meta) return;
    const m = Meta.scoreMorale(total, best);
    this.metaRun.moraleEarnedScore = m;
    this.meta.addMorale(false, m + this.metaRun.moraleEarnedGold + this.metaRun.moraleEarnedKills, this.metaCtx());
    this.meta.gameCompleted(rec, total);
  };

  // GameState.endingGame: the act's last boss is down
  P.metaChapterWon = function () {
    const p = this.player, r = this.metaRun, d = this.difficulty || 0;
    if (!this.meta) return;
    if (p.classId === 'RANGER') {
      if (this.dog && this.dog.alive && !this.dog.wasResurrected) this.ach('ACH_RANGER_DOG');
    } else if (p.classId === 'CLERIC') {
      if (r.numReplaceWeapon === 0 && p.buff('consecrate') > 0) this.ach('ACH_CLERIC_CONSECRATE');
      if (p.buff('noncombatant') > 0) this.ach('ACH_CLERIC_NONCOMBATANT');
    } else if (p.classId === 'PUGILIST') {
      if (p.buff('refuse_armor') > 0 && d >= 2) this.ach('ACH_PUGILIST_ITRAVELLIGHT');
    } else if (p.classId === 'THIEF') {
      if (this.chapter === 1 && !this.loot.some((l) => !(l.kind === 'health'))) this.ach('ACH_THIEF_ACT1');
    } else if (p.classId === 'WIZARD') {
      if (this.mobs.some((m) => m.alive && m.has('enslave'))) this.ach('ACH_WIZARD_ENSLAVE');
    } else if (p.classId === 'FIGHTER') {
      if (p.talentPoints === p.level - 1 && d >= 1) this.ach('ACH_FIGHTER_LEVEL1');
    }
    if (this.chapter === 1 && d >= 1 && this.mobs.filter((m) => m.alive && m.kind === 'mob' && (m.sprite || '').startsWith('minotaur') && m.sprite !== 'minotaur_boss').length >= 2) this.ach('ACH_MISC_ACT1BOSS');
    if (this.chapter === 3 && d >= 2 && r.skillsUsedThisArea === 0) this.ach('ACH_MISC_ACT3BOSS');
    if (d >= 2 && r.totalDamageTaken === 0) this.ach('ACH_MISC_UNTOUCHED_SCD');
    this.givePerkMoraleBonus(p.buff('morale_levelclear'));
    // a sample vial carried to the end of the act counts too (GameState.checkForAlchemistVial)
    const k = p.belt.findIndex((b) => b && b.row && b.row.Effect === 'samplevial');
    if (k >= 0) {
      this.recordVial(p.belt[k]);
      p.belt[k] = null;
    }
  };

  // a blood sample from a boss, toward the Alchemist (CqActor.recordAlchemistVialUse)
  P.recordVial = function (vial) {
    if (!this.meta) return;
    if ((vial.vialIndex ?? 0) >= this.meta.vials) this.meta.recordAlchemistVial();
    const n = Math.min(5, this.meta.vials);
    if (n >= 5) this.msg(this.db.str('NOTIFY_BLOODSAMPLE_LAST', 'That is the last one I need!'));
    this.msg(this.db.str('NOTIFY_BLOODSAMPLE', 'Blood sample collected') + ` (${n}/5)`);
  };
}
