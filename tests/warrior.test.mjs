import assert from 'node:assert/strict';
import { test } from 'node:test';
import { campaignDungeon } from '../src/dungeon/definition.ts';
import { formatValue } from '../src/dungeon/format.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { collect, changeGear, startGear } from '../src/dungeon/equipment.ts';
import {
  abilities,
  abilityDescription,
  abilityReady,
  ascend,
  autoCastSlots,
  combatRageCapacity,
  criticalChance,
  currentEncounter,
  echoesFor,
  levelProgress,
  migrateCampaign,
  nextAutoCast,
  resolveAttack,
  serializeCampaign,
  startCampaign,
  strike,
  upgradeCost,
} from '../src/dungeon/progression.ts';

function xpAt(level) {
  let xp = 0;
  while (levelProgress(xp).level < level) xp += levelProgress(xp).required;
  return xp;
}
function warrior(attributes = {}) {
  const initial = startCampaign();
  return {
    ...initial,
    xp: xpAt(60),
    floorId: '10',
    encounterId: '10',
    hp: 204800n,
    rage: 100,
    abilitySlots: ['rupture', 'bloodFrenzy', 'rageSurge', 'enrage', 'sunder'],
    attributes: { ...initial.attributes, ...attributes },
  };
}
const hit = (p, id, now = 0) => resolveAttack(p, id, 1000, now, () => 1);
const reload = (p) => migrateCampaign(JSON.parse(serializeCampaign(p)));

test('Warrior base prices, cooldowns, onboarding and autocast thresholds', () => {
  assert.deepEqual(
    Object.values(abilities).map((x) => [x.name, x.level, x.cost, x.cooldown]),
    [
      ['Crush', 1, 20, 0],
      ['Exploit', 3, 10, 0],
      ['Rupture', 8, 30, 2],
      ['Rage Surge', 12, 0, 30],
      ['Enrage', 16, 50, 30],
      ['Terminate', 25, 1, 10],
      ['Keen Edge', 35, 30, 30],
      ['Guardbreak', 45, 40, 10],
      ['Blood Frenzy', 55, 20, 20],
    ],
  );
  assert.equal(hit({ ...startCampaign(), rage: 20 }, 'crush').damage, 10n);
  let p = startCampaign();
  for (let i = 0; i < 8; i++) p = strike(p, p.hp).progress;
  assert.equal(levelProgress(p.xp).level, 2);
  assert.deepEqual(p.abilitySlots, ['crush', null, null, null, null]);
  while (levelProgress(p.xp).level < 3) p = strike(p, p.hp).progress;
  assert.equal(p.abilitySlots[1], 'exploit');
  for (const { level } of Object.values(abilities))
    assert.equal(autoCastSlots(level), autoCastSlots(level - 1));
});

test('Rupture deals exactly 24 taps and fresh Blood Frenzy refunds exactly its cost', () => {
  const r = hit(warrior(), 'rupture');
  assert.equal(r.progress.rage, 70);
  assert.equal(r.damage, 4n);
  assert.equal(r.progress.bleeds[0].nextTick, 2000);
  const frenzy = hit(r.progress, 'bloodFrenzy', 1);
  assert.equal(r.damage + frenzy.damage, 24n);
  assert.equal(frenzy.progress.rage, 70);
  assert.equal(frenzy.progress.cooldowns.bloodFrenzy, 20001);
  assert.equal(hit(frenzy.progress, 'bleed', 2000), null);
  assert.equal(hit(frenzy.progress, 'bloodFrenzy', 30000), null);
  assert.equal(hit({ ...r.progress, rage: 19 }, 'bloodFrenzy'), null);
  assert.equal(hit({ ...r.progress, cooldowns: frenzy.progress.cooldowns }, 'bloodFrenzy', 20000), null);
  for (const count of [5, 10, 15, 20, 30, 100]) {
    const p = {
      ...r.progress,
      rage: 20,
      bleeds: Array.from({ length: count / 5 }, () => ({ ...r.progress.bleeds[0], remaining: 5 })),
    };
    const cast = hit(p, 'bloodFrenzy');
    assert.equal(cast.damage, BigInt(count * 2));
    assert.equal(cast.progress.rage, Math.min(100, count * 2));
  }
});

