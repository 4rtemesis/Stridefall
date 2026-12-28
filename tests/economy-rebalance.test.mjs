import assert from 'node:assert/strict';
import test from 'node:test';
import { nextPrestigeMilestone, addEchoes } from '../src/dungeon/balance.ts';
import { changeGear, collect } from '../src/dungeon/equipment.ts';
import { bladeEffect } from '../src/dungeon/familiars.ts';
import { startCampaign, attackDamage, resolveAttack, strike, combatInterval, criticalMultiplier, buyUpgrade, resourceTick, combatRageCapacity, serializeCampaign, migrateCampaign } from '../src/dungeon/progression.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';

test('rebirth preview starts the next milestone at the projected bank, including skipped levels and the cap', () => {
  assert.deepEqual(nextPrestigeMilestone(addEchoes(900,100)), {level:2,next:10000,remaining:9000n,percent:0});
  assert.deepEqual(nextPrestigeMilestone(addEchoes(900,4600)), {level:2,next:10000,remaining:4500n,percent:50});
  assert.equal(nextPrestigeMilestone(addEchoes(50,99950)).level,4);
  assert.equal(nextPrestigeMilestone(10n**20n),undefined);
});

const armed = (id, rank = 1) => ({
  ...startCampaign(), weaponUpgrades: 10, hp: 10n**50n, equippedBlade: id,
  familiars: { [id]: { level: 100 * rank, blade: true, bladeRank: rank, enhancements: [] } },
});
const move = (p, action, roll = 1, time = 0) => resolveAttack(p, action, 0, time, () => roll);
test('twelve hours of guaranteed offline poison match the sum of individual ticks', () => {
  const p = armed('rat', 10);
  p.attributes = {...p.attributes, critical: 99};
  const end = 12 * 60 * 60 * 1000;
  let expected = 0n;
  for (let time = 3000; time <= end; time += 1000) {
    const stacks = BigInt(Math.floor((time - 1) / 2000));
    expected += (stacks * 1024n * 10n + 50n) / 100n;
  }
  const withPoison = simulateOffline(p, 0, end, () => 0.99).progress;
  const baseline = simulateOffline({...p, equippedBlade: undefined}, 0, end, () => 0.99).progress;
  assert.equal(baseline.hp - withPoison.hp, expected);
  assert.equal(withPoison.poison.stacks, end / 2000);
});
test('equipped blade determines the sole effect; purchasing and switching never grant passive damage', () => {
  const p = armed('golem',2);
  assert.equal(attackDamage(p),1229n);
  const withRat = {...p,familiars:{...p.familiars,rat:armed('rat').familiars.rat}};
  const swapped = buyUpgrade(withRat,{familiar:'rat',equipBlade:true});
  assert.equal(bladeEffect(swapped,'golem'),0);
  assert.equal(attackDamage(swapped),1024n);
  const unequipped = buyUpgrade(swapped,{familiar:'rat',equipBlade:false});
  assert.equal(bladeEffect(unequipped,'rat'),0);
  assert.equal(unequipped.familiars.golem.bladeRank,2);
  assert.equal(attackDamage(migrateCampaign(JSON.parse(serializeCampaign(unequipped)))),1024n);
});

