# Stridefall progression and equipment update

## Damage affinities and dungeon-gated recruitment (save version 26)

Dungeon 8 arrived on day **6.35** with three daily sessions, close to the seven-day target. A player checking in once daily reached Dungeon 4 in the same week. Dungeon HP still doubles each floor and grows by 1,024× per dungeon. Offline combat uses full passive damage, the current target's affinities and the player's equipped weapon.

| Dungeon and recruit | Target arrival | Continuous active | Three sessions/day | One session/day | Recruit Essence | Level 1 neutral DPS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 Forest Path · Rat | Start | Start | Start | Start | 50 | 1 |
| 2 Forgotten Shrine · Wisp | 30 min | 17 min | 55 min | 7.0 h | 40K | 100 |
| 3 Abandoned Mines · Golem | 3 h | 1.39 h | 24.6 h | 3.06 d | 40M | 60K |
| 4 The Deepwood · Treant | 12 h | 3.70 h | 2.00 d | 6.06 d | 40B | 26M |
| 5 Forgotten Graveyard · Skeleton | 24 h | 22.5 h | 3.05 d | — | 40T | 12B |
| 6 Arcane Sanctum · Fae | 2 d | 2.72 d | 4.40 d | — | 4 × 10¹⁶ | 5T |
| 7 Hollow Keep · Demon | 4 d | 4.90 d | 5.36 d | — | 4 × 10¹⁹ | 2 × 10¹⁵ |
| 8 Ember Rift · Dragon | 7 d | — | 6.35 d | — | 4 × 10²² | 10¹⁸ |

Times are first arrivals, including offline boss clears. A dash means the run ended after seven days before reaching that dungeon. DPS is damage per second for a single unenhanced level on a neutral target, before gear, Echoes or proficiency.

**Warrior abilities.** The existing bleed finisher is Blood Frenzy. Exploit keeps its critical-hit trigger and now deals Sharp damage. Rupture’s initial Sharp hit still lands on a Skeleton, but creates no bleed for Blood Frenzy to consume. Terminate inherits the equipped Blade type. Ultimate damage bypasses type affinities.

**Income and purchasing.** Active clears of Dungeons 1–6 averaged approximately 28.6K, 7.51M, 3.70B, 465B, 209T and 1.75 × 10¹⁷ Essence per minute respectively. The Wisp costs 8.2% of the first dungeon's gross 488,071 Essence. Spending before arrival affects cash on hand. Active play bought Rat at 20 seconds, Treant 12.4 minutes after entering Deepwood, and each other recruit through Demon within five seconds of arrival. Both intermittent schedules recruited Rat at 70 seconds.

**Familiar investment.** All tiers retain the existing level growth, enhancement prices relative to cumulative training cost, and milestone multipliers. Each Blade requires level 100. Its per-level additive damage was chosen so 100 levels contribute approximately half the base damage of a weapon infusion at the Blade's purchase price. All purchased Blades contribute before damage scaling, and the first purchase equips that Blade. A different purchased Blade can be equipped for free.

**Bottlenecks.** Time between shopping sessions matters most for offline-heavy players. They can enter the next dungeon while away but must return to recruit or reinvest. The three-session player had enough Essence for Dragon on day 6.33 yet reached the end of the week without buying it under the infusion-first policy. Six ten-minute sessions daily with later rebirths reached Dungeon 8 on day 3.72. In the continuous run, a single Fae increased estimated sustained DPS by 207% at recruitment. The active shopper owned Swarm Blade by the Dungeon 4 clear and still had only that Blade at the Dungeon 6 clear. The 100-level requirement therefore limited opportunities to test weapon switching under this purchase policy. Both Fae's immediate impact and the delay before a second Blade merit hands-on review.

**Reproduction.** Continuous active play uses `scripts/simulate-campaign.mjs --runs=7 --mode=active --walk=250 --metrics=1 --hours=168`, seed 19763, two taps per second, no wisps, five-second shopping, target-aware purchase scoring and no rebirth. Intermittent runs use `scripts/simulate-legacy.mjs --days=7 --milestones=1,2,3,4,5,6,7`, seed 88, infusion-first shopping and rebirth at the first eligible check after each milestone. Three sessions use ten minutes each, 6,000 steps/day and `--trips=1`. One session uses `--sessions=1 --minutes=5 --walk=3000`. The six-session sensitivity run uses `--sessions=6 --minutes=10 --walk=6000 --milestones=3,5,7`. These are individual seeded runs with different purchase and rebirth policies.

