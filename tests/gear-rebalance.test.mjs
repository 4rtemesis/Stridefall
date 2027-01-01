import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocatePoint, ascend, autoCastSlots, combatAutoRage, critOdds, critTier, criticalChance,
  earnedPoints, effectiveAttributes, essenceWispReward, expectedCritPower, familiarCombatStats, levelProgress,
  migrateCampaign, pendingPoints, resolveAttack, serializeCampaign, startCampaign,
} from '../src/dungeon/progression.ts';
import {
  items, armorSlots, canCraft, changeGear, collect, craft, emptyFragments, inventoryItems,
  rarityUnlocked, rollLoot, salvagePreview, salvageSelected, startGear,
} from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';

function atLevel(level) {
  let xp=0;
  while (levelProgress(xp).level<level) xp+=levelProgress(xp).required;
  return {...startCampaign(),xp};
}
const reload=p=>migrateCampaign(JSON.parse(serializeCampaign(p)));
const equip=(gear,id)=>changeGear(collect(gear,{id,scraps:0}),'equip',id);

test('allocation opens at ten, equipment works earlier, and rebirth resets points',()=>{
  for (const [level,total] of [[1,0],[5,0],[9,0],[10,1],[20,11],[30,21],[59,50]]) {
    const p=atLevel(level);
    assert.equal(earnedPoints(p.xp),total);
    assert.equal(pendingPoints(p),total);
    assert.equal(allocatePoint(p,'damage').attributes.damage,Number(total>0));
  }
  assert.equal(autoCastSlots(19),0);
  assert.equal(autoCastSlots(20),1);
  let p=atLevel(60);
  for(let i=0;i<51;i++) p=allocatePoint(p,'critical');
  assert.equal(p.attributes.critical,50);
  assert.equal(pendingPoints(p),1);
  const gear=equip(p.gear,'common/chestguard/damage');
  const next=ascend({...p,gear,runEssence:500272775000000n});
  assert.equal(pendingPoints(next),0);
  assert.equal(next.attributes.critical,0);
  assert.equal(effectiveAttributes(next).damage,6);
});

test('equipment, wisp and Enlightenment raise stats without enabling specialization',()=>{
  const p=atLevel(60);
  p.gear=equip(p.gear,'common/chestguard/haste');
  p.attributes.haste=24;
  p.expeditionBuffs={enlightenment:5000};
  p.wisps={attributes:5000};
  assert.equal(effectiveAttributes(p,0).haste,40);
  assert.equal(combatAutoRage(p,0),11);
  assert.equal(combatAutoRage(allocatePoint(p,'haste'),0),12);
});

test('crit tiers are mutually exclusive, including overflow beyond 200%',()=>{
  for(const [percent,regular,supercrit,power] of [[0,0,0,1],[50,50,0,5.5],[100,100,0,10],[125,75,25,12.5],[150,50,50,15],[200,0,100,20],[250,0,100,20]]) {
    const counts=[0,0,0];
    for(let i=0;i<100;i++) counts[critTier(percent,(i+0.5)/100)]++;
    assert.deepEqual(counts,[100-regular-supercrit,regular,supercrit]);
    assert.equal(expectedCritPower(percent),power);
    assert.equal(critOdds(percent).supercrit,supercrit/100);
  }
});

test('supercrits prime Exploit, apply perk damage once and keep Assassin effects',()=>{
  const p={...atLevel(60),weaponUpgrades:4,keenEdgeUntil:10000,keenPower:7.4,rage:100,abilitySlots:['crush','exploit']};
  p.attributes.critical=50;
  const hit=(state,action,roll)=>resolveAttack(state,action,0,0,()=>roll);
  assert.equal(criticalChance(p,0),125);
  assert.equal(hit(p,'auto',0.25).damage,168n);
  const superHit=hit(p,'normal',0.249);
  assert.equal(superHit.damage,328n);
  assert.ok(superHit.critical && superHit.supercrit && superHit.progress.exploitReady);
  assert.equal(hit(superHit.progress,'exploit',0).progress.exploitReady,false);
  assert.equal(hit(p,'crush',0).damage,3200n);
  const withSet=set=>({...p,gear:armorSlots.reduce((g,s)=>equip(g,'epic/'+s+'/'+set),startGear())});
  const assassin=withSet('assassin');
  assert.equal(hit(assassin,'crush',0).damage,hit(assassin,'crush',0.95).damage*2n);
  assert.ok(!items.some(item => item.set === 'executioner'));


});

test('batched offline crits and passive wisp estimates respect supercrit probabilities',()=>{
  const p={...atLevel(60),hp:10n**15n,weaponUpgrades:4};
  p.attributes.critical=124;
  for(const roll of [0.1,0.5]) {
    const hit=resolveAttack(p,'auto',0,1,()=>roll);
    const result=simulateOffline(p,0,20000,()=>roll);
    assert.equal(result.progress.runEssence,10n*hit.damage);
    assert.equal(result.progress.rage,40);
  }
  assert.equal(essenceWispReward(p,0),150n*(168n*3n+328n)/4n);
});

