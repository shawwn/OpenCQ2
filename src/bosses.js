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
  // The level's music changes (CqLevel.playMusic/stopMusic); remembered so a
  // reload resumes it, as the original's resumeMusic.
  P.music = function (name, delay = 0) {
    this.bossMusic = name || '';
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
    // createAndAddMob: right on the chosen spot; CqDragon.setTilePos then
    // clears anyone out of its 3x3
    const d = this.spawnMob('DragonBoss', bx, by, this.lrng || R, 'exact');
    if (!d) return;
    this.clearArea(bx - 1, by - 1, bx + 1, by + 1, d);
    d.isBoss = true;
    d.isFinal = true;
    d.big = true;
    d.revealed = true;
    this.boss = d;
    d.facing = Math.sign(p.x - bx) || 1;
    this.dragonFace(d, p.x - bx, p.y - by);
    // CqDragon.cutsceneFlyIn: unseen for 1.5 s, then it swoops in
    this.events.push({ type: 'flyIn', a: d, delay: 1.5 });
    this.panTo(d, 1.2, 3.6);
    this.huntTo(d, p.x, p.y, p, false);
    this.music('BossTheme', 2);
  };

  // ---------- Xiatol's own ways (CqDragon) ----------
  // Its turn: it swipes at whatever stands just beyond its body, steps
  // toward where it last saw you, and when frustrated draws breath
  // ("Inhale") and two turns later breathes fire around that spot.
  // CqDragon.faceDirection: up, down, left or right, by the larger step
  P.dragonFace = function (m, dx, dy) {
    if (!dx && !dy) return;
    m.faceDir = Math.abs(dy) > Math.abs(dx) ? [0, Math.sign(dy)] : [Math.sign(dx), 0];
    if (m.faceDir[0]) m.facing = m.faceDir[0];
  };

  P.dragonTurn = function (m) {
    const p = this.player;
    m.frustration = (m.frustration || 0) + 1;
    this.extinguishFires(m);
    m.lastSawTimer--;
    if (m.lastSaw && m.x === m.lastSaw[0] && m.y === m.lastSaw[1]) m.lastSawTimer = 0;
    if (this.factionOf(m) !== 'player') this.updateAwareness(m);
    else m.aware = m.maxAware;
    const target = this.perceive(m);
    if (m.has('paralysis')) {
      if (target) this.dragonFace(m, target.x - m.x, target.y - m.y);
      return;
    }
    if (!target || m.neverSeen || m.aware < 1 || m.lastSawTimer <= 0) return this.actUnaware(m);
    if (m.fireCharge >= 2) {
      this.castFire(m, m.fireTarget[0], m.fireTarget[1]);
      m.fireCharge = 0;
    } else if (m.fireCharge > 0) {
      m.fireCharge++;
      return;
    }
    if (m.skipNextTurn) {
      if (m.aware > 0) this.dragonFace(m, target.x - m.x, target.y - m.y);
      m.skipNextTurn = false;
      return;
    }
    this.alertPackmates(m, target);
    if (m.aware === m.maxAware && m.inSightTimer >= 2 && this.tryCastSpells(m, target)) return;
    if (m.has('blind') || (m.has('daze') && R.next() < 0.67)) {
      if (m.frustration >= 0) m.frustration++;
      return this.dragonRandom(m);
    }
    if (m.has('fear') || m.has('paralysis')) {
      if (m.frustration >= 0) m.frustration++;
      return this.dragonPath(m, true);
    }
    if (m.has('taunt')) return this.dragonPath(m, false);
    if (m.frustration > 7 && R.next() < 0.5) {
      const [tx, ty] = m.lastSaw || [target.x, target.y];
      this.float(m, this.db.str('POPUP_DRAGONFIRE_1', 'Inhale'), '#ff8040');
      this.dragonFace(m, tx - m.x, ty - m.y);
      m.fireTarget = [tx, ty];
      m.fireCharge = 1;
      m.frustration = -5;
      return;
    }
    const face = m.faceDir || [m.facing || 1, 0];
    if (this.dragonWillAttack(m, face)) return this.dragonAct(m, face[0], face[1]);
    for (const d of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (!this.dragonWillAttack(m, d)) continue;
      m.faceDir = d;
      if (d[0]) m.facing = d[0];
      // with someone also off to one side, it sidesteps to bring them in
      const bx = m.x + 2 * d[0], by = m.y + 2 * d[1];
      const a1 = this.actorAt(bx + d[1], by - d[0]), a2 = this.actorAt(bx - d[1], by + d[0]);
      if (a1 && a1 !== m && this.canAttack(m, a1) && this.canEnter(m, m.x + d[1], m.y - d[0])) this.dragonAct(m, d[1], -d[0]);
      else if (a2 && a2 !== m && this.canAttack(m, a2) && this.canEnter(m, m.x - d[1], m.y + d[0])) this.dragonAct(m, -d[1], d[0]);
      m.faceDir = d;
      return true;
    }
    return this.dragonPath(m, false);
  };

  // Is there something to hit in the row just beyond its body that way?
  P.dragonWillAttack = function (m, [dx, dy]) {
    const x = m.x + 2 * dx, y = m.y + 2 * dy;
    for (let k = -1; k <= 1; k++) {
      const o = this.actorAt(x + dy * k, y + dx * k);
      if (o && o !== m && this.canAttack(m, o)) return true;
    }
    return false;
  };

  // A step: everything its body would cover is struck; if nothing is there
  // it moves.
  P.dragonAct = function (m, dx, dy) {
    let met = false, hit = false;
    const struck = new Set();
    for (let j = m.y + dy - 1; j <= m.y + dy + 1; j++)
      for (let i = m.x + dx - 1; i <= m.x + dx + 1; i++) {
        const o = this.actorAt(i, j);
        if (!o || o === m || struck.has(o)) continue;
        struck.add(o);
        met = true;
        if (this.canAttack(m, o)) {
          this.attack(m, o);
          hit = true;
        }
      }
    if (met) {
      if (hit) {
        m.faceDir = [dx, dy];
        if (dx) m.facing = dx;
      }
      return hit;
    }
    if (!this.canEnter(m, m.x + dx, m.y + dy)) return false;
    let door = false;
    for (let j = m.y + dy - 1; j <= m.y + dy + 1; j++)
      for (let i = m.x + dx - 1; i <= m.x + dx + 1; i++)
        if (this.map.get(i, j) === 'doorClosed') {
          this.openDoor(i, j);
          door = true;
        }
    if (door) return true;
    m.x += dx;
    m.y += dy;
    m.faceDir = [dx, dy];
    if (dx) m.facing = dx;
    return true;
  };

  // Straight toward (or away from) where it last saw you, along one axis.
  P.dragonPath = function (m, flee) {
    const [lx, ly] = m.lastSaw || [m.x, m.y];
    let dx = lx - m.x, dy = ly - m.y;
    if (!dx && !dy) return this.dragonRandom(m);
    if (R.next() < Math.abs(dx) / (Math.abs(dx) + Math.abs(dy))) {
      dx = dx > 0 ? 1 : -1;
      dy = 0;
    } else {
      dy = dy > 0 ? 1 : -1;
      dx = 0;
    }
    if (flee) {
      dx = -dx;
      dy = -dy;
    }
    if (!this.dragonAct(m, dx, dy)) {
      if (m.frustration >= 0) m.frustration++;
      return this.dragonRandom(m);
    }
    return true;
  };

  // CqMob.actAtRandom, with the dragon's canMoveToTile (its 3x3 clear of
  // walls; actors don't count) and its actInDirection: a weighted step,
  // drifting back toward where it started.
  P.dragonFits = function (x, y) {
    for (let j = y - 1; j <= y + 1; j++)
      for (let i = x - 1; i <= x + 1; i++) if (!this.map.passable(i, j) && this.map.get(i, j) !== 'doorClosed') return false;
    return true;
  };
  P.dragonRandom = function (m) {
    const boss = m.behaviour === 'Boss';
    const base = boss ? 0.4 : 1, slack = boss ? 0 : 1;
    const sx = m.startX ?? m.x, sy = m.startY ?? m.y;
    const w = { right: 0, left: 0, up: 0, down: 0 };
    if (this.dragonFits(m.x + 1, m.y)) w.right += base + (m.x < sx - slack ? 1 : 0);
    if (this.dragonFits(m.x - 1, m.y)) w.left += base + (m.x > sx + slack ? 1 : 0);
    if (this.dragonFits(m.x, m.y + 1)) w.down += base + (m.y < sy - slack ? 1 : 0);
    if (this.dragonFits(m.x, m.y - 1)) w.up += base + (m.y > sy + slack ? 1 : 0);
    const total = w.up + w.down + w.left + w.right;
    if (total <= 0.01) return false;
    let r = R.next() * total;
    if (r < w.up) return this.dragonAct(m, 0, -1);
    r -= w.up;
    if (r < w.down) return this.dragonAct(m, 0, 1);
    r -= w.down;
    if (r < w.left) return this.dragonAct(m, -1, 0);
    return this.dragonAct(m, 1, 0);
  };

  // CqLevel.clearArea: anyone but `self` standing in the box moves to the
  // nearest open, empty tile outside it within ten tiles (first found wins
  // a tie, scanning columns, then rows).
  P.clearArea = function (x0, y0, x1, y1, self) {
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const o = this.actorAt(x, y);
        if (!o || o === self) continue;
        let bx = -1, by = -1, best = 100;
        for (let i = o.x - 10; i <= o.x + 10; i++)
          for (let j = o.y - 10; j <= o.y + 10; j++) {
            if (i >= x0 && i <= x1 && j >= y0 && j <= y1) continue;
            if (!this.map.inb(i, j) || !(this.map.passable(i, j) || this.map.get(i, j) === 'doorClosed') || this.actorAt(i, j)) continue;
            const d = Math.hypot(i - o.x, j - o.y);
            if (d < best) {
              bx = i;
              by = j;
              best = d;
            }
          }
        if (bx !== -1) {
          o.x = bx;
          o.y = by;
        }
      }
  };

  // Fire Breath: around the spot, each walkable tile catches with a chance
  // falling off over three and a half tiles; anyone there but the dragon
  // and its dragonlings takes 4.
  P.castFire = function (m, tx, ty) {
    this.float(m, this.db.str('POPUP_DRAGONFIRE_2', 'Fire Breath'), '#ff8040');
    this.events.push({ type: 'sfx', name: 'spellcastnegative' });
    const map = this.map;
    m.fireCoords = m.fireCoords || [];
    for (let x = tx - 3; x <= tx + 3; x++)
      for (let y = ty - 3; y <= ty + 3; y++) {
        const chance = 1 - Math.hypot(x - tx, y - ty) / 3.5;
        if (!map.inb(x, y) || !map.passable(x, y)) continue;
        if (!(R.next() < chance)) continue;
        const o = this.actorAt(x, y);
        if (o === m) continue;
        if (o && !o.has('invincible') && !String(o.sprite || '').startsWith('dragonling')) this.damage(m, o, 4, { spell: true });
        if (map.get(x, y) !== 'fire') {
          this.setOnFire(x, y);
          m.fireCoords.push([x, y]);
          // seven puffs of smoke from a tile catching, 40% of the time. The
          // original meant this but placed the smoke from the dragon's pixel
          // position read as a tile number, far off the map, so it never
          // showed; we put it on the tile (see docs/todo.md).
          if (R.next() < 0.4) this.events.push({ type: 'smoke', x, y, n: 7 });
        }
      }
    this.updateFov();
  };

  // Each fire goes out with a 3% chance on each of the dragon's turns, leaving
  // scorched earth.
  P.extinguishFires = function (m) {
    if (!m.fireCoords || !m.fireCoords.length) return;
    let any = false;
    for (let k = m.fireCoords.length - 1; k >= 0; k--) {
      if (R.next() < 0.03) {
        const [x, y] = m.fireCoords[k];
        this.setTileType(x, y, 'dirt');
        m.fireCoords.splice(k, 1);
        // fifteen puffs of smoke as it goes out
        this.events.push({ type: 'smoke', x, y, n: 15 });
        any = true;
      }
    }
    if (any) this.updateFov();
  };

  P.setOnFire = function (x, y) {
    this.setTileType(x, y, 'fire');
  };

  // Changes a tile's kind and picture (fire blocks sight; both stay walkable),
  // opening doors beside it as the original's dirtyArea does.
  P.setTileType = function (x, y, type) {
    const m = this.map, k = m.i(x, y);
    m.set(x, y, type);
    if (m.walkTile) m.walkTile[k] = 1;
    if (m.fly) m.fly[k] = 1;
    const fi = m.ts.families.findIndex((f) => f.t === type);
    if (fi >= 0) {
      const f = m.ts.families[fi];
      m.fam[k] = fi;
      m.gfx[k] = [f.x + f.s[0][1], f.y + f.s[0][2]];
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (m.get(x + dx, y + dy) === 'doorClosed') this.openDoor(x + dx, y + dy);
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

  // Shown, Shiurath never moves (CqFinalBoss.act): half the time it tries
  // its spells, and when its nearest enemy is within three tiles it strikes
  // everyone in the 7x6 around it.
  P.finalBossTurn = function (m) {
    if (this.factionOf(m) !== 'player') this.updateAwareness(m);
    else m.aware = m.maxAware;
    const target = this.closestEnemy ? this.closestEnemy(m) : this.perceive(m);
    if (!target || m.aware < 1 || m.has('paralysis')) return;
    this.alertPackmates(m, target);
    if (m.aware === m.maxAware && R.next() < 0.5 && this.tryCastSpells(m, target)) return;
    if (Math.abs(target.x - m.x) > 3 || Math.abs(target.y - m.y) > 3) return;
    const struck = new Set();
    for (let k = 0; k < 42; k++) {
      const o = this.actorAt(m.x - 3 + (k % 7), m.y - 2 + Math.floor(k / 7));
      if (!o || o === m || struck.has(o)) continue;
      struck.add(o);
      if (this.canAttack(m, o)) this.attack(m, o);
    }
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
      if (m.standable(x, y) && !this.actorAt(x, y) && !this.actorAt(x - 1, y) && !this.actorAt(x + 1, y) && !this.actorAt(x, y - 1) && !this.actorAt(x, y + 1)) {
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

  // In sight if any tile of its body is (CqDragon.isTileVisible).
  P.actorInSight = function (a) {
    if (!a.big) return this.visible(a.x, a.y);
    for (let y = a.y - 2; y <= a.y + 2; y++)
      for (let x = a.x - 2; x <= a.x + 2; x++) if (footprintHas(a, x, y) && this.visible(x, y)) return true;
    return false;
  };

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
