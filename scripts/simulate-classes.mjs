// Compare rotations against the same neutral target; exclude ultimates, familiars and gear.
import { abilities, abilityReady, combatInterval, combatRageCapacity, currentEncounter, resolveAttack, startCampaign } from '../src/dungeon/progression.ts';

const bars={
  warrior:['rageSurge','enrage','rupture','crush','bloodFrenzy'],
  wizard:['fireblast','ignite','frostbolt','frostShard','fireball'],
  rogue:['ambush','relentless','deathMark','eviscerate','sinister'],
};
function run(classId,stats,opening){
  let p={...startCampaign(1,10000,classId,0),xp:1e8,weaponUpgrades:10,dungeonIndex:9,abilitySlots:bars[classId]};
  p.attributes={...p.attributes,...stats};
  p.rage=classId==='warrior'?0:combatRageCapacity(p,0);
  const target=currentEncounter(p).enemy.hp;
  p.hp=opening?target:target/2n;
  let damage=0n,autos=0,seed=2134;
  const casts={};
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  function act(action,t){
    const move=resolveAttack(p,action,0,t,random);
    if(!move)return false;
    damage+=move.damage;
    p={...move.progress,hp:p.hp-move.damage};
    if(p.hp<=0n) throw Error('Choose a target with more health for the benchmark');
    if(action in abilities) casts[action]=(casts[action]??0)+1;
    return true;
  }
  for(let t=0;t<120000;t+=200){
    if(classId==='wizard' && t>0 && t%2000===0)act('manaTick',t);
    if(p.rageSurge && p.rageSurge.nextTick<=t)act('rageTick',t);
    if(p.bleeds.some(b=>b.nextTick<=t))act('bleed',t);
    if(p.spellTicks?.some(b=>b.at<=t))act('spellTick',t);
    if(t && t>= (autos+1)*combatInterval(p,t)){act('auto',t);autos++;}
    act('normal',t);
    // One paid cast per hotbar evaluation, matching the game's 200 ms autocast interval.
    const priority=classId==='rogue' && !p.mark ? ['ambush','deathMark','sinister','relentless','eviscerate'] : bars[classId];
    const id=priority.find(id=>abilityReady(p,id,t) && (!['sinister','deathMark'].includes(id)||!p.mark) &&
      (id!=='bloodFrenzy'||p.bleeds.length>=2) && (id!=='rupture'||p.bleeds.length<2));
    if(id)act(id,t);
  }
  return {DPS:Math.round(Number(damage)/120),casts};
}
for(const [build,stats] of Object.entries({baseline:{},Spirit:{autoRage:30,abilityPower:20},Precision:{critical:30,abilityPower:20}})){
  for(const opening of [false,true]){
    console.log(build,opening?'full HP':'half HP',JSON.stringify(Object.fromEntries(Object.keys(bars).map(id=>[id,run(id,stats,opening)]))));
  }
}

// Isolate the opener's Energy ceiling with a target deliberately kept above the HP gate.
for (const spirit of [0,30]) {
  let state=startCampaign(1,10000,'rogue',0);
  state={...state,rage:100,xp:1e8,abilitySlots:['ambush'],attributes:{...state.attributes,autoRage:spirit}};
  let casts=0;
  for(let time=0;time<120000;time+=200){
    const move=resolveAttack(state,'ambush',0,time,()=>1);
    if(move){casts++;state=move.progress;}
  }
  console.log('Bank Energy for Ambush:',spirit,'Spirit,',casts,'casts / 120s while eligible');
}