test('every guardian rolls 50%, final bosses guarantee both rewards and normals use the delayed tier',()=>{
  for(const [d,elite,normal] of [[1,'common','common'],[3,'uncommon','common'],[4,'uncommon','uncommon'],[6,'rare','uncommon'],[7,'rare','rare'],[10,'epic','rare'],[11,'epic','epic']]) {
    const gear={...startGear(),highestDungeon:d};
    assert.equal(rarityUnlocked(gear,elite),normal===elite);
    assert.ok(rollLoot(gear,'ordinary',()=>0,d,2).id.startsWith(normal+'/'));
    assert.ok(rollLoot(gear,'guardian',()=>0.499,d,1).id.startsWith(elite+'/'));
    const miss=rollLoot(gear,'guardian',()=>0.5,d,1);
    assert.equal(miss.id,undefined);
    assert.ok(miss.scraps>0);
    assert.deepEqual(miss.fragments,elite==='common' ? undefined : {[elite]:1});
    const boss=rollLoot(gear,'boss',()=>0.999,d,10);
    assert.ok(boss.id.startsWith(elite+'/'));
    assert.deepEqual(boss.fragments,elite==='common' ? undefined : {[elite]:1});
    assert.ok(boss.scraps>0);
  }
});

test('manual, bulk, duplicate and automatic salvage credit fragments per copy and persist through rebirth',()=>{
  const p=startCampaign();
  const id='epic/helmet/assassin';
  let g=collect(collect(p.gear,{id,scraps:0}),{id,scraps:0});
  g=changeGear(g,'salvage',id);
  assert.equal(g.fragments.epic,1);
  const loot=rollLoot(g,'ordinary',()=>0,6);
  g=collect(g,loot);
  g=collect(g,rollLoot(g,'ordinary',()=>0,6));
  assert.equal(g.fragments.uncommon,1);
  const preview=salvagePreview(g,inventoryItems(g));
  assert.equal(preview.fragments.epic,1);
  g=salvageSelected(g,preview.selection);
  assert.deepEqual(g.fragments,{uncommon:2,rare:0,epic:2});
  assert.equal(salvageSelected(g,preview.selection),g);
  assert.deepEqual(reload(ascend({...p,gear:g,runEssence:500272775n})).gear.fragments,g.fragments);
});

test('craft requires matching fragments, never targets a set, and skips owned items',()=>{
  const t={slot:'boots',rarity:'epic',set:'assassin'};
  const g={...startGear(),highestDungeon:11,scraps:800,fragments:{...emptyFragments(),rare:100,epic:3}};
  assert.equal(canCraft(g,t),false);
  assert.equal(craft(g,t).gear,g);
  const first=craft({...g,fragments:{...g.fragments,epic:8}},t,()=>0);
  assert.equal(first.id,'epic/boots/pure-damage');
  assert.equal(first.gear.fragments.epic,4);
  const second=craft(first.gear,t,()=>0);
  assert.notEqual(second.id,first.id);
  assert.equal(second.gear.scraps,0);
  assert.equal(second.gear.fragments.epic,0);
  assert.equal(second.gear.fragments.rare,100);
});

test('v18 refunds only overspent builds, keeps owned upgrades and initializes fragments once',()=>{
  const p={...atLevel(20),balanceVersion:18};
  p.attributes.damage=19;
  p.gear=equip(p.gear,'common/helmet/haste');
  delete p.gear.fragments;
  const owned=p.gear.owned[p.gear.equipped.helmet];
  Object.assign(owned,{rank:2,recipe:'berserking',locked:true});
  const migrated=reload(p);
  assert.equal(migrated.attributes.damage,0);
  assert.equal(pendingPoints(migrated),11);
  assert.equal(effectiveAttributes(migrated).haste,4);
  assert.deepEqual(migrated.gear.owned[p.gear.equipped.helmet],{rank:2,locked:true,isNew:true});
  assert.equal(migrated.gear.runes.crimson,p.gear.runes.crimson+20);
  assert.deepEqual(migrated.gear.fragments,emptyFragments());
  migrated.gear.fragments.rare=11;
  assert.deepEqual(reload(migrated),migrated);
  p.attributes.damage=11;
  assert.equal(reload(p).attributes.damage,11);
});

test('Wildstalker halves total chance before calculating familiar supercrits and DPS',()=>{
  const gear=armorSlots.reduce((g,s)=>equip(g,'epic/'+s+'/wildstalker'),startGear());
  const p={...atLevel(60),gear,familiars:{rat:{level:1,enhancements:[]}},keenEdgeUntil:5000};
  p.keenPower=(250-criticalChance(p,6000))/10;
  assert.equal(criticalChance(p,1),250);
  const attack=roll=>resolveAttack(p,{familiarHits:{rat:100}},0,1,()=>roll);
  assert.equal(attack(0.24).supercrit,true);
  assert.equal(attack(0.25).supercrit,false);
  assert.equal(attack(0.24).damage,attack(0.25).damage*2n);
  const {rows}=familiarCombatStats(p,1);
  assert.equal(rows[0].dps,rows[0].damage*rows[0].speed*12.5);
});

test('Common crafts use scraps alone and leave every fragment balance intact',()=>{
  const target={slot:'boots',rarity:'common'};
  for(const uncommon of [0,3,20]) {
    const gear={...startGear(),scraps:20,fragments:{...emptyFragments(),uncommon,rare:10}};
    assert.equal(canCraft(gear,target),true);
    const result=craft(gear,target,()=>0);
    assert.ok(result.id.startsWith('common/boots/'));
    assert.equal(result.gear.scraps,0);
    assert.deepEqual(result.gear.fragments,gear.fragments);
    assert.equal(canCraft(result.gear,target),false);
  }
});
