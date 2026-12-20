import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prestigeLevel, prestigeThreshold } from '../src/dungeon/balance.ts';
import { difficultyFactor } from '../src/dungeon/definition.ts';
import { changeGear, collect, craft, items, rollLoot, slotRequirement, slots, startGear } from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { echoesFor, abilityCost, ascend, configureAutoCast, criticalChance, currentEncounter, levelProgress, migrateCampaign, resolveAttack, serializeCampaign, startCampaign, strike } from '../src/dungeon/progression.ts';

function fighter(stat, points, extra = {}) {
  const p = startCampaign();
  return { ...p, xp: 1e8, rage: 100, hp: 1_000_000n, weaponUpgrades: 10,
    abilitySlots: ['crush', 'enrage', 'rageSurge', 'rupture', 'execute'],
    familiars: { rat: { level: 2, enhancements: [] } }, attributes: { ...p.attributes, [stat]: points }, ...extra };
}
const hit = (p, action, crit = false) => resolveAttack(p, action, 0, 1000, () => crit ? 0 : 0.999);

test('Echo rewards use total run earnings and slot unlocks survive successive resets', () => {
  for (let index = 0; index <= 10; index++) {
    assert.equal(prestigeLevel(prestigeThreshold(index)), index);
    if (index) assert.equal(prestigeLevel(BigInt(prestigeThreshold(index)) - 1n), index - 1);
  }
  let p = startCampaign();
  for (let i=1;i<=3;i++) {
    const earned=BigInt(i)*1000000000n;
    const before={...p,prestigeUnlocked:true,runEssence:earned,essence:0n};
    const fresh=ascend(before);
    assert.equal(fresh.prestigeBonus,p.prestigeBonus+echoesFor(earned));
    assert.equal(fresh.gear.prestigeLevel,prestigeLevel(fresh.prestigeBonus));
    assert.equal(fresh.runEssence,0n);
    p=fresh;
  }
});

test('two ring slots share a unique pool and enchanting opens at Legacy 2', () => {
  for(let level=0;level<=4;level++) {
    let gear={...startGear(level),highestDungeon:20,scraps:1000};
    gear.runes.crimson=40;
    const armor=items[0];
    gear=collect(gear,{id:armor.id,scraps:0});
    assert.equal(slots.filter(s=>slotRequirement(s)<=level).length,4+Number(level>=1)+Number(level>=3));
    assert.equal(changeGear(gear,{recipe:'berserking'},armor.id).owned[armor.id].recipe,level>=2?'berserking':undefined);
    const ring=craft(gear,{slot:'ring',rarity:'common'},()=>0);
    if(!level){assert.equal(ring.gear,gear);continue;}
    gear=changeGear(ring.gear,'equip',ring.id);
    assert.equal(gear.equipped.ring,ring.id);
    gear=changeGear(gear,{ringSlot:'ring2'},ring.id);
    assert.equal(gear.equipped[level>=3?'ring2':'ring'],ring.id);
    assert.equal(Object.values(gear.equipped).filter(id=>id===ring.id).length,1);
    assert.ok(craft(gear,{slot:'ring',rarity:'common'},()=>0).id !== ring.id);
  }
  for (const item of items.filter(i=>!i.ring && i.rarity!=='common')) {
    const stats = Object.values(item.stats);
    const budget = {helmet:3,boots:2,legguards:4,chestguard:6}[item.slot] * {uncommon:1.8,rare:3.06,epic:4.896}[item.rarity];
    const factor = stats.length === 6 ? 1.2 : stats.length === 2 ? 1 : item.rarity === 'epic' ? 0.9 : 0.8;
    assert.equal(stats.reduce((sum,v)=>sum+v,0),Math.round(budget*factor));
    assert.ok(Math.max(...stats)-Math.min(...stats)<=1);
  }
});

test('version 13 migrates currencies, purchases, level, remaining HP and ownership exactly once', () => {
  const id = items[0].id;
  const gear = { scraps: 432, highestDungeon: 6, owned: { [id]: { rank: 3, locked: true } }, equipped: { helmet: id } };
  const old = { ...startCampaign(), balanceVersion: 13, dungeonIndex: 4, encounterId: '10', gear, xp: 37, essence: 1200n, prestigeBonus: 150 };
  const currentMax = currentEncounter(old).enemy.hp;
  old.hp = currentEncounter(old).enemy.previousHp / difficultyFactor(4, 'guardian') / 2n;
  const p = migrateCampaign(old);
  assert.equal(p.hp, currentMax / 2n);
  assert.equal(p.essence, 1200n);
  assert.equal(Object.values(p.gear.runes).reduce((a,b)=>a+b), 300);
  assert.equal(p.gear.scraps, 432);
  assert.equal(p.gear.prestigeLevel, prestigeLevel(150));
  assert.deepEqual(p.gear.equipped, gear.equipped);
  assert.deepEqual(p.gear.owned[id], { rank: 0, locked: true });
  assert.deepEqual(levelProgress(p.xp), { level: 2, xp: 26, required: 27 });
  assert.deepEqual(migrateCampaign(JSON.parse(serializeCampaign(p))), p);
  let xp = 0, previous = 0;
  for (let level = 1; level <= 500; level++) {
    const next = levelProgress(xp);
    assert.equal(next.level, level);
    assert.ok(next.required > previous);
    previous = next.required;
    xp += next.required;
  }
});

