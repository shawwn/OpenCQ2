// Merchants (the original's CqMerchant): they sneak about unseen until they
// notice you, hold three items, take offence when attacked or caught in a
// spell, and once two have been angered, every later merchant hunts you.
import { R } from './rng.js';

export function installMerchant(Game) {
  const P = Game.prototype;
  const ri = (a, b) => a + Math.floor(R.next() * (b - a + 1));

  P.initMerchant = function (m) {
    m.isMerchant = true;
    m.faction = 'neutral';
    m.maxAware = 5;
    m.aware = -1;
    m.inDanger = true;
    m.sneaking = true;
    m.hostileMerchant = false;
    m.chatTimer = 0;
    m.refuseTimer = 0;
    m.seen = false;
    m.gold = ri(500, 800) + 12 * (this.levelIndex + 1);
  };

  P.merchantBark = function (m, text) {
    this.float(m, text, '#edd012');
  };

  P.barkThanks = function (m) {
    this.merchantBark(m, this.db.str('MERCHANT_PAID' + ri(1, 2), "You're welcome."));
    m.chatTimer = Math.min(m.chatTimer, 50);
  };
  P.barkRefuse = function (m) {
    if (m.refuseTimer <= 0) {
      this.merchantBark(m, this.db.str('MERCHANT_REFUSE' + ri(1, 3), 'Sshh!'));
      m.chatTimer = Math.min(m.chatTimer, 10);
    }
    m.refuseTimer = 3;
  };
  P.barkArrest = function (m) {
    this.merchantBark(m, this.db.str('MERCHANT_ARREST' + ri(1, 3), 'Stop! Thief!'));
    m.chatTimer = Math.min(m.chatTimer, 50);
  };

  P.makeHostile = function (m, quiet) {
    this.breakCharm(m);
    if (m.has('permanentAlly')) return;
    if (!m.hostileMerchant) {
      this.merchantsAngered = (this.merchantsAngered || 0) + 1;
      if (!quiet) {
        m.aware = -1;
        this.alert(m, this.player, true);
      }
    }
    m.hostileMerchant = true;
    m.sneaking = false;
    m.faction = 'monster';
    m.chatTimer = 2;
    if (this.shopNear === m) this.shopNear = null;
  };

  P.makeCalm = function (m) {
    if (m.has('permanentAlly')) return;
    if (m.hostileMerchant) {
      this.merchantsAngered = Math.max(0, (this.merchantsAngered || 0) - 1);
      m.hostileMerchant = false;
    }
    m.sneaking = false;
    m.faction = 'neutral';
    m.chatTimer = 2;
  };

  P.merchantMakeAware = function (m) {
    m.aware = m.maxAware;
    this.float(m, '!', '#edd012');
    if (!m.inDanger) m.sneaking = false;
  };

  P.merchantAwareness = function (m) {
    const p = this.player;
    const d = this.distance(m, p);
    const stealth = 0; // the original reads no stealth here
    let chance = m.hp < m.maxHp ? 1 : Math.pow(0.85, stealth + 1);
    if (p.has('invisible')) {
      m.aware = 0;
      return;
    }
    if (d / this.visionMult() >= 10 - stealth) chance *= chance;
    if (this.visible(m.x, m.y)) {
      if (m.aware > 0) {
        m.aware = m.maxAware;
        return;
      }
      while (R.next() < chance) {
        if (!(stealth > 0 && m.aware < 0)) {
          this.merchantMakeAware(m);
          return;
        }
        m.aware++;
      }
    } else if (m.aware > -1) m.aware--;
  };

  // Idle about, drifting back toward home.
  P.merchantWander = function (m) {
    if (R.next() < 0.5) return true;
    const dirs = [];
    const open = (x, y) => this.map.passable(x, y) || this.map.get(x, y) === 'doorClosed';
    const sx = m.startX ?? m.x, sy = m.startY ?? m.y;
    if (open(m.x + 1, m.y)) {
      dirs.push([1, 0]);
      if (m.x < sx - 1) dirs.push([1, 0]);
    }
    if (open(m.x - 1, m.y)) {
      dirs.push([-1, 0]);
      if (m.x > sx + 1) dirs.push([-1, 0]);
    }
    if (open(m.x, m.y + 1)) {
      dirs.push([0, 1]);
      if (m.y < sy - 1) dirs.push([0, 1]);
    }
    if (open(m.x, m.y - 1)) {
      dirs.push([0, -1]);
      if (m.y > sy + 1) dirs.push([0, -1]);
    }
    if (!dirs.length) return true;
    const [dx, dy] = R.pick(dirs);
    return this.mobStep(m, dx, dy);
  };

  P.merchantTurn = function (m) {
    const p = this.player;
    if (m.hostileMerchant) {
      // the hostile merchant fights as an ordinary monster, with a battle cry
      m.chatTimer--;
      if (m.aware > 0) {
        if (!m.has('invisible') && this.visible(m.x, m.y) && m.chatTimer <= 0) {
          this.merchantBark(m, this.db.str('MERCHANT_COMBAT' + ri(1, 3), 'Die!'));
          m.chatTimer = 50 + Math.floor(R.next() * 25);
        }
      } else m.chatTimer = 2;
      return this.mobTurnCore(m);
    }
    if (p.buff('calm_enemy') === 0 && m.buff('calm_enemy') <= 0) {
      if ((this.merchantsAngered || 0) >= 2) {
        // word has spread: this one comes for you
        this.makeHostile(m, true);
        m.sneaking = true;
        m.aware = 2000;
        m.lastSawActor = p;
        m.lastSaw = [m.startX ?? m.x, m.startY ?? m.y];
        m.lastSawTimer = 2000;
        return;
      }
      if (p.buff('scavenger_steal') > 0 && m.stock && m.stock.length < (m.stockSize || 3)) {
        this.makeHostile(m, false);
        this.barkArrest(m);
        return;
      }
    }
    this.merchantAwareness(m);
    m.chatTimer--;
    m.refuseTimer--;
    const d = this.distance(m, p);
    const danger = this.mobs.some((o) => o.alive && o.faction === 'monster' && this.visible(o.x, o.y));
    m.inDanger = danger;
    // (the original's flee-from-monsters step never fires: a merchant can't
    // pick a monster as its closest enemy)
    if (m.aware > 0) {
      m.sneaking = danger;
      if (!danger && m.chatTimer <= 0 && m.stock && m.stock.length >= (m.stockSize || 3)) {
        const text = (this.merchantsAngered || 0) >= 1
          ? this.db.str('MERCHANT_SUSPICIOUS' + ri(1, 3), "I'm watching you.")
          : this.db.str('MERCHANT_CHAT' + ri(1, 5), 'What are ya buying?');
        this.merchantBark(m, text);
        m.chatTimer = 15 + Math.floor(R.next() * 20);
      }
      if (R.next() < 0.6 && d > 1.5) this.merchantWander(m);
      if (p.x !== m.x) m.facing = Math.sign(p.x - m.x);
      return;
    }
    m.chatTimer = Math.max(m.chatTimer, 5);
    m.sneaking = true;
    this.merchantWander(m);
  };

  // What a slain merchant leaves behind (the original's CqMerchant.dropLoot).
  P.merchantDropLoot = function (m) {
    const p = this.player;
    const drop = (item) => item && this.dropLoot({ x: m.x, y: m.y, kind: 'item', item }, 'mob');
    const spare = m.stock && m.stock.find((it) => it.slotKey === 3);
    if (R.next() < 0.33 && spare) {
      m.stock.splice(m.stock.indexOf(spare), 1);
      drop(spare);
      return;
    }
    // one of three special drops, picked by a roll that narrows as merchants
    // are angered; each can drop only once per run (the original's dropLoot)
    let mask = this.merchantDropMask || 0;
    const top = 4 - (this.merchantsAngered || 0);
    let n = Math.floor(R.next() * (top + 0.99999)); // CqRandom.intRanged(0, top)
    let dropped = false;
    if (!(mask & 1)) {
      if (n === 0) {
        drop(this.makeItem('ELEMENTAL_PACT'));
        dropped = true;
        mask |= 1;
      }
    } else n++;
    if (!(mask & 2)) {
      if (n === 1) {
        let id;
        if (this.canDropSpell('SHADOW_WALK')) {
          this.removeSpellFromPool('SHADOW_WALK');
          id = 'SHADOW_WALK';
        } else id = p.classId === 'FIGHTER' ? 'DASH' : 'CHARGE';
        drop(this.makeItem(id));
        dropped = true;
        mask |= 2;
      }
    } else n++;
    if (!(mask & 4)) {
      if (n === 2) {
        const lootLevel = this.lootLevel();
        let it;
        if (lootLevel < 4) {
          it = this.makeItem('HUNTERS_BARB');
          if (it) this.enchantItem(it, true, lootLevel - 1);
        } else {
          it = this.makeItem('STILETTO');
          if (it) this.enchantItem(it, true, Math.min(lootLevel - 4, 2));
        }
        if (it && this.enemyTier() > 0) this.givePlusPoints(it, this.enemyTier());
        drop(it);
        dropped = true;
        mask |= 4;
      }
    } else n++;
    this.merchantDropMask = mask;
    if (dropped) return;
    if (R.next() < (this.isTower ? 0.4 : 0.66)) drop(this.makeItem(p.classId === 'PUGILIST' ? 'TOME_THROW' : 'TOME'));
    else if (R.next() < 0.33) {
      // the tower's price scale grows this purse too (CqMerchant.dropLoot)
      const amt = 5 * Math.ceil((100 + Math.floor((this.diff.priceScale || 1) * 5 * this.levelNumber())) / 5);
      this.dropLoot({ x: m.x, y: m.y, kind: 'gold', amount: amt }, 'mob');
    } else {
      const k = ri(2, 3);
      for (let i = 0; i < k; i++) drop(this.randomPotionOfLevel(2));
    }
  };
}
