import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessLevel, echoPowerUnits, permanentPower, prestigeLevel, prestigeThreshold } from '../src/dungeon/balance.ts';
import { campaignDungeon } from '../src/dungeon/definition.ts';
import { echoesFor, referenceEssence, runEarnings } from '../src/dungeon/echoes.ts';
import { startGear, changeGear, collect, slotUnlocked } from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { ascend, buyUpgrade, catchWisp, migrateCampaign, resolveAttack, serializeCampaign, startCampaign, strike } from '../src/dungeon/progression.ts';
import { talentPoints } from '../src/dungeon/talents.ts';

const reload = p => migrateCampaign(JSON.parse(serializeCampaign(p)));

test('sixth root is exact for all campaign budgets, including the final boss', () => {
  assert.equal(referenceEssence, 500272775n);
  let earned = 0n;
  for (let d = 0; d < 100; d++) {
    for (const floor of campaignDungeon(d).floors) {
      for (const enemy of floor.encounters) earned += enemy.hp;
    }
    const reward = BigInt(echoesFor(earned));
    const target = earned * 150n ** 6n;
    assert.ok(reward ** 6n * referenceEssence <= target);
    assert.ok((reward + 1n) ** 6n * referenceEssence > target);
  }
  assert.equal(prestigeLevel(echoesFor(earned)), 10);
  assert.equal(prestigeThreshold(11), undefined);
});

test('Rebirth opens exactly at 100 and spending, saving and rebirthing preserve the correct balances', () => {
  const required = (referenceEssence * 100n ** 6n + 150n ** 6n - 1n) / 150n ** 6n;
  const locked = strike({ ...startCampaign(), runEssence: required - 2n, essence: 10000n }, 1n).progress;
  assert.equal(locked.pendingPrestige, 99);
  assert.equal(ascend(locked), locked);
  const ready = buyUpgrade(strike(locked, 1n).progress, 'weapon');
  assert.ok(ready.essence < locked.essence);
  assert.equal(ready.pendingPrestige, 100);
  assert.equal(ready.prestigeUnlocked, true);
  assert.equal(ready.prestigeBonus, 0);
  const fresh = ascend(reload(ready));
  assert.equal(fresh.prestigeBonus, 100);
  assert.equal(fresh.runEssence, 0n);
  assert.equal(talentPoints(fresh), 0);
  const next = ascend(strike(fresh, 1n).progress);
  assert.equal(next.prestigeBonus, 100 + echoesFor(1n));
  assert.equal(next.prestigeUnlocked, true);
});

test('banked power applies once to weapon, inherited familiar damage, abilities, bleed and offline combat', () => {
  for (const n of [0,100,150,200,500,1000,10000,100000,1000000]) assert.equal(permanentPower(n), 1+n/100);
  const gear = changeGear(collect(startGear(1), { id:'ring/caller', scraps:0 }), 'equip', 'ring/caller');
  assert.equal(gear.equipped.ring, 'ring/caller');
  const p = { ...startCampaign(), gear, weaponUpgrades: 11, xp:100000, rage:100, hp:10n**20n,
    abilitySlots:['crush','rupture','bloodFrenzy'], familiars:{rat:{level:1, enhancements:[]}} };
  const hit = (state, action, time = 0) => resolveAttack(state, action, 1000, time, () => 1);
  const boosted = {...p, prestigeBonus:100};
  for (const action of ['normal','auto','ultimate','crush','rupture',{familiarHits:{rat:1}}]) {
    const base = hit(p,action).damage;
    assert.ok(base > 0n);
    assert.equal(hit(boosted,action).damage, 2n * base);
  }
  const bleed = state => hit(hit(state,'rupture').progress,'bleed',2000).damage;
  assert.equal(bleed(boosted),2n*bleed(p));
  const offline = state => simulateOffline(state, 0, 10000, () => 0.99).progress.runEssence;
  assert.ok(offline(p)>0n);
  assert.equal(offline(boosted),2n*offline(p));
  const huge = 10n ** 80n + 1n;
  assert.equal(hit({...p,weaponUpgrades:2,prestigeBonus:huge},'ultimate').damage,
    hit({...p,weaponUpgrades:2},'ultimate').damage * echoPowerUnits(huge) / 10000n);
});

