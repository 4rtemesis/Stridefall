import { wizardSpells, activeStacks, applySpellEffect, isWizardSpell, overloadValues, wizardMultiplier, wizardDamageType, type SpellTick, type StackBuff } from './wizard.ts';
import { affinityPercent, classAffinities, familiarTypes, regionAffinity, statusImmunities, typedDamage, type DamageType } from './affinities.ts';
import { echoesFor, runEarnings } from './echoes.ts';
import { away, migrateBoard, buffValue, expeditionRules, type Board, type BuffTimers } from './expeditions.ts';
import { classes, classAvailable } from './classes.ts';
import { isRogueAbility, consumesMark, rogueAbilities, rogueRules } from './rogue.ts';
import { resourceGcdMs, statusRules, wizardBalance, addEchoes, exactEchoes, type Echoes, familiarEconomy, roundInfusionCost, roundEconomyPrice, encounterDefense, scaledWithEchoes, autoCastLevel, autoCastInterval, prestigeLevel, combatBalance, damageUpgradeCost, enemyHealthBalance, roundRatio, stepsPerCharge, weaponBalance } from './balance.ts';
import { version23Health, historicalXp, difficultyFactor, campaignDungeon, dungeons, legacyEncounterXp, previousEncounterHp, type Dungeon } from './definition.ts';

import { migrateRecipes, scrapIncome, compareEquipment, attributeIds, type Item, type Slot, canonicalArmorId, baseItemId, scrapWispReward, slots, itemById, collect, addFragments, emptyFragments, emptyStats, equippedBonuses, rollLoot, setBalance, startGear, type Attribute, type Gear, type Stats } from './equipment.ts';
import { colors, emptyDust, recipes, comboLimit, comboWindow, stillnessDelay } from './runes.ts';
import { attributeBonus, furyMultiplier, wispBalance, type Wisp, type WispBuffs } from './wisps.ts';
import { familiars, shopFamiliars, nextBlade, bladeEffect, type BladeLoadout, familiarDamageBonus, familiarOffer, familiarBaseDamage, type Familiar, type FamiliarHits, type FamiliarId, type FamiliarProgress, type PurchaseQuantity } from './familiars.ts';

export { overloadValues } from './wizard.ts';
export { echoesFor } from './echoes.ts';
export type { Attribute } from './equipment.ts';

const enrageDuration = 10_000;
const keenEdgeDuration = 10_000;

const sunderDuration = 15_000;
const sunderDamagePerStack = 10;
const sunderStackCap = 5;
const rageSurgeTicks = 5;
const ragePerSurgeTick = (p: Progress, now: number) => combatRageCapacity(p, now) / 10;
const ragePerBleedTick = 2;
const bleedInterval = statusRules.bleed.interval;
const tickInterval = 1000;
export const abilitySlotCount = 5;
export const executeHealthPercent = 20;

export type PlayableClass = 'warrior' | 'wizard' | 'rogue';
const slotOrder = [2,1,3,0,4];
export const abilities = {
  ...wizardSpells, ...rogueAbilities,
  crush: { icon: '\u{1F528}', name: 'Crush', level: 1, cost: 20, multiplier: 10, cooldown: 0, description: 'Deal 10× tap damage.' },
  exploit: { icon: '\u{1F5E1}', name: 'Exploit', level: 3, cost: 10, multiplier: 8, cooldown: 0, description: 'After a critical hit, deal 8× tap damage.' },
  rupture: { icon: '\u{1FA78}', name: 'Rupture', level: 8, cost: 30, multiplier: 4, bleedMultiplier: 2, bleedTicks: statusRules.bleed.duration / bleedInterval, cooldown: 0, description: 'Deal 4× tap damage, then 2× every 2 seconds for 12 seconds. Each cast adds its own bleed.' },
  rageSurge: { icon: '\u{1F4A2}', name: 'Rage Surge', level: 12, cost: 0, multiplier: 0, cooldown: 60, description: 'Gain 10% of maximum rage each second for 5 seconds. 60-second cooldown.' },
  enrage: { icon: '\u{1F525}', name: 'Enrage', level: 16, cost: 50, multiplier: 0, cooldown: 120, description: 'Double tap damage for 10 seconds. 120-second cooldown.' },
  execute: { icon: '\u26A1', name: 'Terminate', level: 25, cost: 1, multiplier: 1, cooldown: 10, description: `Below ${executeHealthPercent}% enemy HP, deal one tap of damage per rage spent. 10-second cooldown.` },
  keenEdge: { icon: '\u2726', name: 'Keen Edge', level: 35, cost: 30, multiplier: 0, cooldown: 30, description: 'Add 10 percentage points to crit chance for 10 seconds. 30-second cooldown.' },
  sunder: { icon: '\u25C7', name: 'Guardbreak', level: 45, cost: 40, multiplier: 0, cooldown: 10, description: 'The enemy takes 10% more damage from all sources per stack for 15 seconds. Stacks up to 5. Each cast refreshes the timer. 10-second cooldown.' },
  bloodFrenzy: { icon: '♦', name: 'Blood Frenzy', level: 55, cost: 20, multiplier: 0, cooldown: 20, description: 'Consume all bleeds for their remaining damage and restore 2 rage per remaining tick. 20-second cooldown.' },
};

export const attributes = {
  damage: { name: 'Power', bonus: '+10% tap damage' },
  critical: { name: 'Precision', bonus: '+1 percentage point of critical chance' },
  haste: { name: 'Haste', bonus: '+10% auto-attack frequency' },
  familiarDamage: { name: 'Bond', bonus: '+10% familiar damage' },
  abilityPower: { name: 'Mastery', bonus: '+10% ability potency; +5 Warrior rage / +20 Wizard mana / +2 Rogue energy capacity' },
  autoRage: { name: 'Spirit', bonus: '+1 rage per auto-attack' },
};

export const specialization = {
  damage: ['Manual hits deal 25% more damage.', 'Manual hits deal double damage below 20% enemy HP.'],
  critical: ['Critical taps and autos gain +0.5× critical damage.', 'Critical taps and autos generate 3 extra rage.'],
  haste: ['Auto-attacks generate one extra rage.', 'Auto-attacks deal double damage to guardians and bosses.'],
  autoRage: ['Fixed rage costs fall by 10%.', 'Fixed-cost casts refund 20% of rage spent.'],
  familiarDamage: ['Familiar hits against guardians and bosses deal 25% more damage.', 'A critical manual tap calls one attack from each available familiar.'],
  abilityPower: ['Ability cooldowns are 10% shorter.', 'Direct ability hits deal 30% more damage.'],
} as const;
export const attributeCap = combatBalance.attributeCap;
export type Ability = keyof typeof abilities;
export const abilityOptions = Object.keys(abilities) as Ability[];
const classRoster: Record<PlayableClass,Ability[]> = {
  warrior: abilityOptions.filter(id => !isWizardSpell(id) && !isRogueAbility(id)),
  wizard: abilityOptions.filter(isWizardSpell),
  rogue: abilityOptions.filter(isRogueAbility),
};
export type AutoCastMode = 'available' | 'fullRage';
type LegacyAutoCastSettings = Partial<Record<Ability, AutoCastMode>>;
type AutoCastSlots = Partial<Record<number, AutoCastMode>>;
export type Attack = 'normal' | 'auto' | 'ultimate' | 'poison' | 'bleed' | 'rageTick' | 'manaTick' | 'energyTick' | 'spellTick' | 'curse' | Ability | { familiarHits: FamiliarHits };

type TimedTicks = { remaining: number; nextTick: number };
type Bleed = TimedTicks & { damage: bigint; until?:number };
type Sunder = { stacks: number; until: number; potency?: number; powers?: number[] };

export type Progress = {
  classId?: PlayableClass;
  wizardUnlocked?: boolean;
  rogueUnlocked?: boolean;
  energyAt?: number;
  mark?: { reapplications:number };
  sliceUntil?:number;
  slicePower?:number;
  relentlessPower?:number;
  adrenalinePower?:number;
  sliceStart?:number;
  relentlessUntil?:number;
  adrenalineUntil?:number;
  coldBloodReady?:boolean;
  buffStarted?: Partial<Record<Ability,number>>;
  classLoadouts?: Partial<Record<PlayableClass,(Ability|null)[]>>;
  manaTickAt?: number;
  calmUntil?: number;
  calmStart?: number;
  attunement?: StackBuff;
  overload?: StackBuff;
  curses?: {base:bigint; nextTick:number; tick:number; carry?:number}[];
  freeze?: StackBuff;
  spellTicks?: SpellTick[];
  expeditionBuffStarts?: BuffTimers;
  aether: number;
  lastWispExpiry?: number;
  balanceVersion: 31;
  equippedBlade?: FamiliarId;
  discoveredFamiliars?: FamiliarId[];
  affinityRemainder?: number;
  expeditions?: Board;
  expeditionBuffs?: BuffTimers;
  harvestRemainder?: number;
  runEssence: bigint;
  tutorials: string[];
  gear: Gear;
  priorRunEchoCredit?:string;
  pendingPrestige: Echoes;
  lastRewardedFloor?: number;
  lifetime: { kills: number; damage: bigint; taps: number; prestiges: number };
  prestigeUnlocked: boolean;
  wisps: WispBuffs;
  wispStarts?: WispBuffs;
  manualAt: number;
  flurryStacks?: number;
  lastActivityAt?: number;
  wisdomRemainder?: number;
  commanderTaps: number;
  critStreak: number;
  enragePower?: number;
  keenPower?: number;
  surgePower?: number;
  dungeonIndex: number;
  floorId: string;
  encounterId: string;
  hp: bigint;
  offlineSince?: number;
  offlineFloorCleared?: boolean;
  combatSavedAt?: number;
  xp: number;
  essence: bigint;
  weaponUpgrades: number;
  familiarQuantity?: PurchaseQuantity;
  offlineDamageRemainder?: number;
  familiarRemainder?: number;
  familiars: FamiliarProgress;
  prestigeBonus: Echoes;
  dungeonsCleared: number;
  runNumber: number;
  rage: number;
  hasTappedToAttack: boolean;
  globalCooldownUntil?:number;
  cooldowns: Partial<Record<Ability, number>>;
  attributes: Stats;
  seenAbilities: Ability[];
  autoCastBySlot: AutoCastSlots;
  abilitySlots: (Ability | null)[];
  rememberedSlots?: (Ability | null)[];
  exploitReady: boolean;
  enrageUntil: number;
  keenEdgeUntil: number;
  poison?: { remainder?:number; stacks: number; base: bigint; shivBase?:bigint; shivStacks?:number; nextTick: number; until: number };
  bleeds: Bleed[];
  sunder: Sunder | null;
  rageSurge: TimedTicks | null;
};

function legacyLevelProgress(totalXp: number) {
  if (totalXp < 10) return { level: 1, xp: totalXp, required: 10 };
  // Level 2 costs 10 XP. Later levels retain the 25, 30, 35, ... XP requirements.
  const gained = Math.floor((Math.sqrt(1225 + 40 * (totalXp + 10)) - 35) / 10);
  return {
    level: gained + 1,
    xp: totalXp + 10 - gained * (35 + 5 * gained) / 2,
    required: 20 + 5 * gained,
  };
}

// Map old level thresholds onto cumulative rewards at the same campaign encounters.
const xpCheckpoints = [{ old: 0, current: 0 }];
for (const [index, dungeon] of dungeons.slice(0,10).entries()) {
  for (const [floorIndex, floor] of dungeon.floors.entries()) {
    for (const enemy of floor.encounters) {
      const prior = xpCheckpoints[xpCheckpoints.length - 1];
      xpCheckpoints.push({
        old: prior.old + legacyEncounterXp(index, floorIndex, enemy.kind),
        current: prior.current + historicalXp(index,floorIndex,Number(enemy.id)-1),
      });
    }
  }
}

function mapXp(value: number, from: 'old' | 'current', to: 'old' | 'current') {
  let first = 1;
  let last = xpCheckpoints.length - 1;
  while (first < last) {
    const mid = Math.floor((first + last) / 2);
    if (xpCheckpoints[mid][from] < value) first = mid + 1;
    else last = mid;
  }
  const lo = xpCheckpoints[first - 1];
  const hi = xpCheckpoints[first];
  return lo[to] + (value - lo[from]) * (hi[to] - lo[to]) / (hi[from] - lo[from]);
}

function levelThreshold(legacyXp: number) {
  return Math.round(mapXp(legacyXp, 'old', 'current'));
}

const levelXpPercent = 105;

function xpAtLevel(level: number, percent: number) {
  const legacy = level === 1 ? 0 : (level - 1) * (30 + 5 * level) / 2 - 10;
  return Math.round(levelThreshold(legacy) * percent / 100);
}

function progressOnCurve(totalXp: number, percent: number) {
  totalXp = Math.round(totalXp);
  let { level } = legacyLevelProgress(mapXp(totalXp * 100 / percent, 'current', 'old'));
  if (totalXp >= xpAtLevel(level + 1, percent)) level++;
  if (totalXp < xpAtLevel(level, percent)) level--;
  const start = xpAtLevel(level, percent);
  return { level, xp: totalXp - start, required: xpAtLevel(level + 1, percent) - start };
}

function characterThreshold(level: number) {
  if (level <= 8) return xpAtLevel(level, levelXpPercent);
  const n = level - 8;
  return xpAtLevel(8, levelXpPercent) + Math.round(220 * n + 12 * n ** 2 + 0.13 * n ** 4);
}

export function levelProgress(totalXp: number) {
  totalXp = Math.round(totalXp);
  let low = 1, high = 2;
  while (characterThreshold(high) <= totalXp) high *= 2;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (characterThreshold(mid) <= totalXp) low = mid;
    else high = mid;
  }
  const start = characterThreshold(low);
  return { level: low, xp: totalXp - start, required: characterThreshold(low + 1) - start };
}

function migrateXp(totalXp: number) {
  const old = legacyLevelProgress(totalXp);
  const start = totalXp - old.xp;
  const requirement = levelThreshold(start + old.required) - levelThreshold(start);
  return levelThreshold(start) + Math.min(requirement - 1, Math.round(requirement * old.xp / old.required));
}

