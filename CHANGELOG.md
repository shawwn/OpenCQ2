# Changelog

What changed in OpenCQ2, newest first. The game shows this under **What's new** on the title screen. Differences from the original that remain, and the original's bugs we fixed on purpose, are listed in docs/todo.md; docs/worklog.md has the fuller story of each day's work.

## 10 December 2026 (evening)

- **A ? over suspicious monsters (ours):** a monster that has half noticed you, or has just lost track of you (awareness 0, where one more sighting alerts it), now shows a ? instead of the dots. The dots stay for monsters that don't suspect anything yet (awareness -1), which need two lucky sightings in one turn while your stealth is above 0.
- **What gear would do for you:** finding a piece of gear, and each item in the merchant's shop, now shows "If you equip it" with every number that would change, before and after, in green or red. Stealth says how often an unaware monster that can see you notices you; attack and defense say how often you hit, crit and get hit against the monsters on this level; speed says how many turns you get for every 10 of the fastest monster's on this level (summons, merchants, traps and tentacles aside); spell resist, Intelligence and Faith say what they change; other effects give their description.
- **Audit fix:** learning the Ranger talent that toughens your dog now gives the dog you have its extra health at once, as in the original (before, it waited until the dog came back from death). Checked and matching: the dog's link, Flurry, the Dark Rosary, Teleport Away, speed.
- **Audit fixes:** becoming the Carapace now changes your hero's look to the carapace (and keeps it after a reload) as in the original; a Classicist who dispels themself loses the mana pool, as in the original. Checked and matching: Transmute, the Bow's hit bonus, experience and the spells it charges, Dispel, Intimidate.
- **Audit fixes:** Righteous and Wrathsong are magical effects as in the original, so an enemy's Dispel can end them; Wrathsong shows its icon among your effects and floats your new damage after each kill. Checked and matching: morale for clearing levels, Tinkerer, health orbs from knockouts, the Dark Rosary's block on healing, Howl, Consecrate.
- **No accidental purchases:** when the merchant's screen or a found item's screen pops up as you walk, its buy, equip, sell, use and slot buttons are greyed out for 0.7 seconds, so taps meant for the arrows can't spend gold or swap gear. Leave works at once.
- **The act's end plays out as in the original:** when the act's last boss falls, the HUD hides, the win sting plays, and every monster in sight that isn't asleep takes fright, turns to you and flees, before the clear screen at 7.7 seconds (it came after 0.8 seconds before).
- **Mechanics audit, first picks** (the list is in docs/audit.md): charming a merchant now also forgives your quarrels with merchants as in the original; coming back from death no longer refills Enslave while you still have a slave; the Wizard's five allies achievement is checked when a charm takes hold, as in the original, so summons alone no longer earn it. Checked and matching: Lover's Necklace, Frenzy's damage cut, poison arrows, the Dark Rosary, Righteous, Intimidate, the Spyglass, vision in the dark.
- **Bigger controls on iPad:** on iPad sized screens the skill and belt slots are much bigger (84px, with the icons drawn at twice their pixel size), and the arrow pad is a bit bigger (each arrow 61px instead of 49px). The message log and pad move up to clear them. Phones are unchanged.
- **Belt full screen shows counts:** when you pick which belt slot to replace, stacked items show how many you have (×2), so you can see what you'd be giving up.

## 10 December 2026 (afternoon)

