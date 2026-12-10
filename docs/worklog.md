# Work log

What has been built and changed in OpenCQ2, oldest first. The commit history has the detail; this is the readable version. The goal throughout: play Cardinal Quest 2 on an iPhone, with the original's mechanics matched exactly, reading the art, data and sounds from your own copy of the game's SWF.

## 8 December 2026: a playable game

- **Engine.** SWF asset loader, the original's data tables, map generation, combat, monster AI, spells, items, talents and a touch interface built for phones.
- **Sound.** Music and sound effects straight from the SWF.
- **Look and feel.** Smooth movement and attack lunges, long press to inspect, a level map, title cards, single file build, in page dialogs.
- **Controls.** Arrow pad with hold to walk, a short cooldown with one queued tap, tapping a far enemy walks only up to it, tapping far ground walks there only if turned on in the menu, no iOS zoom or text magnifier.
- **Classes.** Perks with traits and starting kits; the dog travels only with the Ranger and eats health orbs.
- **Loot ported from the original.** Item levels per level, enchantment prefixes and plus points, legendary chests and their odds, monsters that carry loot, health orbs, merchant stock and prices, sell value, potion stacks.
- **Combat ported from the original.** Unaware monsters can't attack, the health floor on Easy and Normal, damage from all gear, unarmed and dog scaling, sneak dazes, flurry, poison, bleed and polymorph strikes, dodge reflex, thorns, life leech, wrathsong, pain and enrage charging, sleep shortened by hits, bush cover, spell charging rules.
- **Monster AI ported.** Awareness, perception, pack alerts, wandering, keeping range, spell choice, the original's A* pathing with random tie breaks, awareness icons.
- **Spells, potions and timed effects** ported, with their animations, projectiles, startles and dodges.
- **Saving.** The whole game saves after every action and continues mid level.
- **Towns.** Walled houses with interiors, doors, furniture and farm plots.
- **Sight.** The original's field of view and tile shading; the player's sight radius matched exactly.
- **Shop and merchant.** The original CqMerchant: what you wear and what a swap changes, buy rules, auto selling refused, duplicate and worse gear.
- **Spyglass, windrunners, talent inspector**, the active effects list, fading notifications, hurt and level end flashes, death spin and hit droplets.

## 9 December 2026: the original's levels, bosses and modes

- **Level generator rewritten** as a port of the original's: rolling particle terrain, entrances and exits, clearings, carts, buildings, edge clean up, prop sets, BSP rooms with furniture and doors, mazes, and every level script. Acts 1, 2 and 3 now play on the original's own scripts, including the Labyrinth with its lieutenants, keys and locked doors.
- **Effects.** Damage numbers, chest sparkle, sprite bursts, glows, pickup floats; spell cards show their full recharge time.
- **Perks and traits.** Item prefixes, standard enchantments, extra gold, perk spells, Ghost Run, Transmute, Noncombatant, Sense Legendaries, Landlord; the Pistol reloads by resting; the Alchemist's combine screen.
- **Flight and pits.** Fliers cross open air; recoil, uppercuts and throws can drop anyone to their death.
- **Bosses as the original's.** Asterion, Xiatol the dragon (swipes, sidesteps, Inhale and Fire Breath, burning ground) and Shiurath with its eyes and tentacles; camera pans, boss music and the boss health bar.
- **The Tower.** Endless floors with bosses, keys, tiers, loot and merchant rules.
- **Score and high scores.** The original's formula, a HUD counter, breakdowns on death and victory, a list per act and for the Tower.
- **Continues and the Ankh.** Respawn at the level start, as the original.
- **Drawing.** Lighting blended like the original's tilemap with grey fog over remembered ground; tiles composited with the original's depth images; characters depth tested so tall scenery hides whoever stands behind it.
- **Meta progression.** Achievements, ranks, morale, unlocks, continue costs, the squire chest, plus Unlock everything and Relock everything. Continues are free for now.
- **Your requests.** showBuff floats as the original, keeping the Carapace! and "+N stat" floats; the found item dialog always shows; an inspect lens on the Hero tab; Consecrate; footsteps (and the bush rustle) at a quarter volume.
- **First audits.** Frozen time, spyglass stealth, mobile vision values, dispel scoring, Elemental Pact, sleep, boss enslaving, the Enslave charge rule, ally heading, teleport rules, the route failsafe, Area Cleared, Skip Turn; a screen by screen pass so each of the original's screens has an equal or better one here; a final rendering and sound audit (blood drops, champion outlines, health bars, status marks, Sense Danger, dragon facing and glow, silent sound names, difficulty emblems, achievement lines).