export function classAbilities(classId: PlayableClass = 'warrior') {
  return classRoster[classId];
}
function unlockedAbilities(xp: number, classId: PlayableClass = 'warrior') {
  const { level } = levelProgress(xp);
  return classAbilities(classId).filter(ability => abilities[ability].level <= level);
}

function defaultAbilitySlots(xp: number, autoCast: LegacyAutoCastSettings = {}, classId: PlayableClass = 'warrior') {
  const unlocked = unlockedAbilities(xp,classId);
  const selected = unlocked.filter(ability => autoCast[ability]);
  const equipped = [...selected, ...unlocked.filter(ability => !autoCast[ability])].slice(0, abilitySlotCount);
  const ordered = unlocked.filter(ability => equipped.includes(ability));
  return Array.from({ length: abilitySlotCount }, (_, slot) => ordered[slotOrder.indexOf(slot)] ?? null);
}

export function assignAbilitySlot(progress: Progress, slot: number, ability: Ability | null): Progress {
  if (!Number.isInteger(slot) || slot < 0 || slot >= abilitySlotCount || slot >= progress.abilitySlots.length || progress.abilitySlots[slot] === ability) return progress;
  if (ability && !unlockedAbilities(progress.xp,progress.classId).includes(ability)) return progress;

  const abilitySlots = [...progress.abilitySlots];
  const displaced = abilitySlots[slot];
  const previousSlot = ability ? abilitySlots.indexOf(ability) : -1;
  abilitySlots[slot] = ability;
  if (previousSlot !== -1) abilitySlots[previousSlot] = displaced;
  const autoCastBySlot = { ...progress.autoCastBySlot };
  if (ability === null) delete autoCastBySlot[slot];
  if (previousSlot !== -1 && displaced === null) delete autoCastBySlot[previousSlot];
  const rememberedSlots = [...(progress.rememberedSlots ?? progress.abilitySlots)];
  rememberedSlots[slot] = ability;
  if (previousSlot !== -1) rememberedSlots[previousSlot] = displaced;
  const duplicate = rememberedSlots.findIndex((id, index) => id === ability && index !== slot);
  if (ability && duplicate >= 0) rememberedSlots[duplicate] = null;
  return { ...progress, abilitySlots, autoCastBySlot, rememberedSlots };
}

export const attributeUnlock = 10;
export const earnedPoints = (xp: number) => Math.max(0, Math.min(levelProgress(xp).level - attributeUnlock + 1, attributeCap * Object.keys(attributes).length));

export function pendingPoints(progress: Progress) {
  const spent = Object.values(progress.attributes).reduce((sum, points) => sum + points, 0);
  return Math.max(0, earnedPoints(progress.xp) - spent);
}

export function allocatePoint(progress: Progress, attribute: Attribute): Progress {
  if (!pendingPoints(progress) || progress.attributes[attribute] >= attributeCap) return progress;
  return { ...progress, attributes: { ...progress.attributes, [attribute]: progress.attributes[attribute] + 1 } };
}

export function effectiveAttributes(progress: Progress, now = Date.now()): Stats {
  const bonus = attributeBonus(progress.wisps, now) + buffValue(progress,'enlightenment',now);
  const stats = { ...equippedBonuses(progress.gear).stats };
  for (const stat of Object.keys(emptyStats) as Attribute[]) stats[stat] = Math.round(10 * (stats[stat] + bonus + (progress.attributes[stat] ?? 0))) / 10;
  return stats;
}

export function previewEquipment(progress: Progress, item: Item, slot: Slot, now: number) {
  const comparison = compareEquipment(progress.gear, item, slot, attributes);
  const before = effectiveAttributes(progress, now);
  const after = effectiveAttributes({ ...progress, gear: comparison.preview }, now);
  const deltas = attributeIds.map(stat => ({ stat, value: after[stat] - before[stat] })).filter(d => d.value);
  return { ...comparison, deltas };
}

export const activeSet = (progress: Progress) => equippedBonuses(progress.gear).active;
const scaled = (damage: bigint, multiplier: number) => roundRatio(damage * BigInt(Math.round(10_000 * multiplier)), 10_000n);
export const beastmasterActive = (progress: Progress, now: number) =>
  activeSet(progress) === 'beastmaster' && now >= progress.manualAt + setBalance.idleMs;
export const combatInterval = (progress: Progress, now: number) =>
  autoAttackInterval(effectiveAttributes(progress, now).haste) / (1 + bladeEffect(progress, 'fae') / 100) / ((progress.sliceUntil ?? 0)>now ? 1+rogueRules.sliceSpeed/100*(progress.slicePower??1) : 1);
export const combatRageCapacity = (progress: Progress, now = Date.now()) => resourceCapacity(progress.classId ?? 'warrior',effectiveAttributes(progress, now).abilityPower);
export const perkRank = (p:Progress, key:Attribute, _now:number) => p.attributes[key];
export const combatAutoRage = (progress: Progress, now = Date.now()) => autoAttackRage(effectiveAttributes(progress, now).autoRage) + Number(perkRank(progress,'haste',now) >= 25);

function gainXp(progress: Progress, amount: number) {
  const bonus = amount * recipes.wisdom.value * (equippedBonuses(progress.gear).effects.wisdom ?? 0) + (progress.wisdomRemainder ?? 0);
  const xp = progress.xp + amount + Math.floor(bonus/100);
  const previousLevel = levelProgress(progress.xp).level;
  const abilitySlots = [...progress.abilitySlots];
  for (const ability of unlockedAbilities(xp,progress.classId)) {
    if (abilitySlots.includes(ability) || abilities[ability].level <= previousLevel) continue;
    const preferred = progress.rememberedSlots?.indexOf(ability) ?? -1;
    const empty = slotOrder.find(slot => !abilitySlots[slot]) ?? -1;
    if (empty < 0) continue;
    if (preferred >= 0) {
      abilitySlots[empty] = abilitySlots[preferred];
      abilitySlots[preferred] = ability;
    } else if (empty >= 0) abilitySlots[empty] = ability;
  }
  return { xp, abilitySlots, ...(bonus > 0 && {wisdomRemainder:bonus%100}) };
}

export function respecAttributes(progress: Progress, now = Date.now()): Progress {
  if (progress.aether < wispBalance.respecCost || !Object.values(progress.attributes).some(Boolean)) return progress;
  const next = { ...progress, attributes: { ...emptyStats }, aether: progress.aether - wispBalance.respecCost };
  return { ...next, rage: Math.min(next.rage, combatRageCapacity(next, now)) };
}

export function essenceWispReward(progress: Progress, now = Date.now()) {
  // Snapshot passive attacks against the current target without temporary buffs or ability effects.
  const base = { ...progress, freeze:undefined, poison:undefined, attunement:undefined, expeditionBuffs: {}, wisps: {}, enrageUntil: 0, keenEdgeUntil: 0, sunder: null, critStreak: 0 };
  base.rage = base.classId === 'wizard' ? combatRageCapacity(base,now) : Math.min(base.rage, combatRageCapacity(base, now));
  const percent = criticalChance(base, now);
  const { any: chance, supercrit } = critOdds(percent);
  const set = activeSet(base);
  const normal = resolveAttack(base, 'auto', 0, now, () => 1)?.damage ?? 0n;
  const swings = wispBalance.essenceSeconds * 1000 / combatInterval(base, now);
  const chain = set === 'stormbringer' ? 1 / (1 - setBalance.chainChance) : 1;
  const weightedHits = (hits: number) => BigInt(Math.round(100_000_000 * hits));
  let damage = normal * weightedHits(swings * chain * (1 - chance));
  // Average Duelist streaks over sustained attacks. Force one critical hit and suppress extra chain rolls.
  const maxStreak = set === 'duelist' ? setBalance.streakCap : 1;
  for (let streak = 1; streak <= maxStreak; streak++) {
    let rolls = 0;
    const critical = resolveAttack({ ...base, critStreak: streak - 1 }, 'auto', 0, now, () => rolls++ === 0 ? 0 : 1);
    const probability = chance ** streak * (streak === maxStreak ? 1 : 1 - chance);
    const count = swings * chain * probability;
    const regular = supercrit ? resolveAttack({ ...base, critStreak: streak - 1 }, 'auto', 0, now, () => 1) : critical;
    damage += (regular?.damage ?? 0n) * weightedHits(count * (1 - supercrit));
    if (supercrit) damage += (critical?.damage ?? 0n) * weightedHits(count * supercrit);
  }
  const affected = targetDamage(base, now);
  const familiarCrit = set === 'wildstalker' ? percent * setBalance.familiarCrit : 0;
  for (const familiar of familiars) {
    const level = base.familiars[familiar.id]?.level;
    if (!level) continue;
    const hits = level * wispBalance.essenceSeconds / familiar.interval;
    damage += familiarHitDamage(base, familiar, now, affected) * weightedHits(hits * expectedCritPower(familiarCrit, bladeEffect(base, 'skeleton'))) / familiarUnit;
  }
  return roundRatio(damage, 100_000_000n);
}

export function catchWisp(progress: Progress, wisp: Wisp, now: number, random = Math.random): Progress {
  if (wisp === 'aether') {
    const amount = 1 + Math.floor(random() * wispBalance.maxAether);
    return { ...progress, aether: progress.aether + amount };
  }
  if (wisp === 'xp') {
    const amount = Math.max(1, Math.round(levelProgress(progress.xp).required * wispBalance.xpPercent / 100 * (1+buffValue(progress,'wisdom',now)/100)));
    return { ...progress, ...gainXp(progress, amount) };
  }
  if (wisp === 'scrap') {
    const gear = progress.gear;
    return { ...progress, gear: { ...gear, ...scrapIncome(gear,scrapWispReward(gear, random)) } };
  }
  if (wisp === 'essence') {
    const earned = scaled(essenceWispReward(progress, now),1+buffValue(progress,'prosperity',now)/100);
    const runEssence = progress.runEssence + earned;
    return { ...progress, essence: progress.essence + earned, ...runEarnings(progress, runEssence) };
  }
  const duration = 1 + recipes.resonance.value * (equippedBonuses(progress.gear).effects.resonance ?? 0)/100;
  const expiry = wisp === 'attributes'
    ? Math.max(now, progress.wisps.attributes ?? 0) + Math.round(wispBalance.attributeDuration * duration)
    : now + Math.round(wispBalance.furyDuration * duration);
  return { ...progress, wispStarts:{...progress.wispStarts,[wisp]:now}, wisps: { ...progress.wisps, [wisp]: expiry } };
}

export function weaponType(progress: Progress): DamageType {
  const blade = progress.equippedBlade;
  return blade && progress.familiars[blade]?.blade ? familiarTypes[blade] : classAffinities[progress.classId ?? "warrior"].primary;
}
const warriorTypes: Partial<Record<Ability,DamageType>> = { execute:'crushing', crush:'crushing', exploit:'sharp', rupture:'sharp' };
export const powerMultiplier = (rank:number) => 1 + rank / 10;
function tapBuff(p:Progress,now:number) { return 1 + (activeStacks(p.attunement,now) ? (p.attunement?.powers?.reduce((sum,v)=>sum+v,0) ?? p.attunement!.stacks)/10 : 0); }
function weaponDamage(progress: Progress, multiplier: number, enrage: number, now: number) {
  const rank = effectiveAttributes(progress, now).damage;
  return scaledWithEchoes(2n ** BigInt(progress.weaponUpgrades), multiplier * enrage * powerMultiplier(rank) * (1 + bladeEffect(progress, 'golem') / 100), progress.prestigeBonus);
}

function enrageFactor(progress: Progress, now?: number) {
  return now !== undefined && progress.enrageUntil > now ? 1 + (progress.enragePower ?? 1) : 1;
}

function manualFactor(progress: Progress, now: number) {
  return 1 + buffValue(progress,'fury',now)/100;
}

export function attackDamage(progress: Progress, now = Date.now()) {
  return scaled(weaponDamage(progress, tapBuff(progress,now), enrageFactor(progress, now), now), manualFactor(progress,now)) * BigInt(furyMultiplier(progress.wisps, now));
}

export function criticalChance(progress: Progress, now?: number) {
  const bonus = now !== undefined && progress.keenEdgeUntil > now ? combatBalance.keenEdgeCritBonus * (progress.keenPower ?? 1) : 0;
  const rank = effectiveAttributes(progress, now).critical;
  return combatBalance.baseCriticalChance + rank + bonus;
}

// Above 100%, the low end of the same roll upgrades guaranteed crits.
export function critOdds(percent: number) {
  const any = Math.min(1, percent / 100);
  const supercrit = Math.min(1, Math.max(0, (percent - 100) / 100));
  return { any, supercrit, ordinaryCrit: any - supercrit };
}

export function critTier(percent: number, roll: number) {
  const { any, supercrit } = critOdds(percent);
  return roll < supercrit ? 2 : any === 1 || roll < any ? 1 : 0;
}

export function expectedCritPower(percent: number, bonus = 0) {
  const { any, supercrit } = critOdds(percent);
  return 1 - any + (any + supercrit) * (combatBalance.criticalMultiplier + bonus);
}

export function manaRegen(p:Progress,now:number) {
  return resourceTick('wizard',effectiveAttributes(p,now).autoRage,p)!.amount;
}
export function criticalMultiplier(progress: Progress, autoStreak = 0, now=Date.now(), tier = 1) {
  const set = activeSet(progress);
  const base = set === 'assassin' ? setBalance.assassinCrit : combatBalance.criticalMultiplier;
  const streak = set === 'duelist' ? Math.max(0, autoStreak - 1) : 0;
  return ((base + bladeEffect(progress, 'skeleton')) * tier * 2 ** streak + (perkRank(progress,'critical',now) >= 25 ? 0.5 : 0)) * (1 + activeStacks(progress.freeze,now) / 10);
}

export function manualRage(progress: Progress) {
  const extra = activeSet(progress) === 'berserker' ? combatBalance.baseAutoRage * setBalance.fractionalRage : 0;
  return manualResourceChange('warrior', progress.rage).delta + extra;
}

export function masteryMultiplier(rank: number) {
  return 1 + rank * combatBalance.abilityPowerPercentPerPoint / 100;
}

