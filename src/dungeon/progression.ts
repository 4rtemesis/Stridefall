import type { Dungeon } from './definition';

export const maxRage = 100;

export const abilities = {
  cleave: { name: 'Cleave', cost: 3, multiplier: 5, cooldown: 6 },
  flurry: { name: 'Flurry', cost: 6, multiplier: 11, cooldown: 12 },
  crush: { name: 'Crush', cost: 10, multiplier: 21, cooldown: 20 },
  rupture: { name: 'Rupture', cost: 15, multiplier: 36, cooldown: 30 },
};

export type Ability = keyof typeof abilities;
export type Attack = 'normal' | 'ultimate' | Ability;

export const upgrades = {
  weaponUpgrades: { name: 'Weapon', unit: 'damage per tap', initialCost: 8, increase: 8, percent: 5 },
  ultimateUpgrades: { name: 'Ultimate', unit: 'damage per step', initialCost: 30, increase: 15, percent: 5 },
};

export type Upgrade = keyof typeof upgrades;

export type Progress = {
  floorId: string;
  encounterId: string;
  hp: number;
  xp: number;
  gold: number;
  weaponUpgrades: number;
  weaponBonus: number;
  ultimateUpgrades: number;
  runNumber: number;
  rage: number;
  cooldowns: Partial<Record<Ability, number>>;
};

export const xpPerLevel = 75;

export function getLevel(xp: number) {
  return 1 + Math.floor(xp / xpPerLevel);
}

export function weaponUpgradeBonus(xp: number) {
  // Store the weapon bonus in hundredths so level-ups always add exactly one damage.
  return getLevel(xp) * upgrades.weaponUpgrades.percent;
}

export function attackDamage({ xp, weaponBonus }: Progress) {
  return (100 * getLevel(xp) + weaponBonus) / 100;
}

export function ultimateDamage(progress: Progress, steps: number) {
  return steps * (100 + upgrades.ultimateUpgrades.percent * progress.ultimateUpgrades) / 100;
}

export function resolveAttack(progress: Progress, action: Attack, charge: number, now = Date.now(), roll = Math.random) {
  if (progress.hp === 0) return null;
  if (action === 'ultimate') {
    return charge > 0 ? { damage: ultimateDamage(progress, charge), rage: progress.rage, spend: charge } : null;
  }
  const damage = attackDamage(progress);
  if (action === 'normal') {
    const critical = roll() < 0.05;
    return { damage: critical ? damage * 2 : damage, critical, rage: Math.min(maxRage, progress.rage + 1), spend: 0 };
  }
  const ability = abilities[action];
  if (progress.rage < ability.cost || (progress.cooldowns[action] ?? 0) > now) return null;
  return {
    damage: Math.round(damage * ability.multiplier * 100) / 100,
    rage: progress.rage - ability.cost,
    spend: 0,
    cooldowns: { ...progress.cooldowns, [action]: now + ability.cooldown * 1000 },
  };
}

export function upgradeCost(progress: Progress, upgrade: Upgrade) {
  const count = progress[upgrade];
  const { initialCost, increase } = upgrades[upgrade];
  return initialCost + increase * count + 3 * count ** 2;
}

export function buyUpgrade(progress: Progress, upgrade: Upgrade): Progress {
  const cost = upgradeCost(progress, upgrade);
  if (progress.gold < cost) return progress;
  return { ...previewUpgrade(progress, upgrade), gold: progress.gold - cost };
}

export function previewUpgrade(progress: Progress, upgrade: Upgrade): Progress {
  const weaponBonus = upgrade === 'weaponUpgrades'
    ? progress.weaponBonus + weaponUpgradeBonus(progress.xp)
    : progress.weaponBonus;
  return { ...progress, weaponBonus, [upgrade]: progress[upgrade] + 1 };
}

export function startDungeon(dungeon: Dungeon): Progress {
  const floor = dungeon.floors[0];
  const enemy = floor.encounters[0];
  return {
    floorId: floor.id, encounterId: enemy.id, hp: enemy.hp, xp: 0, gold: 0,
    weaponUpgrades: 0, weaponBonus: 0, ultimateUpgrades: 0, runNumber: 1, rage: 0, cooldowns: {},
  };
}

export function beginNextRun(dungeon: Dungeon, progress: Progress): Progress {
  if (progress.hp !== 0) return progress;
  const { floorId, encounterId, hp } = startDungeon(dungeon);
  return { ...progress, floorId, encounterId, hp, rage: 0, runNumber: progress.runNumber + 1 };
}

export function restartFromScratch(dungeon: Dungeon, progress: Progress): Progress {
  return { ...startDungeon(dungeon), runNumber: progress.runNumber + 1 };
}

export function currentEncounter(dungeon: Dungeon, progress: Progress) {
  const floorIndex = dungeon.floors.findIndex(({ id }) => id === progress.floorId);
  const floor = dungeon.floors[floorIndex];
  const encounterIndex = floor?.encounters.findIndex(({ id }) => id === progress.encounterId) ?? -1;
  const enemy = floor?.encounters[encounterIndex];
  if (!enemy) throw new Error('Saved encounter is missing from the dungeon');
  return { floor, floorIndex, encounterIndex, enemy };
}

export function migrateHollowStairProgress(dungeon: Dungeon, saved: Progress): Progress {
  // The original checkpoint stored remaining HP against these maximums.
  const originalHp = [
    [30, 32, 35, 38, 40, 65],
    [45, 48, 52, 56, 60, 90],
    [65, 68, 72, 76, 80, 120],
    [85, 90, 95, 100, 105, 220],
  ];
  const { floor, floorIndex, encounterIndex, enemy } = currentEncounter(dungeon, saved);
  const completed = dungeon.floors.slice(0, floorIndex).flatMap(({ encounters }) => encounters);
  completed.push(...floor.encounters.slice(0, saved.hp === 0 ? encounterIndex + 1 : encounterIndex));
  return {
    ...saved,
    hp: Math.ceil(saved.hp * enemy.hp / originalHp[floorIndex][encounterIndex]),
    gold: completed.reduce((total, encounter) => total + encounter.gold, 0),
  };
}

export function strike(dungeon: Dungeon, progress: Progress, damage: number) {
  if (progress.hp === 0) return { progress, defeated: null };
  const hp = Math.max(0, Math.round((progress.hp - damage) * 100) / 100);
  if (hp > 0) return { progress: { ...progress, hp }, defeated: null };

  const { floor, floorIndex, encounterIndex, enemy } = currentEncounter(dungeon, progress);
  const sameFloor = floor.encounters[encounterIndex + 1];
  const nextFloor = dungeon.floors[floorIndex + 1];
  const nextEnemy = sameFloor ?? nextFloor?.encounters[0];
  return {
    progress: {
      ...progress,
      floorId: sameFloor || !nextFloor ? floor.id : nextFloor.id,
      encounterId: nextEnemy?.id ?? enemy.id,
      hp: nextEnemy?.hp ?? 0,
      xp: progress.xp + enemy.xp,
      gold: progress.gold + enemy.gold,
    },
    defeated: enemy,
  };
}
