import test from 'node:test';
import assert from 'node:assert/strict';
import {
  armorSlots, attributeIds, changeGear, collect, compareEquipment, equipTarget, equippedBonuses,
  startGear, inventoryItems, salvagePreview, salvageSelected, itemById, craft, craftCost,
} from '../src/dungeon/equipment.ts';
import {attributes, startCampaign, migrateCampaign, serializeCampaign} from '../src/dungeon/progression.ts';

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
    [wear(startGear(),'rare/helmet/damage'),'rare/boots/damage',[1,2,'Gain']],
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
  let gear = wear(startGear(3),'ring/hunter');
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