export function attacksPerSecond(haste: number) {
  return combatBalance.baseAttacksPerSecond * (1 + haste * combatBalance.hastePerLevel);
}

export function autoAttackInterval(haste: number) {
  return 1000 / attacksPerSecond(haste);
}

export function autoAttackRage(rank: number) {
  return combatBalance.baseAutoRage + combatBalance.autoRagePerLevel * rank;
}

export function rageCapacity(masteryRank: number) {
  return resourceCapacity('warrior', masteryRank);
}

export const classResourceArchitecture = {
  warrior: { resource: classAffinities.warrior.resource, baseCapacity: combatBalance.baseRageCapacity, capacityPerMastery: combatBalance.rageCapacityPerPoint, spiritEffect: 'rage per auto-attack' },
  wizard: { resource: classAffinities.wizard.resource, baseCapacity: 200, capacityPerMastery: 20, spiritEffect: 'mana restored per 2-second tick', tickIntervalMs: 2000, manaPerSpirit: wizardBalance.manaPerSpirit },
  rogue: { resource: classAffinities.rogue.resource, baseCapacity: 100, capacityPerMastery: 2, spiritEffect: 'tick frequency', baseRegen: 20, baseTickIntervalMs: 2000,
    tickIntervalMs: (spirit: number) => 2000 / (1 + spirit * 0.10) },
} as const;

type CharacterClass = keyof typeof classResourceArchitecture;
export function resourceCapacity(classId: CharacterClass, mastery: number, flatBonus = 0) {
  const rule = classResourceArchitecture[classId];
  return rule.baseCapacity + mastery * rule.capacityPerMastery + flatBonus;
}

export function generatedResource(amount: number, loadout?: BladeLoadout) {
  return amount > 0 && loadout ? amount * (1 + bladeEffect(loadout, 'wisp') / 100) : amount;
}

export function resourceTick(classId: CharacterClass, spirit: number, loadout?: BladeLoadout) {
  if (classId === 'warrior') return null;
  const { wizard, rogue } = classResourceArchitecture;
  return classId === 'wizard'
    ? { intervalMs: wizard.tickIntervalMs, amount: generatedResource(spirit * wizard.manaPerSpirit, loadout) }
    : { intervalMs: rogue.tickIntervalMs(spirit), amount: generatedResource(rogue.baseRegen, loadout) };
}

export const resourceName = (p?:Progress|null) => classes[p?.classId ?? 'warrior'].resource;
export function energyRate(p:Progress,now:number) {
  const tick = resourceTick('rogue',effectiveAttributes(p,now).autoRage,p)!;
  return tick.amount*1000/tick.intervalMs*((p.adrenalineUntil ?? 0)>now ? 1+(rogueRules.rushMultiplier-1)*(p.adrenalinePower??1) : 1);
}
export function settleEnergy(p:Progress,now:number) {
  if (p.classId!=='rogue' || now<=(p.energyAt ?? -1)) return p;
  let from=p.energyAt ?? now, rage=p.rage;
  const boundaries=[p.adrenalineUntil,p.wisps.attributes,p.expeditionBuffs?.enlightenment]
    .filter((end):end is number => end!==undefined && end>from && end<now).sort((a,b)=>a-b);
  for (const end of [...boundaries,now]) {
    rage=Math.min(combatRageCapacity(p,from),rage+energyRate(p,from)*(end-from)/1000);
    from=end;
  }
  return {...p,rage:Math.min(rage,combatRageCapacity(p,now)),energyAt:now};
}
export function manualResourceChange(classId: CharacterClass, available: number) {
  if (classId === 'warrior') return { delta: combatBalance.manualRage, multiplier: 1 };
  return { delta: 0, multiplier: 1 };
}

export function ultimateDamage(progress: Progress, now = Date.now()) {
  const bonuses = equippedBonuses(progress.gear);
  const multiplier = (1 + recipes.stride.value / 100 * (bonuses.effects.stride ?? 0)) * (bonuses.rings.has('comet') && currentEncounter(progress).enemy.kind === 'boss' ? 2 : 1);
  return weaponDamage(progress, combatBalance.ultimateMultiplier * (1 + bladeEffect(progress,"dragon") / 100) * multiplier * (1 + buffValue(progress,'wanderer',now)/100), enrageFactor(progress, now), now);
}

export function abilityBuffEndsAt(progress: Progress, action: Ability) {
  if (action === 'calmMind') return progress.calmUntil ?? 0;
  if (action === 'enrage') return progress.enrageUntil;
  if (action === 'keenEdge') return progress.keenEdgeUntil;
  if (action === 'rageSurge' && progress.rageSurge) {
    return progress.rageSurge.nextTick + (progress.rageSurge.remaining - 1) * tickInterval;
  }
  return 0;
}

export function executeWindowOpen(hp: bigint, maxHp: bigint) {
  return hp > 0 && hp * 100n < maxHp * BigInt(executeHealthPercent);
}

function abilityCostMultiplier(progress: Progress, action: Ability) {
  return equippedBonuses(progress.gear).rings.has('archon') && abilities[action].cost && action !== 'execute' ? setBalance.archonCost : 1;
}

export function globalCooldownMs(p:Progress, action:Ability) {
  return action === 'calmMind' ? 0 : resourceGcdMs[classAffinities[p.classId ?? 'warrior'].resource];
}

export function abilityCost(progress:Progress, action:Ability, now=Date.now()) {
  if (action === 'execute') return progress.rage;
  let base = action === 'overload' ? overloadValues(progress,now).cost : abilities[action].cost;
  if (isWizardSpell(action)) {
    const {fixedCostShare,referenceMana,calmMultiplier}=wizardBalance;
    base *= fixedCostShare + (1-fixedCostShare)*combatRageCapacity(progress,now)/referenceMana;
    if ((progress.calmUntil ?? 0)>now) base *= calmMultiplier;
  }
  return Math.round(base * abilityCostMultiplier(progress,action) * (progress.classId !== 'rogue' && perkRank(progress,'autoRage',now)>=25 ? 0.9 : 1));
}

function abilityEffectiveness(progress: Progress, action: Ability, now = Date.now()) {
  const rank = effectiveAttributes(progress, now).abilityPower;
  // Terminate already gains damage from the extra rage supplied by Mastery.
  const power = masteryMultiplier(rank);
  return (abilities[action].multiplier ? 1 + bladeEffect(progress,'demon') / 100 : 1) * (action === 'execute' ? 1 : power) *
    (activeSet(progress) === 'channeler' && progress.rage >= combatRageCapacity(progress, now) ? setBalance.channelerPower : 1) *
    (abilityCostMultiplier(progress, action) > 1 ? setBalance.archonPower : 1);
}

export function extendedDuration(progress: Progress, duration: number) {
  return Math.round(duration * (100 + recipes.persistence.value * (equippedBonuses(progress.gear).effects.persistence ?? 0)) / 100);
}
export function abilityDescription(progress: Progress, action: Ability, now=Date.now()) {
  const ability = abilities[action];
  const power = abilityEffectiveness(progress, action,now) * (ability.multiplier ? 1 + buffValue(progress,'empowerment',now)/100 : 1);
  const effect = (base: number, shift = 0) => ({ value: base * power + shift, modified: power !== 1 });
  const direct = (base: number) => ({ value: base * power * (perkRank(progress,'abilityPower',now) >= 50 ? 1.3 : 1), modified: power !== 1 || perkRank(progress,'abilityPower',now) >= 50 });
  const seconds = ability.cooldown * (perkRank(progress,'abilityPower',now) >= 25 ? 0.9 : 1);
  const cooldown = ability.cooldown ? ` ${seconds}s cooldown.` : '';
  if (action === 'overload') {
    const {stacks,multiplier} = overloadValues(progress,now);
    return [ability.description, ' '+Math.round(multiplier*power*100)/100+'× damage · '+stacks+' stacks · '+Math.max(0,Math.ceil(((progress.overload?.until ?? 0)-now)/1000))+'s left'];
  }
  const mastery=masteryMultiplier(effectiveAttributes(progress,now).abilityPower);
  const n=(v:number)=>Math.round(v*100)/100;
  const hit=(v:number)=>n(direct(v).value)+'× tap damage';
  switch(action){
    case 'sinister':return ['Deal '+hit(ability.multiplier)+' and Mark the enemy.',cooldown];
    case 'ambush':return ['Deal '+hit(ability.multiplier)+' and Mark an enemy at 90% HP or higher.',cooldown];
    case 'eviscerate':return ['Deal '+hit(ability.multiplier)+', doubled when consuming Mark.',cooldown];
    case 'shiv':{const stacks=Math.floor(rogueRules.shivStacks*mastery+1e-9);return ['Deal '+hit(ability.multiplier)+' and apply '+stacks+' Poison stacks; '+(2*stacks)+' when consuming Mark.',cooldown];}
    case 'slice':return ['+'+n(rogueRules.sliceSpeed*power)+'% auto speed for 15s; consume Mark for 30s.',cooldown];
    case 'relentless':return ['Restore up to '+n(rogueRules.refund*power)+' Energy on consuming Mark (max 80% of cast cost) for 10s.',cooldown];
    case 'deathMark':return ['Mark the enemy and reapply after '+Math.floor(rogueRules.reapplications*power+1e-9)+' consumptions.',cooldown];
    case 'adrenaline':return [n(1+(rogueRules.rushMultiplier-1)*power)+'× Energy regeneration for 15s.',cooldown];
    case 'coldBlood':return [ability.description,cooldown];
    case 'fireball':return ['Deal '+hit(ability.multiplier)+' as Fire.',cooldown];
    case 'frostbolt':return ['Deal '+hit(ability.multiplier)+' as Frost; apply '+Math.floor(mastery+1e-9)+' Freeze stack(s) for 10s. Each increases critical damage received by 10%.',cooldown];
    case 'arcaneBlast':return ['Deal '+hit(ability.multiplier)+' as Arcane each second for 5s. Casts overlap.',cooldown];
    case 'calmMind':return ['Halve spell mana costs for '+n(wizardBalance.calmDuration*power/1000)+'s. Ignores global cooldown.',cooldown];
    case 'fireblast':return ['Deal '+hit(ability.multiplier)+' as Fire. Burn adds 50% over 6s.',cooldown];
    case 'frostShard':return ['Deal '+hit(ability.multiplier)+' as Frost, or '+hit(20)+' against Frozen enemies.',cooldown];
    case 'attunement':return ['Deal '+hit(ability.multiplier)+' as Arcane; gain +'+n(10*mastery)+'% tap damage per stack for 10s (max 10).',cooldown];
    case 'ignite':return ['Deal '+hit(ability.multiplier)+' as Fire and explode remaining Burn for double damage.',cooldown];
  }
  switch (action) {
    case 'exploit': return ['After a critical hit, deal ', direct(ability.multiplier), '\u00d7 tap damage.'];
    case 'crush': return ['Deal ', direct(ability.multiplier), '\u00d7 tap damage.'];
    case 'rupture': return ['Deal ', direct(abilities.rupture.multiplier), '\u00d7 tap damage, then ', effect(abilities.rupture.bleedMultiplier), `\u00d7 every 2 seconds for ${abilities.rupture.bleedTicks * bleedInterval / 1000}s. Each cast adds its own bleed.`, cooldown];
    case 'rageSurge': return ['Gain ', effect(10), '% of maximum rage (', effect(ragePerSurgeTick(progress,now)), `) per second for ${extendedDuration(progress,rageSurgeTicks)}s.`, cooldown];
    case 'enrage': return ['Deal ', effect(1, 1), `\u00d7 tap damage for ${extendedDuration(progress,enrageDuration) / 1000}s.`, cooldown];
    case 'execute': return [`Below ${executeHealthPercent}% enemy HP, deal `, direct(ability.multiplier), '\u00d7 tap damage per rage spent.', cooldown];
    case 'keenEdge': return ['Add ', effect(combatBalance.keenEdgeCritBonus), ` percentage points of critical chance for ${extendedDuration(progress,keenEdgeDuration) / 1000}s.`, cooldown];
    case 'bloodFrenzy': return ['Consume all bleeds for their remaining damage and gain ', effect(ragePerBleedTick), ' rage per remaining tick. Requires a bleed.', cooldown];
    case 'sunder': return ['The enemy takes ', effect(sunderDamagePerStack), `% more damage from all sources per stack for ${extendedDuration(progress,sunderDuration) / 1000}s, up to ${sunderStackCap} stacks. Each cast refreshes the timer.`, cooldown];
  }
  return [ability.description];
}

export function abilityReady(progress: Progress, action: Ability, now: number) {
  const ability = abilities[action];
  if (globalCooldownMs(progress,action) && (progress.globalCooldownUntil ?? 0)>now) return false;
  if (action==='ambush' && progress.hp*100n<currentEncounter(progress).enemy.hp*BigInt(rogueRules.ambushHp)) return false;
  if (action==='coldBlood' && progress.coldBloodReady) return false;
  return classAbilities(progress.classId).includes(action) && progress.offlineSince === undefined && progress.hp > 0 && progress.abilitySlots.includes(action) && levelProgress(progress.xp).level >= ability.level &&
    (action === 'execute' ? progress.rage > 0 : progress.rage >= abilityCost(progress, action,now)) && (!ability.cooldown || (progress.cooldowns[action] ?? 0) <= now) &&
    (action !== 'bloodFrenzy' || (progress.bleeds.some(b=>remainingBleedTicks(b,now)>0) && !statusImmunities(currentEncounter(progress).enemy.name).includes('bleed'))) &&
    (action !== 'exploit' || progress.exploitReady) && (action !== 'rageSurge' || !progress.rageSurge) &&
    (action !== 'execute' || executeWindowOpen(progress.hp, currentEncounter(progress).enemy.hp)) &&
    abilityBuffEndsAt(progress, action) <= now;
}

export function autoCastSlots(characterLevel: number) {
  return Math.min(abilitySlotCount, Math.max(0, 1 + Math.floor((characterLevel - autoCastLevel) / autoCastInterval)));
}

