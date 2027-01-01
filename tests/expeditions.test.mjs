import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  natural, reserve, release, recall, accelerate, acceleration, activeJobs,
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
test('specialists have varied budgets, separate capped traits and increasing XP costs', () => {
  assert.deepEqual(
    Object.keys(natural),
    familiars.map((f) => f.id),
  );
  for (const values of Object.values(natural)) {
    assert.equal(
      values.reduce((a, b) => a + b),
      ({rat:12,wisp:13,golem:11,treant:14,skeleton:13,fae:15,demon:15,dragon:15})[Object.keys(natural).find(id=>natural[id]===values)],
    );
    assert.ok(values.every((v) => v <= 10 && v >= 0));
  }
  assert.equal(natural.rat[1], 5);
  for (let i = 1; i < 20; i++) assert.ok(xpNeeded(i) > xpNeeded(i - 1));
  const p = fresh();
  p.expeditions.roster.rat = award(undefined, 9999999);
  assert.ok(p.expeditions.roster.rat.rank > 20);
  assert.equal(unspent(p.expeditions.roster.rat), 30);
  let next = p;
  for (const k of traits) for (let i = 0; i < 12; i++) next = allocate(next, 'rat', k);
  assert.equal(unspent(next.expeditions.roster.rat), 0);
  assert.equal(
    Object.values(teamStats(next.expeditions.roster, ['rat'])).reduce((a, b) => a + b),
    42,
  );
});
test('three rolling tiers, reservation and replacement preserve the independent cycle', () => {
  const locked=startCampaign(1,0);assert.equal(refresh(locked,0),locked);
  const p=fresh(),b=p.expeditions;
  assert.equal(b.offers.length,3);
  assert.deepEqual(b.offers.map(m=>m.minutes),[10,60,480]);
  assert.deepEqual(roundtrip(p).expeditions,b);
  assert.equal(refresh(p,200),p);
  const [short,medium,long]=b.offers;
  const time=short.deadline;
  const accepted=dispatch(p,short.id,['rat'],time-1,()=>0);
  assert.equal(accepted.expeditions.offers.length,2);
  assert.equal(refresh(accepted,time-1),accepted);
  const updated=refresh(accepted,time,()=>.99);
  assert.equal(updated.expeditions.offers.find(m=>m.slot===0).minutes,30);
  assert.equal(updated.expeditions.offers.find(m=>m.slot===1).id,medium.id);
  assert.equal(updated.expeditions.offers.find(m=>m.slot===2).id,long.id);
  const reserved=reserve(p,short.id,time-1);
  const held=refresh(reserved,time+1,()=>.99);
  assert.equal(held.expeditions.offers.find(m=>m.slot===0).id,short.id);
  assert.equal(dispatch(held,short.id,['rat'],time+1,()=>0).expeditions.jobs.length,1);
  const released=release(held,time+1,()=>.99);
  assert.notEqual(released.expeditions.offers.find(m=>m.slot===0).id,short.id);
  assert.equal(released.expeditions.refill[0],held.expeditions.refill[0]);
  const {durations,multipliers}=expeditionRules;
  for(let i=1;i<durations.length;i++) assert.ok(multipliers[i]/durations[i]<multipliers[i-1]/durations[i-1]);
});
test('excess perception cannot replace strength, smaller teams earn more, failure only pays consolation XP', () => {
  const p = fresh(),
    m = p.expeditions.offers[0];
  m.needs = { Perception: 4, Strength: 6 };
  m.xp = 120;
  m.reward = { kind: 'aether', amount: 1 };
  assert.equal(successChance(m, {}, ['rat']), 16);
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
  m.needs = { Perception: 4 };
  m.xp = 120;
  m.reward = { kind: 'aether', amount: 2 };
  const sent = dispatch(p, m.id, ['rat'], 200);
  assert.ok(familiarCombatStats(p, 201).total > familiarCombatStats(sent, 201).total);
  assert.equal(familiarCombatStats(sent,201).rows[0].dps,0);
  assert.equal(
    buyUpgrade({ ...sent, essence: 1000n }, { familiar: 'rat', quantity: 1 }).familiars.rat.level,
    2,
  );
  const end = sent.expeditions.jobs[0].end;
  const reset = roundtrip(ascend(sent));
  assert.deepEqual(reset.familiars, {});
  assert.equal(dispatch(reset, other.id, ['rat'], end), reset);
  const unlocked = buyUpgrade({ ...reset, essence: 200n }, { familiar: 'rat', quantity: 1 });
  assert.equal(dispatch(unlocked, other.id, ['rat'], end - 1), unlocked);
  assert.ok(away(unlocked.expeditions, 'rat', end - 1));
  const again = dispatch(unlocked, other.id, ['rat'], end,()=>0);
  assert.equal(again.expeditions.jobs.length, 2);
  const trained = allocate(claim(again, m.id, end, 100n), 'rat', 'Strength');
  assert.equal(trained.aether, 2);
  const next = ascend({ ...trained, runEssence: 100000000n });
  assert.equal(next.expeditions.roster.rat.points.Strength, 1);
  assert.equal(next.expeditions.roster.rat.rank, 1);
  assert.equal(next.expeditions.jobs.length, 1);
});
test('Proficiency leaves unlock, level and enhancement costs unchanged', () => {
  const rat = familiars[0],
    p = fresh();
  p.expeditions.roster.rat = award(undefined, 9999999);
  assert.equal(familiarOffer(rat, 0, 1, 200n, 20).cost, 200n);
  assert.equal(familiarOffer(rat, 0, 10, rat.totals[10], 20).cost, rat.totals[10]);
  const offer = familiarOffer(rat, 1, 10, 99999n, 20);
  assert.equal(familiarOffer(rat, 1, 'max', offer.cost - 1n, 20).count, 8);
  const next = buyUpgrade({ ...p, essence: offer.cost }, { familiar: 'rat', quantity: 'max' });
  assert.equal(next.essence, 0n);
  assert.equal(next.familiars.rat.level, 10);
  const price = rat.enhancements[0].cost;
  assert.equal(buyUpgrade({ ...next, essence: price }, { familiar: 'rat', enhancement: 5 }).essence, 0n);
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
  assert.equal(combatAutoRage(enlightened, 0), 6);
  assert.equal(combatRageCapacity(enlightened, 0), 125);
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
  const g = collect(startGear(5), { id: items[0].id, scraps: 0 });
  g.runes.crimson = 30;
  const enchanted = changeGear(changeGear(g,'equip',items[0].id), { recipe: 'flurry' }, items[0].id);
  const removed = changeGear(enchanted, 'disenchant', items[0].id);
  assert.equal(removed.runes.crimson, 15);
  assert.equal(changeGear(removed, 'disenchant', items[0].id), removed);
});

