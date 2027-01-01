import assert from 'node:assert/strict';
import test from 'node:test';
import {abilityCost, ascend, beginNextRun, assignAbilitySlot, autoHitDps, classAbilities, combatInterval, combatRageCapacity, criticalMultiplier, levelProgress, manaRegen, migrateCampaign, nextAutoCast, resolveAttack, serializeCampaign, startCampaign, strike, weaponType} from '../src/dungeon/progression.ts';
import {characterBuffs} from '../src/dungeon/buffs.ts';
import {roundEconomyPrice} from '../src/dungeon/balance.ts';
import {classAffinities} from '../src/dungeon/affinities.ts';
import {simulateOffline} from '../src/dungeon/offline.ts';

const cast = (p,id,time=0,roll=1) => resolveAttack(p,id,1000,time,()=>roll);
const reload = p => migrateCampaign(JSON.parse(serializeCampaign(p)));
function wizard() {
  // Isolate baseline multipliers from the permanent Echo damage needed for the class unlock.
  return {...startCampaign(1,1000,'wizard',0),prestigeBonus:0,weaponUpgrades:4,hp:10n**50n,xp:1e9};
}
function spell(p,id,time=0,roll=1) {
  return cast({...p,globalCooldownUntil:0,abilitySlots:[id,null,null,null,null]},id,time,roll);
}
function blade(p,id,rank) {
  return {...p,equippedBlade:id,familiars:{[id]:{blade:true,bladeRank:rank,level:rank*100,enhancements:[]}}};
}

test('Wizard unlock, rebirth selection, separate remembered layouts and center-first unlocks',()=>{
  assert.equal(startCampaign(1,99,'wizard').classId,'warrior');
  const first=startCampaign(1,1000,'wizard',0);
  assert.equal(first.rage,200);
  assert.equal(weaponType(first),'arcane');
  assert.deepEqual(first.abilitySlots,[null,null,'fireball',null,null]);
  let p={...first,classId:'wizard'};
  while(levelProgress(p.xp).level<16) p=beginNextRun(strike(p,p.hp,false,0,()=>1).progress);
  assert.deepEqual(p.abilitySlots,['calmMind','frostbolt','fireball','arcaneBlast','fireblast']);
  p=assignAbilitySlot(p,0,'fireball');
  const layout=p.abilitySlots;
  const bank={prestigeUnlocked:true,runEssence:10n**16n};
  const warrior=ascend({...p,...bank},'warrior',10);
  assert.deepEqual(warrior.abilitySlots,[null,null,'crush',null,null]);
  const back=ascend({...reload(warrior),...bank},'wizard',20);
  assert.deepEqual(back.rememberedSlots,layout);
  assert.equal(back.abilitySlots[0],'fireball');
  assert.equal(spell(warrior,'fireball'),null);
  assert.deepEqual(Object.values(classAffinities).map(c=>c.primary),['crushing','sharp','crushing','arcane','nature','shadow','sharp','crushing','sharp']);
});

test('mana is independent of attack frequency, scales with Spirit, Mastery and Wisp, and basic attacks are free',()=>{
  const p=wizard();
  assert.equal(cast(p,'normal').progress.rage,200);
  assert.equal(cast(p,'auto').progress.rage,200);
  assert.equal(cast({...p,rage:0},'normal').damage,16n);
  assert.equal(cast({...blade(p,'rat',10),rage:0},'auto').damage,16n);
  assert.equal(cast({...p,rage:0},'auto',2000).progress.rage,0);
  const trained=blade({...p,attributes:{...p.attributes,abilityPower:3,autoRage:2}},'wisp',2);
  assert.equal(combatRageCapacity(trained,0),260);
  assert.equal(manaRegen(trained,0),12);
  assert.equal(cast({...trained,rage:255},'manaTick',2000).progress.rage,260);
  const calm=spell({...p,rage:50},'calmMind').progress;
  assert.equal(calm.rage,50);
  assert.equal(cast(calm,'manaTick',10000).progress.rage,50);
  assert.equal(cast(calm,'manaTick',12000).progress.rage,50);
});

