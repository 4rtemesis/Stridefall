import { stillnessDelay } from './runes.ts';
import { combatBalance, exactEchoes, type Echoes } from './balance.ts';
import { catalogItem, gearBalance, emptyFragments, fragmentRarities, type Fragments, equippedBonuses, setBalance } from './equipment.ts';
import { familiars, type FamiliarHits } from './familiars.ts';
import {
  settleEnergy, addPoison, poisonChance, poisonRules, beginNextRun, perkRank, familiarHitDamage, familiarUnit, currentEncounter, abilities, activeSet, combatInterval, generatedResource, combatAutoRage, combatRageCapacity, criticalChance, critOdds, levelProgress,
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
  autoSalvaged: number;
  salvageScraps: number;
  salvageFragments: Fragments;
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

// Geometric waiting time lets a batch skip swings that did not apply poison.
function failuresBeforeProc(chance: number, random: () => number) {
  if (chance >= 1) return 0;
  if (chance <= 0) return Infinity;
  return Math.floor(Math.log1p(-random()) / Math.log1p(-chance));
}

// For uninterrupted guaranteed poison, per-tick damage is an arithmetic sequence
// within each clock phase. A whole absence can be summed without replaying its ticks.
function steadyPoison(p: Progress, now: number, nextAuto: number, interval: number, chance: number) {
  const poison = p.poison;
  if (!poison || !Number.isInteger(chance) || chance < 1 || interval >= poisonRules.duration ||
      !Number.isInteger(interval) || nextAuto >= poison.until) return;
  const { rings, effects } = equippedBonuses(p.gear);
  if (p.sunder || effects.titan || effects.stillness || rings.has('dawn') || rings.has('hunter') || rings.has('hemorrhage')) return;
  let a = interval, b = poisonRules.interval;
  while (b) [a,b] = [b,a % b];
  const period = interval / a;
  if (period > 400) return;
  const increment = addPoison({...p,poison:undefined},chance,now).poison!.base;
  const count = (until: number) => Math.max(0, Math.floor((until-poison.nextTick)/poisonRules.interval)+1);
  const {nextTick,base,remainder:carry=0} = poison;
  const prefix = [0n];
  const divisor = BigInt(poisonRules.duration / poisonRules.interval);
  const stride = increment * BigInt(period*poisonRules.interval/interval);
  function units(until: number) {
    const n = count(until);
    for (let i = prefix.length-1; i < Math.min(n,period); i++) {
      const time = nextTick + i*poisonRules.interval;
      const priorAutos = Math.max(0,Math.ceil((time-nextAuto)/interval));
      prefix.push(prefix[i] + base + increment*BigInt(priorAutos));
    }
    const cycles = BigInt(Math.floor(n/period)), remainder = n%period;
    return BigInt(carry) + cycles*(prefix[period] ?? 0n) + BigInt(period)*cycles*(cycles-1n)/2n*stride +
      prefix[remainder] + BigInt(remainder)*cycles*stride;
  }
  return {count,damage:(until:number)=>units(until)/divisor,remainder:(until:number)=>Number(units(until)%divisor)};
}

export function simulateOffline(
  initial: Progress, start: number, end: number, random = Math.random,
  onDefeat?: (kind: 'ordinary' | 'guardian' | 'boss', time: number, state: Progress) => void,
  onFamiliarDamage?: (damage: number) => void,
) {
  let progress = end>start && initial.rageSurge ? {...initial,rageSurge:null} : initial;
  if (!progress.hp && end > start) progress = beginNextRun(progress);
  const elapsed = Math.max(0, end - start);
  const summary: OfflineSummary = { elapsed, fighting: 0, essence: 0n, xp: 0, enemies: 0, levels: 0, floors: 0, floorCleared: false, scraps: 0, fragments: emptyFragments(), equipment: 0, duplicates: 0, autoSalvaged: 0, salvageScraps: 0, salvageFragments: emptyFragments(), prestige: 0 };
  const rings = equippedBonuses(initial.gear).rings;
  const interval = combatInterval(initial, end);
  // Integrate fractional attack progress across independent temporary Haste expirations.
  const boundaries = [...new Set([initial.sliceUntil,initial.wisps.attributes,initial.expeditionBuffs?.enlightenment]
    .filter((x): x is number => !!x && x > start && x <= end))].sort((a,b)=>a-b);
  let last = 0, elapsedActive = 0;
  const segments = [...boundaries,Infinity].map(until=>{
    const speed = interval / combatInterval(initial, start+last);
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
  const jobs=initial.expeditions?.jobs??[];
  const returnBoundaries=jobs.flatMap(j=>[j.start,j.end]);
  const attackers = familiars.flatMap(familiar => {
    const level = initial.familiars[familiar.id]?.level;
    if (!level) return [];
    const period=familiar.interval*1000/level;
    const absences=jobs.filter(j=>j.team.includes(familiar.id)&&j.end>start&&j.start<end)
      .sort((a,b)=>a.start-b.start);
    const windows:{from:number;to:number}[]=[];
    let from=0;
    for(const j of absences){
      const until=Math.min(elapsed,Math.max(0,j.start-start));
      if(until>from) windows.push({from,to:until});
      from=Math.max(from,j.end-start);
    }
    if(from<=elapsed) windows.push({from,to:elapsed});
    const countAt=(t:number)=>windows.reduce((sum,w)=>sum+Math.max(0,Math.floor((Math.min(t,w.to)-w.from)/period)),0);
    const next=(hits:number)=>{
      let index=hits+1;
      for(const w of windows){
        const count=Math.floor((w.to-w.from)/period);
        if(index<=count) return w.from+index*period;
        index-=count;
      }
      return Infinity;
    };
    return [{familiar,period,hits:0,countAt,next}];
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
        summary.equipment += Number(Boolean(loot.id || loot.salvaged));
        if (loot.salvaged) {
          summary.autoSalvaged++;
          summary.salvageScraps += loot.salvageScraps ?? 0;
          const rarity = catalogItem(loot.salvaged)?.rarity;
          if (rarity && rarity !== 'common') summary.salvageFragments[rarity] += gearBalance.salvageFragments;
        }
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
    const poisonEvent = progress.poison ? Math.max(0, Math.min(progress.poison.nextTick, progress.poison.until) - start) : Infinity;
    const bleedEvent = Math.max(0,Math.min(...progress.bleeds.map(b=>Math.min(b.nextTick,b.until ?? Infinity)))-start);
    const curseEvent = Math.max(0,Math.min(...(progress.curses ?? []).map(c=>c.nextTick))-start);
    const spellEvent = Math.max(0,Math.min(...(progress.spellTicks ?? []).map(t=>t.at)) - start);
    const manaEvent = progress.classId === 'wizard' ? Math.max(0,(progress.manaTickAt ?? start+2000)-start) : Infinity;
    const time = Math.min(nextAuto, poisonEvent, bleedEvent, curseEvent, manaEvent, spellEvent,
      ...attackers.map(attacker => attacker.next(attacker.hits)));
    if (time > elapsed) {
      summary.fighting = elapsed;
      break;
    }

    // Jump across static stretches using the maximum possible damage to ensure
    // that a batch can never kill or cross an encounter boundary.
    const now = start + time;
    if (time === bleedEvent) { apply('bleed',now); continue; }
    if (time === curseEvent) { apply('curse',now); continue; }
    if (time === manaEvent) { apply('manaTick',now); continue; }
    if (time === spellEvent) { apply('spellTick',now); continue; }
    if (time === poisonEvent) {
      apply('poison', now);
      summary.fighting = time;
      continue;
    }
    const capacity = combatRageCapacity(progress, now);
    if (progress.rage > capacity) progress = { ...progress, rage: capacity };
    const chance = poisonChance(progress);
    const steady = steadyPoison(progress, now, start+nextAuto, combatInterval(progress,now), chance);
    let staticUntil = Math.min(bleedEvent,curseEvent,spellEvent,steady ? Infinity : poisonEvent);
    for (const expires of [progress.sliceUntil ?? 0,progress.calmUntil ?? 0, progress.freeze?.until ?? 0, progress.attunement?.until ?? 0, progress.enrageUntil, progress.keenEdgeUntil, progress.sunder?.until ?? 0, progress.wisps.attributes ?? 0, ...Object.values(progress.expeditionBuffs ?? {}),...returnBoundaries]) {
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
    const wizard = progress.classId === 'wizard';
    const countAt = (until:number, period:number) => Math.floor(activeTime(until)/period);
    if (wizard && progress.rage < capacity) staticUntil=Math.min(staticUntil,manaEvent);
    if (stableSet && staticUntil - time > 1) {
      const halfRemainder = BigInt(progress.affinityRemainder ?? 0);
      function autoUnits(roll:number) {
        const hit = resolveAttack(progress,'auto',0,now,()=>roll);
        if (!hit) return 0n;
        return 2n * hit.damage + BigInt(hit.progress.affinityRemainder ?? 0) - halfRemainder;
      }
      const normalUnits = autoUnits(1), criticalUnits = autoUnits(0);
      const firstProc = chance ? failuresBeforeProc(Math.min(1,chance),random) : Infinity;
      if (!progress.poison && Number.isFinite(firstProc)) {
        const firstTime = eventTime((autoHits + firstProc + 1) * interval);
        staticUntil = Math.min(staticUntil, firstTime + poisonRules.interval);
      }
      const familiarDamage = attackers.map(({ familiar }) => familiarHitDamage(progress, familiar, now));

      const maxDamage = (until: number) => {
        const taps = countAt(until, interval) - autoHits;
        return (steady?.damage(start+until) ?? 0n) + (criticalUnits * BigInt(taps) + halfRemainder) / 2n + attackers.reduce((total, attacker, index) =>
          total + familiarDamage[index] * BigInt(attacker.countAt(until) - attacker.hits), BigInt(progress.familiarRemainder??0)) / familiarUnit;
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
      if (low >= time && (countAt(low, interval) > autoHits || attackers.some(a => a.countAt(low) > a.hits))) {
        const taps = countAt(low, interval) - autoHits;
        const { any, supercrit } = critOdds(criticalChance(progress, now));
        // The low and high damage probes bracket either normal/crit or crit/supercrit.
        const highHits = criticalHits(taps, supercrit || any, random);
        const crits = any === 1 ? taps : highHits;
        const autoHalf = normalUnits * BigInt(taps - highHits) + criticalUnits * BigInt(highHits) + halfRemainder;
        let damage = autoHalf / 2n;
        if (firstProc < taps) {
          const guaranteed = Math.floor(chance);
          const partial = chance - guaranteed;
          const firstTime = start + eventTime((autoHits + firstProc + 1) * interval);
          let last = taps - 1;
          let stacks = guaranteed * taps;
          if (guaranteed) {
            stacks += criticalHits(taps, partial, random);
          } else {
            // Condition on the known first success, then sample the last and the interior separately.
            last = Math.max(firstProc, last - failuresBeforeProc(partial, random));
            stacks = last === firstProc ? 1 : 2 + criticalHits(last - firstProc - 1, partial, random);
          }
          progress = addPoison(progress, stacks, firstTime, start + eventTime((autoHits + last + 1) * interval));
        }
        if (steady && progress.poison) {
          const ticks = steady.count(start+low);
          progress = {...progress,poison:{...progress.poison,remainder:steady.remainder(start+low),nextTick:progress.poison.nextTick+ticks*poisonRules.interval}};
        }
        autoHits += taps;
        let petUnits=BigInt(progress.familiarRemainder??0);
        attackers.forEach((attacker, index) => {
          const hits = attacker.countAt(low) - attacker.hits;
          petUnits += BigInt(hits) * familiarDamage[index];
          attacker.hits += hits;
        });
        damage += petUnits/familiarUnit + (steady?.damage(start+low) ?? 0n);
        let nextMana = progress.manaTickAt;
        let resource: number;
        if (wizard && manaEvent <= low) {
          const finalTick = manaEvent + Math.floor((low-manaEvent)/2000)*2000;
          nextMana = start+finalTick+2000;
          resource = capacity;
        } else if (wizard) resource = progress.rage;
        else if (progress.classId==="rogue") resource=progress.rage;
        else resource = Math.min(capacity, progress.rage + generatedResource(taps * combatAutoRage(progress,now) +
          (Number(perkRank(progress,'critical',now)>=50)+Number(rings.has('well')))*crits*3,progress));
        const batch = offlineStrike({
          ...progress, ...(autoHalf % 2n || halfRemainder ? {affinityRemainder:Number(autoHalf % 2n)} : {}), ...(petUnits || progress.familiarRemainder ? {familiarRemainder:Number(petUnits%familiarUnit)} : {}),
          ...(wizard && {manaTickAt:nextMana}), rage:resource,
          exploitReady: progress.exploitReady || (progress.classId!=='rogue' && !wizard && crits > 0 && levelProgress(progress.xp).level >= abilities.exploit.level),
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
      if (time === attacker.next(attacker.hits)) {
        attacker.hits++;
        hits[attacker.familiar.id] = 1;
      }
    }
    if (Object.keys(hits).length) apply({ familiarHits: hits }, now);
    summary.fighting = time;
  }

  progress=settleEnergy(progress,end);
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
