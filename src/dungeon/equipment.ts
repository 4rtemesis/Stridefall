import { accessLevel, scrapReward } from './balance.ts';
import { colors, emptyDust, previousCosts, recipes, type Dust, type Puzzle, type Recipe } from './runes.ts';

export const warrior = { id: 'warrior', resource: 'Rage', armor: 'Plate' } as const;
export const attributeIds = ['damage', 'critical', 'haste', 'familiarDamage', 'abilityPower', 'autoRage'] as const;
const pairOrder = ['damage', 'critical', 'haste', 'autoRage', 'familiarDamage', 'abilityPower'] as const;
export type Attribute = typeof attributeIds[number];
export type Stats = Record<Attribute, number>;
export const emptyStats: Stats = { damage: 0, critical: 0, haste: 0, autoRage: 0, familiarDamage: 0, abilityPower: 0 };
export const armorSlots = ['helmet', 'chestguard', 'legguards', 'boots'] as const;
export const slots = [...armorSlots, 'ring', 'ring2'] as const;
export type Slot = typeof slots[number];
export const slotNames: Record<Slot, string> = { helmet: 'Head', chestguard: 'Chest', legguards: 'Legs', boots: 'Feet', ring: 'First ring', ring2: 'Second ring' };
export const maxRecipeRank = 10;
export const enchantingLevel = 3;
export const slotRequirement = (slot: Slot) => slot === 'ring' ? 4 : slot === 'ring2' ? 6 : 0;
export const rarities = ['common', 'uncommon', 'rare', 'epic'] as const;
export type Rarity = typeof rarities[number];
export const rarityColors = { common: '#525b58', uncommon: '#237243', rare: '#1463a0', epic: '#753eb0' };
export const slotIcons = { helmet: '♜', chestguard: '⛨', legguards: '♞', boots: '♟', ring: '○', ring2: '◎' };
export const gearBalance = {
  rarityDungeons: [1, 4, 7, 11],
  guardianDungeons: [1, 3, 6, 10],
  salvageFragments: 1,
  craftFragments: 4,
  scrapsPerFragment: 20,
  fragmentsPerUpgrade: 10,
  statMultiplier: { common: 1, uncommon: 1.8, rare: 3.06, epic: 4.896 },
  baseCraftCost: { boots: 20, helmet: 30, legguards: 40, chestguard: 50, ring: 40, ring2: 40 },
  craftMultiplier: { common: 1, uncommon: 3, rare: 8, epic: 20 },
  scrapDrops: { common: [1, 2], uncommon: [4, 5], rare: [9, 12], epic: [18, 24] },
  armorPoints: { boots: 2, helmet: 3, legguards: 4, chestguard: 6 },
  scrapValue: {
    common: { boots: 2, helmet: 3, legguards: 4, chestguard: 5 },
    uncommon: { boots: 6, helmet: 8, legguards: 10, chestguard: 12 },
    rare: { boots: 15, helmet: 20, legguards: 25, chestguard: 30 },
    epic: { boots: 30, helmet: 45, legguards: 60, chestguard: 75 },
  },
  budgets: { set: 5 },
  loot: { ordinary: { drop: 2 }, guardian: { drop: 50 }, boss: { drop: 100 } },
};
export const sets = {
  assassin: ['damage', 'critical', 'critical', 'Character crits deal 15× damage and supercrits deal 30×.'],
  stormbringer: ['damage', 'haste', 'haste', 'Tap and automatic attacks have a 10% chance to chain another attack.'],
  bloodreaver: ['damage', 'autoRage', 'damage', 'Taps spend 1 rage before generation to deal double damage.'],
  commander: ['damage', 'familiarDamage', 'damage', 'Every ten physical taps triggers each unlocked familiar.'],
  spellblade: ['damage', 'abilityPower', 'damage', 'Manual damaging abilities add five taps of damage.'],
  duelist: ['critical', 'haste', 'haste', 'Consecutive automatic critical hits double their multiplier up to five hits.'],
  ravager: ['critical', 'autoRage', 'autoRage', 'Critical taps and automatic attacks generate double rage.'],
  wildstalker: ['critical', 'familiarDamage', 'critical', 'Familiars inherit half your critical chance.'],
  spellweaver: ['critical', 'abilityPower', 'abilityPower', 'A damaging ability that crits repeats once.'],
  berserker: ['haste', 'autoRage', 'autoRage', 'Taps add 10% of base automatic rage generation.'],
  beastmaster: ['haste', 'familiarDamage', 'familiarDamage', 'After 30 seconds without tapping, auto and familiar damage doubles.'],
  chronomancer: ['haste', 'abilityPower', 'haste', 'Automatic attacks shave 0.5 seconds off ability cooldowns.'],
  soulbinder: ['autoRage', 'familiarDamage', 'familiarDamage', 'Familiar attacks generate 10% of automatic attack rage.'],
  channeler: ['autoRage', 'abilityPower', 'autoRage', 'Abilities cast at maximum rage are twice as effective.'],
  overlord: ['familiarDamage', 'abilityPower', 'abilityPower', 'Each unlocked familiar adds 10% chance for an ability to repeat once.'],
} as const satisfies Record<string, readonly [Attribute, Attribute, Attribute, string]>;
export type SetId = keyof typeof sets;
const setIds = Object.keys(sets) as SetId[];
export const setBalance = {
  assassinCrit: 15, chainChance: 0.1, bloodCost: 1, bloodDamage: 2, commanderTaps: 10,
  fractionalRage: 0.1, idleMs: 30_000, idleDamage: 2, familiarCrit: 0.5, streakCap: 5,
  ravagerRage: 2, spellbladeTaps: 5, cooldownMs: 500, channelerPower: 2,
  archonCost: 2, archonPower: 3, councilChance: 0.1,
};
export const title = (name: string) => name[0].toUpperCase() + name.slice(1);
const motifs: Record<Attribute, string> = {
  damage: 'Iron', critical: 'Falcon', haste: 'Gale', autoRage: 'Ember',
  familiarDamage: 'Wildheart', abilityPower: 'Runic',
};
export const rings = {
  hunter: { name: 'Last Light', rarity: 'common', description: '+20% damage below 20% enemy HP.' },
  gleaner: { name: 'Gilded Thread', rarity: 'common', description: 'Gain 5% more Essence from damage.' },
  fortune: { name: 'Lucky Find', rarity: 'uncommon', description: 'Ordinary enemies drop gear 50% more often (2% → 3%).' },
  dawn: { name: 'First Light', rarity: 'uncommon', description: 'Deal 25% more damage above 80% enemy HP.' },
  hemorrhage: { name: 'Crimson Echo', rarity: 'epic', description: 'Deal 25% more damage per active Bleed, up to 75%.' },
  caller: { name: 'Packcaller', rarity: 'rare', description: 'Each familiar hit adds 0.5% of tap damage.' },
  well: { name: 'Deep Well', rarity: 'rare', description: 'Critical manual and automatic hits generate 3 extra rage.' },
  comet: { name: 'Falling Star', rarity: 'epic', description: 'Ultimates deal double damage against final bosses.' },
  archon: { name: 'Archon', rarity: 'epic', description: 'Fixed-cost abilities cost twice as much rage and are three times as effective. Excludes Terminate.' },
} as const;
export type Ring = keyof typeof rings;
export type Item = { id: string; name: string; slot: Slot; rarity: Rarity; stats: Partial<Stats>; retired?: boolean; ring?: Ring; set?: SetId; classId: typeof warrior.id; armor: typeof warrior.armor };
const pureEpicNames: Record<Attribute, string> = {
  damage: 'Mountainbreaker', critical: 'Hawkeye', haste: 'Tempest', autoRage: 'Heartfire',
  familiarDamage: 'Packwarden', abilityPower: 'Runemaster',
};
const rareSetNames: Record<SetId, string> = {
  assassin: 'Cutthroat', stormbringer: 'Windstriker', bloodreaver: 'Sanguine', commander: 'Vanguard',
  spellblade: 'Runekeeper', duelist: 'Fencer', ravager: 'Crusher', wildstalker: 'Wildpaw',
  spellweaver: 'Glyphweaver', berserker: 'Reaver', beastmaster: 'Beastwarden', chronomancer: 'Timekeeper',
  soulbinder: 'Soulbond', channeler: 'Conduit', overlord: 'Warleader',
};
const rareSetBonuses: Record<SetId, readonly [Attribute, number]> = {
  assassin: ['critical', 2], stormbringer: ['haste', 2], bloodreaver: ['damage', 2], commander: ['familiarDamage', 2],
  spellblade: ['abilityPower', 2], duelist: ['critical', 2], ravager: ['autoRage', 2], wildstalker: ['familiarDamage', 2],
  spellweaver: ['abilityPower', 2], berserker: ['haste', 2], beastmaster: ['familiarDamage', 2], chronomancer: ['haste', 2],
  soulbinder: ['autoRage', 2], channeler: ['autoRage', 2], overlord: ['abilityPower', 2],
};
const rarePairs = new Map(setIds.map(id => [sets[id].slice(0, 2).join('-'), id]));
const armor = armorSlots.flatMap(slot => {
  const make = (rarity: Rarity, key: string, prefix: string, stats: Partial<Stats>, set?: SetId): Item =>
    ({ id: [rarity, slot, key].join('/'), name: prefix + ' ' + title(slot), slot, rarity, stats, set: slotRequirement(slot) === 0 ? set : undefined, classId: warrior.id, armor: warrior.armor });
  const common = gearBalance.armorPoints[slot];
  const uncommonDual = common * gearBalance.statMultiplier.uncommon;
  const rareDual = common * gearBalance.statMultiplier.rare;
  const epicDual = common * gearBalance.statMultiplier.epic;
  const split = (budget: number, count: number) => Array.from({ length: count }, (_, index) => {
    const base = Math.floor(budget / count);
    return Math.round(budget) - base * count > index ? base + 1 : base;
  });
  return [
    ...attributeIds.map(stat => make('common', stat, motifs[stat], { [stat]: common })),
    ...attributeIds.map(stat => make('uncommon', stat, 'Fine ' + motifs[stat], { [stat]: Math.round(uncommonDual * 0.8) })),
    ...pairOrder.flatMap((a, index) => pairOrder.slice(index + 1).map(b => {
      const values = split(uncommonDual, 2);
      return make('uncommon', a + '-' + b, motifs[a] + '-' + motifs[b], { [a]: values[0], [b]: values[1] });
    })),
    ...attributeIds.map(stat => make('rare', stat, 'Tempered ' + motifs[stat], { [stat]: Math.round(rareDual * 0.8) })),
    ...setIds.map(set => {
      const [a, b] = sets[set];
      const values = split(rareDual, 2);
      return make('rare', a + '-' + b, rareSetNames[set], { [a]: values[0], [b]: values[1] });
    }),
    ...[make('rare', 'all-round', 'Polychrome', Object.fromEntries(split(rareDual * 1.2, 6).map((value, index) => [pairOrder[index], value])))],
    ...attributeIds.map(stat => make('epic', 'pure-' + stat, pureEpicNames[stat], { [stat]: Math.round(epicDual * 0.9) })),
    ...setIds.map(set => {
      const [a, b] = sets[set];
      const values = split(epicDual, 2);
      return make('epic', set, title(set), { [a]: values[0], [b]: values[1] }, set);
    }),
    ...[make('epic', 'all-round', 'Adamant Concord', Object.fromEntries(split(epicDual * 1.2, 6).map((value, index) => [pairOrder[index], value])))],
  ];
});
const retiredSets = ['destroyer', 'warlord', 'executioner', 'juggernaut', 'summoner', 'archon'] as const;
const retiredSetItems: Item[] = armorSlots.flatMap(slot => retiredSets.map(set => ({
  id: `epic/${slot}/${set}`, name: `${title(set)} ${title(slot)} (retired)`, slot, rarity: 'epic' as Rarity,
  stats: {}, retired: true, classId: warrior.id, armor: warrior.armor,
})));
const retiredArmor = armorSlots.flatMap(slot => {
  const retired = (rarity: Rarity, key: string): Item => ({
    id: [rarity, slot, key].join('/'), name: 'Legacy Titan ' + title(slot) + ' (retired)',
    slot, rarity, stats: {}, retired: true, classId: warrior.id, armor: warrior.armor,
  });
  return [
    ...rarities.filter(r => r !== 'epic').map(r => retired(r, 'maxRage')),
    ...pairOrder.map(stat => retired('rare', ['abilityPower', 'familiarDamage'].includes(stat)
      ? 'maxRage-' + stat : stat + '-maxRage')),
  ];
});
export const items: Item[] = [...armor, ...Object.entries(rings).map(([key, effect]): Item => ({ id: 'ring/' + key, name: effect.name, slot: 'ring', rarity: effect.rarity, stats: {}, ring: key as Ring, classId: warrior.id, armor: warrior.armor }))];
// Version 22 used the set name instead of the original stat-pair key.
export function canonicalArmorId(id: string) {
  const [rarity, slot, key] = id.split('/');
  if (rarity !== 'rare' || !setIds.includes(key as SetId)) return id;
  return [rarity, slot, sets[key as SetId].slice(0, 2).join('-')].join('/');
}
export const itemById = new Map([...items, ...retiredSetItems, ...retiredArmor].map(item => [item.id, item]));
// If both keys exist with distinct upgrades, keep both inspectable.
for (const slot of armorSlots) for (const set of setIds) {
  const id = 'rare/' + slot + '/' + set;
  itemById.set(id, { ...itemById.get(canonicalArmorId(id))!, id });
}
// Retired accessories remain inspectable, protected, and salvageable at their original rarity.
export function catalogItem(id: string) {
  const base = id.split('#')[0];
  if (base !== id) {
    const item = itemById.get(base);
    return item && { ...item, id };
  }
  const current = itemById.get(id);
  if (current) return current;
  const [rarity, slot, key] = id.split('/');
  if (!['hands', 'necklace', 'ring', 'trinket'].includes(slot)) return;
  const template = itemById.get(rarity + '/helmet/' + key);
  if (!template) return;
  return { ...template, id, name: template.name.replace(/Helmet$/, title(slot)) + ' (legacy)', set: undefined, retired: true };
}

