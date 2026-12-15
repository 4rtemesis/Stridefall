import { expeditionRules } from './expeditions.ts';
import { combatBalance, familiarEconomy, roundShopCost, roundRatio } from './balance.ts';

export const familiarLevelCap = 1000;
const enhancementLevels = Array.from({ length: familiarLevelCap / 10 }, (_, i) => (i + 1) * 10);
const namedLevels = [10, 20, 50, 100, 250, 500, 1000];
const recurringEnhancements = {
  rat: ['Swarm Frenzy', 'Plague Teeth', 'Burrow Ambush'],
  wisp: ['Ghostfire', 'Spectral Pulse', 'Lantern Flare'],
  skeleton: ['Rattling Charge', 'Barrow Blade', 'Grave Echo'],
  treant: ['Briar Lash', 'Splinterstorm', 'Bramble Grasp'],
  golem: ['Granite Knuckles', 'Fault Line', 'Quaking Stride'],
  elemental: ['Cinder Burst', 'Thunderhead', 'Lava Surge'],
  demon: ['Brimstone Lash', 'Hellfire Pact', 'Abyssal Grasp'],
  dragon: ['Cinder Fang', 'Molten Scales', 'Ashen Roar'],
};
const enhancementFactor = (level: number) => level % 100 === 0 ? 10 : level % 50 === 0 ? 6 : 2;
// Later familiars need a larger damage step to compete with exponential weapon damage.
const dpsByTier = [1, 12, 140, 1900, 30_000, 6_000_000, 1_500_000_000, 45_000_000_000];

export type FamiliarFamily = 'Beast' | 'Spirit' | 'Undead' | 'Nature' | 'Construct' | 'Elemental' | 'Demon' | 'Dragonkin';

const roster = [
  ['rat', 'Rat', 'Beast', '🐀', 2, ['Sharpened Fangs', 'Diseased Bite', 'Dire Mutation', 'Ravenous Hunger', 'Monstrous Growth', 'Ancient Bloodline', 'Rat King']],
  ['wisp', 'Wisp', 'Spirit', '✨', 3, ['Soul Spark', 'Phantom Light', 'Spirit Flame', 'Ethereal Surge', 'Astral Beacon', 'Veilfire', 'Eternal Light']],
  ['skeleton', 'Skeleton', 'Undead', '💀', 4, ['Honed Bones', 'Grave Steel', 'Marrow Curse', 'Bone Legion', 'Deathless Oath', 'Crypt Champion', 'Sovereign of Bones']],
  ['treant', 'Treant', 'Nature', '🌳', 5, ['Ironbark', 'Thorn Lash', 'Deep Roots', 'Wild Wrath', 'Ancient Canopy', 'Heartwood', 'Worldroot']],
  ['golem', 'Golem', 'Construct', '🗿', 8, ['Stone Fists', 'Runic Core', 'Iron Plating', 'Seismic Slam', 'Obsidian Frame', 'Titan Alloy', 'Living Monolith']],
  ['elemental', 'Elemental', 'Elemental', '🔥', 4, ['Kindling', 'Molten Core', 'Flame Spiral', 'Stormfire', 'Magma Heart', 'Primal Inferno', 'Cataclysm']],
  ['demon', 'Demon', 'Demon', '👹', 6, ['Hellclaws', 'Brimstone', 'Soul Rend', 'Abyssal Pact', 'Infernal Dominion', 'Nether Crown', 'Archdemon']],
  ['dragon', 'Dragon', 'Dragonkin', '🐉', 10, ['Razor Talons', 'Ember Breath', 'Scalefire', 'Wingstorm', 'Elder Flame', 'Wyrm Sovereign', 'Worldfire']],
] as const satisfies readonly (readonly [string, string, FamiliarFamily, string, number, readonly string[]])[];

export type FamiliarId = (typeof roster)[number][0];
export type FamiliarState = { level: number; enhancements: number[] };
export type FamiliarProgress = Partial<Record<FamiliarId, FamiliarState>>;
export type FamiliarHits = Partial<Record<FamiliarId, number>>;
export type PurchaseQuantity = 1 | 10 | 100 | 'max';

