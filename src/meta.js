// Meta progression, ported from the original's data/metagame: play stats kept
// by class, act and difficulty (PlayStatTracker, PlayStatRecord,
// PlayStatMatrixing), achievements tested against them (Achievements,
// AchievementRecord, PlayStatListener), challenge ranks earned by clearing
// achievements (ChallengeRanks), morale and the unlocks it buys
// (MoraleUnlocks), and kills by monster type (KillTracker). It lives across
// runs in the browser's storage.
import { getJson, setJson } from './store.js';

// PlayStat, in the original's enum order (its index drives the matrixing)
export const STATS = ['none', 'streak_current', 'streak_current_ordered', 'streak_best', 'streak_best_ordered', 'total_kills', 'total_plays', 'total_deaths', 'total_clears', 'total_gold_collected', 'total_usd_cents_spent', 'total_morale_bought', 'total_morale_earned', 'total_classes_unlocked', 'total_perks_unlocked', 'total_gear_unlocked', 'total_playtime', 'total_100percent_explore', 'furthest_area', 'fastest_clear', 'highest_score', 'highest_xplevel', 'cleric_magic_burn', 'wizard_leech', 'ranger_doglink', 'alchemist_pistolkill', 'fastest_threeboss', 'tower_bosses_killed', 'total_perk1_plays', 'total_perk2_plays', 'total_perk3_plays', 'total_perk4_plays', 'total_gear1_plays', 'total_gear2_plays', 'total_gear3_plays', 'total_gear4_plays', 'vials', 'total_achievements', 'highest_challenge_rank'];
const NOT_BY_CLASS = new Set([1, 3, 10, 11, 12, 13, 16, 22, 23, 24, 25, 26, 27, 36, 37, 38]);
const NOT_BY_ACT = new Set([2, 4, 10, 11, 12, 13, 14, 15, 16, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38]);
const NOT_BY_DIFF = new Set([10, 11, 12, 13, 14, 15, 16, 20, 22, 23, 24, 25, 26, 27, 36, 37, 38]);

class StatRecord {
  constructor(meta, name, saved) {
    const i = STATS.indexOf(name);
    this.meta = meta;
    this.name = name;
    this.byClass = !NOT_BY_CLASS.has(i);
    this.byAct = !NOT_BY_ACT.has(i);
    this.byDiff = !NOT_BY_DIFF.has(i);
    const n = this.classes() * this.acts() * this.diffs();
    this.a = saved && saved.length === n ? saved.slice() : new Array(n).fill(0);
  }
  diffs() { return this.byDiff ? 3 : 1; }
  classes() { return this.byClass ? 8 : 1; }
  acts() { return this.byAct ? 5 : 1; }
  idxDiff(i) { return i % this.diffs(); }
  idxClass(i) { return Math.floor(i / (this.diffs() * this.acts())); }
  idxAct(i) { return Math.floor(i / this.diffs()) % this.acts(); }
  // -1 means any
  strict(i, c, a, d) {
    return (!this.byClass || c === -1 || c === this.idxClass(i)) && (!this.byAct || a === -1 || a === this.idxAct(i)) && (!this.byDiff || d === -1 || d === this.idxDiff(i));
  }
  // 0 means any class or act; difficulty means at least
  loose(i, c, a, d) {
    return (!this.byClass || c === 0 || c === this.idxClass(i)) && (!this.byAct || a === 0 || a === this.idxAct(i)) && (!this.byDiff || d <= this.idxDiff(i));
  }
  addValue(v, c, a, d) {
    for (let i = 0; i < this.a.length; i++) if (this.strict(i, c, a, d)) this.a[i] += v;
    this.meta.statChanged(this);
  }
  setMinimum(v, c, a, d) {
    for (let i = 0; i < this.a.length; i++) if (this.strict(i, c, a, d) && this.a[i] < v) this.a[i] = v;
    this.meta.statChanged(this);
  }
  reset() {
    this.a.fill(0);
    this.meta.statChanged(this);
  }
  totalStrict(c, a, d) {
    let t = 0;
    for (let i = 0; i < this.a.length; i++) if (this.strict(i, c, a, d)) t += this.a[i];
    return t;
  }
  total(c, a, d) {
    let t = 0;
    for (let i = 0; i < this.a.length; i++) if (this.loose(i, c, a, d)) t += this.a[i];
    return t;
  }
  highest(c, a, d) {
    let t = 0;
    for (let i = 0; i < this.a.length; i++) if (this.loose(i, c, a, d) && this.a[i] > t) t = this.a[i];
    return t;
  }
  anyNonZero(c, a, d) {
    for (let i = 0; i < this.a.length; i++) if (this.loose(i, c, a, d) && this.a[i] > 0) return true;
    return false;
  }
  countAtLeast(c, a, d, v) {
    let t = 0;
    for (let i = 0; i < this.a.length; i++) if (this.loose(i, c, a, d) && this.a[i] >= v) t++;
    return t;
  }
  copyHighest(to) {
    if (to.a.length !== this.a.length) return;
    for (let i = 0; i < this.a.length; i++) if (this.a[i] > to.a[i]) to.a[i] = this.a[i];
    this.meta.statChanged(to);
  }
}

