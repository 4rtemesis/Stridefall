# Equipment, attributes and crafting · save version 19

**The first dungeon slowed down.** Three active seeds averaged 33.2 minutes to clear Dungeon 1, up from 27.9. The mobile run also started slower, then overtook the previous build by Dungeon 4. Keep an eye on first-guardian misses and how long players go without finding their first usable piece.

## Progression

Mean elapsed minutes from a fresh start, including replays. The active comparison used the same three seeds as [the previous balance report](ECHO-BALANCE.md), with a reset after D2 and each new deepest clear.

| First clear | Previous | Updated | Character level | Investable points |
|---|---:|---:|---:|---:|
| D1 | 27.9 | 33.2 | 11 | 2 |
| D2 | 120.4 | 130.2 | 19 | 10 |
| D3 | 237.2 | 257.4 | 24–25 | 15–16 |
| D5 | 457.8 | 526.3 | 32 | 23 |
| D10 | 714.8 | 791.5 | 46 | 37 |

The mobile simulation used three ten-minute sessions per day, 6,000 steps daily and expeditions. Its first clear took 355 minutes including time away, up from 239. It still banked 150 Echoes on day one. D5 moved from day 6.33 to 5.33 and D10 from day 18.67 to 15.33. At day 30 it reached D16 floor 7, up from D13 floor 4. Only one mobile seed was tested. The two simulators value gear differently. Active prioritizes Power, while mobile scores multiple attributes. Neither crafts. These observations cannot isolate the effects of loot luck, purchase policy and the new stats.

A character loses eight discretionary points from level 10 onward compared with the previous rules. A full Common loadout now supplies 15 points instead of seven. Four single-stat Rare pieces give 45 rounded points plus two from their matching bonus. A complete unvaried Epic set gives 37 in each of its two attributes and another five from its two-piece bonus. Gear works immediately. Only investment unlocks perks, first possible at levels 34 and 59.

## Loot and crafting

The equipment simulation sampled 300 seeded campaigns per policy. In D1 the mean was 7.21 equipment rolls won, including auto-salvaged duplicates, 4.48 successful guardians, 5.84 Common fragments and 32.76 scraps. The median player had six Common fragments and 32 scraps, enough for boots or a helmet.

The first floor retains the ordinary loot tutorial exception. With no drop modifiers the expected D1 equipment count falls from 11.62 to 7.12, and later dungeons from 11.8 to 7.3. Each guardian miss awards a random armor slot's salvage value and one fragment. Ordinary drops remain at 2% before existing modifiers. Bosses keep their scrap roll and always grant one item and one fragment. Rarities debut on elites at D1/3/6/10, then ordinary drops and crafting at D1/4/7/11.

### Completing a four-piece Epic set

Each run replays from D1 and advances the previous best by one dungeon. A clear of D10 or deeper counts once even on replay. A player reaching D13 this way has seen ten such clears. Results show medians with the 10th–90th percentile range.

| Policy | First complete set | Assassin complete | Median deepest goal when Assassin completes |
|---|---:|---:|---:|
| Drops only | 8 clears (5–11) | 24 clears (12–44) | D16 |
| Craft missing slots | 6 clears (4–9) | 10 clears (7–14) | D13 |

The crafting policy saves all scraps for Epic armor and rolls random unowned items in slots still missing an Assassin piece. It keeps other sets and uses no manual salvage. The median was 15 crafts by Assassin completion. All 300 crafting runs and 299 of 300 drops-only runs completed Assassin by the D22 goal. The 21-set pool and duplicate protection make holding undesired pieces valuable. Selling one puts it back in the crafting pool. Test whether inventory management becomes tedious before changing costs.

### Precision

The simulator invested in Precision up to 50, then Mastery. It wore the best raw Precision per slot and tried matching Epic Precision pairs. It checked at the end of each deepest clear using base enemy XP, without wisps, expedition buffs, enchantments or legacy upgrades.

| Milestone | Drops only | With crafting |
|---|---:|---:|
| Median crit chance D5 | 49% | 49% |
| D10 | 77% | 77% |
| D15 | 99% | 99% |
| D20 | 100% | 101% |
| First 100% during Keen Edge, median goal | D12 | D12 |
| First unbuffed 100%, median goal | D16 | D16 |

By the D22 goal 293/300 and 296/300 respectively reached 100% unbuffed. A pure Rare Precision loadout tops out at 98% with 50 invested. Mixing Assassin boots and helmet with matching Rare Precision legs and chest reaches 100% before variations. A temporary +5 can bring the threshold forward. Above 100%, each extra point upgrades one percent of hits to supercrits. A 125% rating yields 75% ordinary crits and 25% supercrits. Assassin scales both base tiers by 1.5 and the invested Precision perk adds 0.5× once to taps and autos.

## Risks and next checks

- D1 exceeds the 20–30 minute goal on average. Measure time to first equipment and the first level-10 allocation. Test a starter reward separately if the opening feels empty.
- Mastery still leads the isolated ability-heavy D5 floor 3 benchmark. With 50 invested, Mastery took 28.5 seconds, Power 103 and Precision 132.4. This level-59 fixed-loadout test isolates scaling and does not represent normal D5 arrival. Compare sustained rotations on real builds before changing abilities.
- No unrelated economy, XP, enemy health, ability or Echo changes were applied.

## Save handling and reproduction

Version 19 initializes fragments to zero, preserves ownership, ranks, variations and enchantments, and reads updated stats from the original IDs. Over-budget allocations are cleared once, making the valid level-based allowance immediately available for free. Valid builds remain intact. Rebirth keeps fragments and clears manual investment.

Run these commands with Node from the repository root. Repeat the campaign command for seeds 88 and 123. The equipment script runs both policies through D22 and reports counts and percentiles. Its dungeon numbers are goals in the repeat-run schedule, not calendar time estimates.

```powershell
node scripts/simulate-campaign.mjs --seed=19763 --skills=rageSurge,enrage,bloodFrenzy,rupture,keenEdge --attributes=abilityPower,damage,haste --wisps=1 --runs=2,3,4,5,6,7,8,9,10 --hours=24
node scripts/simulate-legacy.mjs --trips=1 --goal=20 --days=30 --milestones=2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19
node scripts/simulate-equipment.mjs
node scripts/simulate-attributes.mjs
node scripts/simulate-attributes.mjs --specialize
```