// Rare sets share the motif across slots, including items in existing saves.
export const rareSet = (item: Item) => item.rarity === 'rare' && !item.retired
  ? rarePairs.get(canonicalArmorId(item.id.split('#')[0]).split('/')[2]) : undefined;
export const rareBonus = (item: Item) => {
  const set = rareSet(item);
  if (!set) return [] as const;
  const bonus = rareSetBonuses[set];
  return [[bonus[0], bonus[1]]] as const;
};

export type Enchantment = { stat: Attribute; level: number };
export type OwnedItem = { copies?: number; rank: number; variation?: number; recipe?: Recipe; recipeRank?: number; invested?: Partial<Dust>; enchantment?: Enchantment; locked?: boolean; isNew?: boolean };
export const fragmentRarities = rarities.filter(rarity => rarity !== 'common');
export type Fragments = Record<typeof fragmentRarities[number], number>;
const fragmentLoot = (rarity: Rarity, count: number) =>
  rarity === 'common' ? {} : { fragments: { [rarity]: count } };
export const emptyFragments = (): Fragments => ({ uncommon: 0, rare: 0, epic: 0 });
export const portraits = ['ember', 'frost', 'thorn', 'dusk'] as const;
export type Portrait = typeof portraits[number];
export type AutoSalvage = { duplicates: boolean; rarities: Rarity[] };
export const defaultAutoSalvage: AutoSalvage = { duplicates: true, rarities: [] };
export type Gear = { autoSalvage?: AutoSalvage; discovered?: string[]; scrapRemainder?: number; portrait?: Portrait; forgeRevision?: number; fragments: Fragments; retainedLevel?: number; legacyRing?: boolean; retainedFirstRing?: boolean; retainedExpeditions?: boolean; runes: Dust; puzzle?: Puzzle; sequence: number; firstGuardian?: boolean; dust: number; prestigeLevel: number; owned: Record<string, OwnedItem>; equipped: Partial<Record<Slot, string>>; scraps: number; highestDungeon: number };
export const startGear = (prestigeLevel = 0): Gear => ({ fragments: emptyFragments(), runes: emptyDust(), sequence: 0, dust: 0, prestigeLevel, owned: {}, equipped: {}, scraps: 0, highestDungeon: 1 });
const rarityTier = (dungeon: number, ordinary = true) => (ordinary ? gearBalance.rarityDungeons : gearBalance.guardianDungeons).filter(threshold => dungeon >= threshold).length - 1;
const randomIndex = (length: number, random: () => number) => Math.min(length - 1, Math.floor(random() * length));
export const itemStats = (item: Item, rank: number, variation = 0) => attributeIds.flatMap(stat => {
  const base = item.stats[stat];
  const shift = item.set ? variation * (sets[item.set][0] === stat ? 1 : -1) : 0;
  return base ? [[stat, Math.round((base + shift) * (100 + 10 * rank) / 100)] as const] : [];
});
export function ownedItemStats(item: Item, owned: OwnedItem) {
  const factor = owned.recipe === 'empowered' ? recipes.empowered.value * (owned.recipeRank ?? 1) : 0;
  return itemStats(item, owned.rank, owned.variation).map(([stat,n]) => [stat, Math.round(n*(100+factor)/100)] as const);
}
export function compatibleRecipe(item: Item, id: Recipe) {
  return id !== 'empowered' || Object.values(item.stats).some(Boolean);
}
function investedDust(owned: OwnedItem, color: keyof Dust) {
  if (owned.invested) return owned.invested[color] ?? 0;
  return owned.recipe ? (recipes[owned.recipe].cost[color] ?? 0) * (owned.recipeRank ?? 1) : 0;
}
export function migrateRecipes(gear: Gear): Gear {
  const owned = {...gear.owned}, runes = {...gear.runes};
  for (const [id, entry] of Object.entries(owned)) {
    if (!entry.recipe || !previousCosts[entry.recipe]) continue;
    const invested: Partial<Dust> = {};
    for (const color of colors) {
      const cost = (previousCosts[entry.recipe][color] ?? 0) * (entry.recipeRank ?? 1);
      if (cost) invested[color] = cost;
      if (!recipes[entry.recipe]) runes[color] += cost;
    }
    if (recipes[entry.recipe]) owned[id] = {...entry, invested};
    else {
      const {recipe: _old, recipeRank: _rank, ...rest} = entry;
      owned[id] = rest;
    }
  }
  return {...gear, owned, runes};
}
export function scrapIncome(gear: Gear, amount: number) {
  const points = Math.max(0,amount) * recipes.scavenger.value * (equippedBonuses(gear).effects.scavenger ?? 0) + (gear.scrapRemainder ?? 0);
  return { scraps: gear.scraps + amount + Math.floor(points/100), ...(points > 0 && {scrapRemainder:points%100}) };
}
export const slotUnlocked = (gear: Gear, slot: Slot) =>
  accessLevel(gear) >= slotRequirement(slot) || (slot === 'ring' && !!gear.retainedFirstRing) || (slot === 'ring2' && !!gear.legacyRing);
