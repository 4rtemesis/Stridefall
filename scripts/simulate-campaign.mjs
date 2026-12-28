import { affinityPercent, regionAffinity } from '../src/dungeon/affinities.ts';
import { familiarMetrics } from './familiar-metrics.mjs';
import { rollWisp, wispDelay } from '../src/dungeon/wisps.ts';
﻿import { weaponBalance } from '../src/dungeon/balance.ts';
import { readFileSync } from 'node:fs';
import { advanceFamiliarAttacks, nextBlade, familiars, familiarOffer } from '../src/dungeon/familiars.ts';
import { changeGear, catalogItem } from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { abilities, autoCastSlots, abilityReady, allocatePoint, ascend, familiarHitDamage, familiarUnit, beginNextRun, buyUpgrade, catchWisp, combatInterval, configureAutoCast, currentEncounter, levelProgress, migrateCampaign, nextAutoCast, pendingPoints, prestigeReward, resolveAttack, startCampaign, strike, upgradeCost } from '../src/dungeon/progression.ts';

const args = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, '').split('=')));
if (args.growth) {
  const factor = Number(args.growth);
  if (!Number.isFinite(factor) || factor <= 1) throw new Error('Weapon growth must exceed one');
  const growth = { numerator: BigInt(Math.round(factor * 100)), denominator: 100n };
  weaponBalance.infusionGrowth = growth;
}
const mode = args.mode ?? 'active';
const taps = mode === 'active' ? Number(args.taps ?? 2) : 0;
const stepsPerHour = Number(args.walk ?? 0);
const strategy = args.strategy ?? 'mixed';
let seed = Number(args.seed ?? 19763);
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
let p = args.save ? migrateCampaign(JSON.parse(readFileSync(args.save,'utf8'))) : startCampaign();
let clock = p.offlineSince ?? p.combatSavedAt ?? 0;
if (mode !== 'offline') { const { offlineSince: _offline, ...active } = p; p = active; }
let steps = Number(args.steps ?? 0);
if (!Number.isSafeInteger(steps) || steps < 0) throw new Error('Starting step balance must be a nonnegative integer');
if (!p.hp) p = beginNextRun(p);
const metrics = familiarMetrics(p,clock,taps,args.replay);
const deadline = clock + Number(args.hours ?? Infinity) * 3600000;
let nextWisp = args.wisps ? clock + wispDelay(random) : Infinity;
const tick = 200;
const goals = (args.runs ?? '3').split(',').map(Number);
const away = Number(args.away ?? 900) * 1000;
if (!['active','idle','offline'].includes(mode) || !['mixed','weapon','familiars'].includes(strategy) || !Number.isFinite(taps) || taps < 0 || taps > 100 || !Number.isFinite(stepsPerHour) || stepsPerHour < 0 || !Number.isFinite(away) || away <= 0 || goals.some(g=>!Number.isSafeInteger(g)||g<1)) throw new Error('Invalid simulation settings');

