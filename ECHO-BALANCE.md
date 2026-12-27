# Echo, Rebirth and Legacy balance · version 18

Version 24 restores the sixth-root formula and reference budget documented here. For current clear times and purchases, see the [Version 24 progression report](PROGRESSION-REPORT.md). The timings below describe Version 18.

**The first reset now lands in Dungeon 2.** Three active seeds reached 100 potential Echoes on floor 7 in 64–86 minutes. Clearing Dungeon 2 before banking gave 2.50–2.57× permanent damage. Waiting until the end of Dungeon 3 gave 5.77–5.79× but delayed the first reset to 178–318 minutes. No first reset in this comparison unlocked Legacy 1.

## Rules and verification

- Potential Echoes = floor(150 × (total run Essence earned / 500,272,775)^(1/6)).
- Permanent damage multiplier = 1 + banked Echoes × 0.01. Relative improvement = (100 + bank + potential) / (100 + bank). With 150 banked and 350 potential, the preview goes from 2.5× to 6×, a 2.4× improvement.
- The reference sums the actual encounters. Dungeon 1 contributes 488,071 and Dungeon 2 contributes 499,784,704. Base Essence equals damage inflicted, excluding overkill. Earnings include bonuses, wisps and expedition payouts. Purchases leave earnings intact.
- 43,919,695 earned Essence unlocks Rebirth permanently. A manual reset deposits the full reward and clears run earnings. Later resets may bank even a single positive reward. The existing empty-run safeguard prevents losing progress for zero Echoes.
- Damage uses integer basis points and rounds to whole hits. The configurable bonus enters at weapon damage and the independent familiar base. Packcaller inherits already scaled weapon damage. Bleeds store their damage on application. Abilities, ultimates, offline combat and Blood Frenzy receive no extra pass. Small hits can round up or down.
- HP, infusion prices, familiar balance, XP, abilities and individual talents remain unchanged.

## Campaign budget

[All 100 exact budgets, rewards and multipliers](ECHO-SCALING.csv) assume one continuous run from Dungeon 1 with no extra earnings and an empty bank. Import long columns as text. The tests check both sixth-power bounds at every dungeon. The 1,024× budget increase gives roughly 3.1748× potential each dungeon. Displayed multipliers below are rounded.

| Clear | Potential | Power after banking | Legacy |
|---:|---:|---:|---:|
| 1 | 47 | 1.47× if already unlocked | 0 |
| 2 | 150 | 2.5× | 0 |
| 3 | 476 | 5.76× | 0 |
| 4 | 1,511 | 16.11× | 1 |
| 5 | 4,800 | 49× | 1 |
| 6 | 15,239 | 153.39× | 2 |
| 7 | 48,380 | 484.8× | 2 |
| 8 | 153,600 | 1,537× | 3 |
| 9 | 487,649 | 4,877.49× | 3 |
| 10 | 1,548,191 | 15,482.91× | 4 |
| 15 | 499,353,273 | 4.99e6× | 5 |
| 20 | 161,061,299,200 | 1.61e9× | 6 |
| 30 | 1.676e16 | 1.676e14× | 8 |
| 50 | 1.813e26 | 1.813e24× | 10 |
| 75 | 6.330e38 | 6.330e36× | 10 |
| 100 | 2.210e51 | 2.210e49× | 10 |

## Milestones

Only banked Echoes qualify. They remain in the bank. The last column is the first full clear sufficient from zero in the baseline calculation. Repeated runs and extra earnings can move it earlier.

| Legacy | Bank required | Available or planned | Clear |
|---:|---:|---|---:|
| 0 | 0 | Warrior and four armor slots | Start |
| 1 | 1,000 | First ring and Familiar Expeditions | 4 |
| 2 | 10,000 | Wizard planned | 6 |
| 3 | 100,000 | Second ring | 8 |
| 4 | 1,000,000 | Enchanting, disenchanting and Stride Shards. Rogue planned | 10 |
| 5 | 100,000,000 | Stronghold Defence planned | 14 |
| 6 | 10¹⁰ | Trinket slot planned | 18 |
| 7 | 10¹² | Trials planned | 22 |
| 8 | 10¹⁴ | Necklace slot planned | 26 |
| 9 | 10¹⁷ | Ancestral Shrine planned | 32 |
| 10 | 10²⁰ | Hero Classes planned | 38 |