- **Every skill says its numbers:** inspecting a skill now spells out what it does in green, for example Heal "Restores all your health (14 HP)" and "-3 defense for 12 turns", Sweep's stun length, Craft's list of possible items, Riposte's effect with the weapon you hold, and how far Teleport Away throws. Found skills show the same lines. Light and heavy weapons say their multipliers (sneak attacks 2.5× instead of 1.5×, criticals 2× instead of 1.5×), and the Dark Rosary, Cloak of Shadows, Shock Staff and Wrathsong give their numbers.
- **Packless monsters raise the alarm nearby (ours):** on Hard, a monster outside a pack that spots you has a 70% chance to alert each monster within 6 tiles of it, and each one it alerts passes it on the same way, with staler news of where you were at each step. Shopkeepers and your allies aren't told.
- Riposte's daze or sleep, and Sweep's stun length, now use the game's own seeded dice.
- **Level cleared check:** a green ✓ appears after the act and level at the top of the screen once every enemy on the level is dead. It counts what the original counts for its Clear Level achievement: monsters worth XP, including ones only charmed for a while (not traps, or a Scavenger you haven't angered).
- **Thief stealth checked against the original:** how monsters notice you and lose you, sneak attacks (and the light weapon and Dagger Mastery bonuses), Shadow Walk and Shadow Mastery, invisibility breaking and bumping, Job Satisfaction, Ghost Run, Flash Bomb, Flurry, the Scavenger steal and the stealth gear rolls all match. Small fixes: poison and bleed strikes now play their spell sound as in the original, and the Cloak of Shadows shows its picture in your effects. One original bug left out on purpose: on Hard, any monster outside a pack could alert every other packless monster and merchant on the level.
- **Your perks in game:** the Hero tab now shows the trait and starting kit you picked, as the original's character screen did (we had left them out). With its 🔍 on, tap one to read what it does, including the numbers the description leaves out (how much morale, how many turns, how much gold).
- **Shadow Walk says FIND COVER:** as in the original, while an alert enemy can see you the Shadow Walk slot greys out and reads FIND COVER, fading in as it charges. Tapping it still tells you why it can't be cast.
- **Unlock everything, without losing your place:** the switch is now on the New adventure screen as well as Unlocks. While it's on, everything is playable and your own progress keeps counting underneath (achievements, morale, blood samples, and you can still buy unlocks). Anything open only because of the switch shows 🔓 and what it would take on your own. Turn it off and you're back to exactly your own progress. The original had the same idea as a one-session Options cheat.
- **Flight checked against the original:** flying over bushes now drops their -2 defense and +2 stealth, as the original (the effects panel stops listing Bushes), and fire only spares you where you're flying over it. The Teleport scroll no longer wipes your map: as the original, what was in sight becomes remembered and you see afresh from where you land.
- **Gliding sees over things,** as the original: while you fly you see over anything you could fly over, such as bushes, the dragon's flames and town fences. Our sight check had been ignoring this for everything except a few props.
- **Items say what they do.** Every potion, scroll, powder and other consumable now lists its effect in plain words with your current numbers: how much it heals, which skills it charges, each buff and how many turns it lasts (your Chemistry bonus included), its damage, what a whetstone will make of your weapon, and how it's used. Gear with a special effect (a legendary's Auto Charge, Sparks, Wrathsong and so on) shows what that effect does instead of just its name.
- **Spells show their damage:** inspecting a spell, or finding one, shows its current damage range at your stats, as the original's spell popup: Pistol grows with Powder, Wrath of God also shows what it does to you, Order Pet shows your dog's damage, and Poison Arrow its extra poison and slow.
- **Monsters keep off chests.** A chest is never placed under a monster, and monsters go round chests instead of standing on them, unless a chest is the only way through. (The original allows both; see docs/todo.md.)
- **A spell you swap out drops empty,** as the original: replacing a spell, from a found spell or the shop, leaves the old one on the floor with no charge.
- **The talent screen says what's missing:** inspecting a talent you can't take lists why in red, as the original: minimum level, a previous talent, a talent it excludes, or the skill an upgrade needs.
- **Talents that teach a new skill ask before taking a slot.** Learning Pistol (or any talent's new skill) puts it at your feet fully charged and opens the found spell dialog, so you choose which spell it replaces or leave it, as the original. Before, it silently overwrote one. Talent skills are also no longer locked, so you can swap or drop them later like any spell, and an upgrade talent keeps its old skill's charge.
- **Combat, checked line by line against the original:** a hero's dodge only sidesteps a blow that comes along a row or column, and the dodge streak resets only when the dodge roll fails. Block sparks strike monsters only, never you or your dog. A sneak attack, or a blow on a sleeping or blinded monster, knocks its item loose only if it is still asleep or blind after the blow. **Backstab!** now needs a Thief to kill with a sneak attack, not just land one.
- **Judgement works:** killing a marked monster heals you by its mark and rerolls your health floor, as the original.
- **Renewal** gives the gap to your next level as ordinary XP, so the Tower's lower XP rate and XP bonuses apply to it, as the original.
- **No more screens appearing late:** the death and victory screens, their stings and delayed music changes are dropped if you have left the run or continued meanwhile. A direction held as you switch apps no longer keeps walking when you come back.
- **Layout on every screen size,** checked automatically on small and large iPhones, landscape and iPad: panels now sit above notices, and a toast that arrives while a panel is open waits for it to close. On the menus the panel moves down for a toast. The message log stops below the top bar, the notices and the level's name, dropping whole old lines. The belt fits on 320 px wide phones.
- **What's new** on the title screen shows this changelog.

## 10 December 2026 (morning)

- **Unseen tiles are solid black,** as the original draws them, so the screen and the minimap agree: a wall behind a bush shows on neither until you step into the bush.
- **Animations from the original:** health orbs and loot fly to where they land, monsters fade in and out of sight, hits tint red and knock the target back, blocks show a mark on the side of the blow, walking bobs, and burning gives off smoke.
- **Notices never overlap:** hints, the banner and toasts stack in one column; toasts queue one at a time, and only your highest new rank is announced. The level's name waits until Area Cleared has gone.
- **Music and sound effect volume** sliders in Options.
- **Gameplay matched to the original:** health orbs fade in about a dozen turns; Easy starts with a free Ankh; doors take half a turn; walking into a wall slides you toward an opening; dazed heroes stumble; only alert monsters open doors; your timers run at the end of a wait; the iOS build's slower monsters and sight; where monster loot lands; civilians leave only coin; the spell pool is rolled once per run.
- **The original's dog bug fixed on purpose:** with the dog along, the last monster on a level no longer loses half its turns.

## 9 December 2026

- **The original's levels:** a rewritten level generator running the original level scripts for all three acts, the Labyrinth with its keys and lieutenants, and the endless Tower.
- **Bosses as the original:** Asterion, Xiatol the dragon and Shiurath, with their entrances, camera pans and their own AI.
- **Meta progression:** achievements, ranks, morale, unlocks, continues and the Ankh, high scores per act and for the Tower, and the score formula.
- **Look:** the original's lighting with fog over remembered ground, tiles composited with the original's depth images, characters hidden behind tall scenery, floor decorations, damage numbers, glows and bursts.
- **Perks and traits:** item prefixes, standard enchantments, perk spells, Ghost Run, Transmute, Noncombatant, the Alchemist's combine screen, flight over pits and falling.
- **Screens:** item details with drop and use, the death and victory screens, Restart and Share, Options, Credits and tutorial hints.

## 8 December 2026

- **A playable game:** the SWF reader, the original's data tables, field of view, combat, monster AI, spells, potions and timed effects, the merchant and shop, the spyglass and the talent inspector.
- **Saving** after every action, continuing mid level.
- **Controls:** arrow pad with hold to walk, tap to walk, long press to inspect, a short cooldown with one queued tap.
