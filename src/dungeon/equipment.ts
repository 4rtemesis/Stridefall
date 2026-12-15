import { colors, emptyDust, recipes, type Dust, type Puzzle, type Recipe } from './runes.ts';

export const warrior = { id: 'warrior', resource: 'Rage', armor: 'Plate' } as const;
export const attributeIds = ['damage', 'critical', 'haste', 'familiarDamage', 'abilityPower', 'autoRage', 'maxRage'] as const;
// The first attribute in a rare pair determines its saved ID and larger budget share.
const pairOrder = ['damage', 'critical', 'haste', 'autoRage', 'maxRage', 'familiarDamage', 'abilityPower'] as const;
export type Attribute = typeof attributeIds[number];
export type Stats = Record<Attribute, number>;
export const emptyStats: Stats = { damage: 0, critical: 0, haste: 0, autoRage: 0, maxRage: 0, familiarDamage: 0, abilityPower: 0 };
export const armorSlots = ['helmet', 'chestguard', 'legguards', 'boots'] as const;
export const slots = [...armorSlots, 'ring', 'ring2'] as const;
export type Slot = typeof slots[number];
export const slotNames: Record<Slot, string> = { helmet: 'Head', chestguard: 'Chest', legguards: 'Legs', boots: 'Feet', ring: 'First ring', ring2: 'Second ring' };
export const enchantingLevel = 2;
export const slotRequirement = (slot: Slot) => slot === 'ring' ? 1 : slot === 'ring2' ? 3 : 0;
export const rarities = ['common', 'uncommon', 'rare', 'epic'] as const;
export type Rarity = typeof rarities[number];
export const rarityColors = { common: '#525b58', uncommon: '#237243', rare: '#1463a0', epic: '#753eb0' };
export const slotIcons = { helmet: '♜', chestguard: '⛨', legguards: '♞', boots: '♟', ring: '○', ring2: '◎' };
export const gearBalance = {
  rarityDungeons: [1, 5, 10, 20],
  statMultiplier: { common: 1, uncommon: 1.8, rare: 3.06, epic: 4.896 },
  baseCraftCost: { boots: 20, helmet: 30, legguards: 40, chestguard: 50, ring: 40, ring2: 40 },
  craftMultiplier: { common: 1, uncommon: 3, rare: 8, epic: 20 },
  scrapDrops: { common: [1, 2], uncommon: [4, 5], rare: [9, 12], epic: [18, 24] },
  armorPoints: { boots: 1, helmet: 1, legguards: 2, chestguard: 3 },
  scrapValue: {
    common: { boots: 2, helmet: 3, legguards: 4, chestguard: 5 },
    uncommon: { boots: 6, helmet: 8, legguards: 10, chestguard: 12 },
    rare: { boots: 15, helmet: 20, legguards: 25, chestguard: 30 },
    epic: { boots: 30, helmet: 45, legguards: 60, chestguard: 75 },
  },
  budgets: { set: 5 },
  loot: { ordinary: { drop: 2 }, guardian: { drop: 100 }, boss: { drop: 100 } },
};
export const sets = {
  destroyer: ['damage', 'maxRage', 'damage', 'Tap and automatic damage rises 1% per current rage.'],
  assassin: ['damage', 'critical', 'critical', 'Character critical hits deal 15× damage.'],
  stormbringer: ['damage', 'haste', 'haste', 'Tap and automatic attacks have a 10% chance to chain another attack.'],
  bloodreaver: ['damage', 'autoRage', 'damage', 'Taps spend 1 rage before generation to deal double damage.'],
  commander: ['damage', 'familiarDamage', 'damage', 'Every ten physical taps triggers each unlocked familiar.'],
  berserker: ['autoRage', 'haste', 'autoRage', 'Taps add 10% of base automatic rage generation.'],
  warlord: ['maxRage', 'autoRage', 'maxRage', 'Ability damage rises 1% per rage left after paying its cost.'],
  beastmaster: ['familiarDamage', 'haste', 'familiarDamage', 'After 30 seconds without tapping, auto and familiar damage doubles.'],
  wildstalker: ['critical', 'familiarDamage', 'critical', 'Familiars inherit half your critical chance.'],
  duelist: ['haste', 'critical', 'haste', 'Consecutive automatic critical hits double their multiplier up to five hits.'],
  ravager: ['critical', 'autoRage', 'autoRage', 'Critical taps and automatic attacks generate double rage.'],
  executioner: ['critical', 'maxRage', 'critical', 'Damaging abilities gain 20 percentage points of crit chance.'],
  juggernaut: ['haste', 'maxRage', 'maxRage', 'Regular ability casts trigger one automatic attack.'],
  soulbinder: ['autoRage', 'familiarDamage', 'familiarDamage', 'Familiar attacks generate 10% of automatic attack rage.'],
  summoner: ['maxRage', 'familiarDamage', 'maxRage', 'Familiar damage rises 1% per current rage.'],
  spellblade: ['damage', 'abilityPower', 'damage', 'Manual damaging abilities add five taps of damage.'],
  chronomancer: ['haste', 'abilityPower', 'haste', 'Automatic attacks shave 0.5 seconds off ability cooldowns.'],
  spellweaver: ['critical', 'abilityPower', 'abilityPower', 'A damaging ability that crits repeats once.'],
  channeler: ['autoRage', 'abilityPower', 'autoRage', 'Abilities cast at maximum rage are twice as effective.'],
  archon: ['maxRage', 'abilityPower', 'maxRage', 'Eligible abilities cost twice the rage and are three times as effective.'],
  overlord: ['familiarDamage', 'abilityPower', 'abilityPower', 'Each unlocked familiar adds 10% chance for an ability to repeat once.'],
} as const satisfies Record<string, readonly [Attribute, Attribute, Attribute, string]>;
export type SetId = keyof typeof sets;
const setIds = Object.keys(sets) as SetId[];
export const setBalance = {
  rageDamage: 1, assassinCrit: 15, chainChance: 0.1, bloodCost: 1, bloodDamage: 2, commanderTaps: 10,
  fractionalRage: 0.1, idleMs: 30_000, idleDamage: 2, familiarCrit: 0.5, streakCap: 5,
  ravagerRage: 2, executionerCrit: 20, spellbladeTaps: 5, cooldownMs: 500, channelerPower: 2,
  archonCost: 2, archonPower: 3, councilChance: 0.1,
};
export const title = (name: string) => name[0].toUpperCase() + name.slice(1);
const motifs: Record<Attribute, string> = {
  damage: 'Iron', critical: 'Falcon', haste: 'Gale', autoRage: 'Ember', maxRage: 'Titan',
  familiarDamage: 'Wildheart', abilityPower: 'Runic',
};
export const rings = {
  hunter: { name: 'Last Light', rarity: 'common', description: '+20% damage below 20% enemy HP.' },
  gleaner: { name: 'Gilded Thread', rarity: 'common', description: 'Gain 5% more Essence from damage.' },
  fortune: { name: 'Lucky Find', rarity: 'uncommon', description: 'Ordinary enemies drop gear 50% more often (2% → 3%).' },
  dawn: { name: 'First Light', rarity: 'uncommon', description: 'Deal 25% more damage above 80% enemy HP.' },
  hemorrhage: { name: 'Crimson Echo', rarity: 'epic', description: 'Deal 25% more damage per active Bleed, up to 75%.' },
  caller: { name: 'Packcaller', rarity: 'rare', description: 'Each familiar hit adds 2% of tap damage.' },
  well: { name: 'Deep Well', rarity: 'rare', description: 'Critical manual and automatic hits generate 3 extra rage.' },
  comet: { name: 'Falling Star', rarity: 'epic', description: 'Ultimates deal double damage against final bosses.' },
} as const;
export type Ring = keyof typeof rings;
export type Item = { id: string; name: string; slot: Slot; rarity: Rarity; stats: Partial<Stats>; retired?: boolean; ring?: Ring; set?: SetId; classId: typeof warrior.id; armor: typeof warrior.armor };
const armor = armorSlots.flatMap(slot => {
  const make = (rarity: Rarity, key: string, prefix: string, stats: Partial<Stats>, set?: SetId): Item =>
    ({ id: [rarity, slot, key].join('/'), name: prefix + ' ' + title(slot), slot, rarity, stats, set: slotRequirement(slot) === 0 ? set : undefined, classId: warrior.id, armor: warrior.armor });
  const common = gearBalance.armorPoints[slot];
  const rare = common * gearBalance.statMultiplier.rare;
  const epic = common * gearBalance.statMultiplier.epic;
  const legacyRare = { boots: 3, helmet: 5, legguards: 7, chestguard: 9 }[slot];
  const firstShare = Math.ceil(legacyRare / 2) / legacyRare;
  return [
    ...attributeIds.map(stat => make('common', stat, motifs[stat], { [stat]: common })),
    ...attributeIds.map(stat => make('uncommon', stat, 'Fine ' + motifs[stat], { [stat]: common * gearBalance.statMultiplier.uncommon })),
    ...attributeIds.map(stat => make('rare', stat, 'Tempered ' + motifs[stat], { [stat]: rare })),
    ...pairOrder.flatMap((a, index) => pairOrder.slice(index + 1).map(b => make('rare', a + '-' + b, motifs[a] + '-' + motifs[b], { [a]: rare * firstShare, [b]: rare * (1 - firstShare) }))),
    ...setIds.map(set => {
      const [a, b] = sets[set];
      return make('epic', set, title(set), { [a]: epic / 2, [b]: epic / 2 }, set);
    }),
  ];
});
export const items: Item[] = [...armor, ...Object.entries(rings).map(([key, effect]): Item => ({ id: 'ring/' + key, name: effect.name, slot: 'ring', rarity: effect.rarity, stats: {}, ring: key as Ring, classId: warrior.id, armor: warrior.armor }))];
export const itemById = new Map(items.map(item => [item.id, item]));
// Retired accessories remain inspectable, protected, and salvageable at their original rarity.
export function catalogItem(id: string) {
  const current = itemById.get(id);
  if (current) return current;
  const [rarity, slot, key] = id.split('/');
  if (!['hands', 'necklace', 'ring', 'trinket'].includes(slot)) return;
  const template = itemById.get(rarity + '/helmet/' + key);
  if (!template) return;
  return { ...template, id, name: template.name.replace(/Helmet$/, title(slot)) + ' (legacy)', set: undefined, retired: true };
}