test('Blood Frenzy snapshots bleed power once, applies target effects per tick and never rolls a crit', () => {
  const gear = changeGear(
    collect(startGear(1), { id: 'ring/hemorrhage', scraps: 0 }),
    'equip',
    'ring/hemorrhage',
  );
  let p = { ...warrior({ abilityPower: 10, critical: 100 }), gear, weaponUpgrades: 5 };
  p = hit(p, 'rupture').progress;
  p = hit(p, 'bleed', 2000).progress;
  p = hit(p, 'rupture', 2000).progress;
  p = reload({
    ...p,
    rage: 20,
    sunder: { stacks: 2, until: 15000 },
    expeditionBuffs: { empowerment: 10000 },
  });
  assert.deepEqual(
    p.bleeds.map((b) => b.remaining),
    [9, 10],
  );
  const cast = resolveAttack(p, 'bloodFrenzy', 0, 2100, () => assert.fail('unexpected critical roll'));
  // Each tick includes 1.5x Mastery, empowerment, ring and Guardbreak.
  assert.equal(cast.damage, 259n * 19n);
  assert.equal(cast.progress.rage, 57);
  assert.equal(cast.progress.bleeds.length, 0);
  const result = strike({ ...cast.progress, hp: 37n }, cast.damage);
  assert.equal(result.damageDealt, 37n);
  assert.equal(result.progress.essence, 37n);
  assert.equal(result.progress.rage, 57);
  assert.equal(hit(result.progress, 'bleed', 5000), null);
});

test('Rage Surge restores five capacity-based ticks including fractional generation', () => {
  for (const [cap, mastery, total] of [
    [100, 0, 50],

    [150, 10, 112.5],
    [225, 25, 253.125],
    [350, 50, 612.5],
  ]) {
    const p = warrior({ abilityPower: mastery });
    assert.equal(combatRageCapacity(p),cap);
    let state = hit({ ...p, rage: 0 }, 'rageSurge').progress;
    let generated = 0;
    for (let i = 1; i <= 5; i++) {
      state = hit({ ...state, rage: 0 }, 'rageTick', 1000 * i).progress;
      generated += state.rage;
    }
    assert.equal(generated, total);
    assert.equal(state.rageSurge, null);
  }
  const p = hit({ ...warrior(), rage: 0, wisps: { attributes: 1500 } }, 'rageSurge').progress;
  assert.equal(combatRageCapacity(p, 1000), 125);
  const first = hit(p, 'rageTick', 1000).progress;
  assert.equal(first.rage, 15.625);
  assert.equal(hit(first, 'rageTick', 2000).progress.rage, 28.125);
});

test('Enrage scales the bonus on weapon sources and Terminate consumes fractional or full rage', () => {
  for (const [abilityPower, multiplier] of [
    [0, 2],
    [10, 2.5],
    [25, 3.25],
    [50, 4.5],
  ]) {
    const p = hit({ ...warrior({ abilityPower }), weaponUpgrades: 4 }, 'enrage').progress;
    for (const attack of ['normal', 'auto', 'ultimate', 'rupture']) {
      const base =
        16 *
        (attack === 'ultimate'
          ? 10000
          : attack === 'rupture'
            ? 4 * (1 + abilityPower / 20) * (abilityPower === 50 ? 1.3 : 1)
            : 1);
      assert.equal(Number(hit(p, attack, 10000).damage), Math.round(base));
      assert.equal(Number(hit(p, attack, 9999).damage), Math.round(base * multiplier));
    }
    assert.match(abilityDescription(p, 'enrage', 1).join(''), /tap damage/);
  }
  const p = {
    ...warrior({ abilityPower: 10 }),
    abilitySlots: ['execute'],
    hp: 15868n,
    weaponUpgrades: 2,
  };
  for (const rage of [0.5, 99.5, 150]) {
    const result = hit({ ...p, rage }, 'execute');
    assert.equal(result.damage, BigInt(4 * rage));
    assert.equal(result.progress.rage, 0);
  }
});

test('Keen Edge guarantees Exploit once and Guardbreak scales familiar damage without a potency cap', () => {
  const p = {
    ...warrior({ critical: 74, abilityPower: 50 }),
    abilitySlots: ['keenEdge', 'exploit', 'sunder'],
  };
  const keen = hit(p, 'keenEdge').progress;
  assert.equal(criticalChance(keen, 1), 110);
  const primed = resolveAttack(keen, 'auto', 0, 2, () => 0.999).progress;
  assert.equal(abilityReady(primed, 'exploit', 2), true);
  assert.equal(resolveAttack(primed, 'exploit', 0, 3, () => 0.999).progress.exploitReady, false);
  let target = { ...p, familiars: { rat: { level: 1, enhancements: [] } } };
  for (let i = 0; i < 5; i++) target = hit({ ...target, rage: 100 }, 'sunder', 9000 * i).progress;
  assert.equal(hit(target, { familiarHits: { rat: 1 } }, 36001).damage, 6n);
  assert.equal(hit(target, { familiarHits: { rat: 1 } }, 51000).damage, 2n);
});

