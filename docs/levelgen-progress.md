# Level generator rewrite: progress

Goal: generate levels the way the original does (staged scripts per level
type, then the level setup that places entrance, exit, monsters, chests and
spells). Written from scratch to behave the same; no original code is copied.

## Done

- `src/levelgen/core.js`: tile grid with types, graphics, flags, props and
  decorations; tileset family and variant lookups (weighted picks, matching
  families, open-door graphics); and the shared shaping steps: rect fills and
  tests, flag helpers, reachability, nearest point, thickening walls, removing
  thin walls and diagonal contacts, rooms and corridors (both corridor styles),
  flood culling of unreachable ground, border conversion, spawns, props,
  entrance marking, decorations, and the border autotiler.

- `src/levelgen/rolling.js`: rolling-particle terrain (heightmap from
  particles that roll downhill and avoid the edges, turned into three tile
  types by height and hollows).

- `src/levelgen/entrance.js`: entrance and exit roads, the outdoor entrance
  path and wandering exit path, and indoor entrance and exit doors (scored by
  height and nearness to a column).

- `src/levelgen/outdoors.js`: everything outdoor that Act 1 needs:
  obstruction test, clearings and camps, carts, building walls, furnishing,
  forest cabins, town houses and farm plots, clearing areas, straightening
  edges, solid regions, flyable marking. Still to do from it: city buildings,
  removing outside areas, fences.
- `src/levelgen/scripts.js`: staged script runner (a failed stage restarts
  from the first) with the Town, Forest and TownFort scripts. Tested over
  many seeds: a few restarts at most, under 65 ms each.

- `src/levelgen/props.js`: every prop set (Academy, City, Default, Keep,
  Mountain, Palace, Town1, Town2) with the original's slot layout and even
  random pick.

- `src/levelgen/bsp.js`, `furniture.js`: BSP rooms, random rooms, room
  removal and shrinking, corridor linking until all rooms join; dungeon
  doors in narrow gaps and room furniture.
- `src/levelgen/maze.js`: growing-tree maze, dead-end pruning, lieutenant
  rooms (count then pick evenly, relaxing the rules), treasure nooks.
- `src/levelgen/setup.js`: start tile (entry tile nearest where you left the
  last level) and exit (far walkable tile when the script made no stairs).
- Scripts done: Town, Forest, TownFort, Dungeon, Labyrinth (all of Act 1).

- `src/levelgen/index.js`: turns the generator's output into the game's
  level map. **Live** for all of Acts 1 and 2; Act 3 still uses `src/mapgen.js`.
- `src/levelgen/cellular.js`: cellular caves and pits. `bsp.js` also has
  courtyards and main and minor entrances. Act 2 scripts: Mountain,
  MonasteryExt, MonasteryInt, Spiders, Cave1-3, DragonLair.
- Not yet: the dragon's and final boss's scripted entrances (a dragonling's
  alarm; reaching row 12 of the arena). Until then they wait from the start.
- `src/populate.js`: the original's population for new-generator levels:
  generator spawns (gold, packs with drop items such as the lieutenants'
  keys, special packs), merchant, special packs, random packs placed by
  spreading weights, loot carriers, chests on room tiles with spacing 5/4/2,
  leftover chests as carriers, spells. Labyrinth door locks (two keys for the
  boss's double door, corridor doors unlatch) are in game.js. Act 1 bots win with
  Fighter, Ranger and Wizard; full saves restore identically.

## Next

1. Helpers: the rest of the outdoor helper (city buildings, fences,
   removing outside areas), BSP rooms and courtyards, cellular caves and pits, mazes,
   furniture and doors, portals.
2. The staged scripts for every level type (Act 1 first: Town, Forest,
   TownFort, Dungeon, Labyrinth), including the restart-on-failure rule.
4. Level setup from the generator output: start on the entrance tiles, exit
   on the stairs row, generator spawns, merchant, special packs, random packs,
   loot carriers, chests on room tiles with the original spacing, spells.
5. Draw decorations; swap the new generator in; render every level of every
   act; run the act bots.
6. Endless tower mode (chapter 4) on top of the same scripts.
