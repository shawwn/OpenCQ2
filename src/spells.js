// Spells, consumables and timed effects, following the original game's rules:
// how an activation picks its targets, rolls resistance and damage, applies
// buffs and special effects, and what happens when a timed effect ends.
import { R } from './rng.js';
import { hitChance, critChance, resistChance, biasedRange, statFactor } from './rules.js';
import { isPercentStat, isFlagStat } from './loot.js';
import { weaponKindFor } from './sprites.js';
import { towerPack } from './tower.js';

const AP_TURN = 60;
const FOREVER = 2147483647;
const compoundPct = (x) => Math.floor((100 * x) / (100 + x));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const PHYSICAL_RANGED = new Set(['CHAKRAM', 'BOW', 'BOW_POISON', 'FIREBREATH']);

export function installSpells(Game) {
  const P = Game.prototype;

  // ---------- describing what is being used ----------
  // A spell or consumable reduced to the fields the activation rules read.
  P.srcFromSpell = function (s, owner) {
    const row = s.row;
    const T = row.Target;
    // the difficulty's duration scale is set on the spells the player finds,
    // buys or learns (CqSpellFactory's flag), not a monster's own, a
    // polymorph's borrowed ones or the dog's
    const playerOwned = !!owner && (owner.isPlayer || owner.kind === 'dog') && !s.intrinsic;
    const buffs = [];
    for (const [b, v] of [[row.Buff1, row.Buff1Val], [row.Buff2, row.Buff2Val], [row.Buff3, row.Buff3Val]]) if (b) buffs.push([b, v]);
    return {
      id: s.id, name: s.name, sprite: s.sprite, isSpell: true, spell: s,
      magical: s.magical, holy: s.holy, unholy: s.unholy,
      targetsOther: T === 1 || T === 3 || T === 5, targetsEmptyTile: T === 2 || T === 3,
      targetsAdjacent: T === 4, targetsAlly: T === 5, targetsArea: T === 6, noActivation: T === 7,
      range: s.range, aoe: s.aoe,
      duration: playerOwned ? Math.floor((row.Duration || 0) * this.diff.spellDur) : row.Duration || 0,
      buffs, effect: row.Effect || '', effectVal: parseInt(row.EffectVal, 10) || 0,
      damageMin: 0, damageMax: 0, consumable: false, required: s.required,
    };
  };

  P.srcFromItem = function (it) {
    const row = it.row;
    const T = row.Target;
    const buffs = [];
    let dmin = 0, dmax = 0;
    for (const [b, v] of [[row.Buff1, row.Buff1Val], [row.Buff2, row.Buff2Val]]) {
      if (!b) continue;
      if (b === 'damageMin') dmin = v;
      else if (b === 'damageMax') dmax = v;
      else buffs.push([b, v]);
    }
    return {
      id: it.id, name: it.name, sprite: it.sprite, isSpell: false, item: it,
      magical: false, holy: false, unholy: false,
      targetsOther: T === 1 || T === 3 || T === 5, targetsEmptyTile: T === 2 || T === 3,
      targetsAdjacent: T === 4, targetsAlly: T === 5, targetsArea: T === 6, noActivation: T === 7,
      range: 99, aoe: 0.1 * (row.AoE || 0),
      duration: Math.floor((row.Duration || 0) * this.diff.itemDur),
      buffs, effect: row.Effect || '', effectVal: parseInt(row.EffectVal, 10) || 0,
      damageMin: dmin, damageMax: dmax, consumable: true, required: 0,
    };
  };

  // 'self' activates at once, anything else needs a tap on the map
  P.srcTargetKind = function (S) {
    if (S.targetsAdjacent) return 'adjacent';
    if (S.targetsOther || S.targetsArea || S.targetsEmptyTile) return 'pick';
    return 'self';
  };

  // The original pulls a target beyond range back toward the caster.
  P.clampToRange = function (p, S, x, y) {
    if (!S.isSpell) return [x, y];
    let d = dist(x, y, p.x, p.y);
    if (d <= S.range) return [x, y];
    let fx = p.x + 1.05 * (S.range / d) * (x - p.x), fy = p.y + 1.05 * (S.range / d) * (y - p.y);
    while (d > S.range) {
      fx = 0.95 * fx + 0.05 * p.x;
      fy = 0.95 * fy + 0.05 * p.y;
      d = dist(Math.round(fx), Math.round(fy), p.x, p.y);
    }
    return [Math.round(fx), Math.round(fy)];
  };

  // What tapping (x, y) would do for the player: {victim} or {point}, or null.
  P.resolvePlayerTarget = function (S, x, y, clamp = true) {
    const p = this.player;
    if (S.targetsAdjacent) {
      if (Math.abs(x - p.x) + Math.abs(y - p.y) !== 1) return null;
      const a = this.actorAt(x, y);
      return a ? { victim: a } : null;
    }
    if (clamp) [x, y] = this.clampToRange(p, S, x, y);
    else if (S.isSpell && dist(x, y, p.x, p.y) > S.range) return null;
    if (!this.map.inb(x, y)) return null;
    const a = this.actorAt(x, y);
    if (!this.visible(x, y)) return null;
    // a flier may also blink out over open air (as GameUI's targeting)
    const flyTo = S.effect === 'teleport' && p.buff('flight') > 0 && this.map.flyable(x, y);
    if (!a && S.targetsEmptyTile && (this.map.passable(x, y) || flyTo) && this.map.get(x, y) !== 'doorClosed') return { point: [x, y] };
    if (a && (S.targetsOther || S.targetsArea)) {
      const seeInvis = p.buff('detectDanger') > 0 || this.hasSpy(this.spyGroup(a), 'seeInvisible');
      if ((a !== p || S.targetsArea) && (a.faction !== 'monster' || !a.has('invisible') || seeInvis)) return { victim: a };
    }
    return null;
  };

  // ---------- spell damage ----------
  P.spellDamageRange = function (id, user, extra = 0) {
    const rows = this.db.spellDamage.get(id);
    const out = { start: 0, end: 0 };
    if (!rows) return out;
    let lvl;
    if (user.isPlayer) {
      const stat = rows[0].Stat;
      lvl = stat && stat !== 'none' ? user.buff(stat) : 0;
    } else lvl = Math.floor((this.isTower ? 0.2 : 0.33) * this.refLevel());
    lvl += extra; // the talent card's look ahead, as getSpellDamageByLevel
    let best = -1;
    for (const r of rows) {
      if (r.Level > best && r.Level <= lvl) {
        out.start = r.DamageMin;
        out.end = r.DamageMax;
        best = r.Level;
      }
    }
    // beyond the table, keep growing at the last step's rate
    if (lvl > best) {
      const prev = rows.find((r) => r.Level === best - 1);
      if (prev) {
        const a = out.start / prev.DamageMin, b = out.end / prev.DamageMax;
        out.start = Math.round(out.start * Math.pow(a, lvl - best));
        out.end = Math.round(out.end * Math.pow(b, lvl - best));
      }
    }
    if (user.kind === 'mob') {
      const tier = user.tier || 0;
      out.start = Math.round(out.start * (1 + 0.6 * tier));
      out.end = Math.round(out.end * (1 + 0.6 * tier));
    }
    return out;
  };

  P.weaplessAttack = function (a) {
    let atk = a.stat('attack');
    const w = a.equip && a.equip.WEAPON;
    if (w && w.buffs.attack) atk -= w.buffs.attack;
    return atk;
  };

  // ---------- activation ----------
  // Uses a spell or consumable. Returns false if it could not be used.
  P.activate = function (user, S, victim = null, point = null) {
    const p = this.player;
    const eff = S.effect;
    if (eff === 'charge' && victim && victim !== user && this.findChargeLocation(user, victim) < 0) {
      if (user.isPlayer) this.msg(Math.abs(user.x - victim.x) + Math.abs(user.y - victim.y) === 1 ? this.db.str('NOTIFY_CHARGE_FAIL2', "I'm too close!") : this.db.str('NOTIFY_CHARGE_FAIL', "I can't reach that."));
      return false;
    }
    if (eff === 'elemental_pact' && user.isPlayer && p.gold < S.effectVal) {
      this.msg(this.db.str('NOTIFY_PACT_FAIL', 'I cannot pay the toll!'));
      return false;
    }
    if (eff === 'recruit') {
      if (victim && this.factionOf(victim) === 'player') {
        this.msg(this.db.str('NOTIFY_RECRUIT_FAIL3', 'They already work for me!'));
        return false;
      }
      const cost = victim ? this.recruitmentCost(victim) : 0;
      if (cost === 0) {
        this.msg(this.db.str('NOTIFY_RECRUIT_FAIL1', "I can't recruit this."));
        return false;
      }
      if (cost > p.gold) {
        this.msg(this.db.str('NOTIFY_RECRUIT_FAIL2', "I can't afford this recruitment."));
        return false;
      }
    }
    if (eff === 'samplevial' && !(victim && victim.kind === 'mob' && victim.isBoss)) {
      this.msg(this.db.str('NOTIFY_BLOODSAMPLE_FAIL', 'This enemy is not strong enough to interest the Alchemist.'));
      return false;
    }
    if (user.isPlayer && eff !== 'teleport' && eff !== 'charge') this.breakWindrunner(user);
    const fx = victim ? victim.x : point ? point[0] : user.x;
    if (fx !== user.x) user.facing = Math.sign(fx - user.x);
    user.justActed = true;
    this.events.push({ type: 'cast', a: user, s: S, x: victim ? victim.x : point ? point[0] : user.x, y: victim ? victim.y : point ? point[1] : user.y });
    // (ours: the original names nothing as it's cast) the skill's name over its
    // caster, but not for the monsters' few skills that have no name in the
    // game's text (a raptor's or a dragonling's leap, a boss's throw or
    // summons), which would show their bare ID
    if (S.isSpell) {
      if (this.db.strings.has(S.id)) this.float(user, S.name, '#d7b8ff');
    } else this.float(user, S.name, '#9be7ff');
    // clerics pay in blood for unholy magic
    if (user.isPlayer && user.classId === 'CLERIC' && S.isSpell && S.unholy && eff !== 'wrath_of_god') {
      this.events.push({ type: 'sfx', name: 'player_hit' });
      this.damage(user, user, 2, { self: true });
      if (user.alive && user.totalHp > 0) this.addTimer(user, { name: this.db.str('BUFF_MAGICBURN', 'Magic Burn'), ticks: 50, buffs: { life: -2 } });
      this.statAdd('cleric_magic_burn', 1, false);
    }
    let reflected = false;
    if (victim && victim.has('spellReflect')) reflected = true;
    if (S.isSpell && !S.magical) reflected = false;
    const range = this.spellDamageRange(S.id, user);
    if (S.damageMin !== 0 && S.damageMax !== 0) {
      range.start = S.damageMin;
      range.end = S.damageMax;
    }
    const aoe = S.aoe;
    const selfAoe = !victim && !S.targetsArea && !S.targetsOther && !S.targetsEmptyTile && aoe > 0.5;
    if (selfAoe) victim = user;
    const ctx = { S, user, victim, impacts: [], reflected, bounced: false };
    if (victim && (S.targetsArea || S.targetsAdjacent || S.targetsOther || selfAoe)) {
      const c = reflected ? user : victim;
      const r = Math.ceil(aoe);
      for (let x = c.x - r; x <= c.x + r; x++)
        for (let y = c.y - r; y <= c.y + r; y++) {
          if ((x - c.x) ** 2 + (y - c.y) ** 2 > aoe * aoe + 0.001) continue;
          const a = this.actorAt(x, y);
          if (!a || (a === user && selfAoe) || ctx.impacts.some((im) => im.target === a)) continue;
          ctx.impacts.push(this.rollImpact(user, S, victim, a, range));
        }
    }
    if (S.targetsArea) {
      if (point) this.useAt(user, S, point);
      else {
        this.breakInvisible(user);
        this.useOn(ctx);
        this.completeUseOn(ctx);
      }
    } else if ((S.targetsOther || S.targetsAdjacent) && victim) {
      if (S.id !== 'RIPOSTE') this.breakInvisible(user);
      // what follows lands when the projectile does, as the original's completeUseOn
      this.events.push({ type: 'flyStart', a: user, v: victim, s: S });
      this.useOn(ctx);
      this.completeUseOn(ctx);
      this.events.push({ type: 'flyEnd' });
    } else if (S.targetsEmptyTile && point) {
      this.useAt(user, S, point);
    } else if (selfAoe) {
      ctx.victim = null;
      this.useOn(ctx);
      this.completeUseOn(ctx);
    } else {
      const lo = range.start, hi = range.end;
      let mult = 1;
      if (user.buff('reduceDamage') > 0 || user.buff('frenzyResistFlag') > 0) {
        mult = (100 - user.buff('reduceDamage')) / 100;
        if (user.buff('frenzyResistFlag') > 0) mult *= (100 - compoundPct(user.buff('frenzyResist'))) / 100;
      }
      const dmg = biasedRange(Math.ceil(lo * mult), Math.floor(hi * mult), 2, () => R.next());
      ctx.impacts.push({ target: user, resisted: false, damage: dmg, crit: false });
      this.useOn(ctx);
      this.completeUseOn(ctx);
    }
    if (S.consumable) {
      const en = user.buff('energize');
      if (en > 0) this.heal(user, en, false);
    }
    if (S.required > 0 && S.spell) {
      const sfx = S.id === 'BOW' || S.id === 'BOW_POISON' ? 'combat_bow_fire' : S.id === 'PISTOL' ? (R.next() < 0.5 ? 'combat_gun_fire1' : 'combat_gun_fire2') : 'spellcast';
      this.events.push({ type: 'sfx', name: sfx });
      this.exhaustSpell(user, S.spell);
    } else if (!S.isSpell) this.events.push({ type: 'sfx', name: S.id === 'CHAKRAM' ? 'combat_bow_fire' : 'spellequipped' });
    return true;
  };

  // Resistance, misses and damage for one actor caught by an activation.
  P.rollImpact = function (user, S, victim, a, range) {
    const im = { target: a, resisted: false, damage: 0, crit: false };
    let res = a.stat('spellResist') - user.buff('antiSpellResist');
    // ours: your Willpower carries to the Wisps you've formed
    if (user.kind === 'mob' && user.mobId === 'Wisp' && this.player && user !== this.player && this.factionOf(user) === this.factionOf(this.player)) res -= this.player.buff('antiSpellResist');
    if (a.isPlayer && this.hasSpy(this.spyGroup(user), 'spellResist')) res += 2;
    let pct = resistChance(res);
    if (a.kind === 'mob') pct += this.diff.enemyResist;
    im.resisted = R.next() * 100 < pct;
    if (a.has('spellReflect')) im.resisted = true;
    if (!S.isSpell || !S.magical || this.factionOf(user) === this.factionOf(victim)) {
      im.resisted = false;
      if (a.isPlayer && this.hasSpy(this.spyGroup(user), 'spellDodge')) im.resisted = true;
      if (PHYSICAL_RANGED.has(S.id)) {
        let atk = this.weaplessAttack(user), dfn = a.stat('defense');
        if (user.isPlayer && this.hasSpy(this.spyGroup(a), 'attack')) atk += 3;
        else if (a.isPlayer && this.hasSpy(this.spyGroup(user), 'defense')) dfn += 3;
        if (100 * R.next() > hitChance(atk + 5, dfn) + user.buff('bow_hit_bonus')) im.resisted = true;
      }
    }
    let mult = 1;
    if (a.buff('reduceDamage') > 0) mult *= (100 - a.buff('reduceDamage')) / 100;
    if (a.buff('frenzyResistFlag') > 0) mult *= (100 - compoundPct(a.buff('frenzyResist'))) / 100;
    if (S.id === 'PISTOL') {
      let atk = this.weaplessAttack(user), dfn = a.stat('defense');
      if (user.isPlayer && this.hasSpy(this.spyGroup(a), 'attack')) atk += 3;
      else if (a.isPlayer && this.hasSpy(this.spyGroup(user), 'defense')) dfn += 3;
      if (100 * R.next() < critChance(atk, dfn)) {
        mult *= 2.5;
        im.crit = true;
      }
    }
    im.damage = biasedRange(Math.ceil(range.start * mult - 0.001), Math.floor(range.end * mult + 0.001), 2, () => R.next());
    if (a.isPlayer && a.buff('charm_protect') > 0 && im.damage >= a.totalHp) {
      im.resisted = true;
      this.shatterLoversNecklace(a, user);
    }
    return im;
  };

  P.shatterLoversNecklace = function (p, src) {
    for (const sl of ['JEWELRY', 'WEAPON', 'ARMOR', 'HAT', 'GLOVES', 'SHOES']) {
      const it = p.equip && p.equip[sl];
      if (!it || !it.buffs.charm_protect) continue;
      delete p.equip[sl];
      this.float(p, this.db.str('POPUP_NECKLACE', 'Necklace Shattered'), '#ffe040');
      if (src && src.faction === 'monster') {
        this.events.push({ type: 'sfx', name: 'spellcast' });
        this.addTimer(src, { name: this.db.str('TIMER_CHARM', 'Charm'), ticks: R.int(90, 120), buffs: { charm: 1 } });
      }
      return true;
    }
    return false;
  };

  // Timers and special effects land on everyone not resisting.
  P.useOn = function (ctx) {
    const { S, user } = ctx;
    for (const im of ctx.impacts) {
      const t = im.target;
      if (!im.resisted) {
        if (S.buffs.length && S.duration > -1) {
          let ticks = S.duration;
          if (!S.isSpell) ticks = Math.round((ticks * (100 + user.buff('effect_duration'))) / 100);
          if (S.id === 'SHADOW_WALK' || S.id === 'SHADOW_MASTERY') {
            const ext = user.buff('shadowwalk_duration');
            if (ext > 0) ticks = Math.floor((ticks * (100 + ext)) / 100);
          }
          const buffs = {};
          for (const [b, v] of S.buffs) buffs[b] = (buffs[b] || 0) + v;
          const ok = this.addTimer(t, { name: S.name, ticks, buffs, icon: S.sprite, isItem: !S.isSpell, magical: S.isSpell && S.magical, spellId: S.id, source: user });
          if (!ok) {
            im.resisted = true;
            continue;
          }
        }
        if (S.effect) {
          if (S.effect === 'dispel' && t.has('magicMirror')) t.ghost = true;
          else this.applyEffect(user, S, S.effect, S.effectVal, t === user ? null : t);
        }
      }
      if (S.id !== 'SPYGLASS' && t.alive && t.kind === 'mob' && user.faction !== t.faction) {
        if (t.isMerchant) {
          if (S.id !== 'CHARM_MONSTER') this.makeHostile(t, false);
        } else if (!t.has('sleep')) this.alert(t, user, true);
        if (!t.has('fear') && !t.has('blind') && !t.has('sleep')) this.huntTo(t, user.x, user.y, user, true);
      }
    }
  };

  P.useAt = function (user, S, point) {
    if (S.effect) this.applyEffectAt(user, S, S.effect, S.effectVal, point[0], point[1], S.duration);
    this.events.push({ type: 'spellBurst', x: point[0], y: point[1], s: S });
  };

  // Damage, leech and the follow-ups once the effect arrives.
  P.completeUseOn = function (ctx) {
    let { S, user, victim } = ctx;
    if (ctx.reflected && !ctx.bounced) {
      ctx.bounced = true;
      ctx.reflected = false;
      this.float(victim, this.db.str('POPUP_REFLECTED', 'Reflected'), '#edd012');
      this.events.push({ type: 'flyBounce', a: victim, v: user, s: S });
      [user, victim] = [victim, user];
      ctx.user = user;
      ctx.victim = victim;
    }
    const hitActor = victim || user;
    // CqItem.completeUseOn's volume: full for yours; 70% for others', and on
    // targets other than you, 0.3 + 0.7 x 3/distance from you beyond 3 tiles
    let cv = 1;
    if (!user.isPlayer) {
      cv *= 0.7;
      const p = this.player;
      if (victim && !victim.isPlayer && p) {
        const d = Math.hypot(victim.x - p.x, victim.y - p.y);
        if (d > 3) cv *= 0.3 + 0.7 * (3 / d);
      }
    }
    for (const im of ctx.impacts) {
      const t = im.target;
      this.events.push({ type: 'spellBurst', x: t.x, y: t.y, s: S });
      if (S.effect === 'drop_clone') this.dropCloneItem(S, t, user, im.resisted ? -1 : 1);
      if (im.resisted) {
        const poisonous = S.buffs.some(([b]) => b === 'poison');
        if (!(S.isSpell && S.magical) && !poisonous) this.float(t, S.effect === 'drop_clone' ? 'Blocked' : 'Missed', '#edd012');
        else this.float(t, this.db.str('POPUP_RESISTED', 'Resisted'), '#edd012');
      } else {
        // ours, not the original's: what a spell does to each stat
        for (const [b, v] of S.buffs) {
          if (!['life', 'attack', 'defense', 'speed', 'stealth', 'intelligence', 'faith', 'spellResist'].includes(b)) continue;
          this.showBuff(t, v, b);
        }
        if (im.damage > 0 && t.alive && !t.has('invincible')) {
          const dmg = Math.min(im.damage, t.hp + t.buff('life'));
          const wasFull = t.hp >= t.maxHp;
          this.damage(user, t, dmg, { crit: im.crit, spell: true });
          if (user.isPlayer && !t.alive) this.metaSpellKill(S, t, wasFull, Math.hypot(t.x - user.x, t.y - user.y));
          // a kill: enemyHit for yours, playerHit for anyone else's
          if (!t.alive) this.events.push({ type: 'sfx', name: user.isPlayer ? 'enemy_hit' : 'player_hit', vol: cv });
          if (user.isPlayer && S.effect === 'leech' && user.classId === 'WIZARD') this.statAdd('wizard_leech', 1, false);
          if (S.effect === 'leech') {
            if (victim && victim.has('magicMirror')) {
              let ticks = 12;
              for (const tm of victim.timers) if (tm.buffs.magicMirror && ticks < tm.ticks + 6) ticks = tm.ticks + 6;
              this.addTimer(user, { name: this.db.str('BUFF_MIRRORLEECH', 'Summoned Blood'), ticks: Math.ceil(ticks), buffs: { life: dmg }, magical: true });
            } else {
              user.hp = Math.min(user.maxHp, user.hp + dmg);
              if (user.isPlayer) this.updateMinHp(user);
            }
            this.float(user, this.db.str('POPUP_HEALED', 'Healed'), '#0080ff');
          }
        }
        if (S.effect === 'dispel' && t.has('magicMirror')) this.applyEffect(user, S, S.effect, S.effectVal, t === user ? null : t);
        if (hitActor.isPlayer && hitActor.buff('magic_cloak') > 0 && S.isSpell && S.id !== 'DISPEL' && (S.targetsOther || S.targetsAdjacent || S.targetsArea)) {
          this.addTimer(hitActor, { name: this.db.str('CLOAK_SHADOWS', 'Cloak of Shadows'), ticks: R.int(40, 60), buffs: { invisible: 1 }, isItem: true, magical: true, icon: 'cloak_shadows' });
        }
      }
      if (S.id === 'BOW' || S.id === 'BOW_POISON') this.events.push({ type: 'sfx', name: im.resisted ? 'combat_unarmed_miss' + R.int(1, 3) : 'combat_unarmed_hit' + R.int(1, 3), vol: im.resisted ? 0.3 * cv : cv });
      if (S.id === 'CHAKRAM') this.events.push({ type: 'sfx', name: im.resisted ? 'combat_metal_blocked' + R.int(1, 6) : 'combat_metal_hit' + R.int(3, 5), vol: cv });
    }
  };

  // Spending a spell's charge; holy and unholy spells may be refunded.
  P.exhaustSpell = function (user, s) {
    s.points = 0;
    if (user.isPlayer && (s.holy || s.unholy)) {
      const mana = s.unholy && user.buff('classicist') > 0;
      const chance = compoundPct(user.buff('freecast'));
      // three Inspirations in a row, for the Wizard's achievement
      const inspired = () => {
        if (this.metaRun && ++this.metaRun.inspirationStreak >= 3 && user.classId === 'WIZARD') this.ach('ACH_WIZARD_INSPIRATION');
      };
      const uninspired = () => { if (this.metaRun) this.metaRun.inspirationStreak = 0; };
      if (100 * R.next() >= chance && mana) {
        uninspired();
        // Classicist: Magic spells draw on the mana pool instead
        const cost = Math.ceil(this.manaCost(user, s) / this.manaScale(user));
        this.adjustMana(user, -cost);
        if (s.chargeStat === 'xp') this.adjustMaxMana(user, -cost);
        return;
      }
      // CqItem.exhaustSpell: a chime at once, and 0.3 s later (rechargeSpell)
      // the Inspiration text and the charge back in the slot
      const inspiration = () => {
        this.events.push({ type: 'sfx', name: 'potionequipped', vol: 0.7 });
        this.float(user, this.db.str('POPUP_INSPIRATION', 'Inspiration'), '#ffe140');
        const e = this.events[this.events.length - 1];
        if (e && e.type === 'text') e.after = 0.3;
        this.events.push({ type: 'slotHold', s, t: 0.3 });
      };
      if (mana) {
        inspired();
        inspiration();
        this.refreshMana(user);
        return;
      }
      if (100 * R.next() >= chance) uninspired();
      else {
        inspired();
        inspiration();
        if (s.id === 'ENSLAVE' && this.mobs.some((m) => m.alive && m.has('enslave'))) return;
        s.points = s.required;
      }
    }
  };

  // ---------- special effects ----------
  P.applyEffect = function (user, S, name, val, target) {
    const p = this.player;
    const self = target || user;
    switch (name) {
      case 'heal':
        this.healPercentage(target || user, val);
        break;
      case 'recharge':
        if (!target) {
          for (const s of user.spells) {
            if (!s) continue;
            if (s.holy && val === 1) s.points = s.required;
            if (s.unholy && val === 0) s.points = s.required;
          }
          if (val === 0 && user.isPlayer && user.buff('classicist') > 0) {
            user.mana = user.manaMax = 10000;
            this.refreshMana(user);
          }
          this.float(user, this.db.str('POPUP_CHARGED', 'Charged'), '#ffff00');
          if (val === 1) this.healPercentage(user, 25);
        }
        break;
      case 'reveal':
        this.showAll();
        break;
      case 'reveal_walls':
        this.showWalls(user.x, user.y, val);
        break;
      case 'reveal_loot':
        this.showLoot(user.x, user.y, val === 0 ? 100 : val);
        break;
      case 'reveal_map':
        this.showWalls(user.x, user.y, val);
        this.showLoot(user.x, user.y, val);
        break;
      case 'blink': {
        const opts = [];
        for (let y = 0; y < this.map.h; y++)
          for (let x = 0; x < this.map.w; x++) if (this.map.passable(x, y) && !this.map.isDoor(x, y) && !this.actorAt(x, y)) opts.push([x, y]);
        if (opts.length) {
          [user.x, user.y] = R.pick(opts);
          if (user.isPlayer) {
            this.breakWindrunner(user);
            // CqLevel.hideAll: what was in sight becomes remembered and sight
            // is worked out afresh; the map you've seen stays
            this.updateFov();
            this.ach('ACH_MISC_BLINK');
          }
        }
        break;
      }
      case 'polymorph':
        this.applyPolymorph(self, Math.floor((0.5 + 0.5 * R.next()) * val));
        break;
      case 'order_pet':
        if (this.dog && this.dog.alive) {
          this.dog.orderTarget = target;
          this.dog.orderPoint = null;
          this.dog.hasTarget = !!target;
          // CqDog.setTargetActor: a bark at 60%
          this.events.push({ type: 'sfx', name: 'dog_bark', vol: 0.6 });
          this.showBuff(this.dog, 3, 'speed');
          this.addTimer(this.dog, { name: S.name, ticks: S.duration, buffs: { speed: 3 }, isItem: !S.isSpell });
        }
        break;
      case 'resurrect_pet':
        if (!this.dog || !this.dog.alive) this.resurrectDog(true);
        break;
      case 'sweep': {
        let hits = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (this.sweepInDirection(user, dx, dy, Math.round((0.75 + 0.75 * R.next()) * val))) hits++;
        if (hits > 0) {
          this.events.push({ type: 'sfx', name: 'enemy_hit' });
          this.showBuff(user, hits, 'attack');
          this.showBuff(user, hits, 'defense');
          this.addTimer(user, { name: S.name, ticks: 60, buffs: { attack: hits, defense: hits }, isItem: !S.isSpell });
        } else this.events.push({ type: 'sfx', name: 'enemy_miss' });
        break;
      }
      case 'uppercut':
        if (target) this.uppercutTarget(user, target, false, false);
        break;
      case 'headbutt':
        if (target) {
          this.uppercutTarget(user, target, true, false);
          this.addTimer(target, { name: S.name, ticks: Math.floor(0.75 * (1 + 2 * R.next()) * val), buffs: { daze: 1 } });
          if (R.next() < 0.1) this.addTimer(user, { name: S.name, ticks: val, buffs: { daze: 1 } });
        }
        break;
      case 'riposte':
        if (target) this.riposte(user, target, S, val);
        break;
      case 'aoe_blind':
        for (const o of this.mobs) {
          if (!o.alive || o.faction === user.faction) continue;
          if (dist(o.x, o.y, user.x, user.y) <= 3 && R.next() * 100 < val) this.addTimer(o, { name: S.name, ticks: Math.floor(25 + R.next() * 25), buffs: { blind: 1 }, magical: S.isSpell && S.magical });
        }
        break;
      case 'charge':
        if (target) {
          const loc = this.findChargeLocation(user, target);
          if (loc >= 0) {
            if (user.isPlayer && user.buff('windrunning') > 0) this.activateWindrunner(user);
            user.x = loc % 256;
            user.y = Math.floor(loc / 256);
            if (user.alive && target.alive) {
              // CqActor chargeImpact: the blow lands 0.2 s after the rush
              this.events.push({ type: 'wait', t: 0.2 });
              this.attack(user, target, { autoHit: true });
              this.events.push({ type: 'flyEnd' });
              if (user.isPlayer && user.classId === 'FIGHTER' && target.kind === 'mob' && target.behaviour === 'Ranged' && !target.alive) this.ach('ACH_FIGHTER_CHARGE');
            }
          }
        }
        break;
      case 'alert_pack':
        if (user.kind === 'mob') {
          this.float(user, this.db.str('POPUP_HOWL', 'Howl'), '#ff8040');
          for (const o of this.mobs) {
            if (o === user || !o.alive || o.packId !== user.packId || o.packId == null) continue;
            if ((o.lastSawTimer || 0) < user.lastSawTimer) {
              o.lastSaw = user.lastSaw ? user.lastSaw.slice() : null;
              o.lastSawTimer = user.lastSawTimer - 3;
              o.neverSeen = false;
            }
            this.alert(o, user, false);
          }
        }
        break;
      case 'wrath_of_god':
        this.wrathOfGod(user, val);
        break;
      case 'nova':
        this.nova(user);
        break;
      case 'drop_clone':
      case 'leech':
      case 'samplevial':
        break;
      case 'intimidate':
        for (const o of this.mobs) {
          if (!o.alive || o.faction === user.faction || dist(o.x, o.y, user.x, user.y) > val) continue;
          this.breakInvisible(o);
          const buffs = {};
          let ch = 0.5 * (1 - o.hp / 10);
          ch += 0.05 * user.stat('attack');
          ch -= 0.05 * o.defense;
          if (R.next() < ch) buffs.fear = 1;
          else {
            buffs.attack = -3;
            this.showBuff(o, -3, 'attack');
          }
          this.addTimer(o, { name: S.name, ticks: Math.floor(40 + R.next() * 30), buffs, magical: S.isSpell && S.magical });
        }
        break;
      case 'intimidateNear': {
        const c = target || user;
        for (const o of this.mobs) {
          if (!o.alive || o.faction === user.faction || o === c || dist(o.x, o.y, c.x, c.y) > val) continue;
          this.breakInvisible(o);
          this.addTimer(o, { name: S.name, ticks: Math.floor(40 + R.next() * 30), buffs: { fear: 1 }, magical: S.isSpell && S.magical });
        }
        break;
      }
      case 'strikeAdjacent':
        if (target) {
          this.removeTimer(target, 'sleep');
          this.removeTimer(target, 'paralysis');
          this.removeTimer(target, 'fear');
          let offs = [-1, 0, 1, 0, 0, -1, 0, 1, 0, 0];
          if (target.sprite === 'dragon_boss') offs = [-2, -1, -2, 0, -2, 1, 2, -1, 2, 0, 2, 1, -1, -2, 0, -2, 1, -2, -1, 2, 0, 2, 1, 2, 0, 0];
          else if (target.sprite === 'final_boss') offs = [-3, -1, -3, 0, -3, 1, -3, 2, -2, 3, -1, 3, 0, 3, 1, 3, 2, 3, 3, 2, 3, 1, 3, 0, 3, -1, 0, 0];
          for (let k = 0; k < offs.length / 2; k++) {
            const a = this.actorAt(target.x + offs[2 * k], target.y + offs[2 * k + 1]);
            if (a && target.alive) this.attack(target, a, { autoHit: true, forceCrit: true });
          }
        }
        break;
      case 'recruit':
        if (target && !target.isPlayer) {
          const cost = this.recruitmentCost(target);
          if (cost > 0 && cost <= p.gold) {
            this.addTimer(target, { name: S.name, ticks: FOREVER, buffs: { charm: 1, permanentAlly: 1 }, isItem: !S.isSpell });
            this.float(target, this.db.str('POPUP_RECRUITED', 'Recruited'), '#ff8040');
            // ours: a new recruit joins at full health
            target.hp = target.maxHp;
            p.gold -= cost;
            this.float(p, this.goldText(-cost), '#c2881d');
            this.forceDropItem(target, true);
            if (user.isPlayer) this.onEnslaveMonster(target);
          }
        }
        break;
      case 'enchant_armour': {
        const a = user.equip && user.equip.ARMOR;
        if (a) {
          a.enchantmentCount = (a.enchantmentCount || 0) + 1;
          a.buffs.defense = (a.buffs.defense || 0) + 1;
          this.nameItem(a);
        }
        this.showBuff(user, 1, 'defense');
        break;
      }
      case 'enchant_weapon': {
        const w = user.equip && user.equip.WEAPON;
        if (w) {
          w.enchantmentCount = (w.enchantmentCount || 0) + 1;
          this.buffWeaponDamage(w);
          this.nameItem(w);
          this.float(user, `${w.dmin}-${w.dmax} damage`, '#fff');
          if (w.enchantmentCount >= 3) this.ach('ACH_MISC_WHETSTONE3');
        }
        break;
      }
      case 'summon':
        this.summonElemental(user, val);
        break;
      case 'elemental_pact':
        for (let k = 0; k < 2; k++) {
          if (user.isPlayer) {
            if (p.gold < val) continue;
            p.gold -= val;
            this.float(p, this.goldText(-val), '#c2881d');
          }
          this.summonElemental(user, R.int(150, 250));
        }
        break;
      case 'form_wisp': {
        const spot = this.findSummonSpot(user);
        if (spot) {
          const w = this.spawnMob('Wisp', spot[0], spot[1], R);
          if (w) w.summoned = true;
          if (w) {
            w.neverSeen = !this.visible(w.x, w.y);
            this.float(w, this.db.str('POPUP_FORM', 'Form Wisp'), '#2db6d2');
            this.addTimer(w, { name: S.name, ticks: FOREVER, buffs: { charm: 1, permanentAlly: 1 }, isItem: !S.isSpell });
          }
        }
        break;
      }
      case 'dispel':
        this.dispel(user, S, target || user);
        break;
      case 'lifeswap':
        if (target && target.alive && user.alive) this.lifeswap(user, target, S);
        break;
      case 'poison_arrow':
        if (target) {
          this.addTimer(target, { name: S.name, ticks: S.duration, buffs: { poison: -user.buff('poisonArrowDmg'), speed: -user.buff('poisonArrowSlow') }, isItem: !S.isSpell, source: user });
          this.showBuff(target, -user.buff('poisonArrowDmg'), 'poison');
          this.showBuff(target, -user.buff('poisonArrowSlow'), 'speed');
        }
        break;
      case 'enslave':
        if (target) {
          if (target.hp >= 0.5 * target.maxHp) this.float(target, this.db.str('POPUP_FAILED', 'Failed'), '#6699ff');
          else {
            if (target.isMerchant) this.makeHostile(target, true);
            this.addTimer(target, { name: S.name, ticks: FOREVER, buffs: { charm: 1, enslave: 1, permanentAlly: 1 }, isItem: !S.isSpell });
            target.hp = target.maxHp;
            this.forceDropItem(target, true);
            if (user.isPlayer) this.onEnslaveMonster(target);
          }
        }
        break;
      case 'teleport_away':
        if (target) this.teleportAway(target, val);
        break;
      case 'judgement':
        if (target) {
          const f = 1 + (target.totalHp * user.buff('judgementPower')) / 100;
          let n = Math.floor(f);
          if (R.next() < f - n) n++;
          this.addTimer(target, { name: S.name, ticks: S.duration, buffs: { judgement: n }, isItem: !S.isSpell });
          this.showBuff(target, n, 'judgement', '#03dee1');
        }
        break;
      case 'alert_all':
        this.alertAll(user, target, val);
        break;
      case 'calm_enemies':
        for (const o of this.mobs) {
          if (!o.alive || o.faction !== 'monster') continue;
          if (o.isMerchant) {
            this.makeCalm(o);
            if (this.merchantsAngered >= 2) this.merchantsAngered = 1;
          } else if (o.aware > 0) o.aware = 0;
          this.removeTimer(o, 'fear');
          this.removeTimer(o, 'paralysis');
        }
        break;
      case 'spyglass':
        if (target && user.isPlayer) this.spyglassLook(target);
        break;
      case 'spellbook':
        this.spellbook(user);
        break;
      case 'craft_item':
        this.craftItem(user, val);
        break;
      case 'combine_item':
        this.craftItem(user, val);
        break;
      case 'tome':
        this.readTome(user);
        break;
      case 'renewal':
        this.renewal(user);
        break;
      case 'carapace':
        this.carapace(user);
        break;
      case 'summon_c1minions':
      case 'summon_c2spiderminions':
        this.summonMinions(user, S, name === 'summon_c1minions' ? 'C1Minions' : 'C2SpiderMinions');
        break;
      default:
        this.float(target || user, this.db.str(name, name) + (val ? ': ' + val : ''), target ? '#a85f20' : '#3260c8');
    }
  };

  P.applyEffectAt = function (user, S, name, val, x, y, duration) {
    if (name === 'teleport') {
      if (user.isPlayer && (!S.isSpell || (!S.holy && !S.unholy))) {
        user.lastTile = [user.x, user.y];
        user.lastLastTile = [2 * user.x - x, 2 * user.y - y];
        if (user.buff('windrunning') > 0) this.activateWindrunner(user);
      }
      user.x = x;
      user.y = y;
      if (user.isPlayer && user.buff('windrunning') > 0 && S.isSpell && (S.holy || S.unholy)) this.breakWindrunner(user);
    } else if (name === 'magic_mirror') {
      const m = this.spawnMirror(user, x, y);
      if (m) {
        this.float(m, this.db.str('POPUP_MIRROR', 'Mirror'), '#2db6d2');
        if (duration > -1) {
          this.addTimer(m, { name: this.db.str('TIMER_MIRROR', 'Mirror'), ticks: duration, buffs: { magicMirror: 1 }, magical: true });
          if (user.faction === 'player') this.addTimer(m, { name: this.db.str('TIMER_CHARM', 'Charm'), ticks: 10 * duration, buffs: { charm: 1 } });
        }
      }
    } else if (name === 'order_pet') {
      if (this.dog && this.dog.alive) {
        this.dog.orderTarget = null;
        this.dog.orderPoint = [x, y];
        this.dog.hasTarget = true;
        this.events.push({ type: 'sfx', name: 'dog_bark', vol: 0.6 });
        this.addTimer(this.dog, { name: S.name, ticks: duration, buffs: { speed: 3 }, isItem: !S.isSpell });
      }
    }
  };

  // ---------- effect helpers ----------
  P.healPercentage = function (a, pct, quiet = false) {
    this.heal(a, Math.ceil((pct / 100) * (a.maxHp + a.buff('life'))), quiet);
  };

  P.stunOther = function (a, ticks, sweep) {
    const buffs = { sleep: 1 };
    if (sweep) buffs.sweep_marker = 1;
    this.addTimer(a, { name: this.db.str('TIMER_STUN', 'Stun'), ticks, buffs });
  };

  P.sweepInDirection = function (user, dx, dy, ticks) {
    const a = this.actorAt(user.x + dx, user.y + dy);
    if (!a || !this.canAttack(user, a)) return false;
    this.injure(user, a, 0, false);
    this.stunOther(a, ticks, true);
    if (user.buff('sweep_knockback') > 0) this.uppercutTarget(user, a, false, true);
    return true;
  };

  // Knocks the target back; unless knockOnly, also strikes it.
  // As the original: it flies back up to 1 + uppercut_knockback tiles, opening
  // doors (a double door only for a minotaur), striking whatever stops it, or
  // dropping to its death over open air; the striker steps into its place.
  P.uppercutTarget = function (user, t, forceCrit, knockOnly) {
    const tx = t.x, ty = t.y, dx = tx - user.x, dy = ty - user.y;
    let ex = tx, ey = ty;
    const n = 1 + user.buff('uppercut_knockback');
    let x = tx, y = ty;
    const m = this.map;
    const isDoor = (i, j) => m.get(i, j) === 'doorClosed';
    for (let k = 0; k < n && (m.passable(tx, ty) || m.get(tx, ty) === 'doorOpen'); k++) {
      x += dx;
      y += dy;
      const blocker = this.actorAt(x, y);
      const tile = m.get(x, y);
      // (the dragon's canMoveToTile: its whole body must fit)
      const open = (t.sprite === 'dragon_boss' ? this.canEnter(t, x, y) : this.canMoveTo(t, x, y, true) || tile === 'doorClosed') || this.lethalDropFor(t, x, y);
      if (open && tile === 'doorClosed' && (isDoor(x - 1, y) || isDoor(x + 1, y) || isDoor(x, y - 1) || isDoor(x, y + 1)) && !String(t.mobId || t.sprite || '').toLowerCase().includes('minotaur')) break;
      if (!open) {
        if (blocker && blocker !== t) {
          const att = user;
          if (blocker.alive) {
            // uppercutImpact: what it is thrown into is hit 0.15 s later
            blocker.bonusOrbRate = att.buff('orb_kill');
            this.events.push({ type: 'wait', t: 0.15 });
            this.attack(att, blocker, { autoHit: true });
            this.events.push({ type: 'flyEnd' });
            blocker.bonusOrbRate = 0;
          }
        }
        break;
      }
      if (tile === 'doorClosed') this.openDoor(x, y);
      ex = x;
      ey = y;
    }
    if (ex !== tx || ey !== ty) {
      t.x = ex;
      t.y = ey;
      if (this.lethalDropFor(t, ex, ey)) this.fallToDeath(t);
      if (!knockOnly) {
        user.x = tx;
        user.y = ty;
      }
    }
    if (!knockOnly && t.alive) {
      const stunned = t.has('sleep') || t.has('daze') || t.has('paralysis');
      t.bonusOrbRate = user.buff('orb_kill');
      this.attack(user, t, { autoHit: true, forceCrit });
      t.bonusOrbRate = 0;
      if (user.isPlayer && user.classId === 'PUGILIST' && t.kind === 'mob' && !t.alive) {
        if (stunned) this.ach('ACH_PUGILIST_UPPERCUT');
        if (t.behaviour === 'Ranged' && user.buff('uppercut_knockback') > 0) this.ach('ACH_PUGILIST_KNOCKBACK');
      }
    }
    if (t.kind === 'mob') t.skipNextTurn = true;
    user.justDidDamage = false;
  };

  P.riposte = function (user, t, S, val) {
    const w = user.equip && user.equip.WEAPON;
    const cls = w ? this.weaponClassOf(w) : '';
    const avg = w ? 0.5 * (w.dmin + w.dmax) : 0;
    if (cls === '' && t.sprite !== 'dragon_boss' && t.sprite !== 'final_boss') {
      // unarmed: throw the attacker over your shoulder
      [user.x, user.y, t.x, t.y] = [t.x, t.y, user.x, user.y];
      user.facing = Math.sign(t.x - user.x) || user.facing;
      // thrown out over open air: it falls
      if (this.lethalDropFor(t, t.x, t.y)) this.fallToDeath(t);
      this.float(user, this.db.str('POPUP_THROW', 'Throw'), '#ed7a22');
    }
    this.attack(user, t, { autoHit: true });
    if (!t.alive || t.totalHp <= 0) return;
    const spd = t.speedEff();
    if (cls === 'dagger') {
      const a = 0.5 * (2.5 + avg);
      this.addTimer(t, { name: S.name, ticks: Math.floor(6 * (1 / spd + (1.5 + R.next()) * a)), buffs: { bleed: -1 }, source: user });
    } else if (cls === 'short_sword' || cls === 'long_sword' || cls === 'axe') {
      this.addTimer(t, { name: S.name, ticks: Math.floor(7.8 * (1 / spd + (0.5 + 0.25 * R.next()) * avg)), buffs: { bleed: -1, speed: -4 }, source: user });
    } else if (cls === 'staff' || cls === 'mace') {
      this.addTimer(t, { name: S.name, ticks: Math.floor((0.75 + 1.5 * R.next()) * val), buffs: R.next() < 0.5 ? { daze: 1 } : { sleep: 1 } });
      if (t.kind === 'mob') t.skipNextTurn = true;
    } else if (cls === '') {
      this.addTimer(t, { name: S.name, ticks: Math.floor((1 + R.next()) * val), buffs: { speed: -4 } });
      if (t.kind === 'mob') t.skipNextTurn = true;
    }
  };

  // The weapon family the player's riposte depends on.
  // CqPlayer.getWeaponClass (shared with the pose: sprites.js)
  P.weaponClassOf = function (w) {
    return weaponKindFor(w && w.sprite);
  };

  // Where a charge would land: the free side tile nearest the charger.
  P.findChargeLocation = function (user, t) {
    const sz = t.sprite === 'dragon_boss' ? 2 : t.sprite === 'final_boss' ? 3 : 1;
    let best = dist(t.x, t.y, user.x, user.y), bx = -1, by = -1;
    for (let o = -sz + 1; o < sz; o++)
      for (let k = 0; k < 4; k++) {
        let x = t.x + o, y = t.y + o;
        if (k === 0) x = t.x - sz;
        else if (k === 1) x = t.x + sz;
        else if (k === 2) y = t.y - sz;
        else y = t.y + sz;
        if (Math.abs(x - t.x) !== sz && Math.abs(y - t.y) !== sz) continue;
        const d = dist(x, y, user.x, user.y);
        if (d < best && this.map.inb(x, y) && !this.actorAt(x, y) && this.map.passable(x, y) && this.map.get(x, y) !== 'doorClosed') {
          best = d;
          bx = x;
          by = y;
        }
      }
    return bx < 0 ? -1 : bx + 256 * by;
  };

  P.findSummonSpot = function (user) {
    let spot = null;
    for (let r = 1; !spot && r < 10; r++) spot = this.randomUnblockedTile(user.x, user.y, r, true);
    for (let r = 1; !spot && r < 10; r++) spot = this.randomUnblockedTile(user.x, user.y, r, false);
    return spot;
  };

  P.randomUnblockedTile = function (cx, cy, r, visibleOnly) {
    let n = 0, pick = null;
    const x0 = Math.ceil(Math.max(1, cx - r)), x1 = Math.floor(Math.min(this.map.w - 2, cx + r));
    const y0 = Math.ceil(Math.max(1, cy - r)), y1 = Math.floor(Math.min(this.map.h - 2, cy + r));
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        if (visibleOnly && !this.visible(x, y)) continue;
        if (!this.map.passable(x, y) || this.actorAt(x, y) || this.map.get(x, y) === 'doorClosed') continue;
        n++;
        if (R.next() < 1 / n) pick = [x, y];
      }
    return pick;
  };

  // Summoned elementals vanish when their time runs out.
  P.summonElemental = function (user, ticks) {
    const spot = this.findSummonSpot(user);
    if (!spot) return;
    const m = this.spawnMob('Elemental', spot[0], spot[1], R);
    if (m) m.summoned = true;
    if (!m) return;
    m.tier = user.tier || 0;
    m.neverSeen = !this.visible(m.x, m.y);
    this.float(m, this.db.str('POPUP_SUMMON', 'Summoned'), '#2db6d2');
    this.addTimer(m, { name: this.db.str('TIMER_SUMMON', 'Summon'), ticks, buffs: { magicMirror: 1 }, magical: true });
    if (user.faction === 'player') this.addTimer(m, { name: this.db.str('TIMER_CHARM', 'Charm'), ticks: 10 * ticks, buffs: { charm: 1 } });
  };

  // A weaker copy of the caster.
  P.spawnMirror = function (user, x, y) {
    if (this.actorAt(x, y) || !this.map.standable(x, y)) return null;
    const m = this.spawnMob(user.isPlayer ? this.db.mobs[0].MobID : user.mobId, x, y, R);
    if (m) m.summoned = true;
    if (!m) return null;
    m.mirrorOf = user.isPlayer ? 'player' : user.mobId;
    m.sprite = user.isPlayer ? null : user.sprite;
    m.behaviour = user.isPlayer ? 'Normal' : user.behaviour;
    m.spells = [];
    m.name = 'Mirror';
    for (const k of ['attack', 'defense', 'spellResist', 'speed', 'intelligence', 'faith', 'damageMin', 'damageMax']) m[k] = user[k];
    m.maxHp = m.hp = user.maxHp;
    m.xpValue = 0;
    m.faction = user.faction;
    m.dropsLoot = false;
    m.neverSeen = false;
    // your Shadow's mirrors look like you too, and are no Shadows themselves
    if (m.trait === 'shadow') {
      m.trait = null;
      m.shadowEcho = true;
    }
    if (user.isPlayer || user.playerLook) {
      m.playerLook = user.isPlayer ? { sprite: user.sprite, female: user.female, skin: user.skin } : { ...user.playerLook };
      if (user.equip && user.equip.WEAPON) {
        m.damageMin += user.equip.WEAPON.dmin;
        m.damageMax += user.equip.WEAPON.dmax;
      }
    }
    const atk = m.buff('attack');
    m.attack = Math.ceil((m.attack + atk) * 0.4 * (1 + R.next())) - atk;
    const spd = m.buff('speed');
    m.speed = Math.ceil((m.speed + spd) * 0.75 * (1 + R.next())) - spd;
    const life = m.buff('life');
    m.hp = m.maxHp = Math.ceil((m.maxHp + life) * 0.3 * (1 + R.next())) - life;
    return m;
  };

  P.recruitmentCost = function (t) {
    if (t.kind !== 'mob') return 0;
    const intel = t.stat('intelligence');
    const smart = intel - ((t.tier || 0) - (t.isBoss ? 1 : 0));
    const loyalty = t.loyalty || 0;
    if (smart < 5 || loyalty <= 0) return 0;
    if (t.has('sleep') || t.faction === 'player') return 0;
    const iF = Math.pow(1.15, intel - 10), fF = Math.pow(1.15, t.stat('faith') - 10);
    const offense = t.speedEff() * Math.pow(1.15, t.stat('attack') - 10) * 0.5 * (t.damageMin + t.damageMax);
    // (ours: as if unhurt; being hurt counts below, all at once at half health)
    let defense = (t.maxHp + t.maxHp + t.buff('life')) * Math.pow(1.15, t.stat('defense') - 10) * (1 + 0.2 * t.spellResist);
    let magic = 2;
    for (const s of t.spells) {
      if (s.holy) magic += fF;
      else if (s.unholy) magic += iF;
      else magic += 1;
    }
    if (t.behaviour === 'Cautious') defense *= 2;
    else if (t.behaviour === 'Ranged') defense *= 3;
    const loyal = iF * (loyalty / 10);
    let mood = 1;
    if (t.has('magicMirror')) mood *= 0.1;
    if (t.has('fear')) mood *= 0.5;
    if (t.has('blind') || t.has('paralysis') || t.has('daze')) mood *= 0.7;
    if (t.buff('poison') > 0 || t.buff('fire') > 0 || t.buff('bleed') > 0) mood *= 0.7;
    let cost = 5 * Math.pow(offense * defense * magic * loyal * mood, 0.51);
    cost = 5 * Math.ceil(cost / 5);
    // ours: half the original's price, and half that again once it's down
    // to half its health or less, each halving dropping any half a gold
    const life = t.buff('life');
    const hurt = t.hp + life <= 0.5 * (t.maxHp + life);
    cost = Math.floor(cost / 2);
    if (hurt) cost = Math.floor(cost / 2);
    return Math.round(cost);
  };

  P.forceDropItem = function (t, force) {
    if (!t.dropItem) return;
    // a tower boss keeps its key unless forced
    if (this.isTower && t.isBoss && !force) return;
    const it = this.makeItem(t.dropItem);
    t.dropItem = null;
    if (!it) return;
    // CqMob.dropItem: knocked loose from the living, it lands nearby; from the
    // dead, on the nearest free spot
    // (CqMob.getDropTile), and either way it flies out of the monster for
    // 0.6 s, easing out (tweenDroppedLoot)
    const at = t.alive && t.hp + t.buff('life') > 0 ? this.bloodDropTile(t) : null;
    if (at) {
      const l = { x: at[0], y: at[1], kind: 'item', item: it };
      this.loot.push(l);
      this.events.push({ type: 'lootFly', l, from: [t.x, t.y], dur: 0.6 });
    } else this.dropLoot({ x: t.x, y: t.y, kind: 'item', item: it }, 'mob');
  };





  P.wrathOfGod = function (user, val) {
    const p = this.player;
    const base = Math.max(1, p.buff('wrathPower'));
    const storm = user.buff('storm_and_thunder');
    const power = (base * (100 + storm)) / 100;
    if (storm > 0) this.float(user, this.db.str('POPUP_STORM', 'Storm And Thunder'), '#0080ff');
    let total = 0;
    for (const o of this.mobs.slice()) {
      if (!o.alive || o === user || !this.visible(o.x, o.y)) continue;
      if (dist(o.x, o.y, user.x, user.y) > val) continue;
      this.breakInvisible(o);
      const d = R.int(Math.floor(4 * power), Math.floor(10 * power));
      total += d;
      this.damage(user, o, d, { crit: true });
      // each it kills: enemyHit, by the caster's distance from you
      if (!o.alive) this.events.push({ type: 'sfx', name: 'enemy_hit', vol: this.farVol(user.x, user.y) });
    }
    this.events.push({ type: 'sfx', name: 'player_hit' });
    const self = R.int(2 * base, 5 * base);
    this.damage(user, user, self, { self: true });
    const life = p.buff('life');
    if (p.hp + life >= 0.5 * (p.maxHp + life)) p.minHp = R.int(1, Math.floor(0.25 * (p.maxHp + life)));
    else p.minHp = 0;
    if (user.alive && user.totalHp > 0) this.addTimer(user, { name: this.db.str('BUFF_MAGICBURN', 'Magic Burn'), ticks: 50, buffs: { life: -self } });
    if (user.isPlayer && user.classId === 'CLERIC') {
      this.statAdd('cleric_magic_burn', 1, false);
      if (total + self >= 100) this.ach('ACH_CLERIC_WRATHOFGOD');
    }
  };

  P.nova = function (user) {
    const dmg = user.hp + user.buff('life') - 1;
    if (!user.has('invisible')) {
      this.events.push({ type: 'sfx', name: 'player_hit' });
      this.damage(user, user, dmg, { self: true });
    }
    const list = [];
    if (this.dog && this.dog.alive) list.push(this.dog);
    for (const o of this.mobs) if (o.alive) list.push(o);
    for (const o of list) {
      if (o === user || !o.alive || !this.visible(o.x, o.y) || o.has('invisible')) continue;
      this.damage(user, o, dmg, { crit: true });
      if (!o.alive) this.events.push({ type: 'sfx', name: 'enemy_hit', vol: this.farVol(user.x, user.y) });
    }
  };

  P.dispel = function (user, S, t) {
    let shown = false;
    if (t.has('invisible')) {
      shown = true;
      this.breakInvisible(t);
    }
    for (let k = t.timers.length - 1; k >= 0; k--) {
      const tm = t.timers[k];
      if (!tm || !tm.magical) continue;
      shown = true;
      t.timers.splice(k, 1);
      this.applyTimerEffect(t, tm, true);
      if (!t.alive) break;
    }
    let drained = false;
    if (t !== user && t.alive) {
      for (const s of t.spells) {
        if (!s || !s.magical) continue;
        drained = true;
        if (!t.isPlayer || R.next() < 0.5) s.points = 0;
      }
    }
    // (a Classicist dispelled, even by their own hand, loses the mana pool)
    if (t.isPlayer && t.buff('classicist') > 0) this.adjustMana(t, -t.mana);
    if (drained || shown) this.float(t, this.db.str('POPUP_DISPELLED', 'Dispelled'), '#6699ff');
    if (drained && t.faction !== user.faction && !t.isPlayer) {
      this.addTimer(t, { name: S.name, ticks: S.duration, buffs: { sleep: 1 }, isItem: !S.isSpell });
      if (user.isPlayer && user.classId === 'CLERIC') this.ach('ACH_CLERIC_DISPEL');
    }
  };

  P.lifeswap = function (user, t, S) {
    const ul = user.buff('life'), tl = t.buff('life');
    const slack = 6;
    if (user.hp + ul <= 0 || t.hp + tl <= 0) return;
    if (user.hp + ul === t.hp + tl) {
      this.float(t, '0', '#fff');
      return;
    }
    const [hi, lo, hiL, loL] = user.hp + ul > t.hp + tl ? [user, t, ul, tl] : [t, user, tl, ul];
    let amt = hi.hp + hiL - (lo.hp + loL);
    if (amt > hi.hp + hiL - 1) amt = hi.hp + hiL - 1;
    if (amt > lo.maxHp - lo.hp + slack) amt = lo.maxHp - lo.hp + slack;
    let over = 0;
    if (amt > lo.maxHp - lo.hp) over = amt - (lo.maxHp - lo.hp);
    this.damage(user, hi, amt, { self: hi === user });
    if (hi.has('magicMirror')) {
      let ticks = 12;
      for (const tm of hi.timers) if (tm.buffs.magicMirror && ticks < tm.ticks + 6) ticks = tm.ticks + 6;
      this.addTimer(lo, { name: this.db.str('BUFF_MIRRORLEECH', 'Summoned Blood'), ticks: Math.ceil(ticks), buffs: { life: amt }, magical: true });
    } else {
      this.heal(lo, amt - over, true);
      this.float(lo, '+' + amt, '#7dff7d');
      if (over > 0) this.addTimer(lo, { name: this.db.str('BUFF_LIFESWAP', 'Blood Surplus'), ticks: S.duration, buffs: { life: over }, magical: true });
    }
  };

  P.teleportAway = function (t, val) {
    if (t.sprite === 'final_boss') {
      this.float(t, this.db.str('POPUP_IMMUNE', 'Immune'), '#6699ff');
      return;
    }
    let x = t.x, y = t.y;
    // a spot that you can stand on and see across (the original's flag 256),
    // with ground under it (flag 32 is a drop), away from where it started
    let minR = Math.floor(0.5 * val);
    for (let k = 0; k < 30; k++) {
      const nx = R.int(t.x - val, t.x + val + 1), ny = R.int(t.y - val, t.y + val + 1);
      if ((nx - t.x) ** 2 + (ny - t.y) ** 2 >= minR * minR && this.map.inb(nx, ny) && this.canEnter(t, nx, ny) && !this.map.opaque(nx, ny) && !(this.map.drop && this.map.drop[this.map.i(nx, ny)])) {
        const l = this.lootAt(nx, ny);
        if (!l || l.kind !== 'chest') {
          x = nx;
          y = ny;
          break;
        }
      }
      minR -= 0.02 * val;
    }
    // a dragon thrown far loses its breath
    if (t.sprite === 'dragon_boss' && t.fireCharge > 0 && Math.hypot(x - t.x, y - t.y) > 3.1) {
      this.float(t, this.db.str('POPUP_INTERRUPTED', 'Interrupted'), '#ff8040');
      t.fireCharge = 0;
    }
    if (t.kind === 'mob') this.forceDropItem(t, false);
    t.x = x;
    t.y = y;
  };

  // A horn or a gunshot: everything nearby comes looking, and the shooter
  // is pushed back a step.
  P.alertAll = function (user, target, val) {
    for (const o of this.mobs) {
      if (!o.alive || dist(o.x, o.y, user.x, user.y) > val) continue;
      if (o.faction === 'monster' && o.aware <= 0 && !o.has('sleep')) this.huntTo(o, user.x, user.y, user, false);
    }
    if (!target) return;
    let dx = target.x - user.x, dy = target.y - user.y;
    if (Math.abs(dx) > Math.abs(dy) || (Math.abs(dx) === Math.abs(dy) && R.next() < 0.5)) {
      dx = dx > 0 ? 1 : -1;
      dy = 0;
    } else {
      dx = 0;
      dy = dy > 0 ? 1 : -1;
    }
    // the shot's recoil: a step back, even off an edge
    const nx = user.x - dx, ny = user.y - dy;
    if (this.map.inb(nx, ny) && this.map.get(nx, ny) !== 'doorClosed' && (this.canMoveTo(user, nx, ny, true) || this.lethalDropFor(user, nx, ny))) {
      const l = this.lootAt(nx, ny);
      if (!l || l.kind !== 'chest') {
        user.x = nx;
        user.y = ny;
        if (user.buff('flight') <= 0 && this.map.drop && this.map.drop[this.map.i(nx, ny)]) this.fallToDeath(user);
      }
    }
  };

  P.spellbook = function (user) {
    if (!user.isPlayer) return;
    const c = user.classId;
    const pool = [];
    const canDrop = (id) => this.spellPool && this.spellPool.includes(id);
    if (c !== 'FIGHTER') {
      if (canDrop('BERSERK')) pool.push('FRENZY');
      pool.push('INTIMIDATE');
    }
    if (c !== 'WIZARD') pool.push('LEECH', 'ENSLAVE', 'FORM_WISP');
    if (c !== 'THIEF') {
      if (canDrop('SHADOW_WALK')) pool.push('SHADOW_MASTERY');
      pool.push('FLASHBOMB');
    }
    if (c !== 'RANGER') pool.push('DETECT_DANGER');
    if (c !== 'PUGILIST') pool.push('SWEEP');
    if (c !== 'CLERIC') {
      if (canDrop('MAGIC_ARMOR')) pool.push('HOLY_LIGHT');
      pool.push('WRATH_OF_GOD');
    }
    if (c !== 'ALCHEMIST') pool.push('CONSTRUCT', 'COMBINE', 'PISTOL');
    pool.push('MIND_BLAST');
    const pick = pool[R.int(0, pool.length - 1)];
    const drop = (id) => {
      if (this.spellPool) this.spellPool = this.spellPool.filter((x) => x !== id);
    };
    if (pick === 'FRENZY') drop('BERSERK');
    else if (pick === 'SHADOW_MASTERY') drop('SHADOW_WALK');
    else if (pick === 'HOLY_LIGHT') drop('MAGIC_ARMOR');
    if (pick === 'DETECT_DANGER') {
      user.talentBuffs.detectDanger = (user.talentBuffs.detectDanger || 0) + 1;
      this.msg(this.db.str('SPELLBOOK_detectDanger', 'You feel perceptive!'));
    } else {
      const it = this.makeItem(pick);
      if (it) this.dropLoot({ x: user.x, y: user.y, kind: 'item', item: it }, true);
    }
  };

  P.craftItem = function (user, val) {
    let n = 0, pick = null;
    for (const r of this.db.potions) {
      if (r.Craftable >= 1 && r.Craftable <= val) {
        if (R.next() >= n / (n + 1)) pick = r;
        n++;
      }
    }
    if (!pick) return;
    const it = this.makeItem(pick.ID);
    if (it) this.dropLoot({ x: user.x, y: user.y, kind: 'item', item: it }, true);
  };

  P.readTome = function (user) {
    if (!user.isPlayer) return;
    let stats;
    const c = user.classId;
    if (c === 'FIGHTER') stats = ['life', 'attack', 'speed', 'defense'];
    else if (c === 'WIZARD' || c === 'PALADIN') stats = ['life', 'attack', 'defense', 'speed', 'faith', 'stealth', 'spellResist'];
    else if (c === 'ALCHEMIST') stats = ['life', 'attack', 'defense', 'speed', 'intelligence', 'stealth'];
    else stats = ['life', 'attack', 'defense', 'speed', 'intelligence', 'faith', 'stealth'];
    const st = stats[R.int(0, stats.length - 1)];
    let text = '';
    if (c === 'WIZARD' && R.next() <= 0.5) {
      user.talentBuffs.intelligence = (user.talentBuffs.intelligence || 0) + 1;
      this.showBuff(user, 1, 'intelligence');
      text = this.db.str('TOME_intelligence', '+1 intelligence') + ' ';
    }
    const amt = st === 'life' ? 2 : 1;
    user.talentBuffs[st] = (user.talentBuffs[st] || 0) + amt;
    this.showBuff(user, amt, st);
    this.msg(text + this.db.str('TOME_' + st, `+${amt} ${st}`));
  };

  P.renewal = function (user) {
    if (!user.isPlayer || user.totalHp <= 0) return;
    if (this.revertTalents) this.revertTalents(user);
    const xp = user.xp;
    const lv = (2 * Math.log(0.01 * xp + 2)) / Math.log(2) - 1;
    const next = 100 * Math.pow(2, 0.5 * (lv + 2)) - 200;
    // the gap to the next level, as ordinary XP: the Tower's XP scale and any
    // XP bonus still apply to it, as the original's gainExperience does
    this.gainXp(Math.ceil(next - xp));
    const life = user.buff('life');
    if (user.hp + life < 1) user.hp = 1 - life;
  };

  P.carapace = function (user) {
    if (!user.isPlayer) return;
    if (user.buff('carapace') > 0) {
      for (const sl of ['ARMOR', 'GLOVES', 'HAT', 'SHOES']) {
        const it = user.equip[sl];
        if (!it) continue;
        if (R.next() >= 0.35 + 0.5 * (1 / (1 + 0.3 * (it.enchantmentCount || 0)))) continue;
        let n = 0, pick = null;
        for (const [b, v] of Object.entries(it.buffs)) {
          if (v > 0 && !this.isFlag(b)) {
            if (R.next() >= n / (n + 1)) pick = b;
            n++;
          }
        }
        if (!pick) continue;
        it.enchantmentCount = (it.enchantmentCount || 0) + 1;
        const add = this.isPercent(pick) ? 10 : 1;
        it.buffs[pick] += add;
        this.nameItem(it);
        this.showBuff(user, add, pick);
      }
    } else {
      for (const id of ['CARAPACE_HAT', 'CARAPACE_GLOVES', 'CARAPACE_CHEST', 'CARAPACE_BOOTS']) {
        const it = this.makeItem(id);
        if (!it) continue;
        it.legendary = true;
        user.equip[it.slot] = it;
      }
      // you become the carapace: its own look, in its one skin tone
      user.sprite = 'carapace';
      user.skin = 0;
      this.showWeaponDamage(user);
      user.talentBuffs.carapace = (user.talentBuffs.carapace || 0) + 1;
      this.float(user, 'Carapace!', '#9f9'); // ours
    }
  };

  P.summonMinions = function (user, S, packType) {
    const cx = Math.floor(0.5 * (this.player.x + user.x)), cy = Math.floor(0.5 * (this.player.y + user.y));
    const packs = [...this.db.mobpacks.keys()].filter((k) => k === packType || k.startsWith(packType));
    const packId = packs.length ? R.pick(packs) : null;
    const before = this.mobs.length;
    if (packId) {
      const variants = this.db.mobpacks.get(packId);
      const v = R.pick(variants);
      for (const mid of [v.MobID1, v.MobID2, v.MobID3, v.MobID4, v.MobID5, v.MobID6].filter(Boolean)) {
        const m = this.spawnMob(mid, cx, cy, R, true);
        if (!m) continue;
        m.summoned = true;
        m.packId = user.packId;
        m.tier = user.tier || 0;
        m.aware = m.maxAware;
        m.neverSeen = false;
        m.lastSaw = [this.player.x, this.player.y];
        m.lastSawTimer = 10;
      }
    }
    for (const m of this.mobs.slice(before)) {
      if (user.faction === 'player') {
        if (user.has('permanentAlly')) this.addTimer(m, { name: S.name, ticks: FOREVER, buffs: { charm: 1, permanentAlly: 1 } });
        else this.addTimer(m, { name: this.db.str('TIMER_CHARM', 'Charm'), ticks: 90, buffs: { charm: 1 } });
      }
      this.float(m, this.db.str('POPUP_SUMMON', 'Summoned'), '#2db6d2');
      // CqActor.applyEffect summon_c2spiderminions: the spiders slide out of
      // their summoner (0.3 s, easing out); Asterion's minions just appear
      if (packType === 'C2SpiderMinions') this.events.push({ type: 'actorSlide', a: m, from: [user.x, user.y] });
    }
  };

  // Lands the thrown item near the target: past it on a hit, short of it on
  // a block.
  P.dropCloneItem = function (S, t, user, sign) {
    if (!S.item) return;
    const vx = sign * (t.x - user.x), vy = sign * (t.y - user.y);
    let best = null, score = 0, ties = 0;
    for (let x = t.x - 2; x <= t.x + 2; x++)
      for (let y = t.y - 2; y <= t.y + 2; y++) {
        // open ground or a drop (flag 32), where it falls
        const drop = this.map.inb(x, y) && this.map.drop && this.map.drop[this.map.i(x, y)];
        if (!this.map.inb(x, y) || !(this.map.standable(x, y) || drop) || this.lootAt(x, y)) continue;
        if (Math.abs(x - t.x) > 1 || Math.abs(y - t.y) > 1) {
          const ax = Math.floor(0.5 * (x + t.x)), ay = Math.floor(0.5 * (y + t.y));
          const bx = Math.ceil(0.5 * (x + t.x)), by = Math.ceil(0.5 * (y + t.y));
          if (!this.map.standable(ax, ay) || !this.map.standable(bx, by)) continue;
        }
        const d = vx * (x - t.x) + vy * (y - t.y);
        const s = 1 + (d >= 0 ? 2 : 0) + (this.actorAt(x, y) ? 0 : 1);
        if (s > score) {
          best = [x, y];
          ties = 1;
          score = s;
        } else if (s === score) {
          if (R.next() <= 1 / (1 + ties)) best = [x, y];
          ties++;
        }
      }
    if (!best) return;
    const it = this.makeItem(S.id);
    if (!it) return;
    // it flies out of the target for 0.3 s, easing out; over a drop it
    // starts to spin and shrink at 0.2 s and is gone at 0.65 s
    const m = this.map;
    if (m.drop && m.drop[m.i(best[0], best[1])] && !m.standable(best[0], best[1])) {
      this.events.push({ type: 'itemFall', from: [t.x, t.y], to: best, sheet: it.kind === 'spell' ? 'spells' : 'items', sprite: it.sprite });
      return;
    }
    const l = { x: best[0], y: best[1], kind: 'item', item: it };
    this.loot.push(l);
    this.events.push({ type: 'lootFly', l, from: [t.x, t.y], dur: 0.3 });
  };

  P.showWalls = function (cx, cy, r) {
    const m = this.map;
    for (let y = Math.max(0, cy - r); y <= Math.min(m.h - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(m.w - 1, cx + r); x++) {
        if (dist(x, y, cx, cy) > r + 0.5) continue;
        if (m.passable(x, y) || this.allBlocked(x, y)) continue;
        m.seen[m.i(x, y)] = 1;
      }
  };

  P.showLoot = function (cx, cy, r, filter = null) {
    const m = this.map;
    let n = 0;
    for (const l of this.loot) {
      if (filter && !filter(l)) continue;
      if (Math.abs(l.x - cx) > r || Math.abs(l.y - cy) > r || dist(l.x, l.y, cx, cy) > r + 0.5) continue;
      m.seen[m.i(l.x, l.y)] = 1;
      l.revealed = true;
      n++;
    }
    return n;
  };

  P.showAll = function () {
    const m = this.map;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (!this.allBlocked(x, y)) m.seen[m.i(x, y)] = 1;
  };

  // Solid rock with nothing walkable around it.
  P.allBlocked = function (x, y) {
    const m = this.map;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!m.inb(nx, ny)) continue;
        if (m.passable(nx, ny) || m.isDoor(nx, ny)) return false;
      }
    return true;
  };

  // ---------- polymorph ----------
  P.applyPolymorph = function (a, ticks) {
    const typeName = a.kind === 'mob' ? a.sprite || '' : '';
    if (a.sprite === 'dragon_boss' || a.sprite === 'final_boss' || typeName.startsWith('large_') || a.behaviour === 'Trap') {
      this.float(a, this.db.str('POPUP_IMMUNE', 'Immune'), '#6699ff');
      return;
    }
    this.removeTimer(a, 'polymorph');
    // (the original: around the level's enemy reference level, and the tier
    // of what it was, no higher than the level's own)
    const lvl = 1 + Math.round((0.5 + 0.5 * R.next()) * this.refLevel());
    const tier = Math.min(a.kind === 'mob' ? a.tier || 0 : 0, this.enemyTier());
    let row = null;
    if (R.next() < 0.1) {
      if (R.next() < 0.5) {
        row = this.pickMobRow('Chicken');
        if (this.hasSpy('', 'chicken')) this.giveChickenBuff();
      } else row = this.pickMobRow('Horror');
    }
    else {
      for (let k = 0; k < 3; k++) {
        // CqLevel.getRandomMobPackForLevel: this act's own packs at that
        // level (the Tower's: towerpacks.txt round it). It drew from every
        // pack in the game, every act's and the Tower's, so anything could
        // come of it, bosses such as Xiatol and Shiurath included.
        const pack = this.isTower ? towerPack(this, R, lvl) : this.packForLevel(R, lvl);
        row = pack && pack.MobID1 ? this.pickMobRow(String(pack.MobID1).replace(/^!/, '')) : null;
        if (!row) continue;
        if (row.Sprite.startsWith('large_')) {
          row = this.pickMobRow('Guard');
          continue;
        }
        const a0 = typeName.split('_')[0], b0 = row.Sprite.split('_')[0];
        if (a0 !== b0) break;
      }
    }
    if (!row) row = this.pickMobRow('Chicken');
    if (row) this.applyPolymorphToType(a, ticks, row, tier);
  };

  P.pickMobRow = function (mobId) {
    const rows = this.db.mobsById.get(mobId);
    if (!rows || !rows.length) return null;
    return R.weighted(rows, (q) => Math.max(1, q.Weight)) || rows[0];
  };

  P.applyPolymorphToType = function (a, ticks, row, tier) {
    const atk = row.Attack + 3 * tier, dfn = row.Defense + 3 * tier, spd = row.Speed + 3 * tier;
    let vit = R.int(row.VitalityMin, Math.max(row.VitalityMin, row.VitalityMax));
    vit = Math.ceil(0.5 * a.maxHp + 0.5 * vit * (1 + 1.5 * tier));
    a.polyDamageMin = Math.round(row.DamageMin * (1 + 0.6 * tier));
    a.polyDamageMax = Math.round(row.DamageMax * (1 + 0.6 * tier));
    a.polySprite = row.Sprite;
    a.polySpells = [];
    this.events.push({ type: 'actorBurst', a }); // as applyPolymorphToType
    for (const sid of [row.Spell1, row.Spell2, row.Spell3]) {
      if (!sid || sid === 'ALLY') continue;
      const sp = this.makeSpell(sid);
      if (sp) {
        sp.intrinsic = true;
        a.polySpells.push(sp);
      }
    }
    this.addTimer(a, {
      name: this.db.str('TIMER_POLYMORPH', 'Polymorph'), ticks: ticks < 0 ? FOREVER : ticks, magical: true,
      buffs: { polymorph: 1, attack: atk - a.attack, defense: dfn - a.defense, speed: spd - a.speed, life: vit - a.maxHp },
    });
    this.float(a, this.db.str('POPUP_POLYMORPH', 'Polymorph'), '#ff8040');
  };

  // ---------- timers ----------
  P.addTimer = function (a, t) {
    const buffs = { ...(t.buffs || {}) };
    // the Ashmother chokes on her breath as Xiatol does (Act 4 (beta))
    if (a.ashmother) this.ashInterrupt(a, buffs);
    // slowing, sleep, charm, paralysis or daze stop the dragon's fire breath
    if (a.sprite === 'dragon_boss' && a.fireCharge > 0 && (buffs.speed < 0 || buffs.sleep || buffs.charm || buffs.paralysis || buffs.daze)) {
      this.float(a, this.db.str('POPUP_INTERRUPTED', 'Interrupted'), '#ff8040');
      a.fireCharge = 0;
    }
    if (buffs.poison && a.has('antivenom')) {
      if (a.isPlayer) this.ach('ACH_MISC_ANTIVENOM');
      return null;
    }
    // CqActor.addTimer: a merchant can't be charmed, only calmed, and
    // charming one also forgives most of your quarrels with merchants
    if (a.isMerchant && buffs.charm && !buffs.permanentAlly) {
      delete buffs.charm;
      buffs.calm_enemy = 1;
      this.makeCalm(a);
      if (this.merchantsAngered >= 2) this.merchantsAngered = 1;
    }
    let ticks = t.ticks;
    let changedHp = false;
    for (const [stat, v] of Object.entries(buffs)) {
      switch (stat) {
        case 'life':
          if (buffs.polymorph > 0) {
            const life = a.buff('life');
            const ratio = (a.hp + life) / (a.maxHp + life);
            const nl = life + v;
            a.hp = Math.ceil(ratio * (a.maxHp + nl)) - nl;
          } else if (v < 0) a.hp -= v;
          if (a.hp <= -(a.buff('life') + v)) a.hp = -(a.buff('life') + v) + 1;
          else if (a.hp > a.maxHp) a.hp = a.maxHp;
          changedHp = true;
          break;
        case 'invisible':
          this.float(a, this.db.str('POPUP_INVIS', 'Vanished'), '#3260c8');
          break;
        case 'sleep':
          this.float(a, this.db.str('POPUP_SLEEP', 'Sleep'), '#ffff00');
          break;
        case 'charm':
          if (a.kind === 'mob') this.forceDropItem(a, false);
          a.faction = 'player';
          if (!buffs.enslave && !buffs.permanentAlly) this.float(a, this.db.str('POPUP_CHARM', 'Charm'), '#ff8040');
          this.metaGainAlly();
          break;
        case 'fear':
          this.float(a, this.db.str('POPUP_FEAR', 'Fear'), '#008080');
          break;
        case 'paralysis':
          this.float(a, this.db.str('POPUP_PARALYSIS', 'Paralysed'), '#008080');
          break;
        case 'blind':
          this.float(a, this.db.str('POPUP_BLIND', 'Blind'), '#008080');
          break;
        case 'polymorph':
          break;
        case 'faith_thorns':
          delete buffs.faith_thorns;
          buffs.thorns = (buffs.thorns || 0) + this.calcFaithThorns(a);
          break;
        case 'enslave':
          a.faction = 'player';
          this.float(a, this.db.str('POPUP_ENSLAVE', 'Enslave'), '#ff8040');
          break;
        case 'permanentAlly':
          a.faction = 'player';
          break;
        case 'daze':
          if (a.isPlayer) ticks = Math.floor((ticks * (100 - a.buff('daze_reduce'))) / 100);
          this.float(a, this.db.str('POPUP_DAZE', 'Dazed'), '#008080');
          break;
        case 'taunt':
          this.float(a, this.db.str('POPUP_TAUNT', 'Taunted'), '#008080');
          break;
      }
    }
    const timer = {
      name: t.name || '', ticks, total: ticks, buffs, spellId: t.spellId, icon: t.icon, onEnd: t.onEnd, source: t.source,
      permanent: t.permanent || ticks >= FOREVER, magical: !!t.magical, isItem: !!t.isItem,
    };
    a.timers.push(timer);
    if (buffs.metabolic) {
      const life = a.buff('life');
      if (a.hp <= -life) a.hp = -life + 1;
      else if (a.hp > a.maxHp) a.hp = a.maxHp;
    }
    if (a.isPlayer && changedHp) this.updateMinHp(a);
    if (a.isPlayer && buffs.flight > 0 && timer.icon !== 'windrunners') this.updateWindrunner(a);
    if (a.isPlayer) this.metaTimerAdded(a);
    return timer;
  };

  P.calcFaithThorns = function (a) {
    return Math.max(0, Math.floor((a.stat('faith') - 7) / 2));
  };

  // What ending a timer does (quietly when it was removed early).
  P.applyTimerEffect = function (a, t, quiet) {
    if (!a.alive) return;
    let announce = false, gone = false;
    for (const [stat, v] of Object.entries(t.buffs)) {
      switch (stat) {
        case 'life': {
          if (t.buffs.polymorph > 0) {
            const life = a.buff('life');
            const old = life + v;
            const ratio = (a.hp + old) / (a.maxHp + old);
            a.hp = Math.ceil(ratio * (a.maxHp + life)) - life;
          } else if (v < 0) a.hp += v;
          else if (v > 0) {
            const room = a.hp - (1 - a.buff('life'));
            this.float(a, '-' + Math.min(v, Math.max(0, room)), '#ff6060');
          }
          const life = a.buff('life');
          if (a.hp <= -life) a.hp = -life + 1;
          else if (a.hp > a.maxHp) a.hp = a.maxHp;
          announce = true;
          break;
        }
        case 'invisible':
          if (!a.has('invisible')) announce = true;
          break;
        case 'sleep':
          if (!a.has('sleep')) {
            if (a.kind === 'mob') {
              a.aware = 0;
              a.skipNextTurn = true;
            }
            announce = true;
          }
          break;
        case 'charm':
          if (!a.has('charm')) {
            a.faction = a.isPlayer || a.kind === 'dog' ? 'player' : a.isMerchant ? 'neutral' : 'monster';
            if (a.kind === 'mob' && this.visible(a.x, a.y)) {
              a.aware = 0;
              this.alert(a, this.player, false);
            }
            announce = true;
          }
          break;
        case 'fear':
          if (!a.has('fear')) {
            if (a.kind === 'mob') a.skipNextTurn = true;
            announce = true;
          }
          break;
        case 'polymorph':
          if (!a.has('polymorph')) {
            a.polySprite = null;
            a.polySpells = null;
            announce = true;
            this.events.push({ type: 'actorBurst', a });
          }
          break;
        case 'flight':
          if (a.isPlayer && t.icon !== 'windrunners') this.updateWindrunner(a);
          if (!a.has('flight')) {
            if (this.map.noGround(a.x, a.y)) this.fallToDeath(a);
            announce = true;
          }
          break;
        case 'magicMirror':
          if (!a.has('magicMirror')) {
            this.float(a, this.db.str('POPUP_MIRROR_EXPIRED', 'Vanished'), '#909090');
            this.events.push({ type: 'actorBurst', a });
            gone = true;
          }
          break;
        case 'metabolic': {
          const life = a.buff('life');
          if (a.hp <= -life) a.hp = -life + 1;
          else if (a.hp > a.maxHp) a.hp = a.maxHp;
          announce = true;
          break;
        }
        default:
          announce = true;
      }
    }
    if (gone) {
      a.alive = false;
      a.vanished = true;
      this.events.push({ type: 'vanish', a });
      return;
    }
    if (t.onEnd) t.onEnd(a);
    if (!quiet && announce && t.name) this.float(a, t.name + ' ' + this.db.str('POPUP_EXPIRED', 'wears off'), '#909090');
    if (a.isPlayer) this.updateMinHp(a);
  };

  // Removes every timer carrying a stat; returns how many went.
  P.removeTimer = function (a, stat) {
    let n = 0;
    for (let k = a.timers.length - 1; k >= 0; k--) {
      const t = a.timers[k];
      if (!t || !(stat in t.buffs)) continue;
      a.timers.splice(k, 1);
      this.applyTimerEffect(a, t, true);
      n++;
    }
    return n;
  };
  P.removeStat = P.removeTimer;

  // CqActor.breakInvisible: text undefined gives the usual line, '' none
  P.breakInvisible = function (a, text) {
    if (a.isMerchant && a.sneaking) a.sneaking = false;
    if (!a.has('invisible')) return;
    this.removeTimer(a, 'invisible');
    if (text === '') return;
    if (text == null)
      text = a.isPlayer ? this.db.str('POPUP_INVIS_BROKEN', 'You reappear') : this.db.str('POPUP_INVIS_BREAK1', 'An invisible ') + a.name + this.db.str('POPUP_INVIS_BREAK2', ' appears!');
    this.float(a, text, '#6699ff');
  };

  P.breakCharm = function (a) {
    if (a.has('charm') && !a.has('permanentAlly')) {
      a.faction = 'monster';
      this.removeTimer(a, 'charm');
      this.float(a, this.db.str('POPUP_CHARM_BREAK', 'Charm broken!'), '#909090');
      if (a.kind === 'mob') this.alert(a, this.player, true);
    }
  };

  // Windrunners: moving the same way three steps running gives flight, and
  // (unless something else already gives flight) +4 speed and +2 stealth.
  P.breakWindrunner = function (p, track = true) {
    if (!p || !p.isPlayer) return;
    const k = p.timers.findIndex((t) => t.icon === 'windrunners');
    if (k >= 0) this.applyTimerEffect(p, p.timers.splice(k, 1)[0], true);
    if (track) {
      p.lastLastTile = p.lastTile ? [...p.lastTile] : [p.x, p.y];
      p.lastTile = [p.x, p.y];
    }
  };
  P.activateWindrunner = function (p) {
    if (!p.timers.some((t) => t.icon === 'windrunners')) {
      p.timers.push({ name: this.db.str('WINDRUNNERS', 'Windrunners'), ticks: FOREVER, total: FOREVER, buffs: {}, icon: 'windrunners', permanent: true, isItem: true, magical: false });
    }
    this.updateWindrunner(p);
  };
  P.updateWindrunner = function (p) {
    const w = p.timers.find((t) => t.icon === 'windrunners');
    if (!w) return;
    const otherFlight = p.timers.some((t) => t !== w && (t.buffs.flight || 0) > 0);
    w.buffs = otherFlight ? { flight: 1 } : { speed: 4, stealth: 2, flight: 1 };
  };

  P.isPercent = isPercentStat;
  P.isFlag = isFlagStat;

  // Unused here, but kept for spell charge math elsewhere.
  P.spellStatFactor = statFactor;
  P.AP_TURN = AP_TURN;
}
