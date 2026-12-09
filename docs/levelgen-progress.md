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
  level map. **Live** for every story level (Acts 1 to 3). `src/mapgen.js` is only a
  fallback for level types without a script.
- `src/levelgen/cellular.js`: cellular caves and pits. `bsp.js` also has
  courtyards and main and minor entrances. Act 2 scripts: Mountain,
  MonasteryExt, MonasteryInt, Spiders, Cave1-3, DragonLair.
- `portal.js`, maze patches, city buildings and doors, fences; Act 3
  scripts: Outpost, City1, City2, Academy1, Academy2, Wasteland, Palace1,
  Palace2, FinalBoss.
- `src/bosses.js`: the bosses' scripted entrances and fights: awakenBoss
  (Asterion, on sight or at the double door), spawnDragon (a dragonling
  killed, enslaved or raising the alarm) with CqDragon's AI, fire breath and
  burning ground, spawnFinalBoss (row 12) with CqFinalBoss's hidden phase
  (eyes, tentacles, harassers, aggravation) and its shown phase; camera pans,
  boss names, music cues, the final boss's health bar.
- `src/populate.js`: the original's population for new-generator levels:
  generator spawns (gold, packs with drop items such as the lieutenants'
  keys, special packs), merchant, special packs, random packs placed by
  spreading weights, loot carriers, chests on room tiles with spacing 5/4/2,
  leftover chests as carriers, spells. Labyrinth door locks (two keys for the
  boss's double door, corridor doors unlatch) are in game.js. Act 1 bots win with
  Fighter, Ranger and Wizard; full saves restore identically.

## Next

1. Draw wall and floor decorations (the scripts already place them), and the
   entrance and exit path sprites at the map edges.
2. Endless tower mode (chapter 4): the tower variants of the scripts, the
   Tower helper (placeTowerEntranceExit), tower packs and boss levels.

## Endless tower (chapter 4)

- Floor descriptors follow CqLevelDescriptor.loadFromPlot's chapter 4 branch: family/generator cycle, boss floor every 4th, music, loot level, magic bonus, max plus, enemy tier every 20 floors.
- Generators: every story generator's tower stages plus TowerBoss_Gauntlet/_Cave/_Spider/_Forest/_Wasteland.
- Tower difficulty scheme (easy stats, XP x0.4, price scale 1.2, legendary chances), AI level by tier, talent point and talent limit increase every 20 floors.
- Boss floors: a promoted boss carries KEY_TOWER; the stairs up are locked until it is used. Bosses pan the camera when they first notice you.
- Loot: magic bonus, max plus points, tower potion cap, legendary floor of 2 with plus points, merchant plus points and tier prices, mob spell levels at 0.2 of the reference level, tower ghost run chest XP, Tinkerer only on odd floors (not yet implemented in the game).
- Not ported: ChallengeRanks chest rewards (meta progression).
