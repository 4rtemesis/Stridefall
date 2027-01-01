import { familiarTypes } from './affinities.ts';
import { combatBalance, familiarEconomy, roundShopCost, roundEconomyPrice, roundRatio } from './balance.ts';

export const familiarLevelCap = 1000;
const enhancementLevels = [5, 10, ...Array.from({ length: 40 }, (_, i) => 25 * (i + 1))];
const namedLevels = [5, 10, 25, 50, 100, 250, 500];
const recurringEnhancements = {
  rat: ['Swarm Frenzy', 'Plague Teeth', 'Burrow Ambush'],
  wisp: ['Radiance', 'Sacred Pulse', 'Lantern Flare'],
  skeleton: ['Frozen Charge', 'Rime Blade', 'Winter Echo'],
  treant: ['Briar Lash', 'Splinterstorm', 'Bramble Grasp'],
  golem: ['Granite Knuckles', 'Fault Line', 'Quaking Stride'],
  fae: ['Prism Bolt', 'Glimmer Veil', 'Runic Spark'],
  demon: ['Umbral Lash', 'Midnight Pact', 'Abyssal Grasp'],
  dragon: ['Cinder Fang', 'Molten Scales', 'Ashen Roar'],
};
// One tier-specific milestone tunes mature roster shares without changing unlock payback.
const level75Multiplier = { rat: 2, wisp: 4, golem: 3, treant: 3, skeleton: 4, fae: 4, demon: 5, dragon: 5 };
const enhancementMultiplier = (id: FamiliarId, level: number) =>
  level < 25 || level % 25 !== 0 ? 2 : level < 75 ? 3 : level === 75 ? level75Multiplier[id] : familiarEconomy.lateEnhancementMultiplier;
export type FamiliarFamily = 'Beast' | 'Spirit' | 'Undead' | 'Fey' | 'Nature' | 'Construct' | 'Demon' | 'Dragonkin';

const roster = [
  ['rat', 'Rat', 'Beast', '🐀', 2, ['Sharpened Fangs', 'Diseased Bite', 'Dire Mutation', 'Ravenous Hunger', 'Monstrous Growth', 'Ancient Bloodline', 'Rat King']],
  ['wisp', 'Wisp', 'Spirit', '✨', 3, ['Sacred Spark', 'Hallowed Light', 'Spirit Flame', 'Ethereal Surge', 'Astral Beacon', 'Veilfire', 'Eternal Light']],
  ['golem', 'Golem', 'Construct', '🗿', 8, ['Stone Fists', 'Runic Core', 'Iron Plating', 'Seismic Slam', 'Obsidian Frame', 'Titan Alloy', 'Living Monolith']],
  ['treant', 'Treant', 'Nature', '🌳', 5, ['Ironbark', 'Thorn Lash', 'Deep Roots', 'Wild Wrath', 'Ancient Canopy', 'Heartwood', 'Worldroot']],
  ['skeleton', 'Skeleton', 'Undead', '💀', 4, ['Frostbound Bones', 'Rime Steel', 'Marrow Curse', 'Bone Legion', 'Deathless Oath', 'Crypt Champion', 'Sovereign of Bones']],
  ['fae', 'Fae', 'Fey', '🧚', 4, ['Glimmer', 'Rune Dance', 'Prism Spiral', 'Arcane Veil', 'Moonlit Court', 'Starweave', 'Prismatic Crown']],
  ['demon', 'Demon', 'Demon', '👹', 6, ['Shade Claws', 'Black Veil', 'Soul Rend', 'Abyssal Pact', 'Infernal Dominion', 'Nether Crown', 'Archdemon']],
  ['dragon', 'Dragon', 'Dragonkin', '🐉', 10, ['Razor Talons', 'Ember Breath', 'Scalefire', 'Wingstorm', 'Elder Flame', 'Wyrm Sovereign', 'Worldfire']],
] as const satisfies readonly (readonly [string, string, FamiliarFamily, string, number, readonly string[]])[];

export type FamiliarId = (typeof roster)[number][0];
export type FamiliarState = { level: number; enhancements: number[]; blade?: boolean; bladeRank?: number };
export type FamiliarProgress = Partial<Record<FamiliarId, FamiliarState>>;
export type FamiliarHits = Partial<Record<FamiliarId, number>>;
export type PurchaseQuantity = 1 | 10 | 100 | 'max';

export const familiars = roster.map(([id, name, family, glyph, interval, names], index) => {
  const { unlockCost, baseDps } = familiarEconomy.base[id];
  let recurringRank = 0;
  // Each entry sums purchases from the unlock through that level.
  const totals = [0n];
  let numerator = unlockCost;
  let denominator = 1n;
  for (let level = 0; level < familiarLevelCap; level++) {
    totals.push(totals[level] + roundRatio(numerator, denominator));
    const growth = level < 49 ? familiarEconomy.levelCostGrowth : familiarEconomy.lateLevelCostGrowth;
    numerator *= growth.numerator;
    denominator *= growth.denominator;
  }
  return {
    id, name, family, glyph, interval, baseDps:Number(baseDps), damageType: familiarTypes[id],
    range: ['rat', 'skeleton', 'golem', 'demon'].includes(id) ? 'melee' : 'ranged',
    unlockCost: roundShopCost(unlockCost), index,
    baseDamage: baseDps * BigInt(interval),
    totals,
    bladeCost: roundEconomyPrice(totals[familiarEconomy.bladeLevel] * familiarEconomy.bladeCostPercent,100n),
    enhancements: enhancementLevels.map(level => {
      let upgradeName: string = names[namedLevels.indexOf(level)];
      if (!upgradeName) {
        const themes = recurringEnhancements[id];
        const rank = 1 + Math.floor(recurringRank / themes.length);
        upgradeName = themes[recurringRank % themes.length] + (rank > 1 ? ' ' + rank : '');
        recurringRank++;
      }
      const required = BigInt(level);
      return { level, name: upgradeName, multiplier: enhancementMultiplier(id, level),
        cost: roundEconomyPrice(totals[level] * (required + 45n), required + 20n) };
    }),
  };
});