// Rare sets share the motif across slots, including items in existing saves.
export const rareSet = (item: Item) => item.rarity === 'rare' && !item.ring && !item.retired
  ? item.id.split('/')[2] : undefined;
export const rareBonus = (item: Item) => attributeIds.filter(stat => item.stats[stat]).map(stat =>
  [stat, Object.keys(item.stats).length === 1 ? 2 : 1] as const);

export type Enchantment = { stat: Attribute; level: number };
export type OwnedItem = { copies?: number; rank: number; variation?: number; recipe?: Recipe; enchantment?: Enchantment; locked?: boolean; isNew?: boolean };
export type Gear = { legacyRing?: boolean; runes: Dust; puzzle?: Puzzle; sequence: number; firstGuardian?: boolean; dust: number; prestigeLevel: number; owned: Record<string, OwnedItem>; equipped: Partial<Record<Slot, string>>; scraps: number; highestDungeon: number };
export const startGear = (prestigeLevel = 0): Gear => ({ runes: emptyDust(), sequence: 0, dust: 0, prestigeLevel, owned: {}, equipped: {}, scraps: 0, highestDungeon: 1 });
const rarityTier = (dungeon: number) => gearBalance.rarityDungeons.filter(threshold => dungeon >= threshold).length - 1;
const randomIndex = (length: number, random: () => number) => Math.min(length - 1, Math.floor(random() * length));
export const itemStats = (item: Item, rank: number, variation = 0) => attributeIds.flatMap(stat => {
  const base = item.stats[stat];
  const shift = item.set ? variation * (sets[item.set][0] === stat ? 1 : -1) : 0;
  return base ? [[stat, Math.round((base + shift) * (100 + 10 * rank) / 100)] as const] : [];
});
export const slotUnlocked = (gear: Gear, slot: Slot) =>
  gear.prestigeLevel >= slotRequirement(slot) || (slot === 'ring2' && !!gear.legacyRing);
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
    const item = id && itemById.get(id);
    if (!item || !gear.owned[item.id] || !slotUnlocked(gear, slot)) continue;
    if (item.ring) ringEffects.add(item.ring);
    const recipe = gear.owned[item.id].recipe;
    if (recipe) effects[recipe] = (effects[recipe] ?? 0) + 1;
    const enchantment = gear.owned[item.id].enchantment;
    if (enchantment) stats[enchantment.stat] += enchantment.level;
    for (const [stat, value] of itemStats(item, gear.owned[item.id].rank, gear.owned[item.id].variation)) stats[stat] += value;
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

