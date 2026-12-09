// The staged level scripts, as the original's ScriptedMapGenerator. Each
// script is a list of stages run in order; a stage that returns false sends
// generation back to the first stage, as the original does by setting its
// stage counter to 0. The last stage finishes the map.
import { rollingParticles } from './rolling.js';
import { entrancePath, exitPath } from './entrance.js';
import * as O from './outdoors.js';
import * as B from './bsp.js';
import * as Fu from './furniture.js';
import * as M from './maze.js';
import * as CA from './cellular.js';
import { Room } from './core.js';
import { entranceExitRoad, indoorsEntrance, indoorsExit } from './entrance.js';

const clearLists = (g) => {
  g.rooms.length = 0;
  g.corridors.length = 0;
};

// Tiles where no monster pack may be placed.
const NO_PACK = 262144;

// A stage returning false restarts the script; one returning { jump: N }
// jumps as the original's "m_generationStage = N" does (the next stage run is
// case N + 1, which is index N here).
// The room just added gets three corridors to random earlier rooms.
const linkNewRoom = (g, r) => {
  g.rooms.push(r);
  for (let k = 0; k < 3; k++) g.corridors.push({ r0: g.rooms[g.rooms.length - 1], r1: g.rooms[g.R.intRanged(0, g.rooms.length - 2)] });
};