const latePrices: Partial<Record<FamiliarId, bigint>> = familiarEconomy.latePrices;
export const familiars = roster.map(([id, name, family, glyph, interval, names], index) => {
  const tierGrowth = familiarEconomy.tierCostGrowth;
  const unlockCost = index === 0 ? familiarEconomy.ratUnlockCost
    : latePrices[id] ?? familiarEconomy.secondTierUnlockCost * tierGrowth ** BigInt(index - 1);
  const baseDps = dpsByTier[index];
  let recurringRank = 0;
  // Each entry sums purchases from the unlock through that level.
  const totals = [0n];
  let numerator = unlockCost;
  let denominator = 1n;
  for (let level = 0; level < familiarLevelCap; level++) {
    totals.push(totals[level] + roundRatio(numerator, denominator));
    numerator *= familiarEconomy.levelCostGrowth.numerator;
    denominator *= familiarEconomy.levelCostGrowth.denominator;
  }
  return {
    id, name, family, glyph, interval, baseDps, unlockCost: roundShopCost(unlockCost), index,
    baseDamage: baseDps * interval,
    totals,
    enhancements: enhancementLevels.map(level => {
      let upgradeName: string = names[namedLevels.indexOf(level)];
      if (!upgradeName) {
        const themes = recurringEnhancements[id];
        const rank = 1 + Math.floor(recurringRank / themes.length);
        upgradeName = themes[recurringRank % themes.length] + (rank > 1 ? ' ' + rank : '');
        recurringRank++;
      }
      return { level, name: upgradeName, multiplier: enhancementFactor(level),
        cost: roundShopCost(roundRatio(totals[level] * familiarEconomy.enhancementInvestmentPercent, 100n)) };
    }),
  };
});

export type Familiar = (typeof familiars)[number];

export const bladeNames = {
  rat: 'Swarm Blade', wisp: 'Spirit Blade', skeleton: 'Bone Blade', treant: 'Thorn Blade',
  golem: 'Stone Blade', elemental: 'Flame Blade', demon: 'Infernal Blade', dragon: 'Dragon Blade',
};
export function bladeBonus(state?: FamiliarState) {
  return state?.enhancements.includes(familiarEconomy.bladeLevel) ? state.level * familiarEconomy.bladePercentPerLevel : 0;
}
export function weaponBonus(pets: FamiliarProgress) {
  return Object.values(pets).reduce((total, state) => total + bladeBonus(state), 0);
}

export function familiarDamageBonus(rank: number) {
  return rank * combatBalance.familiarDamagePercentPerPoint;
}

export function familiarBaseDamage(familiar: Familiar, state?: FamiliarState) {
  return (state?.enhancements ?? []).reduce((damage, level) => damage * BigInt(enhancementFactor(level)), BigInt(familiar.baseDamage));
}

export function familiarStats(familiar: Familiar, state?: FamiliarState, damageRank = 0) {
  const level = state?.level ?? 0;
  const base = familiarBaseDamage(familiar, state);
  const multiplier = Number(base / BigInt(familiar.baseDamage));
  const bonus = 100 + familiarDamageBonus(damageRank);
  const damage = Math.round(Number(base) * bonus / 100);
  const speed = level / familiar.interval;
  return { level, multiplier, damage, speed, dps: damage * speed };
}

export function familiarOffer(familiar: Familiar, level: number, quantity: PurchaseQuantity, essence: bigint, rank = 0) {
  const remaining = familiarLevelCap - level;
  if (!remaining) return { count: 0, cost: 0n, nextCost: 0n };
  const price = (count: number) => {
    const total = familiar.totals[level + count] - familiar.totals[level];
    const unlock = level === 0 ? familiar.totals[1] : 0n;
    const percent = 100 - Math.min(rank, expeditionRules.maxRank) * expeditionRules.discountPercent;
    return roundShopCost(unlock + roundRatio((total - unlock) * BigInt(percent), 100n));
  };
  const nextCost = price(1);
  let count = Math.min(remaining, quantity === 'max' ? remaining : quantity - level % quantity);
  if (quantity === 'max') {
    let low = 0;
    while (low < count) {
      const mid = Math.ceil((low + count) / 2);
      if (price(mid) <= essence) low = mid;
      else count = mid - 1;
    }
  }
  return { count, cost: price(count), nextCost };
}

// Accumulate in units of level × milliseconds so fractional swings do not drift.
export function advanceFamiliarAttacks(
  progress: FamiliarProgress, remainder: FamiliarHits, elapsedMs: number,
): FamiliarHits {
  const hits: FamiliarHits = {};
  for (const familiar of familiars) {
    const { id, interval } = familiar;
    const level = progress[id]?.level ?? 0;
    if (!level) continue;
    const total = (remainder[id] ?? 0) + elapsedMs * level;
    const intervalMs = interval * 1000;
    const count = Math.floor(total / intervalMs);
    remainder[id] = total % intervalMs;
    if (count) hits[id] = count;
  }
  return hits;
}