## 10 December 2026: hunting the remaining differences

Found by comparing each system with the decompiled original, line by line.

- **Health orbs lasted about six times too long.** They now fade in about a dozen turns, with the original's blink. (This was the difference you had spotted.)
- **Easy starts with a free Ankh.**
- **Doors take half a turn to open,** and you stay where you are.
- **Wall sliding:** walking into a wall slides you toward the nearest opening.
- **Dazed stumbling:** a dazed hero goes a random way 67% of the time.
- **Only monsters that have noticed you open doors,** and none in the Labyrinth.
- **Monster pathing costs:** open doors cost like floor, burning ground is avoided, the hunted actor's own tile counts as one step.
- **Deep Tower floors** let packs start a little nearer.
- **The mobile build's rules,** which the SWF carries behind Configuration.shouldUseMobileUI(): every monster one speed slower, and each level's sight stretched toward 65%. We follow the iOS rules.
- **The first level starts** on the entry tile nearest the top left, as the original.
- **No XP** for killing your own allies or mirror images; monsters killed by anything else still give XP.
- **Spell durations by difficulty** only for spells you find, buy or learn.
- **Traps and tentacles** start watching unless you are calmed.
- **Your timers run at the end of the wait** (with burning, charging and the end of turn checks), so a curse a monster lays on you starts wearing off before your next move.
- **Loot ages first** in each world tick.
- **The dog tick bug fixed:** in the original, with the dog along, the last monster in the level's list loses about half its turns. We found it, briefly matched it, then fixed it on purpose (see docs/todo.md).
- **Monster spell sight lines:** within the monster's sight, and blocked by bushes as well as walls.
- **Summons** appear on a tile you can see within a square around the caster, and may land on open doors and chests.
- **Where a monster's loot lands:** its own tile, else the nearest free tile, favouring straight neighbours, never under anyone. We keep loot off the stairs.
- **Civilians leave only coin;** the merchant's coin purse grows with the Tower's price scale; nothing falls over open air.
- **The spell pool** is rolled when a run starts and refilled only when it runs dry.
- **Music and sound effect volume sliders** in Options.
- **Drops fly.** Health orbs and monster loot now fly from the monster to where they land over 0.6 s (cubic ease out), and orbs settle a few pixels off centre, as the original. Loot pushed aside by a new drop slides over 0.4 s.
- **Actors fade in and out** of sight (about a quarter second) instead of popping, so you can watch a monster duck out of view.
- **Hits and blocks as the original:** a red tint that fades over about half a second, the defender recoiling a step's breadth, a block mark on the side the blow came from, and the walking bob. The attacker's lunge is ours and stays.
- **Notices never overlap:** hints, the banner and achievement or rank toasts stack in one column under the top bar; toasts queue one at a time, and of several ranks reached at once only the highest shows, carrying the others' morale. The level's name, a boss's name and Area Cleared sit below the column when it reaches them, and the level's name now waits until Area Cleared has gone, as the original clears that text before the next level begins.
- **Unseen tiles are black.** The original covers every tile you have never seen in solid black, an eighth of a tile past its edge, so light from a seen bush no longer shows the wall behind it. What the screen shows now matches the minimap: the wall appears on both once you step into the bush. The light layer also stops at the map's edge, as the original's does.
- **Smoke:** eight puffs each time something burns, fifteen as the dragon's fires go out, and seven (40% of the time) as a tile catches. That last one is an original bug we fixed (see docs/todo.md).