test('Fireball, Frostbolt and Frost Shard respect types, crit tiers and refreshed Freeze stacks',()=>{
  const p=wizard();
  assert.equal(spell(p,'fireball').damage,320n);
  assert.equal(spell(p,'fireball').progress.rage,180);
  assert.equal(spell(p,'frostShard').damage,80n);
  let frozen=p;
  for(let i=0;i<12;i++) frozen=spell({...frozen,rage:200},'frostbolt',i).progress;
  assert.deepEqual(frozen.freeze,{stacks:12,until:10011});
  assert.equal(criticalMultiplier(frozen,0,12,2),44);
  assert.equal(spell(frozen,'frostShard',12).damage,320n);
  assert.equal(spell(frozen,'frostShard',12,0).damage,7040n);
  assert.equal(spell(frozen,'frostShard',15011).damage,80n);
  assert.equal(spell(blade(frozen,'skeleton',2),'fireball',12,0).damage,7744n);
});

test('Arcane Blast snapshots every cast, saves overlapping effects, and clears on target death',()=>{
  const p=wizard();
  const a=spell(p,'arcaneBlast');
  const b=spell(a.progress,'arcaneBlast',100);
  assert.equal(a.damage,0n);
  assert.equal(b.progress.spellTicks.length,10);
  let state=reload(b.progress), total=0n;
  for(let i=1;i<=5;i++) for(const time of [i*1000,i*1000+100]) {
    const tick=cast(state,'spellTick',time,0);
    assert.equal(tick.damage,240n);
    assert.equal(tick.critical,false);
    total+=tick.damage;state=tick.progress;
  }
  assert.equal(total,2400n);
  assert.deepEqual(strike(b.progress,b.progress.hp).progress.spellTicks,[]);
});

test('Fireblast and Ignite snapshot Fire affinity once, preserve stronger burns, and consume only outstanding ticks',()=>{
  for(const [time,remaining] of [[0,800n],[2000,381n],[4000,114n],[6000,0n]]) {
    const p=wizard();
    const blast=spell(p,'fireblast',0,0);
    assert.equal(blast.damage,16000n);
    assert.deepEqual(blast.progress.spellTicks.map(t=>t.damage),[229n,190n,152n,115n,76n,38n]);
    const after=time?cast(blast.progress,'spellTick',time).progress:blast.progress;
    const ignite=spell(after,'ignite',time);
    assert.equal(ignite.damage,80n+remaining*2n);
    assert.deepEqual(ignite.progress.spellTicks,[]);
  }
  const p=wizard();
  const strong=spell(p,'fireblast').progress;
  const weak=spell({...strong,weaponUpgrades:1,cooldowns:{},rage:200},'fireblast',100);
  assert.deepEqual(weak.progress.spellTicks,strong.spellTicks);
  const resistant={...p,dungeonIndex:7};
  const blast=spell(resistant,'fireblast');
  assert.equal(blast.hits[0].affinity,50);
  assert.equal(spell(blast.progress,'ignite').damage,840n);
  const immune={...p,dungeonIndex:7, floorId:'10',encounterId:'10'};
  // An immune enemy still takes the spell's direct damage.
  const burned=spell(immune,'fireblast');
  assert.ok(burned.damage>0n);
  assert.equal(burned.progress.spellTicks?.length ?? 0,0);
});

test('Attunement applies after the hit; Overload costs, efficiency and autocast reset together',()=>{
  let p=wizard();
  for(let i=0;i<11;i++) {
    const cast=spell({...p,rage:200},'attunement',i);
    assert.equal(cast.damage,BigInt(Math.round(16*(1+Math.min(i,10)/10)))*10n);
    p=cast.progress;
  }
  assert.equal(cast(p,'normal',11).damage,32n);
  assert.equal(spell(p,'fireball',11).damage,640n);
  assert.equal(cast(p,'normal',10010).damage,16n);
  p=wizard();
  for(const [i,mult] of [20,50,120,280,640,1440].entries()) {
    const cost=20*2**i;
    const failed={...p,rage:cost-1,abilitySlots:['overload'],autoCastBySlot:{0:'available'}};
    assert.equal(abilityCost(failed,'overload',i),cost);
    assert.equal(cast(failed,'overload',i),null);
    assert.equal(nextAutoCast(failed,i),undefined);
    const hit=spell({...p,rage:cost},'overload',i);
    assert.equal(hit.damage,BigInt(mult)*16n);
    assert.equal(hit.progress.rage,0);
    p=hit.progress;
  }
  assert.equal(abilityCost(p,'overload',10005),20);
  assert.equal(characterBuffs(p,6).find(b=>b.name==='Arcane Overload').stacks,6);
  assert.ok(!characterBuffs(p,10005).some(b=>b.name==='Arcane Overload'));
});

