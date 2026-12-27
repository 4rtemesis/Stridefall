import { campaignDungeon } from '../src/dungeon/definition.ts';
import { advanceFamiliarAttacks } from '../src/dungeon/familiars.ts';
import { abilityReady, attributes, combatInterval, configureAutoCast, levelProgress, nextAutoCast, resolveAttack, startCampaign, strike } from '../src/dungeon/progression.ts';

// Each trial clears ten consecutive enemies, including the floor guardian.
const early = {
  dungeon: 1, floor: 10, level: 10, weapon: 3, points: 1, invested: {},
  rotation: ['crush'], familiars: { rat: { level: 3, enhancements: [] } },
};
// Use an infusion rank near Dungeon 5 prices. Override with --weapon=N.
const weaponRank = Number(process.argv.find(arg => arg.startsWith('--weapon='))?.split('=')[1] ?? 39);
if (!Number.isSafeInteger(weaponRank) || weaponRank < 0) throw new Error('Expected a non-negative integer weapon rank');
const later = {
  dungeon: 5, floor: 3, level: 48, weapon: weaponRank, points: 10, invested: {},
  rotation: ['rageSurge', 'execute', 'rupture', 'enrage', 'keenEdge'],
  familiars: { rat: { level: 25, enhancements: [5, 10, 25] }, wisp: { level: 12, enhancements: [10] },
    skeleton: { level: 10, enhancements: [10] }, treant: { level: 1, enhancements: [] } },
};
const specialize = process.argv.includes('--specialize');
const scenarios = specialize ? [25, 50].map(points => ({ ...later, level: 59, points })) : [early, later, { ...later, invested: { damage: 22, autoRage: 7 } }];
const trials = specialize ? 16 : 64;
const unattended = process.argv.includes('--idle');

function clearFloor(scenario, stat, seed) {
  const { dungeon, floor, level, weapon, points, invested, rotation, familiars } = scenario;
  const firstEnemy = campaignDungeon(dungeon - 1).floors[floor - 1].encounters[0];
  let progress = startCampaign();
  let xp = 0;
  while (levelProgress(xp).level < level) xp += levelProgress(xp).required;
  progress = { ...progress, xp, dungeonIndex: dungeon - 1, dungeonsCleared: dungeon - 1, floorId: String(floor), hp: firstEnemy.hp,
    weaponUpgrades: weapon, familiars, abilitySlots: rotation, attributes: { ...progress.attributes, ...invested } };
  if (unattended) {
    for (const slot of rotation.keys()) progress = configureAutoCast(progress, slot, 'available');
  }
  if (stat) progress.attributes[stat] += points;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  let now = 0;
  const remainder = {};
  const interval = combatInterval(progress, 0);
  let nextAuto = interval;
  let nextTick = 100;
  function attack(action, autoCast = false) {
    if (!progress.hp || progress.floorId !== String(floor)) return;
    const move = resolveAttack(progress, action, 0, now, random, autoCast);
    if (move) progress = strike(move.progress, move.damage, false, now, random).progress;
  }
  while (progress.hp && progress.floorId === String(floor)) {
    now = Math.min(nextAuto, nextTick);
    if (now === nextAuto) {
      attack('auto');
      nextAuto += interval;
    }
    if (now === nextTick) {
      nextTick += 100;
      if (!unattended && now % 500 === 0) attack('normal');
      if (progress.rageSurge?.nextTick <= now) attack('rageTick');
      if (progress.bleeds.some(bleed => bleed.nextTick <= now)) attack('bleed');
      const hits = advanceFamiliarAttacks(familiars, remainder, 100);
      if (Object.keys(hits).length) attack({ familiarHits: hits });
      if (now % 200 === 0) {
        const skill = unattended ? nextAutoCast(progress, now) : rotation.find(id => abilityReady(progress, id, now));
        if (skill) attack(skill, unattended);
      }
    }
  }
  return now / 1000;
}

console.log(unattended ? 'Zero taps, unlocked auto-casts only' : 'Two taps per second, active ability rotation');
for (const scenario of scenarios) {
  console.log('Dungeon', scenario.dungeon, 'floor', scenario.floor, 'weapon', scenario.weapon, 'points', scenario.points, 'existing', scenario.invested);
  for (const stat of [null, ...Object.keys(attributes)]) {
    const times = Array.from({ length: trials }, (_, i) => clearFloor(scenario, stat, 3571 * (i + 1)));
    console.log(stat ? attributes[stat].name : 'Baseline', (times.reduce((a, b) => a + b) / trials).toFixed(1), 's');
  }
}