export function configureAutoCast(progress: Progress, slot: number, mode: AutoCastMode | null): Progress {
  if (!Number.isInteger(slot) || slot < 0 || slot >= abilitySlotCount || slot >= progress.abilitySlots.length) return progress;
  const selected = progress.autoCastBySlot[slot];
  if ((selected ?? null) === mode) return progress;
  const autoCastBySlot = { ...progress.autoCastBySlot };
  if (mode === null) {
    delete autoCastBySlot[slot];
  } else {
    const ability = progress.abilitySlots[slot];
    const level = levelProgress(progress.xp).level;
    if (!ability || abilities[ability].level > level ||
        (!selected && Object.keys(autoCastBySlot).length >= autoCastSlots(level))) return progress;
    autoCastBySlot[slot] = mode;
  }
  return { ...progress, autoCastBySlot };
}

export function nextAutoCast(progress: Progress, now: number) {
  if (progress.offlineSince !== undefined || !autoCastSlots(levelProgress(progress.xp).level)) return undefined;
  progress=settleEnergy(progress,now);
  const candidates = progress.abilitySlots.filter((ability, slot): ability is Ability => {
    if (slot >= abilitySlotCount || ability === null) return false;
    const mode = progress.autoCastBySlot[slot];
    return mode !== undefined &&
      (mode !== 'fullRage' || progress.rage >= combatRageCapacity(progress, now)) &&
      abilityReady(progress, ability, now);
  });
  if (progress.classId!=='rogue') return candidates[0];
  const marked=!!progress.mark;
  const eligible=candidates.filter(id=>{
    if (!isRogueAbility(id)) return false;
    if (id==='sinister' && marked) return false;
    if (id==='adrenaline' && (progress.adrenalineUntil ?? 0)>now) return false;
    if (id==='relentless' && (progress.relentlessUntil ?? 0)>now) return false;
    if (id==='slice' && (progress.sliceUntil ?? 0)>now) return false;
    if (id==='deathMark' && progress.mark?.reapplications) return false;
    if (id==='coldBlood' && !(marked && candidates.includes('eviscerate'))) return false;
    if (progress.coldBloodReady && (id==='shiv' || id==='sinister' || id==='slice') && progress.abilitySlots.some((a,i)=>a==='eviscerate' && progress.autoCastBySlot[i])) return false;
    if (!marked && !(id==='eviscerate' && progress.coldBloodReady) && consumesMark(id) && progress.abilitySlots.some((id,i)=>id==='sinister' && progress.autoCastBySlot[i])) return false;
    return true;
  });
  if (eligible.includes('ambush')) return 'ambush';
  if (eligible.includes('coldBlood')) return 'coldBlood';
  if (progress.coldBloodReady && eligible.includes('eviscerate')) return 'eviscerate';
  return eligible[0];
}

export function currentDefense(progress: Progress) {
  return encounterDefense(progress.dungeonIndex, Number(progress.floorId), currentEncounter(progress).enemy.kind);
}

export function damageAgainstEnemy(progress: Progress, damage: bigint, now: number) {
  const sunder = progress.sunder;
  const adjusted = scaled(damage, sunder && sunder.until > now ? 1 + sunderDamagePerStack * (sunder.potency ?? sunder.stacks) / 100 : 1);
  return damage ? roundRatio(adjusted, BigInt(currentDefense(progress))) || 1n : 0n;
}

function remainingBleedTicks(b:Bleed, now:number) {
  // When cast and tick share a timestamp, the transaction that settles first owns that tick.
  const due = Math.max(0,Math.ceil((now-b.nextTick)/bleedInterval));
  return Math.max(0,b.remaining-due);
}

function nextBleedTime(p:Progress,now:number) {
  const prior = p.bleeds.find(b=>(b.until ?? b.nextTick+(b.remaining-1)*bleedInterval) > now);
  if (!prior) return now + bleedInterval;
  return prior.nextTick + Math.max(0,Math.floor((now-prior.nextTick)/bleedInterval)+1)*bleedInterval;
}

function advanceTicks<Tick extends TimedTicks>(effect: Tick, now: number, interval = tickInterval): Tick | null {
  if (effect.remaining <= 1) return null;
  const nextTick = effect.nextTick + interval;
  return { ...effect, remaining: effect.remaining - 1, nextTick: nextTick > now ? nextTick : now + interval };
}

function addRage(progress: Progress, amount: number, now: number) {
  return Math.min(combatRageCapacity(progress, now), progress.rage + generatedResource(amount, progress));
}

export type DamageHit = {
  tickAt?:number;
  source: FamiliarId | 'character' | 'bleed' | 'poison' | 'burn' | 'curse';
  damage: bigint;
  affinity: ReturnType<typeof affinityPercent>;
  tier: number;
};

type Move = { hits: DamageHit[]; progress: Progress; damage: bigint; spend: number; critical: boolean; supercrit: boolean };
export function resolveAttack(progress: Progress, action: Attack, stepBalance: number, now = Date.now(), roll = Math.random, autocast = false): Move | null {
  if (progress.offlineSince !== undefined && typeof action === 'string' && (action in abilities || action === 'rageTick')) return null;
  if (autocast && !autoCastSlots(levelProgress(progress.xp).level)) return null;
  if (progress.classId==='rogue') {
    progress=settleEnergy(progress,now);
    if (action==='energyTick') return {progress,damage:0n,hits:[],spend:0,critical:false,supercrit:false};
  }
  if (progress.classId === 'wizard' && (action === 'manaTick' || (progress.manaTickAt ?? Infinity)<=now)) {
    if (progress.classId !== 'wizard' || (progress.manaTickAt ?? now) > now) return null;
    let time = progress.manaTickAt ?? now;
    let rage = progress.rage;
    // Split only at stat/buff expiries, including when the app resumes after a pause.
    const boundaries = [(progress.calmUntil ?? 0)+1,progress.wisps.attributes,progress.expeditionBuffs?.enlightenment]
      .filter((v): v is number => v !== undefined && v > time && v <= now).sort((a,b)=>a-b);
    for (const until of [...boundaries, now+1]) {
      const count = Math.ceil((until-time)/2000);
      if (count > 0) { rage = Math.min(combatRageCapacity(progress,time),rage+count*manaRegen(progress,time)); time += count*2000; }
    }
    progress = {...progress,rage:Math.min(rage,combatRageCapacity(progress,now)),manaTickAt:time};
    if (action === 'manaTick') return {progress,damage:0n,hits:[],spend:0,critical:false,supercrit:false};
  }
  if (action === 'manaTick' || action==='energyTick') return null;
  if (progress.wisps.attributes && progress.wisps.attributes <= now) {
    const { attributes: _expired, ...wisps } = progress.wisps;
    progress = { ...progress, wisps, rage: Math.min(progress.rage, combatRageCapacity(progress, now)) };
  }
  if (progress.expeditionBuffs?.enlightenment && progress.expeditionBuffs.enlightenment <= now) {
    const { enlightenment: _expired, ...expeditionBuffs } = progress.expeditionBuffs;
    progress = { ...progress, expeditionBuffs, rage: Math.min(progress.rage,combatRageCapacity(progress,now)) };
  }
  return resolveMove(progress, action, stepBalance, now, roll, autocast);
}

export function titanPercent(kind: string, rank = 0) {
  return 100 + (kind === 'ordinary' ? 0 : recipes.titan.value * rank);
}

function targetDamage(progress: Progress, now: number) {
  const gear = equippedBonuses(progress.gear);
  const enemy = currentEncounter(progress).enemy;
  const opening = gear.rings.has('dawn') && progress.hp * 5n > enemy.hp * 4n ? 1.25 : 1;
  const bleed = gear.rings.has('hemorrhage') && !statusImmunities(enemy.name).includes('bleed') ? 1 + Math.min(3, progress.bleeds.length) * 0.25 : 1;
  const still = now >= (progress.lastActivityAt ?? progress.manualAt) + stillnessDelay ? 1 + recipes.stillness.value * (gear.effects.stillness ?? 0)/100 : 1;
  const targetFactor = still * opening * bleed * (titanPercent(enemy.kind,gear.effects.titan) / 100) * (gear.rings.has('hunter') && executeWindowOpen(progress.hp, enemy.hp) ? 1.2 : 1);
  return (value: bigint) => damageAgainstEnemy(progress, targetFactor === 1 ? value : scaled(value, targetFactor), now);
}

// Ten-thousandths preserve small Proficiency bonuses even on a one-damage hit.
export const familiarUnit = 10000n;
export function familiarHitDamage(progress: Progress, familiar: Familiar, now: number, affected = targetDamage(progress,now), rawUnits = false) {
  if (away(progress.expeditions,familiar.id,now)) return 0n;
  const state = progress.familiars[familiar.id];
  const gear = equippedBonuses(progress.gear);
  const stats = effectiveAttributes(progress, now);
  const idle = beastmasterActive(progress, now) ? setBalance.idleDamage : 1;
  const base = familiarBaseDamage(familiar, state);
  const inherited = gear.rings.has('caller') ? scaled(weaponDamage(progress, 1, enrageFactor(progress, now), now), 0.005) : 0n;
  const raw = inherited + scaledWithEchoes(base, (1 + familiarDamageBonus(stats.familiarDamage) / 100) *
    idle, progress.prestigeBonus);
  const rank = progress.expeditions?.roster[familiar.id]?.rank ?? 0;
  const hit = affected(perkRank(progress,'familiarDamage',now) >= 25 && currentEncounter(progress).enemy.kind !== 'ordinary' ? scaled(raw, 1.25) : raw);
  const units = hit * BigInt(100 + rank * expeditionRules.damagePercent) * BigInt(100 + buffValue(progress,'companionship',now));
  return rawUnits ? units : typedDamage(units,regionAffinity(currentEncounter(progress).dungeon.id),familiar.damageType);

}

export const poisonRules = statusRules.poison;
export function poisonChance(p: Progress) {
  const chance = bladeEffect(p, 'rat');
  return chance && !statusImmunities(currentEncounter(p).enemy.name).includes('poison') ? chance / 100 : 0;
}

export function addCurse(p:Progress, now:number):Progress {
  const base=weaponDamage(p,1,enrageFactor(p,now),now);
  return {...p,curses:[...(p.curses ?? []),{base,tick:1,nextTick:now+statusRules.curse.interval}]};
}

export function addPoison(p: Progress, stacks: number, first: number, last = first, shiv = false): Progress {
  if (!stacks) return p;
  const prior = p.poison && p.poison.until > first ? p.poison : undefined;
  const base = weaponDamage(p, 1, enrageFactor(p, first), first) * BigInt(stacks);
  return { ...p, poison: { stacks: stacks + (prior?.stacks ?? 0), base: base + (prior?.base ?? 0n),
    ...((shiv || prior?.shivStacks) && {shivBase:(prior?.shivBase ?? 0n)+(shiv?base:0n),shivStacks:(prior?.shivStacks ?? 0)+(shiv?stacks:0)}),
    remainder: prior?.remainder ?? 0, nextTick: prior?.nextTick ?? first + poisonRules.interval, until: last + poisonRules.duration } };
}

export function weaponHitPreview(p: Progress, action: 'normal' | 'auto', now: number, critRoll = 1) {
  const base = p.poison ? { ...p, poison: undefined } : p;
  let first = true;
  const move = resolveAttack(base, action, 0, now, () => {
    if (!first) return 1;
    first = false;
    return critRoll;
  });
  return move?.hits.reduce((sum,hit)=>hit.source === 'character' ? sum+hit.damage : sum,0n) ?? 0n;
}

export function autoHitDps(p: Progress, now: number) {
  const odds = critOdds(criticalChance(p,now));
  const expected = [[1-odds.any,1],[odds.ordinaryCrit,odds.supercrit],[odds.supercrit,0]]
    .reduce((sum,[weight,roll]) => weight ? sum + weight*Number(weaponHitPreview(p,'auto',now,roll)) : sum,0);
  return expected*1000/combatInterval(p,now);
}

function familiarCritExpectation(p:Progress,now:number) {
  if (activeSet(p)!=='wildstalker') return 1;
  const odds = critOdds(criticalChance(p,now)*setBalance.familiarCrit);
  const power = (combatBalance.criticalMultiplier+bladeEffect(p,'skeleton'))*(1+activeStacks(p.freeze,now)/10);
  return 1-odds.any + power*(odds.ordinaryCrit+2*odds.supercrit);
}

function symbiosisDamage(p:Progress,now:number) {
  const percent = bladeEffect(p,'treant');
  if (!percent) return 0n;
  // Measure pre-affinity familiar output in fixed-point units. The auto applies Nature and target modifiers.
  let units = 0n;
  for (const f of familiars) {
    const level = p.familiars[f.id]?.level;
    if (level) units += familiarHitDamage(p,f,now,value=>value,true)*BigInt(level)/BigInt(f.interval);
  }
  return roundRatio(scaled(units,familiarCritExpectation(p,now))*BigInt(percent),familiarUnit*100n);
}

export function familiarCombatStats(progress: Progress, now: number) {
  const affected = targetDamage(progress, now);
  const critPower = familiarCritExpectation(progress,now);
  const rows = familiars.map(familiar => {
    const level = progress.familiars[familiar.id]?.level ?? 0;
    const units = familiarHitDamage(progress, familiar, now, affected);
    // Convert only the final display value after removing the fixed-point scale.
    const damage = Number(units / familiarUnit) + Number(units % familiarUnit) / Number(familiarUnit);
    const speed = away(progress.expeditions,familiar.id,now) ? 0 : level / familiar.interval;
    return { level, damage, speed, dps: damage * speed * critPower };
  });
  return { rows, total: rows.reduce((sum, row) => sum + row.dps, 0) };
}

