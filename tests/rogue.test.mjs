import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityReady, ascend, buyUpgrade, classAbilities, combatInterval, combatRageCapacity, currentEncounter, energyRate, migrateCampaign, nextAutoCast, resolveAttack, serializeCampaign, startCampaign, strike, weaponType } from '../src/dungeon/progression.ts';
import { classAvailable } from '../src/dungeon/classes.ts';
import { expeditionsUnlocked, generate, newBoard, refresh } from '../src/dungeon/expeditions.ts';
import { slotUnlocked, startGear } from '../src/dungeon/equipment.ts';
import { characterBuffs } from '../src/dungeon/buffs.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';

function rogue(extra={}) {
  return {...startCampaign(1,10000,'rogue',0),prestigeBonus:0,xp:1e8,weaponUpgrades:4,...extra};
}
const hit=(p,id,now=0,roll=1)=>resolveAttack(p,id,0,now,()=>roll);
const cast=(p,id,now=0,roll=1)=>hit({...p,globalCooldownUntil:0,abilitySlots:[id]},id,now,roll);
const reload=p=>migrateCampaign(JSON.parse(serializeCampaign(p)));

test('prestige 0–6 gates classes, expeditions and both rings independently; legacy rights survive rebirth',()=>{
  const banks=[0,100,1000,10000,100000,1000000,10000000];
  banks.forEach((bank,i)=>{
    const p=startCampaign(1,bank);
    assert.equal(classAvailable(p,'rogue',bank),i>=2);
    assert.equal(expeditionsUnlocked(p.gear),i>=5);
    assert.equal(slotUnlocked(p.gear,'ring'),i>=4);
    assert.equal(slotUnlocked(p.gear,'ring2'),i>=6);
  });
  const old=reload({...startCampaign(1,1000),classId:undefined,balanceVersion:28,gear:{...startGear(1),retainedLevel:4},talents:{impact:3},rhythmSince:[1],aether:42});
  assert.equal(old.classId,'warrior');
  assert.equal(old.aether,42);assert.equal(old.talents,undefined);assert.equal(old.rhythmSince,undefined);
  assert.ok(slotUnlocked(old.gear,'ring2') && expeditionsUnlocked(old.gear));
  assert.equal(classAvailable(old,'rogue',1000),true);
  assert.deepEqual(reload(old),old);
  const p={...old,prestigeBonus:9950,prestigeUnlocked:true,runEssence:100000000n};
  const next=ascend(p,'rogue',1234);
  assert.equal(next.classId,'rogue');assert.equal(next.rage,100);
  assert.deepEqual(next.abilitySlots,[null,null,'sinister',null,null]);
  assert.ok(slotUnlocked(next.gear,'ring2'));
  assert.deepEqual(reload(next).abilitySlots,next.abilitySlots);
  assert.equal(classAbilities('rogue').length,9);
  assert.equal(weaponType(next),'sharp');
});

test('Spirit, Mastery, Wisp and Adrenaline affect energy once; basic attacks always work at zero',()=>{
  const base=rogue({rage:0}), p={...base,attributes:{...base.attributes,autoRage:5,abilityPower:4}};
  assert.equal(combatRageCapacity(p,0),108);assert.equal(energyRate(p,0),15);
  for(const id of ['auto','normal']){
    const move=hit(p,id);assert.equal(move.progress.rage,0);assert.equal(move.damage,16n);
  }
  assert.equal(cast(p,'sinister'),null);
  const specialist={...p,rage:50,attributes:{...p.attributes,autoRage:50}};
  assert.equal(cast(specialist,'ambush').progress.rage,0);
  const wisp={...p,equippedBlade:'wisp',familiars:{wisp:{level:200,blade:true,bladeRank:2,enhancements:[]}}};
  const rushed=cast(wisp,'adrenaline').progress;
  assert.ok(Math.abs(energyRate(rushed,1)-43.2)<1e-8);assert.equal(energyRate(rushed,15000),18);
  assert.ok(Math.abs(hit(rushed,'energyTick',2000).progress.rage-86.4)<1e-8);
  assert.equal(hit(rushed,'energyTick',90000).progress.rage,108);
  assert.equal(cast({...p,rage:100},'sinister').damage,224n);
});

test('Mark, Death Mark and Relentless restore exactly three marks and one refund per consumption',()=>{
  let p=cast(rogue(),'deathMark').progress;
  p=cast(p,'relentless').progress;
  assert.equal(p.rage,40);
  for(const charges of [2,1,0,undefined]) {
    const before={...p,rage:60};
    const hit=cast(before,'eviscerate');
    assert.equal(hit.damage,960n);assert.equal(hit.progress.rage,40);
    assert.equal(hit.progress.mark?.reapplications,charges);
    p=hit.progress;
  }
  assert.equal(cast(p,'eviscerate').damage,480n);
  const marked=cast(rogue(),'sinister').progress;
  assert.deepEqual(cast(marked,'sinister').progress.mark,marked.mark);
  assert.deepEqual(hit(marked,'normal').progress.mark,marked.mark);
  assert.equal(strike(marked,marked.hp).progress.mark,undefined);
});

