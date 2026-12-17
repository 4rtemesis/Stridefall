// Run with Node to write the exact cumulative budget and single-bank projection.
import { writeFileSync } from 'node:fs';
import { campaignDungeon } from '../src/dungeon/definition.ts';
import { echoPowerUnits, prestigeLevel } from '../src/dungeon/balance.ts';
import { echoesFor } from '../src/dungeon/echoes.ts';

let earned = 0n;
const rows = ['dungeon,cumulativeBaseEssence,potentialEchoes,damageMultiplierIfBankedFromZero,legacyIfBankedFromZero'];
for (let d = 1; d <= 100; d++) {
  for (const floor of campaignDungeon(d - 1).floors) {
    for (const enemy of floor.encounters) earned += enemy.hp;
  }
  const echoes = echoesFor(earned);
  const power = echoPowerUnits(echoes);
  const multiplier = String(power / 10000n) + '.' + String(power % 10000n).padStart(4, '0');
  rows.push([d, earned, echoes, multiplier, prestigeLevel(echoes)].join(','));
}
writeFileSync(new URL('../ECHO-SCALING.csv', import.meta.url), rows.join('\n') + '\n');