test('Thorn contributes innate DPS once to Nature autos; Infernal and Dragon specialize independently',()=>{
  const p=wizard();
  const thorn=blade(p,'treant',1);
  const auto=cast(thorn,'auto');
  assert.equal(auto.damage,16n+1500000n);
  assert.equal(cast(thorn,'normal').damage,16n);
  assert.equal(cast({...thorn,dungeonIndex:0},'auto').damage,auto.damage);
  const demon=blade(p,'demon',2);
  assert.equal(spell(demon,'arcaneBlast').progress.spellTicks[0].damage,288n);
  assert.equal(spell(demon,'fireblast').progress.spellTicks[0].damage,274n);
  assert.equal(cast(demon,'auto').damage,16n);
  const dragon=blade(p,'dragon',5);
  assert.equal(cast(dragon,'ultimate').damage*4n,cast(p,'ultimate').damage*9n);
  assert.equal(cast(dragon,'normal').damage,16n);
  assert.equal(weaponType(dragon),'fire');
  assert.equal(classAbilities('wizard').length,9);
});

test('Wizard offline mana and autos match a passive timeline for sustained and mana-starved builds',()=>{
  for(const rank of [0,10,500]) for(const spirit of [0,3]) {
    const p=wizard();
    const withBlade=rank?blade(p,'fae',rank):p;
    const initial={...withBlade,familiars:rank?{fae:{blade:true,bladeRank:rank,level:rank*100,enhancements:[]}}:{},rage:0,attributes:{...p.attributes,autoRage:spirit,critical:99}};
    // Probe only the weapon part by choosing a rate with an exact period for this timestamp comparison.
    const interval=combatInterval(initial,0), end=20000;
    let auto=1, tick=2000, state=initial, weapon=0n;
    while(Math.min(auto*interval,tick)<=end) {
      if(tick<=auto*interval){state=cast(state,'manaTick',tick).progress;tick+=2000;continue;}
      const move=cast(state,'auto',auto++*interval);
      if(move){state=move.progress;weapon+=move.damage;}
    }
    const offline=simulateOffline(initial,0,end,()=>1).progress;
    const pet=rank ? cast(initial,{familiarHits:{fae:1}}).damage*BigInt(Math.floor(end*rank*100/4000)) : 0n;
    assert.equal(initial.hp-offline.hp,weapon+pet);
    assert.equal(offline.rage,state.rage);
    assert.equal(offline.manaTickAt,state.manaTickAt);
    assert.ok(autoHitDps({...initial,rage:1},0)>0);
  }
});

test('economy rounding is deterministic and bounded at hundreds of digits',()=>{
  for(const digits of [2,30,150,400]){
    const unit=10n**BigInt(digits);
    for(const n of [101n,147n,209n,251n,748n,993n]){
      const target=unit*n;
      const price=roundEconomyPrice(target,7n);
      assert.ok(price*700n>=target*95n && price*700n<=target*110n);
      assert.equal(price,roundEconomyPrice(target*13n,91n));
    }
  }
});

test('Burn and Arcane waves already cast finish offline; offline simulation never casts new spells',()=>{
  const p=wizard();
  const blast=spell(p,'fireblast').progress;
  const state=spell(blast,'arcaneBlast').progress;
  const withSpells=simulateOffline({...state,offlineSince:0},0,6000,()=>1).progress;
  const without=simulateOffline({...state,offlineSince:0,spellTicks:[]},0,6000,()=>1).progress;
  assert.equal(without.hp-withSpells.hp,800n+1200n);
  assert.deepEqual(withSpells.spellTicks,[]);
  assert.equal(withSpells.rage,without.rage);
});