test('Ambush requires 90% HP, Cold Blood only affects the next damaging ability and preserves supercrits',()=>{
  const p=rogue(), hp=currentEncounter(p).enemy.hp;
  const healthy={...p,hp:hp*9n/10n};
  assert.equal(cast({...healthy,hp:healthy.hp-1n},'ambush'),null);
  assert.equal(cast({...healthy,rage:49},'ambush'),null);
  assert.equal(cast(healthy,'ambush').damage,1600n);
  const armed=cast(healthy,'coldBlood').progress;
  assert.equal(hit(armed,'auto').progress.coldBloodReady,true);
  const marked=cast(armed,'deathMark').progress;
  assert.equal(cast(marked,'eviscerate').damage,9600n);
  assert.equal(cast(marked,'eviscerate').progress.coldBloodReady,false);
  const precise={...marked,attributes:{...p.attributes,critical:120}};
  assert.equal(cast(precise,'eviscerate',0,0).supercrit,true);
  assert.equal(cast(marked,'slice').progress.coldBloodReady,true);
});

test('Shiv shares Poison with the blade; passive offline hits preserve Mark as existing Shiv stacks tick',()=>{
  const p=rogue({hp:100000000n});
  const plain=cast(p,'shiv').progress;
  assert.equal(plain.poison.stacks,2);
  const marked=cast(p,'sinister').progress;
  const shiv=cast(marked,'shiv').progress;
  assert.equal(shiv.poison.stacks,4);assert.equal(shiv.mark,undefined);
  const immune=cast({...p,dungeonIndex:4},'shiv').progress;
  assert.equal(immune.poison,undefined);
  const rat={...shiv,equippedBlade:'rat',familiars:{rat:{level:1000,blade:true,bladeRank:10,enhancements:[]}}};
  assert.equal(hit(rat,'normal').progress.poison.stacks,4);
  const mixed=hit(rat,'auto',0,0.05).progress;
  assert.equal(mixed.poison.stacks,5);
  const unequipped=buyUpgrade(reload(mixed),{familiar:'rat',equipBlade:false});
  assert.equal(unequipped.poison.stacks,4);
  assert.equal(unequipped.poison.base,64n);
  const away={...shiv,mark:{reapplications:2},rage:0,offlineSince:0};
  const passive=simulateOffline(away,0,6000,()=>1).progress;
  assert.deepEqual(passive.mark,away.mark);assert.equal(passive.rage,60);
  assert.equal(away.hp-passive.hp,73n);
  assert.equal(resolveAttack(away,'shiv',0,0),null);
});

test('Slice refreshes without stacking, tracks the real expiry and consumes Mark only when present',()=>{
  const p=rogue();
  const normal=cast(p,'slice').progress;
  assert.equal(normal.sliceUntil,15000);assert.equal(combatInterval(normal,0),2000/1.5);
  const marked=cast(normal,'sinister',1000).progress;
  const refreshed=cast(marked,'slice',2000).progress;
  assert.equal(refreshed.sliceUntil,32000);assert.equal(combatInterval(refreshed,2000),2000/1.5);
  assert.equal(combatInterval(refreshed,32000),2000);
  assert.equal(characterBuffs(refreshed,2000).find(b=>b.name==='Slice and Dice').duration,30000);
});

test('autocast uses equipped and enabled slots, prefers openings, saves Cold Blood, and respects Energy',()=>{
  const p=rogue({abilitySlots:['sinister','eviscerate','coldBlood','ambush','slice'],autoCastBySlot:{0:'available',1:'available',2:'available',3:'available',4:'available'}});
  assert.equal(nextAutoCast(p,0),'ambush');
  const low={...p,hp:1n};
  assert.equal(nextAutoCast(low,0),'sinister');
  const marked={...low,mark:{reapplications:0}};
  assert.equal(nextAutoCast(marked,0),'coldBlood');
  const ready=hit(marked,'coldBlood').progress;
  assert.equal(nextAutoCast(ready,600),'eviscerate');
  assert.equal(nextAutoCast({...ready,rage:0},0),undefined);
  assert.equal(nextAutoCast({...ready,offlineSince:0},0),undefined);
  assert.equal(abilityReady({...p,xp:0},'ambush',0),false);
});

test('expedition generation filters enchanting rewards and replaces obsolete offers without cancelling dispatched jobs',()=>{
  const make=(level)=>({...rogue(),gear:startGear(level)});
  const kinds=level=>new Set(Array.from({length:200},(_,i)=>generate(make(level),newBoard(),2,0,()=>i/200).reward.kind));
  for(const level of [1,2]) {assert.ok(!kinds(level).has('dust'));assert.ok(!kinds(level).has('shards'));}
  assert.ok(kinds(5).has('dust'));assert.ok(kinds(5).has('shards'));
  const previous=generate(make(5),newBoard(),0,0,()=>0.99);
  const board={...newBoard(),offers:[{...previous,reward:{kind:'shards',amount:1}}],jobs:[{id:123,end:10000}]};
  const restored=refresh({...make(2),gear:{...startGear(2),retainedExpeditions:true},expeditions:board},10,()=>0).expeditions;
  assert.ok(restored.offers.every(m=>!['dust','shards'].includes(m.reward.kind)));
  assert.deepEqual(restored.jobs,board.jobs);
});

test('Mastery scales Rogue utility and rounded poison applications with stable cast snapshots',()=>{
  const base=rogue(),p={...base,attributes:{...base.attributes,abilityPower:10},rage:100};
  const sliced=cast(p,'slice').progress;
  assert.equal(sliced.slicePower,2);
  assert.equal(combatInterval(sliced,1),combatInterval(p,1)/2);
  const shiv=cast(p,'shiv').progress;
  assert.equal(shiv.poison.stacks,4);
  const mark=cast(p,'deathMark').progress;
  assert.equal(mark.mark.reapplications,6);
  const rushed=cast(p,'adrenaline').progress;
  assert.equal(energyRate(rushed,1),energyRate(p,1)*3);
});