## Historical familiar tier price update

The previous eight unlock prices were 110, 4,000, 165,000, 5.5 million, 165 million, 5.5 billion, 330 billion and 22 trillion Essence. Each base price rose by 10%, with Wisp rounded to 4,000 (+14.3%). Training, enhancements and Blades use the revised base for future purchases. The campaign timings below predate this price update.

## Warrior and familiar playtest

Manual Warrior hits generate 1 rage. Auto hits generate 1 plus 1 per Spirit point. Haste increases auto frequency. Mastery adds 10% ability potency and 5 maximum rage per point. Regular rage costs and cooldowns are fixed. Offline combat produces full passive damage and casts no abilities.

For all eight familiars, multiply cumulative training cost through the required level by (level + 45)/(level + 20), then apply the existing shop rounding. The cumulative cost includes the unlock and excludes earlier enhancements. Purchased milestones multiply damage by 3 at levels 100 and 250, by 4 at 500 and 1,000, and by 2 elsewhere. These values also apply when loading saved purchases.

### Campaign results

Cumulative minutes to clear each dungeon, before → after. Fresh campaigns use seed 19763, a five-second shop interval, no steps or wisps, and two taps per second for active builds. The passive run uses online idle mode with familiar-priority shopping. Weapon uses weapon-priority shopping. Ability uses mixed shopping, prioritizes Mastery before Spirit and Haste, and prioritizes Terminate, Rage Surge, Rupture, Enrage and Crush.

| Build | Dungeon 1 | Dungeon 2 | Dungeon 3 | Infusion ranks at each clear |
| --- | ---: | ---: | ---: | --- |
| Passive | 36.33 → 33.89 | 231.53 → 177.30 | 961.87 → 629.32 | 0 / 1 / 2 |
| Weapon | 40.88 → 33.21 | 210.80 → 182.35 | 1,101.84 → 732.46 | 7 / 13 / 19 |
| Ability | 31.74 → 24.53 | 282.97 → 170.37 | 1,652.50 → 604.95 | 5 / 12 / 18 |

All three runs had 0, 150 and 476 claimable Echoes at the respective clears. Familiar purchase times below are elapsed minutes under the revised rules. Dragon remained unpurchased at Dungeon 3.

| Build | Rat | Wisp | Skeleton | Treant | Golem | Elemental | Demon |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Passive | 3.17 | 16.67 | 35.83 | 68.33 | 151.67 | 286.50 | 609.42 |
| Weapon | 3.25 | 24.17 | 71.33 | 147.92 | 244.75 | 384.67 | 713.92 |
| Ability | 1.25 | 8.58 | 28.42 | 49.92 | 143.67 | 258.25 | 573.00 |

The intermittent run used seed 88, three ten-minute sessions per day, 6,000 steps daily and no rebirth. Dungeon 1 cleared offline at minute 331. The first sessions observing clears 1, 2 and 3 were at minutes 480, 1,440 and 3,360, with infusion ranks 3, 12 and 19. Rebirth access appeared at minute 960 with 106 Echoes. The final session showed 507. Rat, Wisp, Skeleton, Treant, Golem and Elemental first appeared at minutes 2.83, 480, 487.83, 966.83, 1,920 and 2,880.

### Findings for review

- The passive shopper bought Rat enhancements 5 and 10 before unlocking Wisp. Wisp moved from minute 15.33 to 16.67 and its immediate DPS gain fell from about 140% to 16%. Older familiars competed with the next unlock early. None reached level 100 by Dungeon 3. With all prior upgrades, the four major milestones bring a familiar to 1.5, 2.25, 4.5 and 9 times its former same-level damage respectively. The campaign does not establish whether that gain justifies the price at endgame.
- In Dungeon 4 the ability build went from 27.5 to 34.4 successful casts per minute. Rage Surge ran at approximately two casts per minute both times. Terminate accounted for 0.024% of revised Dungeon 4 damage (previously 0.0074%). The simulation supports more frequent casting without Terminate dominating damage. Whether that cadence feels better requires hands-on play.
- Prioritizing Keen Edge in the fifth slot and dropping Rage Surge from the explicit priority list moved the revised Dungeon 4 clear from 2,523 to 2,749 cumulative minutes. The simulator fills spare slots as skills unlock, so this compares rotations and includes some early Rage Surge casts in both. The comparison uses one seed and does not isolate the independent effect of Spirit, Mastery or shop changes.