export type Familiar = (typeof familiars)[number];

// Existing saves may own later familiars with gaps in the roster.
export function shopFamiliars(progress: FamiliarProgress) {
  const next = familiars.find(f => !progress[f.id]?.level);
  return familiars.filter(f => f === next || progress[f.id]?.level);
}

export const bladeNames = {
  rat: 'Swarm Blade', wisp: 'Spirit Blade', skeleton: 'Bone Blade', treant: 'Thorn Blade',
  golem: 'Stone Blade', fae: 'Fae Blade', demon: 'Infernal Blade', dragon: 'Dragon Blade',
};
export const purchasedBladeRank = (state?: FamiliarState) => state?.bladeRank ?? (state?.blade ? 1 : 0);

export function nextBlade(familiar: Familiar, state?: FamiliarState) {
  const rank = purchasedBladeRank(state) + 1;
  const level = rank * familiarEconomy.bladeLevel;
  return level > familiarLevelCap ? undefined : { rank, level, cost: roundEconomyPrice(familiar.totals[level] * familiarEconomy.bladeCostPercent, 100n), unlocked: (state?.level ?? 0) >= level };
}

export function unmodifiedDps(familiar: Familiar, state?: FamiliarState) {
  return familiarBaseDamage(familiar, state) * BigInt(state?.level ?? 0) / BigInt(familiar.interval);
}

export const bladeEffects = {
  rat: { perRank: 1, description: 'chance to poison on auto-attacks' },
  wisp: { perRank: 10, description: 'resource generation' },
  golem: { perRank: 10, description: 'weapon damage' },
  treant: { perRank: 5, description: 'of familiar DPS on autos' },
  skeleton: { perRank: 0.5, description: 'crit multiplier' },
  fae: { perRank: 10, description: 'auto-attack speed' },
  demon: { perRank: 10, description: 'ability damage' },
  dragon: { perRank: 25, description: 'ultimate damage' },
};

export type BladeLoadout = { equippedBlade?: FamiliarId; familiars: FamiliarProgress };
export function bladeEffect(p: BladeLoadout, id: FamiliarId) {
  return p.equippedBlade === id ? purchasedBladeRank(p.familiars[id]) * bladeEffects[id].perRank : 0;
}

export function describeBlade(id: FamiliarId, rank: number) {
  const effect = bladeEffects[id];
  return (id === 'rat' ? '' : '+') + effect.perRank * rank +
    (id === 'skeleton' ? '\u00d7 ' : '% ') + effect.description;
}

export function familiarDamageBonus(rank: number) {
  return rank * combatBalance.familiarDamagePercentPerPoint;
}

export function familiarBaseDamage(familiar: Familiar, state?: FamiliarState) {
  return (state?.enhancements ?? []).reduce(
    (damage, level) => damage * BigInt(enhancementMultiplier(familiar.id, level)), familiar.baseDamage,
  );
}

export function familiarStats(familiar: Familiar, state?: FamiliarState, damageRank = 0) {
  const level = state?.level ?? 0;
  const base = familiarBaseDamage(familiar, state);
  const multiplier = Number(base / familiar.baseDamage);
  const bonus = 100 + familiarDamageBonus(damageRank);
  const damage = Math.round(Number(base) * bonus / 100);
  const speed = level / familiar.interval;
  return { level, multiplier, damage, speed, dps: damage * speed };
}

export function familiarOffer(familiar: Familiar, level: number, quantity: PurchaseQuantity, essence: bigint, _rank = 0) {
  const remaining = familiarLevelCap - level;
  if (!remaining) return { count: 0, cost: 0n, nextCost: 0n };
  const price = (count: number) => {
    const total = familiar.totals[level + count] - familiar.totals[level];
    return roundShopCost(total);
  };
  const nextCost = price(1);
  let count = Math.min(remaining, quantity === 'max' ? remaining : quantity - level % quantity);
  if (!level && quantity !== 'max' && price(count) > essence) count = 1;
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
  activeMs?: (id:FamiliarId)=>number,
): FamiliarHits {
  const hits: FamiliarHits = {};
  for (const familiar of familiars) {
    const { id, interval } = familiar;
    const level = progress[id]?.level ?? 0;
    const available=activeMs ? activeMs(id) : elapsedMs;
    if (!level || available<=0) {delete remainder[id];continue;}
    if (available<elapsedMs) delete remainder[id];
    const total = (remainder[id] ?? 0) + available * level;
    const intervalMs = interval * 1000;
    const count = Math.floor(total / intervalMs);
    remainder[id] = total % intervalMs;
    if (count) hits[id] = count;
  }
  return hits;
}
