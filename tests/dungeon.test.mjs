import {classAbilities} from '../src/dungeon/progression.ts';
import {roundEconomyPrice} from '../src/dungeon/balance.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combatBalance, encounterDefense, permanentPower, prestigeThreshold, roundShopCost, roundRatio, ultimateWallet } from '../src/dungeon/balance.ts';
import { advanceFamiliarAttacks, purchasedBladeRank, familiarOffer, familiarStats, familiars } from '../src/dungeon/familiars.ts';
import { formatFamiliarCost, formatShopCost, formatValue } from '../src/dungeon/format.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { difficultyFactor, buildCampaign, dungeons } from '../src/dungeon/definition.ts';
import {
  familiarCombatStats, echoesFor, abilities, allocatePoint, ascend, assignAbilitySlot, attackDamage, attacksPerSecond, autoAttackInterval, autoAttackRage, attributeCap, autoCastSlots, beginNextRun, buyUpgrade,
  configureAutoCast, criticalChance, currentEncounter, effectiveAttributes, masteryMultiplier, damageAgainstEnemy, levelProgress, migrateCampaign, nextAutoCast, pendingPoints, prestigeReward, rageCapacity, resolveAttack,
  serializeCampaign, startCampaign, strike, ultimateDamage, upgradeCost,
} from '../src/dungeon/progression.ts';

function atLevel(level, equipped) {
  const gained = level - 1;
  const progress = migrateCampaign({
    ...startCampaign(),
    balanceVersion: 10,
    xp: Math.max(0, gained * (35 + 5 * gained) / 2 - 10),
    abilitySlots: undefined,
  });
  return equipped && !progress.abilitySlots.includes(equipped) ? assignAbilitySlot(progress, 4, equipped) : progress;
}

test('thirty dungeons use ten floors with ten waves each and carry character progression forward', () => {
  let progress = startCampaign();
  assert.equal(dungeons.length, 30);
  for (const [index, dungeon] of dungeons.entries()) {
    assert.equal(currentEncounter(progress).dungeon, dungeon);
    assert.equal(dungeon.floors.length, 10);
    if (index > 0) {
      const previousRegular = dungeons[index - 1].floors.at(-1).encounters.at(-2);
      assert.equal(dungeon.floors[0].encounters[0].previousHp, previousRegular.previousHp / difficultyFactor(index - 1, 'ordinary') * 2n * difficultyFactor(index, 'ordinary'));
    }
    const startXp = progress.xp;
    const startGold = progress.essence;
    const enemies = dungeon.floors.flatMap(floor => floor.encounters);
    for (const [floorIndex, floor] of dungeon.floors.entries()) {
      assert.equal(floor.encounters.length, 10);
      const guardian = floor.encounters[9];
      assert.ok(guardian.xp > floor.encounters[8].xp);
      if (floorIndex === dungeon.floors.length - 1) {
        assert.equal(guardian.kind, 'boss');
        assert.ok(guardian.xp > dungeon.floors[floorIndex - 1].encounters[9].xp);
        if (index < 10) assert.equal(guardian.previousHp, floor.encounters[8].previousHp / difficultyFactor(index, 'ordinary') * 100n * difficultyFactor(index, 'boss'));
      } else {
        assert.equal(guardian.kind, 'guardian');
        assert.ok(guardian.hp > floor.encounters[8].hp);
        if (index < 10) assert.equal(guardian.previousHp, floor.encounters[8].previousHp / difficultyFactor(index, 'ordinary') * 20n * difficultyFactor(index, 'guardian'));
        const nextHp = dungeon.floors[floorIndex + 1].encounters[0].hp;
        assert.ok(nextHp < guardian.hp);
        assert.equal(nextHp, 2n * floor.encounters[0].hp);
        if (index > 0 && index < 10) assert.ok(Math.abs(Number(dungeon.floors[floorIndex + 1].encounters[0].previousHp) - Number(floor.encounters[8].previousHp) * 1.15) <= 1.1 * Number(difficultyFactor(index, 'ordinary')));
      }
      assert.ok((guardian.hp - floor.encounters[0].hp * (floorIndex === 9 ? 40n : 20n)) ** 2n <= 400n);
      const regular = floor.encounters.slice(0, 9);
      assert.ok(regular.slice(1).every((enemy, wave) => enemy.hp >= regular[wave].hp));
      for (const enemy of floor.encounters) {
        const result = strike(progress, progress.hp);
        assert.equal(result.defeated, enemy);
        assert.equal(result.progress.xp, progress.xp + enemy.xp);
        assert.equal(result.progress.essence, progress.essence + enemy.hp);
        progress = result.progress;
      }
    }
    assert.equal(progress.hp, 0n);
    assert.equal(progress.xp - startXp, enemies.reduce((sum, enemy) => sum + enemy.baselineXp, 0));
    assert.equal(progress.pendingPrestige, echoesFor(progress.runEssence));
    assert.equal(progress.essence - startGold, enemies.reduce((sum, enemy) => sum + enemy.hp, 0n));
    if (index === 0) assert.equal(enemies.at(-1).xp, 200);
    assert.equal(progress.dungeonsCleared, index + 1);
    assert.equal(strike(progress, 1n).progress, progress);
    const next = beginNextRun(progress);
    assert.equal(next.dungeonIndex, index + 1);
    assert.equal(next.xp, progress.xp);
    assert.equal(next.essence, progress.essence);
    progress = next;
  }
});

test('Forest Path preserves regular HP and scales guardian and boss HP separately', () => {
  assert.deepEqual(dungeons[0].floors.map(floor => floor.encounters.map(enemy => Number(enemy.previousHp))), [
    [10, 11, 12, 13, 14, 15, 16, 17, 18, 360],
    [21, 22, 23, 24, 25, 26, 27, 28, 29, 580],
    [33, 35, 36, 38, 39, 41, 42, 44, 45, 900],
    [52, 54, 57, 59, 61, 63, 66, 68, 70, 1400],
    [81, 85, 88, 92, 96, 99, 103, 106, 110, 2200],
    [127, 133, 139, 145, 151, 157, 163, 169, 175, 3500],
    [201, 210, 218, 227, 236, 244, 253, 261, 270, 5400],
    [311, 325, 338, 352, 366, 379, 393, 406, 420, 8400],
    [483, 504, 525, 546, 567, 587, 608, 629, 650, 13000],
    [748, 780, 811, 843, 874, 906, 937, 969, 1000, 100000],
  ]);
});

test('the eighth kill unlocks attributes and the Rat competes with the first infusion', () => {
  let progress = startCampaign();
  for (let kill = 1; kill <= 8; kill++) {
    const { enemy } = currentEncounter(progress);
    assert.equal(enemy.xp, kill <= 5 ? 1 : 2);
    assert.equal(buyUpgrade(progress, 'weapon'), progress);
    progress = strike(progress, progress.hp).progress;
    assert.equal(levelProgress(progress.xp).level, kill < 8 ? 1 : 2);
  }
  assert.ok(resolveAttack(progress, 'normal', 0));
  assert.equal(buyUpgrade(progress, 'weapon'), progress);
  assert.equal(buyUpgrade(progress, { familiar: 'rat', quantity: 1 }), progress);
  progress = buyUpgrade({ ...progress, essence: 200n }, { familiar: 'rat', quantity: 1 });
  assert.equal(progress.essence, 0n);
  assert.equal(progress.familiars.rat.level, 1);
  assert.equal(currentEncounter(progress).enemy.kind, 'ordinary');

});