## Save version 25 · Enchanting

Legacy 4 unlocks enchantment purchases, rune matching, and transmutation. Existing equipped enchantments that remain in the catalog keep their ranks and work below the new unlock. Obsolete recipes refund their original investment in each color. Disenchanting a retained recipe refunds half the actual investment per color, including purchases under the prior prices. Harmony supplies one point per rank to each of the six equipment attributes. It is the benchmark for specialized enchantments.

## Save version 24

Encounter HP uses the Version 21 template (10, 11, 12, 13, 15, 18, 23, 31, 44, 200), with a base of 400 for the final boss. Each floor doubles HP and each dungeon multiplies it by 1,024. Online and offline combat share these encounters. Version 23 saves migrate remaining HP as a fraction of the previous maximum, rounded to the nearest hit point. Defeated enemies stay defeated.

The first two dungeons contain 500,272,775 base Essence. Earning that amount awards 150 pending Echoes. The reward uses a sixth root and rounds down. Rebirth first opens at 43,919,695 earned Essence. Migration recalculates potential from total run earnings and preserves the bank, unlocked access, and purchased infusion ranks. Each banked Echo still adds 1% global damage.

The first ten infusion prices are 200, 1,000, 5,000, 13,750, 37,810, 103,980, 285,960, 786,380, 2,160,000 and 5,950,000 Essence. Starting with purchase three, the unrounded price is 5,000 × (11/4)^(purchase − 3). Round once to shop precision. Each purchase doubles base weapon damage. The Fury wisp grants 50× manual tap damage for 15 seconds.

### Matched campaign runs

Each run starts fresh and proceeds through Dungeon 3 before rebirth. Times are cumulative minutes from the start. Continuous play uses seed 19763, mixed shopping every five seconds, and zero step income. Active play uses two taps per second and catches wisps. Passive play uses the online idle loop with no taps or wisps. Intermittent play uses seed 88, three ten-minute sessions daily, 6,000 steps per day, and full offline production. Its times are first session observations, rounded to the nearest minute. The offline callback recorded its first Dungeon 1 clear at 354 minutes.

| Mode | Version 23 clear times, D1 / D2 / D3 | Version 24 clear times, D1 / D2 / D3 | Infusions purchased by each clear | Bankable Echoes by each clear |
|---|---:|---:|---:|---:|
| Active | 16.84 / 70.53 / 331.33 | 18.95 / 118.73 / 678.68 | 6 / 12 / 20 | 0 / 153 / 488 |
| Passive | 35.23 / 171.50 / 704.72 | 36.62 / 242.96 / 1,314.62 | 2 / 6 / 10 | 0 / 150 / 476 |
| Intermittent | ~480 / 960 / 2,400 | ~480 / 1,440 / 3,840 | 3 / 13 / 20 | 0 / 150 / 476 |

The active run earned bonus Essence from wisps. First rebirth access arrived at 53.95 minutes active, 109.75 minutes passive and 960.17 minutes intermittent. The daily session schedule can delay observations and purchases by hours.

| First familiar purchase, elapsed minutes | Active | Passive | Intermittent |
|---|---:|---:|---:|
| Rat | 1.33 | 3.17 | 3.67 |
| Wisp | 5.25 | 15.33 | 480 |
| Skeleton | 15.08 | 33.08 | 486.17 |
| Treant | 33.92 | 72.08 | 1,440 |
| Golem | 93.83 | 207.75 | 1,920 |
| Elemental | 222.75 | 447.33 | 3,360 |
| Demon | 673.08 | 1,278.33 | — |

Dragon was unpurchased in all three runs. A dash indicates a familiar still unpurchased at the Dungeon 3 clear.

### Balance concern for review

The early Dungeon 1 clears shifted by roughly one to two minutes in continuous play. By Dungeon 3, cumulative active time more than doubled and passive time rose from 11.75 to 21.91 hours. These single-seed, first-run measurements establish the direction of the change. Rebirth strategies and later dungeons remain unmeasured under Version 24.

~~~sh
node scripts/simulate-campaign.mjs --mode=active --wisps=1 --runs=3 --metrics=1
node scripts/simulate-campaign.mjs --mode=idle --runs=3 --metrics=1
node scripts/simulate-legacy.mjs --goal=3 --days=30 --rebirth=never
~~~

