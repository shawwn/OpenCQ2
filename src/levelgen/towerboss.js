// The endless tower's boss floors (the original's TowerBoss_* scripts).
import { F } from './core.js';
import { rollingParticles } from './rolling.js';
import * as O from './outdoors.js';
import * as CA from './cellular.js';
import { placeTowerEntranceExit } from './tower.js';

const clearLists = (g) => {
  g.rooms.length = 0;
  g.corridors.length = 0;
};
const NO_PACK = 262144;
const lockedStairs = (g) => placeTowerEntranceExit(g, true);
const bossSpawn = (g) => g.addSpawn(Math.floor(g.w / 2), Math.floor(g.h / 2), 'SpecialPack', '');

// The gauntlet: two halls one above the other joined in the middle, a wing
// off each side, the way in at one wing and the locked stairs at the other
// (or at the top); the boss's pack waits in one hall.
function gauntlet(g) {
  const R = g.R;
  const fl = R.float() < 0.5 ? 'dirt' : 'floor';
  const leftIn = R.float() > 0.5;
  const bossTop = R.float() < 0.7;
  let stairsSide = false;
  let leftTop = leftIn ? !bossTop : R.float() > 0.6;
  let rightTop = !leftIn ? !bossTop : R.float() > 0.6;
  if (R.float() < 0.25) [leftTop, rightTop] = [rightTop, leftTop];
  // the top hall
  const narrowTop = R.float() < 0.25;
  let pillars = R.floatRanged(narrowTop ? -1.5 : -0.5, 3);
  const gapTop = 6 + 2 * R.intRanged(0, 2);
  const tx0 = narrowTop ? 13 : 11, tx1 = narrowTop ? 18 : 20;
  g.fillRect(fl, tx0, 5, tx1, 15);
  if (!bossTop && R.float() < 0.3) g.fillRect('wall', tx0 + 2, 7, tx1 - 2, 13);
  else {
    for (let k = 0; k < 5; k++) {
      const y = 6 + 2 * k;
      if (y !== gapTop && R.float() < pillars) {
        g.set(tx0 + 1, y, 'wall');
        g.set(tx1 - 1, y, 'wall');
      }
    }
    if (!bossTop && R.float() < 0.5 - 0.1 * pillars) {
      const y = 6 + 2 * R.intRanged(0, 3);
      g.fillRect('wall', tx0 + 3, y, tx1 - 3, y + 2);
      g.fillRect('roughwall', tx0 + 4, y + 1, tx1 - 4, y + 1);
    }
  }
  if (bossTop) {
    let y = 8;
    while (g.type(16, y) !== fl) y--;
    g.addSpawn(16, y, 'SpecialPack', '');
  }
  // the bottom hall
  const narrowBot = R.float() < 0.25;
  pillars = R.floatRanged(-0.5, 3);
  const gapBot = 20 + 2 * R.intRanged(2, 4);
  const bx0 = narrowBot ? 13 : 11, bx1 = narrowBot ? 18 : 20;
  g.fillRect(fl, bx0, 19, bx1, 29);
  if (!bossTop && R.float() < 0.3) g.fillRect('wall', bx0 + 2, 21, bx1 - 2, 27);
  else {
    for (let k = 0; k < 5; k++) {
      const y = 20 + 2 * k;
      if (y !== gapBot && R.float() < pillars) {
        g.set(bx0 + 1, y, 'wall');
        g.set(bx1 - 1, y, 'wall');
      }
    }
    if (!bossTop && R.float() < 0.5 - 0.1 * pillars) {
      const y = 20 + 2 * R.intRanged(0, 3);
      g.fillRect('wall', bx0 + 3, y, bx1 - 3, y + 2);
      g.fillRect('roughwall', bx0 + 4, y + 1, bx1 - 4, y + 1);
    }
  }
  g.setRectFlag(bx0 + 1, 29, bx1 - 1, 29, F.ROOM);
  if (!bossTop) {
    let y = 24;
    while (g.type(16, y) !== fl) y++;
    g.addSpawn(16, y, 'SpecialPack', '');
  }
  // the join between the halls
  const j = R.float();
  if (j < 0.4) g.fillRect(fl, 14, 16, 17, 18);
  else if (j < 0.7 && !narrowBot && !narrowTop) {
    g.fillRect(fl, 11, 16, 13, 18);
    g.set(12, 16, 'wall');
    g.set(12, 18, 'wall');
    g.fillRect(fl, 18, 16, 20, 18);
    g.set(19, 16, 'wall');
    g.set(19, 18, 'wall');
  } else {
    g.fillRect(fl, 12, 16, 19, 18);
    g.fillRect('wall', 14, 17, 17, 17);
    g.fillRect(fl, 15, 17, 16, 17);
  }
  // the left wing
  const ly = leftTop ? gapTop : gapBot;
  const lshape = R.float();
  const lx1 = (leftTop ? narrowTop : narrowBot) ? 12 : 10;
  if (lshape < 0.4) {
    g.fillRect(fl, 9, ly - 1, lx1, ly + 1);
    g.fillRect(fl, 5, ly - 2, 8, ly + 2);
    g.fillRect(fl, 4, ly - 1, 4, ly + 1);
  } else if (lshape < 0.8) {
    g.fillRect(fl, 9, ly - 1, lx1, ly + 1);
    g.fillRect(fl, 4, ly - 2, 8, ly + 2);
    g.set(5, ly - 1, 'wall');
    g.set(5, ly + 1, 'wall');
  } else {
    g.fillRect(fl, 6, ly, lx1, ly);
    g.fillRect(fl, 6, ly - 2, 6, ly + 2);
    g.fillRect(fl, 3, ly - 2, 6, ly - 2);
    g.fillRect(fl, R.intRanged(3, 4), ly + 2, 6, ly + 2);
    if (R.float() < 0.3) g.fillRect(fl, 3, ly - 2, 3, ly + 2);
  }
  if (R.float() < 0.15) {
    const x1 = (!leftTop ? narrowTop : narrowBot) ? 12 : 10;
    if (leftTop) {
      g.fillRect(fl, 6, ly + 3, 6, gapBot);
      g.fillRect(fl, 6, gapBot, x1, gapBot);
    } else {
      g.fillRect(fl, 6, gapTop, 6, ly - 3);
      g.fillRect(fl, 6, gapTop, x1, gapTop);
    }
  }
  if (leftIn) g.setRectFlag(4, ly, 6, ly + 2, F.ENTRY);
  else {
    g.setRectFlag(4, ly - 2, 8, ly + 2, F.ROOM);
    if (R.float() < 0.4) {
      g.set(4, ly - 3, 'stairLocked');
      g.set(4, ly - 2, fl);
      g.setRectFlag(4, ly - 2, 4, ly - 2, F.STAIRS);
      stairsSide = true;
    }
  }
  // the right wing
  const ry = rightTop ? gapTop : gapBot;
  const rshape = R.float() < 0.6 ? R.float() : lshape;
  const rx0 = (rightTop ? narrowTop : narrowBot) ? 19 : 21;
  if (rshape < 0.4) {
    g.fillRect(fl, rx0, ry - 1, 22, ry + 1);
    g.fillRect(fl, 23, ry - 2, 26, ry + 2);
    g.fillRect(fl, 27, ry - 1, 27, ry + 1);
  } else if (rshape < 0.8) {
    g.fillRect(fl, rx0, ry - 1, 22, ry + 1);
    g.fillRect(fl, 23, ry - 2, 27, ry + 2);
    g.set(26, ry - 1, 'wall');
    g.set(26, ry + 1, 'wall');
  } else {
    g.fillRect(fl, rx0, ry, 25, ry);
    g.fillRect(fl, 25, ry - 2, 25, ry + 2);
    g.fillRect(fl, 25, ry - 2, 27, ry - 2);
    g.fillRect(fl, 25, ry + 2, R.intRanged(27, 28), ry + 2);
    if (R.float() < 0.3) g.fillRect(fl, 27, ry - 2, 27, ry + 2);
  }
  if (R.float() < 0.15) {
    const x0 = (!rightTop ? narrowTop : narrowBot) ? 19 : 21;
    if (rightTop) {
      g.fillRect(fl, 25, ry + 3, 25, gapBot);
      g.fillRect(fl, x0, gapBot, 25, gapBot);
    } else {
      g.fillRect(fl, 25, gapTop, 25, ry - 3);
      g.fillRect(fl, x0, gapTop, 25, gapTop);
    }
  }
  if (!leftIn) g.setRectFlag(25, ry, 27, ry + 2, F.ENTRY);
  else {
    g.setRectFlag(23, ry - 2, 27, ry + 2, F.ROOM);
    if (R.float() < 0.4) {
      g.set(27, ry - 3, 'stairLocked');
      g.set(27, ry - 2, fl);
      g.setRectFlag(27, ry - 2, 27, ry - 2, F.STAIRS);
      stairsSide = true;
    }
  }
  // otherwise the locked stairs are at the top
  if (!stairsSide) {
    g.fillRect(fl, 14, 3, 17, 4);
    g.set(17, 2, 'stairLocked');
    g.setRectFlag(17, 3, 17, 3, F.STAIRS);
    g.setRectFlag(14, 3, 17, 3, F.ROOM);
  } else g.setRectFlag(tx0 + 1, 5, tx1 - 1, 5, F.ROOM);
}