const bonusCache = new WeakMap<Gear, ReturnType<typeof computeBonuses>>();
export function equippedBonuses(gear: Gear) {
  const cached = bonusCache.get(gear);
  if (cached) return cached;
  const value = computeBonuses(gear);
  bonusCache.set(gear, value);
  return value;
}
function computeBonuses(gear: Gear) {
  const stats = { ...emptyStats };
  const effects: Partial<Record<Recipe, number>> = {};
  const ringEffects = new Set<Ring>();
  const counts: Partial<Record<SetId, number>> = {};
  const rareCounts = new Map<string, number>();
  let active: SetId | undefined;
  for (const slot of slots) {
    const id = gear.equipped[slot];
    const item = id && catalogItem(id);
    if (!item || !gear.owned[item.id] || !slotUnlocked(gear, slot)) continue;
    if (item.ring) ringEffects.add(item.ring);
    const recipe = gear.owned[item.id].recipe;
    if (recipe) {
      const rank = gear.owned[item.id].recipeRank ?? 1;
      effects[recipe] = (effects[recipe] ?? 0) + rank;
      if (recipe === 'harmony') for (const stat of attributeIds) stats[stat] += rank * recipes.harmony.value;
    }
    const enchantment = gear.owned[item.id].enchantment;
    if (enchantment) stats[enchantment.stat] += enchantment.level;
    for (const [stat, value] of ownedItemStats(item, gear.owned[item.id])) stats[stat] += value;
    const motif = rareSet(item);
    if (motif) {
      const count = (rareCounts.get(motif) ?? 0) + 1;
      rareCounts.set(motif, count);
      if (count === 2) for (const [stat, value] of rareBonus(item)) stats[stat] += value;
    }
    if (item.set) {
      const count = (counts[item.set] ?? 0) + 1;
      counts[item.set] = count;
      if (count === 2) stats[sets[item.set][2]] += gearBalance.budgets.set;
      if (count === 4) active = item.set;
    }
  }
  return { stats, counts, rareCounts, active, effects, rings: ringEffects };
}