## Historical results for save version 23

The figures below come from seeded simulations. They describe specific purchasing and rebirth strategies. The older reports and CSVs predate these changes.

### Balance changes

| Rule | Version 21 | Version 23 |
|---|---|---|
| Precision | 1 percentage point | 1 percentage point |
| Mastery | 10% potency | 5% potency and 5 maximum Warrior rage |
| Floor and dungeon HP growth | 2× and 1,024× | 1.8× and 357×, rounded once per encounter |
| Infusion | 200, 1,500, 18,500 then staged growth | 1,000 × 2.65ⁿ − 800, rounded to shop precision |
| Familiar level cost growth | 15% | 15% through 50, then 10% |
| Blade unlock | 50 | 100 |
| Echo reward | Sixth root | Fifth root, 150 for 74,270,274 run Essence |
| Packcaller | 2% per hit | 0.5% per hit |

Terminate spends all rage and gains from the expanded pool. It skips the per-point potency multiplier and Archon. Archon doubles fixed costs and triples effectiveness. Warrior Spirit keeps its original 0.5 rage per auto. The provisional Wizard model spends 5 mana on a triple-strength tap, falls back to half strength, and restores 10 plus Spirit every two seconds.

Each armor slot now has 6 Common, 21 Uncommon, 22 Rare and 22 Epic variants. Dual-stat budgets use the slot's base points times 1.8, 3.06 or 4.896. Single-stat pieces use 80%, 80% or 90% of that amount. Rare and Epic all-round pieces use 120%. Round the final budget to the nearest point and split it as evenly as possible. Rare pairs grant two points in a related attribute. Epic pairs grant five and retain their original four-piece effects.

At weapon rank 10 with no allocated points, four Epic Power pieces give 7,782 damage on a normal tap at 1% crit. Four Assassin pieces give 4,915 at 42% crit with a 15× critical multiplier. Four all-round pieces give 2,560 at 16% crit plus bonuses to the other attributes. These are manual-hit comparisons only.

Standard enhancements double familiar damage. The cost relative to cumulative level investment falls from 537% at level 5 to 90.3% at 50 and 47.2% at 100, before shop rounding. The comparable weapon doubling costs 200, 1,850 and 6,220 for the first three purchases.

### Simulation results before the Precision change

These timings used 0.5 percentage points of critical chance per Precision point.

With the campaign simulator's default seed 19763 and a five-second shopping interval, Dungeon 1 took 20.23 minutes at two taps per second and 35.23 minutes in idle mode. Both use the online combat loop. Familiars contributed 76% and 99% of damage respectively. The first Rat enhancement was bought at 8.75 and 20.42 minutes. The longest floors were floor 10 at 250 seconds and floor 1 at 327 seconds.

The intermittent simulator used seed 88, three daily sessions, 6,000 steps per day and full passive damage between sessions. These are the first session observations of each clear. Offline clears can occur earlier.

| Schedule | Dungeon 1 | Dungeon 5 | Dungeon 10 | Dungeon 20 |
|---|---:|---:|---:|---:|
| One minute per session, patient rebirths | 0.67 days | 8 days | 25 days | 376.33 days |
| Ten minutes per session, no rebirth, prioritize Dragon | 0.33 days | 6.67 days | Run ended at Dungeon 6 | — |

The short-session run first qualified for rebirth at 117 Echoes and banked 479 at day 2.33. Dragon was affordable at day 6.33 and purchased at day 8 after multiple rebirths. The uninterrupted first run bought Rat at 90 seconds, Wisp at 8 hours, Skeleton at 16 hours, Treant at one day, Golem at 1.33 days, Elemental at 2.33 days, Demon at 3.33 days and Dragon at 4.33 days. It took another 19 days to go from clearing Dungeon 5 to clearing Dungeon 6.

The short-session run took about 110 days between its first clears of Dungeons 19 and 20. The late curve needs further testing before treating Dungeon 100 as attainable in several years. Verify across more seeds, equipment strategies and session lengths before changing the global HP multiplier.

~~~sh
node scripts/simulate-campaign.mjs --runs=1 --mode=active --hours=2
node scripts/simulate-campaign.mjs --runs=1 --mode=idle --hours=2
node scripts/simulate-legacy.mjs --goal=6 --days=30 --rebirth=never --dragonFirst=1
node scripts/simulate-legacy.mjs --goal=20 --days=500 --minutes=1 --rebirth=patient
~~~