test('all eight familiars unlock, scale attack speed additively and deal independent hits', () => {
  let progress = { ...startCampaign(), dungeonIndex: 9, essence: 10n ** 26n };
  for (const familiar of familiars) {
    const action = { familiarHits: { [familiar.id]: 1 } };
    assert.equal(resolveAttack(progress, action, 0), null);
    const unlocked = buyUpgrade(progress, { familiar: familiar.id, quantity: 1 });
    assert.equal(progress.essence - unlocked.essence, familiar.unlockCost);
    const state = unlocked.familiars[familiar.id];
    assert.equal(state.level, 1);
    assert.equal(familiarStats(familiar, state).dps, familiar.baseDps);
    assert.equal(resolveAttack(unlocked, action, 0).damage, BigInt(familiar.baseDamage));
    progress = buyUpgrade(unlocked, { familiar: familiar.id, quantity: 1 });
    assert.equal(familiarStats(familiar, progress.familiars[familiar.id]).speed, 2 / familiar.interval);
    assert.equal(resolveAttack(progress, action, 0).damage, BigInt(familiar.baseDamage));
  }
  const hits = advanceFamiliarAttacks(progress.familiars, {}, 10_000);
  assert.equal(Object.keys(hits).length, 8);
  assert.equal(resolveAttack(progress, { familiarHits: hits }, 0).progress.rage, 0);
  assert.equal(resolveAttack(progress, { companion: 'flyingSword' }, 0), null);
});

test('bulk prices, milestone purchases and max level are enforced with exact essence', () => {
  const rat = familiars[0];
  const start = { ...startCampaign(), essence: 10n ** 190n };
  const offer = familiarOffer(rat, 0, 100, start.essence);
  assert.equal(offer.cost, roundShopCost(rat.totals[100]));
  assert.equal(familiarOffer(rat, 0, 'max', offer.cost).count, 100);
  assert.equal(familiarOffer(rat, 0, 'max', offer.cost - 1n).count, 99);
  assert.equal(familiarOffer(rat, 0, 10, start.essence).count, 10);
  for (const [level, quantity, target] of [[35, 100, 100], [100, 100, 200], [35, 10, 40], [999, 100, 1000]]) {
    const offer = familiarOffer(rat, level, quantity, start.essence);
    assert.equal(offer.count, target - level);
    assert.equal(offer.cost, roundShopCost(rat.totals[target] - rat.totals[level]));
    const state = { ...start, essence: offer.cost, familiars: { rat: { level, enhancements: [] } } };
    const next = buyUpgrade(state, { familiar: 'rat', quantity });
    assert.equal(next.familiars.rat.level, target);
    assert.equal(next.essence, 0n);
  }
  assert.equal(buyUpgrade(start, { familiar: 'rat', enhancement: 10 }), start);
  let progress = buyUpgrade(start, { familiar: 'rat', quantity: 'max' });
  assert.equal(progress.familiars.rat.level, 1000);
  assert.equal(buyUpgrade(progress, { familiar: 'rat', quantity: 100 }), progress);
  assert.deepEqual(rat.enhancements.map(item => item.level), [5,10,...Array.from({length:40},(_,i)=>25*(i+1))]);
  for (const { level, cost, multiplier } of rat.enhancements) {
    const purchase = { familiar: 'rat', enhancement: level };
    const oldDamage = familiarStats(rat, progress.familiars.rat).damage;
    const next = buyUpgrade(progress, purchase);
    assert.equal(progress.essence - next.essence, cost);
    const expected = multiplier * oldDamage;
    assert.ok(Math.abs(familiarStats(rat, next.familiars.rat).damage / expected - 1) < 1e-12);
    assert.equal(buyUpgrade(next, purchase), next);
    progress = next;
  }
  assert.equal(familiarStats(rat, progress.familiars.rat).multiplier, Number(2n ** 3n * 3n ** 2n * 4n ** 37n));
});

test('level-1000 attack batches retain independent fractional progress with uneven ticks', () => {
  const progress = Object.fromEntries(familiars.map(familiar => [familiar.id, { level: 1000, enhancements: [] }]));
  const remainder = {};
  const counts = {};
  for (let tick = 0; tick < 120; tick++) {
    const hits = advanceFamiliarAttacks(progress, remainder, tick % 2 ? 101 : 99);
    for (const [id, count] of Object.entries(hits)) counts[id] = (counts[id] ?? 0) + count;
  }
  for (const familiar of familiars) {
    assert.equal(counts[familiar.id], Math.floor(12_000 / familiar.interval));
    assert.equal(remainder[familiar.id], 12_000_000 % (familiar.interval * 1000));
  }
});

test('exact health scaling and transitions work beyond dungeon 100', () => {
  const campaign = buildCampaign([
    ['forest-path', 'Forest Path', ['Rat'], 'Boss'],
    ...Array.from({ length: 104 }, (_, index) => [String(index), 'Dungeon', ['Enemy'], 'Boss']),
  ]);
  let previousHp;
  for (const [index, dungeon] of campaign.entries()) {
    const encounters = dungeon.floors.flatMap(floor => floor.encounters);
    if (previousHp !== undefined) assert.equal(encounters[0].previousHp, 2n * previousHp / difficultyFactor(index-1, 'ordinary') * difficultyFactor(index, 'ordinary'));
    assert.ok(encounters.at(-1).hp > 0n);
    previousHp = encounters.at(-2).previousHp;

  }
});

test('Forest Path damage pays for the Rat and two weapon tiers before the boss', () => {
  let progress = startCampaign();
  for (let kill = 1; kill <= 99; kill++) {
    progress = strike(progress, progress.hp).progress;
    const kind = !progress.familiars.rat ? { familiar: 'rat', quantity: 1 } : 'weapon';
    progress = buyUpgrade(progress, kind);
  }
  assert.equal(currentEncounter(progress).enemy.kind, 'boss');
  assert.equal(progress.familiars.rat.level, 1);
  assert.ok(progress.weaponUpgrades >= 2);
  assert.ok(levelProgress(progress.xp).level >= 5);
  assert.equal(attackDamage(progress), 2n ** BigInt(progress.weaponUpgrades));
  assert.equal(attackDamage({ ...progress, weaponUpgrades: 3, attributes: { ...progress.attributes, damage: 1 } }), 9n);
});

test('Haste follows the expected rate curve and caps at rank 50', () => {
  const start = startCampaign();
  for (const [rank, rate] of [[0, 0.5], [5, 0.75], [10, 1], [20, 1.5], [30, 2], [40, 2.5], [50, 3]]) {
    assert.equal(attacksPerSecond(rank), rate);
    assert.ok(Math.abs(autoAttackInterval(rank) - 1000 / rate) < 0.01);
  }
  const capped = { ...start, xp: 1e12, attributes: { damage: 50, critical: 50, haste: 50, autoRage: 50, familiarDamage: 50, abilityPower: 50 } };
  assert.equal(pendingPoints(capped), 0);
  assert.equal(allocatePoint(capped, 'haste'), capped);
  assert.equal(criticalChance(capped), 51);
  const onlyHasteCapped = { ...capped, attributes: { ...start.attributes, haste: 50 } };
  assert.equal(allocatePoint(onlyHasteCapped, 'haste'), onlyHasteCapped);
});

test('manual taps stay fixed while character autos generate upgradeable rage and familiars generate none', () => {
  const start = { ...atLevel(3), familiars: { rat: { level: 1, enhancements: [] } }, rage: 20, attributes: { ...startCampaign().attributes, autoRage: 2, haste: 20 } };
  assert.equal(resolveAttack(start, 'normal', 0, 0, () => 1).progress.rage, 21);
  assert.equal(resolveAttack(start, 'auto', 0, 0, () => 1).progress.rage, 20 + autoAttackRage(2));
  assert.equal(resolveAttack(start, { familiarHits: { rat: 1 } }, 0).progress.rage, 20);
  assert.equal(resolveAttack({ ...start, rage: 99 }, 'auto', 0).progress.rage, 100);
  assert.equal(resolveAttack(start, 'normal', 0, 0, () => 1).damage, 1n);
});