const pools = rarities.map(rarity => items.filter(item => item.rarity === rarity && !item.retired));
export type CraftTarget = { slot: Slot; rarity: Rarity };
export const rarityUnlocked = (gear: Gear, rarity: Rarity) => rarities.includes(rarity) && rarities.indexOf(rarity) <= rarityTier(gear.highestDungeon);
export type FragmentTier = keyof Fragments;
export function conversionOffer(gear: Gear, destination: FragmentTier) {
  const index = fragmentRarities.indexOf(destination);
  const source = index > 0 ? fragmentRarities[index - 1] : 'scraps';
  const cost = source === 'scraps' ? gearBalance.scrapsPerFragment : gearBalance.fragmentsPerUpgrade;
  const available = source === 'scraps' ? gear.scraps : gear.fragments[source];
  const unlocked = index >= 0 && rarityUnlocked(gear, destination);
  return { source, cost, available, unlocked, max: unlocked ? Math.floor(available / cost) : 0 } as const;
}

// The caller chooses only the output. The source and cost always come from the current tier order.
export function convertFragments(gear: Gear, destination: FragmentTier, count: number, revision: number) {
  if (revision !== (gear.forgeRevision ?? 0) || !Number.isSafeInteger(count) || count < 1) return gear;
  const { source, available, cost, unlocked, max } = conversionOffer(gear, destination);
  const total = gear.fragments[destination] + count;
  if (!unlocked || count > max || !Number.isSafeInteger(available) || !Number.isSafeInteger(total)) return gear;
  const fragments = { ...gear.fragments, [destination]: total };
  let scraps = gear.scraps;
  if (source === 'scraps') scraps -= count * cost;
  else fragments[source] -= count * cost;
  return { ...gear, fragments, scraps, forgeRevision: revision + 1 };
}

