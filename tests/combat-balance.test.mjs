import test from 'node:test';
import assert from 'node:assert/strict';
import {abilityCost,addCurse,addPoison,globalCooldownMs,nextAutoCast,poisonChance,resolveAttack,startCampaign,strike,migrateCampaign,serializeCampaign} from '../src/dungeon/progression.ts';
import {simulateOffline} from '../src/dungeon/offline.ts';
import {familiars,familiarOffer} from '../src/dungeon/familiars.ts';

const roll=()=>0.99;
const move=(p,id,now,automatic=false)=>resolveAttack(p,id,0,now,roll,automatic);
const save=p=>migrateCampaign(JSON.parse(serializeCampaign(p)));

test('manual and automatic casts share their resource clock; failures, attacks and Calm Mind leave it alone',()=>{
  for (const [job,skill,interval] of [['warrior','crush',800],['rogue','sinister',600],['wizard','fireball',1000]]) {
    const p={...startCampaign(1,1000,job,0),xp:1e8,rage:100,abilitySlots:[skill,'calmMind'],autoCastBySlot:{0:'available'}};
    assert.equal(globalCooldownMs(p,skill),interval);
    assert.equal(move({...p,rage:0},skill,0),null);
    const first=move(p,skill,100,true).progress;
    assert.equal(first.globalCooldownUntil,100+interval);
    assert.ok(move(first,'normal',101));
    assert.equal(nextAutoCast(first,99+interval),undefined);
    assert.equal(move(save(first),skill,99+interval),null);
    assert.ok(move(first,skill,100+interval));
    if(job==='wizard') {
      const calm=move({...first,rage:0},'calmMind',101).progress;
      assert.equal(calm.globalCooldownUntil,first.globalCooldownUntil);
      assert.equal(calm.rage,0);
      assert.equal(calm.cooldowns.calmMind,30101);
    }
  }
});
test('spell prices match spending at different mana capacities and at the Calm Mind boundary',()=>{
  for(const [mastery,price] of [[0,20],[10,30],[40,60]]) {
    const p=startCampaign(1,100,'wizard',0);
    p.attributes.abilityPower=mastery;
    for(const [now,expected] of [[7999,Math.round(price/2)],[8000,price]]) {
      const state={...p,rage:150,calmUntil:8000,manaTickAt:10000};
      assert.equal(abilityCost(state,'fireball',now),expected);
      assert.equal(move(state,'fireball',now).progress.rage,150-expected);
    }
  }
});
test('Poison carries fractional damage through save and refresh without moving the tick',()=>{
  for(const upgrades of [0,3,9]) {
    const initial={...startCampaign(),weaponUpgrades:upgrades};
    let p=addPoison(initial,1,0), total=0n;
    for(let t=1000;t<=15000;t+=1000){
      const result=move(p,'poison',t);
      total+=result.damage; p=save(result.progress);
    }
    assert.equal(total,2n**BigInt(upgrades));
    assert.equal(p.poison,undefined);
    const early=move(addPoison(initial,1,0),'poison',1000).progress;
    const refreshed=addPoison(early,1,1400);
    assert.equal(refreshed.poison.nextTick,2000);
    assert.equal(refreshed.poison.remainder,early.poison.remainder);
    assert.equal(refreshed.poison.until,16400);
  }
  for (const rank of [1,5,10,25,50,100]) {
    const p={...startCampaign(),equippedBlade:'rat',familiars:{rat:{level:1000,enhancements:[],bladeRank:rank}}};
    assert.equal(poisonChance(p),rank/100);
  }
});
test('offset Curses ramp independently, survive saves and pay both final ticks offline',()=>{
  const initial={...startCampaign(),weaponUpgrades:2,hp:100000n};
  const paired=addCurse(addCurse(initial,0),450);
  let p=save(paired), total=0n;
  for(let tick=1;tick<=9;tick++) {
    for(const offset of [0,450]) {
      const result=move(p,'curse',tick*2000+offset);
      assert.equal(result.damage,BigInt(2*tick));
      assert.equal(result.hits[0].source,'curse');
      total+=result.damage;p=result.progress;
    }
  }
  assert.deepEqual(p.curses,[]);
  assert.equal(total,180n);
  const away=simulateOffline(paired,0,18450,roll).progress;
  const baseline=simulateOffline(initial,0,18450,roll).progress;
  assert.equal(baseline.hp-away.hp,total);
  assert.deepEqual(strike(paired,paired.hp).progress.curses,[]);
});
test('new recruits contribute about a quarter of a developed neutral roster at each unlock',()=>{
  for(const recruit of familiars.slice(1)) {
    let priorDps=0n;
    for(const f of familiars.slice(0,recruit.index)) {
      let budget=recruit.unlockCost/BigInt(recruit.index), level=0, multiplier=1n;
      while(level<1000){
        const cost=familiarOffer(f,level,1,budget).cost;
        if(cost>budget) break;
        budget-=cost; level++;
        const upgrade=f.enhancements.find(e=>e.level===level);
        if(upgrade && upgrade.cost<=budget){ budget-=upgrade.cost; multiplier*=BigInt(upgrade.multiplier); }
      }
      priorDps+=BigInt(f.baseDps*level)*multiplier;
    }
    const share=recruit.baseDps/(recruit.baseDps+Number(priorDps));
    assert.ok(share>0.24 && share<0.26,recruit.name+' '+share);
  }
});