export const TOWER_BOSS_SCRIPTS = {
  TowerBoss_Gauntlet: [
    (g) => g.fillRect('roughwall', 0, 0, g.w - 1, g.h - 1),
    gauntlet,
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('wall', false, true),
  ],
  TowerBoss_Cave: [
    clearLists,
    (g) => CA.generateMap(g, 0.38, 0.46, 4, 'roughwall', 'dirt'),
    (g) => CA.generatePits(g, 0.4, 0.48, 3, 'pit', 'dirt'),
    (g) => g.fillBorder('roughwall'),
    (g) => g.cullUnconnected('roughwall') > 0.2,
    (g) => g.forceDoubleWidth('pit', 'roughwall'),
    lockedStairs,
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('pit'),
    (g) => g.specialiseBorders('wall', false, true),
    (g) => g.setFlagOnType('dirt', NO_PACK, 0.3),
    (g) => g.clearFlagOnType('dirt', F.ROOM, 0.95),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', 'pit'),
    bossSpawn,
  ],
  TowerBoss_Spider: [
    clearLists,
    (g) => rollingParticles(g, 70, 25, 3, 0.4, 0.45, 'roughwall', 'dirt2', 'dirt'),
    (g) => O.addClearings(g, 2, 3, 0),
    (g) => g.eliminateDiagonals('roughwall', 'dirt2', true),
    (g) => g.cullUnconnected('roughwall') > 2 / 9,
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => g.replaceInRect('bush', 'dirt2', 0, 0, g.w - 1, g.h - 1),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', 0.1 + 0.3 * g.R.float(), true),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    lockedStairs,
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => g.addDecorations('dirt', 'floor', 0.2, false),
    (g) => g.addDecorations('dirt2', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
    (g) => O.markSingleTilesFlyable(g, 'roughwall'),
    bossSpawn,
  ],
  TowerBoss_Forest: [
    clearLists,
    (g) => rollingParticles(g, 50, 25, 2, 0.5, 0.9, 'roughwall', 'bush', 'dirt'),
    (g) => O.addClearings(g, 1, 1, 0),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => g.cullUnconnected('roughwall') > 2 / 9,
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', g.R.float(), true),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    lockedStairs,
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
    bossSpawn,
  ],
  TowerBoss_Wasteland: [
    clearLists,
    (g) => rollingParticles(g, 150, 25, 2, 0.05, 0.15, 'roughwall', 'pit', 'dirt'),
    (g) => g.eliminateDiagonals('roughwall', 'dirt', true),
    (g) => g.fillBorder('roughwall'),
    (g) => g.cullUnconnected('roughwall', (g.param1 || 0) + 1, (g.param2 || 0) + 2) > 2 / 9,
    (g) => g.eliminateDiagonals('roughwall', 'pit', false),
    lockedStairs,
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.setFlagOnType('dirt', F.ROOM, 0.25),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
    bossSpawn,
  ],
};