function craftPool(gear: Gear, target: CraftTarget) {
  const slot = target.slot === 'ring2' ? 'ring' : target.slot;
  if (!slotUnlocked(gear, target.slot) || !rarityUnlocked(gear, target.rarity)) return [];
  const pool = pools[rarities.indexOf(target.rarity)].filter(item => item.slot === slot);
  const owned = new Set(Object.keys(gear.owned).map(baseItemId));
  const missing = pool.filter(item => !owned.has(item.id));
  return missing.length ? missing : pool;
}
export const craftCost = (target: CraftTarget) => gearBalance.baseCraftCost[target.slot] * gearBalance.craftMultiplier[target.rarity];
export const fragmentCost = (rarity: Rarity) => rarity === 'common' ? 0 : gearBalance.craftFragments;
export function craftIssue(gear: Gear, target: CraftTarget) {
  if (!slots.includes(target.slot) || !rarityUnlocked(gear, target.rarity) || !slotUnlocked(gear, target.slot)) return 'Locked recipe';
  if (!craftPool(gear, target).length) return 'No matching recipe';
  if (!Number.isSafeInteger(gear.scraps) || (target.rarity !== 'common' && !Number.isSafeInteger(gear.fragments[target.rarity]))) return 'Invalid balance';
  const scraps = craftCost(target) - gear.scraps;
  const fragments = target.rarity === 'common' ? 0 : fragmentCost(target.rarity) - gear.fragments[target.rarity];
  const shortfall = [scraps > 0 && scraps + ' scraps', fragments > 0 && fragments + (fragments === 1 ? ' fragment' : ' fragments')].filter(Boolean);
  return shortfall.length ? 'Need ' + shortfall.join(' + ') : '';
}
export const canCraft = (gear: Gear, target: CraftTarget) => !craftIssue(gear, target);
export type Loot = { variation?: number; salvaged?: string; salvageScraps?: number; id?: string; scraps: number; duplicate?: boolean; fragments?: Partial<Fragments> };
export function rollLoot(gear: Gear, kind: keyof typeof gearBalance.loot, random: () => number, dungeon = gear.highestDungeon, floor = 2, previewNext = false): Loot {
  const tutorialFloor = dungeon === 1 && floor === 1;
  const ordinary = kind === 'ordinary';
  if (tutorialFloor && ordinary) return { scraps: 0 };
  const tier = Math.max(rarityTier(dungeon, ordinary), previewNext ? rarityTier(dungeon+1) : 0);
  const rarity = rarities[tier];
  const [low, high] = gearBalance.scrapDrops[rarity];
  if (kind === 'guardian' && random() >= gearBalance.loot.guardian.drop / 100) {
    const values = Object.values(gearBalance.scrapValue[rarity]);
    return { scraps: scrapReward(values[randomIndex(values.length, random)]), ...fragmentLoot(rarity, 1) };
  }
  const scraps = kind === 'guardian' || (ordinary && random() >= 0.12) ? 0 : scrapReward(low + randomIndex(high - low + 1, random));
  if (ordinary) {
    const drop = gearBalance.loot.ordinary.drop * (equippedBonuses(gear).rings.has('fortune') ? 1.5 : 1);
    if (random() >= drop / 100) return { scraps };
  }
  let pool = pools[tier].filter(item => slotUnlocked(gear,item.slot));
  if (tutorialFloor && kind === 'guardian' && !gear.firstGuardian) {
    const armor = pool.filter(item => !item.ring);
    const missing = armor.filter(item => !gear.owned[item.id]);
    pool = missing.length ? missing : armor;
  }
  const item = pool[randomIndex(pool.length, random)];
  if (!item) return { scraps };
  return resolveDrop(gear, item, kind === 'boss' ? { scraps, ...fragmentLoot(rarity, 1) } : { scraps });
}
export function addFragments(current: Fragments, delta?: Partial<Fragments>): Fragments {
  if (!delta) return current;
  const next = { ...current };
  for (const rarity of fragmentRarities) next[rarity] += delta[rarity] ?? 0;
  return next;
}
export const baseItemId = (id: string) => canonicalArmorId(id.split('#')[0]);