test('offline keeps full passive output and discards pending effects even with Frenzy armed', () => {
  let p = hit(warrior(), 'rupture').progress;
  p = hit(p, 'rageSurge').progress;
  p = {
    ...p,
    offlineSince: 0,
    autoCastBySlot: { 1: 'available' },
    familiars: { rat: { level: 2, enhancements: [] } },
  };
  assert.equal(nextAutoCast(p, 2000), undefined);
  for (const id of ['bloodFrenzy', 'rageTick', 'bleed', 'crush']) assert.equal(hit(p, id, 2000), null);
  const sim = simulateOffline(p, 0, 10000, () => 0.9);
  assert.equal(sim.summary.essence, 25n);
  assert.equal(sim.progress.rage, 75);
  assert.equal(sim.progress.rageSurge, null);
  assert.deepEqual(sim.progress.bleeds, []);
});

test('v16 references, cooldowns, resources and partial health migrate exactly once', () => {
  const old = {
    ...warrior(),
    balanceVersion: 16,
    xp: xpAt(25),
    dungeonIndex: 9,
    abilitySlots: ['cleave', 'focus', 'keenEdge', 'execute', 'crush'],
    autoCastBySlot: { 0: 'fullRage', 1: 'available', 2: 'available' },
    focusUntil: 8000,
    focusPower: 2,
    cleaveReady: true,
    seenAbilities: ['cleave', 'focus'],
    cooldowns: { focus: 33000 },
    bleeds: [{ damage: 345n, nextTick: 100, remaining: 7 }],
    essence: 999n,
    aether: 10,
    tutorials: ['autoCast'],
  };
  const enemy = currentEncounter(old).enemy;
  old.hp = enemy.version16Hp / 2n;
  const p = reload(old);
  assert.equal(p.balanceVersion, 23);
  assert.equal(p.hp, roundHealth(old.hp, enemy.hp, enemy.version16Hp));
  assert.deepEqual(p.abilitySlots, ['exploit', 'enrage', null, 'execute', 'crush']);
  assert.deepEqual(p.autoCastBySlot, { 0: 'fullRage' });
  assert.deepEqual(p.seenAbilities, ['exploit', 'enrage']);
  assert.equal(p.enrageUntil, 8000);
  assert.equal(p.exploitReady, true);
  assert.equal(p.cooldowns.enrage, 33000);
  assert.equal(p.essence, 999n);
  assert.equal(p.aether, 10);
  assert.deepEqual(p.bleeds, old.bleeds);
  assert.deepEqual(reload(p), p);
  assert.equal(reload({ ...old, hp: 0n }).hp, 0n);
  assert.equal(reload({ ...old, hp: 1n }).hp > 0n, true);
  const fresh = ascend({ ...p, prestigeUnlocked: true, runEssence: 1000000000n });
  assert.deepEqual(fresh.abilitySlots.filter(Boolean), ['crush']);
  assert.deepEqual(fresh.autoCastBySlot, {});
  assert.deepEqual(fresh.tutorials, old.tutorials);
  const advanced = strike({ ...fresh, xp: xpAt(35) - 1 }, fresh.hp).progress;
  assert.equal(advanced.abilitySlots[2], 'keenEdge');
});

function roundHealth(hp, max, prior) {
  return (hp * max + prior / 2n) / prior;
}

test('all 10,000 encounters through dungeon 100 use the same HP and reward budget', () => {
  for (let d = 0; d < 100; d++) {
    const dungeon = campaignDungeon(d);
    assert.equal(dungeon.floors.length, 10);
    let total = 0n;
    for (const [f, floor] of dungeon.floors.entries()) {
      const hp = floor.encounters.map((e) => e.hp);
      const expected = [10, 11, 12, 13, 15, 18, 23, 31, 44, f === 9 ? 400 : 200].map(
        (n) => (BigInt(n) * 357n ** BigInt(d) * 18n ** BigInt(f) + 10n ** BigInt(f) / 2n) / 10n ** BigInt(f),
      );
      assert.deepEqual(hp, expected);
      total += hp.reduce((a, b) => a + b);
    }
    assert.ok(total > 200000n * 357n ** BigInt(d));
  }
  const hp = campaignDungeon(99).floors[9].encounters[9].hp;
  assert.match(formatValue(hp), /e257$/);
  const p = { ...warrior(), dungeonIndex: 99, hp, weaponUpgrades: 770, prestigeUnlocked: true };
  const move = hit(p, 'ultimate');
  assert.ok(move.damage > 0n && move.damage < hp);
  assert.match(formatValue(upgradeCost(p)), /e\d+$/);
  const result = strike(p, hp + 500n);
  assert.equal(result.progress.essence, hp);
  const reborn = ascend(result.progress);
  assert.ok(reborn.prestigeBonus > BigInt(Number.MAX_SAFE_INTEGER));
  assert.deepEqual(reload(reborn), reborn);
  const base = 74270274n;
  const big = 10n ** 95n;
  assert.equal(echoesFor(base * big ** 5n), 150n * big);
  assert.equal(echoesFor(base * big ** 5n - 1n), 150n * big - 1n);
});
