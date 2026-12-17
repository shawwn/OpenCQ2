# Handoff: act5-proving-grounds

Act 5 (experimental), the Proving Grounds: a sixth chapter of OpenCQ2 for trying out guarding (Parry and Absorb against telegraphed attacks). Built and playtested over 17 December 2026, builds 5A to 5H. Shawn plays each build on his iPhone and asks for changes; every build is named and listed so he can refer to it.

## What was accomplished

### Features added

Builds, oldest first (the name shows on the New adventure screen, ACT5_BUILD in src/act5.js):

- **5A "Marked Tiles"**: the act itself (chapter 6, shown as "Act 5 (experimental)", unlocked with Act 4). Monsters of the Silver Order only attack with wound-up moves that mark the tiles they will hit and land on whoever stands there. Parry (blows) and Absorb (spells) last until your next move; a parried blow staggers the striker and you follow it in (a5Riposte); reflected bolts and arrows; a guard that works charges your spells by a third.
- **5B "Four Colours"**: marks by what to do: yellow blow (Parry), blue spell (Absorb), red heavy (dodge, nothing stops it), purple seek (follows you, either guard). A whiff leaves the attacker off balance; a guard waited out leaves its owner open. Rule sets picked by radio button (g.a5Mode): Marked Tiles, Bubbles (src/bubbles.js, an osu style tap and slide pattern per guard), Styles (a riposte per class).
- **5C "Bells and Lances"**: the no way out check (a5Avoidable), X shaped bursts, levels The Lists and The Vaults, Lancers, Sentries, Mirror Knights, Hexers, Juggernauts, and two rule sets, Bell (everything lands on a toll every third move) and Techniques (a button per class).
- **5D "Always a Way"**: the check made exact (a5Eta), a last check as your turn begins that calls off the newest wind-ups (a5Settle), no forced movement onto marks.
- **5E "Own Pace"**: Bubbles slides traced at your own pace (SLIDE, slideProject).
- **5F "Countdown"**: a rule set where each wind-up counts down three of your moves; hostile non-Order monsters (merchants) adopt a routine (a5Adopt); sleep, fear, stun and the like call off a wind-up (a5Sweep); settle only cancels wind-ups begun since your last move.
- **5G "The Champion's Stance"**: The Barracks (level 4, the original's TownFort generator) and higher EnemyCount everywhere, so Act 5 has as many monsters as any of Acts 1 to 3 (plot rows 154 against 130, 129, 145; spawned about 155 against 138, 132, 154). patchAct5 warns in the console if that ever stops being true. The Champion: a stance that deflects everything unless she's open (a5Stance, a5Open), numbered three step flourishes (a5Flourish, FLOURISHES, FSHAPE, w.chain), crowd throws in her later bouts (a5Crowd, a5Bursts).
- **5H "Facing"** (latest, committed but not yet played by Shawn or run through the bots): you face one way (p.a5Face, set by steps, blows and guards); a guard covers only the three tiles in front, diagonals included (Shawn's T: xxx over oPo); a blow from behind is a critical; committed monsters (winding up, guarding, reeling) can be flanked for a forced critical; Initiates, Duelists, Spellblades and Brutes get a side step (lands on an outlined tile beside you, strikes from there). UI: Parry or Absorb arms a direction, an arrow or tile picks it, the button again guards the way you face.
- **All rule sets (with 5H)**: a guard that meets nothing landing before your next move leaves you off balance, losing your next turn (a5GuardUseful). Swinging into a raised guard already did the same; it now says so.

### Bugs fixed

- **Vital Strike did nothing in every act** from 5A until the fix: Act 5's parry riposte was installed as `P.riposte`, the same name as Vital Strike's handler in spells.js, and installAct5 runs last. Renamed to a5Riposte. All other method names the act files add were checked for clashes; none.
- No way out gaps: off by one counts mid turn (5D); a purple dash landing on your only exit (it now falls short); a step into a chest counted as a way out (chests now block in the search).
- Untelegraphed attacks from the Champion and hostile merchants; a sleeping merchant showed no zzz.

### Files changed

- `src/act5.js`: nearly everything: data (STRINGS, MOBS, KINDS, FACING_MOVES, PACKS, PLOT, PLOT_PACKS, CHAMPION_BOUTS, FLOURISHES), patchAct5, installAct5 (all the a5* methods).
- `src/bubbles.js`: Bubbles patterns and the runner.
- `src/levelgen/arena.js`: the ProvingArena hall (registered in scripts.js and index.js).
- `src/game.js`: hooks: playerAct (guard and tech commands, facing on move), run() (guard cleared and a5Stagger at ready, a5Settle), attack() (guardBlocks, stance, Facing crits and flanks, refusing unwound Order blows), damage() (stance), mobTurnCore (a5Adopt, a5Turn), mobStep (avoidability), enterLevel.
- `src/render.js`: danger colours by kind, numbered flourish steps, drawA5Badge, drawFacing.
- `src/ui.js`: rule set radios, pad buttons (Parry, Absorb, Tech), guardTap, guardBubbles, toggleTech, Continue naming the rule set, high score tab.
- `src/sprites.js` (recolours), `style.css`, `CHANGELOG.md`, `docs/todo.md`, `docs/worklog.md`.

### Commits / branch

All on `main`, pushed to github.com/shawwn/OpenCQ2 (GitHub Pages serves the committed build at shawwn.github.io/OpenCQ2). Today, oldest first: e04f961 (5A), 10a046f (5B), c9d8ea2 (5C), 76859e3 (Bubbles on Suicide), 4a82aee (5D), 8b4851b (5E), ceecbda (Continue names the rules), 387e64c (5F), 37037b5 (5G), 7a23bc1 (Vital Strike), 8fa3c41 (5H). Shawn's private artifact of the build: slug 9d0377c4-acfa-4ad9-bc97-ef3a2c079c48, updated after every push.

## Key decisions

- **Fairness rule (Shawn):** a perfectly skilled player can beat the act without taking damage; positional trickery and guaranteed damage you could predict are fine; situations impossible to avoid are not. Hence a5Avoidable, a depth first search over up to four of your moves (stay, guard, step, and in Facing each guard in each direction) with everyone else where they stand, run before every wind-up and monster step, plus a5Settle as your turn begins. "As long as there was a way out when an attack started, it shouldn't cancel": settle only drops wind-ups begun since your last move.
- **Colours are instructions**, not attack families: yellow parry, blue absorb, red dodge, purple guard. Shawn rejected 5A's scheme because red meant "parry" every time.
- **Bursts are an X**, not a square (Shawn's call), so one straight step always escapes.
- **The Champion was boring** because she could be hit at any time. Rejected: just more HP or damage. Chosen: she can only be hurt when open, and the openings come from reading numbered flourishes (guard one fully, or dodge all three and end beside her).
- **Monster count** was made "statically" equal by raising plot EnemyCount and adding a level, verified both from the plot rows and by generating every level on six seeds (tools/count_mobs.py).
- **Parry spam** (Shawn: no mode is super fun, enemies die to parry spam and the odd dodge). Diagnosis: one guard covered every side and cost nothing. Fixes: Facing (direction matters, pincers can't both be guarded) and the whiff stun in every mode. The stun skips your turn without advancing the turn count, so monsters get a free round to set up but no wind-up lands during it; it was a deliberate choice not to make the no way out check protect a stunned player.
- **Facing details chosen by me, open to change:** blows from behind crit (sides don't); free monsters always turn to face you, so flanking only works on committed ones; a side step that finds its tile taken stumbles (whiffs) rather than striking from elsewhere; a purple attack's direction is where it set off from.
- **Original bugs get fixed and documented**; Act 5 rules are all ours and listed in docs/todo.md under "Act 5 (experimental): ours entirely".

## Important context for future sessions

### Shawn's standing preferences

- No "co-authored by Claude" or other attribution in commits or PRs.
- No dashes in replies to him. Don't guess: say "I'm not sure" and verify facts. If he asks "is this right?" and he's wrong, change nothing.
- Don't remove existing UI; don't port the original's UI graphics style.
- Keep CHANGELOG.md (shown in game as What's new; newest day first, new entries at the top of the day) and docs/worklog.md (oldest first, append) up to date; commit and push each piece; update the artifact; tell him you "created or updated the artifact", never "published".
- Builds are named (5A, 5B...) and he wants the list in reports. Prototypes go behind a radio button on the New adventure screen.

### Architecture recap

- `node build.mjs` writes index.html, app.js and dist/opencq2.html (one self contained file, the artifact). The game reads art, data and sounds from the player's own CQ2 SWF.
- Act 5 is chapter 6 (ACT5). installAct5 patches Game.prototype last, after every other install, so a name it reuses silently replaces the earlier one (that's how Vital Strike broke). Use an a5 prefix for anything new.
- Wind-ups live on the monster (m.windup: move, kind, left, at, tiles, seq, ox, oy, chain, stepNo, from, target, cd). Marks are in game.danger with src 'a5w' + id, drawn by a5Mark. a5Eta(m) is the moves you have before it lands (1: before your next move).
- The player's guard: p.guard (kind), p.guardQ (Bubbles quality), p.guardFace (Facing). It clears at your next ready in run().

### Testing tools (outside the repo)

These live in /home/claude/tools and are **not committed**; a fresh environment won't have them unless they're copied into the repo.

- Test server: `cd /home/claude/tools && bash serve.sh` (port 8765, serves /home/claude/opencq2). It stops between sessions.
- Act 5 harness /home/claude/tools/a5: `server.py` (persistent Playwright page; start in the background, it exits with 144 when killed), client `./p 'cmd'` (w/a/s/d, p parry, b absorb, `.` wait, `JS expr`, `SHOT path`, `RELOAD`), helper.js (window.A5: start, arena, view, explore). Kill server.py before running bots (memory).
- bots.py: `python3 bots.py CLASS DIFF seeds policies steps mode` (policies never/always/smart/perfect; perfect only takes moves a5SafeSteps allows and logs every hit with its source). count_mobs.py, test_layout.py (prints {} when clean), test_acts.py CLASS CHAPTER STEPS GOD.
- thumbs.mjs: two thumb simulator for tuning Bubbles.

### Known failures and open items

- **5H is untested by bots**: bots.py's perfect policy must send the guard's direction (a5SafeSteps now returns [dx, dy, guard, face]; pass face as dx, dy in the guard command). Then run perfect bots in Facing for zero damage.
- One unexplained 4 damage hit in The Barracks (5G runs, nothing marked, nothing in the trace); four reruns took none.
- The smart bot died once in The Vaults after 5G raised it to 28 monsters; Act 5 is harder overall now.
- Shawn hasn't said whether any rule set is fun; Facing is the current bet. Next ideas discussed: monsters that coordinate pincers (two attacks landing together from different sides), a chain ball that hits front then back.

### Branch status

main is clean and pushed at de05f99 (this handoff), after 8fa3c41 (5H). The artifact matches 8fa3c41.
