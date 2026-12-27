import { stillnessDelay } from './runes.ts';
import { combatBalance, exactEchoes, type Echoes } from './balance.ts';
import { emptyFragments, fragmentRarities, type Fragments, equippedBonuses, setBalance } from './equipment.ts';
import { familiars, type FamiliarHits } from './familiars.ts';
import {
  beginNextRun, perkRank, familiarHitDamage, familiarUnit, currentEncounter, abilities, activeSet, autoAttackInterval, combatAutoRage, combatRageCapacity, criticalChance, critOdds, effectiveAttributes, levelProgress,
  resolveAttack, strike, type Attack, type Progress,
} from './progression.ts';

export type OfflineSummary = {
  elapsed: number;
  fighting: number;
  essence: bigint;
  xp: number;
  enemies: number;
  levels: number;
  elite?: 'guardian' | 'boss';
  floors: number;
  floorCleared: boolean;
  completed?: string;
  scraps: number;
  fragments: Fragments;
  equipment: number;
  duplicates: number;
  prestige: Echoes;
};

// Sample a binomial in logarithmic time by splitting uniform rolls at their median
// order statistic. That statistic has a beta distribution (two normalized gammas).
function criticalHits(count: number, chance: number, random: () => number): number {
  if (chance <= 0) return 0;
  if (chance >= 1) return count;
  function gamma(shape: number) {
    const mean = shape - 1 / 3;
    const scale = 1 / Math.sqrt(9 * mean);
    while (true) {
      const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
      const root = 1 + scale * normal;
      if (root <= 0) continue;
      const cube = root ** 3;
      if (Math.log(1 - random()) <= normal ** 2 / 2 + mean * (1 - cube + Math.log(cube))) return mean * cube;
    }
  }

  if (count <= 32) {
    let hits = 0;
    for (let index = 0; index < count; index++) hits += Number(random() < chance);
    return hits;
  }
  const middle = Math.floor(count / 2) + 1;
  const left = gamma(middle);
  const right = gamma(count - middle + 1);
  const split = left / (left + right);
  return split >= chance
    ? criticalHits(middle - 1, chance / split, random)
    : middle + criticalHits(count - middle, (chance - split) / (1 - split), random);
}

