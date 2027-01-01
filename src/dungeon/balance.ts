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

export const resourceGcdMs = { mana:1000, rage:800, energy:600 };
export const wizardBalance = { manaPerSpirit:5, fixedCostShare:0.5, referenceMana:200, calmMultiplier:0.5, calmDuration:8000 };
export const statusRules = {
  burn:{duration:6000,interval:1000}, freeze:{duration:10000},
  bleed:{duration:12000,interval:2000}, poison:{duration:15000,interval:1000},
  curse:{duration:18000,interval:2000},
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
    wisp:      { unlockCost: 100_000n, baseDps: 40n },
    golem:     { unlockCost: 100_000_000n, baseDps: 2_600n },
    treant:    { unlockCost: 100_000_000_000n, baseDps: 300_000n },
    skeleton:  { unlockCost: 100_000_000_000_000n, baseDps: 22_000_000n },
    fae:       { unlockCost: 100_000_000_000_000_000n, baseDps: 2_100_000_000n },
    demon:     { unlockCost: 100_000_000_000_000_000_000n, baseDps: 196_000_000_000n },
    dragon:    { unlockCost: 100_000_000_000_000_000_000_000n, baseDps: 17_200_000_000_000n },
  },
  bladeLevel: 100,
  lateEnhancementMultiplier: 4,
  bladeCostPercent: 150n,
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
  referenceReward: 15,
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

export const legacyThresholds = Array.from({length:12}, (_, i) => i ? 10 ** (i+1) : 0);
export const prestigeThreshold = (level: number): Echoes | undefined => Number.isSafeInteger(level) && level>=0 ? level===0 ? 0 : exactEchoes(10n ** BigInt(level+1)) : undefined;
export type Echoes = number | bigint;
export const exactEchoes = (value: bigint): Echoes =>
  value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(value) : value;
export const addEchoes = (left: Echoes, right: Echoes) => exactEchoes(BigInt(left) + BigInt(right));
export const prestigeLevel = (echoes: Echoes) => Math.max(0,BigInt(echoes).toString().length-2);
export function nextPrestigeMilestone(projected: Echoes) {
  const level = prestigeLevel(projected);
  const next = prestigeThreshold(level + 1);
  if (next === undefined) return undefined;
  const floor = BigInt(prestigeThreshold(level)!);
  const remaining = BigInt(next) - BigInt(projected);
  const percent = Number((BigInt(projected) - floor) * 10000n / (BigInt(next) - floor)) / 100;
  return { level: level + 1, next, remaining, percent };
}
// Old saves can retain feature access above their displayed milestone.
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

// Search from the coarsest decimal grid. At each precision prefer rounding up.
export function roundEconomyPrice(numerator: bigint, denominator = 1n) {
  if (numerator <= denominator) return numerator ? 1n : 0n;
  let unit = 10n ** BigInt((numerator / denominator).toString().length - 1);
  for (; unit >= 1n; unit /= 10n) {
    for (const step of [unit, unit / 2n]) {
      if (!step) continue;
      const priceUnit = denominator * step;
      const up = (numerator + priceUnit - 1n) / priceUnit * step;
      if (up * denominator * 100n <= numerator * 110n) return up;
      const down = up - step;
      if (down * denominator * 100n >= numerator * 95n) return down;
    }
  }
  return roundRatio(numerator, denominator);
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
