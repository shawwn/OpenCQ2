# Changelog

What changed in OpenCQ2, newest first. The game shows this under **What's new** on the title screen. Differences from the original that remain, and the original's bugs we fixed on purpose, are listed in docs/todo.md; docs/worklog.md has the fuller story of each day's work.

## 11 December 2026

- **The "tap a target" banner no longer gets in the way:** taps go straight through it to the map, so you can aim at a monster underneath it. To cancel, tap the skill or item again (it already worked that way), tap the magnifier again when looking things up, or tap yourself when aiming something you aren't a target for.
- **No more "FLIGHT_SHORT" over leaping monsters.** A raptor's or dragonling's leap, and a few other monster skills the game never names, floated their internal ID when used. They now float nothing (Glide was never affected; it shows "Glide").
- **Poison Arrow says what its poison and slow do**, in its talent and skill cards, instead of "+1 poison damage" and "+3 poison slow": the poison deals 1 damage on about half of the victim's turns while it lasts (about 9 in all to an ordinary monster on Normal, 6 on Hard), and the slow takes 3 from its speed, so it acts about 8 times for every 10.
- **The Archery talent shows how fast your Bow recharges**, now and at the next rank (a starting Ranger: 7 turns, then 6, 5 and 4 with each rank). Recharge times in skill cards also no longer come out one turn high now and then from rounding.
- **Xiatol the dragon always has room for its whole body.** It could end up half inside a wall or over a pit: when it lost track of you, or fought on your side with no enemies around, it took ordinary one-tile steps, and it could appear a few tiles off its landing spot. Now every way it moves checks all nine tiles it covers, as in the original, and it lands exactly where it was meant to, nudging anything there aside. You also can't trade places with it when it's on your side.
- **Teleport Other, Polymorph and a few others work on the act bosses as in the original.** We had treated the Minotaur and the dragon like the final boss, so Teleport Other bounced off both and Polymorph off the Minotaur. In the original only the final boss is immune to these (and the dragon to Polymorph).
- **For a Classicist, "If you equip it" shows what Intellect does to your MP:** your max MP and how fast it refills (for example, "max MP 18 → 16, refilling about 0.5 → 0.46 a turn"). Before, it gave a charge rate that a Classicist's Magic skills don't use.
- **A Classicist's MP fills up when you clear a level**, along with your health (our change: the original carries MP over as you left it). A Rosary blocks only the healing. Max MP lowered by an XP-charged skill still comes back only with XP.
- **"If you equip it" still weighs attack and defense once a level is cleared:** with every monster dead it used to show only the bare numbers. Now it compares against the monsters the level started with, so you still see how often you'd hit, crit and be hit. (In a game already in progress on this update, the current level uses the original's typical monster for that depth instead, until you take the stairs.)
- **A Classicist's Magic skills show their MP cost** in the skill's card, with how much MP you have, how many turns until you can afford it, and how fast MP refills. Before, the card gave a recharge time, which doesn't apply to them: they run on MP.
- **"Skip Turn" and "Missed" keep pace with the fighting again:** they appear the moment you wait or a blow misses, as damage numbers do, instead of lining up behind the popups before them. The original does this for "Skip Turn"; the "Missed" and "Blocked" over a melee miss are our own addition, so they follow the blows they belong to.
- **Popups over a character no longer cover each other:** as in the original, they take turns over each spot, each rising and fading before the next appears ("Level Up!", then a consecrated weapon's new damage, for example). They move as the original's too, and clear when you take the stairs.
- **The Hero window has a Close button at the top** as well as the bottom, on all three tabs.

## 10 December 2026 (evening)

- **Audit 10 of 10 (side by side with the original), and the audits are done:**
  - **Difficulties have the original's names:** Normal, Hard and Suicide (ours said Easy, Normal and Hard). A new player now starts on Normal, the original's first, as it does; before, ours started you on the original's Hard. Your last choice is still remembered.
  - **Every hero sets out with 90 gold**, as in the original (ours started with none).
  - **Each story level's opening line for your class:** the original shows one under the level's name ("Fresh slaughter. The scent's as familiar as it is unwelcome." for the Fighter in the village); ours now shows it, as the Tower's floor lines already were.
  - Checked against the original: the Fighter's starting stats, equipment, belt and skill, and the trait chosen by default.

- **Fixed: Vital Strike with some weapons did nothing extra.** The original sorts weapons into families by name, and ours guessed: with a Claymore, Rune Sword, Stiletto, Hunter's Barb, Athame, Bludgeon, Sceptre, Big Stick, Maelstrom or Wrathsong, Vital Strike missed its bleeding, crippling or stunning. Now every weapon uses the original's list (anything not listed counts as a mace, as there), and your hero holds the Rune Sword as a short sword and the Maelstrom as a mace, as in the original.
- **Audit 9 of 10 (every function of the original's game code accounted for):** beyond the weapon families, only platform features remain (the original vibrates the phone when you're hurt; Safari on iPhone has no way to do that).

- **Audit 8 of 10 (save and reload):** a reloaded game now proven to play out exactly as it would have without the reload, turn for turn, in every act, the Tower and mid boss fight. Nothing to fix.

- **Sounds as in the original (audit 7 of 10):**
  - Fights sound as the original's: your blows (bare-handed, metal, or a metal crit on sneak attacks and criticals), other blows quieter and fading with distance, misses as blocks or whiffs, and a separate sound for each killing blow. You hear them even when you can't see the fight, as in the original.
  - Your death and the bosses' now use the original's death sound (a different recording was playing).
  - Picking things up sounds as in the original: potions, spells and weapons "pick up", armour clanks, coins jingle when you buy or sell.
  - Opening a shop clanks; learning a talent chimes; the Cleric's blood price, Nova, Wrath of God, poison and the Shock Staff's sparks have their sounds.
  - Monsters cry out whenever they notice you, at full volume; their casting sounds once rather than twice; your spells sound once.
  - The dog barks half a second after it appears, and at 60% when you order it.
  - Gone: the chest's second crash, the dog's bark when it dies, and the footstep when you leap with a charge.

- **Audit 6 of 10 (difficulty and Tower rules):** everything matched but one detail, Ghost Run's chest XP in the Tower, which could be one point off; fixed.

- **Your dog and other allies arrive as in the original:** on a random free tile within two steps of you when a level starts (further out only if none is free), not always the nearest one in view; in the Labyrinth never beside a door.
- **Audits 3 to 5 finished** (every number in our ported functions, every tile check, every random range): beyond the fixes above, everything matched, including every random range, the forcefields of the Palace (walkable, blocking sight), falling when flight ends over open air, and the level generators.

- **Volume:** music now starts at 70% and sound effects at 80%, and the sliders show the actual volume. If you had moved them before, they start again from these levels.
- **Gold and morale say so:** rent from a trait, buying from a merchant, recruiting a monster and Elemental Pact's price now float "+N" or "-N" gold over you, and trait morale bonuses float "+N Morale" in cyan, as in the original. The level-clear morale now comes as you reach the stairs.

- **The experience bar shows your experience** ("130 / 200": so far, and what the next level takes), as the Hero tab counts it.
- **The magnifier turns off when you close the Hero and Talents window**, so it opens in its normal view next time (going into a detail and back keeps it on).

- **What your stats mean:** tap the magnifier on the Hero tab and every stat shows what it does for you right now, as the original's character sheet: your chance to hit and to crit, to block, your turn time, your charge rates, how quickly monsters notice you, your chance to resist. Tap a stat for the full story: what it does, and how much comes from your class, talents, equipment and other effects.
- **Gear shows what it does for you:** inspecting a piece of gear now shows your stat and what it means, and the same with this item (or, for what you wear, without it), as the original's item screens.
- **Fixed: a shrill click when switching apps.** The sound now fades out in a moment instead of being cut off.

- **Fixed: the music came back after you died.** The music stopped on death, but your next tap started it again. It now stays off until you continue (the level's music returns) or reach the high scores (the menu theme), as in the original. The same fix covers the silence after a victory and before a boss's theme.
- **Music audit:** music now plays at the same level as the sound effects, as the original's defaults (it was quieter). Turning music off and on again carries on where the song was. The title's theme starts just after the gate sound, and the high scores after a run bring in the menu theme. Everything else matched: each level's theme, the Tower's, the bosses' themes two seconds into their entrances, and the stop on victory.

- **The level ending plays out on the stairs, as the original's:** a white flash, "Area Cleared" dropping in with the level-up sound; a moment later your health is restored ("Healed" and a chime, or the Rosary's line when healing is blocked); then a short fade to black and the next level, three and a half seconds in all. Before, the next level appeared at once with the banner over it. The same in the Tower.

- **Fixed for real: the menu music playing on in the level.** On an iPhone, preparing a music track takes a moment, and when the title asked for its theme twice in quick succession (your first tap, then the screen opening), both copies started. Only one could be stopped, so the other played on under the level. Now only the latest music request can ever start.

- **Achievements show your best:** unfinished score achievements now show your best score ("Best: 52,340") and the speedrun ones your best time ("Best: 12:34", or "--:--"), as the original's achievements screen does. Before, they showed a progress count that meant nothing for those two kinds.
- **Audits 1 and 2 of 10** (every mobile-only branch in the original's game code, and every column of its data tables): no other differences. Columns ours never reads are unused by the original too, apply only to its desktop or platform builds, or set the look of its own map, which ours draws its own way.

- **Fixed: no sound after switching apps on iPhone.** Safari can leave a page's sound silent after you come back, even when it claims to be playing. Now the sound is paused when you leave, and your first tap after coming back brings it back, with the music carrying on from where it was.

- **Fixed: the menu music followed you into the game.** Continuing a saved run from the title screen left the title's menu theme playing in the level. It now starts the level's own music (or the boss's, if the boss had already appeared), as the original does when it loads a level.
- **Music starts on your first tap:** iPhone browsers only allow sound after a tap, and Safari counts the end of a touch rather than its start, so the title's menu theme could stay silent until a later tap (often the Continue button, which is how it ended up in the level). Sound now starts from whichever part of your first tap the browser accepts.

- **Stat names read as words:** names like "Unarmeddamage" now read "unarmed damage" everywhere (also bow damage, dog damage, pistol damage, spell damage, leech damage, wrath power, detect danger, uppercut knockback), in lower case like the game's other stat names.

- **Animations checked against the original (every timed effect in its game code):**
  - **Deaths:** Asterion, Xiatol and the final boss now die slowly as in the original (2.22 seconds, spinning at under half speed, with a burst of blood), and so does your hero's last death. The game over screen now opens at 1.7 seconds, when the HUD goes and the losing sting plays (it came at 0.6), and monsters in sight may take one more step while it shows. The final boss's tentacles and eyes fade out instead of spinning away.
  - **The Ankh:** your death spin plays where you fell, the Ankh flashes a second later, and a second after that you're back at the level's start, as in the original (before, you reappeared and the Ankh flashed at the same instant). Coming back by Ankh or Continue no longer wipes your map: as in the original, you keep what you'd explored.
  - **Xiatol's entrance:** the dragon now swoops in from above as the camera reaches it, fading in, instead of simply being there.
  - **Blows that land a beat later:** Auto Charge's leap strikes 0.2 seconds after the leap, a Charge 0.2 seconds after the rush, and an uppercut victim hits whatever it's thrown into 0.15 seconds later.
  - **Inspiration:** a free cast chimes at once and refills the slot 0.3 seconds later with its Inspiration text.
  - **Thrown items' copies** (the Chakram) fly to where they land, and over a chasm they spin and shrink away. The Spider Queen's summoned spiders slide out of her.
  - **Kept ours by choice:** how creatures move and attack, and how the camera follows.
- **Leave and Menu at the top:** the merchant's screen and What's new now have Leave or Menu at the very top as well as the bottom.

- **Fixed: monsters starting inside closed doors.** A monster placed as part of a group (and sometimes a summon, your dog, a boss's minions or a dodge sidestep) could be put on a closed door tile, then walk out of it without ever opening it, even while unaware of you, which unaware monsters can never do. That's the ogre you saw walk through a door. As in the original, actors and chests are now only placed on open ground: in 126 generated levels, none start in a doorway (46 did before). The same rule now covers where loot lands: a dying monster's drop, health orbs, a knocked-loose key and a clone's dropped item never land on a closed door.
- **A knocked-loose key flies out:** when you hit a lieutenant (or anyone carrying an item) and it drops, the item now flies out of the monster to where it lands over 0.6 seconds, as in the original, instead of appearing there at once.

- **How to play explains invisibility properly:** the Stealth and awareness page now says that after you turn invisible an alert monster drops to 2 alertness on its own next turn (not at once) and then loses 1 per turn of its own, so a slow monster takes more of your turns; that on Hard an alert monster may still sense you (a 30% chance each turn to try, every turn if it's hurt, succeeding with 0.85^(stealth+1) less 5% per tile), each success putting 1 alertness back; and that a monster walking into you can discover you. All as in the original; checked over 160 timed casts.

- **Recharge potions name your skills:** the Mana Potion and the Offering now list which of your current skills they would refill (with each one's charge now) and which are already full. The Mana Potion refills Magic skills (red border), the Offering refills Holy ones (cyan border); class skills (yellow border) aren't touched by either. Matches the original's rule exactly.
- **Feature audit fixes, from the original's own text:** a blow that ends a monster's fear or paralysis now floats "Fear broken!" or "Paralysis broken!" as in the original; learning Sense Danger from a spellbook says the original's "You feel perceptive!"; in the Tower, the Tinkerer talent shows the Tower's own description; the merchant's screen says "You can't equip this." in red under gear your hero can't wear (before, the price was just greyed out); a Classicist's XP charged Magic skills (Form Wisp, Lifeswap) say that their mana only comes back as you gain XP; Vital Strike's card uses the original's short description (ours lists the weapon effects in numbers below it).
- **Sight checked against the original:** which tiles you see past walls and bushes, and how bright each is, match the original line for line. Bushes block sight completely in the original too (though you can walk into them), a tile shows if any sliver of it is in view, and tiles at the edge of sight look darker than remembered ground (which gets a grey haze). The soft blending between tiles is drawn our own way and may differ slightly.

- **Updates show up right away:** GitHub Pages lets a page sit in your browser's cache for up to 10 minutes, so a refresh could show the previous version. Now, when the game loads (or you come back to its tab while no run is going), it checks for a newer build past every cache and quietly moves to it. It never interrupts a run. The first time you land on a new build, the title screen opens What's new.
- **The Ankh's flash:** when an Ankh brings you back, the original's giant ankh flashes over the screen (a white flash, then the ankh, fading out by 1.5 seconds). Before, only a small Ankh text showed.
- **Minimap:** the top right now shows a live minimap of the level around you (what you've seen, loot, monsters in sight, you), 25 tiles across on a phone and 31 on an iPad; tap it for the whole map. It replaces the map button, and the inspect and menu buttons sit under it (beside it on a phone held sideways). The original had a minimap panel too (CqMiniMapPanel, a window of the level around you); ours is drawn our own way.
- **How to play has topics:** The basics (the old page, with the dots and ? explained) and a new Stealth and awareness page: how monsters notice you and with what chances, what the dots and ? mean, how alertness wears off, packs and alarms, sneak attacks and invisibility. In a game it also gives your own stealth's chances. Back from How to play in a game returns to the menu.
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
