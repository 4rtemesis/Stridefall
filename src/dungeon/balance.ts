export const combatBalance = {
  offlineDamagePercent: 100,
  baseAttacksPerSecond: 0.5,
  hastePerLevel: 0.1,
  attributeCap: 50,
  manualRage: 1,
  baseAutoRage: 1,
  autoRagePerLevel: 1,
  baseRageCapacity: 100,
  rageCapacityPerPoint: 5,
  familiarDamagePercentPerPoint: 10,
  abilityPowerPercentPerPoint: 10,
  criticalMultiplier: 10,
  baseCriticalChance: 1,
  keenEdgeCritBonus: 10,
  ultimateMultiplier: 10_000,
};

export const stepsPerCharge = 1000;

export const weaponBalance = {
  // Bound the steeper segment by infusion rank so banking a Dragon cannot change a quoted price.
  midGrowth: { numerator: 91n, denominator: 40n },
  midStart: 68,
  midEnd: 180,
  openingCosts: [200n, 1000n, 5000n],
  infusionGrowth: { numerator: 111n, denominator: 50n },
};

export const familiarEconomy = {
  base: {
    rat:       { unlockCost: 200n, baseDps: 1n },
    wisp:      { unlockCost: 100_000n, baseDps: 100n },
    golem:     { unlockCost: 100_000_000n, baseDps: 66_000n },
    treant:    { unlockCost: 100_000_000_000n, baseDps: 30_000_000n },
    skeleton:  { unlockCost: 100_000_000_000_000n, baseDps: 11_000_000_000n },
    fae:       { unlockCost: 100_000_000_000_000_000n, baseDps: 5_000_000_000_000n },
    demon:     { unlockCost: 100_000_000_000_000_000_000n, baseDps: 1_900_000_000_000_000n },
    dragon:    { unlockCost: 100_000_000_000_000_000_000_000n, baseDps: 1_000_000_000_000_000_000n },
  },
  bladeLevel: 100,
  bladeCostPercent: 100n,
  lateLevelCostGrowth: { numerator: 11n, denominator: 10n },
  levelCostGrowth: { numerator: 23n, denominator: 20n },
};

export const damageUpgradeBalance = {
  // Exact geometric price growth.
  costGrowth: { numerator: 11n, denominator: 5n },
};

// All inputs represent nonnegative gameplay quantities.
export function roundRatio(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / 2n) / denominator;
}

export function damageUpgradeCost(base: bigint, rank: number, growth = damageUpgradeBalance.costGrowth) {
  const exponent = BigInt(rank);
  const denominator = growth.denominator ** exponent;
  const numerator = base * growth.numerator ** exponent;
  return roundRatio(numerator, denominator);
}

export const prestigeBalance = {
  rebirthUnlock: 100,
  referenceReward: 150,
  damageBasisPoints: 100,
};

export const enemyHealthBalance = {
  eliteMultiplier: 2,
  guardianHpAdjustment: 2,
  bossHpAdjustment: 5,
  regularFloorGrowth: 1.05,
  floorTransition: 1.15,
  dungeonTransition: 2,
  guardianMultiplier: 5,
  bossMultiplier: 10,
};

export const legacyThresholds = [
  0, 1_000, 10_000, 100_000, 1_000_000, 100_000_000,
  10_000_000_000, 10 ** 12, 10 ** 14, 10n ** 17n, 10n ** 20n,
] as const;
export const prestigeThreshold = (level: number): Echoes | undefined => legacyThresholds[level];
export type Echoes = number | bigint;
export const exactEchoes = (value: bigint): Echoes =>
  value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(value) : value;
export const addEchoes = (left: Echoes, right: Echoes) => exactEchoes(BigInt(left) + BigInt(right));
export const prestigeLevel = (echoes: Echoes) => legacyThresholds.filter(value => echoes >= value).length - 1;
export function nextPrestigeMilestone(projected: Echoes) {
  const level = prestigeLevel(projected);
  const next = prestigeThreshold(level + 1);
  if (next === undefined) return undefined;
  const floor = BigInt(legacyThresholds[level]);
  const remaining = BigInt(next) - BigInt(projected);
  const percent = Number((BigInt(projected) - floor) * 10000n / (BigInt(next) - floor)) / 100;
  return { level: level + 1, next, remaining, percent };
}
// Old saves can retain feature access and talent budgets above their displayed milestone.
export const accessLevel = (gear?: { prestigeLevel: number; retainedLevel?: number }) =>
  Math.max(gear?.prestigeLevel ?? 0, gear?.retainedLevel ?? 0);
export const echoPowerUnits = (echoes: Echoes) => 10_000n + BigInt(echoes) * BigInt(prestigeBalance.damageBasisPoints);
// Approximation for simulation purchase priorities only.
export const permanentPower = (echoes: Echoes) => Number(echoPowerUnits(echoes)) / 10_000;
export const scaledWithEchoes = (base: bigint, multiplier: number, echoes: Echoes, baseScale = 1n) =>
  roundRatio(base * BigInt(Math.round(10_000 * multiplier)) * echoPowerUnits(echoes), 100_000_000n * baseScale);
// Health alone sets encounter difficulty. Keep the defense API for gear and combat stats.
export function encounterDefense(_index: number, _floor: number, _kind: 'ordinary' | 'guardian' | 'boss') {
  return 1;
}
export const autoCastLevel = 20;
export const autoCastInterval = 10;

export function ultimateWallet(steps: number) {
  return { charges: Math.floor(steps / stepsPerCharge), partialSteps: steps % stepsPerCharge };
}

// Keep small prices exact. Larger offers use whole thousands, millions, etc.
export function roundShopCost(cost: bigint) {
  if (cost < 10_000n) return cost;
  const exponent = 3 * Math.floor((cost.toString().length - 2) / 3);
  const unit = 10n ** BigInt(exponent);
  return roundRatio(cost, unit) * unit;
}

// Round the charged amount to the same hundredth of a unit shown in Infusion.
export function roundInfusionCost(numerator: bigint, denominator = 1n) {
  const cost = numerator / denominator;
  if (cost < 1000n) return roundRatio(numerator, denominator);
  const tier = Math.floor((cost.toString().length - 1) / 3);
  const quantum = 1000n ** BigInt(tier) / 100n;
  return roundRatio(numerator, denominator * quantum) * quantum;
}

// Apply to each payout, never to balances or crafting costs.
export const scrapReward = (base: number) => Math.round(base * 1.5);
