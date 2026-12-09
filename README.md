# OpenCQ2

An open source, mobile friendly engine for **Cardinal Quest II**, the turn based dungeon crawler by Ruari O'Sullivan (Randomnine) and Ido Yehieli (TameTick).

This repository contains **no part of the original game**: no art, no data tables, no text and no code. It is a fresh implementation of the game's rules in JavaScript. To play, you supply your own copy of the game's Flash file (`.swf`); the engine reads the sprites, tilesets and stat tables out of it **inside your browser**, caches them on your device, and never uploads them anywhere.

If you enjoy it, please support the original: Cardinal Quest 2 is sold on Steam and itch.io.

## Playing

1. Get the game's SWF. Kongregate distributes it for embedding on their *Games for your site* page.
2. Open OpenCQ2 (any static web server works, see below) and choose the SWF when asked.
3. Pick a class and an act, and go.

On iPhone: download the SWF in Safari, then open OpenCQ2 and pick the file from Files. Use *Share → Add to Home Screen* for a full screen app.

### Controls

| Touch | Keyboard | Action |
| --- | --- | --- |
| Arrow pad (hold to keep walking) | Arrows / WASD / hjkl | Step or attack |
| Tap a neighbouring tile | | Step or attack |
| Tap a far tile | | Walk there (stops when enemies appear or you get hurt) |
| Tap a far enemy | | Walk up to it; tap again to attack |
| Swipe | | One step in that direction |
| Tap your hero, or the pad's centre | Space | Wait / pick up |
| Spell slot, then target | 1 to 5 | Cast |
| Belt slot | Z X C V B N | Use a consumable |
| Descend button | Enter | Take the stairs |
| Portrait | C | Hero, equipment and talents |

Actions are limited to one every 0.3 seconds; a tap made during the cooldown is queued. The arrow pad can be moved to the left or hidden from the menu. The magnifying glass at the top switches to inspect mode: tap anything on the map, or any spell or belt item, to see what it is.

## What is implemented

- In-browser SWF reader (zlib SWFs), IndexedDB asset cache
- Parser for the game's data tables: classes, class stats, monsters, packs, plot, items, potions, spells, spell damage, talents, legendaries, dog stats, strings and descriptions
- All three acts with their level sequence, tilesets, monsters and bosses (Asterion, the dragon, the final boss)
- Procedural levels per generator type (towns, forests, dungeons, caves, the labyrinth, arenas) with 47-case autotiling of the original tilesets
- Speed based turn system (action points, effective speed curve), timers and buffs
- Melee combat with the hit and critical tables, sneak attacks on unaware enemies, weapon classes, damage ranges
- Monster awareness and stealth, pack alerts, Normal / Cautious / Ranged / Boss AI, monster spell use
- Spells with charging by stat, holy and unholy scaling, spell resistance, damage tables, buffs and debuffs and most special effects
- Consumables, equipment with enchantments, legendaries, chests, gold, health orbs, merchants
- Leveling with the XP curve, class talent trees with prerequisites and exclusive choices
- The dog companion, scaling with your level
- Class perks: a trait and a starting kit for each class
- Music and sound effects, decoded from the SWF with Web Audio
- Smooth movement, attack lunges, floating combat text, level title cards
- Long-press anything to inspect it (monster stats and your odds to hit), and a level map
- Checkpoint saves at the start of each level; all acts are selectable

Some rarer effects are approximations, and some balancing details (health orb strength, merchant prices, item enchant odds) are my own guesses. Contributions welcome.

## Running locally

It is plain ES modules; no build step is needed to play.

```
python3 -m http.server 8000
# open http://localhost:8000
```

To host it on GitHub Pages, enable Pages for the `main` branch (root folder) in the repository settings.

`npm install && npm run build` produces `dist/opencq2.html`, a single self-contained file of the whole engine.

## Layout

- `src/swf.js` reads the SWF tags (binary data, bitmaps, symbol classes)
- `src/tables.js` parses the data tables and builds the database
- `src/sprites.js`, `src/tilesets.js` describe where each sprite and tile sits in the original sheets
- `src/mapgen.js` level generation and autotiling
- `src/rules.js` core formulas
- `src/game.js` game state, turn loop, combat, AI, spells, items
- `src/render.js`, `src/ui.js` canvas renderer, HUD, menus and input

## License

MIT for the code in this repository. Cardinal Quest II and its assets belong to their respective owners.
