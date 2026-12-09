// A magic portal, as the original's Portal helper: a 4x3 special feature with
// its two bottom middle tiles walkable, and with `isExit` those are the way out.
import { F } from './core.js';

const SPECS = [
  ['SolidCornerExtUL', 'SolidCornerIntUL', 'SolidCornerIntUR', 'SolidCornerExtUR'],
  ['SolidWallL', 'SolidWallLSingle', 'SolidWallRSingle', 'SolidWallR'],
  ['SolidCornerExtDL', 'SolidCornerIntDL', 'SolidCornerIntDR', 'SolidCornerExtDR'],
];

export function drawPortal(g, x, y, isExit) {
  g.fillRect('specialFeature', x, y, x + 3, y + 2);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) g.setSpec(x + i, y + j, SPECS[j][i]);
  for (const i of [1, 2]) {
    g.setFlag(x + i, y + 2, F.WALK);
    if (isExit) g.setFlag(x + i, y + 2, F.STAIRS);
  }
}