export class Meta {
  constructor(db) {
    this.db = db;
    this.toasts = [];
    this.onToast = null;
    const s = getJson('meta', null) || {};
    this.morale = s.morale || 0;
    this.unlocks = s.unlocks || '|';
    this.vials = s.vials || 0;
    this.unlockAll = !!s.unlockAll;
    this.kills = s.kills || {};
    this.stats = new Map(STATS.map((n) => [n, new StatRecord(this, n, s.stats && s.stats[n])]));
    this.classIdx = new Map(db.classes.map((r) => [r.ID, r.PackID]));
    const cleared = new Set(s.achievements || []);
    // GameMode 0 is every edition, 1 the morale edition (this one)
    this.achs = db.achievements.filter((r) => r.GameMode === 0 || r.GameMode === 1).map((r) => ({
      row: r, id: r.ID, rank: r.Rank, morale: r.Morale, perkUnlock: r.PerkUnlock, cleared: cleared.has(r.ID),
      cls: r.FilterClass ? this.classIdx.get(r.FilterClass) || 0 : 0, act: r.FilterAct, diff: r.FilterDifficulty, test: r.StatTestType,
    }));
    this.ranks = db.achievementRanks.map((r) => ({ row: r, special: r.IsSpecial === 1, passed: false, completed: false, count: 0 }));
    for (const a of this.achs) if (a.rank > 0 && this.ranks[a.rank - 1]) this.ranks[a.rank - 1].count++;
    this.highestRank = 0;
    this.loading = true;
    // Achievements.init: count, ranks, then anything already earned
    if (!this.vials && this.isUnlocked('ALCHEMIST', true)) this.vials = 100;
    this.stat('vials').setMinimum(this.vials, 0, 0, 0);
    this.uploadAchievementCount();
    for (let r = 1; r <= this.ranks.length; r++) this.checkRank(r, false);
    for (const a of this.achs) {
      if (!a.cleared) this.checkAchievement(a);
      else this.processUnlocks(a);
    }
    this.loading = false;
    this.save();
  }

  save() {
    if (this.loading) return;
    const stats = {};
    for (const [n, r] of this.stats) if (r.a.some((v) => v)) stats[n] = r.a;
    setJson('meta', {
      morale: this.morale, unlocks: this.unlocks, vials: this.vials, unlockAll: this.unlockAll, kills: this.kills,
      achievements: this.achs.filter((a) => a.cleared).map((a) => a.id), stats,
    });
  }

  stat(name) {
    return this.stats.get(name);
  }

