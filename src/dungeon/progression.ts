import { buffValue, expeditionRules, type Board, type BuffTimers } from './expeditions.ts';
import type { Talents } from './talents.ts';
import { roundShopCost, prestigeThreshold, encounterDefense, permanentPower, autoCastLevel, prestigeLevel, combatBalance, damageUpgradeCost, enemyHealthBalance, prestigeBalance, roundRatio, stepsPerCharge, weaponBalance } from './balance.ts';
import { historicalXp, difficultyFactor, campaignDungeon, dungeons, legacyEncounterXp, previousEncounterHp, type Dungeon } from './definition.ts';

import { scrapWispReward, slots, itemById, collect, emptyStats, equippedBonuses, rollLoot, setBalance, startGear, type Attribute, type Gear, type Stats } from './equipment.ts';
import { colors, emptyDust } from './runes.ts';
import { attributeBonus, furyMultiplier, wispBalance, type Wisp, type WispBuffs } from './wisps.ts';
import { familiars, weaponBonus, familiarDamageBonus, familiarOffer, familiarBaseDamage, type Familiar, type FamiliarHits, type FamiliarId, type FamiliarProgress, type PurchaseQuantity } from './familiars.ts';

export type { Attribute } from './equipment.ts';

const focusDuration = 10_000;
const keenEdgeDuration = 10_000;

const sunderDuration = 15_000;
const sunderDamagePerStack = 20;
const sunderStackCap = 5;
const rageSurgeTicks = 5;
const ragePerSurgeTick = 10;
const tickInterval = 1000;
export const abilitySlotCount = 5;
export const executeHealthPercent = 20;

export const abilities = {
  crush: { icon: '\u{1F528}', name: 'Crush', level: 2, cost: 20, multiplier: 10, cooldown: 0, description: 'Deal 10× tap damage.' },
  cleave: { icon: '\u{1F5E1}', name: 'Cleave', level: 6, cost: 10, multiplier: 8, cooldown: 0, description: 'After a critical hit, deal 8× tap damage.' },
  rupture: { icon: '\u{1FA78}', name: 'Rupture', level: 10, cost: 40, multiplier: 4, bleedMultiplier: 3, bleedTicks: 10, cooldown: 3, description: 'Deal 4× tap damage, then 3× each second for 10 seconds. Each cast adds its own bleed. 3-second cooldown.' },
  rageSurge: { icon: '\u{1F4A2}', name: 'Rage Surge', level: 13, cost: 0, multiplier: 0, cooldown: 24, description: 'Gain 10 rage each second for 5 seconds. 24-second cooldown.' },
  focus: { icon: '\u{1F525}', name: 'Focus', level: 15, cost: 50, multiplier: 0, cooldown: 60, description: 'Double tap damage for 10 seconds. 60-second cooldown.' },
  execute: { icon: '\u26A1', name: 'Terminate', level: 20, cost: 1, multiplier: 1, cooldown: 10, description: `Below ${executeHealthPercent}% enemy HP, deal one tap of damage per rage spent. 10-second cooldown.` },
  keenEdge: { icon: '\u2726', name: 'Keen Edge', level: 30, cost: 30, multiplier: 0, cooldown: 40, description: 'Add 10 percentage points to crit chance for 10 seconds. 40-second cooldown.' },
  sunder: { icon: '\u25C7', name: 'Guardbreak', level: 50, cost: 60, multiplier: 0, cooldown: 10, description: 'The enemy takes 20% more damage from all sources per stack for 15 seconds. Stacks up to 5. Each cast refreshes the timer. 10-second cooldown.' },
};

export const attributes = {
  damage: { name: 'Power', bonus: '+10% tap damage' },
  critical: { name: 'Precision', bonus: '+1 percentage point of critical chance' },
  haste: { name: 'Haste', bonus: '+10% auto-attack speed' },
  familiarDamage: { name: 'Bond', bonus: '+10% familiar damage' },
  abilityPower: { name: 'Mastery', bonus: '+10% ability damage and support effects' },
  autoRage: { name: 'Spirit', bonus: '+0.5 rage per auto-attack' },
  maxRage: { name: 'Willpower', bonus: '+10 maximum rage' },
};

export const specialization = {
  damage: ['Manual hits deal 25% more damage.', 'Manual hits deal double damage below 20% enemy HP.'],
  critical: ['Critical taps and autos gain +0.5× critical damage.', 'Critical taps and autos generate 3 extra rage.'],
  haste: ['Auto-attacks generate one extra rage.', 'Auto-attacks deal double damage to guardians and bosses.'],
  autoRage: ['Fixed rage costs fall by 10%.', 'Fixed-cost casts refund 20% of rage spent.'],
  maxRage: ['Abilities gain 15% effectiveness above or at half rage.', 'At full rage the bonus increases to 50%.'],
  familiarDamage: ['Familiar hits against guardians and bosses deal 25% more damage.', 'A critical manual tap calls one attack from each owned familiar.'],
  abilityPower: ['Ability cooldowns are 10% shorter.', 'Direct ability hits deal 30% more damage.'],
} as const;
export const attributeCap = combatBalance.attributeCap;
export type Ability = keyof typeof abilities;
export const abilityOptions = Object.keys(abilities) as Ability[];
export type AutoCastMode = 'available' | 'fullRage';
type LegacyAutoCastSettings = Partial<Record<Ability, AutoCastMode>>;
type AutoCastSlots = Partial<Record<number, AutoCastMode>>;
export type Attack = 'normal' | 'auto' | 'ultimate' | 'bleed' | 'rageTick' | Ability | { familiarHits: FamiliarHits };

type TimedTicks = { remaining: number; nextTick: number };
type Bleed = TimedTicks & { damage: bigint };
type Sunder = { stacks: number; until: number; potency?: number; powers?: number[] };