test('abilities unlock in order and enforce crit, rage, and cooldown gates', () => {
  assert.deepEqual(Object.entries(abilities).filter(([id])=>classAbilities('warrior').includes(id)).map(([id, ability]) => [id, ability.level]), [
    ['crush', 1], ['exploit', 3], ['rupture', 8], ['rageSurge', 12], ['enrage', 16], ['execute', 25], ['keenEdge', 35], ['sunder', 45], ['bloodFrenzy',55],
  ]);
  for (const [key, ability] of Object.entries(abilities)) {
    if (ability.level > 1) assert.equal(resolveAttack({ ...atLevel(ability.level - 1), rage: 100, exploitReady: true }, key, 0), null);
  }
  const initial = { ...atLevel(6), rage: 9 };
  assert.equal(resolveAttack(initial, 'exploit', 0), null);
  assert.equal(resolveAttack(initial, 'normal', 0, 0, () => 0.01).critical, false);
  const crit = resolveAttack(initial, 'auto', 0, 0, () => 0.009);
  assert.equal(crit.critical, true);
  assert.equal(crit.damage, 10n);
  const exploit = resolveAttack(crit.progress, 'exploit', 0, 0, () => 1);
  assert.equal(exploit.damage, 8n);
  assert.equal(exploit.progress.rage, 0);
  assert.equal(exploit.progress.exploitReady, false);

  const crush = { ...atLevel(6), rage: 40, cooldowns: { crush: 5000 } };
  const first = resolveAttack(crush, 'crush', 0, 1000, () => 1);
  assert.equal(first.damage, 10n);
  assert.equal(first.progress.rage, 20);
  const second = resolveAttack(first.progress, 'crush', 0, 1800, () => 1);
  assert.equal(second.progress.rage, 0);
  assert.equal(resolveAttack(second.progress, 'crush', 0, 1000), null);
});

test('Auto-Cast unlocks at level twenty every run and assignments reset upon rebirth', () => {
  assert.equal(autoCastSlots(19),0);
  for (let level = 20; level <= 100; level++) assert.equal(autoCastSlots(level), Math.min(5, Math.floor(level / 10 - 1)));
  const below = atLevel(19);
  assert.equal(configureAutoCast(below,0,'available'),below);
  const enabled = configureAutoCast({...atLevel(20),prestigeUnlocked:true,runEssence:1000000000n,tutorials:['autoCast']},1,'available');
  const fresh = ascend(enabled);
  assert.equal(levelProgress(fresh.xp).level,1);
  assert.deepEqual(fresh.autoCastBySlot,{});
  assert.deepEqual(fresh.tutorials,['autoCast']);
  assert.equal(nextAutoCast({...fresh,rage:100},0),undefined);
  assert.equal(nextAutoCast({...fresh,xp:enabled.xp,rage:100},0),undefined);
  assert.equal(nextAutoCast({...enabled,rage:100,offlineSince:0},1),undefined);
});

test('Auto-Cast uses slot priority and skips abilities that fail cooldown, rage, or crit gates', () => {
  const start = { ...atLevel(40), rage: 60, dungeonsCleared: 3, autoCastBySlot: { 0: 'available', 1: 'available', 4: 'available' } };
  assert.equal(nextAutoCast(start, 0), 'crush');
  const swapped = assignAbilitySlot(start, 0, 'enrage');
  assert.deepEqual(swapped.abilitySlots, ['enrage', 'exploit', 'rupture', 'rageSurge', 'crush']);
  assert.equal(nextAutoCast(swapped, 0), 'enrage');
  const enraged = resolveAttack(start, 'enrage', 0, 0).progress;
  assert.equal(nextAutoCast(enraged, 0), undefined);
  assert.equal(nextAutoCast({ ...enraged, rage: 20 }, 800), 'crush');
  assert.equal(nextAutoCast({ ...enraged, exploitReady: true, rage: 10 }, 800), 'exploit');
});

test('full-rage Auto-Cast waits for the cap and switching modes keeps the same slot', () => {
  const progress = { ...atLevel(20), rage: 99, dungeonsCleared: 1 };
  const legacy = migrateCampaign({ ...progress, autoCast: ['enrage'] });
  assert.deepEqual(legacy.autoCastBySlot, { 4: 'available' });
  assert.equal(nextAutoCast(legacy, 0), 'enrage');

  const fullRage = configureAutoCast(legacy, 4, 'fullRage');
  assert.deepEqual(fullRage.autoCastBySlot, { 4: 'fullRage' });
  assert.equal(nextAutoCast(fullRage, 0), undefined);
  assert.equal(nextAutoCast({ ...fullRage, rage: 100 }, 0), 'enrage');
  assert.equal(nextAutoCast({ ...fullRage, rage: 100, cooldowns: { enrage: 1 } }, 0), undefined);
  assert.ok(resolveAttack(fullRage, 'enrage', 0, 0));
  assert.deepEqual(configureAutoCast(fullRage, 1, 'available').autoCastBySlot, {4:'fullRage'});
});

test('Enrage spends 50 rage, doubles character damage for ten seconds, and recharges after 120 seconds', () => {
  const initial = { ...atLevel(16), rage: 100, familiars: { rat: { level: 1, enhancements: [] } }, weaponUpgrades: 2 };
  assert.equal(resolveAttack({ ...initial, rage: 49 }, 'enrage', 0, 1000), null);
  const move = resolveAttack(initial, 'enrage', 0, 1000);
  assert.equal(move.damage, 0n);
  assert.equal(move.progress.rage, 50);
  assert.equal(attackDamage(move.progress, 10_999), 8n);
  assert.equal(attackDamage(move.progress, 11_000), 4n);
  assert.equal(resolveAttack(move.progress, 'auto', 0, 1001, () => 1).damage, 8n);
  assert.equal(resolveAttack(move.progress, { familiarHits: { rat: 1 } }, 0, 1001).damage, 2n);
  assert.equal(move.progress.cooldowns.enrage, 121_000);
  assert.equal(resolveAttack(move.progress, 'enrage', 0, 30_999), null);
  assert.equal(resolveAttack({ ...move.progress, cooldowns: {} }, 'enrage', 0, 10_999), null);
  const recast = resolveAttack(move.progress, 'enrage', 0, 121_000).progress;
  assert.equal(recast.enrageUntil, 131_000);
  assert.equal(recast.rage, 0);
});

test('Keen Edge adds 10 percentage points of crit to taps and initial ability hits for ten seconds', () => {
  const start = atLevel(35, 'keenEdge');
  const initial = { ...start, rage: 100, familiars: { rat: { level: 1, enhancements: [] } }, attributes: { ...start.attributes, critical: 8 } };
  assert.equal(resolveAttack({ ...initial, rage: 29 }, 'keenEdge', 0, 1000), null);
  const cast = resolveAttack(initial, 'keenEdge', 0, 1000, () => 0);
  assert.equal(cast.damage, 0n);
  assert.equal(cast.progress.rage, 70);
  assert.equal(cast.progress.cooldowns.keenEdge, 31_000);
  assert.equal(criticalChance(cast.progress, 10_999), 19);
  assert.equal(criticalChance(cast.progress, 11_000), 9);
  assert.equal(resolveAttack(cast.progress, 'normal', 0, 2000, () => 0.18).critical, true);
  assert.equal(resolveAttack(cast.progress, 'crush', 0, 2000, () => 0.18).critical, true);
  assert.equal(resolveAttack(cast.progress, { familiarHits: { rat: 1 } }, 0, 2000, () => 0).critical, false);
  assert.equal(resolveAttack(cast.progress, 'keenEdge', 0, 30_999), null);
  assert.ok(resolveAttack(cast.progress, 'keenEdge', 0, 31_000));
});

