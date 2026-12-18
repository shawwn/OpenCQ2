# Handoff: opencq2-full-history

The whole OpenCQ2 conversation with Shawn (GitHub shawwn), from its first message on 8 December 2026 to 17 December 2026. It covers every commit, from the initial commit to the 5H Facing build and this handoff. The Act 5 work of 17 December is told in more detail in `2026-12-17-001-act5-proving-grounds.md`; the day by day story is in `docs/worklog.md`, and player facing changes in `CHANGELOG.md`.

## What was accomplished

### How it started

Shawn wanted to play Cardinal Quest 2 (Randomnine and TameTick's roguelike, not on the App Store) on his iPhone. I wouldn't ship or host the game's art or code, so the project took this shape:

- **OpenCQ2 is our own JavaScript engine.** It was written from a study of the decompiled Flash build (v1.19, Kongregate's embeddable SWF), not copied from it.
- **The player supplies their own SWF.** The engine reads art, data tables, strings and sounds from that file inside the browser, caches them on the device (IndexedDB), and never uploads them. The repo holds no part of the original (README.md).
- **It runs on the phone.** It's a static web page on GitHub Pages, played from the iPhone home screen.

### Features added, by period

- **8 December: a playable game.**
  - The core: SWF loader, table parser, map generation, combat, AI, spells, items, talents and a touch UI.
  - Sound and music decoded from the SWF.
  - Movement and look: smooth movement, lunges, long press inspect, level map, title cards.
  - Systems: perks, saving after every action, towns, the original's field of view, the merchant, spyglass, windrunners and the effects list.
  - Loot, combat and monster AI ported from the original's formulas.
- **9 December: the original's levels, bosses and modes.**
  - Level generator: a port of the original's level scripts (`src/levelgen/`), so Acts 1 to 3 play on the original's own scripts, the Labyrinth included.
  - Bosses: Asterion, Xiatol the dragon and Shiurath, with camera pans and boss music.
  - Modes and meta: the Tower, score and high scores, continues and the Ankh, and meta progression (achievements, ranks, morale, unlocks). Continues are free for now (FREE_CONTINUES).
  - Drawing: lighting and depth composited like the original's.
- **10 December: hunting the remaining differences, line by line against the decompiled code.**
  - Fixes found that way: health orb lifetime, doors taking half a turn, wall sliding, dazed stumbling, the mobile build's rules, monster pathing costs and spawn placement.
  - Animations, drop flights and fades, plus a notices column that never overlaps.
  - Ten audits, recorded in docs/audit.md and docs/worklog.md:
    1. mobile-only branches
    2. data columns
    3. numbers and floats
    4. tile checks
    5. random ranges
    6. difficulty and Tower branches
    7. sounds
    8. save and reload, replayed identically across 22 scenarios
    9. a function inventory of 531 functions
    10. side by side with the original in Ruffle
  - Audio fixes for iOS: interrupted contexts after app switches, music keeping its place, and no shrill sound on switching apps.
  - Comparison screens: stat readouts, "If you equip it" comparisons, numbers on skills and gear.
  - Tooling and help: an automatic update check (version.json), the minimap, How to play topics, and the layout check (tools/test_layout.py).
- **11 December: popups and gear.**
  - Popups queue per spot as the original's, and Skip Turn and melee misses show at once.
  - Classicist MP: cost on the skill card, and refilled at the level end (ours).
  - The dragon can no longer end up in a wall.
  - Shiurath stays hidden until it rises.
  - Share fixed and linking the game, and any high score can be shared.
  - The Tower has its own save slot beside the acts'.
  - Cleared marks on the classes; the layout check went from 92 s to 13 s.
- **12 December: Act 4 (beta), the Ashen Cult (src/act4.js, chapter 5, shown as "Act 4 (beta)").**
  - Built on monster art the SWF ships but never uses, recoloured so every new monster looks different.
  - New monsters: shield knights you have to flank, Zealots that burst a turn after dying, a Standard Bearer, Martyrs, Cutpurses, splitting Magma Slimes, and Dragon Eggs.
  - Champions, mimic chests, and Your Shadow (an exact copy of you, spells included).
  - The Ashmother boss in her roost (src/levelgen/roost.js): an altar ward, breath lanes that pillars block, flights with falling embers, and rising lava.
  - Also: every exit announces itself, and mimics give you the first move.
- **14 December.**
  - Shields block three blows in four from the front, sneak attacks too.
  - Status marks sit above big sprites.
  - A Random hero button.
  - The HUD comes back after Restart.
  - Monster skills have names and lines of their own.
  - "Blocked!" on shield blocks.
  - Bleed and poison numbers on gear.
- **15 December.**
  - Altar's Blessing fixed.
  - Recruit: price on the monster card and while aiming, halved, half again at half health, and a full heal on joining.
  - The effects list readable with the lens, with time rings.
  - Pickup after being moved; acid explained.
  - Recharge in numbers everywhere.
  - Willpower helps your Wisps.
  - The class difficulty icon counts clean wins only.
  - Shield-bearers turn their shield the way they walk.
- **16 December:** stray texture lines above items on iPhone fixed (every frame drawn from its own cut-out).
- **17 December: Act 5 (experimental), the Proving Grounds (src/act5.js, chapter 6).**
  - Parry and Absorb against telegraphed tile attacks.
  - Builds 5A to 5H: Marked Tiles, Four Colours, Bells and Lances, Always a Way, Own Pace, Countdown, The Champion's Stance, Facing.
  - Rule sets picked by radio button: Marked Tiles, Facing, Bubbles, Bell, Countdown, Techniques, Styles.
  - A no way out check, monsters to match Acts 1 to 3, the Champion's stance and flourishes, and a guard that catches nothing costs your next turn.
  - See handoff 001 for details.

### Bugs fixed (a selection; CHANGELOG.md has them all)

- **Vital Strike did nothing in any act** from Act 5's first build until the fix: Act 5 reused the method name `riposte`.
- Bugs in the original fixed on purpose, listed in docs/todo.md under "Original bugs we fixed on purpose":
  - the dog's tick bug that starved the last monster;
  - Auto Charge order;
  - packless monsters alarming each other;
  - the dragon's lost smoke;
  - chests placed under monsters.
- Monsters and loot placed on closed doors (46 of them over 126 levels, now none).
- Weapon class table (Vital Strike missed its effects with nine weapons).
- Difficulty names (Normal, Hard, Suicide), starting gold 90, and class intros.
- Music after Continue or death, iOS audio after switching apps, and menu music playing in the level.
- Share "NaN"; HUD missing after Restart; FLIGHT_SHORT and other skill IDs showing; unseen tiles drawn black.
- Untelegraphed or unavoidable Act 5 attacks.

### Files (src/)

| File | What it holds |
|---|---|
| swf.js | SWF reader |
| tables.js | data tables |
| sprites.js, tilesets.js | where art sits in the sheets, the weapon class table, recolours |
| mapgen.js, levelgen/* | levels, including arena.js and roost.js (ours) |
| rules.js | formulas |
| game.js | state, the turn loop, combat, AI |
| spells.js | spells and timed effects |
| loot.js, merchant.js, populate.js, bosses.js, tower.js, effects.js, meta.js, metahooks.js, save.js | the rest of the rules |
| render.js | canvas drawing |
| ui.js | HUD, menus, input |
| audio.js | sound |
| bubbles.js | Act 5's Bubbles mode |
| act4.js, act5.js | the two acts that are ours |
| changelog.js | generated from CHANGELOG.md |

Docs: CHANGELOG.md, docs/worklog.md, docs/todo.md, docs/audit.md, docs/levelgen-progress.md, README.md, CLAUDE.md, and docs/agents/handoff/.

### Commits / branch

Branch `main` on github.com/shawwn/opencq2. GitHub says the repository moved to github.com/shawwn/OpenCQ2; pushes still go through. There are 228 commits before this handoff, from `4a43d9e` (Initial commit, 8 December) to the 5H build `8fa3c41`, then handoff 001 with CLAUDE.md and its branch name fix.

## Key decisions

- **Assets come from the player's own SWF at runtime.** No original art, code or data is in the repo. The rules are reimplemented from study of the decompiled code.
- **Match the original exactly, and document every difference.** Where the mobile and desktop builds differ (Configuration.shouldUseMobileUI), follow the mobile build: sight stretched toward 65%, monsters one speed slower, stealth distance 9, swapping places with merchants.
- **The original's bugs get fixed and documented**, not reproduced. One was briefly reproduced (the dog tick bug) and then fixed on purpose.
- **Shawn's choices to keep ours, not the original's:**
  - our movement slide and camera (the original's were tried and reverted at his request);
  - "Blocked!" text;
  - footsteps at a quarter volume;
  - our own layouts for title, help, death, victory and high scores;
  - the cast name popup;
  - the class icon counting clean wins only;
  - Classicist MP filling at the level end;
  - recruit prices and heals.
- **Don't port the original's UI art style**, and don't remove existing UI.
- **New acts are clearly labelled as ours:**
  - Act 4 (beta) is chapter 5, because chapter 4 is the Tower.
  - Act 5 (experimental) is chapter 6.
  - Both stay out of the original's achievement play stats.
  - Their rules are listed in docs/todo.md under "ours entirely".
- **Act 5's design rules (Shawn):**
  - a perfectly skilled player can take no damage;
  - predictable damage is fine, unavoidable damage is not;
  - every build gets a name and a radio button, so ideas can be compared.
- **I declined early on to rip and host the game's assets.** The runtime SWF reading is the agreed alternative.

## Important context for future sessions

### Shawn's preferences

- No "co-authored by Claude" in commits or PRs.
- No dashes in replies. Don't guess: say "I'm not sure" and verify.
- If he asks "is this right?" and he's wrong, change nothing.
- After each piece of work: update CHANGELOG.md (newest day first, new entries at the top of the day; nested `  - ` points allowed) and docs/worklog.md (oldest first). Record differences from the original in docs/todo.md.
- Commit and push each piece, then update the private artifact. Call that "created or updated the artifact", never "published".
- He plays on an iPhone (Safari, added to the home screen), so check layouts at phone sizes and mind iOS audio and rendering quirks.

### Where things are (this environment, not the repo)

- **The original's decompiled ActionScript is at /home/claude/untrusted/as3** (cq/*.as: CqActor, CqMob, CqPlayer, CqLevel, GameState, GameUI and the rest). This is the reference for every "as the original" claim.
- Extracted data tables: /home/claude/untrusted/data (txt_*). Images: /home/claude/untrusted/img. The SWF: /home/claude/untrusted/swf/cq2.swf. JPEXS decompiler build: /home/claude/tools/ffdec_build.
- **Ruffle (npm @ruffle-rs/ruffle) runs the original** in headless Chrome for side by side checks; the keyboard drives its menus, mouse clicks don't.
- Test tools in /home/claude/tools (not in the repo):
  - serve.sh: test server on port 8765. It stops between sessions; restart it.
  - test_layout.py: every screen at six sizes; prints {} when clean.
  - test_acts.py CLASS CHAPTER STEPS GOD: bot through an act. Use god mode for regression runs; Act 4 needs about 9000 steps.
  - count_mobs.py, plotrows.py: monster counts and plot rows.
  - pick.py, mark.py, uses.sh: the audit list.
  - a5/: the Act 5 harness and bots (see handoff 001).
- None of these survive a fresh environment unless copied into the repo. Worth doing if the work continues elsewhere.

### Build and deploy

- `node build.mjs` writes index.html, app.js (with a version stamp), version.json, src/changelog.js and dist/opencq2.html (one self-contained file).
- GitHub Pages serves `main` at https://shawwn.github.io/OpenCQ2/. The page checks version.json and reloads itself when a newer build is out and no run is going.
- dev.html runs the ES module sources with no build step (what the test tools load).
- Shawn's private artifact: slug 9d0377c4-acfa-4ad9-bc97-ef3a2c079c48, updated from dist/opencq2.html after every push. An update to an existing artifact shows no new card in the chat; open_artifact shows it.

### Gotchas

- **install order:** act4 and act5 patch Game.prototype after everything else. A method name they reuse silently replaces the original one. That's how Vital Strike broke. Prefix new names (a5..., act4...).
- **Monster placement must use map.standable, not passable:** passable counts closed doors.
- The dragon and the final boss cover several tiles. Use their own movement and canEnter, and test the sprite (dragon_boss, final_boss), not isFinal.
- Saves serialise the whole game. New state on the game or actors is saved automatically; module level state is not.
- iOS Safari differs from Chrome:
  - audio contexts can report running while silent;
  - it samples past sprite edges.
  Neither can be seen in headless Chrome.
- WebFetch only summarises pages: it won't return a file verbatim.

### Known open items

- **Act 5:**
  - 5H Facing hasn't been run through the bots: bots.py has to send the guard's direction.
  - Shawn hasn't said whether any rule set is fun.
  - One unexplained 4 damage hit in The Barracks.
  - Act 5 is harder since 5G.
- docs/audit.md: 63 items checked, 140 not yet.
- docs/todo.md "Still to add or fix" lists the remaining differences from the original, including the Classicist slot counter and the HUD slide animations.
- Continues are free (FREE_CONTINUES in ui.js); the original charges morale.
- Act 4's numbers are a first pass.

### Branch status

`main` is clean and pushed; the live site and the artifact both carry the 5H build (`8fa3c41`). After this handoff is committed, `main` is that commit.
