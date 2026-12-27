# Familiar expeditions and Legacy

## Progression

Rebirth unlocks permanently at 100 potential Echoes. Each banked Echo adds 1% damage. Legacy unlocks features at banked milestones without consuming Echoes. See the [balance report and full milestone table](ECHO-BALANCE.md).

| Legacy | Banked Echoes | Unlock |
|---|---:|---|
| 0 | 0 | Warrior and four armor slots |
| 1 | 1,000 | First ring and Familiar Expeditions |
| 2 | 10,000 | Additional talent point |
| 3 | 100,000 | Second ring |
| 4 | 1,000,000 | Enchanting, disenchanting, rune matching and Stride Shards |
| 5–10 | See balance report | One more talent point per level. Further gameplay features are planned. |

The inventory has one ring filter for both slots. The Enchant menu handles rune matching, recipes, applying enchantments and removing them. Disenchanting refunds half of each dust cost rounded down. Legacy stat enchantments have no dust refund. Replacing an enchantment directly forfeits the refund.

### Permanent talents

Open Rebirth to spend points. Available points equal the higher of current and protected Legacy levels minus ranks purchased. Moving from 2 to 3 with two points spent leaves one point. Reaching several levels together grants each point. Repeating a level grants none. Choices persist and there is no talent reset in this pass.

| Talent | Ranks | Effect per rank |
|---|---:|---|
| Impact | 3 | +20% ultimate damage |
| Aftershock | 1 | Requires Impact 3. Excess ultimate damage hits the next enemy once within this dungeon. |
| Prospector | 3 | +10% relative ordinary gear drop chance, so a 2% chance becomes 2.6% at rank 3 |
| Beacon | 2 | −5% wisp wait time from the new 150–210 second base |
| Rhythm | 2 | Requires Beacon 2 and enchanting. +10% time-based Stride Shard income from purchase onward. Walking still earns one per 2,000 steps. |

These branches cost 11 points in total. At Legacy 9 the player still has a choice of specializations. New progression stops at 10, so at least one rank remains unpurchased.

## Dispatch

The Board has five slots and twelve mission templates. The same title cannot appear twice on the board at once. Each offer lasts 60, 90, 120 or 180 minutes. Expired offers are replaced on refresh. A dispatched slot refills after 15 minutes. The first two slots offer Easy and Standard missions. Reaching Dungeon 12 or Proficiency 5 with any familiar adds a guaranteed Hard slot. Other slots draw from all eligible difficulties. Each relevant trait rolls independently within 4–6, 8–10 or 14–16 points respectively. Duration is independent of difficulty.

Choose one to three familiars unlocked in the current run. The preview compares team totals to each required trait and shows individual XP. For each requirement, divide the team's value by the requirement and cap the ratio at 1. Multiply the ratios, multiply by 100 and round down to a whole percentage. Meeting every requirement guarantees success. A team with 6 of 8 Strength and 5 of 10 Agility has a 37% chance. Surplus Stealth cannot improve it.

Dispatch saves the outcome and finish time. Trips reveals results when the timer ends. A familiar becomes available immediately at that point if unlocked in this run. Rewards remain until claimed. There is no energy, fee or daily limit. Being away has no effect on combat, purchases or enhancements.

### Natural traits

| Familiar | Strength | Agility | Intellect | Stealth | Presence |
|---|---:|---:|---:|---:|---:|
| Rat | 2 | 9 | 3 | 10 | 1 |
| Wisp | 1 | 7 | 9 | 6 | 2 |
| Skeleton | 7 | 5 | 4 | 6 | 3 |
| Treant | 8 | 1 | 6 | 2 | 8 |
| Golem | 10 | 2 | 5 | 1 | 7 |
| Elemental | 5 | 6 | 8 | 2 | 4 |
| Demon | 5 | 4 | 4 | 3 | 9 |
| Dragon | 8 | 4 | 5 | 1 | 7 |

Each starts with 25 points. Spend one point per rank through rank 10 in Roster, up to 10 per trait. The Rat can handle the hardest single Stealth requirement on a Standard mission from the start. Hard missions always take multiple familiars to guarantee success.