// Story levels only; the endless tower's variants come later.
export const SCRIPTS = {
  Mountain: [
    clearLists,
    (g) => rollingParticles(g, 130, 25, 3, 0.2, 0.3, 'roughwall', 'dirt2', 'dirt'),
    (g) => O.addClearings(g, 1, 2, 0.5),
    (g) => O.addCarts(g, 0, 2.5),
    (g) => g.eliminateDiagonals('roughwall', 'dirt2', true),
    (g) => g.cullUnconnected('roughwall') > 2 / 9,
    (g) => entrancePath(g, 10, g.w - 10, false),
    (g) => exitPath(g, 10, g.w - 10, 2, 0, 0, false, 'dirt'),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => g.replaceInRect('bush', 'dirt2', 0, 0, g.w - 1, g.h - 1),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', 0.1 + 0.3 * g.R.float(), true),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
  Spiders: [
    clearLists,
    (g) => rollingParticles(g, 130, 25, 3, 0.2, 0.3, 'roughwall', 'dirt2', 'dirt'),
    (g) => O.addClearings(g, 1, 2, 0.5),
    (g) => g.eliminateDiagonals('roughwall', 'dirt2', true),
    (g) => g.cullUnconnected('roughwall') > 2 / 9,
    (g) => entrancePath(g, 10, g.w - 10, false),
    (g) => exitPath(g, 10, g.w - 10, 2, 0, 0, false, 'dirt'),
    (g) => g.eliminateDiagonals('roughwall', 'bush', true),
    (g) => g.replaceInRect('bush', 'dirt2', 0, 0, g.w - 1, g.h - 1),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', 0.1 + 0.3 * g.R.float(), true),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => g.addDecorations('dirt', 'floor', 0.2, false),
    (g) => g.addDecorations('dirt2', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
    (g) => O.markSingleTilesFlyable(g, 'roughwall'),
  ],
  Cave1: [
    clearLists,
    (g) => CA.generateMap(g, 0.4, 0.48, 4, 'roughwall', 'dirt'),
    (g) => CA.generatePits(g, 0.38, 0.46, 3, 'pit', 'dirt'),
    (g) => g.fillBorder('roughwall'),
    (g) => g.cullUnconnected('roughwall') > 0.2,
    (g) => g.forceDoubleWidth('pit', 'roughwall'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('pit'),
    (g) => g.specialiseBorders('wall', false, true),
    (g) => g.setFlagOnType('dirt', NO_PACK, 0.3),
    (g) => g.clearFlagOnType('dirt', 65536, 0.95),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', 'pit'),
  ],
  Cave2: [
    clearLists,
    (g) => CA.generateMap(g, 0, 0.9, 4, 'roughwall', 'dirt'),
    (g) => CA.generatePits(g, 0.38, 0.46, 1, 'pit', 'dirt'),
    (g) => g.fillBorder('roughwall'),
    (g) => g.cullUnconnected('roughwall') > 0.2,
    // no room fits: skip the rooms and corridors (on to stage 13)
    (g) => (B.createRandomRooms(g, 3, 3, 6, 5, 4, 'roughwall') === 0 ? { jump: 12 } : true),
    (g) => B.delRoomsByChance(g, 0.33),
    (g) => B.createRandomRooms(g, 1, 1, 1, 1, g.R.intRanged(2, 4), 'dirt'),
    (g) => B.getRandomCorridors(g, Math.round(g.rooms.length / 4)),
    (g) => g.drawRooms('floor', 65536),
    (g) => g.drawCorridors('floor', false),
    (g) => g.convertBorders('floor', 'roughwall', 'wall'),
    (g) => g.forceDoubleWidth('pit', 'roughwall'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('pit'),
    (g) => g.specialiseBorders('wall', false, true),
    (g) => g.setFlagOnType('dirt', NO_PACK, 0.3),
    (g) => g.clearFlagOnType('dirt', 65536, 0.95),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', 'pit'),
  ],
  Cave3: [
    clearLists,
    (g) => CA.generateMap(g, 0, 1.1, 4, 'roughwall', 'dirt'),
    (g) => CA.generatePits(g, 0.38, 0.56, 4, 'pit', 'dirt'),
    (g) => g.fillBorder('roughwall'),
    // no room fits: on to stage 11
    (g) => (B.createRandomRooms(g, 3, 3, 6, 5, 14, 'roughwall') === 0 ? { jump: 10 } : true),
    (g) => B.createRandomRooms(g, 1, 1, 1, 1, 6, 'dirt'),
    (g) => B.getRandomCorridors(g, Math.round(g.rooms.length / 2)),
    (g) => g.drawRooms('floor', 65536),
    (g) => g.drawCorridors('floor', false),
    (g) => g.convertBorders('floor', 'roughwall', 'wall'),
    (g) => g.cullUnconnected('roughwall') > 0.2,
    (g) => g.forceDoubleWidth('pit', 'roughwall'),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('pit'),
    (g) => g.specialiseBorders('wall', false, true),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', 'pit'),
  ],
  DragonLair: [
    clearLists,
    (g) => rollingParticles(g, 200, 10, 3, 0.05, 0, 'roughwall', 'floor', 'dirt'),
    (g) => g.eliminateDiagonals('roughwall', 'dirt', true),
    (g) => CA.generatePits(g, 0.46, 0.46, 2, 'pit', 'dirt'),
    (g) => g.forceDoubleWidth('pit', 'floor'),
    (g) => g.fillBorder('roughwall'),
    (g) => g.cullUnconnected('roughwall') > 1 / 3,
    (g) => entrancePath(g, 8, g.w - 8, false),
    (g) => g.eliminateDiagonals('roughwall', 'dirt', true),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('pit'),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', 'pit'),
  ],
  MonasteryExt: [
    clearLists,
    (g) => g.fillRect('wall', 0, 0, g.w - 1, g.h - 1),
    (g) => B.createBSPRooms(g, 3, 3, 6, 6, true),
    (g) => B.delRoomsInArea(g, 12, 20, 36, 32),
    (g) => linkNewRoom(g, new Room(20, 24, 28, 26)),
    (g) => {
      B.delRoomsInArea(g, 0, 26, g.w, 32);
      g.fillRect('roughwall', 18, 23, 30, 31);
      g.fillRect('roughwall', 0, 27, g.w - 1, 31);
    },
    (g) => B.getRandomCorridors(g, Math.round(g.rooms.length / 2)),
    (g) => g.drawRooms('floor', 65536),
    (g) => g.drawCorridors('floor', true),
    (g) => B.generateCourtyard(g, 19, 21, 29, 28, 4, 'doorClosed', true),
    (g) => g.eliminateSingleHeightWalls('wall', 'floor'),
    (g) => B.createMainEntrance(g, 12),
    (g) => g.cullUnconnected('wall') > 0.25,
    (g) => indoorsExit(g, 0),
    (g) => indoorsExit(g, g.w),
    (g) => Fu.furnishDungeonRooms(g),
    (g) => Fu.createDungeonDoors(g, 'doorClosed'),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', 0.7, true),
    (g) => entrancePath(g, 20, 27, false),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    (g) => g.setFlagOnType('dirt', NO_PACK, 0.85),
    (g) => g.setFlagOnType('dirt2', NO_PACK, 0.85),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => g.specialiseBorders('wall'),
    (g) => g.addDecorations('floor', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
  MonasteryInt: [
    clearLists,
    (g) => g.fillRect('wall', 0, 0, g.w - 1, g.h - 1),
    (g) => B.createBSPRooms(g, 3, 3, 6, 6, true),
    (g) => B.delRoomsInArea(g, 18, 11, 30, 21),
    (g) => linkNewRoom(g, new Room(23, 15, 25, 17)),
    (g) => B.getRandomCorridors(g, Math.round(g.rooms.length / 2)),
    (g) => g.drawRooms('floor', 65536),
    (g) => g.drawCorridors('floor', true),
    (g) => B.generateCourtyard(g, 19, 12, 29, 20, 6, 'doorClosed', true),
    (g) => g.eliminateSingleHeightWalls('wall', 'floor'),
    (g) => g.cullUnconnected('wall') > 0.25,
    (g) => indoorsEntrance(g, 0),
    (g) => indoorsEntrance(g, g.w),
    (g) => indoorsExit(g, Math.trunc(g.w / 2)),
    (g) => Fu.furnishDungeonRooms(g),
    (g) => Fu.createDungeonDoors(g, 'doorClosed'),
    (g) => O.clearAreas(g, 'dirt', 'dirt2', 0.7, true),
    (g) => O.enforceSolidRegion(g, 'dirt', 'dirt2', 'roughwall'),
    (g) => g.setFlagOnType('dirt', NO_PACK, 0.5),
    (g) => g.setFlagOnType('dirt2', NO_PACK, 0.5),
    (g) => g.specialiseBorders('roughwall'),
    (g) => g.specialiseBorders('dirt'),
    (g) => g.specialiseBorders('wall'),
    (g) => g.addDecorations('floor', 'floor', 0.2, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
  Labyrinth: [
    (g) => {
      clearLists(g);
      if (g.spawns) g.spawns.length = 0;
    },
    (g) => g.fillRect('wall', 0, 0, g.w - 1, g.h - 1),
    // the boss chamber at the top: a dirt hall with a floor aisle
    (g) => {
      g.fillRect('dirt', 20, 2, 26, 6);
      g.fillRect('floor', 22, 2, 24, 5);
    },
    // three piles of gold behind the boss, who waits behind a forcefield
    (g) => {
      g.addSpawn(g.R.intRanged(21, 22), 2, 'GOLD', '');
      g.addSpawn(23, 2, 'GOLD', '');
      g.addSpawn(g.R.intRanged(24, 25), 2, 'GOLD', '');
      g.set(23, 3, 'forcefield');
      g.addSpawn(23, 3, 'C1Boss', '');
      for (const [x, y] of [[21, 3], [25, 3], [21, 5], [25, 5]]) g.set(x, y, 'wall');
    },
    (g) => g.setRectFlag(19, 1, 27, 7, 16777216),
    // the locked double door into it, and the hall before it
    (g) => {
      g.fillRect('doorClosed', 23, 7, 24, 7);
      g.setSpec(23, 7, 'SinglePathR');
      g.setSpec(24, 7, 'SinglePathL');
      g.fillRect('dirt', 23, 8, 24, 8);
      g.fillRect('floor', 23, 9, 24, 10);
      g.setRectFlag(22, 8, 25, 8, 16777216);
    },
    (g) => M.generateMaze(g, 2, 2, 0.6, 'floor', 'wall'),
    (g) => M.addSubBossRoom(g, 2, 8, 20, 24, false),
    (g) => M.addSubBossRoom(g, 28, 8, 46, 24, true),
    (g) => M.pruneMaze(g, 2, 0.25, 'floor', 'wall'),
    (g) => g.addEntranceNearestPoint(24, 64),
    (g) => M.addTreasureRooms(g, 5),
    (g) => g.specialiseBorders('wall'),
    (g) => g.addDecorations('floor', 'floor', 0.2, false),
    (g) => g.addDecorations('dirt', 'floor', 0.1, false),
    (g) => O.markFlyableTiles(g, null, 'doorClosed', null),
  ],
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
    const r = stages[s](g);
    if (r === false) {
      if (++restarts > maxRestarts) throw new Error(`level script "${name}" kept failing`);
      s = -1;
    } else if (r && typeof r.jump === 'number') s = r.jump - 1;
  }
  return restarts;
}