test('migration retains old access and points, then grants only levels above the retained budget', () => {
  const old = {...startCampaign(3,3000), balanceVersion:17, gear:startGear(4), talents:{impact:2},
    runEssence:referenceEssence, pendingPrestige:10, prestigeUnlocked:true, aether:55};
  const p = reload(old);
  assert.deepEqual(reload(p),p);
  assert.equal(p.pendingPrestige,150);
  assert.equal(p.prestigeBonus,3000);
  assert.equal(p.gear.prestigeLevel,1);
  assert.equal(accessLevel(p.gear),4);
  assert.ok(slotUnlocked(p.gear,'ring2'));
  assert.equal(talentPoints(p),2);
  const again = ascend(p);
  assert.equal(again.aether,55);
  assert.equal(talentPoints(again),2);
  const bank = ascend({...again,...runEarnings(again,10n**120n)});
  assert.equal(bank.gear.prestigeLevel,10);
  assert.equal(talentPoints(bank),8);
  assert.equal(talentPoints(ascend({...bank,...runEarnings(bank,referenceEssence)})),8);
  assert.deepEqual(reload(bank),bank);
  assert.equal(reload({...startCampaign(),balanceVersion:17,prestigeUnlocked:true}).prestigeUnlocked,true);
});

test('offline strikes and Essence wisps can open Rebirth without banking rewards', () => {
  const p = {...startCampaign(), runEssence:43919694n, pendingPrestige:99};
  const away = simulateOffline(p,0,5000,() => 0.99);
  assert.ok(away.summary.prestige > 0);
  for (const next of [away.progress,catchWisp(p,'essence',1000)]) {
    assert.equal(next.prestigeUnlocked,true);
    assert.equal(next.pendingPrestige,echoesFor(next.runEssence));
    assert.equal(next.prestigeBonus,0);
    assert.equal(next.lifetime.prestiges,0);
  }
});

test('a single bank can unlock all implemented features, while potential alone grants nothing', () => {
  const p = startCampaign();
  const ready = {...p,...runEarnings(p,referenceEssence * 10000n ** 6n)};
  assert.equal(talentPoints(ready),0);
  assert.equal(slotUnlocked(ready.gear,'ring'),false);
  const banked = ascend(ready);
  assert.equal(banked.prestigeBonus,1500000);
  assert.equal(banked.gear.prestigeLevel,4);
  assert.equal(slotUnlocked(banked.gear,'ring'),true);
  assert.equal(slotUnlocked(banked.gear,'ring2'),true);
  assert.equal(talentPoints(banked),4);
  assert.equal(talentPoints(ascend({...banked,...runEarnings(banked,referenceEssence)})),4);
});

test('v23 saves rescale remaining HP once and recalculate only unbanked Echoes', () => {
  const bank = 10n ** 60n + 1n;
  const saved = {
    ...startCampaign(), balanceVersion: 23, dungeonIndex: 1, hp: 1785n,
    weaponUpgrades: 8, essence: 104n, runEssence: referenceEssence,
    prestigeBonus: bank, pendingPrestige: 219, prestigeUnlocked: true,
  };
  const next = reload(saved);
  assert.equal(next.hp, 5120n);
  assert.equal(next.weaponUpgrades, 8);
  assert.equal(next.essence, 104n);
  assert.equal(next.runEssence, referenceEssence);
  assert.equal(next.pendingPrestige, 150);
  assert.equal(next.prestigeBonus, bank);
  assert.deepEqual(reload(next), next);
  assert.equal(reload({...saved, hp: 0n}).hp, 0n);
  assert.equal(reload({...saved, hp: 3570n}).hp, 10240n);
});