// Only the incoming, unmodified copy can be salvaged. Existing inventory is read-only here.
function resolveDrop(gear: Gear, item: Item, rewards: Loot, variation = 0, crafted = false): Loot {
  const settings = gear.autoSalvage ?? defaultAutoSalvage;
  const copies = Object.entries(gear.owned).filter(([id]) => baseItemId(id) === item.id);
  const known = copies.length > 0 || gear.discovered?.includes(item.id);
  const candidate = Object.fromEntries(itemStats(item, 0, variation));
  const duplicate = copies.some(([, owned]) => {
    const stats = Object.fromEntries(ownedItemStats(item, owned));
    return attributeIds.every(stat => (stats[stat] ?? 0) >= (candidate[stat] ?? 0));
  });
  const rarityMatch = !crafted && settings.rarities.includes(item.rarity) && (!copies.length || duplicate);
  if (known && slotUnlocked(gear, item.slot) && ((settings.duplicates && duplicate) || rarityMatch)) {
    const scraps = rewards.scraps + salvageYield(item);
    const salvageScraps = scrapIncome(gear, scraps).scraps - scrapIncome(gear, rewards.scraps).scraps;
    return { ...rewards, salvaged: item.id, duplicate, scraps, salvageScraps,
      ...(item.rarity !== 'common' && { fragments: { ...rewards.fragments,
        [item.rarity]: (rewards.fragments?.[item.rarity] ?? 0) + gearBalance.salvageFragments } }) };
  }
  const stack = copies.find(([id, owned]) => !owned.rank && !owned.recipe && !owned.enchantment &&
    !owned.locked && !Object.values(gear.equipped).includes(id) && (owned.variation ?? 0) === variation);
  let id = stack?.[0] ?? item.id;
  if (!stack) {
    for (let suffix = 1; gear.owned[id]; suffix++) id = item.id + '#' + suffix;
  }
  return { ...rewards, id, ...(variation && { variation }) };
}

export function collect(gear: Gear, loot: Loot): Gear {
  const income = { ...gear, fragments: addFragments(gear.fragments, loot.fragments), ...scrapIncome(gear, loot.scraps) };
  if (!loot.id) return income;
  const id = baseItemId(loot.id);
  const discovered = gear.discovered ?? [...new Set(Object.keys(gear.owned).map(baseItemId))];
  const owned = gear.owned[loot.id];
  const item = owned ? { ...owned, copies: (owned.copies ?? 1) + 1 } :
    { rank: 0, isNew: true, ...(loot.variation && { variation: loot.variation }) };
  return { ...income, discovered: discovered.includes(id) ? discovered : [...discovered, id], owned: { ...gear.owned, [loot.id]: item } };
}
export function markGearSeen(gear: Gear, ids: string[]): Gear {
  const fresh = ids.filter(id => gear.owned[id]?.isNew);
  if (!fresh.length) return gear;
  const owned = { ...gear.owned };
  for (const id of fresh) {
    const { isNew: _seen, ...item } = owned[id];
    owned[id] = item;
  }
  return { ...gear, owned };
}
export function craft(gear: Gear, target: CraftTarget, random = Math.random) {
  const cost = craftCost(target);
  if (!canCraft(gear, target)) return { gear };
  const pool = craftPool(gear, target);
  const item = pool[randomIndex(pool.length, random)];
  if (!item) return { gear };
  const paid = { ...gear, scraps: gear.scraps - cost, fragments: addFragments(gear.fragments,
    fragmentLoot(target.rarity, -fragmentCost(target.rarity)).fragments), forgeRevision: (gear.forgeRevision ?? 0) + 1 };
  const loot = resolveDrop(paid, item, { scraps: 0 }, item.set ? randomIndex(3, random) - 1 : 0, true);
  const crafted = collect(paid, loot);
  return { gear: crafted, id: loot.id, salvaged: loot.salvaged, scraps: crafted.scraps - paid.scraps, fragments: loot.fragments };
}
export type GearAction = 'disenchant' | 'equip' | 'unequip' | 'salvage' | 'lock' | { ringSlot: 'ring' | 'ring2' } | { recipe: Recipe; previous?: Recipe };
export function salvageYield(item: Item) {
  const slot = item.slot === 'ring' || item.slot === 'ring2' ? 'legguards' : item.slot;
  return scrapReward(gearBalance.scrapValue[item.rarity][slot]);
}
export function scrapWispReward(gear: Gear, random: () => number) {
  const [low, high] = gearBalance.scrapDrops[rarities[rarityTier(gear.highestDungeon)]];
  return scrapReward(2 * low + randomIndex(3 * high - 2 * low + 1, random));
}

