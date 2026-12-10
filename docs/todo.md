# Still to add or fix

Things that differ from the original, found in the audits. Remove an entry once it is done.

## Meta progression
- Done: achievements and play stats, challenge ranks, morale, class and trait unlocks, the Alchemist's blood samples, act and Tower unlocks, continue costs, the Tower's squire chest. Achievements, Unlocks and the morale tally are our own layouts.
- Hardcore mode exists in the original only when the morale system is off, so it does not apply to this edition.
- Game Center achievements (ACH_GC_*) and the leaderboard upload have no equivalent here.

## Text and screens that are ours
- Title, help, death and victory screens are our own layout. Continue follows the original (respawn at level start) but is free for now: FREE_CONTINUES in ui.js. The original costs 2000/3500/5000 morale by difficulty, +50% per continue.
- High score list is our own layout (same fields as HighScoreState: class, level, perks, progress, kills, gold, time, killer, spells and belt).
- Two floats are ours by choice: "+N stat" when a spell changes a stat (in showBuff's wording), and "Carapace!" when transforming.
- The Hero tab's inspect lens and stat explanations are ours; the original has no drop or unequip for worn gear, so neither do we.

## From the function-by-function audit (December 2026)
- Teleport destinations: the original also rejects tiles by two map flags (256, 32) whose meaning isn't clear yet; ours rejects doors and chests.
- The Act 1 route failsafe's extra check (at least two minotaurs able to reach Asterion's lair) is not ported.