test('specialist blades affect their own attack, target, speed, critical or resource channel', () => {
  const wisp = armed('wisp',2);
  assert.equal(move(wisp,'normal').progress.rage,1.2);
  assert.equal(move(wisp,'auto').progress.rage,1.2);
  assert.equal(resourceTick('wizard',5,wisp).amount,18);
  assert.equal(resourceTick('rogue',0,wisp).amount,24);
  assert.equal(combatRageCapacity(wisp),combatRageCapacity({...wisp,equippedBlade:undefined}));
  const thorn = armed('treant',3);
  const pets = {familiarHits:{treant:1}};
  assert.equal(move(thorn,pets).damage*10n,move({...thorn,equippedBlade:undefined},pets).damage*13n);
  assert.equal(attackDamage(thorn),1024n);
  const bone = armed('skeleton');
  assert.equal(criticalMultiplier(bone),10.5);
  assert.equal(criticalMultiplier(bone,0,0,2),21);
  const assassin = ['helmet','chestguard','legguards','boots'].reduce((gear,slot) => {
    const id = 'epic/'+slot+'/assassin';
    return changeGear(collect(gear,{id,scraps:0}),'equip',id);
  },bone.gear);
  assert.equal(criticalMultiplier({...bone,gear:assassin}),15.5);
  assert.equal(move({...bone,rage:100},'crush',0).damage,107520n);
  assert.equal(combatInterval(armed('fae',5),0),2000/1.5);
  const demon = armed('demon');
  assert.equal(move({...demon,rage:50},'auto').damage,1126n);
  assert.equal(move({...demon,rage:100},'auto').damage,1229n);
  assert.equal(move({...demon,rage:100},'normal').damage,1024n);
  for (const floorId of ['1','10']) {
    const elite = {...armed('dragon'),floorId,encounterId:'10'};
    const ordinary = {...elite,encounterId:'1'};
    for (const action of ['normal','auto',{familiarHits:{dragon:1}}]) {
      assert.equal(move(elite,action).damage*4n,move({...elite,equippedBlade:undefined},action).damage*5n);
      assert.equal(move(ordinary,action).damage,move({...ordinary,equippedBlade:undefined},action).damage);
    }
  }
});

test('poison refreshes stacks, respects immunity, cannot reapply from ticks, and expires on a switch', () => {
  const p = armed('rat',15);
  const first = move(p,'normal',0.25,1000).progress;
  assert.equal(first.poison.stacks,2);
  const second = move(first,'auto',0.75,1500).progress;
  assert.equal(second.poison.stacks,3);
  assert.equal(second.poison.until,4500);
  assert.equal(second.poison.nextTick,2000);
  const tick = move(second,'poison',0,2000);
  assert.equal(tick.damage,307n);
  assert.equal(tick.progress.poison.stacks,3);
  assert.equal(move(tick.progress,'poison',0,5000).progress.poison,undefined);
  assert.equal(buyUpgrade(second,{familiar:'rat',equipBlade:false}).poison,undefined);
  const immune = {...p,dungeonIndex:4};
  assert.equal(move(immune,'normal',0).progress.poison,undefined);
});

test('offline batches match passive combat for each equipped blade', () => {
  for (const id of ['rat','wisp','golem','treant','skeleton','fae','demon','dragon']) {
    const initial = {...armed(id,10),encounterId:'10'};
    let p = initial;
    const period = combatInterval(p,0);
    const petPeriod = {rat:2,wisp:3,golem:8,treant:5,skeleton:4,fae:4,demon:6,dragon:10}[id];
    let auto = period, pet = petPeriod;
    while (Math.min(auto,pet,p.poison ? Math.min(p.poison.nextTick,p.poison.until) : Infinity) <= 10000) {
      const poison = p.poison ? Math.min(p.poison.nextTick,p.poison.until) : Infinity;
      const time = Math.min(auto,pet,poison);
      const actions = [];
      if (time === poison) actions.push('poison');
      if (time === auto) { actions.push('auto'); auto += period; }
      if (time === pet) { actions.push({familiarHits:{[id]:1}}); pet += petPeriod; }
      for (const action of actions) {
        const hit = move(p,action,0.99,time);
        if (hit) p = strike(hit.progress, hit.damage,false,time).progress;
      }
    }
    const offline = simulateOffline(initial,0,10000,()=>0.99).progress;
    assert.equal(offline.hp,p.hp,id);
    assert.ok(Math.abs(offline.rage-p.rage)<1e-8,id);
    assert.deepEqual(offline.poison,p.poison,id);
  }
});
