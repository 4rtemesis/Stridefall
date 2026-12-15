export const combatBalance = {
  offlineDamagePercent: 10,
  baseAttacksPerSecond: 0.5,
  hastePerLevel: 0.1,
  attributeCap: 50,
  manualRage: 0.5,
  baseAutoRage: 1,
  autoRagePerLevel: 0.5,
  baseRageCapacity: 100,
  rageCapacityPerPoint: 10,
  familiarDamagePercentPerPoint: 10,
  abilityPowerPercentPerPoint: 10,
  criticalMultiplier: 10,
  baseCriticalChance: 1,
  keenEdgeCritBonus: 10,
  ultimateMultiplier: 1000,
};

export const stepsPerCharge = 1000;

export const weaponBalance = {
  earlyPrices: [200n, 1500n],
  laterBasePrice: 18_500n,
  lateRank: 8,
  lateCostGrowth: { numerator: 49n, denominator: 20n },
};

export const familiarEconomy = {
  ratUnlockCost: 100n,
  secondTierUnlockCost: 1_800n,
  tierCostGrowth: 24n,
  latePrices: { elemental: 42_000_000_000n, demon: 25_000_000_000_000n, dragon: 2_500_000_000_000_000n },
  bladeLevel: 50,
  bladePercentPerLevel: 0.15,
  enhancementInvestmentPercent: 100n,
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
  requiredDungeons: 2,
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

export const legacyThresholds = [0, 10, 100, 800, 3000, 12000, 36000, 84000, 168000] as const;
export const prestigeThreshold = (level: number) => legacyThresholds[level] ?? Math.round(6000 * (level - 2) ** 2);
export const prestigeLevel = (echoes: number) => Math.max(legacyThresholds.filter(value => echoes >= value).length - 1, echoes >= prestigeThreshold(9) ? 2 + Math.floor(Math.sqrt(echoes / 6000)) : 0);
export const permanentPower = (echoes: number) => 1 + 3.5 * Math.sqrt(Math.min(100, echoes)) * Math.max(1, echoes / 100) ** 0.38;
export const dungeonDefense = (index: number) => index < 3 ? 1 : 3 + Math.round((index - 3) * 2.2);
export function encounterDefense(index: number, floor: number, kind: 'ordinary' | 'guardian' | 'boss') {
  const base = dungeonDefense(index);
  if (index < 3 || kind === 'ordinary') return base;
  // Odd floors are upgrade checks. The following guardian gives a little breathing room.
  return base * (kind === 'guardian' && floor % 2 === 1 ? 3 : 2);
}
export const autoCastLevel = 10;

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