test('direct rage abilities use tap crit chance while bleeds and familiars never crit', () => {
  const base = atLevel(25, 'execute');
  const withEnrage = assignAbilitySlot(base, 3, 'enrage');
  const progress = { ...withEnrage, hp: 1n, rage: 100, exploitReady: true, familiars: { rat: { level: 1, enhancements: [] } }, attributes: { ...base.attributes, critical: 3 } };
  for (const [action, damage] of [['normal', 1], ['exploit', 8], ['crush', 10], ['rupture', 4], ['execute', 100]]) {
    const hit = resolveAttack(progress, action, 0, 0, () => 0.039);
    assert.equal(hit.critical, true);
    assert.equal(hit.damage, BigInt(damage * 10));
    assert.equal(resolveAttack(progress, action, 0, 0, () => 0.04).critical, false);
  }
  const unprimed = { ...progress, exploitReady: false };
  const rupture = resolveAttack(unprimed, 'rupture', 0, 0, () => 0);
  assert.equal(rupture.progress.exploitReady, true);
  const tick = resolveAttack(rupture.progress, 'bleed', 0, 2000, () => 0);
  assert.equal(tick.damage, 2n);
  assert.equal(tick.critical, false);
  assert.equal(resolveAttack(unprimed, { familiarHits: { rat: 1 } }, 0, 0, () => 0).critical, false);
  assert.equal(resolveAttack(unprimed, 'enrage', 0, 0, () => 0).critical, false);
});

test('rupture deals six timed ticks and vanishes when the enemy dies', () => {
  const rupture = resolveAttack({ ...atLevel(10), rage: 30 }, 'rupture', 0, 0, () => 1);
  assert.equal(rupture.damage, 4n);
  assert.equal(rupture.progress.rage, 0);
  assert.equal(resolveAttack(rupture.progress, 'bleed', 0, 1999), null);
  let progress = rupture.progress;
  for (let tick = 1; tick <= 6; tick++) {
    const move = resolveAttack(progress, 'bleed', 0, tick * 2000);
    assert.equal(move.damage, 2n);
    progress = move.progress;
  }
  assert.deepEqual(progress.bleeds, []);
  assert.deepEqual(strike(rupture.progress, 10n).progress.bleeds, []);
});

test('Rupture stacks overlap, survive a save, and finish on their individual schedules', () => {
  const start = { ...atLevel(10), rage: 80 };
  const first = resolveAttack(start, 'rupture', 0, 0).progress;
  assert.ok(resolveAttack(first, 'rupture', 0, 1999));
  let progress = first;
  let total = 0n;
  for (let time = 2000; time <= 14000; time += 2000) {
    const tick = resolveAttack(progress, 'bleed', 0, time);
    assert.equal(tick.damage, time > 2000 && time <= 12000 ? 4n : 2n);
    total += tick.damage;
    progress = tick.progress;
    if (time === 2000) {
      const second = resolveAttack(progress, 'rupture', 0, time).progress;
      progress = migrateCampaign(JSON.parse(serializeCampaign(second)));
      assert.deepEqual(strike(progress, progress.hp).progress.bleeds, []);
    }
    if (time === 12000) assert.equal(progress.bleeds.length, 1);
  }
  assert.equal(total, 24n);
  assert.deepEqual(progress.bleeds, []);

  const { bleeds, ...legacy } = first;
  assert.deepEqual(migrateCampaign({ ...legacy, bleed: bleeds[0] }).bleeds, bleeds);
});

test('Rage Surge costs no rage, grants exactly five timed ticks, and respects the cap and cooldown', () => {
  const initial = atLevel(12);
  const cast = resolveAttack(initial, 'rageSurge', 0, 0);
  assert.equal(cast.progress.rage, 0);
  assert.equal(cast.progress.cooldowns.rageSurge, 60_000);
  assert.equal(resolveAttack(cast.progress, 'rageTick', 0, 999), null);
  let progress = migrateCampaign(JSON.parse(serializeCampaign(cast.progress)));
  for (let tick = 1; tick <= 5; tick++) {
    progress = resolveAttack(progress, 'rageTick', 0, tick * 1000).progress;
    assert.equal(progress.rage, tick * 10);
  }
  assert.equal(progress.rageSurge, null);
  assert.equal(resolveAttack(progress, 'rageTick', 0, 6000), null);
  assert.equal(resolveAttack(progress, 'rageSurge', 0, 59_999), null);
  assert.ok(resolveAttack(progress, 'rageSurge', 0, 60_000));
  assert.equal(resolveAttack({ ...cast.progress, rage: 95 }, 'rageTick', 0, 1000).progress.rage, 100);
  assert.equal(resolveAttack(cast.progress, 'rageTick', 0, 200_000).progress.rage, 10);
});

test('Sunder stacks additively, caps at five, refreshes expiry, and clears when the enemy dies', () => {
  const start = { ...atLevel(50, 'sunder'), rage: 60 };
  assert.equal(resolveAttack({ ...start, rage: 39 }, 'sunder', 0, 0), null);
  let progress = start;
  for (let cast = 0; cast < 6; cast++) {
    const now = cast * 10_000;
    const move = resolveAttack({ ...progress, rage: 40 }, 'sunder', 0, now);
    progress = move.progress;
    assert.equal(move.damage, 0n);
    assert.equal(progress.rage, 0);
    const stacks = Math.min(5, cast + 1);
    assert.deepEqual(progress.sunder, { stacks, until: now + 15_000 });
    assert.equal(damageAgainstEnemy(progress, 50n, now), BigInt(50 + 5 * stacks));
    assert.equal(resolveAttack({ ...progress, rage: 60 }, 'sunder', 0, now + 9999), null);
  }
  assert.equal(damageAgainstEnemy(progress, 50n, 64_999), 75n);
  assert.equal(damageAgainstEnemy(progress, 50n, 65_000), 50n);
  assert.deepEqual(resolveAttack({ ...progress, rage: 60 }, 'sunder', 0, 65_000).progress.sunder, { stacks: 1, until: 80_000 });
  assert.equal(strike(progress, progress.hp).progress.sunder, null);
});

test('Auto-Cast stays on a slot through swaps and replacements, then clears when emptied', () => {
  const start = { ...atLevel(50), dungeonsCleared: 8, prestigeUnlocked: true, pendingPrestige: 1 };
  assert.equal(start.abilitySlots.length, 5);
  assert.equal(assignAbilitySlot(start, 5, 'sunder'), start);
  assert.equal(assignAbilitySlot(atLevel(2), 1, 'sunder').abilitySlots[1], null);
  assert.equal(configureAutoCast(start, 5, 'available'), start);
  const selected = configureAutoCast(start, 0, 'available');
  const swapped = assignAbilitySlot(selected, 2, 'crush');
  assert.equal(swapped.abilitySlots[0], 'rupture');
  assert.equal(swapped.abilitySlots[2], 'crush');
  assert.deepEqual(swapped.autoCastBySlot, { 0: 'available' });
  const replaced = assignAbilitySlot(swapped, 0, 'sunder');
  assert.equal(replaced.abilitySlots[0], 'sunder');
  assert.deepEqual(replaced.autoCastBySlot, { 0: 'available' });
  const restored = migrateCampaign(JSON.parse(serializeCampaign(replaced)));
  assert.deepEqual(restored.abilitySlots, replaced.abilitySlots);
  const cleared = assignAbilitySlot(restored, 0, null);
  assert.equal(cleared.abilitySlots[0], null);
  assert.deepEqual(cleared.autoCastBySlot, {});
  const fresh = ascend({...restored,runEssence:100000000n});
  assert.deepEqual(fresh.rememberedSlots, restored.abilitySlots);
  assert.deepEqual(fresh.abilitySlots.filter(Boolean), ['crush']);

  const migrated = migrateCampaign({ ...start, abilitySlots: undefined, autoCast: ['execute', 'keenEdge'] });
  assert.ok(migrated.abilitySlots.includes('execute'));
  assert.ok(migrated.abilitySlots.includes('keenEdge'));
  assert.deepEqual(migrated.autoCastBySlot, { 0: 'available', 4: 'available' });
});