test('off-phase bleeds share a tick, retain separate expirations and cash out remaining damage',()=>{
  const w={...startCampaign(),hp:100000n,xp:1e9,rage:100,abilitySlots:['rupture','bloodFrenzy',null,null,null]};
  const first=cast(w,'rupture').progress;
  const second=cast(first,'rupture',900).progress;
  assert.deepEqual(second.bleeds.map(b=>[b.nextTick,b.until]),[[2000,12000],[2000,12900]]);
  const shared=cast(reload(second),'bleed',2000);
  assert.deepEqual(shared.hits.map(hit=>hit.damage),[4n]);
  assert.equal(cast(shared.progress,'bloodFrenzy',2001).damage,20n);
  const last=cast(shared.progress,'bleed',12000);
  assert.equal(last.damage,20n);
  assert.equal(last.progress.bleeds.length,1);
  assert.deepEqual(cast(last.progress,'bleed',12900).progress.bleeds,[]);
});

test('buff indicators refill on refresh, expose current stacks and exclude enemy statuses',()=>{
  const p=wizard();
  const first=spell(p,'attunement',100).progress;
  const frozen=spell(first,'frostbolt',500).progress;
  const stacked=spell(frozen,'attunement',1000).progress;
  const buffs=characterBuffs(reload(stacked),1000);
  assert.deepEqual(buffs.map(b=>b.name),['Arcane Attunement']);
  assert.equal(buffs[0].stacks,2);
  assert.equal(buffs[0].until-1000,buffs[0].duration);
  assert.equal(buffs[0].effect,'+20% tap damage');
  assert.equal(characterBuffs(stacked,11000).length,0);
});

test('baseline spell efficiency and Calm Mind opportunity cost across Spirit and Mastery',()=>{
  const p=wizard();
  for(const [id,cost,total] of [
    ['fireball',20,20],['frostbolt',25,10],['arcaneBlast',50,75],['fireblast',100,150],
    ['frostShard',10,5],['attunement',20,10],['overload',20,20],['ignite',20,5],
  ]){
    const hit=spell(p,id);
    const scheduled=(hit.progress.spellTicks ?? []).reduce((sum,t)=>sum+t.damage,0n);
    assert.equal(p.rage-hit.progress.rage,cost,id);
    assert.equal(Number(hit.damage+scheduled)/16/cost,total/cost,id);
  }
  for(const [spirit,mastery] of [[0,0],[2,0],[2,10]]){
    const trained={...p,attributes:{...p.attributes,autoRage:spirit,abilityPower:mastery}};
    const cost=abilityCost(trained,'calmMind',0);
    const castMind=spell({...trained,rage:cost},'calmMind').progress;
    const without=cast({...trained,rage:0},'manaTick',10000).progress;
    const withMind=cast(castMind,'manaTick',10000).progress;
    assert.equal(abilityCost(castMind,'fireball',2000),Math.round(abilityCost(trained,'fireball',2000)/2));
    assert.equal(withMind.rage-without.rage,0);
    assert.equal((manaRegen(castMind,2000)-manaRegen(trained,2000))*5,0);
    assert.equal(cost,0);
  }
});

test('Mastery scales Wizard non-damage effects at the time of casting',()=>{
  const base=wizard(),p={...base,attributes:{...base.attributes,abilityPower:10},rage:400};
  const calm=spell(p,'calmMind').progress;
  assert.equal(calm.calmUntil,16000);
  const frozen=spell(p,'frostbolt').progress;
  assert.equal(frozen.freeze.stacks,2);
  const tuned=spell(p,'attunement').progress;
  assert.deepEqual(tuned.attunement.powers,[2]);
  assert.equal(criticalMultiplier(frozen,0,1),criticalMultiplier(p,0,1)*1.2);
});
