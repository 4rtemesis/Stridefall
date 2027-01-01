import { weaponBalance } from '../src/dungeon/balance.ts';
import { shopFamiliars, familiars, familiarOffer, nextBlade, purchasedBladeRank, unmodifiedDps } from '../src/dungeon/familiars.ts';
import { ascend, buyUpgrade, startCampaign, currentEncounter, beginNextRun, strike, upgradeCost, familiarCombatStats, resolveAttack, expectedCritPower, critOdds, criticalChance, combatInterval } from '../src/dungeon/progression.ts';
import { changeGear, collect, armorSlots } from '../src/dungeon/equipment.ts';

const trial = process.argv.find(arg => arg.startsWith('--mid-growth='));
if (trial) {
  const growth = Number(trial.split('=')[1]);
  if (!Number.isFinite(growth) || growth <= 1) throw Error('Growth must be greater than one');
  weaponBalance.midGrowth = {numerator: BigInt(Math.round(growth*1000)), denominator:1000n};
}
const strategies = ['rush', 'roster', 'infusion', 'efficiency', 'affordable', 'idle', 'mixed', 'rebirth'];
const checkpoints = [5, 8, 12, 20, 25, 30];
const round = n => Number(n.toPrecision(4));
const shares = values => values.map(n => round(100 * n / values.reduce((a,b) => a+b,0)));
const policyTaps = (strategy, dungeon) => strategy === 'idle' || (strategy === 'mixed' && dungeon % 2 === 0) ? 0 : 5;

function sources(p, taps) {
  const odds = critOdds(criticalChance(p, 0));
  const expected = action => [[1-odds.any,1],[odds.ordinaryCrit,odds.supercrit],[odds.supercrit,0]]
    .reduce((sum,[weight,roll]) => weight ? sum + weight * Number(resolveAttack(p, action, 0, 0, () => roll)?.damage ?? 0n) : sum, 0);
  const familiar = familiarCombatStats(p, 0);
  return [familiar.total, expected('auto') * 1000 / combatInterval(p,0), expected('normal') * taps];
}

// Price and commit the same single purchases as the shop. Score neutral marginal DPS.
// Baseline runs have no gear, attributes or Echoes, so this score is independent of the target.
const levelCosts = new Map(familiars.map(f => {
  const cumulative = [0n];
  for (let i = 0; i < 1000; i++) cumulative.push(cumulative[i] + familiarOffer(f,i,1,0n).cost);
  return [f.id,cumulative];
}));
function shop(initial, strategy, taps, log) {
  let p = initial;
  const hits = strategy === 'familiarOnly' ? 0 : (taps + 1000 / combatInterval(p,0)) * expectedCritPower(criticalChance(p,0));
  for (;;) {
    let best;
    function offer(action, category, cost, gain) {
      if (strategy === 'affordable' && cost > p.essence) return;
      const weight = (strategy === 'roster' && ['level','enhancement'].includes(category)) ||
        (strategy === 'infusion' && category === 'infusion') ? 4 : 1;
      const score = weight * gain / Number(cost);
      if (score > (best?.score ?? 0)) best = { action, category, cost, score };
    }
    offer('weapon','infusion',upgradeCost(p), Number(2n ** BigInt(p.weaponUpgrades)) * hits);
    for (const f of shopFamiliars(p.familiars)) {
      const state = p.familiars[f.id], level = state?.level ?? 0;
      const dps = Number(unmodifiedDps(f,state));
      const value = 1;
      if (!level && strategy === 'rush') {
        best = { action:{familiar:f.id,quantity:1}, category:'unlock',cost:f.unlockCost };
        break;
      }
      const levelOffer = familiarOffer(f,level,1,p.essence);
      if (levelOffer.count) offer({familiar:f.id,quantity:1},level ? 'level' : 'unlock',
        levelOffer.cost, value * (level ? dps / level : f.baseDps));
      if (!state) continue;
      for (const e of f.enhancements) {
        if (e.level > level) {
          const prices = levelCosts.get(f.id);
          const cost = prices[e.level] - prices[level] + e.cost;
          const gain = value * (dps / level * e.level * e.multiplier - dps);
          offer({familiar:f.id,goal:e.level},'enhancement',cost,gain);
          break;
        }
        if (!state.enhancements.includes(e.level))
          offer({familiar:f.id,enhancement:e.level},'enhancement',e.cost,value*dps*(e.multiplier-1));
      }
      const blade = nextBlade(f,state);
      // Neutral budgets leave the affinity slot empty. Specializations evaluate an equipped rank.
      if (blade?.unlocked && p.equippedBlade === f.id) {
        const upgraded = buyUpgrade({...p,essence:blade.cost},{familiar:f.id,blade:true});
        const total = build => sources(build,taps).reduce((sum,n)=>sum+n,0);
        offer({familiar:f.id,blade:true},'blade',blade.cost,total(upgraded)-total(p));
      }
    }
    if (!best || best.cost > p.essence) break;
    const before = p;
    if (best.action.goal) {
      const { familiar, goal } = best.action;
      while (p.familiars[familiar].level < goal) {
        p = buyUpgrade(p,{familiar,quantity:1});
        log.counts.level = (log.counts.level ?? 0) + 1;
      }
      p = buyUpgrade(p,{familiar,enhancement:goal});
    } else p = buyUpgrade(p,best.action);
    if (p === before) throw Error('Invalid offer ' + JSON.stringify(best.action));
    log.counts[best.category] = (log.counts[best.category] ?? 0) + 1;
    if (log.last !== best.category) {
      log.switches += Number(!!log.last);
      log.last = best.category;
      if (log.sequence.length < 16) log.sequence.push(best.category);
    }
    if (best.category === 'unlock') {
      const f = familiars.find(f => f.id === best.action.familiar);
      const old = familiars.reduce((sum,f) => sum + unmodifiedDps(f,before.familiars[f.id]),0n);
      log.unlocks[f.id] = { dungeon:p.dungeonIndex+1, boost:old ? round(100*f.baseDps/Number(old)) : null };
    }
  }
  return p;
}

