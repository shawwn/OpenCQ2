# Still to add or fix

Things that differ from the original, found in the audits. Remove an entry once it is done.

Where the original's mobile and desktop builds differ (Configuration.shouldUseMobileUI), we follow the mobile build: level sight stretched toward 65%, every monster one speed slower, the stealth distance of 9, and walking into a friendly merchant to swap places.

## Meta progression
- Done: achievements and play stats, challenge ranks, morale, class and trait unlocks, the Alchemist's blood samples, act and Tower unlocks, continue costs, the Tower's squire chest. Achievements, Unlocks and the morale tally are our own layouts.
- Unlock everything: the original's Options "Unlock All" (MoraleUnlocks.setUnlockCheat, "All unlocks free this session.") opened everything for that session only, while isUnlocked(id, true) kept your real unlocks apart, so achievements, morale and blood samples went on counting. Ours works the same way underneath but is a saved on/off switch, on the New adventure screen and the Unlocks screen. Chips opened only by the switch show 🔓 with what your own progress still needs, and you can still buy unlocks while it's on. Turning it off shows your own progress, including anything earned while it was on.
- Hardcore mode exists in the original only when the morale system is off, so it does not apply to this edition.
- Game Center achievements (ACH_GC_*) and the leaderboard upload have no equivalent here.

