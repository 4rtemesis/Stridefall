import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  natural,
  traits,
  teamStats,
  allocate,
  award,
  xpNeeded,
  unspent,
  successChance,
  share,
  refresh,
  dispatch,
  claim,
  away,
  expeditionRules,
  minute,
  buffs,
  buffValue,
} from '../src/dungeon/expeditions.ts';
import { familiars, familiarOffer } from '../src/dungeon/familiars.ts';
import { changeGear, collect, slotUnlocked, startGear, items } from '../src/dungeon/equipment.ts';
import { talentPoints, canLearn } from '../src/dungeon/talents.ts';
import {
  startCampaign,
  buyUpgrade,
  resolveAttack,
  ascend,
  serializeCampaign,
  migrateCampaign,
  familiarCombatStats,
  attackDamage,
  ultimateDamage,
  combatRageCapacity,
  combatAutoRage,
  criticalChance,
  currentEncounter,
  strike,
} from '../src/dungeon/progression.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
const roundtrip = (p) => migrateCampaign(JSON.parse(serializeCampaign(p)));
const pets = Object.fromEntries(familiars.map((f) => [f.id, { level: 1, enhancements: [] }]));
const fresh = () =>
  refresh(
    { ...startCampaign(1, 1000000), familiars: pets, prestigeUnlocked: true, runEssence: 100000000n },
    100,
    () => 0,
  );
