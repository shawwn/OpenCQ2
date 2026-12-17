// Builds a playable level from the original's staged scripts, in the shape
// the game expects (the LevelMap the old generator made). Level types whose
// scripts aren't ported yet return null, and the old generator is used.
import { LevelMap } from '../mapgen.js';
import { Rng } from '../rng.js';
import { F, Gen, Tileset, makeRandom } from './core.js';
import { PropSet } from './props.js';
import { SCRIPTS, runScript } from './scripts.js';
import { entranceAndExit } from './setup.js';

// Level types played with the new generator.
export const READY = new Set(['TowerBoss_Gauntlet', 'TowerBoss_Cave', 'TowerBoss_Spider', 'TowerBoss_Forest', 'TowerBoss_Wasteland', 'Town', 'Forest', 'TownFort', 'Dungeon', 'Labyrinth', 'Mountain', 'MonasteryExt', 'MonasteryInt', 'Spiders', 'Cave1', 'Cave2', 'Cave3', 'DragonLair', 'Outpost', 'City1', 'City2', 'Academy1', 'Academy2', 'Wasteland', 'Palace1', 'Palace2', 'FinalBoss', 'AshenRoost', 'ProvingArena']);

const STYLE = { Town: 'town', TownFort: 'town', Forest: 'forest', Dungeon: 'dungeon', Labyrinth: 'maze', Mountain: 'forest', Spiders: 'forest', MonasteryExt: 'dungeon', MonasteryInt: 'dungeon', Cave1: 'cave', Cave2: 'cave', Cave3: 'cave', DragonLair: 'lair', Outpost: 'town', City1: 'town', City2: 'town', Academy1: 'dungeon', Academy2: 'arena', Wasteland: 'cave', Palace1: 'dungeon', Palace2: 'dungeon', FinalBoss: 'arena', AshenRoost: 'lair', ProvingArena: 'arena' };

export function buildLevel(plotRow, seed, { lastTile = null, lastLevel = false } = {}) {
  // a tower floor names its script with "_Tower" (the original's setScript)
  const full = plotRow.Generator;
  const script = full.includes('_Tower') ? full.slice(0, full.indexOf('_Tower')) : full;
  const isTower = full.includes('Tower');
  if (!READY.has(script) || !SCRIPTS[script]) return null;
  const w = plotRow.Width || 48, h = plotRow.Height || 32;
  const R = makeRandom(new Rng(seed));
  const ts = new Tileset(plotRow.Tileset, R);
  const ps = new PropSet(plotRow.Propset);
  const g = new Gen(w, h, ts, ps, R);
  g.isTower = isTower;
  runScript(g, script);
  const { start } = entranceAndExit(g, { lastTile, lastLevel, tower: isTower });

  const m = new LevelMap(w, h, plotRow.Tileset);
  m.outdoors = !!plotRow.Outdoors;
  m.propset = ps.name;
  m.style = STYLE[script] || (script.startsWith('TowerBoss') ? 'cave' : undefined);
  m.script = script;
  // the ground drawn under see-through tiles, as the old generator did
  const groundType = m.outdoors && ts.hasType('dirt2') ? 'dirt2' : ts.hasType('floor') ? 'floor' : 'dirt';
  const groundFam = ts.randomFamily(groundType);
  m.roomTiles = [];
  m.roomFlag = new Uint8Array(w * h);
  m.noPack = new Uint8Array(w * h); // the original's flag 262144: no monster pack here
  // tiles walkable whatever their type (forcefields, a portal's mouth)
  m.walkTile = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      const type = g.type(x, y);
      m.type[k] = type;
      m.fam[k] = g.fam[k];
      m.fixed[k] = 1;
      m.gfx[k] = g.gfx[k] >= 0 ? ts.cell(g.gfx[k]) : null;
      if (groundFam >= 0 && type !== groundType) m.under[k] = ts.cell(ts.solidIndex(groundFam));
      if (g.prop[k] !== -1) {
        const off = g.prop[k];
        const fl = ps.flags(off);
        m.prop[k] = [off % ps.cols, Math.floor(off / ps.cols)];
        m.propBlocks[k] = fl & F.WALK ? 0 : 1;
        m.propView[k] = fl & (F.VIEW | F.PARTVIEW | F.FLY);
      }
      // doors that were never meant to open (an indoor entrance) act as wall
      if (type === 'doorClosed' && !g.has(x, y, F.DOOR)) m.type[k] = 'wall';
      if (g.has(x, y, F.WALK)) m.walkTile[k] = 1;
      // wall and floor decorations: a cell of the decorations sheet (row 0
      // walls, row 1 floors, 22 to a row)
      const d = g.deco[k];
      if (d && d !== -1) m.deco[k] = d.kind === 'wall' ? d.n : 22 + d.n;
      if (g.has(x, y, F.FLY)) m.fly[k] = 1;
      if (g.has(x, y, F.DROP)) m.drop[k] = 1;
      // a way out marked on another tile (the Academy's portal) acts as stairs
      // (the tower's way up is the floor before stairs set in the wall)
      if (g.has(x, y, F.STAIRS) && type !== 'stairs') {
        if (isTower) m.towerStairs = [x, y];
        else m.type[k] = 'stairs';
      }
      if (g.has(x, y, F.ROOM)) m.roomFlag[k] = 1;
      if (g.has(x, y, 262144)) m.noPack[k] = 1;
      if (g.has(x, y, F.ROOM) && m.passable(x, y)) m.roomTiles.push([x, y]);
    }
  m.spawns = g.spawns || [];
  m.rooms = g.rooms.map((r) => ({ x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }));
  m.start = [start.x, start.y];
  // where the paths in and out leave the map's edges, for their pictures
  m.entranceX = g.entranceX != null ? g.entranceX : -1;
  m.exitX = g.exitX != null && !lastLevel ? g.exitX : -1;
  m.entranceSprite = plotRow.EntranceSprite || 1;
  m.exitSprite = plotRow.ExitSprite || 1;
  // distances from the start over walkable ground, for spacing things out
  const dist = new Int32Array(w * h).fill(1 << 30);
  const q = [m.i(start.x, start.y)];
  dist[q[0]] = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const k = q[qi], x = k % w, y = (k / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!m.passable(nx, ny)) continue;
      const nk = m.i(nx, ny);
      if (dist[nk] <= dist[k] + 1) continue;
      dist[nk] = dist[k] + 1;
      q.push(nk);
    }
  }
  m.distFromStart = dist;
  let exit = null;
  for (let k = 0; k < w * h && !lastLevel; k++) if (m.type[k] === 'stairs') {
    exit = [k % w, (k / w) | 0];
    break;
  }
  m.exit = m.towerStairs || exit;
  m.isTower = isTower;
  m.floorCells = [];
  for (let k = 0; k < w * h; k++) {
    const x = k % w, y = (k / w) | 0;
    if (dist[k] < 1 << 30 && m.passable(x, y) && m.type[k] !== 'stairs' && m.type[k] !== 'stairUp') m.floorCells.push([x, y]);
  }
  m.bossRoom = null;
  // Act 4 (beta)'s roost: where the altars, pillars and boss go
  m.roost = g.roost || null;
  // Act 5 (experimental)'s arena: where the Champion and the gates are
  m.arena = g.arena || null;
  m.rng = new Rng(seed ^ 0x9e3779b9);
  return m;
}