const pools = rarities.map(rarity => items.filter(item => item.rarity === rarity));
export type CraftTarget = { slot: Slot; rarity: Rarity; set?: SetId };
export const rarityUnlocked = (gear: Gear, rarity: Rarity) => rarities.includes(rarity) && rarities.indexOf(rarity) <= rarityTier(gear.highestDungeon);
function craftPool(gear: Gear, target: CraftTarget) {
  const slot = target.slot === 'ring2' ? 'ring' : target.slot;
  if (!slotUnlocked(gear, target.slot) || !rarityUnlocked(gear, target.rarity)) return [];
  return pools[rarities.indexOf(target.rarity)].filter(item => item.slot === slot && !gear.owned[item.id] &&
    (!target.set || item.set === target.set));
}
export const craftCost = (target: CraftTarget) => gearBalance.baseCraftCost[target.slot] * gearBalance.craftMultiplier[target.rarity];
export const canCraft = (gear: Gear, target: CraftTarget) => craftPool(gear, target).length > 0;
export type Loot = { id?: string; scraps: number; duplicate?: boolean };
export function rollLoot(gear: Gear, kind: keyof typeof gearBalance.loot, random: () => number, dungeon = gear.highestDungeon, floor = 2, bonusDrop = 0): Loot {
  const tutorialFloor = dungeon === 1 && floor === 1;
  const ordinary = kind === 'ordinary';
  if (tutorialFloor && ordinary) return { scraps: 0 };
  const tier = rarityTier(dungeon);
  const [low, high] = gearBalance.scrapDrops[rarities[tier]];
  const scraps = tutorialFloor || (ordinary && random() >= 0.12) ? 0 : low + randomIndex(high - low + 1, random);
  const drop = gearBalance.loot[kind].drop * (1 + bonusDrop) * (ordinary && equippedBonuses(gear).rings.has('fortune') ? 1.5 : 1);
  if (ordinary && random() >= drop / 100) return { scraps };
  let pool = pools[tier].filter(item => slotRequirement(item.slot) <= gear.prestigeLevel);
  if (tutorialFloor && !gear.firstGuardian) {
    const armor = pool.filter(item => !item.ring);
    const missing = armor.filter(item => !gear.owned[item.id]);
    pool = missing.length ? missing : armor;
  }
  const item = pool[randomIndex(pool.length, random)];
  if (!item) return { scraps };
  return ordinary && gear.owned[item.id] ? { scraps: scraps + salvageYield(item), duplicate: true } : { id: item.id, scraps };
}
export function collect(gear: Gear, loot: Loot): Gear {
  const owned = loot.id && gear.owned[loot.id];
  const item = owned ? { ...owned, copies: (owned.copies ?? 1) + 1 } : { rank: 0, isNew: true };
  return { ...gear, scraps: gear.scraps + loot.scraps, owned: loot.id ? { ...gear.owned, [loot.id]: item } : gear.owned };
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
  if (gear.scraps < cost) return { gear };
  const pool = craftPool(gear, target);
  const item = pool[randomIndex(pool.length, random)];
  if (!item) return { gear };
  const crafted = collect(gear, { id: item.id, scraps: -cost });
  if (item.set) crafted.owned[item.id].variation = randomIndex(3, random) - 1;
  return { gear: crafted, id: item.id };
}
export type GearAction = 'disenchant' | 'equip' | 'unequip' | 'salvage' | 'lock' | { ringSlot: 'ring' | 'ring2' } | { recipe: Recipe; previous?: Recipe };
export function salvageYield(item: Item) {
  const slot = item.slot === 'ring' || item.slot === 'ring2' ? 'legguards' : item.slot;
  return gearBalance.scrapValue[item.rarity][slot];
}
export function scrapWispReward(gear: Gear, random: () => number) {
  const [low, high] = gearBalance.scrapDrops[rarities[rarityTier(gear.highestDungeon)]];
  return 2 * low + randomIndex(3 * high - 2 * low + 1, random);
}