function resolveMove(progress: Progress, action: Exclude<Attack,'manaTick'|'energyTick'>, stepBalance: number, now: number, roll: () => number, autocast: boolean): Move | null {
  if (!progress.hp) return null;
  const gear = equippedBonuses(progress.gear);
  if (action === 'normal' || action === 'ultimate' || (typeof action === 'string' && action in abilities)) {
    progress = {...progress, lastActivityAt:now};
  }
  const {dungeon, enemy} = currentEncounter(progress);
  const profile = regionAffinity(dungeon.id);
  const bleedImmune = statusImmunities(enemy.name).includes('bleed');
  if (bleedImmune && progress.bleeds.length) {
    progress={...progress,bleeds:[]};
    if (action==='bleed') return {progress,damage:0n,hits:[],spend:0,critical:false,supercrit:false};
  }
  const affected = targetDamage(progress, now);
  const hits: DamageHit[] = [];
  let damage = 0n;
  function recordHit(amount: bigint, source: DamageHit['source'], tier = 0, type?: DamageType, tickAt?:number) {
    if (!amount) return;
    damage += amount;
    const affinity = type ? affinityPercent(profile, type) : 100;
    const existing = hits.find(hit => hit.source === source && hit.tier === tier && hit.affinity === affinity && hit.tickAt === tickAt);
    if (existing) existing.damage += amount;
    else hits.push({ source, damage: amount, affinity, tier, ...(tickAt!==undefined && {tickAt}) });
  }
  function direct(amount: bigint, type: DamageType) {
    const units = typedDamage(amount * 2n, profile, type) + BigInt(progress.affinityRemainder ?? 0);
    const remainder = Number(units % 2n);
    if (remainder !== (progress.affinityRemainder ?? 0)) progress = {...progress, affinityRemainder:remainder};
    return units / 2n;
  }
  let critical = false, supercrit = false;
  let spend = 0;
  const set = activeSet(progress);
  const autoRage = combatAutoRage(progress, now);
  const idle = beastmasterActive(progress, now) ? setBalance.idleDamage : 1;
  const critPower = (set === 'assassin' ? setBalance.assassinCrit : combatBalance.criticalMultiplier) + bladeEffect(progress, 'skeleton');
  const canExploit = (!progress.classId || progress.classId === 'warrior') && levelProgress(progress.xp).level >= abilities.exploit.level;

  function familiarAttack(hits: FamiliarHits) {
    for (const familiar of familiars) {
      const state = progress.familiars[familiar.id];
      const count = hits[familiar.id];
      if (!state || !count || !Number.isSafeInteger(count) || count < 0 || away(progress.expeditions,familiar.id,now)) continue;
      const normal = familiarHitDamage(progress, familiar, now, affected);
      const counts = [count, 0, 0];
      if (set === 'wildstalker') {
        const chance = criticalChance(progress, now) * setBalance.familiarCrit;
        for (let swing = 0; swing < count; swing++) {
          const tier = critTier(chance, roll());
          if (!tier) continue;
          counts[0]--;
          counts[tier]++;
          critical = true;
          supercrit ||= tier === 2;
        }
      }
      let carry = BigInt(progress.familiarRemainder ?? 0);
      for (const [tier, swings] of counts.entries()) {
        if (!swings) continue;
        const units = scaled(normal * BigInt(swings), tier ? (combatBalance.criticalMultiplier + bladeEffect(progress, 'skeleton')) * tier * (1+activeStacks(progress.freeze,now)/10) : 1) + carry;
        recordHit(units / familiarUnit, familiar.id, tier, familiar.damageType);
        carry = units % familiarUnit;
      }
      const remainder = Number(carry);
      if(remainder !== (progress.familiarRemainder??0)) progress={...progress,familiarRemainder:remainder};
      if (set === 'soulbinder' && (!progress.classId || progress.classId==='warrior')) progress = { ...progress, rage: addRage(progress, count * autoRage * setBalance.fractionalRage, now) };
    }
  }

  function tickPoison() {
    const poison = progress.poison;
    if (!poison || Math.min(poison.nextTick, poison.until) > now) return;
    const ticks = Math.floor((Math.min(now, poison.until) - poison.nextTick) / poisonRules.interval) + 1;
    const nextTick = poison.nextTick + ticks * poisonRules.interval;
    const divisor = BigInt(poisonRules.duration / poisonRules.interval);
    const units = poison.base * BigInt(ticks) + BigInt(poison.remainder ?? 0);
    const low=poison.base/divisor, extra=units/divisor-low*BigInt(ticks);
    recordHit(affected(low)*(BigInt(ticks)-extra)+affected(low+1n)*extra,'poison');
    progress = { ...progress, poison: now < poison.until ? { ...poison, nextTick, remainder:Number(units%divisor) } : undefined };
  }

  function characterAttack(kind: 'normal' | 'auto', genuine: boolean) {
    tickPoison();
    if (damage >= progress.hp) return;
    const manual = kind === 'normal';
    if (manual && genuine) {
      const elapsed = now - progress.manualAt;
      const previous = elapsed >= 0 && elapsed < comboWindow ? progress.flurryStacks ?? 0 : 0;
      progress = { ...progress, manualAt: now, hasTappedToAttack: true,
        flurryStacks: gear.effects.flurry ? Math.min(comboLimit, previous + 1) : 0,
        lifetime: { ...progress.lifetime, taps: progress.lifetime.taps + 1 } };
    }
    let comboHit = manual && genuine;
    do {
      const tier = critTier(criticalChance(progress, now), roll());
      const crit = tier > 0;
      supercrit ||= tier === 2;
      const streak = !manual && set === 'duelist' ? crit ? Math.min(setBalance.streakCap, progress.critStreak + 1) : 0 : progress.critStreak;
      let multiplier = manual ? tapBuff(progress,now) : 1;
      let rage = manual ? manualRage(progress) : autoRage;
      if (comboHit) multiplier *= 1 + recipes.flurry.value * (progress.flurryStacks ?? 0) * (gear.effects.flurry ?? 0) / 100;
      comboHit = false;
      if (crit && perkRank(progress,'critical',now) >= 50) rage += 3;
      if (crit && gear.rings.has('well')) rage += 3;
      if (manual && perkRank(progress,'damage',now) >= 25) multiplier *= 1.25;
      if (manual && perkRank(progress,'damage',now) >= 50 && executeWindowOpen(progress.hp, currentEncounter(progress).enemy.hp)) multiplier *= 2;
      if (!manual && perkRank(progress,'haste',now) >= 50 && currentEncounter(progress).enemy.kind !== 'ordinary') multiplier *= 2;
      if (crit && set === 'ravager') rage *= setBalance.ravagerRage;

      if (manual && (!progress.classId || progress.classId === 'warrior') && set === 'bloodreaver' && progress.rage >= setBalance.bloodCost) {
        progress = { ...progress, rage: progress.rage - setBalance.bloodCost };
        multiplier *= setBalance.bloodDamage;
      }
      const hit = affected(weaponDamage(progress, multiplier * (manual ? 1 : idle), enrageFactor(progress, now), now));
      const normal = manual ? scaled(hit,manualFactor(progress,now)) : hit;
      const amount = crit ? scaled(normal, criticalMultiplier(progress, manual ? 0 : streak, now, tier)) : normal;
      const type = weaponType(progress);
      recordHit(direct(manual && genuine ? amount * BigInt(furyMultiplier(progress.wisps, now)) : amount, type), 'character', tier, type);
      if (!manual && progress.equippedBlade === 'treant') {
        const bonus = symbiosisDamage(progress,now);
        recordHit(direct(affected(bonus),'nature'),'character',0,'nature');
      }
      const chance = manual ? 0 : poisonChance(progress);
      if (chance && damage < progress.hp) {
        const guaranteed = Math.floor(chance);
        const remainder = chance - guaranteed;
        const stacks = guaranteed + Number(remainder > 0 && roll() < remainder);
        progress = addPoison(progress, stacks, now);
      }
      critical ||= crit;
      progress = { ...progress, rage: (progress.classId === 'wizard' || progress.classId === 'rogue') ? progress.rage : addRage(progress, rage, now), critStreak: streak,
        exploitReady: progress.exploitReady || (crit && canExploit && action !== 'exploit') };
      if (!manual && set === 'chronomancer') {
        const cooldowns = { ...progress.cooldowns };
        for (const id of abilityOptions) if ((cooldowns[id] ?? 0) > now) cooldowns[id] = Math.max(now, cooldowns[id]! - setBalance.cooldownMs);
        progress = { ...progress, cooldowns };
      }
    } while (set === 'stormbringer' && damage < progress.hp && roll() < setBalance.chainChance);

    if (manual && genuine && critical && perkRank(progress,'familiarDamage',now) >= 50)
      familiarAttack(Object.fromEntries(Object.keys(progress.familiars).map(id => [id, 1])));
    if (manual && genuine && set === 'commander') {
      const taps = (progress.commanderTaps + 1) % setBalance.commanderTaps;
      progress = { ...progress, commanderTaps: taps };
      if (!taps) familiarAttack(Object.fromEntries(Object.keys(progress.familiars).map(id => [id, 1])));
    }
  }

  const tickDamage = (bleed: Bleed) => affected(scaled(bleed.damage, 1 + buffValue(progress,'empowerment',now)/100));
  if (typeof action === 'object') {
    familiarAttack(action.familiarHits ?? {});
    if (!damage) return null;
  }
  else if (action === 'ultimate') {
    if (stepBalance < stepsPerCharge) return null;
    spend = stepsPerCharge;
    const type = weaponType(progress);
    recordHit(direct(affected(ultimateDamage(progress, now)),type), 'character',0,type);
  } else if (action === 'spellTick') {
    const ticks = progress.spellTicks ?? [];
    if (!ticks.some(t=>t.at<=now)) return null;
    for (const t of ticks) if (t.at <= now) recordHit(t.damage,t.type==='fire'?'burn':'character',0,t.type);
    progress = {...progress,spellTicks:ticks.filter(t=>t.at>now)};
  } else if (action === 'curse') {
    if (!progress.curses?.some(c=>c.nextTick<=now)) return null;
    const {duration,interval} = statusRules.curse;
    const curses = progress.curses.flatMap(instance=>{
      let {tick,nextTick,carry=0}=instance;
      while (nextTick<=now && tick*interval<=duration) {
        const units = instance.base*BigInt(tick)+BigInt(carry);
        recordHit(direct(affected(units/2n),'shadow'),'curse',0,'shadow',nextTick);
        carry=Number(units%2n);
        tick++; nextTick+=interval;
      }
      return tick*interval<=duration ? [{...instance,tick,nextTick,carry}] : [];
    });
    progress={...progress,curses};
  } else if (action === 'poison') {
    if (!progress.poison || Math.min(progress.poison.nextTick, progress.poison.until) > now) return null;
    tickPoison();
  } else if (action === 'bleed') {
    if (!progress.bleeds.some(b=>Math.min(b.nextTick,b.until ?? Infinity)<=now)) return null;
    const bleeds = progress.bleeds.flatMap(bleed => {
      const until = bleed.until ?? bleed.nextTick + (bleed.remaining-1)*bleedInterval;
      const ticks = Math.min(bleed.remaining, Math.max(0,Math.floor((Math.min(now,until)-bleed.nextTick)/bleedInterval)+1));
      recordHit(tickDamage(bleed)*BigInt(ticks),'bleed');
      return now >= until ? [] : [{...bleed, nextTick:bleed.nextTick+ticks*bleedInterval,remaining:bleed.remaining-ticks}];
    });
    progress = { ...progress, bleeds };
  } else if (action === 'rageTick') {
    const surge = progress.rageSurge;
    if (!surge || surge.nextTick > now) return null;
    progress = { ...progress, rage: addRage(progress, ragePerSurgeTick(progress, now) * (progress.surgePower ?? 1), now), rageSurge: advanceTicks(surge, now) };
  } else if (action === 'normal' || action === 'auto') characterAttack(action, true);
  else {
    if (!abilityReady(progress, action, now)) return null;
    if (action==='shiv') tickPoison();
    const ability = abilities[action];
    const cost = abilityCost(progress, action,now);
    const power = abilityEffectiveness(progress, action, now);
    const enrage = enrageFactor(progress, now);
    progress = { ...progress, rage: progress.rage - cost, exploitReady: action !== 'exploit' && progress.exploitReady,
      ...(globalCooldownMs(progress,action) && {globalCooldownUntil:now+globalCooldownMs(progress,action)}),
      cooldowns: ability.cooldown ? { ...progress.cooldowns, [action]: now + ability.cooldown * (perkRank(progress,'abilityPower',now) >= 25 ? 900 : 1000) } : progress.cooldowns,
      seenAbilities: progress.seenAbilities.includes(action) ? progress.seenAbilities : [...progress.seenAbilities, action] };

    if (action === 'enrage' || action === 'rageSurge' || action === 'keenEdge') progress = {...progress,buffStarted:{...progress.buffStarted,[action]:now}};
    const markedOnCast=!!progress.mark;
    function cast(repeat=false) {
      if (action === 'bloodFrenzy') {
        let ticks = 0;
        for (const bleed of progress.bleeds) {
          recordHit(tickDamage(bleed) * BigInt(bleed.remaining), 'bleed');
          ticks += remainingBleedTicks(bleed,now);
        }
        progress = { ...progress, bleeds: [], rage: addRage(progress, ticks * ragePerBleedTick * power, now) };
        return false;
      }
      if (isRogueAbility(action)) {
        const marked=markedOnCast;
        if (!repeat && marked && consumesMark(action)) {
          const charges=progress.mark!.reapplications;
          const refund=(progress.relentlessUntil ?? 0)>now ? Math.min(Math.floor(cost*.8),rogueRules.refund*(progress.relentlessPower??1)) : 0;
          progress={...progress,mark:charges ? {reapplications:charges-1} : undefined,rage:addRage(progress,refund,now)};
        }
        if (!repeat) switch (action) {
          case 'sinister': case 'ambush': progress={...progress,mark:progress.mark ?? {reapplications:0}}; break;
          case 'deathMark': progress={...progress,mark:{reapplications:Math.floor(rogueRules.reapplications*power+1e-9)}}; break;
          case 'slice': progress={...progress,sliceStart:now,sliceUntil:now+rogueRules.sliceMs*(marked?2:1),slicePower:power}; break;
          case 'relentless': progress={...progress,relentlessUntil:now+rogueRules.refundMs,relentlessPower:power}; break;
          case 'adrenaline': progress={...progress,adrenalineUntil:now+rogueRules.rushMs,adrenalinePower:power}; break;
          case 'coldBlood': progress={...progress,coldBloodReady:true}; break;
          case 'shiv': if (!statusImmunities(enemy.name).includes('poison')) progress=addPoison(progress,Math.floor(rogueRules.shivStacks*masteryMultiplier(effectiveAttributes(progress,now).abilityPower)+1e-9)*(marked?2:1),now,now,true); break;
        }
        if (!ability.multiplier) return false;
        const tier=Math.max(progress.coldBloodReady ? 1 : 0,critTier(criticalChance(progress,now),roll()));
        if (progress.coldBloodReady) progress={...progress,coldBloodReady:false};
        const multiplier=ability.multiplier*(action==='eviscerate' && marked ? rogueRules.markedMultiplier : 1);
        const extra=!autocast && set==='spellblade' ? setBalance.spellbladeTaps : 0;
        const normal=affected(scaled(attackDamage(progress,now),(multiplier+extra)*power*(1+buffValue(progress,'empowerment',now)/100)*(perkRank(progress,'abilityPower',now)>=50 ? 1.3 : 1)));
        recordHit(direct(tier ? scaled(normal,criticalMultiplier(progress,0,now,tier)) : normal,'sharp'),'character',tier,'sharp');
        critical ||= tier>0;
        supercrit ||= tier===2;
        return tier>0;
      }
      if (isWizardSpell(action)) {
        const type = wizardDamageType(action);
        if (action === 'calmMind') {
          progress = {...progress,calmUntil:now+Math.round(wizardBalance.calmDuration*power),calmStart:now};
          return false;
        }
        const mult = wizardMultiplier(action,progress,now);
        const bonus = !autocast && set === 'spellblade' ? setBalance.spellbladeTaps : 0;
        const base = affected(scaled(attackDamage(progress,now), (mult+bonus) * power *
          (1+buffValue(progress,'empowerment',now)/100) * (perkRank(progress,'abilityPower',now)>=50 ? 1.3 : 1)));
        const normal = typedDamage(base,profile,type);
        const tier = action === 'arcaneBlast' ? 0 : critTier(criticalChance(progress,now),roll());
        if (action !== 'arcaneBlast') {
          const amount = tier ? scaled(base,criticalMultiplier(progress,0,now,tier)) : base;
          recordHit(direct(amount,type),'character',tier,type);
        }
        const result = applySpellEffect(action,progress,now,normal,statusImmunities(enemy.name).includes('burn'),masteryMultiplier(effectiveAttributes(progress,now).abilityPower));
        progress = result.progress;
        recordHit(result.dueBurn,'burn',0,'fire');
        recordHit(result.explosion,'character',0,'fire');
        critical ||= !!tier;
        supercrit ||= tier === 2;
        return tier > 0;
      }
      const chance = criticalChance(progress, now);
      const tier = ability.multiplier > 0 ? critTier(chance, roll()) : 0;
      const crit = tier > 0;
      supercrit ||= tier === 2;
      const multiplier = action === 'execute' ? cost : ability.multiplier;
      const extra = multiplier > 0 && !autocast && set === 'spellblade' ? setBalance.spellbladeTaps : 0;
      const normal = affected(weaponDamage(progress, (multiplier + extra) * power * (1+buffValue(progress,'empowerment',now)/100) * (perkRank(progress,'abilityPower',now) >= 50 ? 1.3 : 1), enrage, now));
      const type = warriorTypes[action as Ability] ?? weaponType(progress);
      recordHit(direct(crit ? scaled(normal, critPower * tier * (1+activeStacks(progress.freeze,now)/10)) : normal, type), 'character', tier, type);
      critical ||= crit;
      if (crit && canExploit && action !== 'exploit') progress = { ...progress, exploitReady: true };
      if (action === 'enrage') progress = { ...progress, enrageUntil: now + extendedDuration(progress,enrageDuration), enragePower: power };
      if (action === 'keenEdge') progress = { ...progress, keenEdgeUntil: now + extendedDuration(progress,keenEdgeDuration), keenPower: power };
      if (action === 'rageSurge') progress = { ...progress, rageSurge: { remaining: extendedDuration(progress,rageSurgeTicks), nextTick: now + tickInterval }, surgePower: power };
      if (action === 'sunder') {
        const old = progress.sunder && progress.sunder.until > now ? progress.sunder : null;
        const previous = old?.powers ?? Array.from({ length: old?.stacks ?? 0 }, () => (old?.potency ?? old!.stacks) / old!.stacks);
        const powers = [...previous, power].slice(-sunderStackCap);
        const potency = powers.reduce((sum, value) => sum + value, 0);
        progress = { ...progress, sunder: { stacks: powers.length, until: now + extendedDuration(progress,sunderDuration),
          ...(powers.some(value => value !== 1) ? { powers, potency } : {}) } };
      }
      if (action === 'rupture' && !bleedImmune) progress = { ...progress, bleeds: [...progress.bleeds, {
        damage: weaponDamage(progress, abilities.rupture.bleedMultiplier * power, enrage, now), remaining: abilities.rupture.bleedTicks, until: now + abilities.rupture.bleedTicks*bleedInterval,
        nextTick: nextBleedTime(progress,now),
      }] };
      return crit;
    }

    const crit = cast();
    if (action !== 'overload' && action !== 'attunement' && ((set === 'spellweaver' && crit) || (set === 'overlord' && roll() < Math.min(1, familiars.filter(f=>progress.familiars[f.id]?.level && !away(progress.expeditions,f.id,now)).length * setBalance.councilChance)))) {
      const repeatsBuff = action === 'rageSurge' || action === 'enrage' || action === 'keenEdge';
      if (repeatsBuff) {
        if (action === 'rageSurge') progress = { ...progress, surgePower: 2 * power };
        if (action === 'enrage') progress = { ...progress, enragePower: 2 * power };
        if (action === 'keenEdge') progress = { ...progress, keenPower: 2 * power };
      } else cast(true);
    }
    if (progress.classId !== 'rogue' && action !== 'execute' && perkRank(progress,'autoRage',now) >= 50) progress = { ...progress, rage: Math.min(combatRageCapacity(progress, now), progress.rage + generatedResource(cost / 5, progress)) };

  }
  return { hits, damage, progress, spend, critical, supercrit };
}

