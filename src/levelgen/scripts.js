// The staged level scripts, as the original's ScriptedMapGenerator. Each
// script is a list of stages run in order; a stage that returns false sends
// generation back to the first stage, as the original does by setting its
// stage counter to 0. The last stage finishes the map.
import { rollingParticles } from './rolling.js';
import { entrancePath, exitPath } from './entrance.js';
import * as O from './outdoors.js';
import * as B from './bsp.js';
import * as Fu from './furniture.js';

const clearLists = (g) => {
  g.rooms.length = 0;
  g.corridors.length = 0;
};

// Story levels only; the endless tower's variants come later.
export const SCRIPTS = {
  Dungeon: [
    clearLists,
    (g) => g.fillRect('wall', 0, 0, g.w - 1, g.h - 1),
    (g) => B.createBSPRooms(g, 3, 3, 7, 7, true),
    (g) => B.getRandomCorridors(g, Math.round(g.rooms.length / 2)),
    (g) => g.drawRooms('floor', 65536),
    (g) => g.drawCorridors('floor', true),
    (g) => g.eliminateSingleHeightWalls('wall', 'floor'),
    (g) => Fu.furnishDungeonRooms(g),
    (g) => Fu.createDungeonDoors(g, 'doorClosed'),
    (g) => g.specialiseBorders('wall'),
    (g) => g.addDecorations('floor', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
  Town: [
    clearLists,
    (g) => rollingParticles(g, 170, 30, 4, 0.15, 0.3, 'roughwall', 'bush', 'dirt'),
    (g) => g.cullUnconnected('roughwall') > 1 / 3,
    (g) => entrancePath(g, 10, g.w - 10, true),
    (g) => exitPath(g, 10, g.w - 10, 2, 0, 0, true, 'dirt'),
    (g) => O.tryAddingTownBuildings(g, 5, g.w - 5, 4, g.h - 4, 160, 0.4, false),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => O.straightenEdges(g, 'dirt', 'dirt2'),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => g.specialiseBorders('farm'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.addDecorations('dirt', 'floor', 0.2, false),
    (g) => g.addDecorations('floor', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
  Forest: [
    clearLists,
    (g) => rollingParticles(g, 200, 25, 4, 0.4, 0.6, 'roughwall', 'bush', 'dirt'),
    (g) => O.addClearings(g, 1, 4, 0.75),
    (g) => O.addCarts(g, 0, 2.5),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => g.cullUnconnected('roughwall') > 2 / 9,
    (g) => {
      if (g.R.float() < 0.25) O.addForestBuilding(g);
    },
    (g) => entrancePath(g, 10, g.w - 10, true),
    (g) => exitPath(g, 10, g.w - 10, 2, 0, 0, true, 'dirt'),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', g.R.float(), true),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
  TownFort: [
    clearLists,
    (g) => rollingParticles(g, 170, 30, 4, 0.15, 0.3, 'roughwall', 'bush', 'dirt'),
    (g) => g.cullUnconnected('roughwall') > 1 / 3,
    (g) => entrancePath(g, 10, g.w - 10, true),
    (g) => exitPath(g, 10, g.w - 10, 2, 0, 0, true, 'dirt'),
    (g) => O.tryAddingTownBuildings(g, 5, g.w - 5, 4, g.h - 4, 100, 0.3, true),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => O.straightenEdges(g, 'roughwall', 'dirt'),
    (g) => g.specialiseBorders('farm'),
    (g) => g.specialiseBorders('roughwall', true, false),
    (g) => g.addDecorations('dirt', 'floor', 0.2, false),
    (g) => g.addDecorations('floor', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
};

// Runs a script to the end. Returns the number of restarts it took.
export function runScript(g, name, maxRestarts = 500) {
  const stages = SCRIPTS[name];
  if (!stages) throw new Error(`no level script "${name}"`);
  let restarts = 0;
  for (let s = 0; s < stages.length; s++) {
    if (stages[s](g) === false) {
      if (++restarts > maxRestarts) throw new Error(`level script "${name}" kept failing`);
      s = -1;
    }
  }
  return restarts;
}
