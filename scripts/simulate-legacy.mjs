import { affinityPercent, regionAffinity } from '../src/dungeon/affinities.ts';
// Intermittent play. Use the actual shop, damage, encounter, wisp and offline code.
import { familiarMetrics } from './familiar-metrics.mjs';
import { away, claim, dispatch, refresh, successChance } from '../src/dungeon/expeditions.ts';
import { canLearn } from '../src/dungeon/talents.ts';
import { addEchoes, familiarEconomy, prestigeLevel, prestigeThreshold, permanentPower, legacyThresholds } from '../src/dungeon/balance.ts';
import { changeGear, itemById } from '../src/dungeon/equipment.ts';
import { advanceFamiliarAttacks, familiars, familiarOffer } from '../src/dungeon/familiars.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { abilities, abilityReady, allocatePoint, ascend, beginNextRun, buyUpgrade, catchWisp, combatInterval,
  currentEncounter, levelProgress, pendingPoints, prestigeReward, resolveAttack, startCampaign, strike, upgradeCost } from '../src/dungeon/progression.ts';
import { rollWisp, wispDelay } from '../src/dungeon/wisps.ts';

const args = Object.fromEntries(process.argv.slice(2).map(arg => arg.replace(/^--/, '').split('=')));
const sessions = Number(args.sessions ?? 3), minutes = Number(args.minutes ?? 10);
const day = 86400000, duration = minutes * 60000, period = day / sessions;
const days = Number(args.days ?? 40);
if (!(sessions >= 1 && duration > 0 && duration < period && days > 0)) throw Error('Invalid session schedule');
let seed = Number(args.seed ?? 88);
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const stats = (args.stats ?? 'damage,critical,abilityPower,haste,autoRage,damage,critical,abilityPower,familiarDamage').split(',');
if (stats.some(key => !(key in startCampaign().attributes))) throw Error('Unknown attribute');
const skills = (args.skills ?? 'rageSurge,enrage,keenEdge,rupture,exploit').split(',');
if (skills.some(key => !(key in abilities))) throw Error('Unknown ability');
let p = startCampaign(), now = 0, steps = 0, firstDragon, firstAffordable, best = 0;
let chargesUsed=0, ultimateDamage=0n;
let firstGuardian, allocation = 0, lastShop = -Infinity;
const metrics = familiarMetrics(p,now,2,args.replay);
const walk = Number(args.walk ?? 6000);
// By default each familiar batch gets up to 1/12 of the next infusion price.
const budgetDivisor = BigInt(args.divisor ?? 12);
if (budgetDivisor < 1n || !Number.isFinite(walk) || walk < 0) throw Error('Invalid budget or steps');
const dragonCost = familiars.find(f => f.id === 'dragon').unlockCost;
const stamp = () => (now/day).toFixed(2) + 'd D' + (p.dungeonIndex+1) + 'F' + p.floorId;
// Optional policy for the simulator only. Check the board once per session.
function manageLegacy() {
  for (const id of ['beacon','impact','overflow','fortune']) {
    while (canLearn(p,id)) p = {...p,talents:{...p.talents,[id]:(p.talents?.[id]??0)+1}};
  }
  p = refresh(p,now,random);
  if (!p.expeditions) return;
  for (const job of p.expeditions.jobs) {
    if (job.end<=now) p=claim(p,job.id,now,upgradeCost(p));
  }
  for (const mission of [...p.expeditions.offers].sort((a,b)=>b.xp-a.xp)) {
    const board=p.expeditions;
    const ids=familiars.map(f=>f.id).filter(id=>p.familiars[id]?.level&&!away(board,id,now));
    const teams=ids.map(id=>[id]);
    for (const [i,a] of ids.entries()) for (const b of ids.slice(i+1)) teams.push([a,b]);
    const team=teams.find(t=>successChance(mission,board.roster,t)===100);
    if (team) p=dispatch(p,mission.id,team,now,random);
  }
}
function shop() {
  const profile = regionAffinity(currentEncounter(p).dungeon.id);
  const blades = familiars.filter(f => p.familiars[f.id]?.blade);
  const bestBlade = blades.sort((a,b)=>affinityPercent(profile,b.damageType)-affinityPercent(profile,a.damageType))[0];
  if (bestBlade && p.equippedBlade !== bestBlade.id) p=buyUpgrade(p,{familiar:bestBlade.id,equipBlade:true});
  while (pendingPoints(p) && stats.some(stat => p.attributes[stat] < 50)) {
    p = allocatePoint(p,stats[allocation++ % stats.length]);
  }
  const level = levelProgress(p.xp).level;
  const bar = [...new Set([...skills, 'crush','exploit','rupture'])].filter(id => abilities[id].level <= level).slice(0,5);
  p = {...p,abilitySlots:bar};
  for(const id of Object.keys(p.gear.owned)) {
    const item = itemById.get(id);
    if (!item || item.ring) continue;
    const score = i => i ? Object.entries(i.stats).reduce((n,[s,v])=>n+v*(stats.includes(s)?1:0.3),0) : 0;
    if (score(item)>score(itemById.get(p.gear.equipped[item.slot]))) p = {...p,gear:changeGear(p.gear,'equip',id)};
  }
  if (!firstAffordable && p.essence >= dragonCost) {
    firstAffordable=stamp(); console.log('Dragon affordable',firstAffordable);
  }
  if (args.dragonFirst && !firstDragon && p.dungeonIndex >= 7 && p.essence >= dragonCost) {
    const bought = buyUpgrade(p,{familiar:'dragon',quantity:1});
    metrics.purchase('dragon',p,bought,now);
    p=bought;
    firstDragon=stamp();
    console.log('Dragon',firstDragon);
  }
  while(p.essence >= upgradeCost(p)) p = buyUpgrade(p,'weapon');
  const limit = upgradeCost(p) / budgetDivisor;
  for (const f of [...familiars].reverse()) {
    const state = p.familiars[f.id];
    if (!state?.level && f.index > p.dungeonIndex) continue;
    const budget = p.essence < limit ? p.essence : limit;
    const offer = familiarOffer(f,state?.level ?? 0,'max',budget,p.expeditions?.roster[f.id]?.rank);
    if (offer.count) {
      const bought = buyUpgrade({...p, essence:budget},{familiar:f.id,quantity:'max'});
      metrics.purchase(f.id,p,bought,now);
      p = {...bought, essence:p.essence-offer.cost};
      if (f.id==='dragon' && !firstDragon) { firstDragon = stamp(); console.log('Dragon', firstDragon); }
    }
    const pet = p.familiars[f.id];
    if (!pet) continue;
    if (pet.level>=familiarEconomy.bladeLevel && !pet.blade && f.bladeCost<=limit)
      p=buyUpgrade(p,{familiar:f.id,blade:true});
    for (const e of f.enhancements) {
      if (e.level > pet.level || e.cost>limit || e.cost>p.essence) break;
      if (!pet.enhancements.includes(e.level)) p=buyUpgrade(p,{familiar:f.id,enhancement:e.level});
    }
  }
  lastShop = now;
}
function hit(action) {
  if (!p.hp) return;
  const move = resolveAttack(p,action,steps,now,random);
  if (!move) return;
  steps-=move.spend;
  const result = strike(move.progress,move.damage,false,now,random);
  if (typeof action==='object') metrics.damage(result.damageDealt);
  if (!result.progress.hp) metrics.milestone('firstClear',result.progress,now);
  if (result.defeated && firstGuardian !== undefined && result.defeated.kind==='guardian' && args.guards)
    console.log('guardian',stamp(),Math.round((now-firstGuardian)/1000),'s',p.weaponUpgrades);
  if (result.defeated) firstGuardian=undefined;
  p=result.progress;
  if (action==='ultimate') {
    chargesUsed++;
    ultimateDamage+=result.damageDealt;
    if (p.talents?.overflow && p.hp && move.damage>result.damageDealt) {
      const extra=strike(p,move.damage-result.damageDealt,false,now,random);
      p=extra.progress;
      ultimateDamage+=extra.damageDealt;
    }
  }
}
const milestones = args.milestones?.split(',').map(Number);
let highestClear = 0, firstUnlock;
const arrivals = {1:0};
function arrival(dungeon,time) { arrivals[dungeon] ??= +(time/60000).toFixed(2); }
function check() {
  if (p.prestigeUnlocked && firstUnlock === undefined) {
    firstUnlock = now;
    console.log('Unlocked',now/60000,stamp(),p.pendingPrestige);
  }
  if (!p.hp) arrival(p.dungeonIndex+2,now);
  if (p.dungeonsCleared>highestClear) {
    highestClear=p.dungeonsCleared;
    console.log('Cleared',highestClear,stamp(),'level',levelProgress(p.xp).level,'weapon',p.weaponUpgrades);
  }
  const potential = addEchoes(p.prestigeBonus,prestigeReward(p));
  if (potential > best) best=potential;
  if (args.goal ? p.dungeonsCleared >= Number(args.goal) : p.gear.prestigeLevel === legacyThresholds.length - 1) return true;
  const target = prestigeThreshold(prestigeLevel(p.prestigeBonus)+1);
  const reward = prestigeReward(p);
  const shouldRebirth = milestones ? p.dungeonsCleared >= milestones[p.lifetime.prestiges]
    : args.rebirth === 'often' ? reward >= 100
    : args.rebirth === 'patient' ? reward >= (p.prestigeBonus ? BigInt(p.prestigeBonus) + 100n : 476)
    : args.rebirth === 'farm' ? p.dungeonsCleared >= 2
    : target !== undefined && potential >= target;
  if (shouldRebirth && reward && args.rebirth !== 'never') {
    console.log(JSON.stringify({ minutes:now/60000, dungeon:p.dungeonIndex+1, floor:p.floorId,
      reward:String(reward), bank:String(potential), legacy:prestigeLevel(potential),
      gain:permanentPower(potential)/permanentPower(p.prestigeBonus) }));
    metrics.milestone('rebirth',p,now);
    p=ascend(p); steps=0; allocation=0; firstGuardian=undefined;
  }
  if (!p.hp) p=beginNextRun(p);
  arrival(p.dungeonIndex+1,now);
  return false;
}
outer: for (let session=0;session<days*sessions;session++) {
  if (check()) break;
  shop();
  if (args.trips) manageLegacy();
  let auto = now+combatInterval(p,now), tap=now+500, wisp=now+wispDelay(random)*(1-0.05*(p.talents?.beacon??0));
  const remainder={};
  const end=now+duration;
  for (;now<end;now+=200) {
    if ((!p.hp || now-lastShop>=10000) && check()) break outer;
    if (now-lastShop>=10000) shop();
    if (now>=wisp) {
      if(random()<0.8) p=catchWisp(p,rollWisp(random),now,random);
      wisp=now+wispDelay(random)*(1-0.05*(p.talents?.beacon??0));
    }
    const kind=currentEncounter(p).enemy.kind;
    if(kind==='guardian') firstGuardian ??= now;
    if(kind!=='ordinary' && steps>=1000) hit('ultimate');
    if(now>=auto) { hit('auto'); auto+=combatInterval(p,now); }
    if(now>=tap) { hit('normal'); tap+=500; }
    if(p.rageSurge?.nextTick<=now) hit('rageTick');
    if(p.bleeds.some(b=>b.nextTick<=now)) hit('bleed');
    const hits=advanceFamiliarAttacks(p.familiars,remainder,200);
    if(Object.keys(hits).length) hit({familiarHits:hits});
    const skill=p.abilitySlots.find(id=>id && abilityReady(p,id,now));
    if(skill) hit(skill);
  }
  if (check()) break;
  if(session%sessions===sessions-1) console.log(stamp(), 'weapon',p.weaponUpgrades,'echoes',addEchoes(p.prestigeBonus,prestigeReward(p)));
  const offline=simulateOffline(p,now,now+period-duration,random,(kind,time,state)=>{
    if (kind === 'boss') { metrics.milestone('firstClear',state,time); arrival(state.dungeonIndex+2,time); }
  },metrics.damage);
  p=offline.progress;
  firstGuardian=undefined;
  now+=period-duration;
  steps+=Math.floor(walk/sessions);
}
console.log('End',stamp(), 'projected Legacy',prestigeLevel(best),'echoes',best);
console.log('Metrics',JSON.stringify({...metrics.report(p),arrivals,chargesUsed,
  ultimatePct:Number(ultimateDamage*1000000n/(p.lifetime.damage||1n))/10000}));