test('all six specializations respond to manual investment at both thresholds', () => {
  const power = fighter('damage', 25);
  assert.equal(hit(power, 'normal').damage * 4n, hit(power, 'auto').damage * 5n);
  const finisher = fighter('damage', 50, { hp: 1n });
  assert.equal(hit(finisher, 'normal').damage * 2n, hit(finisher, 'auto').damage * 5n);
  const prec = fighter('critical', 25, { rage: 0 });
  assert.equal(hit(prec, 'normal', true).damage, 10752n);
  assert.equal(hit(fighter('critical', 50, { rage: 0 }), 'normal', true).progress.rage, 3.5);
  assert.equal(hit(fighter('haste', 25, { rage: 0 }), 'auto').progress.rage, 2);
  assert.equal(hit(fighter('haste', 50, { encounterId: '10' }), 'auto').damage, 2048n);
  assert.equal(abilityCost(fighter('autoRage', 25), 'crush'), 18);
  assert.equal(hit(fighter('autoRage', 50), 'crush').progress.rage, 85.6);
  assert.equal(hit(fighter('abilityPower',25),'crush').damage,23040n);

  const pets = { familiarHits: { rat: 4 } };
  assert.ok(hit(fighter('familiarDamage', 25, { encounterId: '10' }), pets).damage > hit(fighter('familiarDamage', 25), pets).damage);
  assert.ok(hit(fighter('familiarDamage', 50), 'normal', true).damage > 2048n);
  assert.equal(hit(fighter('abilityPower', 25), 'enrage').progress.cooldowns.enrage, 28000);
  assert.equal(hit(fighter('abilityPower', 50), 'crush').damage, 46592n);
  const gear = startGear(5);
  const id = 'epic/helmet/assassin';
  const equipped = changeGear(collect(gear, { id, scraps: 0 }), 'equip', id);
  const near = fighter('critical', 24, { gear: equipped });
  assert.equal(hit(near, 'normal', true).damage, 18430n);
  assert.equal(criticalChance({ ...near, keenEdgeUntil: 2000, keenPower: 20 }, 1000), 232);
});

test('offline results are identical with and without configured auto-casts', () => {
  const base = fighter('autoRage', 50, { dungeonsCleared: 10, rage: 100, hp: 10n ** 10n });
  const enabled = configureAutoCast(configureAutoCast(base, 0, 'available'), 2, 'available');
  for (const p of [base, enabled]) {
    const result = simulateOffline(p, 0, 8900, () => 0.99);
    assert.deepEqual(result.progress.cooldowns, {});
    assert.equal(result.progress.rageSurge, null);
    assert.equal(result.summary.essence, simulateOffline(base, 0, 8900, () => 0.99).summary.essence);
  }
});

test('unique rings modify the intended attacks and harvesting is independent of hit batching', () => {
  const useRing = (p,id) => ({...p,gear:changeGear(collect({...p.gear,prestigeLevel:3},{id,scraps:0}),'equip',id)});
  const bare = fighter('critical',0,{rage:0,floorId:'10',encounterId:'10',hp:1n});
  const normal = (p,action,steps=0,r=1)=>resolveAttack(p,action,steps,1000,()=>r);
  const lastLight = useRing(bare,'ring/hunter');
  assert.ok(normal(lastLight,'normal').damage > normal(bare,'normal').damage);
  const full={...lastLight,hp:currentEncounter(lastLight).enemy.hp};
  assert.equal(normal(full,'normal').damage,normal(bare,'normal').damage);
  assert.equal(normal(useRing(bare,'ring/well'),'auto',0,0).progress.rage,normal(bare,'auto',0,0).progress.rage+3);
  assert.equal(normal(useRing(bare,'ring/comet'),'ultimate',2000).damage,2n*normal(bare,'ultimate',2000).damage);
  assert.ok(normal(useRing(bare,'ring/caller'),{familiarHits:{rat:1}}).damage>normal(bare,{familiarHits:{rat:1}}).damage);
  const id=items[0].id;
  const g=collect({...startGear(3),runes:{...startGear().runes,violet:10,golden:15}},{id,scraps:0});
  const initial={...bare,hp:20n,gear:changeGear(changeGear(g,{recipe:'harvest'},id),'equip',id)};
  let split=initial;
  for(let i=0;i<20;i++) split=strike(split,1n,false,0,()=>0.5).progress;
  assert.equal(split.essence,21n);
  assert.equal(strike(initial,10000n).progress.essence,split.essence);
});

test('seeded rune boards start settled and playable and remain playable after cascades', async () => {
  const {newBoard,emptyDust,playable,puzzleMove,swapRunes}=await import('../src/dungeon/runes.ts');
  let seed=19763;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const settled = board => board.every((c,i)=>(i%6<2 || c!==board[i-1] || c!==board[i-2]) && (i<12 || c!==board[i-6] || c!==board[i-12]));
  for(let id=0;id<10;id++) {
    let p={id,board:newBoard(random),moves:15,earned:emptyDust()};
    while(p.moves) {
      assert.ok(settled(p.board) && playable(p.board));
      assert.equal(puzzleMove(p,5,6,random),p);
      let pair;
      for(let i=0;i<36&&!pair;i++) for(const j of [i+1,i+6]) if(swapRunes(p.board,i,j)){pair=[i,j];break;}
      const old=p;
      p=puzzleMove(p,...pair,random);
      assert.equal(p.moves,old.moves-1);
      assert.ok(Object.values(p.earned).reduce((a,b)=>a+b)>=3*(15-p.moves));
    }
    assert.ok(settled(p.board));
  }
});
