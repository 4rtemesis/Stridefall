# Familiar and weapon economy

## Current Familiar Blades

Each 100 familiar levels unlocks a sequential weapon-rank purchase at 150% of the cumulative level cost, rounded to a shop price. The equipped blade supplies its affinity and signature effect. Switching preserves purchased ranks. Weapon infusions supply base weapon damage.

| Blade | Effect per equipped rank |
|---|---|
| Swarm | +1 percentage point to poison application on automatic weapon attacks |
| Spirit | +10% resource generation |
| Stone | +10% weapon damage |
| Thorn | Adds 5% of pre-affinity familiar DPS as Nature damage to each auto attack |
| Bone | +0.5 to the critical multiplier before supercritical scaling |
| Fae | +10% auto-attack speed |
| Infernal | +10% class ability damage, including associated damaging effects |
| Dragon | +25% ultimate damage |

Swarm Blade rolls on auto-attacks. Each Poison stack snapshots one base tap across 15 one-second ticks. Adding a stack refreshes the shared expiry and preserves the tick timer and fractional damage. Unequipping Swarm Blade removes its stacks.

The recurring familiar enhancement multiplier is 4× from level 100 onward. To set each new familiar’s base DPS, split one unlock price equally among its predecessors, buy levels in order and buy milestone enhancements when affordable. Under that benchmark each recruitment after the Rat contributes approximately 25% of the resulting neutral familiar DPS. The game uses fixed base DPS values for every roster.

Wizard basic attacks are free. Spirit restores 5 mana per point every two seconds. Half of each spell’s base cost scales with maximum mana. Calm Mind halves the resulting spell costs for eight seconds.

## Prior conversion-system playtest

The following tables document the preceding balance pass. Its passive blade conversion and associated simulation results are historical.

### Shop values

Recruiting a familiar reveals the next one in roster order. The Rat costs 200 Essence, the same as the first infusion. A level 1 Rat earns its cost back in 200 seconds of unmodified damage. Payback below divides the actual unlock price by its additional unmodified DPS. All times assume a continuously available target.

| Familiar | Unlock | Base DPS | Payback (min) | Mature share | Target | Increase after investing 1 / 2 unlock prices in the preceding roster |
|---|---:|---:|---:|---:|---:|---:|
| Rat | 200 | 1 | 3.333 | 2.663% | 2.4% | First familiar |
| Wisp | 100K | 100 | 16.67 | 3.492% | 3.4% | 156.3% / 26.04% |
| Golem | 100M | 66K | 25.25 | 5.248% | 5% | 163.7% / 145.7% |
| Treant | 100B | 30M | 55.56 | 7.402% | 7.3% | 118.2% / 104.5% |
| Skeleton | 100T | 11B | 151.5 | 10.61% | 10.6% | 93.81% / 64.23% |
| Fae | 100Qa | 5T | 333.3 | 15.61% | 15.5% | 118.7% / 73.59% |
| Demon | 100Qi | 1.9Qa | 877.2 | 22.37% | 22.7% | 94.34% / 61.92% |
| Dragon | 100Sx | 1Qi | 1667 | 32.6% | 33.1% | 146% / 83.18% |

The mature shares average 36 independent reference budgets per familiar, spanning 10^34 to 8 × 10^42 Essence. Each familiar buys levels and its available enhancements and blade ranks. Independent spending produces different shares. The last column instead spends one or two unlock prices on the strongest familiar-only upgrades before buying the next familiar.

Level prices grow by 15% through level 50 and 10% thereafter. The cap is 1,000. Enhancements use the existing cumulative cost formula. Levels 5 and 10 give ×2, levels 25 and 50 give ×3, and level 100 gives ×4. The level 75 multipliers in roster order are 2, 4, 3, 3, 4, 4, 5 and 5. Levels 125, 150 and 175 give ×12. Every 25 levels from 200 through 1,000 gives ×7.

Each purchased blade rank converts 1% of that familiar's unmodified DPS into base damage per character hit. Purchases stack up to ten ranks per familiar. Each costs the rounded cumulative level price through its next 100-level threshold. The bonuses are summed in hundredths before character modifiers and final rounding. Equipping selects the damage affinity. Previously owned blades start at rank I.

Infusions 1 through 10 cost 200, 1,000, 5,000, 11,100, 24,640, 54,710, 121,450, 269,610, 598,530 and 1,330,000. Growth is ×2.22 after the opening three. The transitions to infusions 70 through 181 use ×2.275, then growth returns to ×2.22. Rank 68 was around the Dragon checkpoint in the initial simulation. The price depends only on infusion count, so buying a Dragon cannot change an existing quote.

## Calibration and limits

In the first unmodified reference run, straight ×2.22 infusion growth and the proposed enhancements gave the character over 99% of five-tap damage at Dungeons 8 and 20. Pricing a level milestone together with its enhancement still left infusions dominant. Trials included ×7 through 9 late enhancements and ×2.22 through 4 middle infusion growth. Broad ×9 enhancements favored concentrating on one familiar. Steeper ×3 through 4 infusion curves deferred character gains for long stretches. The smaller ×2.275 adjustment, stronger mid-level enhancements and one tier-specific milestone improved middle-game competition while keeping payback near the references.

The unlock targets depend heavily on purchases before unlocking. A player saving almost exclusively for unlocks can add orders of magnitude more familiar DPS, especially when character damage funds the purchase. Lowering unlock DPS enough to enforce a 100% ceiling on that route would lengthen payback substantially. The measured range in the table is the compromise for invested rosters.

## Campaign checkpoints

The marginal-efficiency policy reserves for the highest neutral DPS gain per Essence, including the cost of levels required to reach the next damage milestone. It can buy any category. Figures are measured against the actual boss before defeat. Familiar, auto and manual columns are shares of total damage at five taps per second.