export function simulateOffline(
  initial: Progress, start: number, end: number, random = Math.random,
  onDefeat?: (kind: 'ordinary' | 'guardian' | 'boss', time: number, state: Progress) => void,
  onFamiliarDamage?: (damage: number) => void,
) {
  let progress = end > start && (initial.bleeds.length || initial.rageSurge) ? { ...initial, bleeds: [], rageSurge: null } : initial;
  if (!progress.hp && end > start) progress = beginNextRun(progress);
  const elapsed = Math.max(0, end - start);
  const summary: OfflineSummary = { elapsed, fighting: 0, essence: 0n, xp: 0, enemies: 0, levels: 0, floors: 0, floorCleared: false, scraps: 0, fragments: emptyFragments(), equipment: 0, duplicates: 0, prestige: 0 };
  const rings = equippedBonuses(initial.gear).rings;
  const interval = autoAttackInterval(effectiveAttributes(initial, end).haste);
  // Integrate fractional attack progress across independent temporary Haste expirations.
  const boundaries = [...new Set([initial.wisps.attributes,initial.expeditionBuffs?.enlightenment]
    .filter((x): x is number => !!x && x > start && x <= end))].sort((a,b)=>a-b);
  let last = 0, elapsedActive = 0;
  const segments = [...boundaries,Infinity].map(until=>{
    const speed = interval / autoAttackInterval(effectiveAttributes(initial,start+last).haste);
    const segment = {last,elapsedActive,speed,until:until-start};
    elapsedActive += (segment.until-last)*speed;
    last=segment.until;
    return {...segment,limit:elapsedActive};
  });
  const activeTime = (time:number) => {
    const s=segments.find(seg=>time<=seg.until)!;
    return s.elapsedActive+(time-s.last)*s.speed;
  };
  const eventTime = (time:number) => {
    const s=segments.find(seg=>time<=seg.limit)!;
    return s.last+(time-s.elapsedActive)/s.speed;
  };
  let autoHits = 0;
  const attackers = familiars.flatMap(familiar => {
    const level = initial.familiars[familiar.id]?.level;
    return level ? [{ familiar, period: familiar.interval * 1000 / level, hits: 0 }] : [];
  });

  const percent = BigInt(combatBalance.offlineDamagePercent);
  const scaledDamage = (damage: bigint) => damage * percent + BigInt(progress.offlineDamageRemainder ?? 0);
  function offlineStrike(state: Progress, damage: bigint, time: number) {
    const scaled = scaledDamage(damage);
    return strike({ ...state, offlineDamageRemainder: Number(scaled % 100n) }, scaled / 100n, true, time, random);
  }

  function apply(action: Attack, time: number) {
    const move = resolveAttack(progress, action, 0, time, random);
    if (!move) return;
    const result = offlineStrike(move.progress, move.damage, time);
    if (typeof action === 'object') onFamiliarDamage?.(Number(result.damageDealt));
    progress = result.progress;
    if (result.defeated) {
      summary.enemies++;
      if (result.defeated.kind === 'boss') {
        summary.completed = 'Dungeon ' + (progress.dungeonIndex + 1) + ' completed!';
        progress = beginNextRun(progress);
      }
      onDefeat?.(result.defeated.kind, time, result.progress);
      for (const loot of result.rolls ?? []) {
        summary.equipment += Number(Boolean(loot.id || loot.duplicate));
        summary.duplicates += Number(Boolean(loot.duplicate));
      }
      if (result.defeated.kind !== 'ordinary') {
        summary.elite = result.defeated.kind;
        summary.floors++;
      }
    }
  }

  while (progress.hp && elapsed > 0) {
    const nextAuto = eventTime((autoHits + 1) * interval);
    const time = Math.min(nextAuto,
      ...attackers.map(attacker => (attacker.hits + 1) * attacker.period));
    if (time > elapsed) {
      summary.fighting = elapsed;
      break;
    }

    // Jump across static stretches using the maximum possible damage to ensure
    // that a batch can never kill or cross an encounter boundary.
    const now = start + time;
    const capacity = combatRageCapacity(progress, now);
    if (progress.rage > capacity) progress = { ...progress, rage: capacity };
    let staticUntil = Infinity;
    for (const expires of [progress.enrageUntil, progress.keenEdgeUntil, progress.sunder?.until ?? 0, progress.wisps.attributes ?? 0, ...Object.values(progress.expeditionBuffs ?? {})]) {
      if (expires > now) staticUntil = Math.min(staticUntil, expires - start);
    }
    const set = activeSet(progress);
    if (set === 'beastmaster' && progress.manualAt + setBalance.idleMs > now)
      staticUntil = Math.min(staticUntil, progress.manualAt + setBalance.idleMs - start);
    const idleAt = (progress.lastActivityAt ?? progress.manualAt) + stillnessDelay;
    if (equippedBonuses(progress.gear).effects.stillness && idleAt > now) staticUntil = Math.min(staticUntil,idleAt-start);
    const stableSet = !set || ['assassin', 'bloodreaver', 'commander', 'berserker', 'beastmaster',
      'spellblade', 'spellweaver', 'channeler', 'overlord'].includes(set)
      || (progress.rage >= capacity && ['ravager', 'soulbinder'].includes(set));
    if (stableSet && staticUntil - time > 1) {
      const halfRemainder = BigInt(progress.affinityRemainder ?? 0);
      function autoUnits(roll:number) {
        const hit = resolveAttack(progress,'auto',0,now,()=>roll)!;
        return 2n * hit.damage + BigInt(hit.progress.affinityRemainder ?? 0) - halfRemainder;
      }
      const normalUnits = autoUnits(1), criticalUnits = autoUnits(0);
      const familiarDamage = attackers.map(({ familiar }) => familiarHitDamage(progress, familiar, now));
      const countAt = (until: number, period: number) => Math.floor(activeTime(until) / period);
      const maxDamage = (until: number) => {
        const taps = countAt(until, interval) - autoHits;
        return (criticalUnits * BigInt(taps) + halfRemainder) / 2n + attackers.reduce((total, attacker, index) =>
          total + familiarDamage[index] * BigInt(Math.floor(until / attacker.period) - attacker.hits), BigInt(progress.familiarRemainder??0)) / familiarUnit;
      };
      let low = Math.ceil(time) - 1;
      let high = Math.min(elapsed, Math.ceil(staticUntil) - 1);
      // Stop the batch before either health-dependent ring changes damage.
      const fullHp = currentEncounter(progress).enemy.hp;
      const limit = rings.has('dawn') && progress.hp * 5n > fullHp * 4n ? progress.hp - fullHp * 4n / 5n
        : rings.has('hunter') && progress.hp * 5n >= fullHp ? progress.hp - fullHp / 5n : progress.hp;
      // Dense familiar attacks can reach the next boundary in milliseconds.
      // Avoid searching the entire absence when the very next hit is lethal.
      if (high > low && scaledDamage(maxDamage(low + 1)) / 100n >= limit) high = low;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (scaledDamage(maxDamage(mid)) / 100n < limit) low = mid;
        else high = mid - 1;
      }
      if (low >= time && (countAt(low, interval) > autoHits || attackers.some(a => Math.floor(low / a.period) > a.hits))) {
        const taps = countAt(low, interval) - autoHits;
        const { any, supercrit } = critOdds(criticalChance(progress, now));
        // The low and high damage probes bracket either normal/crit or crit/supercrit.
        const highHits = criticalHits(taps, supercrit || any, random);
        const crits = any === 1 ? taps : highHits;
        const autoHalf = normalUnits * BigInt(taps - highHits) + criticalUnits * BigInt(highHits) + halfRemainder;
        let damage = autoHalf / 2n;
        autoHits += taps;
        let petUnits=BigInt(progress.familiarRemainder??0);
        attackers.forEach((attacker, index) => {
          const hits = Math.floor(low / attacker.period) - attacker.hits;
          petUnits += BigInt(hits) * familiarDamage[index];
          attacker.hits += hits;
        });
        damage+=petUnits/familiarUnit;
        const batch = offlineStrike({
          ...progress, ...(autoHalf % 2n || halfRemainder ? {affinityRemainder:Number(autoHalf % 2n)} : {}), ...(petUnits || progress.familiarRemainder ? {familiarRemainder:Number(petUnits%familiarUnit)} : {}), rage: Math.min(capacity, progress.rage + taps * combatAutoRage(progress, now) + ((Number(perkRank(progress,'critical',now) >= 50) + Number(rings.has('well'))) * crits * 3)),
          exploitReady: progress.exploitReady || (crits > 0 && levelProgress(progress.xp).level >= abilities.exploit.level),
        }, damage, start + low);
        // Simulation telemetry only. Attribute a mixed batch by its pre-rounding damage shares.
        if (onFamiliarDamage && damage) onFamiliarDamage(Number(batch.damageDealt) * Number(petUnits / familiarUnit) / Number(damage));
        progress = batch.progress;
        summary.fighting = low;
        continue;
      }
    }

    if (time === nextAuto) {
      autoHits++;
      apply('auto', now);
    }
    const hits: FamiliarHits = {};
    for (const attacker of attackers) {
      if (time === (attacker.hits + 1) * attacker.period) {
        attacker.hits++;
        hits[attacker.familiar.id] = 1;
      }
    }
    if (Object.keys(hits).length) apply({ familiarHits: hits }, now);
    summary.fighting = time;
  }

  const finalCapacity = combatRageCapacity(progress, end);
  if (progress.rage > finalCapacity) progress = { ...progress, rage: finalCapacity };
  summary.essence = progress.essence - initial.essence;
  for (const rarity of fragmentRarities) summary.fragments[rarity] = progress.gear.fragments[rarity] - initial.gear.fragments[rarity];
  summary.scraps = progress.gear.scraps - initial.gear.scraps;
  summary.prestige = exactEchoes(BigInt(progress.pendingPrestige) - BigInt(initial.pendingPrestige));
  summary.xp = progress.xp - initial.xp;
  summary.levels = levelProgress(progress.xp).level - levelProgress(initial.xp).level;
  summary.floorCleared = summary.floors > 0;
  return { progress, summary: summary.essence || summary.enemies ? summary : null };
}
