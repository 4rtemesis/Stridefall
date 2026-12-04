import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hollowStair } from '../src/dungeon/definition.ts';
import { abilities, attackDamage, beginNextRun, buyUpgrade, currentEncounter, maxRage, migrateHollowStairProgress, resolveAttack, restartFromScratch, startDungeon, strike, ultimateDamage } from '../src/dungeon/progression.ts';

test('ordinary attacks clear all four floors in order and earn each reward once', () => {
  let progress = startDungeon(hollowStair);
  const defeated = [];
  while (progress.hp > 0) {
    const result = strike(hollowStair, progress, attackDamage(progress));
    if (result.defeated) defeated.push(result.defeated);
    progress = result.progress;
  }
  assert.deepEqual(defeated, hollowStair.floors.flatMap(floor => floor.encounters));
  assert.deepEqual(defeated.filter(enemy => enemy.kind !== 'ordinary').map(enemy => enemy.kind),
    ['guardian', 'guardian', 'guardian', 'boss']);
  assert.equal(progress.xp, 575);
  assert.equal(progress.gold, defeated.reduce((sum, enemy) => sum + enemy.gold, 0));
  assert.equal(strike(hollowStair, progress, 1).progress.xp, 575);
});

test('partially damaged bosses keep their encounter and XP on save and restore', () => {
  const boss = { ...startDungeon(hollowStair), floorId: 'deep', encounterId: 'regent', hp: 2200, xp: 475, gold: 100, weaponUpgrades: 5 };
  const { progress, defeated } = strike(hollowStair, boss, ultimateDamage(boss, 650));
  const restored = JSON.parse(JSON.stringify(progress));
  assert.equal(defeated, null);
  assert.equal(currentEncounter(hollowStair, restored).enemy.kind, 'boss');
  assert.equal(restored.hp, 1550);
  assert.equal(restored.xp, boss.xp);
});

test('weapon upgrades add 5% of base damage and level-ups still add exactly one', () => {
  const start = startDungeon(hollowStair);
  assert.equal(attackDamage(start), 1);
  assert.equal(attackDamage({ ...start, xp: 75 }), 2);
  assert.equal(buyUpgrade(start, 'weaponUpgrades'), start);
  const upgraded = buyUpgrade({ ...start, gold: 9 }, 'weaponUpgrades');
  assert.equal(upgraded.gold, 1);
  assert.equal(upgraded.weaponUpgrades, 1);
  assert.equal(attackDamage(upgraded), 1.05);
  assert.equal(attackDamage({ ...upgraded, xp: 75 }), 2.05);
  assert.equal(strike(hollowStair, upgraded, attackDamage(upgraded)).progress.hp, 10.95);
});

test('ultimate upgrades spend gold and only increase ultimate damage', () => {
  const start = { ...startDungeon(hollowStair), gold: 30 };
  const upgraded = buyUpgrade(start, 'ultimateUpgrades');
  assert.equal(upgraded.gold, 0);
  assert.equal(attackDamage(upgraded), 1);
  assert.equal(ultimateDamage(upgraded, 1), 1.05);
  assert.equal(ultimateDamage(upgraded, 1000), 1050);
});

test('the ultimate spends the full step balance and scales its damage', () => {
  const start = { ...startDungeon(hollowStair), rage: 7 };
  assert.equal(resolveAttack(start, 'ultimate', 0), null);
  assert.deepEqual(resolveAttack(start, 'ultimate', 500), { damage: 500, rage: 7, spend: 500 });
  assert.deepEqual(resolveAttack(start, 'ultimate', 2500), { damage: 2500, rage: 7, spend: 2500 });
});

test('normal hits build rage and each ability spends its own cost', () => {
  const start = startDungeon(hollowStair);
  assert.deepEqual(resolveAttack(start, 'normal', 0, 0, () => 0.05), { damage: 1, critical: false, rage: 1, spend: 0 });
  assert.equal(resolveAttack({ ...start, rage: maxRage }, 'normal', 0).rage, maxRage);
  for (const [key, { cost, multiplier, cooldown }] of Object.entries(abilities)) {
    assert.equal(resolveAttack({ ...start, rage: cost - 1 }, key, 0), null);
    const expires = 1000 + cooldown * 1000;
    const move = resolveAttack({ ...start, rage: cost }, key, 0, 1000);
    assert.deepEqual(move, { damage: multiplier, rage: 0, spend: 0, cooldowns: { [key]: expires } });
    const restored = { ...start, rage: cost, cooldowns: JSON.parse(JSON.stringify(move.cooldowns)) };
    assert.equal(resolveAttack(restored, key, 0, expires - 1), null);
    assert.ok(resolveAttack(restored, key, 0, expires));
  }
});

test('normal taps crit below the 5% roll threshold and deal double damage', () => {
  const start = { ...startDungeon(hollowStair), xp: 75, weaponBonus: 5 };
  assert.deepEqual(resolveAttack(start, 'normal', 0, 0, () => 0.049), {
    damage: 4.1, critical: true, rage: 1, spend: 0,
  });
});

test('a cleared run can reopen the first encounter without losing progression', () => {
  const start = startDungeon(hollowStair);
  assert.equal(beginNextRun(hollowStair, start), start);
  const cleared = { ...start, floorId: 'deep', encounterId: 'regent', hp: 0, xp: 575, gold: 40, weaponUpgrades: 5, ultimateUpgrades: 2 };
  const replay = beginNextRun(hollowStair, cleared);
  assert.deepEqual(replay, { ...cleared, floorId: start.floorId, encounterId: start.encounterId, hp: start.hp, runNumber: 2 });
  assert.equal(strike(hollowStair, replay, start.hp).progress.gold, 44);
});

test('restart from scratch resets character and encounter state from any floor', () => {
  const initial = startDungeon(hollowStair);
  const previous = {
    ...initial, floorId: 'deep', encounterId: 'regent', hp: 400, xp: 475, gold: 90,
    weaponUpgrades: 6, weaponBonus: 110, ultimateUpgrades: 2, rage: 30, cooldowns: { crush: 9000 },
  };
  assert.deepEqual(restartFromScratch(hollowStair, previous), { ...initial, runNumber: 2 });
});

test('an old checkpoint receives earned gold and keeps its relative enemy damage', () => {
  const previous = { ...startDungeon(hollowStair), floorId: 'roots', encounterId: 'thornling', hp: 22, xp: 75 };
  const migrated = migrateHollowStairProgress(hollowStair, previous);
  assert.equal(migrated.hp, 35);
  assert.equal(migrated.gold, 48);
  assert.equal(migrated.xp, 75);
});