function snapshot(p, taps) {
  const dps = sources(p,taps);
  return { infusion:p.weaponUpgrades, levels:familiars.map(f=>p.familiars[f.id]?.level ?? 0),
    ranks:familiars.map(f=>purchasedBladeRank(p.familiars[f.id])),
    roster:shares(familiars.map(f=>Number(unmodifiedDps(f,p.familiars[f.id])))),
    sources:shares(dps), dps:round(dps.reduce((a,b)=>a+b,0)) };
}
const newLog = () => ({ counts:{}, switches:0, sequence:[], unlocks:{} });
function campaign(strategy) {
  let p = startCampaign(), seconds = 0;
  const log = newLog(), results = {};
  const bankAt = [2,5,8,11,14,17,20,23,26,29];
  let banks = 0;
  while (p.dungeonIndex < checkpoints.at(-1)) {
    const dungeon = p.dungeonIndex + 1;
    const taps = policyTaps(strategy,dungeon);
    let longest = 0;
    while (p.dungeonIndex === dungeon-1) {
      p = shop(p,strategy,taps,log);
      const dps = sources(p,taps).reduce((a,b)=>a+b,0);
      const fight = Number(p.hp)/dps;
      seconds += fight;
      longest = Math.max(longest,fight);
      const end = currentEncounter(p).enemy.kind === 'boss';
      if (end && checkpoints.includes(dungeon) && !results[dungeon]) results[dungeon] = { ...snapshot(p,taps), days:round(seconds/86400), bank:String(p.prestigeBonus), longestHours:round(longest/3600) };
      p = strike(p,p.hp,false,0,()=>0.75).progress;
      if (!p.hp) p = beginNextRun(p);
    }
    if (strategy === 'rebirth' && dungeon === bankAt[banks]) {
      p = ascend(p);
      banks++;
    }
  }
  return { ...log, results };
}