export function inventoryStatValue(gear:Gear,item:Item,stat:Attribute){
  const owned=gear.owned[item.id];
  if(!owned) return 0;
  return (ownedItemStats(item,owned).find(([key])=>key===stat)?.[1]??0)
    +(owned.enchantment?.stat===stat?owned.enchantment.level:0)
    +(owned.recipe==='harmony'?(owned.recipeRank??1)*recipes.harmony.value:0);
}
export function inventoryItems(gear: Gear, slot?: Slot, rarity?: Rarity, stats:Attribute[]=[]) {
  const equipped = new Set(Object.values(gear.equipped));
  const target = slot === 'ring2' ? 'ring' : slot;
  return Object.keys(gear.owned).flatMap(id => {
    const item = catalogItem(id);
    return item && !equipped.has(id) && (!target || item.slot === target) && (!rarity || item.rarity === rarity) && (!stats.length || stats.some(stat=>inventoryStatValue(gear,item,stat)>0)) ? [item] : [];
  });
}

export type SalvageSelection = Record<string, number>;

export function salvagePreview(gear: Gear, inventory: Item[]) {
  const selection: SalvageSelection = {};
  const fragments = emptyFragments();
  let count = 0, scraps = 0;
  for (const item of inventory) {
    const owned = gear.owned[item.id];
    if (!owned || owned.locked || Object.values(gear.equipped).includes(item.id) || !slotUnlocked(gear, item.slot)) continue;
    const copies = owned.copies ?? 1;
    selection[item.id] = copies;
    count += copies;
    if (item.rarity !== 'common') fragments[item.rarity] += copies * gearBalance.salvageFragments;
    scraps += copies * salvageYield(item);
  }
  return { selection, count, scraps: scrapIncome(gear,scraps).scraps - gear.scraps, fragments };
}

// Recheck protection in the save transaction and cap each stack at the confirmed count.
export function salvageSelected(gear: Gear, selection: SalvageSelection): Gear {
  const owned = { ...gear.owned };
  const fragments = { ...gear.fragments };
  let scraps = 0;
  for (const item of inventoryItems(gear)) {
    const entry = owned[item.id];
    const requested = selection[item.id];
    if (!Number.isSafeInteger(requested) || requested <= 0 || entry.locked || !slotUnlocked(gear, item.slot)) continue;
    const copies = entry.copies ?? 1;
    const sold = Math.min(copies, requested);
    if (item.rarity !== 'common') fragments[item.rarity] += sold * gearBalance.salvageFragments;
    scraps += sold * salvageYield(item);
    if (sold === copies) delete owned[item.id];
    else owned[item.id] = { ...entry, copies: copies - sold };
  }
  return scraps ? { ...gear, owned, ...scrapIncome(gear,scraps), fragments } : gear;
}