## 10 December 2026 (afternoon): new kinds of audit

Systems not yet compared line by line, and new kinds of problem.

- **Combat (CqActor.attackOther), line by line.** The hit, crit and damage spread tables and the damage formula matched. Fixed: a dodge sidesteps only a blow along a row or column; the dodge streak resets only when the dodge roll fails; "Dodged" is white; block sparks strike only the level's monsters; the knocked loose item checks sleep and blindness after the blow; Backstab! needs a sneak attack kill; the instakill guard leaves you at 1 hp as the original.
- **Kills (CqActor.doKill).** Judgement was missing: a marked monster's death now heals you by its mark and rerolls your health floor.
- **XP and leveling.** The curve, XP scaling and XP charged spells matched. Renewal now passes the gap through the normal XP gain, as the original, so the Tower's 0.4 scale and XP bonuses apply.
- **Item generation, prices, stock, potions and the bag.** Enchanting, plus points, weapon damage growth, the stat format sets, shop prices, discounts, merchant stock and gold, potion durations, orb pickup and difficulty values all matched. All 49 special effects of the original's applyEffect exist in ours.
- **Timers across runs.** Delayed death and victory screens, their stings, delayed music and projectile landings no longer fire after you have left the run or continued. A held direction is let go when the app is hidden or loses focus.
- **Layout on every screen size.** A new automatic check (tools/test_layout.py, outside the repo) opens every screen at 320x568, 375x667, 390x844, 430x932, landscape 844x390 and 768x1024 and reports buttons off screen, tappable buttons on top of one another, sideways scrolling, and HUD regions running into each other. It found notices drawn over panels, the log running into the top bar on short screens and into the level's name, and the belt too wide for 320 px. All fixed; the check now reports nothing.
- **A changelog.** CHANGELOG.md, also shown in the game under What's new.
- **Talent skills (CqCharacterTalent).** Learning a talent's new skill with full spell slots overwrote the first spell unasked. As the original, the new skill now lands at your feet fully charged and the found spell dialog asks which slot it takes (or leave it), then you are back on the talent screen. Talent skills are no longer locked (the original locks only the dog's spells); an upgrade keeps the old skill's charge and lock, and with the old skill no longer carried there is nothing to upgrade. The skill comes with a talent's first rank only. The test bot learned to resolve any pending prompt and to leave Combine alone, which had stalled every Alchemist run.
- **Chests under monsters.** A Spider was standing on a purple chest (chest_3, whose spider legs hid the overlap). The original places chests without checking for monsters and lets monsters walk over them; ours now avoids both (documented in docs/todo.md): chests skip occupied tiles, and monster pathing prices a chest like a closed door. Checked: 492 chests over 108 levels, none under a monster; a monster detours round a chest in the open and still crosses one blocking a corridor.
- **Two Pistols are original.** The Alchemist perk at4 gives a locked Pistol with the & prefix, which (in GameState's perk code) deliberately leaves the Pistol talent learnable, so a second, unlocked Pistol comes from the talent. completeTalentForSkill, which closes a talent whose skill a perk gives without &, never fires with the shipped data.
- **Upgrade talents need their old skill.** As the original's CqCharacterDialog (and our canLearnTalent already), an upgrade can't be taken without the skill it upgrades, so it never comes to nothing; perks that remove Berserk, Shadow Walk, Magic Armor or Craft close the matching upgrade. The inspector now says why in red, with the original's other reasons.
- **A spell you swap out drops empty** (CqFoundSpellDialog and CqMobileItemDialog.selectSlot set its statPoints to 0).
- **Spell damage on inspection** (CqInventoryProxy's spell popup): "X-Y damage" from the spell damage table at your current stats, Wrath of God's damage and self damage, Order Pet's dog damage, Poison Arrow's extra effects. Shown in the spell inspector and on found spells.
- **Items say what they do.** Consumable cards gained a plain words effect block built from the same numbers using the item applies (srcFromItem, the effect switch, effect_duration, energize); checked for all 42 consumables. Gear flags show their description. The original's popup would have shown each potion buff as a stat line, which we had been dropping.
- **Flying vision.** CqLevel.updateFieldOfViewAtRange treats any tile with flag 32768 as see-through while the hero flies. Our viewFlag only honoured that flag on props, not the tile's own flyable mark (bushes and other walkable ground, burning ground, town fences), so Glide never let you see over bushes or flames. Fixed in mapgen.js viewFlag.
- **Flight audit** (every use of CqStat.flight and the 32768 and 32 flags). Matching already: moving over open air, falling when flight ends there, recoil and Auto Charge sparing fliers while uppercuts and throws kill even fliers, teleport targeting over open air, Windrunner (no doubled speed and stealth when another flight is on), silent footsteps, the sight limit inside bushes, sight refreshed before you act, monsters never fly. Fixed: CqActor.updateTerrainBuff gives no terrain effect to a flier over a flyable tile, so flying over bushes drops their -2 defense and +2 stealth (and the effects panel entry), and the fire check now tests the tile too. Fixed: CqLevel.hideAll (the Teleport scroll's blink) only turns what's in sight into remembered ground; ours had wiped the whole map and the exploration count.
- **Perks and Shadow Walk.** CqCharacterDialog shows the two perks with popups: restored on the Hero tab, with an inspector that adds exact numbers (perkDetailLines, each checked against where the buff is used: the kill and level end morale in CqActor and GameState, CqBag gold, charge rates, onNewLevel rent). CqInventoryProxy's Shadow Walk overlay (UI_SHADOW_WALK_BLOCK, alpha 1 when canShadowWalk fails, ramping in from 60% charge) added as a greyed slot reading FIND COVER.
- **Thief stealth audit.** Compared CqMob.updateAwareness and getClosestEnemy (stealth rolls, the 9 tile mobile distance, invisibility counting awareness down), CqActor.attackOther (sneak attacks, light weapons, sneak_damage, sneak_daze, bumping into and out of invisibility, the fresh invisibility guard, the end of attack alerts and forced drops), every attackOther caller with the can't miss flag, breakInvisible and its callers (area casts, targeted casts except Riposte, Wrath of God, Intimidate, Dispel), assessThreat, Job Satisfaction and isHiddenFromEnemies, Ghost Run (half the enemies, no kill XP, chest XP, the alarm), Shadow Mastery's charge rate, shadowwalk_duration, Flash Bomb, Flurry, the Cloak of Shadows, Scavenger steal, CqMerchant awareness, stealth enchant tables and WeaponClass. Live checks: Shadow Walk 48 ticks on Normal (96 with Bosh), awareness 7>2>1>0 while invisible, attacking breaks it, Flash Bomb blinds within 2.7 tiles for 42 ticks and spares you. Fixed: bleed and poison strikes play SpellCast; the Cloak of Shadows timer has its icon. Documented: packless monsters sharing pack ID -1.
- **Numbers everywhere, and the packless alarm.** spellEffectLines covers every Effect in txt_spells with what applyEffect does (heal amounts, stun and daze spans, summon times, craft lists, Riposte by weapon class at speed 10, Teleport Away range) and the buffs with their length and target; found spells use it too. Weapon class lines from CqActor.attackOther's multipliers (verified: heavyWeapon adds 0.5 to a critical's 0.5). gearFlagNumbers: Dark Rosary (vampiric, 17% a turn), Cloak of Shadows (40 to 60 ticks), Shock Staff sparks, Wrathsong. cascadeAlarm: tested on a chain 5 tiles apart, 68%, 48%, 36% down the links on Hard and 0% on Normal. Riposte and Sweep rolls moved from Math.random to R.