Every new level through 10 adds one point, including levels crossed together. Planned gameplay is unavailable. The 11 existing talent ranks still require choices. Echo power continues beyond level 10.

## Simulated play

Times below include replaying earlier dungeons. Unlock time means first observation at a simulation check, so a threshold crossed offline can appear at the next login. Legacy times are actual deposits. A dash means the strategy did not reach that level in the observation window.

| Profile | Unlock | First deposit | Legacy 1 | Legacy 2 | Legacy 3 | Legacy 4 |
|---|---:|---:|---:|---:|---:|---:|
| Active, clear D2 first | 68 min | 152 at 113 min | 5.59 h | 8.29 h | 10.20 h | 11.43 h |
| Active, immediately | 68 min | 100 at 68 min | 6.00 h | 9.36 h | 11.57 h | 12.65 h |
| Active, wait for D3 | 68 min | 479 at 296 min | 7.44 h | 10.23 h | 11.76 h | 13.21 h |
| Offline, hourly purchases | 8 h | 150 at 13 h | 2.29 d | 4.29 d | 10.13 d | 21.13 d |
| Mixed, six 30-minute sessions daily | 4.24 h | 151 at 8.07 h | 1.50 d | 2.68 d | 4.50 d | 7.17 d |
| Mobile, three 10-minute sessions daily | 1 d | 150 at 1 d | 4.33 d | 8 d | 12 d | 18.67 d |
| Mobile, immediately then every 100 | 1 d | 148 at 1 d | 3.67 d | 12 d | — | — |
| Mobile, wait for 476 then double power | 1 d | 477 at 2.33 d | 3.67 d | 7.33 d | 11.01 d | 17.67 d |
| Mobile, repeat D2 | 1 d | 150 at 1 d | 3.67 d | 12 d | — | — |

**First reset strategy.** The three active seeds (19763, 88, 123) took 759, 700 and 686 minutes to D10 when banking immediately, 686, 762 and 697 minutes after finishing D2, and 792, 790 and 706 minutes after waiting for D3. Each then banked at D3 if needed and every deeper clear. The first two strategies averaged about 715 minutes apiece. D3 averaged 763. A two-dungeon interval starting at D3 took 970 minutes to D11 on seed 19763, versus 721 for D2 then each new clear. Prefer the D2 window for active play. These few seeds cannot establish a universal optimum.

**Repeated farming.** By day 30 the frequent mobile policy had banked 55,195 over 485 resets. Repeating D2 banked 62,814 over 413. The final reset improved damage by 0.20% and 0.24% respectively. Both stayed at Legacy 2. The mobile player banking each deeper clear had 22,996,686 from 11 resets. Waiting for a doubling after D3 had 65,010,846 from 17. Both reached D13 floor 4. Farming helps with the first ring but falls behind quickly.

## Campaign pace and next experiments

[Per-reset log](ECHO-RUNS.csv) lists elapsed minutes, deposit, resulting bank, total multiplier and improvement over the preceding run. Final campaign deposits show what banking at the goal would give. All reset decisions belong to the simulator.

| Profile | D1 | D5 | D10 | D15 | D20 |
|---|---:|---:|---:|---:|---:|
| Active | 27.2 min | 7.25 h | 11.43 h | 15.72 h | 33.73 h |
| Mixed | 24.7 min | 2.01 d | 7.17 d | D12 on day 10 | — |
| Mobile | 3.98 h | 6.33 d | 18.67 d | 50 d | D18 floor 10 on day 100 |
| Offline | 4 h | 3.13 d | 21.13 d | 86.63 d | 266.13 d |