test('ultimate spends one charge per activation and leaves partial steps', () => {
  assert.deepEqual(ultimateWallet(1500), { charges: 1, partialSteps: 500 });
  assert.equal(ultimateWallet(10_000).charges, 10);
  assert.equal(ultimateWallet(50_000).charges, 50);
  assert.deepEqual(ultimateWallet(10_000_000_999), { charges: 10_000_000, partialSteps: 999 });

  const start = buyUpgrade({ ...startCampaign(), essence: 200n }, 'weapon');
  assert.equal(resolveAttack(start, 'ultimate', 999), null);
  assert.equal(ultimateDamage(start), 2n * BigInt(combatBalance.ultimateMultiplier));
  const first = resolveAttack(start, 'ultimate', 2500, 100);
  const second = resolveAttack(first.progress, 'ultimate', 2500 - first.spend, 100);
  assert.equal(first.damage, 20000n);
  assert.equal(first.spend, 1000);
  assert.equal(second.spend, 1000);
  assert.equal(second.damage, first.damage);
  assert.equal(resolveAttack(second.progress, 'ultimate', 500, 100), null);
});

test('prestige is gated, rewards deeper runs, resets run progression, and persists its bonus', () => {
  const start = startCampaign();
  assert.equal(ascend(start), start);
  const ready = {
    ...start, dungeonIndex: 1, floorId: '5', xp: 500, essence: 400n, weaponUpgrades: 2, prestigeBonus: 10,
    familiars: { wisp: { level: 25, enhancements: [10] } }, dungeonsCleared: 1, prestigeUnlocked: true, runEssence: 1000000000n, rage: 50, enrageUntil: 1000, attributes: { ...start.attributes, haste: 5 },
  };
  const reward = echoesFor(ready.runEssence);
  assert.equal(prestigeReward(ready), reward);
  const ascended = ascend(ready);
  assert.deepEqual(ascended, { ...startCampaign(2, 10 + reward), classLoadouts:{warrior:ready.abilitySlots}, rememberedSlots: ready.abilitySlots, prestigeUnlocked: true, lifetime: { kills: 0, damage: 0n, taps: 0, prestiges: 1 } });
  assert.deepEqual(migrateCampaign(JSON.parse(serializeCampaign(ascended))), ascended);
  const second = ascend({ ...ascended, runEssence: 900000000n });
  assert.equal(second.prestigeBonus, 10 + reward + echoesFor(900000000n));
  assert.ok(attackDamage({ ...second, weaponUpgrades: 2 }) > attackDamage({ ...start, weaponUpgrades: 2 }));
  assert.deepEqual(second.familiars, {});
});

test('new enemy HP targets apply without resetting a saved campaign', () => {
  const start = startCampaign();
  assert.equal(start.hp, 10n);
  assert.equal(dungeons[0].floors.at(-1).encounters.at(-1).hp, 204800n);
  assert.equal(dungeons[1].floors[0].encounters[0].hp, 10240n);

  const { balanceVersion, familiars: owned, ...legacy } = start;
  assert.deepEqual(owned, {});
  assert.deepEqual(migrateCampaign({ ...legacy, balanceVersion: 3 }).familiars, {});
  const ownedSword = migrateCampaign({
    ...legacy, balanceVersion: 4, flyingSword: true, swordUpgrades: 2,
    xp: 100, rage: 108, attributes: { damage: 1, critical: 0, speed: 2, rage: 2 },
  });
  assert.deepEqual(ownedSword.familiars, {});
  assert.equal(Object.hasOwn(ownedSword, 'flyingSword'), false);
  assert.equal(ownedSword.attributes.haste, 0);
  assert.equal(ownedSword.attributes.autoRage, 0);
  assert.equal(pendingPoints(ownedSword), 0);
  assert.equal(ownedSword.rage, 100);
  assert.equal(balanceVersion, 31);
  const migrated = migrateCampaign({ ...legacy, hp: 2n, xp: 20, essence: 9 });
  assert.equal(migrated.hp, 7n);
  assert.deepEqual(levelProgress(migrated.xp), { level: 2, xp: 10, required: 27 });
  assert.equal(migrated.essence, 72n);
  assert.deepEqual(migrateCampaign(migrated), migrated);
  const versionTwo = { ...legacy, balanceVersion: 2, encounterId: '9', hp: 20n };
  assert.equal(currentEncounter(migrateCampaign(versionTwo)).enemy.hp, 44n);
  assert.equal(migrateCampaign(versionTwo).hp, 18n);
  assert.equal(migrateCampaign({ ...legacy, hp: 0n }).hp, 0n);
  const versionThreeBoss = { ...legacy, balanceVersion: 3, floorId: '4', encounterId: '10', hp: 5000n };
  const expandedBoss = migrateCampaign(versionThreeBoss);
  assert.equal(expandedBoss.floorId, '10');
  assert.equal(expandedBoss.hp, 102400n);
  assert.equal(currentEncounter(expandedBoss).enemy.kind, 'boss');
  assert.equal(migrateCampaign({ ...versionThreeBoss, balanceVersion: 7, floorId: '10' }).hp, 102400n);
  assert.deepEqual(migrateCampaign({ ...legacy, balanceVersion: 7, xp: 90, autoCast: { enrage: 'available' } }).autoCastBySlot, {});
  const forestCheckpoint = { ...legacy, balanceVersion: 4, floorId: '2', hp: 16n };
  const updated = migrateCampaign(forestCheckpoint);
  assert.equal(updated.floorId, '2');
  assert.equal(updated.hp, 10n);
  const versionEight = migrateCampaign({
    ...legacy, balanceVersion: 8, dungeonIndex: 1, hp: 525n,
    essence: 123, companions: { flyingSword: 7, floatingAxe: 2 },
  });
  assert.equal(versionEight.essence, 984n);
  assert.equal(versionEight.hp, 5120n);
  assert.deepEqual(versionEight.familiars, {});
  assert.equal(Object.hasOwn(versionEight, 'companions'), false);
  const farmlandCheckpoint = { ...legacy, balanceVersion: 5, dungeonIndex: 1, hp: 1000n };
  assert.equal(migrateCampaign(farmlandCheckpoint).hp, 5120n);
  assert.equal(migrateCampaign({ ...farmlandCheckpoint, balanceVersion: 4 }).hp, 5120n);
  assert.equal(migrateCampaign({ ...farmlandCheckpoint, balanceVersion: 6, hp: 1050n }).hp, 5120n);
});


test('weapon, speed, and enhancement prices use the intended base prices and exact growth', () => {
  const start = startCampaign();
  const costs = [200n, 1000n, 5000n, 20000n, 70000n, 200000n, 600000n, 1500000n, 3500000n, 7500000n, 17000000n, 40000000n, 80000000n, 200000000n, 400000000n, 900000000n, 2000000000n];
  for (const [weaponUpgrades, cost] of costs.entries()) {
    assert.equal(upgradeCost({...start, weaponUpgrades}), cost);
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(weaponUpgrades => attackDamage({ ...start, weaponUpgrades })), [1n, 2n, 4n, 8n, 16n, 32n]);
  for (const [tier, familiar] of familiars.entries()) {
    const unlockCost = tier === 0 ? 200n : 100n * 1000n ** BigInt(tier);
    assert.equal(familiar.unlockCost, unlockCost);
    assert.equal(familiar.interval, [2, 3, 8, 5, 4, 4, 6, 10][tier]);
    assert.equal(familiar.baseDamage, [2n, 120n, 20800n, 1500000n, 88000000n, 8400000000n, 1176000000000n, 172000000000000n][tier]);
    assert.equal(familiarOffer(familiar, 0, 1, 0n).cost, unlockCost);
    assert.equal(familiarOffer(familiar, 1, 1, 0n).cost, roundShopCost((unlockCost * 115n + 50n) / 100n));
    assert.equal(familiar.enhancements[0].cost, roundEconomyPrice(familiar.totals[5] * 2n));
  }
  const rat = familiars[0];
  const unlockAndUpgrade = buyUpgrade({ ...start, essence: 430n }, { familiar: rat.id, quantity: 'max' });
  assert.equal(unlockAndUpgrade.familiars.rat.level, 2);
  assert.equal(unlockAndUpgrade.essence, 0n);
  assert.deepEqual(
    Array.from({ length: 10 }, (_, level) => familiarOffer(rat, level, 1, 0n).cost),
    [200n,230n,265n,304n,350n,402n,463n,532n,612n,704n],
  );
  assert.equal(rat.enhancements[0].cost, 2700n);
});