const rotation = args.skills?.split(',');
if (rotation?.some(id => !abilities[id])) throw Error('Unknown ability');
const begin = clock;
let firstUnlock;
const enhancements = [];
function shop() {
  const profile = regionAffinity(currentEncounter(p).dungeon.id);
  const blades = familiars.filter(f => p.familiars[f.id]?.blade);
  const bestBlade = blades.sort((a,b)=>affinityPercent(profile,b.damageType)-affinityPercent(profile,a.damageType))[0];
  if (bestBlade && p.equippedBlade !== bestBlade.id) p=buyUpgrade(p,{familiar:bestBlade.id,equipBlade:true});
  if (rotation) {
    const level = levelProgress(p.xp).level;
    const bar = [...new Set([...rotation,...Object.keys(abilities)])].filter(id=>abilities[id].level<=level).slice(0,5);
    p = {...p, abilitySlots:bar};
  }
  const priorities = (args.attributes ?? (strategy === 'familiars' ? 'familiarDamage,damage,haste' : 'damage,haste,autoRage,abilityPower')).split(',');
  while (pendingPoints(p)) {
    const stat = priorities.find(s => p.attributes[s] < 50);
    if (!stat) break;
    p = allocatePoint(p, stat);
  }
  const auto = 1000 / combatInterval(p, clock);
  const weaponDps = state => {
    const hit = action => Number(resolveAttack(state,action,0,clock,()=>1)?.damage ?? 0n);
    return taps * hit('normal') + auto * hit('auto');
  };
  for (;;) {
    const price = upgradeCost(p);
    let best = 'weapon';
    const before = weaponDps(p);
    let score = (weaponDps({...p,weaponUpgrades:p.weaponUpgrades+1}) - before) / Number(price) * (strategy === 'weapon' ? 4 : 1);
    for (const f of familiars) {
      const state = p.familiars[f.id];
      const level = state?.level ?? 0;
      if (!level && f.index > p.dungeonIndex) continue;
      const offer = familiarOffer(f, level, 1, p.essence, p.expeditions?.roster[f.id]?.rank);
      const dps = Number(familiarHitDamage(p,f,clock)) / Number(familiarUnit) / f.interval;
      const weight = strategy === 'familiars' ? 4 : 1;
      if (offer.nextCost && weight*dps/Number(offer.nextCost) > score) {
        best = { familiar:f.id, quantity:1 }; score = weight*dps/Number(offer.nextCost);
      }
      const bladeOffer = nextBlade(f, state);
      if (bladeOffer?.unlocked) {
        const blade = {familiar:f.id,blade:true};
        const armed = buyUpgrade({...p,essence:bladeOffer.cost},blade);
        const gain = (weaponDps(armed)-before) / Number(bladeOffer.cost);
        if (gain > score) { best=blade; score=gain; }
      }
      const e = f.enhancements.find(e => e.level <= level && !state.enhancements.includes(e.level));
      if (e && weight*dps*level*(e.multiplier-1)/Number(e.cost) > score) {
        best = {familiar:f.id, enhancement:e.level}; score = weight*dps*level*(e.multiplier-1)/Number(e.cost);
      }
    }
    const next = buyUpgrade(p,best);
    if (next === p) break;
    if (best.enhancement) enhancements.push({id:best.familiar,level:best.enhancement,minutes:(clock-begin)/60000,dungeon:p.dungeonIndex+1});
    if (best.familiar) metrics.purchase(best.familiar,p,next,clock);
    p = next;
  }
  for (const [slot,id] of p.abilitySlots.entries()) if (id && !p.autoCastBySlot[slot]) p = configureAutoCast(p,slot,'available');
}

