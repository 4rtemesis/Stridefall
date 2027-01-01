# Familiar expeditions and Legacy (version 31)

Legacy milestones use banked Echoes without spending them. Later rewards are TBD.

| Legacy | Echoes | Unlock |
|---|---:|---|
| 0 | 0 | Warrior, four armor slots |
| 1 | 100 | Wizard |
| 2 | 1,000 | Rogue |
| 3 | 10,000 | Enchanting, rune matching and Stride Shards |
| 4 | 100,000 | First ring |
| 5 | 1,000,000 | Familiar Expeditions |
| 6 | 10,000,000 | Second ring |
| 7+ | See next milestone | TBD |

Earlier saves retain unlocked expedition and ring access. All proficiency, active jobs, unclaimed loot, and locked job outcomes survive rebirth. Combat levels and enhancements still reset.

## The expedition board

One offer per duration tier refreshes on its independent rolling cadence, online or offline. Accepting or recalling a trip does not reset the clock.

| Tier | Duration | Refresh |
|---|---|---|
| Short | 10 / 20 / 30 min | 5 min |
| Medium | 1 / 2 / 4 h | 30 min |
| Long | 8 / 12 / 24 h | 2 h |

Opening an offer reserves it through assignment; leaving the assignment or app releases it. There are at most three active expeditions, each with 1–3 purchased and currently available familiars. Completed, unclaimed expeditions do not occupy active slots. Difficulty is independent of duration; Hard becomes available at Dungeon 12 or proficiency rank 5. Requirements roll near 4, 7, and 11 respectively, subject to balance tuning.

Familiars leave the battlefield and do not attack or trigger familiar combat effects while travelling. Purchased weapons remain usable, and familiars can be upgraded. They return automatically at the precise end timestamp, even offline before reward claim. No attacks accumulate away.

## Attributes and outcome

| Familiar | Strength | Agility | Intellect | Perception | Endurance |
|---|---:|---:|---:|---:|---:|
| Rat | 1 | 5 | 1 | 4 | 1 |
| Wisp | 0 | 3 | 5 | 4 | 1 |
| Golem | 5 | 0 | 1 | 0 | 5 |
| Treant | 3 | 0 | 3 | 3 | 5 |
| Skeleton | 3 | 3 | 1 | 1 | 5 |
| Fae | 1 | 4 | 4 | 4 | 2 |
| Demon | 3 | 2 | 4 | 2 | 4 |
| Dragon | 5 | 2 | 2 | 2 | 4 |

Prose hints and the team's live attribute chart are visible before sending, but requirements and success odds are hidden. Dispatch snapshots attributes, odds and the outcome. The odds are revealed once committed; the requirements, result and report appear at completion. The chance is the product of each required attribute's capped ratio to its requirement, expressed as a whole percentage. Unrelated attributes are ignored.

The XP curve is 120 + 60r + 24r² at current rank r. Ranks grant +5% familiar damage each, and one attribute point through rank 30. Per-attribute cap: 10. No price discounts. Version 31 maps former Stealth allocations to Perception and Presence to Endurance; any points above the new cap become unspent. Legacy jobs retain their old requirements and results (no retrospectively invented dispatch snapshots).

## Rewards and actions

Base XP is 48 × duration multiplier × difficulty multiplier (1/2/3), rounded to the nearest integer. Split XP equally between participants. Success grants full XP and the listed reward; failure grants 25% base XP only; recall abandons the job and grants neither XP nor loot. The consumed offer cannot be reused.

| Duration | 10m | 20m | 30m | 1h | 2h | 4h | 8h | 12h | 24h |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Multiplier | 1 | 1.8 | 2.5 | 4.5 | 8 | 15 | 28 | 40 | 75 |
| Easy XP | 48 | 86 | 120 | 216 | 384 | 720 | 1344 | 1920 | 3600 |

Resources and buff reward formulas remain unchanged. Enchanting rewards require enchanting access. Shard exploration rewards require at least eight hours. Swift Passage spends one Stride Shard from the existing ledger to remove up to 30 minutes from a medium/long trip, with total reductions capped at half its original duration. No roll or reward changes.

Claims and shard spending are transactional. Buff rewards start on claim. Offline simulation accounts for familiar departure and return timestamps and buff expirations; no ability casts occur offline.

Tune `expeditionRules`, natural attributes, templates, and buffs in `src/dungeon/expeditions.ts`. Test gameplay and rewards against actual DPS sacrificed, rather than assuming a cost-free side system.
