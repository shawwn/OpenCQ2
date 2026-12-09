// The bosses' scripted entrances, as the original's GameState (awakenBoss,
// spawnDragon, spawnFinalBoss, panToActor) and CqFinalBoss.
import { R } from './rng.js';

const isEye = (m) => typeof m.sprite === 'string' && m.sprite.startsWith('final_boss_eye');

export function installBosses(Game) {
  const P = Game.prototype;

  // The original's panToActor: after `delay` seconds the camera moves to the
  // actor for `dur` seconds, sight opens around `at`, and its name is shown.
  P.panTo = function (a, delay, dur, at) {
    this.inCutscene = true;
    this.events.push({ type: 'pan', a, delay, dur, at: at || [a.x, a.y], name: a.isPlayer ? '' : a.name });
  };
  P.music = function (name, delay = 0) {
    this.events.push({ type: 'music', name, delay });
  };

  // ---------- Act 1: Asterion ----------
  // Seeing the minotaur boss, or opening the double door, wakes it: every
  // minotaur hunts you, and the boss gets its entrance.
  P.awakenBoss = function () {
    const p = this.player;
    let boss = null;
    for (const m of this.mobs) {
      if (!m.alive || typeof m.sprite !== 'string') continue;
      if (m.sprite === 'minotaur_boss') {
        boss = m;
        break;
      }
      if (m.sprite.includes('minotaur')) this.huntTo(m, p.x, p.y, p, false);
    }
    if (!boss || boss.revealed) return;
    boss.revealed = true;
    this.bossScriptFlag = true;
    this.music(null);
    this.panTo(boss, 0.6, 3);
    this.huntTo(boss, p.x, p.y, p, false);
    this.music('BossTheme', 2);
  };

  // ---------- Act 2: Xiatol ----------
  // On the dragon's lair, killing a dragonling (or enslaving all but one, or
  // a dragonling raising the alarm) brings the dragon.
  P.dragonTrigger = function (m, why) {
    if (this.chapter !== 2 || this.levelIndex !== this.plotRows.length - 1 || this.bossScriptFlag) return;
    if (!String(m.sprite || '').includes('dragonling')) return;
    if (why === 'enslave') {
      const left = this.mobs.filter((o) => o.alive && String(o.sprite || '').includes('dragonling') && o.faction === 'monster' && !o.has('charm')).length;
      if (left >= 2) return;
    }
    this.spawnDragon();
    this.bossScriptFlag = true;
  };

  P.spawnDragon = function () {
    const p = this.player, m = this.map;
    this.music(null);
    for (const o of this.mobs) if (o.alive && o.kind === 'mob' && o.faction === 'monster') this.huntTo(o, p.x, p.y, p, false);
    // a clear 3x3 spot, 3 to 7 tiles away and toward the top of the map,
    // preferably with no one in it
    let bx = 12, by = 12, total = 0, any = true;
    for (let x = 1; x < m.w - 1; x++)
      for (let y = 1; y < m.h - 1; y++) {
        let blocked = false, occupied = false;
        for (let i = x - 1; i <= x + 1 && !blocked; i++)
          for (let j = y - 1; j <= y + 1; j++) {
            if (!m.passable(i, j) && m.get(i, j) !== 'doorOpen') {
              blocked = true;
              break;
            }
            const o = this.actorAt(i, j);
            if (o) {
              if (o === p || o === this.dog) {
                blocked = true;
                break;
              }
              occupied = true;
            }
          }
        if (blocked || (!any && occupied)) continue;
        const d = Math.hypot(x - p.x, y - p.y);
        let w = 2 - y / m.h;
        if (d < 3 || d > 7) w *= 0.01;
        if (w <= 0) continue;
        if (any && !occupied) {
          total = 0;
          any = false;
        }
        total += w;
        if (R.next() < w / total) {
          bx = x;
          by = y;
        }
      }
    const d = this.spawnMob('DragonBoss', bx, by, this.lrng || R, true);
    if (!d) return;
    d.isBoss = true;
    d.isFinal = true;
    d.big = true;
    d.revealed = true;
    this.boss = d;
    d.facing = Math.sign(p.x - bx) || 1;
    this.panTo(d, 1.2, 3.6);
    this.huntTo(d, p.x, p.y, p, false);
    this.music('BossTheme', 2);
  };

  // ---------- Act 3: Shiurath ----------
  // Climbing to the top of the arena wakes it: hidden at first, felt only
  // through the eyes in the walls, the tentacles and the things it calls.
  P.finalBossCheck = function () {
    if (this.chapter !== 3 || this.levelIndex !== this.plotRows.length - 1 || this.bossScriptFlag) return;
    if (!this.player.alive || this.player.y > 12) return;
    this.bossScriptFlag = true;
    this.spawnFinalBoss();
  };

  P.spawnFinalBoss = function () {
    const p = this.player;
    this.music(null);
    const b = this.spawnMob('FinalBoss', 12, 2, this.lrng || R, true);
    if (!b) return;
    b.isBoss = true;
    b.isFinal = true;
    // hidden, it stands on no tile: it is kept apart from the level's monsters
    b.hiddenBoss = true;
    this.mobs.splice(this.mobs.indexOf(b), 1);
    this.hiddenBoss = b;
    b.eyeSpawnCount = 0;
    b.moveEyesTimer = 0;
    b.aggravation = 0;
    this.boss = b;
    this.panTo(p, 1.2, 2.6);
    this.spawnBossEye(b, 2);
    this.spawnTentacle(b, 4);
    this.spawnBossEye(b, 2);
    this.spawnHarasser(b, 2);
    this.spawnBossEye(b, 3);
    this.spawnTentacle(b, 4);
    this.spawnBossEye(b, 2);
    this.music('FinalBossTheme', 2);
  };

  // Is (x, y) inside the hidden boss's own area (where nothing spawns)?
  const nearBoss = (b, x, y) => x >= b.x - 3 && x <= b.x + 3 && y <= b.y + 3;

  P.spawnTentacle = function (b, n) {
    const p = this.player, m = this.map;
    const x0 = Math.max(4, p.x - 4), x1 = Math.min(m.w - 4, p.x + 5);
    const y0 = Math.max(4, p.y - 4), y1 = Math.min(m.h - 4, p.y + 5);
    let made = 0;
    for (let tries = 100; tries > 0; tries--) {
      const x = Math.floor(x0 + R.next() * (x1 - x0)), y = Math.floor(y0 + R.next() * (y1 - y0));
      if (nearBoss(b, x, y)) continue;
      if (m.passable(x, y) && !this.actorAt(x, y) && !this.actorAt(x - 1, y) && !this.actorAt(x + 1, y) && !this.actorAt(x, y - 1) && !this.actorAt(x, y + 1)) {
        const t = this.spawnMob('FinalBossTen', x, y, R, true);
        if (t && ++made === n) break;
      }
    }
  };

  P.spawnHarasser = function (b, n, id = 'Eyeball') {
    const p = this.player, m = this.map;
    let made = 0;
    for (let tries = 100; tries > 0; tries--) {
      const x = Math.floor(2 + R.next() * (m.w - 4)), y = Math.floor(2 + R.next() * (m.h - 4));
      if (!this.visible(x, y) && m.passable(x, y) && !this.actorAt(x, y)) {
        const h = this.spawnMob(id, x, y, R, true);
        if (h) {
          this.huntTo(h, p.x, p.y, p, false);
          if (++made === n) break;
        }
      }
    }
  };

  // Eyes open in the walls, beside open floor.
  P.spawnBossEye = function (b, n) {
    const m = this.map;
    let made = 0;
    for (let tries = 100; tries > 0; tries--) {
      const x = Math.floor(4 + R.next() * (m.w - 8)), y = Math.floor(4 + R.next() * (m.h - 8));
      if (nearBoss(b, x, y)) continue;
      if (!m.passable(x, y) && !this.actorAt(x, y) && (m.passable(x - 1, y) || m.passable(x + 1, y) || m.passable(x, y - 1) || m.passable(x, y + 1))) {
        const e = this.spawnMob('FinalBossEye', x, y, R, true);
        if (e) {
          e.bossEye = true;
          if (++made === n) break;
        }
      }
    }
  };

  // Every hurt to an eye hurts the boss too, and angers it.
  P.onBossEyeHurt = function (eye, dmg, killed) {
    const b = this.boss;
    if (!b || !b.alive || !b.hiddenBoss) return;
    if (killed) b.eyeSpawnCount++;
    b.hp -= dmg;
    b.aggravation += dmg;
    if (b.hp <= 0) this.kill(this.player, b);
  };

  // Some eyes close and others open elsewhere.
  P.moveBossEyes = function (b, n) {
    const eyes = this.mobs.filter((o) => o.alive && isEye(o));
    let count = eyes.length;
    this.spawnBossEye(b, n);
    if (count < 28) {
      this.spawnBossEye(b, 1);
      if (R.next() < 0.5) this.spawnBossEye(b, 1);
    }
    for (let k = eyes.length - 1; k >= 0 && n > 0; k--) {
      if (R.next() < n / count) {
        this.removeMob(eyes[k]);
        n--;
      }
      count--;
    }
  };

  P.removeMob = function (o) {
    o.alive = false;
    o.removed = true;
    const k = this.mobs.indexOf(o);
    if (k >= 0) this.mobs.splice(k, 1);
    this.events.push({ type: 'fadeOut', a: o });
  };

  // The hidden boss's turn (CqFinalBoss.act before it shows itself).
  P.hiddenBossTurn = function (b) {
    if (b.hp < 0.33 * b.maxHp) {
      b.hiddenBoss = false;
      for (const o of this.mobs.slice()) if (o.alive && isEye(o)) this.removeMob(o);
      this.clearUnder(b);
      b.big = true;
      b.revealed = true;
      this.hiddenBoss = null;
      this.mobs.push(b);
      this.panTo(b, 0, 3.2);
      this.alert(b, this.player, true);
      return;
    }
    if (++b.moveEyesTimer >= 12) {
      this.moveBossEyes(b, 3);
      if (b.eyeSpawnCount > 0) {
        this.spawnBossEye(b, b.eyeSpawnCount);
        b.eyeSpawnCount = 0;
      }
      b.moveEyesTimer = 0;
    }
    if (b.aggravation > 10 && R.next() < 0.01 * b.aggravation) {
      if (R.next() < 0.5) {
        this.spawnTentacle(b, 1 + Math.floor(2.5 * R.next()));
        b.aggravation -= 10;
      } else if (R.next() < 0.33) {
        this.spawnHarasser(b, 1, 'Horror');
        b.aggravation -= 40;
      } else {
        this.spawnHarasser(b, 1);
        b.aggravation -= 15;
      }
    }
  };

  // Showing itself, the boss takes its whole area: whatever stood there is
  // pushed out (the original's clearArea).
  P.clearUnder = function (b) {
    for (let y = b.y - 1; y <= b.y + 2; y++)
      for (let x = b.x - 2; x <= b.x + 2; x++) {
        const o = this.actorAt(x, y);
        if (!o || o === b) continue;
        const spot = this.freeSpotNear(x, y, (i, j) => !footprintHas(b, i, j));
        if (spot) [o.x, o.y] = spot;
      }
  };

  // The tiles a big monster covers: the dragon 3x3, the shown final boss
  // five wide and four tall; the hidden final boss covers none.
  const footprintHas = (o, x, y) => {
    if (o.sprite === 'dragon_boss') return Math.abs(x - o.x) <= 1 && Math.abs(y - o.y) <= 1;
    if (o.sprite === 'final_boss') return !o.hiddenBoss && x >= o.x - 2 && x <= o.x + 2 && y >= o.y - 1 && y <= o.y + 2;
    return x === o.x && y === o.y;
  };
  Game.footprintHas = footprintHas;

  // A free walkable tile near (x, y), searching outward.
  P.freeSpotNear = function (x, y, ok = () => true) {
    for (let r = 1; r < 8; r++)
      for (let j = y - r; j <= y + r; j++)
        for (let i = x - r; i <= x + r; i++) {
          if (Math.max(Math.abs(i - x), Math.abs(j - y)) !== r) continue;
          if (this.map.passable(i, j) && !this.actorAt(i, j) && ok(i, j)) return [i, j];
        }
    return null;
  };
}