runs: for (const [runIndex, goal] of goals.entries()) {
  let nextAuto = clock + combatInterval(p,clock), nextTap = clock + 1000/taps, nextShop = clock;
  let startEnemy = clock, startFloor = clock, startDungeon = clock;
  const remainder = {};
  let kills = [], floors = [], levelTen;
  const runStart = clock;
  const unlocks = [];
  let lastLevel = 0;
  function recordUnlocks() {
    const level = levelProgress(p.xp).level;
    for (let n=lastLevel+1;n<=level;n++) {
      const ability=Object.values(abilities).find(a=>a.level===n);
      if (n===2 || ability || autoCastSlots(n)>autoCastSlots(n-1))
        unlocks.push({level:n,name:ability?.name ?? (n===2?'Attributes':'Auto '+autoCastSlots(n)),minutes:(clock-runStart)/60000,dungeon:p.dungeonIndex+1,floor:p.floorId});
    }
    lastLevel = level;
  }
  recordUnlocks();
  let sources = {}, previousEarned = p.runEssence, previousSpent = p.runEssence-p.essence;
  let casts = {};
  function credit(source,damage) { sources[source]=(sources[source]??0n)+damage; }
  function hit(action, autocast=false) {
    if (!p.hp || p.dungeonIndex >= goal) return;
    const move = resolveAttack(p,action,Math.floor(steps),clock,random,autocast);
    if (!move) return;
    if (typeof action === 'string' && action in abilities) casts[action] = (casts[action] ?? 0) + 1;
    steps -= move.spend;
    const result = strike(move.progress,move.damage,false,clock,random);
    credit(typeof action==='object'?'familiars':action,result.damageDealt);
    if (typeof action === 'object') metrics.damage(result.damageDealt);
    p = result.progress;
    if (!p.hp) metrics.milestone('firstClear',p,clock);
    if (!result.defeated) return;
    recordUnlocks();
    if (!levelTen && levelProgress(p.xp).level >= 10) levelTen={dungeon:p.dungeonIndex+1,floor:floors.length+1,minutes:(clock-runStart)/60000};
    kills.push({kind:result.defeated.kind,seconds:(clock-startEnemy)/1000});
    startEnemy = clock;
    for (const loot of result.rolls ?? []) {
      if (!loot.id) continue;
      const item = catalogItem(loot.id);
      const worn = catalogItem(p.gear.equipped[item.slot] ?? '');
      if (!worn || (item.stats.damage ?? 0) > (worn.stats.damage ?? 0)) p = {...p,gear:changeGear(p.gear,'equip',item.id)};
    }
    if (kills.length === 10) {
      floors.push({floor:floors.length+1,seconds:(clock-startFloor)/1000,kills});
      kills = []; startFloor = clock;
    }
  }
  function reportClear(p,clock) {
      if (p.dungeonIndex+1===goal && prestigeReward(p)) metrics.milestone('rebirth',p,clock);
      if (mode==='offline') {
        sources.auto=sources.passive-(sources.familiars??0n);
        delete sources.passive;
      }
      console.log(JSON.stringify({sources, casts, unlocked:unlocks.splice(0), enhancements:enhancements.splice(0),
        elapsed:(clock-begin)/60000, earnedHere:p.runEssence-previousEarned,spentHere:p.runEssence-p.essence-previousSpent,run:p.lifetime.prestiges,dungeon:p.dungeonIndex+1,minutes:+((clock-startDungeon)/60000).toFixed(2),
        essence:p.runEssence,spent:p.runEssence-p.essence,infusions:p.weaponUpgrades,familiars:p.familiars,level:levelProgress(p.xp).level,
        levelTen,wall:floors.reduce((longest,f)=>!longest||f.seconds>longest.seconds?{floor:f.floor,seconds:f.seconds}:longest,null),echoes:prestigeReward(p),legacy:p.gear.prestigeLevel,floors},(_,v)=>typeof v==='bigint'?String(v):v));
      sources={}; casts={}; previousEarned=p.runEssence; previousSpent=p.runEssence-p.essence;
      startDungeon = clock; floors=[];
  }
  while (p.dungeonIndex < goal) {
    if (clock >= nextShop) { shop(); nextShop = clock + 5000; }
    if (clock >= deadline || (args.untilDragon && p.familiars.dragon)) break runs;
    if (mode === 'offline') {
      let floor = Number(p.floorId);
      let credited = p.lifetime.damage;
      const result = simulateOffline(p, clock, clock + away, random, (kind, time, state) => {
        kills.push({ kind, seconds: (time - startEnemy) / 1000 });
        startEnemy = time;
        if (kind !== 'ordinary') {
          floors.push({ floor: floor++, seconds: (time - startFloor) / 1000, kills });
          kills = [];
          startFloor = time;
          if (kind === 'boss') {
            credit('passive',state.lifetime.damage - credited);
            credited = state.lifetime.damage;
            metrics.milestone('firstClear',state,time);
            reportClear(state,time);
            floor = 1;
          }
        }
      }, damage=>{ metrics.damage(damage); credit('familiars',BigInt(Math.round(damage))); });
      const loss = result.progress.lifetime.damage-credited;
      credit('passive',loss);
      p = result.progress;
      clock += away; steps += away*stepsPerHour/3600000;
      recordUnlocks();
    } else {
      clock += tick;
      if (clock >= nextWisp) {
        if (random() < 0.8) p = catchWisp(p,rollWisp(random),clock,random);
        nextWisp = clock + wispDelay(random);
        recordUnlocks();
      }
      steps += tick*stepsPerHour/3600000;
      if (clock >= nextAuto) { hit('auto'); nextAuto += combatInterval(p,clock); }
      while (clock >= nextTap) { hit('normal'); nextTap += 1000/taps; }
      const hits = advanceFamiliarAttacks(p.familiars,remainder,tick);
      if (Object.keys(hits).length) hit({familiarHits:hits});
      if (p.rageSurge?.nextTick <= clock) hit('rageTick');
      if (p.bleeds.some(b=>b.nextTick<=clock)) hit('bleed');
      const skill = nextAutoCast(p,clock) ?? (mode === 'active' && p.abilitySlots.find(id=>id && abilityReady(p,id,clock)));
      if (skill) hit(skill,!!nextAutoCast(p,clock));
      if (steps>=1000 && args.ultimate !== 'never' && currentEncounter(p).enemy.kind === 'boss') hit('ultimate');
    }
    if (p.prestigeUnlocked && firstUnlock === undefined) {
      firstUnlock = (clock - begin) / 60_000;
      console.log('Rebirth unlocked', firstUnlock, p.dungeonIndex + 1, p.floorId, p.pendingPrestige);
      if (args.first === 'unlock') {
        metrics.milestone('rebirth',p,clock);
        break;
      }
    }
    if (!p.hp) { reportClear(p, clock); p = beginNextRun(p); }
  }
  const reborn=ascend(p);
  if (reborn===p && runIndex < goals.length - 1) throw new Error('Reach the Rebirth unlock before starting a subsequent run');
  p=reborn; steps=0;
}
if (args.metrics) console.log(JSON.stringify({minutes:clock/60000,dungeon:p.dungeonIndex+1,...metrics.report(p)}));
