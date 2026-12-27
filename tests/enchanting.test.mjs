import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colors, recipes, rankedEffect } from '../src/dungeon/runes.ts';
import { changeGear, collect, equippedBonuses, itemById, ownedItemStats, startGear, salvageSelected, salvagePreview, inventoryItems } from '../src/dungeon/equipment.ts';
import { startCampaign, resolveAttack, strike, abilityDescription, previewEquipment, migrateCampaign, serializeCampaign, catchWisp } from '../src/dungeon/progression.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';

const boots = 'common/boots/autoRage';
const chest = 'common/chestguard/autoRage';
function wear(gear, id, recipe, rank = 1) {
  gear = changeGear(collect(gear, { id, scraps: 0 }), 'equip', id);
  return { ...gear, owned: { ...gear.owned, [id]: { rank: 0, recipe, recipeRank: rank } } };
}
const player = gear => ({
  ...startCampaign(), gear, hp: 1000000n, weaponUpgrades: 10, xp: 1000000, rage: 100,
  abilitySlots: ['rupture','keenEdge','enrage','rageSurge','sunder'],
});
const roll = () => 0.99;
const hit = (p, action, time, auto = false) => resolveAttack(p, action, 1000, time, roll, auto);
const reload = p => migrateCampaign(JSON.parse(serializeCampaign(p)));

test('the ten recipes balance dust across all five colors and charge once per rank', () => {
  assert.equal(Object.keys(recipes).length, 10);
  for (const color of colors) {
    const costs = Object.values(recipes).map(r => r.cost[color]).filter(Boolean);
    assert.deepEqual(costs.sort((a,b)=>a-b), [6,12,12,30]);
  }
  for (const [id, recipe] of Object.entries(recipes)) {
    let gear = changeGear(collect(startGear(4),{id:boots,scraps:0}), 'equip', boots);
    gear.runes = Object.fromEntries(colors.map(c=>[c,500]));
    const enchanted = changeGear(gear,{recipe:id},boots);
    assert.equal(enchanted.owned[boots].recipeRank,1);
    for (const c of colors) assert.equal(enchanted.runes[c],500-(recipe.cost[c]??0));
  }
  assert.match(rankedEffect('flurry',5), /Maximum \+150%/);
});

test('migration preserves retained effects below Legacy 4 and refunds actual old dust once', () => {
  const gear = wear(startGear(2),boots,'flurry',3);
  for (const [id,recipe] of [['a','berserking'],['b','fury'],['c','chorus'],['d','harvest']]) {
    gear.owned[id] = { rank:2, recipe, recipeRank:2, locked:true };
  }
  const p = reload({...startCampaign(),gear,balanceVersion:24});
  assert.deepEqual(p.gear.runes,{crimson:80,azure:30,violet:50,verdant:0,golden:30});
  assert.equal(equippedBonuses(p.gear).effects.flurry,3);
  assert.deepEqual(p.gear.owned.a,{rank:2,locked:true});
  assert.deepEqual(reload(p),p);
  const upgraded = changeGear({...p.gear,prestigeLevel:4},{recipe:'flurry',previous:'flurry'},boots);
  const removed = changeGear(upgraded,'disenchant',boots);
  assert.equal(removed.runes.crimson,80-30+37);
  assert.equal(removed.runes.azure,30+22);
});

test('Empowered scales only the selected piece and inspection agrees with equip preview', () => {
  const gear = wear(wear(startGear(4),boots,'harmony',2),chest,'empowered',10);
  const item = itemById.get(chest);
  const intrinsic = ownedItemStats(item,gear.owned[chest]);
  assert.deepEqual(intrinsic,[['autoRage',9]]);
  const bare = changeGear(gear,'unequip',chest);
  assert.equal(equippedBonuses(gear).stats.autoRage-equippedBonuses(bare).stats.autoRage,9);
  assert.deepEqual(previewEquipment(player(bare),item,'chestguard',0).deltas,[{stat:'autoRage',value:9}]);
  const ring = changeGear(collect({...gear,runes:{...gear.runes,violet:100}}, {id:'ring/comet',scraps:0}),'equip','ring/comet');
  assert.equal(changeGear(ring,{recipe:'empowered'},'ring/comet'),ring);
});

test('Persistence stacks additively and keeps tick frequencies and costs fixed', () => {
  const p = player(wear(wear(startGear(4),boots,'persistence',5),chest,'persistence',5));
  for(const [action,key] of [['enrage','enrageUntil'],['keenEdge','keenEdgeUntil']]) {
    assert.equal(hit(p,action,1000).progress[key],14000);
    assert.match(abilityDescription(p,action,1000).join(''), /13s/);
  }
  assert.equal(hit(p,'sunder',1000).progress.sunder.until,20500);
  const bleed=hit(p,'rupture',1000).progress.bleeds[0];
  assert.deepEqual([bleed.nextTick,bleed.remaining],[3000,13]);
  const surge=hit(p,'rageSurge',1000).progress.rageSurge;
  assert.deepEqual([surge.nextTick,surge.remaining],[2000,7]);
});

test('Stillness splits the offline batch at thirty seconds and actual inputs restart the timer', () => {
  const p=player(wear(startGear(4),boots,'stillness',10));
  const before=hit(p,'auto',29999).damage, after=hit(p,'auto',30000).damage;
  assert.equal(after, (before*120n+50n)/100n);
  assert.equal(simulateOffline(p,0,40000,roll).progress.runEssence,14n*before+6n*after);
  for (const [action,auto] of [['normal',false],['rupture',true],['ultimate',false]]) {
    const moved=hit(p,action,31000,auto).progress;
    assert.equal(moved.lastActivityAt,31000);
    assert.equal(hit(moved,'auto',60999).damage,before);
    assert.equal(hit(moved,'auto',61000).damage,after);
  }
});

test('Scavenger carries fractional scraps across income sources and excludes spending', () => {
  let gear=wear(startGear(4),boots,'scavenger');
  for(let i=0;i<100;i++) gear=collect(gear,{scraps:1});
  assert.equal(gear.scraps,103);
  gear=collect(gear,{scraps:-20,id:chest});
  assert.equal(gear.scraps,83);
  const preview=salvagePreview(gear,inventoryItems(gear));
  assert.equal(salvageSelected(gear,preview.selection).scraps,gear.scraps+preview.scraps);
});

test('Titan, Longstride, Wisdom and Resonance use their specified targets', () => {
  const ordinary=player(wear(startGear(4),boots,'titan',10));
  for(const [floorId,encounterId,elite] of [['1','1',false],['1','10',true],['10','10',true]]) {
    const p={...ordinary,floorId,encounterId};
    const base=hit({...p,gear:startGear(4)},'auto',0).damage;
    assert.equal(hit(p,'auto',0).damage,elite?base*3n/2n:base);
  }
  const stride=player(wear(startGear(4),boots,'stride',10));
  assert.equal(hit(stride,'ultimate',0).damage,2n*hit({...stride,gear:startGear(4)},'ultimate',0).damage);
  const wise=player(wear(startGear(4),boots,'wisdom',10));
  const boss={...wise,floorId:'10',encounterId:'10',hp:1n};
  const base=strike({...boss,gear:startGear(4)},1n).defeated.xp;
  assert.equal(strike(boss,1n).defeated.xp,Math.floor(base*1.3));
  const resonant=player(wear(startGear(4),boots,'resonance',10));
  const buff=catchWisp(resonant,'attributes',100);
  assert.equal(catchWisp(buff,'attributes',1000).wisps.attributes,900100);
  assert.equal(catchWisp(catchWisp(resonant,'fury',100),'fury',200).wisps.fury,22700);
});