export type Upgrade = 'weapon' | { familiar: FamiliarId; equipBlade: boolean } | { familiar: FamiliarId; blade: true } | { familiar: FamiliarId; quantity: PurchaseQuantity } | { familiar: FamiliarId; enhancement: number };

const agreedInfusionPrices = [200n,1000n,5000n,20000n,70000n,200000n,600000n,1500000n,3500000n,7500000n,17000000n,40000000n,80000000n,200000000n,400000000n,900000000n,2000000000n];

export function upgradeCost(progress: Progress) {
  const rank = progress.weaponUpgrades;
  if (rank < agreedInfusionPrices.length) return agreedInfusionPrices[rank];
  const mid = BigInt(Math.max(0, Math.min(rank, weaponBalance.midEnd) - weaponBalance.midStart));
  const regular = BigInt(rank - 8) - mid;
  // Infusion nine costs 3,392,812.5 before rounding. Subsequent steps start from that exact fraction.
  return roundEconomyPrice(6785625n * weaponBalance.infusionGrowth.numerator ** regular * weaponBalance.midGrowth.numerator ** mid,
    2n * weaponBalance.infusionGrowth.denominator ** regular * weaponBalance.midGrowth.denominator ** mid);
}

export function buyUpgrade(progress: Progress, kind: Upgrade): Progress {
  if (kind === 'weapon') {
    const cost = upgradeCost(progress);
    return progress.essence < cost ? progress : { ...progress, essence: progress.essence - cost, weaponUpgrades: progress.weaponUpgrades + 1 };
  }

  const familiar = familiars.find(({ id }) => id === kind.familiar);
  if (!familiar) return progress;
  const state = progress.familiars[familiar.id] ?? { level: 0, enhancements: [] };
  if (!state.level && !shopFamiliars(progress.familiars).includes(familiar)) return progress;
  if ('equipBlade' in kind) return state.blade && (kind.equipBlade || progress.equippedBlade === familiar.id)
    ? { ...progress, ...(progress.poison && (!kind.equipBlade || familiar.id !== 'rat') && {poison:progress.poison.shivStacks ? {...progress.poison,stacks:progress.poison.shivStacks,base:progress.poison.shivBase!} : undefined}), equippedBlade: kind.equipBlade ? familiar.id : undefined } : progress;
  if ('blade' in kind) {
    const offer = nextBlade(familiar, state);
    if (!offer?.unlocked || progress.essence < offer.cost) return progress;
    return {
      ...progress, essence: progress.essence - offer.cost,
      familiars: { ...progress.familiars, [familiar.id]: { ...state, blade: true, bladeRank: offer.rank } },
    };
  }
  if ('enhancement' in kind) {
    const offer = familiar.enhancements.find(({ level }) => level === kind.enhancement);
    if (!offer || state.level < offer.level || state.enhancements.includes(offer.level) || progress.essence < offer.cost) return progress;
    return {
      ...progress, essence: progress.essence - offer.cost,
      familiars: { ...progress.familiars, [familiar.id]: { ...state, enhancements: [...state.enhancements, offer.level] } },
    };
  }
  const { count, cost } = familiarOffer(familiar, state.level, kind.quantity, progress.essence, progress.expeditions?.roster[familiar.id]?.rank);
  if (!count || progress.essence < cost) return progress;
  return {
    ...progress, essence: progress.essence - cost,
    ...(!state.level && !progress.discoveredFamiliars?.includes(familiar.id) && {discoveredFamiliars:[...(progress.discoveredFamiliars ?? []),familiar.id]}),
    familiars: { ...progress.familiars, [familiar.id]: { ...state, level: state.level + count } },
  };
}

export function prestigeReward(progress: Progress) {
  const { prestigeUnlocked, pendingPrestige } = runEarnings(progress, progress.runEssence);
  return prestigeUnlocked ? pendingPrestige : 0;
}

function starterSlots(preferences: Progress['abilitySlots'], classId: PlayableClass) {
  const slots = Array<Ability | null>(abilitySlotCount).fill(null);
  const starter = classAbilities(classId)[0];
  const slot = preferences.indexOf(starter);
  slots[slot < 0 ? slotOrder[0] : slot] = starter;
  return slots;
}

export function ascend(progress: Progress, selected:PlayableClass = progress.classId ?? 'warrior', now = Date.now()): Progress {
  const reward = prestigeReward(progress);
  if (!reward || !classAvailable(progress,selected,addEchoes(progress.prestigeBonus,reward))) return progress;
  const fresh = startCampaign(progress.runNumber + 1, addEchoes(progress.prestigeBonus, reward), selected, now,progress.wizardUnlocked,progress.rogueUnlocked);
  const classLoadouts = {...progress.classLoadouts,[progress.classId ?? "warrior"]:progress.rememberedSlots ?? progress.abilitySlots};
  const preferences = classLoadouts[fresh.classId!] ?? fresh.abilitySlots;
  return {
    ...fresh, discoveredFamiliars:progress.discoveredFamiliars,
    lastActivityAt: progress.lastActivityAt ?? progress.manualAt,
    ...(progress.expeditions && { expeditions: progress.expeditions }),
    aether: progress.aether, tutorials: progress.tutorials, seenAbilities: progress.seenAbilities,
    classLoadouts, rememberedSlots: preferences,
    abilitySlots: starterSlots(preferences,fresh.classId!), familiarQuantity: progress.familiarQuantity ?? 1,
    gear: { ...progress.gear, prestigeLevel: fresh.gear.prestigeLevel }, lifetime: { ...progress.lifetime, prestiges: progress.lifetime.prestiges + 1 }, prestigeUnlocked: true, hasTappedToAttack: progress.hasTappedToAttack,
  };
}

function openDungeon(dungeonIndex: number) {
  const floor = campaignDungeon(dungeonIndex).floors[0];
  const enemy = floor.encounters[0];
  return { dungeonIndex, floorId: floor.id, encounterId: enemy.id, hp: enemy.hp };
}

export function startCampaign(runNumber = 1, prestigeBonus: Echoes = 0, selected:PlayableClass = 'warrior', now = Date.now(), previouslyUnlocked = false, previousRogue = false): Progress {
  const unlocked = previouslyUnlocked || prestigeLevel(prestigeBonus) >= 1;
  const rogueUnlocked = previousRogue || prestigeLevel(prestigeBonus)>=2;
  const classId = classAvailable({wizardUnlocked:unlocked,rogueUnlocked},selected,prestigeBonus) ? selected : 'warrior';
  return {
    ...openDungeon(0), discoveredFamiliars:['rat'], aether: 0, familiarQuantity: 1, balanceVersion: 31, runEssence: 0n, tutorials: [], xp: 0, essence: 0n, weaponUpgrades: 0, familiars: {}, prestigeBonus, dungeonsCleared: 0, runNumber,
    ...(unlocked && {wizardUnlocked:true}), ...(rogueUnlocked && {rogueUnlocked:true}), ...(classId === "rogue" && {energyAt:now}), classId, rage: classId === 'wizard' ? 200 : classId === 'rogue' ? 100 : 0, ...(classId === 'wizard' && {manaTickAt:now+2000}), hasTappedToAttack: false, cooldowns: {}, attributes: { ...emptyStats },
    lastRewardedFloor: 0, gear: startGear(prestigeLevel(prestigeBonus)), lifetime: { kills: 0, damage: 0n, taps: 0, prestiges: 0 }, pendingPrestige: 0, prestigeUnlocked: prestigeBonus > 0, lastActivityAt: 0, manualAt: 0, commanderTaps: 0, critStreak: 0, wisps: {},
    seenAbilities: [], autoCastBySlot: {}, abilitySlots: defaultAbilitySlots(0,{},classId), exploitReady: false, enrageUntil: 0, keenEdgeUntil: 0, bleeds: [], sunder: null, rageSurge: null,
  };
}