test('claiming expedition Essence updates potential Echoes once', () => {
  const p = job(fresh(), 1, {kind:'essence', amount:100});
  const result = claim(p, 1, 100, 400272775n);
  assert.equal(result.runEssence, 500272775n);
  assert.equal(result.pendingPrestige, 15);
  assert.equal(claim(result, 1, 100, 400272775n), result);
});

test('saved scrap missions pay the boosted amount once',()=>{
  const p=job(fresh());
  const result=claim(p,1,100,0n);
  assert.equal(result.gear.scraps-p.gear.scraps,15);
  assert.equal(claim(result,1,100,0n),result);
});

test('away attacks stop, offline returns start a fresh cadence, and recall gives no XP',()=>{
  const base={...fresh(),prestigeBonus:0,hp:10n**14n,familiars:{rat:pets.rat}};
  const mission=base.expeditions.offers[0];mission.needs={Perception:1};
  const sent=dispatch(base,mission.id,['rat'],100,()=>0);
  const end=sent.expeditions.jobs[0].end;
  const move=resolveAttack(sent,{familiarHits:{rat:5}},0,101,()=>.99);
  assert.equal(move,null);
  assert.equal(familiarCombatStats(sent,end-1).total,0);
  assert.ok(familiarCombatStats(sent,end).total>0);
  const quiet={...sent,familiars:{}};
  const elapsed=end+4000;
  const without=simulateOffline(quiet,100,elapsed,()=>.99).progress;
  const withRat=simulateOffline(sent,100,elapsed,()=>.99).progress;
  assert.equal(without.hp-withRat.hp,4n);
  const recalled=recall(sent,mission.id,300);
  assert.equal(away(recalled.expeditions,'rat',300),undefined);
  assert.equal(recalled.expeditions.jobs[0].abandoned,true);
  const done=claim(recalled,mission.id,300,100n);
  assert.equal(done.expeditions.roster.rat,undefined);
  assert.equal(done.aether,base.aether);
});
test('three active trips max; shard acceleration never reduces more than half and does not reroll',()=>{
  let p=fresh();
  const offers=p.expeditions.offers;
  p=dispatch(p,offers[0].id,['rat'],200,()=>0);
  p=dispatch(p,offers[1].id,['wisp'],200,()=>0);
  p=dispatch(p,offers[2].id,['golem'],200,()=>0);
  const medium=p.expeditions.jobs[1],long=p.expeditions.jobs[2];
  assert.equal(activeJobs(p.expeditions,200).length,3);
  const filled=refresh(p,offers[0].deadline,()=>0);
  assert.equal(dispatch(filled,filled.expeditions.offers[0].id,['treant'],offers[0].deadline),filled);
  const sped=accelerate(p,medium.id,201);
  assert.equal(sped.expeditions.jobs[1].end,medium.end-30*minute);
  assert.equal(sped.expeditions.jobs[1].success,medium.success);
  assert.equal(acceleration(sped.expeditions.jobs[1],201),0);
  assert.equal(accelerate(sped,offers[0].id,201),sped);
  assert.equal(acceleration(long,201),30*minute);
  assert.equal(successChance({needs:{Strength:1}}, {}, ['golem']),100);
});