export function changeGear(gear: Gear, action: GearAction, id: string): Gear {
  const item = catalogItem(id);
  const owned = gear.owned[id];
  if (!item || !owned || (item.retired && action !== 'salvage' && action !== 'lock') || !slotUnlocked(gear, item.slot)) return gear;
  const worn = slots.find(s => gear.equipped[s] === id);
  const equipped = !!worn;
  if (typeof action === 'object' && 'ringSlot' in action) {
    if (!item.ring || !slotUnlocked(gear, action.ringSlot) || worn === action.ringSlot) return gear;
    const equipped = { ...gear.equipped };
    if (worn) delete equipped[worn];
    equipped[action.ringSlot] = id;
    return { ...gear, equipped };
  }
  if (action === 'equip') return equipped ? gear : { ...gear, equipped: { ...gear.equipped, [item.slot]: id } };
  if (action === 'unequip') return equipped ? { ...gear, equipped: { ...gear.equipped, [worn!]: undefined } } : gear;
  if (action === 'disenchant') {
    if (!equipped || accessLevel(gear) < enchantingLevel || (!owned.recipe && !owned.enchantment)) return gear;
    const runes = { ...gear.runes };
    if (owned.recipe) for (const color of colors) {
      const amount = investedDust(owned,color);
      runes[color] += Math.floor(amount / 2);
    }
    const { recipe: _recipe, recipeRank: _rank, invested: _spent, enchantment: _enchantment, ...clean } = owned;
    return { ...gear, runes, owned: { ...gear.owned, [id]: clean } };
  }
  if (action === 'lock') return { ...gear, owned: { ...gear.owned, [id]: { ...owned, locked: !owned.locked } } };
  if (typeof action === 'object') {
    const recipe = recipes[action.recipe];
    if (!equipped || !recipe || !compatibleRecipe(item,action.recipe) || accessLevel(gear) < enchantingLevel || owned.recipe !== action.previous) return gear;
    const recipeRank = owned.recipe === action.recipe ? (owned.recipeRank ?? 1) + 1 : 1;
    if (recipeRank > maxRecipeRank) return gear;
    const cost: Partial<Dust> = recipe.cost;
    const runes = { ...gear.runes };
    for (const color of colors) {
      runes[color] -= cost[color] ?? 0;
      if (runes[color] < 0) return gear;
    }
    const invested: Partial<Dust> = {};
    for (const color of colors) {
      const prior = owned.recipe === action.recipe ? investedDust(owned,color) : 0;
      if (prior || cost[color]) invested[color] = prior + (cost[color] ?? 0);
    }
    return { ...gear, runes, owned: { ...gear.owned, [id]: { ...owned, invested, enchantment: undefined, recipe: action.recipe, recipeRank } } };
  }
  if (action === 'salvage' && !owned.locked && !equipped) {
    const copies = owned.copies ?? 1;
    const inventory = { ...gear.owned };
    if (copies > 1) inventory[id] = { ...owned, copies: copies - 1 };
    else delete inventory[id];
    return {
      ...gear, owned: inventory, ...scrapIncome(gear,salvageYield(item)),
      fragments: item.rarity === 'common' ? gear.fragments : addFragments(gear.fragments, { [item.rarity]: gearBalance.salvageFragments }),
    };
  }
  return gear;
}

// Both the inventory shortcut and the inspection preview use the same destination.
export function equipTarget(gear: Gear, item: Item, filter?: Slot): Slot {
  if (!item.ring) return item.slot;
  if (filter === 'ring' || filter === 'ring2') return filter;
  return gear.equipped.ring && !gear.equipped.ring2 && slotUnlocked(gear, 'ring2') ? 'ring2' : 'ring';
}

export function setSummary(gear: Gear, names: Record<Attribute, { name: string }>) {
  const { counts, rareCounts } = equippedBonuses(gear);
  const rows = new Map<string, { name: string; pieces: number; pair: string; full?: string }>();
  for (const slot of slots) {
    const item = catalogItem(gear.equipped[slot] ?? '');
    if (!item) continue;
    const motif = rareSet(item);
    if (motif && rareCounts.has(motif)) {
      rows.set('rare/' + motif, {
        name: item.name.slice(0, item.name.lastIndexOf(' ')), pieces: rareCounts.get(motif)!,
        pair: rareBonus(item).map(([stat, n]) => '+' + n + ' ' + names[stat].name).join(' / '),
      });
    }
    if (item.set && counts[item.set]) {
      const [, , stat, full] = sets[item.set];
      rows.set('epic/' + item.set, {
        name: title(item.set), pieces: counts[item.set]!, pair: '+' + gearBalance.budgets.set + ' ' + names[stat].name, full,
      });
    }
  }
  return rows;
}

export function compareEquipment(gear: Gear, item: Item, target: Slot, names: Record<Attribute, { name: string }>) {
  const preview = changeGear(gear, item.ring && (target === 'ring' || target === 'ring2') ? {ringSlot: target} : 'equip', item.id);
  const before = equippedBonuses(gear), after = equippedBonuses(preview);
  const deltas = attributeIds.map(stat => ({ stat, value: after.stats[stat] - before.stats[stat] })).filter(d => d.value);
  const current = setSummary(gear, names), next = setSummary(preview, names);
  const changes = [...new Set([...current.keys(), ...next.keys()])].flatMap(key => {
    const from = current.get(key)?.pieces ?? 0, to = next.get(key)?.pieces ?? 0;
    if (from === to) return [];
    const set = next.get(key) ?? current.get(key)!;
    const triggers = [2, 4].flatMap(n => {
      const effect = n === 2 ? set.pair : set.full;
      return effect && (from >= n) !== (to >= n) ? [{ threshold: n, gained: to >= n, effect }] : [];
    });
    const effects = triggers.map(t => (t.gained ? 'Gain ' : 'Lose ') + t.effect);
    return [{ name: set.name, from, to, effects, triggers }];
  });
  const effects = (Object.keys(recipes) as Recipe[]).flatMap(recipe => {
    const value = (after.effects[recipe] ?? 0) - (before.effects[recipe] ?? 0);
    return value ? [{ recipe, value }] : [];
  });
  const unique = [...new Set([...before.rings, ...after.rings])].flatMap(ring =>
    before.rings.has(ring) === after.rings.has(ring) ? [] : [{ ring, gained: after.rings.has(ring) }]);
  return { deltas, changes, effects, unique, preview };
}