function references() {
  const rows = {};
  for (const budget of [10n**15n,10n**27n,10n**40n,10n**50n]) {
    const p = shop({...startCampaign(), essence:budget, dungeonIndex:7},'efficiency',5,newLog());
    const gear = [...armorSlots.map(s=>'epic/'+s+'/wildstalker'),'ring/caller'].reduce((g,id) =>
      changeGear(collect(g,{id,scraps:0}),'equip',id), {...p.gear,prestigeLevel:4});
    const variants = {
      neutral:p, Bond:{...p,attributes:{...p.attributes,familiarDamage:20}},
      Power:{...p,attributes:{...p.attributes,damage:20}}, Precision:{...p,attributes:{...p.attributes,critical:20}},
      Haste:{...p,attributes:{...p.attributes,haste:20}}, Echoes:{...p,prestigeBonus:1000},
      wildstalker:{...p, gear:changeGear(gear,'unequip','ring/caller')},
      packcaller:{...p, gear:changeGear(collect({...p.gear,prestigeLevel:4},{id:'ring/caller',scraps:0}),'equip','ring/caller')},
      wildstalkerPackcaller:{...p,gear}, expedition:{...p,expeditions:{roster:{dragon:{rank:10}}},expeditionBuffs:{companionship:60000}},
    };
    // Give specialized builds the same total budget, reserving some Essence for the selected blade.
    for (const f of familiars) {
      let specialized = shop({...startCampaign(),essence:budget*9n/10n,dungeonIndex:7},'efficiency',5,newLog());
      specialized = {...specialized,essence:specialized.essence+budget/10n};
      for (;;) {
        const next = buyUpgrade(specialized,{familiar:f.id,blade:true});
        if (next===specialized) break;
        specialized=next;
      }
      if (specialized.familiars[f.id]?.blade) variants[f.id+'Blade']=buyUpgrade(specialized,{familiar:f.id,equipBlade:true});
    }
    rows[budget] = { ...snapshot(p,5), sensitivity:Object.fromEntries(Object.entries(variants).map(([key,v]) => {
      const active = sources(v,5), idle = [active[0], active[1],0];
      return [key,{active:shares(active),idle:shares(idle),dps:round(active.reduce((a,b)=>a+b))}];
    })) };
  }
  return rows;
}
// Equal Essence per familiar is a separate reference for an unspecialized roster.
function equalInvestment(budget) {
  const rows = familiars.map(f => {
    let p = {...startCampaign(), dungeonIndex:7, essence:budget};
    while (true) {
      const state = p.familiars[f.id];
      const e = f.enhancements.find(e => e.level <= (state?.level ?? 0) && !state.enhancements.includes(e.level));
      const blade = nextBlade(f,state);
      const action = e ? {familiar:f.id, enhancement:e.level} : blade?.unlocked ? {familiar:f.id,blade:true} : {familiar:f.id,quantity:1};
      const next = buyUpgrade(p,action);
      if (next === p) break;
      p = next;
    }
    const state = p.familiars[f.id];
    return {level:state.level,dps:Number(unmodifiedDps(f,state))};
  });
  return {levels:rows.map(r=>r.level),roster:shares(rows.map(r=>r.dps))};
}
const unlockBenchmarks = familiars.slice(1).map(f => {
  const increases = [1n, 2n].map(factor => {
    const prior = shop({...startCampaign(), dungeonIndex:f.index-1, essence:f.unlockCost*factor},'familiarOnly',0,newLog());
    const old = familiars.reduce((sum,other)=>sum+unmodifiedDps(other,prior.familiars[other.id]),0n);
    return round(100*f.baseDps/Number(old));
  });
  return {id:f.id,increases};
});
const mature = [];
for (let power=34; power<=42; power++)
  for (const factor of [1n,2n,4n,8n]) mature.push(equalInvestment(factor * 10n**BigInt(power)));
const matureShares = familiars.map((_,i)=>round(mature.reduce((sum,row)=>sum+row.roster[i],0)/mature.length));
console.log(JSON.stringify({matureShares,unlockBenchmarks,paybackMinutes:familiars.map(f=>round(Number(f.unlockCost)/f.baseDps/60)),fixed:references(), equal:Object.fromEntries([30,33,36,39,42].map(n=>[n,equalInvestment(10n**BigInt(n))])),
  campaign:Object.fromEntries(strategies.map(s=>[s,campaign(s)]))},null,2));