### Saves and offline combat

Removing the old allocation restores available points up to the six-stat investment ceiling. Old capacity enchantments become Mastery. Retired equipment remains in inventory and formerly equipped retired pieces are locked. Original Rare pair IDs remain valid. Version 22 set-name IDs migrate back to pair IDs unless both already exist, in which case both items remain available. Existing blade purchases and enhancement records survive. Current enemy HP is rescaled proportionally. Banked Echoes stay intact and pending Echoes use the new curve.

Offline progression carries remaining time into the next dungeon. Batching stops before a kill, a timed modifier expiry or a ring threshold. This avoids storing predicted random loot and spending stale damage after a build change. Stateful sets can still require individual attacks. A persistent prediction cache was deferred pending device profiling.

## Historical playtest before the Warrior overhaul

## Run progression

One autocast slot unlocks every ten character levels, up to five at level 50. Rebirth clears autocast assignments. Terminate spends all rage below 20% enemy health and has a ten-second base cooldown. Offline auto-attacks and familiar hits deal 10% of their normal damage, carrying fractional HP between hits and saves. Offline combat discards pending bleed and rage-surge ticks and spends no ability rage or walking charges.

The four starting armor identifiers are intact. Legacy 1 adds the first ring, Legacy 3 the second ring and Legacy 4 enchanting and disenchanting; Familiar Expeditions open at Legacy 1. See [Expeditions and Legacy](EXPEDITIONS.md) for the permanent talents, formulas and migration details. Both slots draw from one ring pool. The same unique ring cannot occupy both. Existing two- and four-piece armor bonuses still use the original armor slots. Invested attribute perks at 25 and 50 remain hidden until earned.

Damage now pays Essence immediately, capped at remaining enemy health before gear bonuses. Soul Harvest carries fractional bonus credit between hits. The HUD uses a turquoise siphon effect with one animation in flight and a tabular counter. Equipment inspection scrolls inside a height-limited card. The away summary leads with actual kills and cleared milestones, followed by XP, Essence, ultimate charges and loot. Offline progress still waits at the defeated final boss for the player to continue.

## Intermittent play

Run `node scripts/simulate-legacy.mjs --seed=88 --trips=1` to model three evenly spaced ten-minute sessions per day from a new save. The model uses two manual taps per second, active ability use, 6,000 steps a day, an 80% wisp catch rate, purchases every ten seconds and offline combat between sessions. It buys infusions first, limits individual familiar purchases, equips armor and takes each available Legacy level. It ignores set optimization, rings, crafting and enchanting.

With `--trips=1` it spends points in Beacon, Impact, Aftershock and Prospector in that order. It claims completed missions once per session and sends guaranteed solo or two-familiar teams in descending XP order. It leaves expedition attribute points unspent. Omit the flag to skip expeditions and talents.

The following results use the new familiar economy. Dragon priority adds `--dragonFirst=1`, which buys the first Dragon as soon as the shop balance covers it. The infusion-first strategy keeps the original per-batch limit of one twelfth of the next infusion price.

| Seed | Strategy | Legacy 2 | Legacy 4 | Dragon bought | Legacy 9 available |
|---|---|---|---|---|---|
| 88 | Dragon priority | D4 F8, day 2.00 | D11 F7, day 7.33 | Day 7.00 | D20 F10, day 28.01 |
| 123 | Dragon priority | D4 F9, day 2.00 | D11 F7, day 7.00 | Day 6.67 | D20 F10, day 27.67 |
| 88 | Infusions first | D4 F8, day 2.00 | D11 F6, day 7.33 | Day 9.33 | D20 F10, day 28.00 |
| 123 | Infusions first | D4 F9, day 2.00 | D11 F7, day 7.00 | Day 9.33 | D20 F10, day 28.67 |

See the [familiar economy report](FAMILIAR-ECONOMY.md) for first purchases, damage shares, guardian replays, and active play comparisons.

## Historical attribute comparison before the Dungeon 5 rebalance

Run `node scripts/simulate-attributes.mjs --specialize --weapon=27` and repeat with `--idle`. Each result averages 16 seeded clears of Dungeon 5, floor 3 at character level 54. The zero-tap run uses live autocasts. Both use Rage Surge, Terminate, Bleed, Focus and Keen Edge. The fixed, low-level familiars and immediate rage spending limit the value of Bond and Willpower in this comparison.

