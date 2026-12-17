import { advanceFamiliarAttacks } from '../src/dungeon/familiars.ts';
import {
  currentEncounter,
  abilityReady,
  strike,
  familiarCombatStats,
  resolveAttack,
  combatInterval,
  criticalChance,
  criticalMultiplier,
} from '../src/dungeon/progression.ts';

// Compare the actual purchase with the same character just before buying it.
// Hold the target, buffs and gear fixed. Exclude abilities and ultimate charges.
function baseline(p, now, taps) {
  const hit = (id) => Number(resolveAttack(p, id, 0, now, () => 1)?.damage ?? 0n);
  const crit = 1 + (criticalChance(p, now) / 100) * (criticalMultiplier(p, 0, now) - 1);
  return (
    (hit('normal') * taps + (hit('auto') * 1000) / combatInterval(p, now)) * crit +
    familiarCombatStats(p, now).total
  );
}

// Replay the current floor's full elite with the same loadout on both sides of a purchase.
// Use independent seeds so diagnostics never change a run's RNG or save.
function eliteTime(initial, start, taps, seed) {
  const elite = currentEncounter(initial).floor.encounters.at(-1);
  let p = { ...initial, encounterId: elite.id, hp: elite.hp, sunder: null, bleeds: [] };
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  let defeated = false;
  const remainder = {};
  let auto = start + combatInterval(p, start),
    tap = start + 1000 / taps;
  for (let now = start + 200; now <= start + 1800000; now += 200) {
    const hit = (action) => {
      if (defeated) return;
      const move = resolveAttack(p, action, 0, now, random);
      if (!move) return;
      const result = strike(move.progress, move.damage, false, now, random);
      defeated = Boolean(result.defeated);
      p = result.progress;
    };
    if (now >= auto) {
      hit('auto');
      auto += combatInterval(p, now);
    }
    while (now >= tap) {
      hit('normal');
      tap += 1000 / taps;
    }
    if (p.rageSurge?.nextTick <= now) hit('rageTick');
    if (p.bleeds.some((b) => b.nextTick <= now)) hit('bleed');
    const hits = advanceFamiliarAttacks(p.familiars, remainder, 200);
    if (Object.keys(hits).length) hit({ familiarHits: hits });
    const skill = p.abilitySlots.find((id) => id && abilityReady(p, id, now));
    if (skill) hit(skill);
    if (defeated) return (now - start) / 1000;
  }
  return Infinity;
}

export function familiarMetrics(initial, start, taps, replay = false) {
  const purchases = {};
  let familiarDamage = 0;
  const damage = (n) => {
    familiarDamage += Number(n);
  };
  const pct = (p) =>
    +((100 * familiarDamage) / Math.max(1, Number(p.lifetime.damage - initial.lifetime.damage))).toFixed(2);
  const events = {};
  function milestone(key, p, now) {
    events[key] ??= {
      minutes: (now - start) / 60000,
      dungeon: p.dungeonIndex + 1,
      floor: Number(p.floorId),
      share: pct(p),
    };
  }
  function purchase(id, before, after, now) {
    if (purchases[id] || before.familiars[id]?.level || !after.familiars[id]?.level) return;
    const base = baseline(before, now, taps);
    const level = after.familiars[id].level;
    const gain = familiarCombatStats(after, now).total - familiarCombatStats(before, now).total;
    const median = (p) => [11, 57, 103].map((seed) => eliteTime(p, now, taps, seed)).sort((a, b) => a - b)[1];
    purchases[id] = {
      minutes: (now - start) / 60000,
      dungeon: before.dungeonIndex + 1,
      floor: Number(before.floorId),
      level,
      ...(replay && { elite: [median(before), median(after)] }),
      ...(base && { boost: +((100 * gain) / base).toFixed(3) }),
      share: pct(before),
    };
  }
  return { damage, milestone, purchase, report: (p) => ({ events, purchases, share: pct(p) }) };
}