  classStatIdx(id) {
    return this.classIdx.get(id) || 0;
  }

  // ---- achievements ----
  statChanged(rec) {
    if (this.inCheck) return;
    for (const a of this.achs) if (!a.cleared && (a.row.Stat1 === rec.name || a.row.Stat2 === rec.name)) this.checkAchievement(a);
    this.save();
  }

  // PlayStatListener.calcStatProgress
  progressOf(a, statName, current = false) {
    if (!statName || statName === 'none') return 0;
    if (current && statName === 'streak_best') statName = 'streak_current';
    else if (current && statName === 'streak_best_ordered') statName = 'streak_current_ordered';
    const r = this.stat(statName);
    if (!r) return 0;
    const c = a.cls, act = a.act, d = a.diff;
    const classesIn = (aa) => { let n = 0; for (let k = 1; k < 8; k++) if (r.anyNonZero(k, aa, d)) n++; return n; };
    switch (a.test) {
      case 0: return r.total(c, act, d);
      case 1: return r.highest(c, act, d);
      case 2: return r.countAtLeast(c, act, d, 1);
      case 3: { let n = 0; for (let k = 1; k < 8; k++) if (r.anyNonZero(k, act, d)) n++; return n; }
      case 4: { let n = 0; for (let k = 1; k < 4; k++) if (r.anyNonZero(c, k, d)) n++; return n; }
      case 5: { let n = 0; for (let k = 1; k < 4; k++) if (classesIn(k) === 7) n++; return n; }
      case 6: { let n = 0; for (let k = 1; k < 4; k++) n = Math.max(n, classesIn(k)); return n; }
      case 7: { let t = 0, lo = 7; for (let k = 1; k < 4; k++) { const n = classesIn(k); lo = Math.min(lo, n); t += n; } return t - lo; }
      case 8: { let t = 0; for (let k = 1; k < 4; k++) t += classesIn(k); return t; }
      case 9: { let n = 0; for (let k = 0; k < 3; k++) if (r.anyNonZero(c, act, k)) n = k + 1; return n; }
      case 10: { let n = 0; for (let k = 0; k < 3; k++) { let m = 0; for (let q = 1; q < 4; q++) if (r.anyNonZero(c, q, k)) m++; if (m === 3) n = k + 1; } return n; }
      case 11: { let n = 0; for (let k = 1; k < 4; k++) n = Math.max(n, r.highest(c, k, d)); return n; }
      default: return 0;
    }
  }

  checkAchievement(a) {
    if (a.cleared || !a.row.Stat1) return;
    this.inCheck = true;
    const ok = this.progressOf(a, a.row.Stat1) >= a.row.Stat1Threshold && (!a.row.Stat2 || this.progressOf(a, a.row.Stat2) >= a.row.Stat2Threshold);
    this.inCheck = false;
    if (ok) this.processCompletion(a);
  }

  // progress toward an achievement, for the list (Achievements.getAchievementProgress)
  achievementProgress(a, current = false) {
    let t = 0;
    if (a.row.Stat1) t += Math.min(this.progressOf(a, a.row.Stat1, current), a.row.Stat1Threshold);
    if (a.row.Stat2) t += Math.min(this.progressOf(a, a.row.Stat2, current), a.row.Stat2Threshold);
    return t;
  }

  achievementThreshold(a) {
    return (a.row.Stat1 ? a.row.Stat1Threshold : 0) + (a.row.Stat2 ? a.row.Stat2Threshold : 0);
  }

  completeAchievement(id) {
    const a = this.achs.find((x) => x.id === id);
    if (a && !a.cleared) this.processCompletion(a);
  }

  processCompletion(a) {
    a.cleared = true;
    if (a.rank > 0) {
      this.toast({ kind: 'achievement', id: a.id, sprite: a.row.SpriteIndex, morale: a.morale });
      this.checkRank(a.rank, true);
    }
    if (a.morale > 0) {
      this.addMorale(false, a.morale, this.runCtx);
      if (this.metaRun) this.metaRun.moraleEarnedAchievements += a.morale;
    }
    if (a.rank > 0) this.uploadAchievementCount();
    this.processUnlocks(a);
    this.save();
  }