export type Progress = {
  aether: number;
  lastWispExpiry?: number;
  balanceVersion: 16;
  expeditions?: Board;
  expeditionBuffs?: BuffTimers;
  talents?: Talents;
  rhythmSince?: number[];
  harvestRemainder?: number;
  runEssence: bigint;
  tutorials: string[];
  gear: Gear;
  pendingPrestige: number;
  lastRewardedFloor?: number;
  lifetime: { kills: number; damage: bigint; taps: number; prestiges: number };
  prestigeUnlocked: boolean;
  wisps: WispBuffs;
  manualAt: number;
  commanderTaps: number;
  critStreak: number;
  focusPower?: number;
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
  prestigeBonus: number;
  dungeonsCleared: number;
  runNumber: number;
  rage: number;
  hasTappedToAttack: boolean;
  cooldowns: Partial<Record<Ability, number>>;
  attributes: Stats;
  seenAbilities: Ability[];
  autoCastBySlot: AutoCastSlots;
  abilitySlots: (Ability | null)[];
  cleaveReady: boolean;
  focusUntil: number;
  keenEdgeUntil: number;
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

function unlockedAbilities(xp: number) {
  const { level } = levelProgress(xp);
  return abilityOptions.filter(ability => abilities[ability].level <= level);
}

function defaultAbilitySlots(xp: number, autoCast: LegacyAutoCastSettings = {}) {
  const unlocked = unlockedAbilities(xp);
  const selected = unlocked.filter(ability => autoCast[ability]);
  const equipped = [...selected, ...unlocked.filter(ability => !autoCast[ability])].slice(0, abilitySlotCount);
  const ordered = unlocked.filter(ability => equipped.includes(ability));
  return Array.from({ length: abilitySlotCount }, (_, slot) => ordered[slot] ?? null);
}

export function assignAbilitySlot(progress: Progress, slot: number, ability: Ability | null): Progress {
  if (!Number.isInteger(slot) || slot < 0 || slot >= abilitySlotCount || slot >= progress.abilitySlots.length || progress.abilitySlots[slot] === ability) return progress;
  if (ability && !unlockedAbilities(progress.xp).includes(ability)) return progress;

  const abilitySlots = [...progress.abilitySlots];
  const displaced = abilitySlots[slot];
  const previousSlot = ability ? abilitySlots.indexOf(ability) : -1;
  abilitySlots[slot] = ability;
  if (previousSlot !== -1) abilitySlots[previousSlot] = displaced;
  const autoCastBySlot = { ...progress.autoCastBySlot };
  if (ability === null) delete autoCastBySlot[slot];
  if (previousSlot !== -1 && displaced === null) delete autoCastBySlot[previousSlot];
  return { ...progress, abilitySlots, autoCastBySlot };
}

export function pendingPoints(progress: Progress) {
  const spent = Object.values(progress.attributes).reduce((sum, points) => sum + points, 0);
  return Math.max(0, Math.min(levelProgress(progress.xp).level - 1, attributeCap * Object.keys(attributes).length) - spent);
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

export const activeSet = (progress: Progress) => equippedBonuses(progress.gear).active;
const scaled = (damage: bigint, multiplier: number) => roundRatio(damage * BigInt(Math.round(10_000 * multiplier)), 10_000n);
export const beastmasterActive = (progress: Progress, now: number) =>
  activeSet(progress) === 'beastmaster' && now >= progress.manualAt + setBalance.idleMs;
export const combatInterval = (progress: Progress, now: number) =>
  autoAttackInterval(effectiveAttributes(progress, now).haste);
export const combatRageCapacity = (progress: Progress, now = Date.now()) => rageCapacity(effectiveAttributes(progress, now).maxRage);
export const perkRank = (p:Progress, key:Attribute, now:number) => p.attributes[key]+buffValue(p,'enlightenment',now);
export const combatAutoRage = (progress: Progress, now = Date.now()) => autoAttackRage(effectiveAttributes(progress, now).autoRage) + Number(perkRank(progress,'haste',now) >= 25);

function gainXp(progress: Progress, amount: number) {
  const xp = progress.xp + amount;
  const previousLevel = levelProgress(progress.xp).level;
  const abilitySlots = [...progress.abilitySlots];
  for (const ability of unlockedAbilities(xp)) {
    const emptySlot = abilitySlots.indexOf(null);
    if (emptySlot === -1) break;
    if (!abilitySlots.includes(ability) && abilities[ability].level > previousLevel) abilitySlots[emptySlot] = ability;
  }
  return { xp, abilitySlots };
}

export function respecAttributes(progress: Progress, now = Date.now()): Progress {
  if (progress.aether < wispBalance.respecCost || !Object.values(progress.attributes).some(Boolean)) return progress;
  const next = { ...progress, attributes: { ...emptyStats }, aether: progress.aether - wispBalance.respecCost };
  return { ...next, rage: Math.min(next.rage, combatRageCapacity(next, now)) };
}

export function essenceWispReward(progress: Progress, now = Date.now()) {
  // Snapshot passive attacks against the current target without temporary buffs or ability effects.
  const base = { ...progress, expeditionBuffs: {}, wisps: {}, focusUntil: 0, keenEdgeUntil: 0, sunder: null, critStreak: 0 };
  base.rage = Math.min(base.rage, combatRageCapacity(base, now));
  const chance = criticalChance(base, now) / 100;
  const set = activeSet(base);
  const normal = resolveAttack(base, 'auto', 0, now, () => 1)?.damage ?? 0n;
  const swings = wispBalance.essenceSeconds * attacksPerSecond(effectiveAttributes(base, now).haste);
  const chain = set === 'stormbringer' ? 1 / (1 - setBalance.chainChance) : 1;
  const weightedHits = (hits: number) => BigInt(Math.round(100_000_000 * hits));
  let damage = normal * weightedHits(swings * chain * (1 - chance));
  // Average Duelist streaks over sustained attacks. Force one critical hit and suppress extra chain rolls.
  const maxStreak = set === 'duelist' ? setBalance.streakCap : 1;
  for (let streak = 1; streak <= maxStreak; streak++) {
    let rolls = 0;
    const critical = resolveAttack({ ...base, critStreak: streak - 1 }, 'auto', 0, now, () => rolls++ === 0 ? 0 : 1);
    const probability = chance ** streak * (streak === maxStreak ? 1 : 1 - chance);
    damage += (critical?.damage ?? 0n) * weightedHits(swings * chain * probability);
  }
  const affected = targetDamage(base, now);
  const familiarCrit = set === 'wildstalker' ? chance * setBalance.familiarCrit : 0;
  for (const familiar of familiars) {
    const level = base.familiars[familiar.id]?.level;
    if (!level) continue;
    const hits = level * wispBalance.essenceSeconds / familiar.interval;
    damage += familiarHitDamage(base, familiar, now, affected) * weightedHits(hits * (1 + familiarCrit * (combatBalance.criticalMultiplier - 1))) / familiarUnit;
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
    return { ...progress, gear: { ...gear, scraps: gear.scraps + scrapWispReward(gear, random) } };
  }
  if (wisp === 'essence') {
    const earned = scaled(essenceWispReward(progress, now),1+buffValue(progress,'prosperity',now)/100);
    const runEssence = progress.runEssence + earned;
    return { ...progress, essence: progress.essence + earned, runEssence, pendingPrestige: echoesFor(runEssence) };
  }
  const expiry = wisp === 'attributes'
    ? Math.max(now, progress.wisps.attributes ?? 0) + wispBalance.attributeDuration
    : now + wispBalance.furyDuration;
  return { ...progress, wisps: { ...progress.wisps, [wisp]: expiry } };
}

function weaponDamage(progress: Progress, multiplier: number, focus: number, now: number) {
  const rank = effectiveAttributes(progress, now).damage;
  return scaled(2n ** BigInt(progress.weaponUpgrades), multiplier * focus * (1 + rank / 10) * (1 + weaponBonus(progress.familiars) / 100) * permanentPower(progress.prestigeBonus));
}

function focusFactor(progress: Progress, now?: number) {
  return now !== undefined && progress.focusUntil > now ? 1 + (progress.focusPower ?? 1) : 1;
}

function manualFactor(progress: Progress, now: number) {
  return furyMultiplier(progress.wisps, now) * (1 + buffValue(progress,'fury',now)/100);
}

export function attackDamage(progress: Progress, now = Date.now()) {
  return scaled(weaponDamage(progress, 1, focusFactor(progress, now), now), manualFactor(progress,now));
}

export function criticalChance(progress: Progress, now?: number) {
  const bonus = now !== undefined && progress.keenEdgeUntil > now ? combatBalance.keenEdgeCritBonus * (progress.keenPower ?? 1) : 0;
  const rank = effectiveAttributes(progress, now).critical;
  return Math.min(100, combatBalance.baseCriticalChance + rank + bonus);
}

export function criticalMultiplier(progress: Progress, autoStreak = 0, now=Date.now()) {
  const set = activeSet(progress);
  const base = set === 'assassin' ? setBalance.assassinCrit : combatBalance.criticalMultiplier;
  const streak = set === 'duelist' ? Math.max(0, autoStreak - 1) : 0;
  return base * 2 ** streak + (perkRank(progress,'critical',now) >= 25 ? 0.5 : 0);
}

export function manualRage(progress: Progress) {
  const extra = activeSet(progress) === 'berserker' ? combatBalance.baseAutoRage * setBalance.fractionalRage : 0;
  return combatBalance.manualRage + extra;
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

export function rageCapacity(rank: number) {
  return combatBalance.baseRageCapacity + rank * combatBalance.rageCapacityPerPoint;
}

export function ultimateDamage(progress: Progress, now = Date.now()) {
  return baseUltimateDamage(progress, now) * BigInt(furyMultiplier(progress.wisps, now));
}

function baseUltimateDamage(progress: Progress, now: number) {
  const bonuses = equippedBonuses(progress.gear);
  const multiplier = (1 + 0.25 * (bonuses.effects.stride ?? 0)) * (bonuses.rings.has('comet') && currentEncounter(progress).enemy.kind === 'boss' ? 2 : 1);
  return weaponDamage(progress, combatBalance.ultimateMultiplier * multiplier * (1 + (progress.talents?.impact ?? 0)*0.2) * (1 + buffValue(progress,'wanderer',now)/100), focusFactor(progress, now), now);
}

export function abilityBuffEndsAt(progress: Progress, action: Ability) {
  if (action === 'focus') return progress.focusUntil;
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
  return activeSet(progress) === 'archon' && abilities[action].cost && action !== 'execute' ? setBalance.archonCost : 1;
}

export const abilityCost = (progress: Progress, action: Ability, now=Date.now()) =>
  action === 'execute' ? progress.rage : Math.round(abilities[action].cost * abilityCostMultiplier(progress, action) * (perkRank(progress,'autoRage',now) >= 25 ? 0.9 : 1));

function abilityEffectiveness(progress: Progress, action: Ability, now = Date.now()) {
  const fraction = progress.rage / combatRageCapacity(progress, now);
  const reserve = fraction >= 1 && perkRank(progress,'maxRage',now) >= 50 ? 1.5 : fraction >= 0.5 && perkRank(progress,'maxRage',now) >= 25 ? 1.15 : 1;
  const rank = effectiveAttributes(progress, now).abilityPower;
  const power = masteryMultiplier(rank);
  return reserve * power *
    (activeSet(progress) === 'channeler' && progress.rage >= combatRageCapacity(progress, now) ? setBalance.channelerPower : 1) *
    (abilityCostMultiplier(progress, action) > 1 ? setBalance.archonPower : 1);
}

export function abilityDescription(progress: Progress, action: Ability, now=Date.now()) {
  const ability = abilities[action];
  const power = abilityEffectiveness(progress, action,now) * (ability.multiplier ? 1 + buffValue(progress,'empowerment',now)/100 : 1);
  const effect = (base: number, shift = 0) => ({ value: base * power + shift, modified: power !== 1 });
  const direct = (base: number) => ({ value: base * power * (perkRank(progress,'abilityPower',now) >= 50 ? 1.3 : 1), modified: power !== 1 || perkRank(progress,'abilityPower',now) >= 50 });
  const seconds = ability.cooldown * (perkRank(progress,'abilityPower',now) >= 25 ? 0.9 : 1);
  const cooldown = ability.cooldown ? ` ${seconds}s cooldown.` : '';
  switch (action) {
    case 'cleave': return ['After a critical hit, deal ', direct(ability.multiplier), '\u00d7 tap damage.'];
    case 'crush': return ['Deal ', direct(ability.multiplier), '\u00d7 tap damage.'];
    case 'rupture': return ['Deal ', direct(abilities.rupture.multiplier), '\u00d7 tap damage, then ', effect(abilities.rupture.bleedMultiplier), `\u00d7 each second for ${abilities.rupture.bleedTicks}s. Each cast adds its own bleed.`, cooldown];
    case 'rageSurge': return ['Gain ', effect(ragePerSurgeTick), ` rage per second for ${rageSurgeTicks}s.`, cooldown];
    case 'focus': return ['Gain ', effect(1, 1), `\u00d7 tap damage for ${focusDuration / 1000}s.`, cooldown];
    case 'execute': return [`Below ${executeHealthPercent}% enemy HP, deal `, direct(ability.multiplier), '\u00d7 tap damage per rage spent.', cooldown];
    case 'keenEdge': return ['Add ', effect(combatBalance.keenEdgeCritBonus), ` percentage points of critical chance for ${keenEdgeDuration / 1000}s.`, cooldown];
    case 'sunder': return ['The enemy takes ', effect(sunderDamagePerStack), `% more damage per stack for ${sunderDuration / 1000}s, up to ${sunderStackCap} stacks. Each cast refreshes the timer.`, cooldown];
  }
}

export function abilityReady(progress: Progress, action: Ability, now: number) {
  const ability = abilities[action];
  return progress.hp > 0 && progress.abilitySlots.includes(action) && levelProgress(progress.xp).level >= ability.level &&
    progress.rage >= Math.max(action === 'execute' ? 1 : 0, abilityCost(progress, action,now)) && (!ability.cooldown || (progress.cooldowns[action] ?? 0) <= now) &&
    (action !== 'cleave' || progress.cleaveReady) && (action !== 'rageSurge' || !progress.rageSurge) &&
    (action !== 'execute' || executeWindowOpen(progress.hp, currentEncounter(progress).enemy.hp)) &&
    abilityBuffEndsAt(progress, action) <= now;
}

export function autoCastSlots(characterLevel: number) {
  return Math.min(abilitySlotCount, Math.floor(characterLevel / autoCastLevel));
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
  return progress.abilitySlots.find((ability, slot): ability is Ability => {
    if (slot >= abilitySlotCount || ability === null) return false;
    const mode = progress.autoCastBySlot[slot];
    return mode !== undefined &&
      (mode !== 'fullRage' || progress.rage >= combatRageCapacity(progress, now)) &&
      abilityReady(progress, ability, now);
  });
}

export function currentDefense(progress: Progress) {
  return encounterDefense(progress.dungeonIndex, Number(progress.floorId), currentEncounter(progress).enemy.kind);
}

export function damageAgainstEnemy(progress: Progress, damage: bigint, now: number) {
  const sunder = progress.sunder;
  const adjusted = scaled(damage, sunder && sunder.until > now ? 1 + sunderDamagePerStack * (sunder.potency ?? sunder.stacks) / 100 : 1);
  return damage ? roundRatio(adjusted, BigInt(currentDefense(progress))) || 1n : 0n;
}

function advanceTicks<Tick extends TimedTicks>(effect: Tick, now: number): Tick | null {
  if (effect.remaining <= 1) return null;
  const nextTick = effect.nextTick + tickInterval;
  return { ...effect, remaining: effect.remaining - 1, nextTick: nextTick > now ? nextTick : now + tickInterval };
}

function addRage(progress: Progress, amount: number, now: number) {
  return Math.min(combatRageCapacity(progress, now), progress.rage + amount);
}

type Move = { progress: Progress; damage: bigint; spend: number; critical: boolean };
export function resolveAttack(progress: Progress, action: Attack, stepBalance: number, now = Date.now(), roll = Math.random, autocast = false): Move | null {
  if (autocast && (progress.offlineSince !== undefined || !autoCastSlots(levelProgress(progress.xp).level))) return null;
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

function targetDamage(progress: Progress, now: number) {
  const gear = equippedBonuses(progress.gear);
  const enemy = currentEncounter(progress).enemy;
  const opening = gear.rings.has('dawn') && progress.hp * 5n > enemy.hp * 4n ? 1.25 : 1;
  const bleed = gear.rings.has('hemorrhage') ? 1 + Math.min(3, progress.bleeds.length) * 0.25 : 1;
  const targetFactor = opening * bleed * (enemy.kind === 'boss' ? 1 + 0.12 * (gear.effects.titan ?? 0) : 1) * (gear.rings.has('hunter') && executeWindowOpen(progress.hp, enemy.hp) ? 1.2 : 1);
  return (value: bigint) => damageAgainstEnemy(progress, targetFactor === 1 ? value : scaled(value, targetFactor), now);
}

// Ten-thousandths preserve small Proficiency bonuses even on a one-damage hit.
export const familiarUnit = 10000n;
export function familiarHitDamage(progress: Progress, familiar: Familiar, now: number, affected = targetDamage(progress,now)) {
  const state = progress.familiars[familiar.id];
  const gear = equippedBonuses(progress.gear);
  const stats = effectiveAttributes(progress, now);
  const set = gear.active;
  const idle = beastmasterActive(progress, now) ? setBalance.idleDamage : 1;
  const base = familiarBaseDamage(familiar, state);
  const inherited = gear.rings.has('caller') ? scaled(weaponDamage(progress, 1, focusFactor(progress, now), now), 0.02) : 0n;
  const rageBoost = set === 'summoner' ? 1 + progress.rage * setBalance.rageDamage / 100 : 1;
  const raw = inherited + scaled(base, (1 + familiarDamageBonus(stats.familiarDamage) / 100) *
    (permanentPower(progress.prestigeBonus)) * rageBoost * idle * (1 + 0.15 * (gear.effects.chorus ?? 0)));
  const rank = progress.expeditions?.roster[familiar.id]?.rank ?? 0;
  const hit = affected(perkRank(progress,'familiarDamage',now) >= 25 && currentEncounter(progress).enemy.kind !== 'ordinary' ? scaled(raw, 1.25) : raw);
  return hit * BigInt(100 + rank * expeditionRules.damagePercent) * BigInt(100 + buffValue(progress,'companionship',now));

}

export function familiarCombatStats(progress: Progress, now: number) {
  const affected = targetDamage(progress, now);
  const critChance = activeSet(progress) === 'wildstalker' ? criticalChance(progress, now) * setBalance.familiarCrit / 100 : 0;
  const rows = familiars.map(familiar => {
    const level = progress.familiars[familiar.id]?.level ?? 0;
    const damage = Number(familiarHitDamage(progress, familiar, now, affected))/Number(familiarUnit);
    const speed = level / familiar.interval;
    return { level, damage, speed, dps: damage * speed * (1 + critChance * (combatBalance.criticalMultiplier - 1)) };
  });
  return { rows, total: rows.reduce((sum, row) => sum + row.dps, 0) };
}

function resolveMove(progress: Progress, action: Attack, stepBalance: number, now: number, roll: () => number, autocast: boolean): Move | null {
  if (!progress.hp) return null;
  const gear = equippedBonuses(progress.gear);
  const affected = targetDamage(progress, now);
  let damage = 0n;
  let critical = false;
  let spend = 0;
  const set = activeSet(progress);
  const autoRage = combatAutoRage(progress, now);
  const idle = beastmasterActive(progress, now) ? setBalance.idleDamage : 1;
  const critPower = set === 'assassin' ? setBalance.assassinCrit : combatBalance.criticalMultiplier;
  const canCleave = levelProgress(progress.xp).level >= abilities.cleave.level;

  function familiarAttack(hits: FamiliarHits) {
    for (const familiar of familiars) {
      const state = progress.familiars[familiar.id];
      const count = hits[familiar.id];
      if (!state || !count || !Number.isSafeInteger(count) || count < 0) continue;
      const normal = familiarHitDamage(progress, familiar, now, affected);
      let units = normal * BigInt(count) + BigInt(progress.familiarRemainder??0);
      if (set === 'wildstalker') {
        const chance = criticalChance(progress, now) * setBalance.familiarCrit / 100;
        for (let swing = 0; swing < count; swing++) if (roll() < chance) { units += normal * BigInt(combatBalance.criticalMultiplier - 1); critical = true; }
      }
      damage += units/familiarUnit;
      const remainder=Number(units%familiarUnit);
      if(remainder !== (progress.familiarRemainder??0)) progress={...progress,familiarRemainder:remainder};
      if (set === 'soulbinder') progress = { ...progress, rage: addRage(progress, count * autoRage * setBalance.fractionalRage, now) };
    }
  }

  function characterAttack(kind: 'normal' | 'auto', genuine: boolean) {
    const manual = kind === 'normal';
    if (manual && genuine) progress = { ...progress, manualAt: now, hasTappedToAttack: true, lifetime: { ...progress.lifetime, taps: progress.lifetime.taps + 1 } };
    do {
      const crit = roll() < criticalChance(progress, now) / 100;
      const streak = !manual && set === 'duelist' ? crit ? Math.min(setBalance.streakCap, progress.critStreak + 1) : 0 : progress.critStreak;
      let multiplier = 1;
      let rage = manual ? manualRage(progress) : autoRage;
      if (manual) multiplier *= 1 + 0.12 * (gear.effects.berserking ?? 0);
      if (crit && perkRank(progress,'critical',now) >= 50) rage += 3;
      if (crit && gear.rings.has('well')) rage += 3;
      if (manual && perkRank(progress,'damage',now) >= 25) multiplier *= 1.25;
      if (manual && perkRank(progress,'damage',now) >= 50 && executeWindowOpen(progress.hp, currentEncounter(progress).enemy.hp)) multiplier *= 2;
      if (!manual && perkRank(progress,'haste',now) >= 50 && currentEncounter(progress).enemy.kind !== 'ordinary') multiplier *= 2;
      if (crit && set === 'ravager') rage *= setBalance.ravagerRage;
      if (set === 'destroyer') multiplier *= 1 + progress.rage * setBalance.rageDamage / 100;
      if (manual && set === 'bloodreaver' && progress.rage >= setBalance.bloodCost) {
        progress = { ...progress, rage: progress.rage - setBalance.bloodCost };
        multiplier *= setBalance.bloodDamage;
      }
      const hit = affected(weaponDamage(progress, multiplier * (manual ? 1 : idle), focusFactor(progress, now), now));
      const normal = manual ? scaled(hit,manualFactor(progress,now)) : hit;
      damage += crit ? scaled(normal, criticalMultiplier(progress, manual ? 0 : streak,now)) : normal;
      critical ||= crit;
      progress = { ...progress, rage: addRage(progress, rage, now), critStreak: streak,
        cleaveReady: progress.cleaveReady || (crit && canCleave && action !== 'cleave') };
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

  if (typeof action === 'object') {
    familiarAttack(action.familiarHits ?? {});
    if (!damage) return null;
  }
  else if (action === 'ultimate') {
    if (stepBalance < stepsPerCharge) return null;
    spend = stepsPerCharge;
    damage = affected(baseUltimateDamage(progress, now)) * BigInt(furyMultiplier(progress.wisps, now));
  } else if (action === 'bleed') {
    const bleeds = progress.bleeds.flatMap(bleed => {
      if (bleed.nextTick > now) return [bleed];
      damage += affected(scaled(bleed.damage,1+buffValue(progress,'empowerment',now)/100));
      const next = advanceTicks(bleed, now);
      return next ? [next] : [];
    });
    if (!damage) return null;
    progress = { ...progress, bleeds };
  } else if (action === 'rageTick') {
    const surge = progress.rageSurge;
    if (!surge || surge.nextTick > now) return null;
    progress = { ...progress, rage: addRage(progress, ragePerSurgeTick * (progress.surgePower ?? 1), now), rageSurge: advanceTicks(surge, now) };
  } else if (action === 'normal' || action === 'auto') characterAttack(action, true);
  else {
    if (!abilityReady(progress, action, now)) return null;
    const ability = abilities[action];
    const cost = abilityCost(progress, action,now);
    const power = abilityEffectiveness(progress, action, now);
    const focus = focusFactor(progress, now);
    const attackPower = power * (set === 'warlord' ? 1 + (progress.rage - cost) * setBalance.rageDamage / 100 : 1);
    progress = { ...progress, rage: progress.rage - cost, cleaveReady: action !== 'cleave' && progress.cleaveReady,
      cooldowns: ability.cooldown ? { ...progress.cooldowns, [action]: now + ability.cooldown * (perkRank(progress,'abilityPower',now) >= 25 ? 900 : 1000) } : progress.cooldowns,
      seenAbilities: progress.seenAbilities.includes(action) ? progress.seenAbilities : [...progress.seenAbilities, action] };

    function cast() {
      const chance = Math.min(100, criticalChance(progress, now) + (set === 'executioner' ? setBalance.executionerCrit : 0));
      const crit = ability.multiplier > 0 && roll() < chance / 100;
      const multiplier = action === 'execute' ? cost : ability.multiplier;
      const extra = multiplier > 0 && !autocast && set === 'spellblade' ? setBalance.spellbladeTaps : 0;
      const normal = affected(weaponDamage(progress, (multiplier + extra) * (1 + 0.12 * (gear.effects.fury ?? 0)) * attackPower * (1+buffValue(progress,'empowerment',now)/100) * (perkRank(progress,'abilityPower',now) >= 50 ? 1.3 : 1), focus, now));
      damage += crit ? normal * BigInt(critPower) : normal;
      critical ||= crit;
      if (crit && canCleave && action !== 'cleave') progress = { ...progress, cleaveReady: true };
      if (action === 'focus') progress = { ...progress, focusUntil: now + focusDuration, focusPower: power };
      if (action === 'keenEdge') progress = { ...progress, keenEdgeUntil: now + keenEdgeDuration, keenPower: power };
      if (action === 'rageSurge') progress = { ...progress, rageSurge: { remaining: rageSurgeTicks, nextTick: now + tickInterval }, surgePower: power };
      if (action === 'sunder') {
        const old = progress.sunder && progress.sunder.until > now ? progress.sunder : null;
        const previous = old?.powers ?? Array.from({ length: old?.stacks ?? 0 }, () => (old?.potency ?? old!.stacks) / old!.stacks);
        const powers = [...previous, power].slice(-sunderStackCap);
        const potency = powers.reduce((sum, value) => sum + value, 0);
        progress = { ...progress, sunder: { stacks: powers.length, until: now + sunderDuration,
          ...(powers.some(value => value !== 1) ? { powers, potency } : {}) } };
      }
      if (action === 'rupture') progress = { ...progress, bleeds: [...progress.bleeds, {
        damage: weaponDamage(progress, abilities.rupture.bleedMultiplier * attackPower, focus, now), remaining: abilities.rupture.bleedTicks, nextTick: now + tickInterval,
      }] };
      return crit;
    }

    const crit = cast();
    if ((set === 'spellweaver' && crit) || (set === 'overlord' && roll() < Math.min(1, Object.keys(progress.familiars).length * setBalance.councilChance))) {
      const repeatsBuff = action === 'rageSurge' || action === 'focus' || action === 'keenEdge';
      if (repeatsBuff) {
        if (action === 'rageSurge') progress = { ...progress, surgePower: 2 * power };
        if (action === 'focus') progress = { ...progress, focusPower: 2 * power };
        if (action === 'keenEdge') progress = { ...progress, keenPower: 2 * power };
      } else cast();
    }
    if (action !== 'execute' && perkRank(progress,'autoRage',now) >= 50) progress = { ...progress, rage: Math.min(combatRageCapacity(progress, now), progress.rage + cost / 5) };
    if (set === 'juggernaut') characterAttack('auto', false);
  }
  return { damage, progress, spend, critical };
}

export type Upgrade = 'weapon' | { familiar: FamiliarId; quantity: PurchaseQuantity } | { familiar: FamiliarId; enhancement: number };

export function upgradeCost(progress: Progress) {
  const { earlyPrices, laterBasePrice, lateRank, lateCostGrowth } = weaponBalance;
  const rank = progress.weaponUpgrades;
  const earlyPrice = earlyPrices[rank];
  if (earlyPrice !== undefined) return earlyPrice;
  const base = damageUpgradeCost(laterBasePrice, Math.min(rank, lateRank) - earlyPrices.length);
  return roundShopCost(rank > lateRank ? damageUpgradeCost(base, rank - lateRank, lateCostGrowth) : base);
}

export function buyUpgrade(progress: Progress, kind: Upgrade): Progress {
  if (kind === 'weapon') {
    const cost = upgradeCost(progress);
    return progress.essence < cost ? progress : { ...progress, essence: progress.essence - cost, weaponUpgrades: progress.weaponUpgrades + 1 };
  }

  const familiar = familiars.find(({ id }) => id === kind.familiar);
  if (!familiar) return progress;
  const state = progress.familiars[familiar.id] ?? { level: 0, enhancements: [] };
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
    familiars: { ...progress.familiars, [familiar.id]: { ...state, level: state.level + count } },
  };
}

const echoThreshold = dungeons.slice(0, 2).flatMap(d => d.floors).flatMap(f => f.encounters).reduce((n, e) => n + e.hp, 0n);
export function echoesFor(earned: bigint) {
  if (earned <= 0n) return 0;
  const amount = Number(earned);
  return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(10 * Math.cbrt(amount / Number(echoThreshold))));
}

export function prestigeReward(progress: Progress) {
  return progress.prestigeUnlocked ? echoesFor(progress.runEssence) : 0;
}

export function ascend(progress: Progress): Progress {
  const reward = prestigeReward(progress);
  return reward ? {
    ...startCampaign(progress.runNumber + 1, progress.prestigeBonus + reward),
    ...(progress.expeditions && { expeditions: progress.expeditions }),
    ...(progress.talents && { talents: progress.talents }),
    ...(progress.rhythmSince && { rhythmSince: progress.rhythmSince }),
    aether: progress.aether, tutorials: progress.tutorials, seenAbilities: progress.seenAbilities, abilitySlots: progress.abilitySlots.slice(0, abilitySlotCount), familiarQuantity: progress.familiarQuantity ?? 1,
    gear: { ...progress.gear, prestigeLevel: prestigeLevel(progress.prestigeBonus + reward) }, lifetime: { ...progress.lifetime, prestiges: progress.lifetime.prestiges + 1 }, prestigeUnlocked: true, hasTappedToAttack: progress.hasTappedToAttack,
  } : progress;
}

function openDungeon(dungeonIndex: number) {
  const floor = campaignDungeon(dungeonIndex).floors[0];
  const enemy = floor.encounters[0];
  return { dungeonIndex, floorId: floor.id, encounterId: enemy.id, hp: enemy.hp };
}

export function startCampaign(runNumber = 1, prestigeBonus = 0): Progress {
  return {
    ...openDungeon(0), aether: 0, familiarQuantity: 1, balanceVersion: 16, runEssence: 0n, tutorials: [], xp: 0, essence: 0n, weaponUpgrades: 0, familiars: {}, prestigeBonus, dungeonsCleared: 0, runNumber,
    rage: 0, hasTappedToAttack: false, cooldowns: {}, attributes: { ...emptyStats },
    lastRewardedFloor: 0, gear: startGear(prestigeLevel(prestigeBonus)), lifetime: { kills: 0, damage: 0n, taps: 0, prestiges: 0 }, pendingPrestige: 0, prestigeUnlocked: false, manualAt: 0, commanderTaps: 0, critStreak: 0, wisps: {},
    seenAbilities: [], autoCastBySlot: {}, abilitySlots: defaultAbilitySlots(0), cleaveReady: false, focusUntil: 0, keenEdgeUntil: 0, bleeds: [], sunder: null, rageSurge: null,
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
    ...progress, ...openDungeon(dungeonIndex), gear: { ...progress.gear, highestDungeon: Math.max(progress.gear.highestDungeon, dungeonIndex + 1) }, offlineFloorCleared: false, runNumber: progress.runNumber + 1,
    rage: 0, cooldowns: {}, cleaveReady: false, focusUntil: 0, keenEdgeUntil: 0, bleeds: [], sunder: null, rageSurge: null,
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

type SavedProgress = Partial<Pick<Progress, 'aether' | 'gear' | 'pendingPrestige' | 'prestigeUnlocked' | 'wisps' | 'manualAt' | 'commanderTaps' | 'critStreak'>> & Omit<Progress, 'aether' | 'gear' | 'pendingPrestige' | 'prestigeUnlocked' | 'wisps' | 'manualAt' | 'commanderTaps' | 'critStreak' | 'familiarQuantity' | 'runEssence' | 'tutorials' | 'lifetime' | 'balanceVersion' | 'essence' | 'hp' | 'familiars' | 'prestigeBonus' | 'dungeonsCleared' | 'hasTappedToAttack' | 'attributes' | 'focusUntil' | 'keenEdgeUntil' | 'bleeds' | 'autoCastBySlot' | 'abilitySlots' | 'sunder' | 'rageSurge'> & {
  balanceVersion?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;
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
  prestigeBonus?: number;
  dungeonsCleared?: number;
  hasTappedToAttack?: boolean;
  attributes: { damage: number; critical: number; haste?: number; autoRage?: number; maxRage?: number; familiarDamage?: number; abilityPower?: number; recovery?: number; capacity?: number; speed?: number; rage?: number };
  focusUntil?: number;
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

export function migrateCampaign(saved: SavedProgress): Progress {
  const { gold: oldGold, flyingSword: _sword, swordUpgrades: _ranks, companions: _companions, autoCast: legacyAutoCast, bleed, ...rest } = saved;
  const { damage, critical, speed, haste, autoRage, maxRage = 0, familiarDamage = 0 } = saved.attributes;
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
  if ((saved.balanceVersion ?? 0) < 14) {
    const old = progressOnCurve(xp, levelXpPercent);
    const start = characterThreshold(old.level);
    xp = start + Math.min(characterThreshold(old.level + 1) - start - 1, Math.round(old.xp / old.required * (characterThreshold(old.level + 1) - start)));
  }
  const abilitySlots = (saved.abilitySlots ?? defaultAbilitySlots(xp, storedAutoCast)).slice(0, abilitySlotCount);
  const level = levelProgress(xp).level;
  if (level >= abilities.crush.level && level < abilities.cleave.level && !abilitySlots.includes('crush')) {
    const oldStarter = abilitySlots.indexOf('cleave');
    if (oldStarter !== -1) abilitySlots[oldStarter] = 'crush';
  }
  const capacity = autoCastSlots(level);
  while (abilitySlots.length < abilitySlotCount) abilitySlots.push(null);
  const autoCastBySlot: AutoCastSlots = {};
  abilitySlots.forEach((ability, slot) => {
    if (!ability) return;
    const mode = saved.autoCastBySlot?.[slot] ?? storedAutoCast[ability];
    if (mode && abilities[ability].level <= levelProgress(xp).level && Object.keys(autoCastBySlot).length < capacity) autoCastBySlot[slot] = mode;
  });
  const hp = typeof saved.hp === 'number' ? BigInt(saved.hp > 0 ? Math.max(1, Math.round(saved.hp)) : 0) : BigInt(saved.hp);
  const progress: Progress = {
    ...rest,
    cleaveReady: level >= abilities.cleave.level && saved.cleaveReady,
    familiarQuantity: saved.familiarQuantity === 25 ? 100 : saved.familiarQuantity ?? 1,
    balanceVersion: 16,
    tutorials: saved.tutorials ?? [],
    runEssence: BigInt(saved.runEssence ?? saved.essence ?? oldGold ?? 0),
    lifetime: { kills: saved.lifetime?.kills ?? 0, damage: BigInt(saved.lifetime?.damage ?? 0), taps: saved.lifetime?.taps ?? 0, prestiges: saved.lifetime?.prestiges ?? 0 },
    gear: saved.gear ?? { ...startGear(), highestDungeon: Math.max(saved.dungeonIndex + 1, Math.min(dungeons.length, saved.dungeonsCleared ?? 0)) },
    lastRewardedFloor: saved.lastRewardedFloor ?? (saved.dungeonIndex * 10 + Number(saved.floorId) - Number(hp > 0n)),
    pendingPrestige: saved.pendingPrestige ?? 0,
    prestigeUnlocked: saved.prestigeUnlocked ?? ((saved.dungeonsCleared ?? saved.dungeonIndex) >= prestigeBalance.requiredDungeons || (saved.prestigeBonus ?? 0) > 0),
    aether: saved.aether ?? 0,
    wisps: {
      ...(saved.wisps?.attributes && { attributes: saved.wisps.attributes }),
      ...(saved.wisps?.fury && { fury: saved.wisps.fury }),
    },
    manualAt: saved.manualAt ?? 0, commanderTaps: saved.commanderTaps ?? 0, critStreak: saved.critStreak ?? 0,
    hp,
    xp,
    essence: BigInt(saved.essence ?? oldGold ?? 0),
    familiars: familiarProgress,
    prestigeBonus: saved.prestigeBonus ?? 0,
    dungeonsCleared: saved.dungeonsCleared ?? (saved.dungeonIndex + Number(!hp)),
    attributes: { damage, critical, haste: haste ?? speed ?? 0, autoRage: saved.attributes.recovery ?? autoRage ?? 0, maxRage: saved.attributes.capacity ?? maxRage, familiarDamage, abilityPower: saved.attributes.abilityPower ?? 0 },
    rage: saved.rage,
    hasTappedToAttack: saved.hasTappedToAttack ?? false,
    focusUntil: saved.focusUntil ?? 0,
    keenEdgeUntil: saved.keenEdgeUntil ?? 0,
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
    const originalTier = saved.gear?.prestigeLevel ?? (saved.balanceVersion === 14 ? Math.floor((Math.sqrt(1 + 0.8 * (saved.prestigeBonus ?? 0)) - 1) / 2) : 0);
    progress.prestigeBonus = Math.max(progress.prestigeBonus, originalTier >= 5 ? prestigeThreshold(3) : originalTier >= 2 ? 100 : originalTier >= 1 ? 10 : 0);
    progress.gear = { ...gear, equipped, dust: 0, runes, sequence: 0, firstGuardian: gear.highestDungeon > 1 || Number(progress.floorId) > 1 || Object.keys(gear.owned).length > 0, prestigeLevel: prestigeLevel(progress.prestigeBonus) };
    progress.tutorials = progress.gear.firstGuardian ? ['equipment', 'craft', 'salvage'] : [];
    if (levelProgress(xp).level >= 10 && Object.keys(autoCastBySlot).length) progress.tutorials.push('autoCast');
    progress.prestigeUnlocked = !!saved.prestigeUnlocked || progress.prestigeBonus > 0 || progress.dungeonsCleared >= 2 || gear.highestDungeon >= 3 || progress.lifetime.prestiges > 0;
    let spent = 0n;
    for (let rank = 0; rank < progress.weaponUpgrades; rank++) spent += upgradeCost({ ...progress, weaponUpgrades: rank });
    for (const f of familiars) {
      const state = progress.familiars[f.id];
      if (!state) continue;
      let numerator = f.index ? 5750n * 24n ** BigInt(f.index - 1) : 100n;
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
    progress.pendingPrestige = echoesFor(progress.runEssence);
  }
  if ((saved.balanceVersion ?? 0) < 16 && progress.gear.prestigeLevel === 2)
    progress.gear = { ...progress.gear, legacyRing: true };
  if ((saved.balanceVersion ?? 0) < 16)
    progress.gear = { ...progress.gear, prestigeLevel: Math.max(progress.gear.prestigeLevel, prestigeLevel(progress.prestigeBonus)) };
  progress.rage = Math.min(progress.rage, combatRageCapacity(progress, progress.offlineSince ?? progress.combatSavedAt ?? Date.now()));
  if ((saved.balanceVersion ?? 0) >= 11) {
    if ((saved.balanceVersion ?? 0) < 14 && hp) progress.hp *= difficultyFactor(progress.dungeonIndex, currentEncounter(progress).enemy.kind);
    if (saved.balanceVersion === 15 && progress.hp) {
      const enemy = currentEncounter(progress).enemy;
      progress.hp = roundRatio(progress.hp * enemy.hp, enemy.version15Hp) || 1n;
    }
    if ((saved.balanceVersion ?? 0) < 15 && progress.hp) {
      const enemy = currentEncounter(progress).enemy;
      progress.hp = roundRatio(progress.hp * enemy.hp, enemy.previousHp) || 1n;
    }
    return progress;
  }

  const rank = progress.weaponUpgrades;
  const oldPrice = legacyWeaponCost(rank);
  // Preserve affordability of the next weapon without compounding the conversion on high-rank saves.
  const newPrice = upgradeCost(progress);
  const maxConversion = 175n * 2n ** BigInt(progress.dungeonIndex);
  progress.essence = newPrice > oldPrice * maxConversion
    ? progress.essence * maxConversion : roundRatio(progress.essence * newPrice, oldPrice);

  const previousFloor = Number(saved.floorId) - 1;
  const expandedFloorIds = ['1', '3', '6', '10'];
  if (saved.balanceVersion === undefined || saved.balanceVersion < 4) progress.floorId = expandedFloorIds[previousFloor];
  if (!progress.hp) return progress;

  const { encounterIndex, enemy } = currentEncounter(progress);
  const oldHp = Number(saved.hp);
  if (saved.balanceVersion === 10) {
    progress.hp = hp * difficultyFactor(progress.dungeonIndex, enemy.kind);
  } else if (saved.balanceVersion === 9) {
    const adjustment = enemy.kind === 'boss' ? enemyHealthBalance.bossHpAdjustment
      : enemy.kind === 'guardian' ? enemyHealthBalance.guardianHpAdjustment : 1;
    progress.hp = BigInt(Math.max(1, Math.round(oldHp * adjustment))) * difficultyFactor(progress.dungeonIndex, enemy.kind);
  } else {
    const priorMax = previousEncounterHp(saved.dungeonIndex, previousFloor, encounterIndex, saved.balanceVersion as 2 | 3 | 4 | 5 | 6 | 7 | 8 | undefined);
    progress.hp = BigInt(Math.max(1, Math.round(oldHp / priorMax * Number(enemy.hp))));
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
  const harvest = buffValue(progress,'prosperity',now) + 8 * (bonuses.effects.harvest ?? 0) + (bonuses.rings.has('gleaner') ? 5 : 0);
  const fraction = BigInt(progress.harvestRemainder ?? 50) + damageDealt * BigInt(harvest);
  const earned = damageDealt + fraction / 100n;
  if (harvest) progress = { ...progress, harvestRemainder: Number(fraction % 100n) };
  const runEssence = progress.runEssence + earned;
  const essence = progress.essence + earned;
  const lifetime = { ...progress.lifetime, damage: progress.lifetime.damage + damageDealt };
  if (hp) return { progress: { ...progress, hp, essence, runEssence, pendingPrestige: echoesFor(runEssence), lifetime }, defeated: null, damageDealt };

  const { dungeon, floor, floorIndex, encounterIndex, enemy } = currentEncounter(progress);
  const sameFloor = floor.encounters[encounterIndex + 1];
  const nextFloor = dungeon.floors[floorIndex + 1];
  const nextEnemy = sameFloor ?? nextFloor?.encounters[0];
  const earnedXp = Math.round(enemy.xp * (1 + buffValue(progress,'wisdom',now)/100));
  const { xp, abilitySlots } = gainXp(progress, earnedXp);
  const loot = rollLoot(progress.gear, enemy.kind, random, progress.dungeonIndex + 1, floorIndex + 1, (progress.talents?.fortune ?? 0)*0.1);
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
      xp,
      abilitySlots,
      essence, runEssence,
      dungeonsCleared: cleared,
      gear: collect(progress.dungeonIndex === 0 && floorIndex === 0 && enemy.kind === 'guardian' ? { ...progress.gear, firstGuardian: true } : progress.gear, loot),
      lifetime: { ...lifetime, kills: lifetime.kills + 1 },
      lastRewardedFloor: newElite ? floorNumber : progress.lastRewardedFloor,
      pendingPrestige: echoesFor(runEssence),
      prestigeUnlocked: progress.prestigeUnlocked || cleared >= prestigeBalance.requiredDungeons,
      bleeds: [],
      sunder: null,
    },
    defeated: earnedXp === enemy.xp ? enemy : { ...enemy, xp: earnedXp },
    loot,
    damageDealt,
  };
}
