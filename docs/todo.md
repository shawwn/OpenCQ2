# Still to add or fix

Things that differ from the original, found in the audits. Remove an entry once it is done.

## Meta progression (needs a decision: lock classes and perks like the original?)
- Achievements (txt_achievements, data/metagame/Achievements.as) and their play stat tracking (PlayStatTracker).
- Morale points and unlocks (MoraleUnlocks.as): classes and perks bought with morale; perks with MoraleStatus 1 (morale_* perks) are filtered out today.
- Alchemist unlock: blood samples from bosses with the sample vial (NOTIFY_BLOODSAMPLE, NOTIFY_BLOODSAMPLE_LAST); the vial use does nothing yet.
- Tower challenge ranks (ChallengeRanks.as) and their chest rewards (CqLevel 4405).
- Act unlocking: Act 2 and 3 unlock by achievements for clearing the act before (same result as ours); the Tower unlocks at 15 achievements (ACH_UNLOCK_TOWER), so it waits on achievements. Ours is always open.

## Text and screens that are ours
- Title, help, death and victory screens are our own layout. Continue follows the original (respawn at level start); it is free because there is no morale system yet (original cost: 2000/3500/5000 morale by difficulty, +50% per continue). No hardcore mode yet.
- High score list is our own layout (same fields as HighScoreState: class, level, perks, progress, kills, gold, time, killer, spells and belt).
- A few floats stay ours where the original shows a stat change with CqActor.showBuff (e.g. "+1 Defense"), and "Carapace!" when transforming.