| Investment | Two taps per second | Zero taps |
|---|---:|---:|
| No points | 549.2 s | 1394.0 s |
| 50 Power | 82.8 s | 266.6 s |
| 50 Precision | 127.1 s | 453.0 s |
| 50 Haste | 184.1 s | 242.8 s |
| 50 Bond | 549.2 s | 1394.0 s |
| 50 Mastery | 123.4 s | 196.9 s |
| 50 Spirit | 190.2 s | 248.4 s |
| 50 Willpower | 549.2 s | 1394.0 s |

## Historical calibration

These are the original overhaul measurements, taken before the armor-slot redistribution and eighth-kill level-up. The baseline uses two taps per second, five-second shopping decisions, earned equipment, eligible abilities and zero steps. Times are per dungeon. A purchase strategy can save up for a preferred upgrade.

| Dungeon | Clear time | Normal / guardian / boss, average seconds | Run Essence earned | Run Essence spent | Infusions | Character level |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 12.9 min | 2.5 / 38.5 / 196 | 45,240 | 19,135 | 2 | 11 |
| 2 | 57.1 min | 10 / 138 / 1,283 | 17,668,771 | 4,750,614 | 6 | 19 |
| 3 | 2.0 h | 16 / 377 / 2,268 | 1.10B | 746M | 10 | 24 |
| 4 | 6.7 h | 51 / 1,760 / 3,816 | 44.0B | 16.6B | 12 | 29 |
| 5 | 20.8 h | 185 / 5,829 / 5,813 | 1.44T | 1.27T | 15 | 33 |
| 6 | 24.3 h | 146 / 5,010 / 29,414 | 43.0T | 42.8T | 22 | 38 |

Dungeon 1 reached level 10 on Floor 10 at 9 min 19 s. Its first three groups of three floors took 2.8, 3.1 and 3.2 minutes. The final boss took 3.3 minutes. Dungeon 2 took 9.3, 11.1 and 14.3 minutes for those groups, followed by a 21.4-minute boss. The longest Dungeon 5 floor was Floor 7 at about four hours. Guardian times are above the individual targets.

| Play or purchasing policy | Dungeon 1 | Dungeon 2 | Dungeon 3 |
|---|---:|---:|---:|
| Active, mixed | 12.9 min | 57.1 min | 118.6 min |
| Active, favor weapon | 14.0 min | 66.0 min | 94.3 min |
| Active, favor familiars | 12.6 min | 28.3 min | 48.3 min |
| Foreground idle, zero taps | 25.8 min | 73.3 min | — |
| Offline, return every 15 minutes | 150 min | 165 min | — |
| Active, 2,000 steps/hour, use ultimates on bosses | 12.9 min | 56.4 min | 117.1 min |

The familiar-focused build also cleared Dungeon 6 in 5.4 hours. The mixed build meets the overall first-run timing targets closely. Familiar specialization and guardian duration are the largest playtest uncertainties. Walking had little impact on the first three dungeons at the tested rate.

## Wisps

Each wisp has an eight-second catch window. After a catch or expiry, the next wisp appears after 150–210 seconds of active combat before Beacon.

| Wisp | Chance | Effect |
|---|---:|---|
| Essence | 35% | Five minutes of expected auto-attack and familiar damage against the current target, excluding temporary buffs. Counts toward Echoes. |
| Scrap | 25% | Rolls from twice the minimum to three times the maximum loose scrap drop at the highest unlocked rarity. |
| XP | 15% | 10% of the full XP requirement for the current level, rounded to the nearest whole XP. |
| Attributes | 12% | +5 to all seven attributes for five minutes. Each additional catch adds five minutes. |
| Fury | 8% | 4× manual tap and ultimate damage for 15 seconds. |
| Aether | 5% | 1–3 Aether, retained through rebirth. Spend 10 in Attributes to refund allocated points during the run. |

## Formulas and purchases

