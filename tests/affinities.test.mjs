import test from 'node:test';
import assert from 'node:assert/strict';
import { damageTypes, affinityPercent, regionAffinity, statusImmunities, typedDamage } from '../src/dungeon/affinities.ts';
import { familiars, shopFamiliars, bladeEffect } from '../src/dungeon/familiars.ts';
import { collect, changeGear, itemById, items, salvagePreview, salvageSelected } from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { abilityReady, ascend, buyUpgrade, currentEncounter, migrateCampaign, resolveAttack, serializeCampaign, startCampaign, strike, weaponType } from '../src/dungeon/progression.ts';

const noCrit = () => 0.99;
const restore = p => migrateCampaign(JSON.parse(serializeCampaign(p)));
const attack = (p, action) => resolveAttack(p,action,1000,0,noCrit);

test('all eight damage types use exact neutral, weak and resistant arithmetic at campaign scale', () => {
  const hp = 2n ** 400n;
  for (const type of Object.keys(damageTypes)) {
    for (const [weak,resistant,pct] of [[[],[],100],[[type],[],200],[[],[type],50]]) {
      assert.equal(affinityPercent({weak,resistant},type),pct);
      assert.equal(typedDamage(hp,{weak,resistant},type),hp*BigInt(pct)/100n);
    }
  }
  assert.deepEqual(regionAffinity('forgotten-graveyard'),{weak:['holy','crushing'],resistant:['sharp']});
  assert.deepEqual(statusImmunities('Alpha Skeleton'),['bleed','poison']);
  assert.deepEqual(statusImmunities('Ghoul'),[]);
});

test('Dungeon 1 can recruit the entire roster in order; old roster gaps preserve owned familiars', () => {
  let p = startCampaign();
  for (const familiar of familiars) {
    assert.deepEqual(shopFamiliars(p.familiars),familiars.slice(0,familiar.index+1));
    const short = {...p,essence:familiar.unlockCost-1n};
    assert.equal(buyUpgrade(short,{familiar:familiar.id,quantity:1}),short);
    for (const quantity of [10,100,'max']) {
      const recruited = buyUpgrade({...p,essence:familiar.unlockCost},{familiar:familiar.id,quantity});
      assert.equal(recruited.familiars[familiar.id].level,1);
      assert.equal(recruited.essence,0n);
    }
    p=buyUpgrade({...p,essence:familiar.unlockCost},{familiar:familiar.id,quantity:1});
    assert.equal(p.familiars[familiar.id].level,1);
    assert.equal(p.essence,0n);
    assert.equal(p.dungeonIndex,0);
  }
  assert.deepEqual(shopFamiliars({dragon:p.familiars.dragon}).map(f=>f.id),['rat','dragon']);
  const fresh=ascend({...p,runEssence:10n**12n,prestigeUnlocked:true});
  assert.deepEqual(shopFamiliars(fresh.familiars).map(f=>f.id),['rat']);
  assert.ok(fresh.discoveredFamiliars.includes('dragon'));
});

test('weapon switching changes tap, auto and ultimate affinities while Crush, Exploit and familiars keep theirs', () => {
  const old = {...startCampaign(),dungeonIndex:4,weaponUpgrades:8,hp:1n,xp:1e8,rage:100,exploitReady:true,
    abilitySlots:['execute','crush','exploit','rupture','bloodFrenzy'],
    familiars:{rat:{level:100,enhancements:[],blade:true},golem:{level:100,enhancements:[],blade:true}}};
  const sharp=buyUpgrade(old,{familiar:'rat',equipBlade:true});
  const crushing=buyUpgrade(sharp,{familiar:'golem',equipBlade:true});
  assert.equal(weaponType(restore(sharp)),'sharp');
  assert.equal(weaponType(crushing),'crushing');
  assert.equal(sharp.essence,crushing.essence);
  assert.equal(bladeEffect(sharp,'golem'),0);
  for (const action of ['normal','auto','ultimate']) {
    assert.equal(attack(sharp,action).hits[0].affinity,50);
    assert.equal(attack(crushing,action).hits[0].affinity,200);
  }
  for (const action of ['execute','crush','exploit','rupture',{familiarHits:{golem:1,rat:1}}])
    assert.deepEqual(attack(sharp,action).hits.map(h=>h.affinity),attack(crushing,action).hits.map(h=>h.affinity));
  assert.equal(attack(sharp,'rupture').progress.bleeds.length,0);
  assert.equal(abilityReady(sharp,'bloodFrenzy',0),false);
  const ghoul={...sharp,encounterId:'3'};
  assert.equal(currentEncounter(ghoul).enemy.name,'Ghoul');
  assert.equal(attack(ghoul,'rupture').progress.bleeds.length,1);
  assert.equal(attack(sharp,'ultimate').damage*2n,attack({...sharp,dungeonIndex:0},'ultimate').damage);
});