  // in the morale edition only unranked achievements unlock things (acts, the Tower, the Alchemist)
  processUnlocks(a) {
    if (a.rank === 0 && a.perkUnlock) this.buyUnlock(0, a.perkUnlock);
  }

  countAchievements() {
    return this.achs.filter((a) => a.rank > 0 && a.cleared).length;
  }

  uploadAchievementCount() {
    this.stat('total_achievements').setMinimum(this.countAchievements(), 0, 0, 0);
  }

  achievementPercentage() {
    const ranked = this.achs.filter((a) => a.rank > 0);
    return ranked.length ? Math.floor((100 * ranked.filter((a) => a.cleared).length) / ranked.length) : 0;
  }

  // ---- challenge ranks ----
  checkRank(r, live) {
    const k = r - 1;
    const R = this.ranks[k];
    if (!R) return;
    const n = this.achs.filter((a) => a.rank === r && a.cleared).length;
    if (k > 0 && !this.ranks[k - 1].passed) return;
    if ((R.special && n >= 1) || n >= 2) {
      if (!R.passed) this.completeRank(r, live);
      if (R.special || n === R.count) R.completed = true;
    }
  }

  completeRank(r, live) {
    const R = this.ranks[r - 1];
    R.passed = true;
    if (r > this.highestRank) this.highestRank = r;
    if (live) {
      const m = R.row.Morale;
      if (m > 0) {
        this.addMorale(false, m, this.runCtx);
        if (this.metaRun) this.metaRun.moraleEarnedAchievements += m;
      }
      this.toast({ kind: 'rank', id: 'RANK' + r, rank: r, morale: m });
    }
    this.checkRank(r + 1, live);
    this.stat('highest_challenge_rank').setMinimum(r, 0, 0, 0);
  }

  // ---- morale and unlocks ----
  isUnlocked(id, strict = false) {
    return (!strict && this.unlockAll) || this.unlocks.includes('|' + id + '|');
  }

  buyUnlock(cost, id) {
    if (this.isUnlocked(id, true)) return;
    this.unlocks += id + '|';
    this.morale -= cost;
    this.save();
    this.notifyUnlock(id);
  }

  // Achievements.notifyUnlock: the unlock counts, and the unlock's own achievement
  notifyUnlock(id) {
    if (id.startsWith('PERK_')) {
      const perks = new Array(8).fill(0), gear = new Array(8).fill(0);
      for (const r of this.db.perks) {
        if (r.MoraleStatus !== 0 && r.MoraleStatus !== 1) continue;
        if (r.Cost > 0 && this.isUnlocked(r.ID, true)) {
          const c = this.classStatIdx(r.ClassID);
          if (String(r.Slot) === '1') gear[c]++;
          else perks[c]++;
        }
      }
      for (let c = 1; c < 8; c++) {
        this.stat('total_perks_unlocked').setMinimum(perks[c], c, 0, 0);
        this.stat('total_gear_unlocked').setMinimum(gear[c], c, 0, 0);
      }
    } else {
      let n = 0;
      for (const r of this.db.classes) if (r.Cost === 0 || this.isUnlocked(r.ID, true)) n++;
      this.stat('total_classes_unlocked').setMinimum(n, 0, 0, 0);
    }
    this.completeAchievement('ACH_' + id + '_UNLOCK');
  }

  addMorale(bought, n, ctx) {
    this.morale += n;
    if (bought) this.stat('total_morale_bought').addValue(n, 0, 0, 0);
    if (ctx) this.stat('total_morale_earned').addValue(n, ctx.cls, ctx.act, ctx.diff);
    else this.stat('total_morale_earned').addValue(n, 0, 0, 0);
    this.save();
  }

