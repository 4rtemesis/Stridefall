import { damageUpgradeBalance, weaponBalance, permanentPower } from '../src/dungeon/balance.ts';
import { readFileSync } from 'node:fs';
import { advanceFamiliarAttacks, familiars, familiarStats, familiarOffer } from '../src/dungeon/familiars.ts';
import { changeGear, itemById } from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { abilityReady, allocatePoint, ascend, attackDamage, beginNextRun, buyUpgrade, combatInterval, configureAutoCast, currentEncounter, levelProgress, migrateCampaign, nextAutoCast, pendingPoints, prestigeReward, resolveAttack, startCampaign, strike, upgradeCost } from '../src/dungeon/progression.ts';

const args = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, '').split('=')));
if (args.growth) {
  const factor = Number(args.growth);
  if (!Number.isFinite(factor) || factor <= 1) throw new Error('Weapon growth must exceed one');
  const growth = { numerator: BigInt(Math.round(factor * 100)), denominator: 100n };
  damageUpgradeBalance.costGrowth = growth;
  weaponBalance.lateCostGrowth = growth;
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
const tick = 200;
const goals = (args.runs ?? '3').split(',').map(Number);
const away = Number(args.away ?? 900) * 1000;
if (!['active','idle','offline'].includes(mode) || !['mixed','weapon','familiars'].includes(strategy) || !Number.isFinite(taps) || taps < 0 || taps > 100 || !Number.isFinite(stepsPerHour) || stepsPerHour < 0 || !Number.isFinite(away) || away <= 0 || goals.some(g=>!Number.isSafeInteger(g)||g<1)) throw new Error('Invalid simulation settings');

function shop() {
  const priorities = (args.attributes ?? (strategy === 'familiars' ? 'familiarDamage,damage,haste' : 'damage,haste,autoRage,abilityPower')).split(',');
  while (pendingPoints(p)) {
    const stat = priorities.find(s => p.attributes[s] < 50);
    if (!stat) break;
    p = allocatePoint(p, stat);
  }
  const auto = 1000 / combatInterval(p, clock);
  for (;;) {
    const price = upgradeCost(p);
    let best = 'weapon';
    let score = Number(attackDamage(p)) * (taps + auto) / Number(price) * (strategy === 'weapon' ? 4 : 1);
    for (const f of familiars) {
      const state = p.familiars[f.id];
      const level = state?.level ?? 0;
      const offer = familiarOffer(f, level, 1, p.essence);
      const dps = familiarStats(f, { level: 1, enhancements: state?.enhancements ?? [] },p.attributes.familiarDamage).dps;
      const weight = permanentPower(p.prestigeBonus) * (strategy === 'familiars' ? 4 : 1);
      if (offer.nextCost && weight*dps/Number(offer.nextCost) > score) {
        best = { familiar:f.id, quantity:1 }; score = weight*dps/Number(offer.nextCost);
      }
      const e = f.enhancements.find(e => e.level <= level && !state.enhancements.includes(e.level));
      if (e && weight*dps*level*(e.multiplier-1)/Number(e.cost) > score) {
        best = {familiar:f.id, enhancement:e.level}; score = weight*dps*level*(e.multiplier-1)/Number(e.cost);
      }
    }
    const next = buyUpgrade(p,best);
    if (next === p) break;
    p = next;
  }
  for (const [slot,id] of p.abilitySlots.entries()) if (id && !p.autoCastBySlot[slot]) p = configureAutoCast(p,slot,'available');
}

for (const [runIndex, goal] of goals.entries()) {
  let nextAuto = clock + combatInterval(p,clock), nextTap = clock + 1000/taps, nextShop = clock;
  let startEnemy = clock, startFloor = clock, startDungeon = clock;
  const remainder = {};
  let kills = [], floors = [], levelTen;
  const runStart = clock;
  function hit(action, autocast=false) {
    if (!p.hp || p.dungeonIndex >= goal) return;
    const move = resolveAttack(p,action,Math.floor(steps),clock,random,autocast);
    if (!move) return;
    steps -= move.spend;
    const result = strike(move.progress,move.damage,false,clock,random);
    p = result.progress;
    if (!result.defeated) return;
    if (!levelTen && levelProgress(p.xp).level >= 10) levelTen={dungeon:p.dungeonIndex+1,floor:floors.length+1,minutes:(clock-runStart)/60000};
    kills.push({kind:result.defeated.kind,seconds:(clock-startEnemy)/1000});
    startEnemy = clock;
    if (result.loot?.id) {
      const item = itemById.get(result.loot.id);
      const worn = itemById.get(p.gear.equipped[item.slot]);
      if (!worn || (item.stats.damage ?? 0) > (worn.stats.damage ?? 0)) p = {...p,gear:changeGear(p.gear,'equip',item.id)};
    }
    if (kills.length === 10) {
      floors.push({floor:floors.length+1,seconds:(clock-startFloor)/1000,kills});
      kills = []; startFloor = clock;
    }
  }
  while (p.dungeonIndex < goal) {
    if (clock >= nextShop) { shop(); nextShop = clock + 5000; }
    if (mode === 'offline') {
      let floor = Number(p.floorId);
      const result = simulateOffline(p, clock, clock + away, random, (kind, time) => {
        kills.push({ kind, seconds: (time - startEnemy) / 1000 });
        startEnemy = time;
        if (kind !== 'ordinary') {
          floors.push({ floor: floor++, seconds: (time - startFloor) / 1000, kills });
          kills = [];
          startFloor = time;
        }
      });
      p = result.progress;
      clock += away; steps += away*stepsPerHour/3600000;
    } else {
      clock += tick;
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
    if (!p.hp) {
      console.log(JSON.stringify({run:p.lifetime.prestiges,dungeon:p.dungeonIndex+1,minutes:+((clock-startDungeon)/60000).toFixed(2),
        essence:p.runEssence,spent:p.runEssence-p.essence,infusions:p.weaponUpgrades,familiars:p.familiars,level:levelProgress(p.xp).level,
        levelTen,wall:floors.reduce((longest,f)=>!longest||f.seconds>longest.seconds?{floor:f.floor,seconds:f.seconds}:longest,null),echoes:prestigeReward(p),legacy:p.gear.prestigeLevel,floors},(_,v)=>typeof v==='bigint'?String(v):v));
      startDungeon = clock; floors=[]; p=beginNextRun(p);
    }
  }
  const reborn=ascend(p);
  if (reborn===p && runIndex < goals.length - 1) throw new Error('Reach the Rebirth unlock before starting a subsequent run');
  p=reborn; steps=0;
}
