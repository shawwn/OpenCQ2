# Still to add or fix

Things that differ from the original, found in the audits. Remove an entry once it is done.

## Meta progression (needs a decision: lock classes and perks like the original?)
- Achievements (txt_achievements, data/metagame/Achievements.as) and their play stat tracking (PlayStatTracker).
- Morale points and unlocks (MoraleUnlocks.as): classes and perks bought with morale; perks with MoraleStatus 1 (morale_* perks) are filtered out today.
- Alchemist unlock: blood samples from bosses with the sample vial (NOTIFY_BLOODSAMPLE, NOTIFY_BLOODSAMPLE_LAST); the vial use does nothing yet.
- Tower challenge ranks (ChallengeRanks.as) and their chest rewards (CqLevel 4405).
- High score list (HighScoreSystem.as, HighScoreState). The score itself, HUD counter and end screens are done (our own layout, not ChapterCompleteState's).
- Act unlocking rules (ChapterSelectAct) vs our simple "unlocked" counter.

## Text that is ours, not the original's
- Floating popups written in English instead of the game's strings: POPUP_CHARM, POPUP_SLEEP, POPUP_FEAR, POPUP_PARALYSIS, POPUP_BLIND, POPUP_DAZE, POPUP_TAUNT, POPUP_IMMUNE, POPUP_RESISTED, POPUP_REFLECTED, POPUP_DODGE, POPUP_EXPIRED, POPUP_INVIS*, POPUP_SUMMON, POPUP_THROW, POPUP_HOWL, POPUP_STORM, POPUP_JUDGEMENT, POPUP_FLURRY*, POPUP_FORM, POPUP_POLYMORPH, POPUP_RECRUITED, POPUP_ENSLAVE, POPUP_COIN(S), POPUP_CHARGED, POPUP_SNEAKDAZE, POPUP_SPITTINGBLOOD, POPUP_NECKLACE, TIMER_* names (BLEED, POISON, STUN, SUMMON, POLYMORPH, MIRROR, DISTRACT), BUFF_LIFESWAP, BUFF_MAGICBURN, BUFF_MIRRORLEECH, BUFF_CONTINUE.
- Title, help, death and victory screens are our own layout. Continue follows the original (respawn at level start); it is free because there is no morale system yet (original cost: 2000/3500/5000 morale by difficulty, +50% per continue). No hardcore mode yet.

## Mechanics not yet audited
- Bumping into allies (POPUP_BUMP1/2, POPUP_BUMPED).
- Pickup and stash messages (NOTIFY_GET_STASH*, NOTIFY_GET_REDUNDANT, NOTIFY_INV_FULL).
- Stair messages when standing on stairs (NOTIFY_DOWNSTAIRS/UPSTAIRS/OUTEXIT, _M variants).
- Dog distract timer (TIMER_DISTRACT, CqDog).
- Tome of Throwing read message (TOME_PUGILIST).
- Entrance and exit path sprites at map edges.
- Exploration progress counts tiles seen before a load as uncovered (save does not keep timesUncovered).