## Act 4 (beta): ours entirely
- A fourth act the original doesn't have: the Ashen Cult (src/act4.js, src/levelgen/roost.js). It plays as chapter 5 inside the game (chapter 4 is the Tower) and shows as "Act 4 (beta)". It opens once you've cleared Act 3 (or with Unlock everything), shares the acts' save slot, and has its own high score tab.
- A dying monster hurts no one in the original (CqMob.doDeathEffect is sound, particles and the loot burst; the SWF's EXPLOSION spell row is commented out and nothing uses it). Our Zealots' burst is ours, and gives a turn's warning so it can't trade a death for a kill.
- Its monsters use art the original ships but never uses (dragonpriest_1..4, dragonknight_1..4, walker_armed_1, palaceguard_4) and three sprites it does use (blob_red, goblin_dark, dragonling_1), plus a Dragon Egg we draw in code. So that no new kind looks like an old one or like another new one, each is recoloured at load (sprites.js RECOLOURS): the Zealot (from the walkers' twin) in ember orange, the four priests in orange, ash grey, blood red and gold, the Scale Captain in bronze, the Standard Bearer (the Palace Guards' twin) in violet, the Cutpurse (the Goblin's sprite) in green, the Magma Slime (the Acid Blob's) in orange, the Wyrmling (the Dragonling's) in the Ashmother's violet, a sprung Mimic in raw red, and Your Shadow as a dark violet you. The Dragon Knights and the altar priests keep their unused sprites as they are. Their tricks are ours: shields that guard one side, a burst on death, a rallying banner, gold theft, splitting, a martyr's blessing, eggs that hatch.
- The levels reuse the original's generators and tilesets (Wasteland, Mountain, MonasteryExt and Int, Cave3 on CaveLava, Palace1); the last level, the Ashmother's roost, is our own script.
- The boss, the Ashmother, is ours: Xiatol's sprite recoloured, his 3x3 movement and swipes, plus a ward from four altar priests, a telegraphed line of breath that pillars block, two flights with falling embers, and a rising lava rim.
- It stays out of the play stats the original's achievements test (clears, deaths, streaks); kills and morale still count. Numbers are a first pass and will change.
- Also ours in it: shields that block three blows in four from the front, sneak attacks included (a shield-bearer turns to you when it notices you, and turns its shield the way it steps or strikes), flanking (a blow to a shield-bearer's side or back always lands as a critical), one named champion per level from 2 to 6 (2.5x health, +2 attack and defense, a better drop), mimic chests from level 3 (hop a quarter tile every 2.4 seconds; opened, they spring up and you get the first move; drop two loot rolls), Your Shadow in the Ashen Court (an exact copy of the player: health, stats, gear, talents and the spells that can work against the player; drops an item), barks, the Ashmother's lines, altar blessings, and Zealots during her flights whose bursts hurt her.

## Act 5 (experimental): ours entirely
- A fifth act the original doesn't have: the Proving Grounds (src/act5.js, src/levelgen/arena.js). It plays as chapter 6 and shows as "Act 5 (experimental)"; it opens with Act 4, once Act 3 is cleared. It exists to try out guarding, and each playtest build is named (ACT5_BUILD, shown on the New adventure screen). The first is 5A "Marked Tiles".
- Its rules are all ours: Parry and Absorb (actions that last until your next turn), monsters that only attack with wound-up moves that mark the tiles they will hit and land on whoever stands there (friendly fire included), the riposte (stagger, a step back and you following, crashes into whoever stands behind), reflected bolts and arrows, and spells charging by a third per guard that works.
- Its monsters are recolours of art the original uses (guard_2, mage_blue, bandit_archer, bandit_long_swords, ogre_mace, mage_purple, knight_shield, darkpaladin_2, guard_captain); the first three levels use the original's generators (MonasteryExt, MonasteryInt, Palace1) and the arena is our own script.
- Build 5B "Four Colours": marks by what to do (yellow parry, blue absorb, red dodge, purple guard: it follows you), whiffs leave the attacker off balance, a guard waited out leaves its owner open, and three rule sets to pick on the New adventure screen (Marked Tiles; Bubbles, src/bubbles.js, an osu-style pattern to guard; Styles, a guard of each class's own). All ours.
- Build 5C "Bells and Lances": an avoidability check (a5Avoidable: a short search over your moves, stays and guards) that monsters run before winding up or stepping, so no marked attack is ever unavoidable when it starts; bursts as an X; two more levels (The Lists on Wasteland, The Vaults on Dungeon/Keep); Lancers, Sentries, Mirror Knights, Hexers and Juggernauts; and two more rule sets, Bell (everything lands on a toll every third move) and Techniques (a button per class). All ours.
- It stays out of the play stats the original's achievements test, as Act 4 does. Numbers are a first pass.

## Rules that are ours
- The difficulty icon on each class at New adventure counts only wins made without a continue (the original's getHighestDifficultyClear counts any win and marks one that used continues).
- Willpower (antiSpellResist) also counts for the spells of Wisps on your side; the original counts only the caster's own.
- Recruit: the price is half the original's getRecruitmentCost (rounded down to whole gold), counted as if unhurt, then halved again (rounded down) at half health or less (the original scales it with every wound: hp + maxHp in its defense term); and a new recruit joins at full health (the original keeps its wounds). The rest of the formula is the original's, including the discounts for fear and other afflictions.

## Text and screens that are ours
- Two saved runs side by side, the acts' and the Tower's, each with its own Continue and Delete on the title screen (the original keeps one run).
- A skill's or item's name floats over whoever uses it (the original names nothing as it's cast, only items you pick up). The monsters' skills that the game's text never names (FLIGHT_SHORT and FLIGHT_LONG, the leaps of raptors, dragonlings and the dragon; FIREBREATH, BOSS_THROW, C1BOSS_MINIONS, C2SPIDER_MINIONS, POLYSELF, SUMMON_ELEMENTAL) float nothing.
- Title, help, death and victory screens are our own layout. Continue follows the original (respawn at level start) but is free for now: FREE_CONTINUES in ui.js. The original costs 2000/3500/5000 morale by difficulty, +50% per continue.
- High score list is our own layout (same fields as HighScoreState: class, level, perks, progress, kills, gold, time, killer, spells and belt).
- Two floats are ours by choice: "+N stat" when a spell changes a stat (in showBuff's wording), and "Carapace!" when transforming.
- The time-left ring round each effect's icon (green, yellow, red) is ours, beside the original's dark wedge.
- The lens on the effect list under your bars (a page per effect: its source's description, turns left, and each stat change with its readouts) is ours.
- The Hero tab's inspect lens and stat explanations are ours; the original has no drop or unequip for worn gear, so neither do we.
- Item cards show a few stats the original hides (STAT_FORMAT HIDE), such as the Consecrate marker.
- Consumables also list what they do in plain words (effect, buffs with their duration in turns, damage, how they're used). That text is ours: the original's popup shows the description and each buff as a stat line only. Special effects on gear show their descriptions.txt line instead of just the stat's name.
- Footsteps play at a quarter of the original's volume, by choice.
- A melee miss floats "Missed" or "Blocked" over the defender. That text is ours: the original shows only the block mark and the block sound for a melee miss, and uses those words for spells and items that fail. Ours appears at once with each blow, as damage numbers do, rather than waiting its turn behind other popups over that spot.
- Notices and panels: in the original the toaster draws over everything. Ours stacks hints, the banner and toasts in one column and never lets them overlap a panel: during play a toast waits until the open panel closes, and on the menus the panel moves down while a toast shows.
- The message log trims its oldest lines to stay clear of the top bar, the notices and the level's name, and the level's name waits until Area Cleared has gone. The original clears Area Cleared before the next level begins, so the two never meet there either.
- An orb's extra healing for your dog (with Dog Link) shows no "Healed" text on the dog, as the original's does.
- Chests and monsters: the original's addChests never checks for monsters, so a chest can start out under one, and monsters walk over chests freely. Ours never places a chest under a monster, and monsters treat a chest like a closed door when finding their way (cost 10), so they go round one when they can and cross only when it is the only way. Wandering monsters don't step onto chests when they have another choice.

- Perks on the Hero tab: the original's character screen shows both perk icons with their name and description in a popup (CqCharacterDialog.setPerkPopups), which ours had been missing. Ours shows them as cards read through the tab's 🔍, and adds exact numbers for buffs the description leaves vague, read from how the game uses them.

- The level cleared ✓ next to the act and level is ours; it uses the original's own test for a cleared level (CqLevel's ACH_MISC_CLEARLEVEL check).

- Numbers on skills and gear (spellEffectLines, gearFlagNumbers, the light and heavy weapon lines) are ours: the original's popups use the description text alone. Each number is read from how the game applies the effect.

- A Classicist's MP fills up at the end of each level (at the moment health is restored, and even when a Rosary blocks the healing), up to the current max: ours, at Shawn's request. The original's level ending restores health only, and fills MP just on a Mana Potion, an Ankh or Continue.

- A Classicist's Magic skills list their MP cost in the skill's card (with what you have, the turns until you can pay, and how fast MP refills), in place of the recharge time, which doesn't apply to them. That card text is ours: the original prints the cost only on the skill's slot (below).

- Skill slots: the original's CqInventoryProxy prints a small counter in each skill slot's corner: the turns until it's charged, a count followed by " hit" or "% xp" for skills that charge from hits or XP, and for a Classicist's Magic skill its MP cost (or what you have over the cost, tinted, when you're short). Ours shows the charge wedge only, and puts these figures in the skill's card instead.

- Pop-up screens met while walking (merchant, found item) grey out their buy and take buttons for 0.7 s (guardTaps): ours, against taps meant for the arrows.

- "If you equip it" on the found-gear screen and in the shop (swapEffectLines) is ours: the original showed the item's stats only. The figures come from the game's own formulas (updateAwareness, the hit, crit and resist tables, effective speed, skill charge rates), measured against the monsters on the current level.

- The ? over a monster at awareness 0 is ours: the original draws its unaware dots for 0 and -1 alike.

- Minimap: the original's CqMiniMapPanel showed up to 48 by 32 tiles around you at 3 pixels a tile; ours is a square window (25 tiles on a phone, 31 on an iPad) centred on you, drawn in our map's colours, and opens the full map when tapped.

## Original bugs we fixed on purpose
- Auto Charge strikes before the monsters move. In the original the leap (GameState.tryToActInDirection) queues the world's turn for 0.75 x moveSpeed later (0.15 s) but the blow for 0.2 s (Actuate.timer), so every monster acts first: the one you leapt at can step away (or hit you, or die to something else) and the blow then lands anyway, from wherever it now stands (attackOther checks no distance). The Charge skill's blow (chargeImpact, also 0.2 s) comes before its turn (queueTurn: 0.3 s), so this looks like an accident of the two timers. Ours resolves the leap and the blow as one action, then the monsters move: a fleeing target is hit next to you, then steps away.
- Packless monsters as one pack: in CqMob's alarm, every monster outside a pack has pack ID -1, so on Hard a packless monster that spots you rolls to alert every other packless monster (and every merchant, which are monsters with ID -1 too) at 70% each, wherever they are. Ours replaces this with a rule of our own (Shawn's call): on Hard a packless monster's alarm reaches each monster within 6 tiles of it at 70% (the original's Hard pack chance), and cascades on from each one it alerts, the last seen news 3 turns staler per step. Merchants and allies aren't told; a boss not yet seen isn't either. Easy and Normal are as the original: packless monsters alert no one.
- The dog's tick count (CqLevel.tick): with the Ranger's dog along, once the dog or any monster takes its turn in a world tick, the original recounts the actors as mobs.length + 1 instead of + 2, so the last monster in the level's list sits out the rest of that tick and gets roughly half its turns. We fixed it: every monster gets every tick, dog or no dog.
- The dragon's smoke as a tile catches fire (CqDragon.castFire): 40% of the time it means to puff seven smoke particles, but it places them with getTilePixelX(x), passing the dragon's own pixel position where a tile number belongs, so they appear thousands of pixels off the map and never show. We put them on the tile that caught.
- **Kept ours (Shawn's choice): movement and the camera.** The original slides each step evenly over 0.2 s (moveToPixel, linear), bending toward the old target when a new step starts mid-slide, and its camera closes 1/(1 + lerp) of the gap a frame at 30 fps (lerp 3 on mobile, 5 while panning to a boss). Ours eases out and follows a little faster.
- **HUD hiding (not ported).** GameUI.hideUI slides the HUD panels off screen (1 s cubic out, or 3 s cubic in at a death) and showUI slides them back; ours hides and shows them at once.
- The original vibrates the phone when you're hurt (CqPlayer.doDamageEffect, MobileExt.vibrate, with a Vibration option). Safari on iPhone has no vibration API, so it isn't ported.