  payMorale(n) {
    this.morale = Math.max(0, this.morale - n);
    this.save();
  }

  // MoraleUnlocks.calculateMoraleBonus: +5 more each time the running total crosses a step
  static moraleBonus(n, sofar, difficulty) {
    let step = 0;
    if (difficulty === 0) return n;
    if (difficulty === 1) step = 55;
    else if (difficulty === 2) step = 25;
    let k = sofar;
    while (Math.floor(k / step) !== Math.floor((sofar + n + 5) / step)) {
      k += step;
      n += 5;
    }
    return n;
  }

  // MoraleUnlocks.calcNewScoreMorale: 5 morale per 100 points beyond your best
  static scoreMorale(score, best) {
    const b = 5 * Math.floor(Math.max(0, best / 100));
    const s = 5 * Math.floor(Math.max(0, score / 100));
    return Math.max(0, s - b);
  }

  recordAlchemistVial() {
    this.vials++;
    if (this.vials >= 5) {
      this.vials = 100;
      this.buyUnlock(0, 'ALCHEMIST');
    }
    this.stat('vials').setMinimum(this.vials, 0, 0, 0);
    this.save();
  }

  recordKill(type) {
    this.kills[type] = (this.kills[type] || 0) + 1;
    if (type.startsWith('tb_')) this.stat('tower_bosses_killed').setMinimum(Object.keys(this.kills).filter((k) => k.startsWith('tb_')).length, -1, -1, -1);
    this.save();
  }

  // PlayStatTracker.notifyGameCompleted
  gameCompleted(rec, score) {
    const c = this.classStatIdx(rec.classId);
    const act = rec.tower ? 4 : rec.chapter;
    // ours: Act 4 (beta) stays out of the clears, deaths and streaks the
    // original's achievements are tested against
    if (act > 4) {
      this.save();
      return;
    }
    if (rec.finished) {
      this.stat('total_clears').addValue(1, c, act, rec.difficulty);
      this.stat('fastest_clear').setMinimum(36000 - Math.floor(rec.ticks / 6), c, act, rec.difficulty);
      const cur = this.stat('streak_current');
      for (let d = 0; d <= rec.difficulty; d++) {
        cur.addValue(1, 0, 0, d);
        cur.addValue(1, 0, act, d);
      }
      const ord = this.stat('streak_current_ordered');
      for (let d = 0; d <= rec.difficulty; d++) if (ord.totalStrict(c, 0, d) === act - 1) ord.addValue(1, c, 0, d);
      cur.copyHighest(this.stat('streak_best'));
      ord.copyHighest(this.stat('streak_best_ordered'));
    } else {
      this.stat('total_deaths').addValue(1, c, act, rec.difficulty);
      if (act !== 4) {
        this.stat('streak_current').reset();
        this.stat('streak_current_ordered').reset();
      }
    }
    this.stat('highest_score').setMinimum(score, c, act, rec.difficulty);
    this.save();
  }

  toast(t) {
    this.toasts.push(t);
    if (this.onToast) this.onToast(t);
  }

  // ---- switches ----
  setUnlockAll(on) {
    this.unlockAll = !!on;
    this.save();
  }

  // every purchase undone; what achievements unlocked (acts, the Tower, the
  // Alchemist by vials) comes straight back
  relockAll() {
    this.unlockAll = false;
    // what was bought is refunded
    for (const id of this.unlocks.split('|').filter(Boolean)) {
      const c = this.db.classes.find((r) => r.ID === id);
      const p = this.db.perks.find((r) => r.ID === id);
      if (c && c.MoraleUnlock === 1) this.morale += c.Cost;
      else if (p) this.morale += p.Cost;
    }
    this.unlocks = '|';
    for (const a of this.achs) if (a.cleared) this.processUnlocks(a);
    this.save();
  }
}