function job(p, id = 1, reward = { kind: 'scraps', amount: 10 }, success = true) {
  const m = {
    ...p.expeditions.offers[0],
    id,
    team: ['rat'],
    xp: 120,
    start: 0,
    end: 100,
    chance: 75,
    success,
    reward,
  };
  return { ...p, expeditions: { ...p.expeditions, jobs: [...p.expeditions.jobs, m] } };
}
test('specialists have equal budgets, separate capped traits and increasing XP costs', () => {
  assert.deepEqual(
    Object.keys(natural),
    familiars.map((f) => f.id),
  );
  for (const values of Object.values(natural)) {
    assert.equal(
      values.reduce((a, b) => a + b),
      25,
    );
    assert.ok(values.every((v) => v <= 10 && v >= 0));
  }
  assert.equal(natural.rat[3], 10);
  for (let i = 1; i < 20; i++) assert.ok(xpNeeded(i) > xpNeeded(i - 1));
  const p = fresh();
  p.expeditions.roster.rat = award(undefined, 9999999);
  assert.equal(p.expeditions.roster.rat.rank, 20);
  assert.equal(unspent(p.expeditions.roster.rat), 10);
  assert.equal(allocate(p, 'rat', 'Stealth'), p);
  let next = p;
  for (const k of traits) for (let i = 0; i < 12; i++) next = allocate(next, 'rat', k);
  assert.equal(unspent(next.expeditions.roster.rat), 0);
  assert.equal(
    Object.values(teamStats(next.expeditions.roster, ['rat'])).reduce((a, b) => a + b),
    35,
  );
});
test('board saves deadline, duration and difficulty separately and replaces only expired offers', () => {
  const locked = startCampaign(1, 100000);
  assert.equal(refresh(locked, 0), locked);
  const p = fresh(),
    b = p.expeditions;
  assert.equal(b.offers.length, 5);
  assert.equal(new Set(b.offers.map((m) => m.name)).size, 5);
  assert.deepEqual(roundtrip(p).expeditions, b);
  assert.equal(refresh(p, 200), p);
  b.offers[1].deadline = 201;
  const updated = refresh(p, 201, () => 0.99);
  assert.equal(updated.expeditions.offers.find((o) => o.slot === 1).minutes, 1440);
  assert.equal(updated.expeditions.offers.find((o) => o.slot === 1).xp, 75 * b.offers[1].xp);
  assert.equal(updated.expeditions.offers[0].id, b.offers[0].id);
  assert.equal(dispatch(p, b.offers[1].id, ['rat'], 201), p);
  const { durations, multipliers } = expeditionRules;
  for (let i = 1; i < durations.length; i++) {
    assert.ok(multipliers[i] > multipliers[i - 1]);
    assert.ok(multipliers[i] / durations[i] < multipliers[i - 1] / durations[i - 1]);
  }
});
test('excess stealth cannot replace strength, smaller teams earn more, failure only pays consolation XP', () => {
  const p = fresh(),
    m = p.expeditions.offers[0];
  m.needs = { Stealth: 5, Strength: 8 };
  m.xp = 120;
  m.reward = { kind: 'aether', amount: 1 };
  assert.equal(successChance(m, {}, ['rat']), 25);
  assert.equal(successChance(m, {}, ['rat', 'golem']), 100);
  assert.deepEqual(
    [1, 2, 3].map((n) => share(m, n, true)),
    [120, 60, 40],
  );
  for (const t of [[], ['rat', 'rat'], ['rat', 'golem', 'dragon', 'wisp']])
    assert.equal(dispatch(p, m.id, t, 200), p);
  const sent = dispatch(p, m.id, ['rat'], 200, () => 0.9);
  const end = sent.expeditions.jobs[0].end;
  assert.equal(claim(sent, m.id, end - 1, 100n), sent);
  const done = claim(roundtrip(sent), m.id, end, 100n);
  assert.equal(done.aether, 0);
  assert.equal(done.expeditions.roster.rat.xp, 30);
  assert.equal(done.expeditions.roster.golem, undefined);
  assert.equal(claim(done, m.id, end, 100n), done);
});
test('rebirth keeps jobs and training, locks combat purchases, and frees a returned team before claim', () => {
  const p = fresh(),
    [m, other] = p.expeditions.offers;
  m.needs = { Stealth: 5 };
  m.xp = 120;
  m.reward = { kind: 'aether', amount: 2 };
  const sent = dispatch(p, m.id, ['rat'], 200);
  assert.equal(familiarCombatStats(p, 201).total, familiarCombatStats(sent, 201).total);
  assert.equal(
    buyUpgrade({ ...sent, essence: 1000n }, { familiar: 'rat', quantity: 1 }).familiars.rat.level,
    2,
  );
  const end = sent.expeditions.jobs[0].end;
  const reset = roundtrip(ascend(sent));
  assert.deepEqual(reset.familiars, {});
  assert.equal(dispatch(reset, other.id, ['rat'], end), reset);
  const unlocked = buyUpgrade({ ...reset, essence: 100n }, { familiar: 'rat', quantity: 1 });
  assert.equal(dispatch(unlocked, other.id, ['rat'], end - 1), unlocked);
  assert.ok(away(unlocked.expeditions, 'rat', end - 1));
  const again = dispatch(unlocked, other.id, ['rat'], end);
  assert.equal(again.expeditions.jobs.length, 2);
  const trained = allocate(claim(again, m.id, end, 100n), 'rat', 'Strength');
  assert.equal(trained.aether, 2);
  const next = ascend({ ...trained, runEssence: 100000000n });
  assert.equal(next.expeditions.roster.rat.points.Strength, 1);
  assert.equal(next.expeditions.roster.rat.rank, 1);
  assert.equal(next.expeditions.jobs.length, 1);
});
test('discounts exclude unlocks and enhancements, and Max respects the actual discounted price', () => {
  const rat = familiars[0],
    p = fresh();
  p.expeditions.roster.rat = award(undefined, 9999999);
  assert.equal(familiarOffer(rat, 0, 1, 100n, 20).cost, 100n);
  assert.equal(familiarOffer(rat, 0, 10, 100n, 20).cost, 100n + ((rat.totals[10] - 100n) * 8n) / 10n);
  const offer = familiarOffer(rat, 1, 10, 99999n, 20);
  assert.equal(familiarOffer(rat, 1, 'max', offer.cost - 1n, 20).count, 8);
  const next = buyUpgrade({ ...p, essence: offer.cost }, { familiar: 'rat', quantity: 'max' });
  assert.equal(next.essence, 0n);
  assert.equal(next.familiars.rat.level, 10);
  const price = rat.enhancements[0].cost;
  assert.equal(buyUpgrade({ ...next, essence: price }, { familiar: 'rat', enhancement: 10 }).essence, 0n);
});
test('rank 1 contributes fractional damage even on tiny hits and matches offline totals', () => {
  const p = { ...fresh(), prestigeBonus: 0, hp: 99999n, familiars: { rat: pets.rat } };
  p.expeditions.roster.rat = award(undefined, 120);
  assert.equal(familiarCombatStats(p, 0).total, 1.05);
  assert.equal(resolveAttack(p, { familiarHits: { rat: 10 } }, 0, 0).damage, 21n);
  const sim = simulateOffline(p, 0, 60000, () => 0.99);
  assert.equal(sim.summary.essence, 93n);
  assert.equal(sim.progress.offlineDamageRemainder, 0);
});
test('buff clocks start on claim and stack duration only, then reset on rebirth', () => {
  let p = fresh();
  for (const [i, b] of Object.keys(buffs).entries()) {
    p = claim(job(p, 10 + i, { kind: 'buff', buff: b, amount: 5 }), 10 + i, 900000, 100n);
    assert.equal(buffValue(p, b, 900001), buffs[b][1]);
  }
  const again = claim(job(p, 31, { kind: 'buff', buff: 'wisdom', amount: 5 }), 31, 900100, 100n);
  assert.equal(again.expeditionBuffs.wisdom, 900000 + 10 * minute);
  assert.equal(buffValue(again, 'wisdom', 900200), 50);
  assert.equal(buffValue(again, 'fury', 1200000), 0);
  assert.equal(ascend(again).expeditionBuffs, undefined);
});
test('run buffs affect the intended attacks, XP and Essence and expire cleanly', () => {
  const p = {
    ...startCampaign(),
    hp: 10000n,
    weaponUpgrades: 10,
    rage: 100,
    xp: 1e6,
    abilitySlots: ['crush'],
    familiars: { rat: pets.rat },
  };
  const boost = {
    ...p,
    expeditionBuffs: {
      fury: 5000,
      empowerment: 5000,
      wanderer: 5000,
      companionship: 5000,
      prosperity: 5000,
      wisdom: 5000,
    },
  };
  const hit = (action) => resolveAttack(boost, action, 1000, 0, () => 0.99).damage;
  assert.equal(hit('normal'), 2048n);
  assert.equal(hit('auto'), 1024n);
  assert.equal(hit('crush'), 15360n);
  assert.equal(ultimateDamage(boost, 100), 15360000n);
  assert.equal(familiarCombatStats(boost, 0).total, 1.5);
  assert.equal(strike(boost, 100n, false, 0).progress.essence, 150n);
  assert.equal(strike(boost, boost.hp, false, 0).defeated.xp, Math.round(currentEncounter(p).enemy.xp * 1.5));
  assert.equal(attackDamage(boost, 5000), 1024n);
  const enlightened = {
    ...p,
    rage: 150,
    attributes: { ...p.attributes, haste: 20 },
    expeditionBuffs: { enlightenment: 5000 },
  };
  assert.equal(combatAutoRage(enlightened, 0), 3.5);
  assert.equal(combatRageCapacity(enlightened, 0), 150);
  assert.equal(criticalChance(enlightened, 0), 6);
  assert.equal(resolveAttack(enlightened, 'auto', 0, 5000).progress.rage, 100);
  assert.equal(combatAutoRage(enlightened, 5000), 1);
});
test('offline splits two Haste windows and companion and Essence buffs without casting', () => {
  const p = {
    ...startCampaign(),
    hp: 9999999n,
    weaponUpgrades: 8,
    familiars: { rat: pets.rat },
    wisps: { attributes: 4000 },
    expeditionBuffs: { enlightenment: 8000, companionship: 6000, prosperity: 7000 },
    xp: 1000000,
    rage: 100,
    abilitySlots: ['crush'],
    autoCastBySlot: { 0: 'available' },
  };
  const sim = simulateOffline(p, 0, 20000, () => 0.99);
  // 3 autos before 4s, 3 before 8s, then 7. Ten Rat hits at 2s intervals.
  assert.equal(sim.progress.rage, 100);
  assert.deepEqual(sim.progress.cooldowns, {});
  assert.equal(sim.progress.lifetime.damage, (3n * 512n + 3n * 384n + 7n * 256n + 6n + 4n + 3n + 14n));
  assert.ok(sim.summary.essence > sim.progress.lifetime.damage);
});
test('legacy slot migration, talent budgets, HP conversion and disenchanting preserve purchases', () => {
  const p = { ...startCampaign(1, 100), balanceVersion: 15, gear: startGear(2), dungeonIndex: 10 };
  const e = currentEncounter(p).enemy;
  const saved = roundtrip({ ...p, hp: e.version15Hp / 2n });
  assert.equal(saved.hp, (e.hp + 1n) / 2n);
  assert.equal(slotUnlocked(saved.gear, 'ring2'), true);
  assert.equal(slotUnlocked(startGear(2), 'ring2'), false);
  assert.equal(talentPoints(saved), 2);
  assert.equal(canLearn(saved, 'overflow'), false);
  const g = collect(startGear(2), { id: items[0].id, scraps: 0 });
  g.runes.crimson = 20;
  const enchanted = changeGear(g, { recipe: 'berserking' }, items[0].id);
  const removed = changeGear(enchanted, 'disenchant', items[0].id);
  assert.equal(removed.runes.crimson, 10);
  assert.equal(changeGear(removed, 'disenchant', items[0].id), removed);
});

test('claiming expedition Essence updates potential Echoes once', () => {
  const p = job(fresh(), 1, {kind:'essence', amount:100});
  const result = claim(p, 1, 100, 400272775n);
  assert.equal(result.runEssence, 500272775n);
  assert.equal(result.pendingPrestige, 150);
  assert.equal(claim(result, 1, 100, 400272775n), result);
});

test('saved scrap missions pay the boosted amount once',()=>{
  const p=job(fresh());
  const result=claim(p,1,100,0n);
  assert.equal(result.gear.scraps-p.gear.scraps,15);
  assert.equal(claim(result,1,100,0n),result);
});