test('version nine saves rescale remaining elite HP and retain purchases', () => {
  const saved = { ...startCampaign(), balanceVersion: 9, essence: '123', weaponUpgrades: 7,
    familiars: { rat: { level: 25, enhancements: [10] } }, encounterId: '10', hp: 90n };
  const guardian = migrateCampaign(saved);
  assert.equal(guardian.hp, 100n);
  assert.equal(guardian.essence, 21525n);
  assert.equal(guardian.weaponUpgrades, 7);
  assert.deepEqual(guardian.familiars, saved.familiars);
  assert.deepEqual(migrateCampaign(guardian), guardian);
  assert.equal(migrateCampaign({ ...saved, floorId: '10', hp: 10_000n }).hp, 102400n);
  assert.equal(migrateCampaign({ ...saved, floorId: '10', hp: 0n }).hp, 0n);
});


test('version 12 retains progress just before a level and credits the former level 25 purchase', () => {
  const start = startCampaign();
  const migrated = migrateCampaign({ ...start, balanceVersion: 12, xp: 34,
    familiars: { rat: { level: 50, enhancements: [10, 25, 50] } } });
  assert.deepEqual(migrated.familiars.rat.enhancements, [10, 20, 50]);
  assert.equal(familiarStats(familiars[0], migrated.familiars.rat).multiplier, 12);
  assert.equal(levelProgress(migrated.xp).level, 2);
  assert.deepEqual(migrateCampaign(migrated), migrated);
});

test('Mastery increases the cap and Bond multiplies purchased enhancements', () => {
  const rat = familiars[0];
  let progress = { ...atLevel(20), dungeonsCleared: 1, rage: 100,
    familiars: { rat: { level: 10, enhancements: [10] } } };
  progress = allocatePoint(allocatePoint(progress, 'abilityPower'), 'familiarDamage');
  assert.equal(rageCapacity(progress.attributes.abilityPower), 105);
  assert.equal(rageCapacity(attributeCap), 350);
  progress = configureAutoCast(progress, 0, 'fullRage');
  assert.equal(nextAutoCast(progress, 0), undefined);
  const auto = resolveAttack({ ...progress, rage: 104 }, 'auto', 0, 0, () => 1);
  assert.equal(auto.progress.rage, 105);
  assert.equal(nextAutoCast(auto.progress, 0), 'crush');
  assert.deepEqual(migrateCampaign(JSON.parse(serializeCampaign(auto.progress))), auto.progress);
  const stats = familiarStats(rat, progress.familiars.rat, progress.attributes.familiarDamage);
  assert.equal(stats.speed, 5);
  assert.equal(stats.damage, 4);
  assert.equal(stats.dps, 20);
  const hit = resolveAttack(progress, { familiarHits: { rat: 1 } }, 0);
  assert.equal(hit.damage, 4n);
  assert.equal(hit.progress.rage, 100);
});


test('Execute spends all rage below 20% enemy HP and has a ten second cooldown', () => {
  const initial = { ...atLevel(25, 'execute'), dungeonsCleared: 1, rage: 77, cooldowns: {} };
  const slot = initial.abilitySlots.indexOf('execute');
  const atThreshold = configureAutoCast({ ...initial, hp: 2n }, slot, 'available');
  assert.equal(resolveAttack(atThreshold, 'execute', 0, 1000), null);
  assert.equal(nextAutoCast(atThreshold, 1000), undefined);

  const below = { ...atThreshold, hp: 1n };
  assert.equal(nextAutoCast(below, 1000), 'execute');
  const move = resolveAttack(below, 'execute', 0, 1000, () => 1);
  assert.equal(move.damage, 77n);
  assert.equal(move.progress.rage, 0);
  assert.equal(nextAutoCast(move.progress, 1000), undefined);
  assert.equal(nextAutoCast({ ...move.progress, rage: 20 }, 10999), undefined);
  assert.equal(nextAutoCast({ ...move.progress, rage: 20 }, 11000), 'execute');
  assert.equal(resolveAttack({ ...move.progress, rage: 20 }, 'execute', 0, 10999),null);
  assert.equal(resolveAttack({ ...move.progress, rage: 20 }, 'execute', 0, 11000, () => 1).damage,20n);
});

test('damage and essence stay exact above double precision and round-trip through saves', () => {
  const hp = 10n ** 400n + 1n;
  const progress = { ...startCampaign(), hp, essence: hp, weaponUpgrades: 1400 };
  const hit = strike(progress, 1n);
  assert.equal(hit.progress.hp, hp - 1n);
  assert.equal(hit.progress.essence, hp + 1n);
  assert.equal(hit.progress.xp, 0);
  assert.equal(attackDamage(progress), 2n ** 1400n);
  const restored = migrateCampaign(JSON.parse(serializeCampaign(hit.progress)));
  assert.deepEqual(restored, hit.progress);
  assert.match(formatValue(hp), /^1\.00e400$/);
  assert.match(formatValue(125n * 10n ** 31n), /Dc$/);
});

test('offline combat batches months of auto-attacks against a partially damaged late boss', () => {
  const months = 180 * 86_400_000;
  const progress = { ...startCampaign(), dungeonIndex: 9, floorId: '10', encounterId: '10',
    hp: 10n ** 12n, familiars: { rat: { level: 2, enhancements: [10] } },
  };
  let calls = 0;
  const result = simulateOffline(progress, 1000, months + 1000, () => {
    calls++;
    return 0.5;
  });
  const autoHits = BigInt(months / 2000);
  const familiarDamage = BigInt(months / 1000) * resolveAttack(progress,{familiarHits:{rat:1}},0).damage;
  assert.ok(calls < 1000);
  assert.ok(result.summary.essence >= (familiarDamage + autoHits));
  assert.ok(result.summary.essence <= (familiarDamage + 2n * autoHits));
  assert.equal(result.summary.fighting, months);
  assert.equal(result.summary.floorCleared, false);
  assert.equal(result.progress.hp + result.summary.essence, progress.hp);
});

test('whole-number gameplay rounds halves up and smaller fractions down', () => {
  assert.equal(roundRatio(149n, 100n), 1n);
  assert.equal(roundRatio(150n, 100n), 2n);
  const progress = startCampaign();
  assert.equal(attackDamage({ ...progress, attributes: { ...progress.attributes, damage: 4 } }), 1n);
  assert.equal(attackDamage({ ...progress, attributes: { ...progress.attributes, damage: 5 } }), 2n);
  assert.equal(migrateCampaign({ ...progress, xp: 10.49 }).xp, 10);
  assert.equal(migrateCampaign({ ...progress, xp: 10.5 }).xp, 11);
});

test('legacy guardian saves resume on the next floor without rewarding the guardian again', () => {
  const old = { ...startCampaign(), encounterId: '10', hp: 0n, offlineFloorCleared: true };
  const { progress, summary } = simulateOffline(migrateCampaign(JSON.parse(serializeCampaign(old))), 0, 1000);
  assert.equal(progress.floorId, '2');
  assert.equal(progress.dungeonIndex, 0);
  assert.equal(progress.encounterId, '1');
  assert.equal(progress.lifetime.kills, 0);
  assert.equal(summary, null);
});

test('legacy autocast assignments retain hotbar priority within the current allowance', () => {
  const p = atLevel(20);
  const saved = { ...p, autoCastBySlot: { 0: 'fullRage', 1: 'available', 2: 'available' } };
  const migrated = migrateCampaign(JSON.parse(serializeCampaign(saved)));
  assert.deepEqual(migrated.autoCastBySlot, { 0: 'fullRage' });
  assert.deepEqual(migrated.abilitySlots, saved.abilitySlots);
});