export function beginNextRun(progress: Progress): Progress {
  if (progress.hp) return progress;
  if (progress.offlineFloorCleared) {
    const floor = currentEncounter(progress).dungeon.floors[Number(progress.floorId)];
    if (floor) return { ...progress, floorId: floor.id, encounterId: floor.encounters[0].id,
      hp: floor.encounters[0].hp, offlineFloorCleared: false };
  }
  const dungeonIndex = progress.dungeonIndex + 1;
  return {
    ...progress, ...openDungeon(dungeonIndex), discoveredFamiliars:[...new Set([...(progress.discoveredFamiliars ?? []), ...familiars.slice(0,dungeonIndex+1).map(f=>f.id)])], gear: { ...progress.gear, highestDungeon: Math.max(progress.gear.highestDungeon, dungeonIndex + 1) }, offlineFloorCleared: false, runNumber: progress.runNumber + 1,
    rage: progress.classId && progress.classId !== 'warrior' ? progress.rage : 0, cooldowns: {}, exploitReady: false, enrageUntil: 0, keenEdgeUntil: 0, bleeds: [], sunder: null, rageSurge: null,
  };
}

export function currentEncounter(progress: Progress) {
  const dungeon: Dungeon = campaignDungeon(progress.dungeonIndex);
  const floorIndex = dungeon.floors.findIndex(({ id }) => id === progress.floorId);
  const floor = dungeon.floors[floorIndex];
  const encounterIndex = floor.encounters.findIndex(({ id }) => id === progress.encounterId);
  return { dungeon, floor, floorIndex, encounterIndex, enemy: floor.encounters[encounterIndex] };
}

type SavedBleed = TimedTicks & { damage: string | bigint | number };

type SavedProgress = Partial<Pick<Progress, 'aether' | 'gear' | 'pendingPrestige' | 'prestigeUnlocked' | 'wisps' | 'manualAt' | 'commanderTaps' | 'critStreak'>> & Omit<Progress, 'aether' | 'gear' | 'pendingPrestige' | 'prestigeUnlocked' | 'wisps' | 'manualAt' | 'commanderTaps' | 'critStreak' | 'familiarQuantity' | 'runEssence' | 'tutorials' | 'lifetime' | 'balanceVersion' | 'essence' | 'hp' | 'familiars' | 'prestigeBonus' | 'dungeonsCleared' | 'hasTappedToAttack' | 'attributes' | 'enrageUntil' | 'keenEdgeUntil' | 'bleeds' | 'autoCastBySlot' | 'abilitySlots' | 'sunder' | 'rageSurge'> & {
  balanceVersion?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31;
  talents?: Record<string,number>; rhythmSince?:number[];
  hp: string | number | bigint;
  lifetime?: { kills: number; damage: string | bigint; taps?: number; prestiges: number };
  tutorials?: string[];
  runEssence?: string | bigint | number;
  gold?: string | bigint | number;
  essence?: string | bigint | number;
  familiars?: FamiliarProgress;
  flyingSword?: boolean;
  swordUpgrades?: number;
  companions?: unknown;
  prestigeBonus?: Echoes | string;
  dungeonsCleared?: number;
  hasTappedToAttack?: boolean;
  attributes: { damage: number; critical: number; haste?: number; autoRage?: number; familiarDamage?: number; abilityPower?: number; recovery?: number; speed?: number; rage?: number };
  enrageUntil?: number;
  keenEdgeUntil?: number;
  bleed?: SavedBleed | null;
  bleeds?: SavedBleed[];
  autoCast?: LegacyAutoCastSettings | Ability[];
  autoCastBySlot?: AutoCastSlots;
  familiarQuantity?: PurchaseQuantity | 25;
  abilitySlots?: Progress['abilitySlots'];
  sunder?: Sunder | null;
  rageSurge?: TimedTicks | null;
};

export function serializeCampaign(progress: Progress) {
  return JSON.stringify(progress, (_, value) => typeof value === 'bigint' ? value.toString() : value);
}

function legacyWeaponCost(rank: number) {
  if (rank < 2) return [25n, 65n][rank];
  const power = BigInt(rank - 2);
  const denominator = 20n ** power;
  return (140n * 33n ** power + denominator - 1n) / denominator;
}

// Rename the old IDs before resolving ability references or filtering autocast slots.
function migrateWarrior(saved: SavedProgress): SavedProgress {
  const { focusUntil, focusPower, cleaveReady, ...state } = saved as SavedProgress & {
    focusUntil?: number; focusPower?: number; cleaveReady?: boolean;
  };
  const rename = (id: string): Ability => (id === 'cleave' ? 'exploit' : id === 'focus' ? 'enrage' : id) as Ability;
  const renameKeys = (map: object) => Object.fromEntries(Object.entries(map).map(([k,v]) => [rename(k),v]));
  return {
    ...state,
    enrageUntil: focusUntil ?? saved.enrageUntil,
    ...(focusPower !== undefined && { enragePower: focusPower }),
    exploitReady: cleaveReady ?? saved.exploitReady ?? false,
    abilitySlots: saved.abilitySlots?.map(id => id && rename(id)),
    seenAbilities: (saved.seenAbilities ?? []).map(rename),
    cooldowns: renameKeys(saved.cooldowns ?? {}),
    autoCast: Array.isArray(saved.autoCast) ? saved.autoCast.map(rename) : renameKeys(saved.autoCast ?? {}),
  };
}

function migrateFamiliarIds(saved: SavedProgress): SavedProgress {
  if ((saved.balanceVersion ?? 0) >= 26) return saved;
  function rename<T>(entries: Partial<Record<FamiliarId | 'elemental', T>>) {
    const { elemental, ...roster } = entries;
    return elemental === undefined ? roster : { ...roster, fae: roster.fae ?? elemental };
  }
  const board = saved.expeditions;
  return {
    ...saved,
    familiars: rename(saved.familiars ?? {}),
    ...(board && { expeditions: {
      ...board, roster: rename(board.roster),
      jobs: board.jobs.map(job => ({ ...job, team: job.team.map(id => String(id) === 'elemental' ? 'fae' : id) })),
    } }),
  };
}