test('simultaneous familiar hits report their own damage and affinity', () => {
  const p = { ...startCampaign(), dungeonIndex: 4, familiars: {
    rat: { level: 1, enhancements: [] }, golem: { level: 1, enhancements: [] },
  } };
  const move = attack(p, { familiarHits: { rat: 1, golem: 1 } });
  assert.deepEqual(move.hits, [
    { source: 'rat', damage: attack(p, { familiarHits: { rat: 1 } }).damage, affinity: 50, tier: 0 },
    { source: 'golem', damage: attack(p, { familiarHits: { golem: 1 } }).damage, affinity: 200, tier: 0 },
  ]);
  assert.equal(move.damage, move.hits.reduce((sum, hit) => sum + hit.damage, 0n));
});

test('offline batches preserve half hits, mixed familiar types and the damage-to-Essence balance', () => {
  const start={...startCampaign(),dungeonIndex:3,hp:10n**34n,
    familiars:{rat:{level:1,enhancements:[]},wisp:{level:1,enhancements:[]}}};
  let p=start;
  for(let time=1000;time<=30000;time+=1000) {
    const hits={rat:Number(time%2000===0),wisp:Number(time%3000===0)};
    for(const action of [...(time%2000===0?['auto']:[]),{familiarHits:hits}]) {
      const move=resolveAttack(p,action,0,time,noCrit);
      if(move) p=strike(move.progress,move.damage,false,time,noCrit).progress;
    }
  }
  const off=simulateOffline(start,0,30000,noCrit).progress;
  assert.equal(off.hp,p.hp);
  assert.equal(off.essence,1200n+60n+7n);
  assert.equal(off.essence,p.essence);
  assert.equal(off.affinityRemainder,1);
  assert.equal(p.affinityRemainder,1);
});

test('boss loot rolls independently, pays boss XP once and previews the next ordinary rarity', () => {
  for (const [dungeonIndex,rarity] of [[0,'common'],[2,'uncommon'],[5,'rare'],[9,'epic']]) {
    const p={...startCampaign(),dungeonIndex,floorId:'10',encounterId:'10',hp:1n};
    const rolls=[0,0,0.8,0.9];
    const result=strike(p,1n,false,0,()=>rolls.shift()??0);
    assert.equal(result.rolls.length,2);
    assert.notEqual(result.rolls[0].id,result.rolls[1].id);
    assert.equal(itemById.get(result.rolls[1].id).rarity,rarity);
    assert.equal(result.progress.xp,currentEncounter(p).enemy.xp);
    assert.equal(result.progress.essence,1n);
    const repeat=strike(p,1n,false,0,()=>0);
    assert.equal(repeat.rolls[1].salvaged, repeat.rolls[0].id);
  }
});

test('selected salvage stacks match their quoted rewards and skip protected or newly equipped items', () => {
  let gear=startCampaign().gear;
  const armor=items.filter(i=>i.slot==='helmet' && i.rarity==='rare').slice(0,3);
  for(const item of [...armor,armor[0]]) gear=collect(gear,{id:item.id,scraps:0});
  gear=changeGear(gear,'lock',armor[2].id);
  const preview=salvagePreview(gear,armor);
  assert.equal(preview.count,3);
  assert.equal(preview.selection[armor[2].id],undefined);
  const sold=salvageSelected(gear,preview.selection);
  assert.equal(sold.scraps-gear.scraps,preview.scraps);
  assert.equal(sold.fragments.rare-gear.fragments.rare,preview.fragments.rare);
  const worn=changeGear(gear,'equip',armor[1].id);
  assert.ok(salvageSelected(worn,preview.selection).owned[armor[1].id]);
});

test('version 25 Elemental and its active expedition migrate together and survive a second reload', () => {
  const pet={level:143,enhancements:[5,10,100],blade:true};
  const training={rank:5,xp:48,points:{Strength:2}};
  const old={...startCampaign(),balanceVersion:25,prestigeBonus:'9007199254740993',dungeonIndex:3,
    talents:{impact:2},familiars:{elemental:pet},expeditions:{serial:1,refill:[],offers:[],jobs:[{team:['elemental','rat']}],roster:{elemental:training}}};
  const p=restore(old);
  assert.deepEqual(p.familiars,{fae:{...pet,bladeRank:1}});
  assert.deepEqual(p.expeditions.roster,{fae:training});
  assert.deepEqual(p.expeditions.jobs[0].team,['fae','rat']);
  assert.equal(p.equippedBlade,'fae');
  assert.ok(p.discoveredFamiliars.includes('fae'));
  assert.equal(BigInt(p.prestigeBonus),9007199254740993n);
  assert.deepEqual(restore(p),p);
});