test('old eight-slot saves keep the first five assignments and migrate 25x to 100x', () => {
  let xp = 1;
  while (levelProgress(xp).level < 80) xp *= 2;
  const roster = Object.keys(abilities);
  const autoCastBySlot = Object.fromEntries(roster.map((_, slot) => [slot, 'available']));
  const progress = migrateCampaign({ ...startCampaign(), xp, abilitySlots: roster, autoCastBySlot, familiarQuantity: 25 });
  assert.deepEqual(progress.abilitySlots, roster.slice(0, 5));
  assert.equal(Object.keys(progress.autoCastBySlot).length, 5);
  assert.equal(progress.familiarQuantity, 100);
  assert.equal(assignAbilitySlot(progress, 5, 'execute'), progress);
  assert.equal(configureAutoCast(progress, 5, 'available'), progress);
  assert.deepEqual(migrateCampaign(JSON.parse(serializeCampaign(progress))), progress);
});

test('infusion labels use the largest suffix and up to two decimals', () => {
  for (const [price, label] of [[1500n,'1,5K'], [18500n,'18,5K'], [12345678n,'12,35M'], [999995n,'1M'], [10n ** 60n,'1e60']]) {
    assert.equal(formatShopCost(price), label);
  }
});

test('familiar prices use the largest matching suffix and at most two decimal places', () => {
  assert.equal(formatFamiliarCost(100n), '100');
  assert.equal(formatFamiliarCost(1800n), '1,8K');
  assert.equal(formatFamiliarCost(2070n), '2,07K');
  assert.equal(formatFamiliarCost(1_237_000n), '1,24M');
  assert.equal(formatFamiliarCost(2_000_000_000n), '2B');
});

test('effective ranks scale linearly past the investment cap without unlocking manual perks', () => {
  const base = { ...atLevel(50), weaponUpgrades: 10, rage: 0 };
  for (const [rank, rate, gain, cap, mastery] of [
    [0, 0.5, 1, 100, 1], [10, 1, 11, 150, 2], [25, 1.75, 26, 225, 3.5],
    [50, 3, 51, 350, 6], [75, 4.25, 76, 475, 8.5],
  ]) {
    assert.equal(attacksPerSecond(rank), rate);
    assert.equal(autoAttackInterval(rank), 1000 / rate);
    assert.equal(autoAttackRage(rank), gain);
    assert.equal(rageCapacity(rank), cap);
    assert.equal(masteryMultiplier(rank), mastery);
    const p = { ...base, attributes: { ...base.attributes, autoRage: rank, critical: rank, abilityPower: rank } };
    assert.equal(criticalChance(p), 1 + rank);
    assert.equal(resolveAttack(p, 'auto', 0, 0, () => 1).progress.rage, gain);
    assert.equal(resolveAttack(p, 'normal', 0, 0, () => 1).progress.rage, 1);
    const enraged = resolveAttack({ ...p, rage: 100 }, 'enrage', 0, 0).progress;
    assert.equal(attackDamage(enraged, 1), BigInt(Math.round(1024 * (1 + mastery))));
  }
  const p = { ...base, attributes: { ...base.attributes, damage: 10, autoRage: 1 } };
  for (const weaponUpgrades of [0, 5, 25, 100]) {
    assert.equal(attackDamage({ ...p, weaponUpgrades }), 2n ** BigInt(weaponUpgrades + 1));
  }
  const first = resolveAttack(p, 'normal', 0, 0, () => 1).progress;
  assert.equal(resolveAttack(first, 'auto', 0, 1, () => 1).progress.rage, 3);
  const buffed = { ...base, attributes: { ...base.attributes, abilityPower: 24, critical: 49 }, wisps: { attributes: 5000 } };
  assert.equal(effectiveAttributes(buffed, 1).abilityPower, 29);
  assert.equal(criticalChance(buffed, 1), 55);
  assert.equal(resolveAttack(buffed, 'auto', 0, 1, () => 0).progress.rage, 6);
  assert.equal(resolveAttack({ ...buffed, rage: 100 }, 'enrage', 0, 1).progress.cooldowns.enrage, 120001);
});

test('the starter swap preserves legacy saves and a critical Exploit cannot rearm itself', () => {
  const early = atLevel(2);
  const migrated = migrateCampaign({ ...early, abilitySlots: ['exploit', null, null, null, null], exploitReady: true });
  assert.equal(migrated.abilitySlots[0], 'crush');
  assert.equal(migrated.exploitReady, false);
  const p = { ...atLevel(6), rage: 30, exploitReady: true, weaponUpgrades: 5 };
  const cast = resolveAttack(p, 'exploit', 0, 1, () => 0);
  assert.equal(cast.damage, 32n * 8n * 10n);
  assert.equal(cast.progress.exploitReady, false);
  assert.equal(resolveAttack(cast.progress, 'exploit', 0, 2), null);
  const crush = resolveAttack({ ...p, exploitReady: false }, 'crush', 0, 1, () => 0);
  assert.equal(crush.damage, 32n * 10n * 10n);
  assert.equal(crush.progress.exploitReady, true);
});

test('Spirit fractions and guaranteed crits survive batched offline combat', () => {
  const p = { ...atLevel(20), hp: 1000000n, weaponUpgrades: 5, rage: 0,
    attributes: { ...startCampaign().attributes, critical: 50, autoRage: 1, abilityPower: 50 },
    keenEdgeUntil: 60000, keenPower: 4.9, autoCastBySlot: { 0: 'available' } };
  const crit = resolveAttack(p, 'auto', 0, 2000, () => 0);
  const result = simulateOffline(p, 0, 20000, () => 0.5);
  assert.equal(result.progress.rage, 50);
  assert.equal(result.summary.essence, 10n * crit.damage);
  assert.deepEqual(result.progress.cooldowns, {});
});

test('weapon ranks require sequential purchases and survive reload without passive damage', () => {
  const p = {...atLevel(15), weaponUpgrades:10, rage:100, essence:10n**120n,
    familiars:{rat:{level:1000,enhancements:[5]},wisp:{level:100,enhancements:[]}}};
  let current = p;
  for (let rank=1; rank<=10; rank++) {
    const next = buyUpgrade(current,{familiar:'rat',blade:true});
    assert.equal(next.familiars.rat.bladeRank,rank);
    assert.equal(current.essence-next.essence,roundEconomyPrice(familiars[0].totals[rank*100]*3n,2n));
    assert.equal(attackDamage(next),1024n);
    current = next;
  }
  assert.equal(buyUpgrade(current,{familiar:'rat',blade:true}),current);
  const both = buyUpgrade(current,{familiar:'wisp',blade:true});
  assert.equal(both.equippedBlade,undefined);
  assert.equal(attackDamage(both),1024n);
  assert.equal(buyUpgrade(both,{familiar:'wisp',blade:true}),both);
  const worn = buyUpgrade(both,{familiar:'rat',equipBlade:true});
  const saved = migrateCampaign(JSON.parse(serializeCampaign(worn)));
  assert.equal(saved.equippedBlade,'rat');
  const bare = buyUpgrade(saved,{familiar:'rat',equipBlade:false});
  assert.equal(attackDamage(bare),attackDamage(saved));
  assert.equal(resolveAttack(bare,'auto',0,0,()=>1).damage,1024n);
  assert.equal(ultimateDamage(bare),10240000n);
  const old = migrateCampaign({...p,familiars:{rat:{level:1000,enhancements:[5],blade:true}},equippedBlade:'rat'});
  assert.equal(old.familiars.rat.bladeRank,1);
  assert.equal(old.equippedBlade,'rat');
  assert.equal(old.weaponUpgrades,10);
  assert.deepEqual(old.familiars.rat.enhancements,[5]);
});

test('defense leaves the new curve intact without increasing Essence per enemy', () => {
  assert.equal(encounterDefense(2,1,'guardian'),1);
  assert.equal(encounterDefense(3,1,'ordinary'),1);
  assert.equal(encounterDefense(3,1,'guardian'),1);
  assert.equal(encounterDefense(3,2,'guardian'),1);
  assert.equal(encounterDefense(3,3,'guardian'),1);
  const p = {...startCampaign(),dungeonIndex:3,encounterId:'10',hp:500n};
  assert.equal(damageAgainstEnemy(p,900n,0),900n);
  assert.equal(damageAgainstEnemy({...p,floorId:'2'},900n,0),900n);
  assert.equal(strike(p,900n).progress.runEssence,500n);
  assert.equal(permanentPower(0),1);
  assert.equal(permanentPower(100),2);
  const ninth = prestigeThreshold(9);
  assert.equal(ninth,10 ** 10);
  assert.equal(permanentPower(ninth),1e8+1);
});

