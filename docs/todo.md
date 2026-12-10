# Still to add or fix

Things that differ from the original, found in the audits. Remove an entry once it is done.

## Meta progression
- Done: achievements and play stats, challenge ranks, morale, class and trait unlocks, the Alchemist's blood samples, act and Tower unlocks, continue costs, the Tower's squire chest. Achievements, Unlocks and the morale tally are our own layouts.
- Hardcore mode exists in the original only when the morale system is off, so it does not apply to this edition.
- Game Center achievements (ACH_GC_*) and the leaderboard upload have no equivalent here.

## Text and screens that are ours
- Title, help, death and victory screens are our own layout. Continue follows the original (respawn at level start) but is free for now: FREE_CONTINUES in ui.js. The original costs 2000/3500/5000 morale by difficulty, +50% per continue.
- High score list is our own layout (same fields as HighScoreState: class, level, perks, progress, kills, gold, time, killer, spells and belt).
- A few floats stay ours where the original shows a stat change with CqActor.showBuff (e.g. "+1 Defense"), and "Carapace!" when transforming.
