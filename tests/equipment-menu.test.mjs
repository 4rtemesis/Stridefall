import test from 'node:test';
import assert from 'node:assert/strict';
import {
  armorSlots, attributeIds, changeGear, collect, compareEquipment, equipTarget, equippedBonuses,
  conversionOffer, convertFragments, startGear, inventoryItems, salvagePreview, salvageSelected, itemById, craft, craftCost,
} from '../src/dungeon/equipment.ts';
import {effectiveAttributes, previewEquipment, attributes, startCampaign, migrateCampaign, serializeCampaign} from '../src/dungeon/progression.ts';

const add = (gear,id) => collect(gear,{id,scraps:0});
const wear = (gear,id) => changeGear(add(gear,id),'equip',id);

test('v20 migration removes only Common fragments and never awards extra scraps',()=>{
  const gear = {...wear(startGear(),'epic/helmet/assassin'), scraps:100,
    fragments:{common:77,uncommon:8,rare:9,epic:10}};
  const reload = p=>migrateCampaign(JSON.parse(serializeCampaign(p)));
  const p = reload({...startCampaign(),balanceVersion:20,gear});
  assert.deepEqual(p.gear.fragments,{uncommon:8,rare:9,epic:10});
  assert.equal(p.gear.scraps,100);
  assert.deepEqual(p.gear.owned,gear.owned);
  assert.deepEqual(p.gear.equipped,gear.equipped);
  assert.deepEqual(reload(p).gear,p.gear);
});

test('comparison matches actual gear stats including set thresholds without mutating gear',()=>{
  const full = armorSlots.map(s=>'epic/'+s+'/assassin').reduce(wear,startGear());
  for (const [base,id,change] of [
    [full,'uncommon/boots/haste',[4,3,'Lose']],
    [wear(startGear(),'rare/helmet/damage-critical'),'rare/boots/damage-critical',[1,2,'Gain']],
  ]) {
    const gear = add(base,id);
    const original = structuredClone(gear);
    const item = itemById.get(id);
    const preview = compareEquipment(gear,item,item.slot,attributes);
    assert.deepEqual(gear,original);
    const swap = changeGear(gear,'equip',id);
    const before = equippedBonuses(gear).stats, after = equippedBonuses(swap).stats;
    for (const stat of attributeIds)
      assert.equal(preview.deltas.find(d=>d.stat===stat)?.value ?? 0,after[stat]-before[stat]);
    const [{from,to,effects}] = preview.changes;
    assert.deepEqual([from,to,effects[0].split(' ')[0]],change);
  }
});

test('ring shortcuts fill the open slot then replace only the filtered ring',()=>{
  let gear = wear(startGear(6),'ring/hunter');
  for (const [id,filter] of [['ring/gleaner',undefined],['ring/caller','ring2']]) {
    gear = add(gear,id);
    const ringSlot = equipTarget(gear,itemById.get(id),filter);
    assert.equal(ringSlot,'ring2');
    gear = changeGear(gear,{ringSlot},id);
    assert.equal(gear.equipped.ring,'ring/hunter');
    assert.equal(gear.equipped.ring2,id);
  }
  assert.deepEqual(inventoryItems(gear,'ring2').map(i=>i.id),['ring/gleaner']);
});

test('stale salvage attempts protect entire equipped and favourite stacks',()=>{
  const id='epic/helmet/assassin';
  const gear=add(add(startGear(),id),id);
  const preview=salvagePreview(gear,inventoryItems(gear));
  assert.equal(preview.count,2);
  assert.equal(preview.fragments.epic,2);
  for (const action of ['equip','lock']) {
    const safe=changeGear(gear,action,id);
    assert.equal(salvagePreview(safe,[itemById.get(id)]).count,0);
    assert.equal(changeGear(safe,'salvage',id),safe);
    assert.equal(salvageSelected(safe,preview.selection),safe);
  }
  const result=salvageSelected(gear,preview.selection);
  assert.equal(result.scraps,preview.scraps);
  assert.equal(result.fragments.epic,2);
  assert.equal(salvageSelected(result,preview.selection),result);
});