- Base tap damage is two to the power of infusion rank, multiplied by Power and applicable bonuses. Infusion prices start at 200, 1,500 and 18,500 Essence. Subsequent prices grow 2.2× through rank 8 and 2.45× thereafter.
- Dungeons 1–4 keep version 15 health. Dungeon 5 starts at 120 million HP, growing 3.56× per dungeon and 1.11× per floor. Waves add 0–8%. Guardians multiply HP by 36 and bosses by 200. Defense divides incoming damage by 1 through Dungeon 3, then by 3 + round(2.2 × (dungeon − 4)). From Dungeon 4, odd-floor guardians triple that divisor and even-floor guardians and bosses double it. Each point of damage dealt normally pays one Essence.
- XP retains the prior progressive curve. Above level 8, cumulative XP equals the level-8 threshold plus the rounded value of 220n + 12n² + 0.13n⁴, where n is the level minus eight. Each attribute accepts 50 invested points. Equipment and wisps add effective ranks. Invested points and temporary Enlightenment ranks unlock milestone perks.
- Each Power rank adds 10% of upgraded weapon damage. Precision starts at 1% and gains one percentage point per rank up to 100%. Base critical damage is 10×. Haste adds 10% of the base 0.5 attacks per second per rank. Bond adds 10% per rank to familiar damage. Mastery adds 10% per rank to ability hits, Bleed damage and the bonus effects of Focus, Rage Surge, Keen Edge and Guardbreak. Bleed has a three-second cooldown and Rage Surge has a 24-second cooldown. Spirit adds 0.5 rage per automatic hit to a base of 1. Manual taps generate 0.5 base rage. Willpower adds 10 maximum rage per rank to a base of 100.
- Crush unlocks at level 2 for 20 rage and deals 10× tap damage. Cleave unlocks at level 6 for 10 rage and deals 8× tap damage after a qualifying critical hit. A critical Cleave consumes its activation.
- Every familiar level increases swing frequency. Prices grow 15% per level with half-up rounding. Each ten-level damage enhancement costs the cumulative price of reaching that level. Multipliers are 2×, 6× at multiples of 50 and 10× at multiples of 100. Familiar attributes, set bonuses and Legacy damage continue to apply.

The level 50 enhancement also unlocks a blade that adds 0.15% weapon damage per current level of that familiar. A level 100 Rat with Swarm Blade and a level 50 Elemental with Flame Blade together grant +22.5%. All weapon-based damage benefits. Existing purchases count automatically, and rebirth resets the blades along with the familiars.

| Familiar | Shop unlock Essence | Base DPS | Base interval, seconds |
|---|---:|---:|---:|
| Rat | 100 | 1 | 2 |
| Wisp | 3,500 | 12 | 3 |
| Skeleton | 150,000 | 180 | 4 |
| Treant | 5,000,000 | 3,000 | 5 |
| Golem | 150,000,000 | 60,000 | 8 |
| Elemental | 5,000,000,000 | 1,200,000 | 4 |
| Demon | 300,000,000,000 | 50,000,000 | 6 |
| Dragon | 20,000,000,000,000 | 2,000,000,000 | 10 |

## Rebirth and Legacy

Completing Dungeon 2 permanently opens Rebirth. The old guardian and boss point awards have been replaced by floor(10 × cubeRoot(run Essence / total HP of Dungeons 1 and 2)). Spending Essence leaves that measure intact. Echoes bank only on Rebirth. Legacy thresholds are 0, 10, 100, 800, 3,000, 12,000, 36,000, 84,000 and 168,000. From level 9 they are 6,000 × (level − 2)².

With E banked Echoes, the damage multiplier is 1 + 3.5 × √min(100, E) × max(1, E / 100)^0.38. Current saves keep banked Echoes and projected rewards. Equipment, enchantments, scraps, colored dust, Stride Shards, active boards, permanent unlocks and lifetime statistics survive. Dungeon and character progress, rage, Essence, infusions, familiars and the entire ultimate wallet reset.

## Gear, scraps and runes

The eighth enemy on the first floor grants enough cumulative XP for character level 2. Every guardian and final boss drops one item. The first guardian gives common armor. From the second floor onward, ordinary enemies roll independently for gear (2%) and scraps (12%). Guardians and bosses award both. Ordinary duplicates auto-salvage in addition to any scrap roll. Duplicate elite drops stack as spare copies.

The current dungeon determines the only rarity that can drop. Rebirth preserves crafting access through the highest dungeon reached. Select the slot and rarity, then optionally target an Epic armor set. Crafting only offers unowned items. Rings cost and salvage the same as legs. Salvage all includes all copies of visible inventory items matching both filters. Equipped and starred items are protected. The confirmation shows the item count and scrap total.