### Proficiency and rewards

The next rank costs 120 + 60r + 24r² XP at current rank r. Rank 20 requires 73,080 total XP. Each rank multiplies original familiar DPS by a cumulative factor of 1 + 0.05r and regular level prices by 1 − 0.01r. At rank 20 this doubles DPS and saves 20% on levels. Bulk and Max use the discount. Unlocks and enhancements stay full price. Fractional damage carries across attacks.

| Duration | 10 min | 30 min | 1 h | 2 h | 4 h | 8 h | 12 h | 24 h |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Multiplier | 1 | 2.5 | 4.5 | 8 | 15 | 28 | 40 | 75 |
| Easy XP | 48 | 120 | 216 | 384 | 720 | 1,344 | 1,920 | 3,600 |

Multiply duration multiplier by 1, 2 or 3 for Easy, Standard or Hard to get scale S. Base XP is 48 × S. Split XP equally among participants on claim. Success awards full XP and one listed extra. Failure pays 25% of base XP alone. A solo 10-minute Easy mission gives 288 XP per hour when repeated continuously, compared with 150 per hour for a full day.

| Extra | Calculation |
|---|---|
| Scraps | 3√S rounded to nearest |
| Colored rune dust | 2√S rounded up, one random color |
| Aether | √S / 4 rounded up |
| Essence | √S rounded up as a percentage of the next infusion price at claim, before Prosperity |
| Bonus Proficiency | +50% base XP before splitting |
| Stride Shard | One on the exploration mission lasting at least eight hours. Shorter versions give bonus XP. |
| Buff | One of the seven effects below |

### Buffs

Claiming starts the timer. Identical effects extend their timer. Different effects coexist. Tap the HUD timer to inspect the effect. Duration in minutes equals base minutes × (1 + 0.2 × difficulty index + √(trip minutes / 1,440)), rounded to nearest. Difficulty indices start at zero.

| Effect | Bonus | Base minutes |
|---|---|---:|
| Enlightenment | +5 all character attributes, including temporary perk eligibility | 5 |
| Wisdom | +50% character XP | 10 |
| Prosperity | +50% Essence | 10 |
| Fury | +100% manual tap damage | 5 |
| Companionship | +50% familiar DPS | 10 |
| Empowerment | +50% ability damage | 5 |
| Wanderer’s Strength | +50% ultimate damage | 5 |

Offline combat splits elapsed time at buff expirations, retains reduced damage and casts no abilities. Enlightenment can exceed allocation caps without spending points. Its contribution to perks ends with the buff.

## Saves and tuning

Version 18 recalculates Legacy and protects prior unlocks and talent budgets. Version 16 preserves equipment, banked progression and remaining enemy HP proportion. Existing second-ring access at Legacy 2 is retained. Existing players receive the talent budget for their banked level. The board initializes at Legacy 4. The campaign save holds offers, deadlines, teams, outcomes, ranks, allocations, timers and talent purchases. Claims remove the trip and credit rewards in one transaction, including the separate shard ledger.

Rebirth resets combat levels, enhancements and active buffs. It retains trips, unclaimed rewards, Proficiency, allocations and talents. Familiars must be purchased again for new dispatches. The Trips and Roster indicators flag rewards and spare points.

Tune expeditionRules, natural, templates and buffs in [expeditions.ts](src/dungeon/expeditions.ts). Talent ranks and prerequisites live in [talents.ts](src/dungeon/talents.ts). See [balance.ts](src/dungeon/balance.ts) for Echoes and defense, [definition.ts](src/dungeon/definition.ts) for encounter scaling and [wisps.ts](src/dungeon/wisps.ts) for spawn timing.

The timings in the original expedition playtest predate the Warrior HP overhaul. Optimizing teams, banking buffs for bosses or holding Essence rewards until infusion prices rise may shorten the climb. Proficiency XP scales faster than resource payouts, so repeat players may cap favorite familiars ahead of the rest. The timing estimates cover two seeds per strategy through Legacy 9. Dungeons 21–30 still need longer playtesting.
