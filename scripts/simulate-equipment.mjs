// Replay the campaign loot schedule. Each run banks after a new personal best.
import { armorSlots, changeGear, collect, craft, itemById, itemStats, rollLoot, sets, startGear } from '../src/dungeon/equipment.ts';
import { prestigeLevel } from '../src/dungeon/balance.ts';
import { campaignDungeon } from '../src/dungeon/definition.ts';
import { criticalChance, earnedPoints, echoesFor, levelProgress, resolveAttack, startCampaign } from '../src/dungeon/progression.ts';

const trials = 300;
const route = [];
let xp = 0, bank = 0, essence = 0n;
for (let d = 1; d <= 22; d++) {
  const enemies = campaignDungeon(d-1).floors.flatMap((floor,i) => floor.encounters.map(e => ({kind:e.kind, floor:i+1})));
  for (const f of campaignDungeon(d-1).floors) for (const e of f.encounters) {
    xp += e.xp;
    essence += e.hp;
  }
  route.push({xp, level:levelProgress(xp).level, enemies, legacy:prestigeLevel(bank)});
  if (d >= 2) bank += Number(echoesFor(essence));
}
const pieces = Object.keys(sets).map(name => armorSlots.map(slot => 'epic/'+slot+'/'+name));
const assassin = pieces[Object.keys(sets).indexOf('assassin')];
const precision = (gear,id) => id ? itemStats(itemById.get(id),0,gear.owned[id].variation).find(([stat]) => stat==='critical')?.[1] ?? 0 : 0;

for (const crafting of [false,true]) {
  const results = [];
  for (let seed=1;seed<=trials;seed++) {
    let state=Math.imul(seed,2654435761)>>>0;
    const random = () => ((state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32);
    let gear=startGear(), epicClears=0, crafts=0, drops=0, guardians=0;
    const result={};
    function wear(id) {
      const item=itemById.get(id);
      if (item && !item.ring && precision(gear,id)>precision(gear,gear.equipped[item.slot])) gear=changeGear(gear,'equip',id);
    }
    for (let goal=2;goal<=22;goal++) {
      gear={...gear,prestigeLevel:route[goal-1].legacy};
      for (let d=1;d<=goal;d++) {
        gear={...gear,highestDungeon:Math.max(d,gear.highestDungeon)};
        for (const {kind,floor} of route[d-1].enemies) {
          const loot=rollLoot(gear,kind,random,d,floor);
          if (!loot.scraps && !loot.id && !loot.fragments) continue;
          gear=collect(gear,loot);
          if (loot.id) wear(loot.id);
          if (goal===2 && d===1) {
            if (loot.id || loot.duplicate) drops++;
            if (kind==='guardian' && loot.id) guardians++;
          }
        }
        if (goal===2 && d===1) Object.assign(result,{drops,guardians,scraps:gear.scraps});
        if (d>=10) epicClears++;
        if (crafting && gear.highestDungeon>=11) {
          for (const id of assassin) {
            if (gear.owned[id]) continue;
            const slot=itemById.get(id).slot;
            while (!gear.owned[id]) {
              const made=craft(gear,{slot,rarity:'epic'},random);
              if (!made.id) break;
              gear=made.gear;
              wear(made.id);
              crafts++;
            }
          }
        }
        if (pieces.some(ids => ids.every(id=>gear.owned[id]))) {
          result.any ??= goal;
          result.anyClears ??= epicClears;
        }
        if (assassin.every(id=>gear.owned[id])) {
          result.target ??= goal;
          result.targetClears ??= epicClears;
          result.crafts ??= crafts;
        }
      }
      const {xp,level}=route[goal-1];
      const p={...startCampaign(),gear,xp,rage:100,abilitySlots:['keenEdge']};
      const budget=earnedPoints(xp);
      p.attributes.critical=Math.min(50,budget);
      p.attributes.abilityPower=Math.max(0,budget-50);
      // Try each available two-piece Precision bonus alongside the strongest
      // individual pieces. A slightly smaller stat line can win the set bonus.
      let chance=criticalChance(p,0);
      for (const ids of pieces) {
        if (sets[itemById.get(ids[0]).set][2] !== 'critical') continue;
        const have=ids.filter(id=>gear.owned[id]);
        for (const [index, first] of have.entries()) for (const second of have.slice(index+1)) {
          const pair={...gear,equipped:{...gear.equipped,[itemById.get(first).slot]:first,[itemById.get(second).slot]:second}};
          const improved=criticalChance({...p,gear:pair},0);
          if (improved>chance) { chance=improved; p.gear=pair; }
        }
      }
      result['d'+goal]=chance;
      if (chance>=100) result.permanent ??= goal;
      if (level>=35 && criticalChance(resolveAttack(p,'keenEdge',0,0,random).progress,1)>=100) result.keen ??= goal;
    }
    results.push(result);
  }
  console.log({crafting,trials});
  for (const key of ['drops','guardians','scraps','d5','d10','d15','d20','keen','permanent','any','anyClears','target','targetClears','crafts']) {
    const values=results.map(r=>r[key]??Infinity).sort((a,b)=>a-b);
    const complete=values.filter(Number.isFinite);
    const mean=complete.length ? (complete.reduce((a,b)=>a+b)/complete.length).toFixed(2) : 'unreached';
    console.log(key,'count',complete.length,'mean among reached',mean,'p10/50/90',...[.1,.5,.9].map(q=>values[Math.ceil(q*trials)-1]));
  }
}