| Dungeon | Rarity | Scrap roll | Craft boots / helmet / legs / chest | Salvage boots / helmet / legs / chest | Scrap wisp |
|---|---|---:|---|---|---:|
| 1–4 | Common | 1–2 | 20 / 30 / 40 / 50 | 2 / 3 / 4 / 5 | 2–6 |
| 5–9 | Uncommon | 4–5 | 60 / 90 / 120 / 150 | 6 / 8 / 10 / 12 | 8–15 |
| 10–19 | Rare | 9–12 | 160 / 240 / 320 / 400 | 15 / 20 / 25 / 30 | 18–36 |
| 20+ | Epic | 18–24 | 400 / 600 / 800 / 1,000 | 30 / 45 / 60 / 75 | 36–72 |

In 10,000 seeded trials per tier starting at zero scraps, salvaging every item took 7.4, 8.0, 8.8 and 10.0 floors on average to afford a chest. Each floor had nine ordinary enemies and one guardian, with rings unlocked, no equipped bonuses and no wisps. Epic floors averaged 43.6 loose scraps plus 62.1 from salvage.

Two Rare pieces with the same motif grant +2 to a single stat or +1 to both stats. Each motif activates once and distinct pairs stack. Each rarity has two unique rings with effects only. Gilded Thread grants 5% more Essence from damage. Lucky Find raises ordinary gear drops to 3%. First Light increases damage by 25% above 80% enemy HP. Crimson Echo increases damage by 25% per Bleed, capped at 75%.

In boots, helmet, legs and chest order, Common armor has 1/1/2/3 total attribute points. Uncommon, Rare and Epic multiply the slot budget by 1.8, 3.06 and 4.896. Crafted epic armor can vary its two-stat split by one point. Each attribute rounds to the nearest integer after variation and rank scaling. Salvaging a spare copy preserves the equipped item, rank and enchantment.

An independent walking ledger begins at the enchanting unlock. Elapsed time after the unlock earns one Stride Shard every four hours, including offline time. Each 2,000 steps adds a further shard. Both sources share fractional progress. One shard funds a 6×6 board with 15 successful adjacent swaps. Each 1,000 steps still funds one ultimate charge. Boards persist per move. The final move banks colored dust atomically. Overlapping matches count their unique cells once. Groups of 3/4/5/6 award 3/6/10/15 dust, and cascades add 50% with half-up rounding. Deadlocked boards reshuffle. In 100 seeded attempts selecting random valid moves, the average payout was 114.8 total dust, ranging from 62 to 238. Transmutation trades four of one color for one of another.

| Recipe | Dust cost | Effect per enchanted piece |
|---|---|---|
| Berserking | 20 Crimson | +12% manual attack damage |
| Arcane Fury | 10 Crimson, 15 Azure | +12% direct ability damage |
| Spirit Chorus | 10 Crimson, 15 Violet | +15% familiar damage |
| Longstride | 20 Verdant | +25% ultimate damage |
| Soul Harvest | 10 Violet, 15 Golden | +8% Essence |
| Titan Slayer | 25 Crimson, 15 Verdant | +12% final boss damage |

## Migration and verification

Version 16 adds expedition, talent and campaign migration as described in [Expeditions and Legacy](EXPEDITIONS.md). The version 15 migration reads the old gold balance, keeps armor IDs, preserves legacy stat enchantments and keeps retired accessories available for inspection and salvage. Existing generic dust splits evenly among the five colors with any remainder retained. The existing pre-v14 gear-rank refund feeds this migration. Legacy access is grandfathered for players who had already reached permanent unlocks. The active encounter keeps its fraction of remaining health. Run earnings use historical damage when available on a first run, or reconstruct spending from the old purchase schedule plus the balance when a previous Rebirth prevents an exact recovery.

The simulator emits one JSON record per dungeon, including individual kill and floor durations, the longest floor, earned and spent Essence, purchases, character level and Echoes. It calls the same combat, purchase, offline, equipment and Rebirth functions as the app. Seed 19763 was used above. A serialized save can supply a particular gear or enchantment loadout.

~~~sh
node scripts/simulate-campaign.mjs --seed=19763 --taps=2 --runs=3,8,13
node scripts/simulate-campaign.mjs --mode=idle --strategy=familiars --runs=6
node scripts/simulate-campaign.mjs --mode=offline --away=900 --walk=500 --runs=2
node scripts/simulate-campaign.mjs --save=campaign.json --walk=2000 --ultimate=never --runs=8
~~~

The earlier release passed Android release assembly and APK signature checks. The current balance changes have separate automated combat, save and equipment regression coverage.