D1 uses the simulated kill time for intermittent play. Offline-only times include waiting for the next hourly shop. The mixed profile meets the early one-to-two-day D5 and one-to-two-week D10 targets. The shorter mobile schedule misses both and exceeds the one-to-two-month D20 target. Replaying from scratch, waiting for new sessions and buying upgrades less frequently all contribute.

1. **Keep the first reset window.** D1 is accessible and the D2 reset pays well. Check real first-session retention before changing these numbers.
2. **Test sustained damage after D10.** The active player's longest floor rose from 4.45 minutes at D10 to 61.23 minutes at D20. Hourly offline play spent 9.32 days on D20 floor 10 alone. First compare passive familiar enhancements after D10 with the current build, then test a smaller late infusion cost growth in isolation. Avoid increasing Echo power globally while the opening works.
3. **Check late progression before committing to a multi-year target.** At 2.45× infusion prices and 2× damage, 1,024× more spending buys about 213× weapon power. Combining that with roughly 3.175× Echo growth gives about 677× against 1,024× health. With other modifiers fixed this implies about 1.51× longer per dungeon. This is a pressure estimate that excludes gear, blades, attributes, abilities, new systems and additional resets. Arithmetic through D100 is verified. A three-to-five-year clear remains unproven.
4. **Plan later milestones.** A single baseline bank reaches Legacy 10 by D38. That leaves 62 dungeons with no new Legacy milestones, and levels 5–10 currently provide only points. Test later progression systems before extending the table.

## Reproduction

Campaign seed 19763 uses two taps per second, five-second shopping, manually cast skills, autocast, 80% wisp pickup and no walking for active play. Offline uses hourly check-ins without taps or abilities. Legacy simulations use seed 88, 6,000 steps daily, 80% wisp pickup, ten-second foreground shopping, passive offline combat, armor, talents and trips. The default schedule has three ten-minute sessions eight hours apart. Simulators use simplified purchase choices and do not optimize crafting, enchanting or rings. Strategy and gear choices differ between simulators.

```powershell
node scripts/echo-scaling.mjs
$goals = (2..20) -join ','
node scripts/simulate-campaign.mjs --runs=$goals --skills=rageSurge,enrage,bloodFrenzy,rupture,keenEdge --attributes=abilityPower,damage,haste --wisps=1 --hours=72
node scripts/simulate-campaign.mjs --runs=$goals --mode=offline --away=3600 --hours=100000
$milestones = (2..19) -join ','
node scripts/simulate-legacy.mjs --milestones=$milestones --trips=1 --goal=20 --days=100
node scripts/simulate-legacy.mjs --milestones=$milestones --trips=1 --goal=20 --days=10 --sessions=6 --minutes=30
node scripts/simulate-legacy.mjs --trips=1 --goal=20 --days=30 --rebirth=patient
```

For the mobile alternatives replace `patient` with `often` or `farm`. Active comparisons end at D10, with `--first=unlock` for an immediate reset or goals starting at 3 for the patient variant. Repeat with `--seed=88` and `--seed=123`. The longer interval used `--runs=3,5,7,9,11`. The first offline unlock was measured separately with the same hourly policy through D2.

## Migration

Version 18 preserves banked Echoes, inventory, permanent purchases, expeditions, resources, run earnings, prior Rebirth access and allocated ranks. It recomputes pending Echoes and visible Legacy once. Earlier saves without run earnings retain the existing estimate from lifetime damage or balance plus historical spending. Historical slot access is preserved without granting compensating Echoes. Existing saved second-ring exceptions remain valid.

Protected access and the talent budget use the higher of the recalculated level and retained entitlement, covering already spent ranks. An old level 4 player with 3,000 Echoes shows level 1 and keeps expeditions, both rings, enchanting and four points including spent ranks. Reaching levels 2–4 again gives no extra points. Old budgets above 10 are retained, even where available points exceed purchasable ranks. New players stop at 10. Rebirth transactions still reject stale confirmations.