| Dungeon | Infusions | Blade ranks, Rat through Dragon | Familiar | Auto | Manual | Longest fight with scheduled rebirths (hours) |
|---:|---:|---|---:|---:|---:|---:|
| 5 | 42 | 0 / 0 / 0 / 0 / 0 / 0 / 0 / 0 | 0.08173% | 9.083% | 90.83% | 0.4741 |
| 8 | 68 | 3 / 3 / 2 / 0 / 0 / 0 / 0 / 0 | 0.2214% | 9.071% | 90.71% | 0.75 |
| 12 | 99 | 6 / 5 / 5 / 4 / 4 / 3 / 3 / 2 | 60.17% | 3.621% | 36.21% | 0.1232 |
| 20 | 167 | 10 / 10 / 9 / 9 / 9 / 9 / 9 / 8 | 55.96% | 4.003% | 40.03% | 0.2627 |
| 25 | 212 | 10 / 10 / 10 / 10 / 10 / 10 / 10 / 10 | 2.442e-08% | 9.091% | 90.91% | 0.04788 |
| 30 | 255 | 10 / 10 / 10 / 10 / 10 / 10 / 10 / 10 | 2.777e-21% | 9.091% | 90.91% | 0.005985 |

| Purchasing policy | D20 familiar / auto / manual (%) | Purchase-category changes through D30 | Wisp through Dragon unlock increases (%) |
|---|---|---:|---|
| rush | 55.96 / 4.003 / 40.03 | 548 | 2000 / 14730 / 15070 / 7778 / 11600 / 7948 / 13170 |
| roster | 67.27 / 2.976 / 29.76 | 512 | 5.556 / 169.1 / 110.7 / 3.219 / 2.34 / 0.6614 / 3.145 |
| infusion | 0.2174 / 9.071 / 90.71 | 531 | 27.78 / 9483 / 6974 / 121.9 / 6470 / 126.1 / 8368 |
| efficiency | 55.96 / 4.003 / 40.03 | 551 | 27.78 / 9483 / 6974 / 121.9 / 6470 / 126.1 / 8368 |
| affordable | 36.61 / 5.763 / 57.63 | 948 | 23.15 / 135.2 / 67.83 / 49.95 / 71.58 / 61.67 / 52.01 |
| idle | 95.77 / 4.227 / 0 | 520 | 23.15 / 154.3 / 104.5 / 64.23 / 64.49 / 61.92 / 83.18 |
| mixed | 95.76 / 4.236 / 0 | 401 | 27.78 / 154.3 / 6837 / 64.23 / 6015 / 61.92 / 7956 |

The efficiency run made 8 unlocks, 7,992 subsequent familiar-level purchases, 336 enhancements, 80 blade-rank purchases and 255 infusions. Its first decisions alternated between infusion, unlock, infusion and level. Completed milestone bundles are classified as enhancements when counting switches. The roster and infusion preferences weight marginal value fourfold. Rush saves for the next gated familiar immediately. Affordable buys the best offer it can currently afford. Mixed alternates idle and five-tap dungeons.

At Dungeon 20 the unrestricted five-tap run concentrates about 98.5% of its familiar damage in the Dragon. Mature equal-investment shares describe a different spending pattern. By Dungeon 30 all eight familiars can reach their level and rank caps. Infusions then become the only repeatable investment, so an indefinitely alternating economy is impossible under the requested caps.

At five taps per second the no-rebirth stress run estimates 9,075,000 days to Dungeon 20. Banking actual earned Echoes after Dungeons 2, 5, 8 and every three thereafter reduces that estimate to 2.159 days for Dungeon 20 and 2.376 for Dungeon 30. These are continuous expected-damage estimates. They omit input latency, overkill, individual attack timing, menus, abilities and ultimates. Dungeon HP, rewards and rebirth payouts come from the live game formulas.

## Build sensitivity

The same 10^40-Essence efficiency loadout was measured on the Dungeon 8 reference target. Each row changes only the listed specialization. The set scenario equips four Wildstalker pieces and Packcaller. The expedition scenario grants the Dragon rank 10 and activates Companionship.

| Change | Idle familiar share | Five-tap familiar / auto / manual (%) | Active DPS |
|---|---:|---|---:|
| Baseline | 92.67% | 53.46 / 4.231 / 42.31 | 4.172e+32 |
| Bond +20 | 97.43% | 77.51 / 2.045 / 20.45 | 8.632e+32 |
| Power +20 | 80.81% | 27.69 / 6.574 / 65.74 | 8.055e+32 |
| Precision +20 | 82.66% | 30.23 / 6.343 / 63.43 | 7.378e+32 |
| Haste +20 | 80.81% | 49.29 / 11.7 / 39.01 | 4.525e+32 |
| 1,000 banked Echoes | 92.67% | 53.46 / 4.231 / 42.31 | 4.589e+33 |
| Packcaller alone | 95.94% | 68.23 / 2.888 / 28.88 | 6.112e+32 |
| Wildstalker alone | 97.44% | 77.58 / 2.038 / 20.38 | 3.941e+33 |
| Wildstalker + Packcaller | 97.84% | 80.45 / 1.777 / 17.77 | 4.519e+33 |
| Expedition | 96.37% | 70.72 / 2.662 / 26.62 | 6.632e+32 |

## Reproducing the results

Run `node scripts/simulate-economy.mjs` for the full JSON, including levels, individual DPS shares, ranks, time estimates and fixed-budget snapshots at 10^15, 10^27, 10^40 and 10^50 Essence. Use `--mid-growth=2.22` to rerun with uniform post-opening infusion growth. The simulator commits shop offers with the same purchase function as the game and settles every actual encounter with the live reward function. It measures expected regular, critical and supercritical hits separately.