export function inventoryItems(gear: Gear, slot?: Slot, rarity?: Rarity) {
  const equipped = new Set(Object.values(gear.equipped));
  const target = slot === 'ring2' ? 'ring' : slot;
  return Object.keys(gear.owned).flatMap(id => {
    const item = catalogItem(id);
    return item && !equipped.has(id) && (!target || item.slot === target) && (!rarity || item.rarity === rarity) ? [item] : [];
  });
}

export type SalvageSelection = Record<string, number>;

export function salvagePreview(gear: Gear, inventory: Item[]) {
  const selection: SalvageSelection = {};
  let count = 0, scraps = 0;
  for (const item of inventory) {
    const owned = gear.owned[item.id];
    if (owned.locked || !slotUnlocked(gear, item.slot)) continue;
    const copies = owned.copies ?? 1;
    selection[item.id] = copies;
    count += copies;
    scraps += copies * salvageYield(item);
  }
  return { selection, count, scraps };
}

// Recheck protection in the save transaction and cap each stack at the confirmed count.
export function salvageSelected(gear: Gear, selection: SalvageSelection): Gear {
  const owned = { ...gear.owned };
  let scraps = 0;
  for (const item of inventoryItems(gear)) {
    const entry = owned[item.id];
    const requested = selection[item.id];
    if (!Number.isSafeInteger(requested) || requested <= 0 || entry.locked || !slotUnlocked(gear, item.slot)) continue;
    const copies = entry.copies ?? 1;
    const sold = Math.min(copies, requested);
    scraps += sold * salvageYield(item);
    if (sold === copies) delete owned[item.id];
    else owned[item.id] = { ...entry, copies: copies - sold };
  }
  return scraps ? { ...gear, owned, scraps: gear.scraps + scraps } : gear;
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
    if (gear.prestigeLevel < enchantingLevel || (!owned.recipe && !owned.enchantment)) return gear;
    const runes = { ...gear.runes };
    if (owned.recipe) for (const [color, amount] of Object.entries(recipes[owned.recipe].cost))
      runes[color as keyof Dust] += Math.floor(amount / 2);
    const { recipe: _recipe, enchantment: _enchantment, ...clean } = owned;
    return { ...gear, runes, owned: { ...gear.owned, [id]: clean } };
  }
  if (action === 'lock') return { ...gear, owned: { ...gear.owned, [id]: { ...owned, locked: !owned.locked } } };
  if (typeof action === 'object') {
    const recipe = recipes[action.recipe];
    if (!recipe || gear.prestigeLevel < enchantingLevel || owned.recipe !== action.previous || owned.recipe === action.recipe) return gear;
    const cost: Partial<Dust> = recipe.cost;
    const runes = { ...gear.runes };
    for (const color of colors) {
      runes[color] -= cost[color] ?? 0;
      if (runes[color] < 0) return gear;
    }
    return { ...gear, runes, owned: { ...gear.owned, [id]: { ...owned, enchantment: undefined, recipe: action.recipe } } };
  }
  if (action === 'salvage' && !owned.locked && (owned.copies ?? 1) > 1) {
    return { ...gear, scraps: gear.scraps + salvageYield(item), owned: { ...gear.owned, [id]: { ...owned, copies: owned.copies! - 1 } } };
  }
  if (action === 'salvage' && !owned.locked && !equipped) {
    const { [id]: _removed, ...rest } = gear.owned;
    return { ...gear, owned: rest, scraps: gear.scraps + salvageYield(item) };
  }
  return gear;
}