test('repeated common crafts and swaps spend scraps once and retain every item',()=>{
  const target={slot:'boots',rarity:'common'};
  let gear={...startGear(),scraps:craftCost(target)*3};
  for(let i=0;i<3;i++){
    const result=craft(gear,target,()=>0);
    gear=changeGear(result.gear,'equip',result.id);
    assert.equal(inventoryItems(gear).length,i);
    gear=changeGear(gear,'unequip',result.id);
    assert.equal(inventoryItems(gear).length,i+1);
  }
  assert.equal(gear.scraps,0);
  assert.deepEqual(gear.fragments,{uncommon:0,rare:0,epic:0});
});

test('the forge only converts scraps or an adjacent tier after the destination unlock',()=>{
  const initial = {...startGear(),scraps:127,fragments:{uncommon:127,rare:9,epic:0}};
  for (const [tier,dungeon] of [['uncommon',4],['rare',7],['epic',11]]) {
    const locked = {...initial,highestDungeon:dungeon-1,fragments:{...initial.fragments,rare:10}};
    assert.equal(convertFragments(locked,tier,1,0),locked);
    const open = {...locked,highestDungeon:dungeon};
    assert.notEqual(convertFragments(open,tier,1,0),open);
  }
  const g={...initial,highestDungeon:11};
  assert.equal(conversionOffer(g,'uncommon').max,6);
  assert.equal(conversionOffer(g,'rare').max,12);
  assert.equal(conversionOffer(g,'epic').source,'rare');
  assert.equal(convertFragments(g,'epic',1,0),g);
  assert.equal(convertFragments(g,'common',1,0),g);
  for(const count of [0,-1,0.5,NaN,Infinity,7])assert.equal(convertFragments(g,'uncommon',count,0),g);
  const a=convertFragments(g,'uncommon',6,0);
  assert.equal(a.scraps,7);
  assert.deepEqual(a.fragments,{uncommon:133,rare:9,epic:0});
  const b=convertFragments(a,'rare',13,1);
  assert.equal(b.scraps,7);
  assert.deepEqual(b.fragments,{uncommon:3,rare:22,epic:0});
  const c=convertFragments(b,'epic',2,2);
  assert.deepEqual(c.fragments,{uncommon:3,rare:2,epic:2});
  assert.equal(c.scraps,7);
  assert.equal(g.scraps,127);
  assert.deepEqual(g.fragments,initial.fragments);
});

test('preview tracks actual effective stats, set thresholds, enchants and ring effects without mutating saves',()=>{
  const p={...startCampaign(),wisps:{attributes:5000},expeditionBuffs:{enlightenment:3000}};
  const id='epic/boots/all-round';
  p.gear=add(armorSlots.map(slot=>'epic/'+slot+'/assassin').reduce(wear,startGear(4)),id);
  p.gear.owned[id].recipe='harmony';
  p.gear.owned[id].recipeRank=2;
  const original=structuredClone(p);
  const diff=previewEquipment(p,itemById.get(id),'boots',1);
  assert.deepEqual(original,p);
  assert.equal(diff.changes[0].triggers[0].threshold,4);
  assert.equal(diff.changes[0].triggers[0].gained,false);
  assert.deepEqual(diff.effects,[{recipe:'harmony',value:2}]);
  const swapped={...p,gear:changeGear(p.gear,'equip',id)};
  for (const stat of attributeIds) {
    assert.equal(diff.deltas.find(d=>d.stat===stat)?.value??0,effectiveAttributes(swapped,1)[stat]-effectiveAttributes(p,1)[stat]);
  }
  const ring=add(wear(p.gear,'ring/caller'),'ring/archon');
  const replace=previewEquipment({...p,gear:ring},itemById.get('ring/archon'),'ring',1);
  assert.deepEqual(replace.unique,[{ring:'caller',gained:false},{ring:'archon',gained:true}]);
  assert.equal(ring.equipped.ring,'ring/caller');
});

test('inventory attribute filter includes enchanted items and combines slot and rarity',()=>{
  let gear=startGear(3);
  const item=itemById.get('common/helmet/damage');
  gear=collect(gear,{id:item.id,scraps:0});
  gear.owned[item.id]={...gear.owned[item.id],enchantment:{stat:'abilityPower',level:2}};
  assert.ok(inventoryItems(gear,'helmet','common',['abilityPower']).some(i=>i.id===item.id));
  assert.ok(inventoryItems(gear,'helmet','common',['damage','critical']).some(i=>i.id===item.id));
  assert.equal(inventoryItems(gear,'boots','common',['damage']).length,0);
  assert.equal(inventoryItems(gear,'helmet','common',['critical']).length,0);
});