test('support scaling applies once to Keen Edge and Guardbreak', () => {
  const p = {...atLevel(50,'sunder'),rage:100,attributes:{...startCampaign().attributes,abilityPower:25}};
  const debuff = resolveAttack(p,'sunder',0,0).progress;
  assert.equal(damageAgainstEnemy(debuff,100n,1),135n);
  const keen = resolveAttack({...p,abilitySlots:['keenEdge']},'keenEdge',0,0).progress;
  assert.equal(criticalChance(keen,1),36);
});

test('base wisp wait averages three minutes with a thirty second spread', async () => {
  const { wispDelay } = await import('../src/dungeon/wisps.ts');
  assert.equal(wispDelay(() => 0), 150_000);
  assert.equal(wispDelay(() => 0.5), 180_000);
  assert.equal(wispDelay(() => 1), 210_000);
});

test('enhancement prices track cumulative costs across the growth change at 50', () => {
  for (const f of familiars) {
    let total = 0n, price = f.unlockCost, divisor = 1n;
    for (let level = 1; level <= 1000; level++) {
      total += (2n * price + divisor) / (2n * divisor);
      assert.equal(f.totals[level], total);
      const e = f.enhancements.find(item => item.level === level);
      if (e) {
        const d = BigInt(level + 20);
        assert.equal(e.cost, roundEconomyPrice(total * BigInt(level + 45), d));
        assert.equal(e.multiplier, level < 25 ? 2 : level < 75 ? 3 : level === 75 ? [2,4,3,3,4,4,5,5][f.index] : 4);
      }
      price *= level < 50 ? 115n : 110n;
      divisor *= 100n;
    }
    assert.equal(familiarOffer(f, 1000, 'max', total).count, 0);
  }
});

test('pre-rebalance purchases and training survive reload and use current combat and shop values', () => {
  const old = {
    ...startCampaign(2,3000), balanceVersion:19, prestigeUnlocked:true, runEssence:20_000_000n, familiarQuantity:100,
    familiars:{ skeleton:{level:50,enhancements:[10,20,30,40,50]}, dragon:{level:1,enhancements:[]} },
    expeditions:{serial:0,offers:[],refill:[],jobs:[],roster:{dragon:{rank:5,xp:73,points:{Agility:2}}}},
  };
  const p = migrateCampaign(JSON.parse(serializeCampaign(old)));
  assert.deepEqual(p.familiars,{...old.familiars,skeleton:{...old.familiars.skeleton,blade:true,bladeRank:1}});
  assert.deepEqual(p.expeditions,{...old.expeditions,version:2});
  assert.equal(p.familiarQuantity,100);
  assert.equal(purchasedBladeRank(p.familiars.skeleton),1);
  const dragon = familiars.find(f=>f.id==='dragon');
  const cost = roundShopCost(dragon.unlockCost*115n/100n);
  const offer = {familiar:'dragon',quantity:1};
  assert.equal(buyUpgrade({...p,essence:cost-1n},offer).familiars.dragon.level,1);
  assert.equal(buyUpgrade({...p,essence:cost},offer).familiars.dragon.level,2);
  const stats = familiarCombatStats(p,0);
  const damage = resolveAttack(p,{familiarHits:{dragon:1}},0,0).damage;
  assert.equal(Number(damage),Number(dragon.baseDamage) / 10_000 * Math.round(10_000 * permanentPower(3000)) * 1.25);
  assert.equal(stats.rows[dragon.index].dps,Number(damage)/10);
  const result = strike(p,damage,false,0);
  assert.equal(result.damageDealt,p.hp);
  assert.equal(result.progress.essence-p.essence,p.hp);
  const reborn = ascend(p);
  assert.deepEqual(reborn.familiars,{});
  assert.deepEqual(reborn.expeditions,{...old.expeditions,version:2});
});

test('offline familiar diagnostics leave batched damage, loot and Essence unchanged', () => {
  const p = {...startCampaign(),hp:10_000_000n,familiars:{golem:{level:1,enhancements:[]}}};
  const reference = simulateOffline(p,0,80_000,()=>0.5);
  let petDamage = 0;
  const traced = simulateOffline(p,0,80_000,()=>0.5,undefined,n=>{petDamage+=n;});
  assert.deepEqual(traced,reference);
  assert.ok(Math.abs(petDamage-208_000)<1);
  assert.equal(traced.summary.essence,traced.progress.lifetime.damage);
});

test('blade purchase requires level 100, charges once, and is separate from familiar enhancements',()=>{
  const rat=familiars[0];
  const offer={familiar:'rat',blade:true};
  const p={...startCampaign(),essence:rat.bladeCost,familiars:{rat:{level:99,enhancements:[]}}};
  assert.equal(buyUpgrade(p,offer),p);
  const ready={...p,familiars:{rat:{level:100,enhancements:[]}}};
  const short={...ready,essence:rat.bladeCost-1n};
  assert.equal(buyUpgrade(short,offer),short);
  const trained=buyUpgrade(ready,{familiar:'rat',enhancement:50});
  assert.deepEqual(trained.familiars.rat.enhancements,[50]);
  assert.equal(purchasedBladeRank(migrateCampaign(JSON.parse(serializeCampaign(trained))).familiars.rat),0);
  const purchased=buyUpgrade(ready,offer);
  assert.equal(purchased.essence,0n);
  assert.equal(purchasedBladeRank(purchased.familiars.rat),1);
  assert.deepEqual(purchased.familiars.rat.enhancements,[]);
  const funded={...purchased,essence:rat.bladeCost};
  assert.equal(buyUpgrade(funded,offer),funded);
});

test('every visible infusion price can be paid exactly, including scientific notation',()=>{
  const suffixes=['','K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc'];
  for (let weaponUpgrades=0;weaponUpgrades<=800;weaponUpgrades++) {
    const p={...startCampaign(),weaponUpgrades};
    const price=upgradeCost(p);
    const [,whole,decimal='',unit]=formatShopCost(price).match(/^(\d+)(?:,(\d{1,2}))?([a-zA-Z]*\d*)$/);
    const exponent=unit.startsWith('e')?Number(unit.slice(1)):3*suffixes.indexOf(unit);
    const displayed=BigInt(whole+decimal)*10n**BigInt(exponent-decimal.length);
    assert.equal(displayed,price);
    assert.equal(buyUpgrade({...p,essence:displayed},'weapon').essence,0n);
    assert.equal(buyUpgrade({...p,essence:displayed-1n},'weapon').weaponUpgrades,weaponUpgrades);
  }
});

test('saved familiar milestones multiply displayed, active, and offline damage for the entire roster', () => {
  for (const f of familiars) {
    const state = {level:1000, enhancements:[5,100,250,500,1000]};
    const p = migrateCampaign(JSON.parse(serializeCampaign({...startCampaign(),hp:10n**40n,familiars:{[f.id]:state}})));
    const damage = BigInt(f.baseDamage) * 2n * 4n ** 4n;
    assert.equal(familiarStats(f,p.familiars[f.id]).damage,Number(damage));
    assert.equal(familiarCombatStats(p,0).total, Number(damage)*1000/f.interval);
    assert.equal(resolveAttack(p,{familiarHits:{[f.id]:1}},0,0,()=>1).damage,damage);
    // One familiar interval includes 1,000 familiar swings and the base 2-second autos.
    assert.equal(simulateOffline(p,0,f.interval*1000,()=>0.99).progress.essence,
      damage*1000n + BigInt(Math.floor(f.interval/2)));
  }
});