export function migrateCampaign(saved: SavedProgress): Progress {
  saved = migrateFamiliarIds(saved);
  if ((saved.balanceVersion ?? 0) < 17) saved = migrateWarrior(saved);
  const { talents: oldTalents, rhythmSince: _rhythm, gold: oldGold, flyingSword: _sword, swordUpgrades: _ranks, companions: _companions, equippedBlade: _oldBlade, autoCast: legacyAutoCast, bleed, ...rest } = saved;
  const { damage, critical, speed, haste, autoRage, familiarDamage = 0 } = saved.attributes;
  const storedAutoCast: LegacyAutoCastSettings = Array.isArray(legacyAutoCast)
    ? Object.fromEntries(legacyAutoCast.map(ability => [ability, 'available']))
    : legacyAutoCast ?? {};
  let xp = Math.round(saved.xp);
  let familiarProgress = saved.familiars ?? {};
  if ((saved.balanceVersion ?? 0) < 13) {
    const old = progressOnCurve((saved.balanceVersion ?? 0) >= 11 ? xp : migrateXp(xp), 100);
    const start = xpAtLevel(old.level, levelXpPercent);
    const required = xpAtLevel(old.level + 1, levelXpPercent) - start;
    xp = start + Math.min(required - 1, Math.round(old.xp * required / old.required));
    familiarProgress = Object.fromEntries(Object.entries(familiarProgress).map(([id, state]) =>
      [id, { ...state, enhancements: state.enhancements.map(level => level === 25 ? 20 : level) }]));
  }
  if ((saved.balanceVersion ?? 0) < 20) {
    // Previously the level-50 familiar enhancement included the weapon blade.
    familiarProgress = Object.fromEntries(Object.entries(familiarProgress).map(([id, state]) =>
      [id, state.enhancements.includes(50) || state.enhancements.includes(familiarEconomy.bladeLevel) ? { ...state, blade: true } : state]));
  }
  if ((saved.balanceVersion ?? 0) < 14) {
    const old = progressOnCurve(xp, levelXpPercent);
    const start = characterThreshold(old.level);
    xp = start + Math.min(characterThreshold(old.level + 1) - start - 1, Math.round(old.xp / old.required * (characterThreshold(old.level + 1) - start)));
  }
  const defaults = saved.abilitySlots ?? defaultAbilitySlots(xp,storedAutoCast,saved.classId);
  const abilitySlots = !saved.abilitySlots && (saved.balanceVersion ?? 0) < 28 ? slotOrder.map(slot=>defaults[slot]) : defaults.slice(0,abilitySlotCount);
  const level = levelProgress(xp).level;
  let rememberedSlots = saved.rememberedSlots;
  if (abilitySlots.some(id => id && abilities[id].level > level)) {
    rememberedSlots ??= [...abilitySlots];
    abilitySlots.forEach((id,slot) => { if (id && abilities[id].level > level) abilitySlots[slot] = null; });
  }
  const starter = classAbilities(saved.classId)[0];
  if (level < 3 && !abilitySlots.includes(starter) && saved.abilitySlots?.includes('exploit')) abilitySlots[0] = starter;
  const capacity = autoCastSlots(level);
  while (abilitySlots.length < abilitySlotCount) abilitySlots.push(null);
  const autoCastBySlot: AutoCastSlots = {};
  abilitySlots.forEach((ability, slot) => {
    if (!ability) return;
    const mode = (saved.abilitySlots?.[slot] === ability || !saved.abilitySlots ? saved.autoCastBySlot?.[slot] : undefined) ?? storedAutoCast[ability];
    if (mode && abilities[ability].level <= levelProgress(xp).level && Object.keys(autoCastBySlot).length < capacity) autoCastBySlot[slot] = mode;
  });
  const hp = typeof saved.hp === 'number' ? BigInt(saved.hp > 0 ? Math.max(1, Math.round(saved.hp)) : 0) : BigInt(saved.hp);
  for (const familiar of familiars) {
    const state = familiarProgress[familiar.id];
    if (state?.blade && state.bladeRank === undefined)
      familiarProgress = { ...familiarProgress, [familiar.id]: { ...state, bladeRank: 1 } };
  }
  const equippedBlade = saved.equippedBlade && familiarProgress[saved.equippedBlade]?.blade
    ? saved.equippedBlade : (saved.balanceVersion ?? 0) < 27 ? familiars.find(f=>familiarProgress[f.id]?.blade)?.id : undefined;
  const progress: Progress = {
    ...rest, classId:saved.classId ?? 'warrior',
    ...((saved.rogueUnlocked || prestigeLevel(BigInt(saved.prestigeBonus ?? 0))>=2) && {rogueUnlocked:true}),
    ...((saved.wizardUnlocked || prestigeLevel(BigInt(saved.prestigeBonus ?? 0)) >= 1) && {wizardUnlocked:true}),
    ...(saved.spellTicks && {spellTicks:saved.spellTicks.map(t=>({...t,damage:BigInt(t.damage)}))}),
    ...(equippedBlade && { equippedBlade }),
    ...(rememberedSlots && { rememberedSlots }),
    exploitReady: level >= abilities.exploit.level && saved.exploitReady,
    familiarQuantity: saved.familiarQuantity === 25 ? 100 : saved.familiarQuantity ?? 1,
    balanceVersion: 31,
    tutorials: saved.tutorials ?? [],
    runEssence: BigInt(saved.runEssence ?? saved.essence ?? oldGold ?? 0),
    lifetime: { kills: saved.lifetime?.kills ?? 0, damage: BigInt(saved.lifetime?.damage ?? 0), taps: saved.lifetime?.taps ?? 0, prestiges: saved.lifetime?.prestiges ?? 0 },
    gear: saved.gear ?? { ...startGear(), highestDungeon: Math.max(saved.dungeonIndex + 1, Math.min(dungeons.length, saved.dungeonsCleared ?? 0)) },
    lastRewardedFloor: saved.lastRewardedFloor ?? (saved.dungeonIndex * 10 + Number(saved.floorId) - Number(hp > 0n)),
    pendingPrestige: exactEchoes(BigInt(saved.pendingPrestige ?? 0)),
    prestigeUnlocked: saved.prestigeUnlocked ?? false,
    aether: saved.aether ?? 0,
    wisps: {
      ...(saved.wisps?.attributes && { attributes: saved.wisps.attributes }),
      ...(saved.wisps?.fury && { fury: saved.wisps.fury }),
    },
    lastActivityAt: saved.lastActivityAt ?? saved.manualAt ?? 0,
    manualAt: saved.manualAt ?? 0, commanderTaps: saved.commanderTaps ?? 0, critStreak: saved.critStreak ?? 0,
    hp,
    xp,
    essence: BigInt(saved.essence ?? oldGold ?? 0),
    familiars: familiarProgress,
    discoveredFamiliars: [...new Set([...(saved.discoveredFamiliars ?? []), ...familiars.filter(f=>f.index < (saved.gear?.highestDungeon ?? saved.dungeonIndex+1) || familiarProgress[f.id] || saved.expeditions?.roster[f.id]).map(f=>f.id)])],
    prestigeBonus: exactEchoes(BigInt(saved.prestigeBonus ?? 0)),
    dungeonsCleared: saved.dungeonsCleared ?? (saved.dungeonIndex + Number(!hp)),
    attributes: { damage, critical, haste: haste ?? speed ?? 0, autoRage: saved.attributes.recovery ?? autoRage ?? 0, familiarDamage, abilityPower: saved.attributes.abilityPower ?? 0 },
    rage: saved.rage,
    hasTappedToAttack: saved.hasTappedToAttack ?? false,
    enrageUntil: saved.enrageUntil ?? 0,
    keenEdgeUntil: saved.keenEdgeUntil ?? 0,
    ...(saved.curses && {curses:saved.curses.map(c=>({...c,base:BigInt(c.base)}))}),
    ...(saved.poison && {poison: {...saved.poison, base: BigInt(saved.poison.base), ...(saved.poison.shivBase && {shivBase:BigInt(saved.poison.shivBase)})}}),
    bleeds: (saved.bleeds ?? (bleed ? [bleed] : [])).map(effect => ({ ...effect, damage: BigInt(effect.damage) })),
    autoCastBySlot,
    abilitySlots,
    sunder: saved.sunder ?? null,
    rageSurge: saved.rageSurge ?? null,
  };
  if ((saved.balanceVersion ?? 0) < 14) {
    const owned = { ...progress.gear.owned };
    let dust = progress.gear.dust ?? 0;
    for (const [id, item] of Object.entries(owned)) {
      dust += 100 * item.rank;
      if (item.rank) owned[id] = { ...item, rank: 0 };
    }
    progress.gear = { ...progress.gear, owned, dust, prestigeLevel: prestigeLevel(progress.prestigeBonus) };
  }
  if ((saved.balanceVersion ?? 0) < 15) {
    const gear = progress.gear;
    const runes = emptyDust();
    const dust = gear.dust ?? 0;
    colors.forEach((color, i) => { runes[color] = Math.floor(dust / 5) + Number(i < dust % 5); });
    const equipped = Object.fromEntries(slots.filter(s => itemById.has(gear.equipped[s] ?? '')).map(s => [s, gear.equipped[s]]));
    const originalTier = saved.gear?.prestigeLevel ?? (saved.balanceVersion === 14 ? Math.floor((Math.sqrt(1 + 0.8 * Number(saved.prestigeBonus ?? 0)) - 1) / 2) : 0);
    progress.gear = { ...gear, retainedLevel: originalTier, equipped, dust: 0, runes, sequence: 0, firstGuardian: gear.highestDungeon > 1 || Number(progress.floorId) > 1 || Object.keys(gear.owned).length > 0, prestigeLevel: prestigeLevel(progress.prestigeBonus) };
    progress.tutorials = progress.gear.firstGuardian ? ['equipment', 'craft', 'salvage'] : [];
    if (levelProgress(xp).level >= autoCastLevel && Object.keys(autoCastBySlot).length) progress.tutorials.push('autoCast');
    progress.prestigeUnlocked = !!saved.prestigeUnlocked || progress.prestigeBonus > 0 || progress.dungeonsCleared >= 2 || gear.highestDungeon >= 3 || progress.lifetime.prestiges > 0;
    let spent = 0n;
    for (let rank = 0; rank < progress.weaponUpgrades; rank++) spent += roundInfusionCost(damageUpgradeCost(1000n, rank, { numerator: 53n, denominator: 20n }) - 800n);
    for (const f of familiars) {
      const state = progress.familiars[f.id];
      if (!state) continue;
      const historicalIndex = ['rat','wisp','skeleton','treant','golem','fae','demon','dragon'].indexOf(f.id);
      let numerator = historicalIndex ? 5750n * 24n ** BigInt(historicalIndex - 1) : 100n;
      let denominator = 1n, total = 0n;
      for (let level = 1; level <= state.level; level++) {
        total += roundRatio(numerator, denominator);
        if (state.enhancements.includes(level)) spent += total;
        numerator *= 23n;
        denominator *= 20n;
      }
      spent += total;
    }
    progress.runEssence = progress.lifetime.prestiges === 0 && progress.lifetime.damage >= progress.essence && progress.lifetime.damage > 0n ? progress.lifetime.damage : progress.essence + spent;
  }
  if ((saved.balanceVersion ?? 0) < 18) {
    const oldLevel = progress.gear.retainedLevel ?? saved.gear?.prestigeLevel ?? 0;
    const spent = Object.values(oldTalents ?? {}).reduce((sum, rank) => sum + rank, 0);
    progress.gear = {
      ...progress.gear, prestigeLevel: prestigeLevel(progress.prestigeBonus),
      retainedLevel: Math.max(oldLevel, spent),
      legacyRing: progress.gear.legacyRing || ((saved.balanceVersion ?? 0) < 16 && oldLevel === 2),
    };
    progress.prestigeUnlocked ||= progress.prestigeBonus > 0 || progress.dungeonsCleared >= 2 || progress.lifetime.prestiges > 0;
  }

  if ((saved.balanceVersion ?? 0) < 24) {
    Object.assign(progress, runEarnings(progress, progress.runEssence));
    if (saved.balanceVersion === 23 && progress.hp) {
      const { floorIndex, encounterIndex, enemy } = currentEncounter(progress);
      const oldMax = version23Health(progress.dungeonIndex, floorIndex, encounterIndex);
      progress.hp = progress.hp >= oldMax ? enemy.hp : roundRatio(progress.hp * enemy.hp, oldMax) || 1n;
    }
  }
  if ((saved.balanceVersion ?? 0) < 21) {
    const { uncommon, rare, epic } = { ...emptyFragments(), ...progress.gear.fragments };
    progress.gear = { ...progress.gear, fragments: { uncommon, rare, epic } };
  }
  if ((saved.balanceVersion ?? 0) < 19) {
    const spent = Object.values(progress.attributes).reduce((sum, rank) => sum + rank, 0);
    if (spent > earnedPoints(progress.xp)) progress.attributes = { ...emptyStats };
  }
  // Dropping the retired attribute refunds it through pendingPoints.
  if ((saved.balanceVersion ?? 0) < 23) {
    const owned = { ...progress.gear.owned };
    const equipped = { ...progress.gear.equipped };
    for (const [id, item] of Object.entries(owned)) {
      const target = canonicalArmorId(id);
      if (item.enchantment && String(item.enchantment.stat) === 'maxRage')
        owned[id] = { ...item, enchantment: { ...item.enchantment, stat: 'abilityPower' } };
      if (target !== id && !owned[target]) {
        owned[target] = owned[id];
        delete owned[id];
      }
    }
    for (const slot of slots) {
      const id = equipped[slot];
      if (!id) continue;
      if (itemById.get(id)?.retired) {
        if (owned[id]) owned[id] = { ...owned[id], locked: true };
        delete equipped[slot];
      } else if (!owned[id] && owned[canonicalArmorId(id)]) {
        equipped[slot] = canonicalArmorId(id);
      }
    }
    progress.gear = { ...progress.gear, owned, equipped };
  }
  if ((saved.balanceVersion ?? 0) === 25 && statusImmunities(currentEncounter(progress).enemy.name).includes('bleed')) progress.bleeds = [];
  if ((saved.balanceVersion ?? 0) < 25) progress.gear = migrateRecipes(progress.gear);
  if (!progress.gear.discovered && Object.keys(progress.gear.owned).length) {
    progress.gear = { ...progress.gear, discovered: [...new Set(Object.keys(progress.gear.owned).map(baseItemId))] };
  }
  if ((saved.balanceVersion ?? 0) < 28) {
    const prior = Math.max(progress.gear.prestigeLevel,progress.gear.retainedLevel ?? 0);
    if (prior > 0) progress.gear = {...progress.gear,retainedLevel:prior+1};
    const shared = Math.min(...progress.bleeds.map(b=>b.nextTick));
    progress.bleeds = progress.bleeds.map(b=>({...b,nextTick:shared,until:b.nextTick+(b.remaining-1)*bleedInterval}));
  }
  if ((saved.balanceVersion ?? 0)<29) {
    const old = Math.max(progress.gear.prestigeLevel,progress.gear.retainedLevel ?? 0);
    if (old>=2) progress.gear = {...progress.gear,retainedFirstRing:true,retainedExpeditions:true,...(old>=4 && {legacyRing:true})};
  }
  if ((saved.balanceVersion ?? 0)<30) {
    progress.gear={...progress.gear,prestigeLevel:Math.max(progress.gear.prestigeLevel,prestigeLevel(progress.prestigeBonus))};
    const credit = BigInt(saved.pendingPrestige ?? 0)-BigInt(echoesFor(progress.runEssence));
    if (credit>0n) progress.priorRunEchoCredit=credit.toString();
    Object.assign(progress,runEarnings(progress,progress.runEssence));
  }
  if ((saved.balanceVersion ?? 0)<31) {
    if (Math.max(progress.gear.prestigeLevel,progress.gear.retainedLevel??0)>=3 || progress.expeditions)
      progress.gear={...progress.gear,retainedExpeditions:true};
    if (progress.expeditions) progress.expeditions=migrateBoard(progress.expeditions);
  }
  progress.rage = Math.min(progress.rage, combatRageCapacity(progress, progress.offlineSince ?? progress.combatSavedAt ?? Date.now()));
  if ((saved.balanceVersion ?? 0) >= 11) {
    if ((saved.balanceVersion ?? 0) < 14 && hp) progress.hp *= difficultyFactor(progress.dungeonIndex, currentEncounter(progress).enemy.kind);
    if ((saved.balanceVersion ?? 0) < 17 && progress.hp) {
      const enemy = currentEncounter(progress).enemy;
      const oldMax = saved.balanceVersion === 16 ? enemy.version16Hp
        : saved.balanceVersion === 15 ? enemy.version15Hp : enemy.previousHp;
      progress.hp = progress.hp >= oldMax ? enemy.hp : roundRatio(progress.hp * enemy.hp, oldMax) || 1n;
    }
    return progress;
  }

  const rank = progress.weaponUpgrades;
  const oldPrice = legacyWeaponCost(rank);
  // Preserve affordability of the next weapon without compounding the conversion on high-rank saves.
  // This one-time currency conversion used the v26 price table.
  const oldExponent = BigInt(Math.max(0, rank - 2));
  const newPrice = weaponBalance.openingCosts[rank] ?? roundInfusionCost(5000n * 11n ** oldExponent, 4n ** oldExponent);
  const maxConversion = 175n * 2n ** BigInt(progress.dungeonIndex);
  progress.essence = newPrice > oldPrice * maxConversion
    ? progress.essence * maxConversion : roundRatio(progress.essence * newPrice, oldPrice);

  const previousFloor = Number(saved.floorId) - 1;
  const expandedFloorIds = ['1', '3', '6', '10'];
  if (saved.balanceVersion === undefined || saved.balanceVersion < 4) progress.floorId = expandedFloorIds[previousFloor];
  if (!progress.hp) return progress;

  const { encounterIndex, enemy } = currentEncounter(progress);

  if (saved.balanceVersion === 10) {
    progress.hp = hp * difficultyFactor(progress.dungeonIndex, enemy.kind);
  } else if (saved.balanceVersion === 9) {
    const adjustment = enemy.kind === 'boss' ? enemyHealthBalance.bossHpAdjustment
      : enemy.kind === 'guardian' ? enemyHealthBalance.guardianHpAdjustment : 1;
    progress.hp = hp * BigInt(adjustment) * difficultyFactor(progress.dungeonIndex, enemy.kind);
  } else {
    const priorMax = previousEncounterHp(saved.dungeonIndex, previousFloor, encounterIndex, saved.balanceVersion as 2 | 3 | 4 | 5 | 6 | 7 | 8 | undefined);
    progress.hp = roundRatio(hp * enemy.hp, BigInt(Math.round(priorMax))) || 1n;
  }
  if (saved.balanceVersion === 9 || saved.balanceVersion === 10) progress.hp = roundRatio(progress.hp * enemy.hp, enemy.previousHp) || 1n;
  if (progress.hp > enemy.hp) progress.hp = enemy.hp;
  return progress;
}

export function strike(progress: Progress, damage: bigint, offline = false, now = Date.now(), random = Math.random) {
  if (!progress.hp || damage <= 0n) return { progress, defeated: null, loot: null, damageDealt: 0n };
  const damageDealt = damage < progress.hp ? damage : progress.hp;
  const hp = progress.hp - damageDealt;
  const bonuses = equippedBonuses(progress.gear);
  const harvest = buffValue(progress,'prosperity',now) + (bonuses.rings.has('gleaner') ? 5 : 0);
  const fraction = BigInt(progress.harvestRemainder ?? 50) + damageDealt * BigInt(harvest);
  const earned = damageDealt + fraction / 100n;
  if (harvest) progress = { ...progress, harvestRemainder: Number(fraction % 100n) };
  const runEssence = progress.runEssence + earned;
  const essence = progress.essence + earned;
  const lifetime = { ...progress.lifetime, damage: progress.lifetime.damage + damageDealt };
  if (hp) return { progress: { ...progress, hp, essence, ...runEarnings(progress, runEssence), lifetime }, defeated: null, damageDealt };

  const { dungeon, floor, floorIndex, encounterIndex, enemy } = currentEncounter(progress);
  const sameFloor = floor.encounters[encounterIndex + 1];
  const nextFloor = dungeon.floors[floorIndex + 1];
  const nextEnemy = sameFloor ?? nextFloor?.encounters[0];
  const baseXp = Math.round(enemy.xp * (1 + buffValue(progress,'wisdom',now)/100));
  const xpGain = gainXp(progress, baseXp);
  const earnedXp = xpGain.xp - progress.xp;
  const loot = rollLoot(progress.gear, enemy.kind, random, progress.dungeonIndex + 1, floorIndex + 1);
  let gear = collect(progress.dungeonIndex === 0 && floorIndex === 0 && enemy.kind === 'guardian' ? { ...progress.gear, firstGuardian:true } : progress.gear,loot);
  const rolls = [loot];
  if (enemy.kind === 'boss') {
    const extra = rollLoot(gear,'boss',random,progress.dungeonIndex+1,floorIndex+1,true);
    rolls.push(extra);
    gear = collect(gear,extra);
  }
  const floorNumber = progress.dungeonIndex * 10 + floorIndex + 1;
  const newElite = enemy.kind !== 'ordinary' && floorNumber > (progress.lastRewardedFloor ?? 0);
  const cleared = progress.dungeonsCleared + Number(enemy.kind === 'boss');
  return {
    progress: {
      ...progress,
      floorId: sameFloor || !nextFloor ? floor.id : nextFloor.id,
      encounterId: nextEnemy?.id ?? enemy.id,
      hp: nextEnemy?.hp ?? 0n,
      offlineFloorCleared: offline && !nextEnemy,
      ...xpGain,
      essence, ...runEarnings(progress, runEssence),
      dungeonsCleared: cleared,
      gear,
      lifetime: { ...lifetime, kills: lifetime.kills + 1 },
      lastRewardedFloor: newElite ? floorNumber : progress.lastRewardedFloor,
      ...(progress.mark && {mark:undefined}), ...(progress.poison && {poison:undefined}),
      ...(progress.curses && {curses:[]}), ...(progress.spellTicks && {spellTicks:[]}), ...(progress.freeze && {freeze:undefined}), bleeds: [],
      sunder: null,
    },
    defeated: earnedXp === enemy.xp ? enemy : { ...enemy, xp: earnedXp },
    rolls,
    loot: rolls.length === 1 && !bonuses.effects.scavenger ? loot : {...loot,
      scraps:gear.scraps-progress.gear.scraps, fragments:rolls.reduce((sum,r)=>addFragments(sum,r.fragments),emptyFragments())},
    damageDealt,
  };
}
