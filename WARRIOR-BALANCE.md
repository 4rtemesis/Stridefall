# Stridefall Warrior balance report

> Historical playtest. See the [damage affinity and recruitment playtest](PROGRESSION-REPORT.md#damage-affinities-and-dungeon-gated-recruitment-save-version-26) for current rules and campaign timings.

## What the playtests found

- **Dungeon 1 meets the active target on average.** Six mixed runs averaged 26.2 minutes, ranging from 23.9 to 33.3. The eighth kill unlocked attributes after 40 seconds in the reference run. Exploit followed at 1 minute 58 seconds.
- **Dungeon 10 is reachable in 11.7–12.7 days with intentional rebirths.** Rebirth at every new Legacy level instead left the same walking policy in Dungeon 7 after 30 days. Access to permanent unlocks is dramatically accelerated under either policy.
- **Mastery is the strongest investment tested.** With matching ability priorities and spending rules, the Mastery run took 7.22 hours to finish Dungeon 10. Power took 39.64 hours. The difference warrants more seeds and controlled equipment tests.
- **Long single fights are already a problem.** The mixed player's Dungeon 10 boss alone took 144.6 minutes. Long-term pacing through Dungeon 100 remains unvalidated.

The [run data](WARRIOR-RUNS.csv) includes 210 dungeon clears across seven profiles. It records every floor time, final boss time, character level, spending, infusions, familiar levels and enhancement times, damage by source and potential Echoes. Large integer columns should be imported as text to preserve all digits.

## Warrior and progression rules

Crush starts equipped. Auto-Cast assignments reset each rebirth, and preferred abilities return as their levels unlock. The hotbar stays at five slots. An activated Exploit is highlighted and consumes its activation even if the cast crits. All effects retain 10% Mastery scaling per point.

| Ability | Level | Base rage | Base cooldown | Base effect |
|---|---:|---:|---:|---|
| Crush | 1 | 20 | None | 10× tap damage |
| Exploit | 3 | 10 | None | 8× after a qualifying critical hit |
| Rupture | 8 | 30 | 2 s | 4× now and ten independent 2× ticks every two seconds per cast |
| Rage Surge | 12 | 0 | 30 s | 10% of effective maximum rage each second for five seconds |
| Enrage | 16 | 50 | 30 s | +100% to taps, autos, weapon-based abilities and ultimates for ten seconds |
| Terminate | 25 | All | 10 s | 1× per rage spent below 20% enemy HP |
| Keen Edge | 35 | 30 | 30 s | +10 percentage points to crit chance for ten seconds |
| Guardbreak | 45 | 40 | 10 s | +10% damage taken per stack for 15 seconds, up to five stacks, refreshed per cast |
| Blood Frenzy | 55 | 20 | 20 s | Consume all active bleeds and refund two rage per remaining tick |

Blood Frenzy uses each stored tick's damage, applies current target modifiers through the normal bleed path and never rolls another critical hit. Only its rage refund receives new Mastery scaling. A fresh ten-tick bleed refunds the base 20 rage. Rage remains capped after each gain. Offline combat deals full passive auto and familiar damage, clears queued bleed and Surge ticks and never casts active abilities.

The first wave has 10 HP. Every subsequent floor doubles its starting HP across dungeon boundaries. The nine normal waves use 1, 1.1, 1.2, 1.3, 1.5, 1.8, 2.3, 3.1 and 4.4 times that amount. Guardians use 20× and final bosses 40×. Defense is neutral. An ordinary guardian to next-floor transition drops enemy HP by 90%. A final boss to next-dungeon transition drops it by 95%.

The automated sweep checked all 10,000 encounters through Dungeon 100. Dungeon 1 gives 488,071 base Essence, Dungeon 2 starts at 10,240 HP and each dungeon has exactly 1,024× its predecessor's HP budget. Each recorded campaign clear also matched that budget in total damage. HP, damage, Essence, prices and large Echo balances use integer arithmetic. Scientific formatting, DPS displays, percentage shares and derived Legacy levels and multipliers are approximate at extreme sizes. The banked Echo total and integer cube-root reward remain exact. The original 30 regions continue with numbered repeats.

Version 17 rescales the current enemy's remaining health once. Zero HP stays zero. The migration preserves equipment, currency balances, purchases, tutorials and permanent progression. It converts the two old ability IDs in slots, cooldowns, unlock tips and autocast preferences, and filters locked abilities and excess assignments. Existing stored bleed damage is retained until resolved or cleared by offline processing. Pending Echoes are recomputed from run earnings using the new first-two-dungeon budget.

## Dungeon clear times

Minutes spent in the first successful traversal of each dungeon, excluding earlier dungeons replayed after rebirth. The cumulative time column in the next table includes those replays. Offline purchases and travel happen every 15 minutes. Offline duration includes waiting until the next return after a boss dies.

| Dungeon | Mixed | Bond | Mastery | Precision | Idle | Offline | Power control |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 26.47 | 18.76 | 27.16 | 29.05 | 43.52 | 105 | 26.47 |
| 2 | 69.07 | 104.86 | 85.73 | 105.61 | 291.19 | 405 | 93.09 |
| 3 | 18.5 | 37.62 | 44.76 | 66.27 | 139.15 | 180 | 31.01 |
| 4 | 102.21 | 37.49 | 45.65 | 103.97 | 208.77 | 255 | 90.07 |
| 5 | 40.28 | 9.1 | 19.64 | 35.11 | 80.8 | 120 | 45.09 |
| 6 | 159.07 | 51.08 | 27.52 | 87.97 | 500.87 | 630 | 139.45 |
| 7 | 107.34 | 49.49 | 21.78 | 58.1 | 595.67 | 990 | 72.07 |
| 8 | 374.52 | 306.43 | 25.27 | 195.67 | 2599.67 | 4995 | 377 |
| 9 | 261.35 | 327.76 | 17.64 | 119.57 | 1871.97 | 3645 | 270.1 |
| 10 | 993.14 | 1938.18 | 26.61 | 552.51 | 7124.13 | 15150 | 1027.28 |

### Damage in Dungeon 10

These shares measure actual HP removed. Bonus damage from buffs and blades belongs to the attack that delivered it. Simultaneous offline batches split damage in proportion to their components. Figures round to two decimals.

| Build | Time to D10 clear (h) | Taps | Auto | Familiars | Crush | Exploit | Rupture + bleed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mixed | 38.87 | 46.75% | 9.70% | 0.00% | 35.78% | 7.77% | 0.00% |
| Bond | 50.07 | 33.64% | 10.07% | 9.21% | 36.48% | 10.60% | 0.00% |
| Mastery | 7.22 | 3.05% | 0.98% | 0.00% | 87.17% | 0.00% | 8.80% |
| Precision | 24.7 | 33.74% | 9.33% | 0.00% | 0.00% | 55.83% | 1.11% |
| Idle | 237.72 | 0.00% | 56.26% | 0.01% | 38.96% | 4.77% | 0.00% |
| Offline | 472.5 | 0.00% | 99.94% | 0.06% | 0.00% | 0.00% | 0.00% |
| Power control | 39.64 | 46.52% | 9.63% | 0.00% | 35.62% | 0.00% | 8.24% |

The active mixed build used the first five unlocked abilities in slot order. That favors Crush and often leaves too little rage for Rupture. The Mastery and Power control both prioritize Rage Surge, Enrage, Blood Frenzy, Rupture and Keen Edge, filling unavailable slots with early skills. Blood Frenzy first appeared after Dungeon 10 in that rotation. The Precision build prioritizes Exploit over Rupture. The Bond build values familiar DPS per Essence four times as highly. The same attribute priority is used until its allocation limit before moving on.

### Mixed active floors

Seconds for the nine normal enemies plus the elite on each floor. Even-numbered dungeons often take longer because each pair ends with rebirth. The largest stretch was Floor 10 in Dungeon 10, at 254.9 minutes.

| Dungeon | F1 | F2 | F3 | F4 | F5 | F6 | F7 | F8 | F9 | F10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 85.6 | 73.6 | 94.8 | 109.6 | 132.4 | 161.8 | 186.6 | 214.4 | 304.6 | 224.6 |
| 2 | 300 | 372.6 | 376 | 300.8 | 202.2 | 622 | 648 | 572.8 | 298 | 452 |
| 3 | 43 | 47.6 | 35.4 | 115.2 | 73.8 | 99 | 80.6 | 86.2 | 121.2 | 408 |
| 4 | 336.4 | 297 | 447.8 | 298.2 | 811 | 1591.6 | 511.6 | 598.4 | 460 | 780.6 |
| 5 | 85 | 118 | 151 | 145.8 | 102.4 | 115 | 231.8 | 402.6 | 425.6 | 639.8 |
| 6 | 302.2 | 222.4 | 767 | 793 | 1000 | 1115 | 680.4 | 1331.2 | 1579.4 | 1753.6 |
| 7 | 335.2 | 357.4 | 423.4 | 329 | 389.2 | 417 | 554.4 | 933 | 1099.2 | 1602.8 |
| 8 | 1253.2 | 1360 | 1084.2 | 2064.8 | 966.4 | 2387.4 | 2468.2 | 1948.4 | 3185.8 | 5752.8 |
| 9 | 481 | 858.6 | 854.8 | 824.4 | 1418.6 | 1535.2 | 1904.8 | 1860 | 2024.2 | 3919.4 |
| 10 | 2612 | 2774 | 2568.4 | 3567.4 | 5340.4 | 5491.2 | 6167.8 | 7808.8 | 7965 | 15293.4 |

### Mixed economy and walls

Earnings and spending cover each dungeon separately. Earnings include caught Essence wisps and applicable bonuses. Infusion rank and character level are measured at the exit. The two rightmost columns use minutes.

| Dungeon | Level | Earned | Spent | Infusions | Slowest floor | Floor time | Boss time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 11 | 579,161 | 401,133 | 5 | 9 | 5.08 | 2.28 |
| 2 | 19 | 5.3e8 | 4.93e8 | 14 | 7 | 10.8 | 4.08 |
| 3 | 24 | 5.55e11 | 3.94e11 | 20 | 10 | 6.8 | 4.93 |
| 4 | 29 | 5.75e14 | 4.52e14 | 28 | 6 | 26.53 | 6.72 |
| 5 | 32 | 6.87e17 | 3.07e17 | 37 | 10 | 10.66 | 6.73 |
| 6 | 36 | 5.83e20 | 3.64e20 | 45 | 10 | 29.23 | 17.16 |
| 7 | 38 | 5.99e23 | 4.71e23 | 53 | 10 | 26.71 | 16.51 |
| 8 | 42 | 6.02e26 | 2.49e26 | 60 | 10 | 95.88 | 60.98 |
| 9 | 44 | 6.12e29 | 3.24e29 | 68 | 10 | 65.32 | 35.93 |
| 10 | 50 | 6.25e32 | 4.2e32 | 76 | 10 | 254.89 | 144.6 |

### Familiar levels and enhancement timing

The six dungeon columns give familiar levels on the first clear. The last three columns show elapsed minutes to first purchase of each enhancement. Level 50 grants its weapon blade. Rebirth resets combat levels and blades.

| Familiar | D1 | D2 | D4 | D6 | D8 | D10 | First ×2 at 10 | Blade at 50 | First ×10 at 100 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Rat | 27 | 39 | 95 | 168 | 228 | 286 | 8.83 | 113.12 | 256.05 |
| Wisp | 9 | 26 | 77 | 138 | 189 | 269 | 30.25 | 205.37 | 299.38 |
| Skeleton | 1 | 9 | 47 | 99 | 177 | 239 | 105.87 | 255.47 | 499.37 |
| Treant | – | 4 | 37 | 89 | 149 | 229 | 114.46 | 265.3 | 534.2 |
| Golem | – | 1 | 29 | 86 | 146 | 199 | 128.87 | 282.47 | 571.95 |
| Elemental | – | – | 25 | 78 | 137 | 196 | 200.54 | 334.3 | 661.95 |
| Demon | – | – | 18 | 75 | 135 | 188 | 211.71 | 374.8 | 722.95 |
| Dragon | – | – | 9 | 49 | 126 | 179 | 250.72 | 499.37 | 887.12 |

The Dragon first joined the mixed player at D4 F6 after 183.4 minutes and the walking players at D4 F10 after 2.67 days. The cumulative infusion count grew by roughly eight ranks per dungeon in the later sample. One extra dungeon multiplies HP by 1,024 while eight weapon ranks multiply base damage by 256. Blade scaling offsets part of the difference. At the first D10 clear the eight blades together supplied +267.75% weapon damage. The unchanged level 1,000 familiar cap eventually limits that source of growth.

## Character progression

First unlocks in the active mixed run, including time spent replaying dungeons. A position is the screen after gaining XP, which can be the next floor. No ability unlocks on a slot milestone.

| Level | Unlock | Position after XP | Elapsed minutes |
| --- | --- | --- | --- |
| 1 | Crush | D1 F1 | 0 |
| 2 | Attributes | D1 F1 | 0.67 |
| 3 | Exploit | D1 F2 | 1.98 |
| 8 | Rupture | D1 F8 | 14.07 |
| 12 | Rage Surge | D2 F2 | 31.47 |
| 16 | Enrage | D2 F6 | 57.01 |
| 20 | Auto 1 | D3 F2 | 106.07 |
| 25 | Terminate | D4 F2 | 129.11 |
| 30 | Auto 2 | D5 F3 | 253.92 |
| 35 | Keen Edge | D6 F8 | 372.05 |
| 40 | Auto 3 | D8 F4 | 675.18 |
| 45 | Guardbreak | D10 F1 | 1366.68 |
| 50 | Auto 4 | D10 F10 | 2282.26 |

The extended Mastery simulation continued with rebirths after D10, D12 and D14. Its final unlocks follow. These times have a separate starting clock from the mixed player above.

| Level | Unlock | Position after XP | Elapsed minutes |
| --- | --- | --- | --- |
| 50 | Auto 4 | D12 F7 | 496.0 |
| 55 | Blood Frenzy | D14 F5 | 611.14 |
| 60 | Auto 5 | D15 F10 | 1122.21 |

Blood Frenzy accounted for 9.6% of actual damage on the first Dungeon 14 clear. Level 2 and 3 are spaced well in the first active run. With fewer XP wisps, the passive runs reached level 45 at D10. Keep the early XP requirements intact. If the entire kit should be available by D10, test later XP changes after deciding the intended kit completion point.

## Rebirth and walking

| Mixed rebirth after | Elapsed minutes | Echoes earned this run |
|---|---:|---:|
| D2 | 95.54 | 10 |
| D4 | 225.72 | 1,047 |
| D6 | 449.79 | 105,268 |
| D8 | 976.90 | 10,637,578 |
| D10 | 2,332.03 | 1,077,097,969 |

The intermittent player used three ten-minute sessions daily, 6,000 daily steps, two taps per second, active abilities, 80% wisp collection, purchases every ten seconds and passive combat between sessions. It spent available talent points and sent guaranteed expedition teams. The even-dungeon strategy rebirthed after D2, D4, D6 and D8. These clear dates are when the player observed the clear, potentially up to eight hours after an offline kill.

| Dungeon | Walking seed 88, days | Walking seed 123, days | No steps seed 88, days |
|---|---:|---:|---:|
| 1 | 0.33 | 0.33 | 0.33 |
| 2 | 1.00 | 1.00 | 1.00 |
| 3 | 1.67 | 1.67 | 1.67 |
| 4 | 2.33 | 2.33 | 2.33 |
| 5 | 3.00 | 3.00 | 3.00 |
| 6 | 4.00 | 4.00 | 4.00 |
| 7 | 5.33 | 5.33 | 5.33 |
| 8 | 6.67 | 6.67 | 7.00 |
| 9 | 9.00 | 8.33 | 8.67 |
| 10 | 12.67 | 11.67 | 12.34 |

Walking contributed 4.44% of lifetime damage over 67 charges in seed 88 and 1.74% over 62 charges in seed 123. Without steps seed 123 completed D10 after 12.67 days. Extra actions change the random sequence, so these pairs cannot establish an exact causal speedup. The first walking D1 kill in seed 88 happened at 238.6 elapsed minutes after ten minutes of active play. The dedicated offline simulation finished D1 at 96.8 minutes and returned at minute 105.

The walking runs projected Legacy 428 and 431 at D10. In seed 88, rebirthing at every available Legacy level reached Legacy 88 by day 30 but failed to clear D8. The even-dungeon strategy reached banked Legacy 44 at day 6.67. New players can spend all eleven existing talent points far earlier than originally envisioned.

## Targeted recommendations

1. **Retune Echo rewards first.** The unchanged cube root turns a 1,024× HP increase into roughly 10.08× Echoes per dungeon. Test a log-based reward above the D2 baseline against both rebirth policies. Preserve banked currency. Check the resulting permanent damage contribution before changing combat stats.
2. **Address long fights independently.** D5 took about three days of intermittent play against a one-to-two-day target. D10 met the one-to-two-week goal under one rebirth strategy, even while very long bosses emerged. Test a small reduction in late infusion cost growth after the Echo experiment. Keep the early prices and HP table intact.
3. **Compare attribute builds at identical gear and skill priorities.** In a fixed D5 F3 test at infusion 39, character level 54 and 50 points, Mastery cleared in 28.5 seconds, Power in 103.0 and Precision in 132.4. With zero taps the same figures were 65.1, 308.5 and 436.6. The test uses low-level familiars and favors weapon abilities. Measure combined Enrage, Rage Surge and Keen Edge uptime before changing any base effect.
4. **Revisit equipment and familiar timing after the above.** Uncommon and Rare gear begin at D5 and D10. The active and walking scripts use simple armor selection and do not optimize crafting, sets, rings or enchantments. Epic gear at D20 remains untested. The Dragon arrived well before the former seven-day target. Try a higher Dragon price only after the rebirth changes settle.

No new price, XP, wisp, equipment, talent or mastery curve was applied. The D20–100 calendar targets remain open. Exact HP at D100 is a technical check, and the observed D1–10 speed cannot reliably project years of play.

## Reproduction

Campaign seed 19763, two taps per second for active profiles, shopping every five seconds, 80% wisp collection when enabled, no starting steps. Idle uses unlocked Auto-Cast slots only. Offline uses passive attacks with no ability casts. Both skip wisp collection. The offline interval is 900 seconds. Repeat the first command with the options below.

~~~sh
node scripts/simulate-campaign.mjs --runs=2,4,6,8,10 --metrics=1 --wisps=1 --hours=72
node scripts/simulate-legacy.mjs --trips=1 --goal=10 --milestones=2,4,6,8 --days=60 --seed=88
node scripts/simulate-attributes.mjs --specialize --weapon=39
~~~

- Mixed D1 spread uses seeds 1–5 and 19763. Bond uses `--strategy=familiars`.
- Mastery uses `--attributes=abilityPower,damage,haste --skills=rageSurge,enrage,bloodFrenzy,rupture,keenEdge`. Power control uses just that skill list. Extend the Mastery run through `--runs=2,4,6,8,10,12,14,16 --hours=120` for late skills.
- Precision uses `--attributes=critical,damage,haste --skills=rageSurge,enrage,keenEdge,exploit,rupture`.
- For idle and offline omit the wisp flag, use `--hours=720` and set `--mode=idle` or `--mode=offline`.
- Intermittent alternatives include seed 123 and `--walk=0`. Omit milestones and use `--days=30` for rebirth at every level. Use `--idle` for the attribute control.
