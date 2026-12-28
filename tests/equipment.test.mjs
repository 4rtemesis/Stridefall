import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  armorSlots, attributeIds, canCraft, craftCost, salvageYield, changeGear, collect, craft, equippedBonuses, gearBalance, items, itemStats, rollLoot, sets, slots, startGear,
} from '../src/dungeon/equipment.ts';
import { dungeons, campaignDungeon } from '../src/dungeon/definition.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import {
  echoesFor, abilityCost, abilityDescription, abilityReady, ascend, attackDamage, catchWisp, combatInterval, effectiveAttributes, familiarCombatStats, migrateCampaign,
  nextAutoCast, resolveAttack, serializeCampaign, startCampaign, strike,
} from '../src/dungeon/progression.ts';

function equipSet(progress, set) {
  const gear = items.filter(item => item.set === set).reduce((owned, item) => changeGear(collect(owned, { id: item.id, scraps: 0 }), 'equip', item.id), progress.gear);
  return { ...progress, gear };
}

function atBoss(stats = {}) {
  return { ...startCampaign(), floorId: '10', encounterId: '10', hp: 100_000n, xp: 1_000_000,
    abilitySlots: ['crush', 'rupture', 'rageSurge', 'enrage', 'keenEdge'], weaponUpgrades: 4, rage: 100, ...stats };
}
const noCrit = () => 0.99;
const crit = () => 0;

test('the armor variants include exactly one set per attribute pair', () => {
  assert.equal(new Set(items.map(item => item.id)).size, 293);
  assert.equal(Object.keys(sets).length, 15);
  assert.equal(new Set(Object.values(sets).map(([a, b]) => [a, b].sort().join('/'))).size, 15);
  for (const slot of armorSlots) {
    const pool = items.filter(item => item.slot === slot);
    assert.deepEqual(['common', 'uncommon', 'rare', 'epic'].map(rarity => pool.filter(item => item.rarity === rarity).length), [6, 21, 22, 22]);
    assert.ok(pool.every(item => item.classId === 'warrior' && item.armor === 'Plate'));
  }
  assert.ok(Object.values(sets).every(([a, b, bonus]) => attributeIds.includes(a) && attributeIds.includes(b) && [a, b].includes(bonus)));
});

test('recipes spend colored dust once and favourites and equipped items survive salvage', () => {
 const id=items[0].id;
 let gear=collect(startGear(4),{id,scraps:3});
 gear={...gear,runes:{...gear.runes,crimson:50,azure:35}};
 assert.equal(changeGear(gear,{recipe:'flurry'},id),gear);
 gear=changeGear(gear,'equip',id);
 gear=changeGear(gear,{recipe:'flurry'},id);
 assert.equal(gear.runes.crimson,20);
 assert.equal(changeGear(gear,{recipe:'persistence'},id),gear);
 gear=changeGear(gear,{recipe:'persistence',previous:'flurry'},id);
 assert.equal(gear.runes.azure,5);
 gear=changeGear(gear,'equip',id);
 assert.equal(equippedBonuses(gear).effects.persistence,1);
 assert.equal(changeGear(gear,'salvage',id),gear);
 gear=changeGear(changeGear(gear,'unequip',id),'lock',id);
 assert.equal(gear.owned[id].recipe,'persistence');
 assert.equal(changeGear(gear,'disenchant',id),gear);
 assert.equal(changeGear(gear,'salvage',id),gear);
 assert.equal(changeGear(changeGear(gear,'lock',id),'salvage',id).scraps,8);
});

test('each four-piece activates both bonuses, a removed piece deactivates it, and mixed two-piece sets stack', () => {
  for (const [set, [a, b, bonus]] of Object.entries(sets)) {
    const progress = equipSet(startCampaign(), set);
    const full = equippedBonuses(progress.gear);
    assert.equal(full.active, set);
    assert.equal(full.stats[a], a === bonus ? 43 : 38);
    assert.equal(full.stats[b], b === bonus ? 41 : 36);
    const reduced = equippedBonuses(changeGear(progress.gear, 'unequip', progress.gear.equipped.boots));
    assert.equal(reduced.active, undefined);
    assert.equal(reduced.stats[bonus], a === bonus ? 38 : 36);
  }
  let p = equipSet(startCampaign(), 'stormbringer');
  for (const item of items.filter(item => item.set === 'assassin' && ['boots', 'helmet'].includes(item.slot)))
    p = { ...p, gear: changeGear(collect(p.gear, { id: item.id, scraps: 0 }), 'equip', item.id) };
  const bonuses = equippedBonuses(p.gear);
  assert.equal(bonuses.active, undefined);
  assert.equal(bonuses.stats.critical, 17);
  assert.equal(bonuses.stats.haste, 29);
});

test('crafting filters ownership and unlocked rarities, and duplicate boss drops follow the salvage setting', () => {
  let gear = { ...startGear(), scraps: 50_000, fragments: {uncommon:4,rare:4,epic:4} };
  const first = rollLoot(gear, 'boss', () => 0);
  assert.ok(first.id.startsWith('common/'));
  gear = collect(gear, first);
  assert.equal(rollLoot(gear, 'boss', () => 0).salvaged, first.id);
  gear = { ...gear, autoSalvage: { duplicates: false, rarities: [] } };
  assert.equal(collect(gear, rollLoot(gear, 'boss', () => 0)).owned[first.id].copies, 2);
  assert.ok(rollLoot(gear, 'boss', () => 0.5).id);
  const target={slot:'helmet',rarity:'common'};
  while (items.some(item => item.slot === target.slot && item.rarity === target.rarity && !gear.owned[item.id])) {
    const result = craft(gear, target, () => 0);
    assert.ok(result.id.startsWith('common/'));
    assert.ok(!gear.owned[result.id]);
    assert.equal(gear.scraps - result.gear.scraps, 30);
    gear = result.gear;
  }
  assert.ok(craft(gear,target).id);
  gear = { ...gear, highestDungeon: 5 };
  assert.ok(craft(gear, {...target, rarity:'uncommon'}, () => 0).id.startsWith('uncommon/'));
  gear = { ...gear, highestDungeon: 20 };
  assert.ok(craft(gear, {...target, rarity:'epic'}, () => 0.999).id.startsWith('epic/'));
});

test('Mastery grants 5% per point to damage, bleeds and support effects', () => {
  const initial = atBoss();
  const p = { ...initial, attributes: { ...initial.attributes, abilityPower: 5 } };
  assert.equal(resolveAttack(p, 'crush', 0, 0, noCrit).damage, 240n);
  const rupture = resolveAttack(p, 'rupture', 0, 0, noCrit);
  assert.equal(rupture.damage, 96n);
  assert.equal(rupture.progress.bleeds[0].damage, 48n);
  const empty = { ...p, rage: 0 };
  const surge = resolveAttack(empty, 'rageSurge', 0, 0, noCrit).progress;
  assert.equal(resolveAttack(surge, 'rageTick', 0, 1000, noCrit).progress.rage, 18.75);
  const enrage = resolveAttack(p, 'enrage', 0, 0, noCrit).progress;
  assert.equal(attackDamage(enrage, 1000), 40n);
  assert.equal(resolveAttack(enrage, 'ultimate', 1000, 1000, noCrit).damage, 400_000n);
});

test('bloodreaver pays rage before generating it, and stormbringer iterates genuine chains', () => {
  const blood = equipSet(atBoss({ rage: 0 }), 'bloodreaver');
  const first = resolveAttack(blood, 'normal', 0, 1, noCrit);
  const second = resolveAttack(first.progress, 'normal', 0, 2, noCrit);
  assert.equal(first.progress.rage, 1);
  assert.equal(second.progress.rage, 1);
  const third = resolveAttack(second.progress, 'normal', 0, 3, noCrit);
  assert.ok(third.damage > first.damage);
  assert.equal(third.progress.rage, 1);
  const storm = equipSet(atBoss({ rage: 0 }), 'stormbringer');
  const rolls = [0.9, 0, 0.9, 0, 0.9, 0.9];
  const chain = resolveAttack(storm, 'normal', 0, 100, () => rolls.shift() ?? 1);
  assert.equal(chain.progress.rage, 3);
  assert.equal(chain.progress.manualAt, 100);
  assert.equal(chain.progress.lifetime.taps, 1);
  assert.equal(move(chain.progress, 'auto').progress.lifetime.taps, 1);
});

test('Archon changes affordability, Spellblade distinguishes autocast and Overlord repeats once', () => {
  const archon = atBoss({ rage: 30, autoCastBySlot: { 0: 'available' }, gear: changeGear(collect(startGear(1), {id:'ring/archon',scraps:0}), 'equip', 'ring/archon') });
  assert.equal(abilityCost(archon, 'crush'), 40);
  assert.equal(abilityReady(archon, 'crush', 0), false);
  assert.equal(nextAutoCast(archon, 0), undefined);
  assert.equal(nextAutoCast({ ...archon, rage: 40 }, 0), 'crush');
  const spellblade = equipSet(atBoss(), 'spellblade');
  const manual = resolveAttack(spellblade, 'crush', 0, 0, noCrit);
  const automatic = resolveAttack(spellblade, 'crush', 0, 0, noCrit, true);
  assert.ok(manual.damage > automatic.damage);
  const overlord = equipSet(atBoss({ familiars: { rat: { level: 1, enhancements: [] } } }), 'overlord');
  const rolls = [0.99, 0, 0.99];
  const repeated = resolveAttack(overlord, 'crush', 0, 0, () => rolls.shift() ?? 1);
  assert.equal(repeated.damage, resolveAttack(overlord, 'crush', 0, 0, noCrit).damage * 2n);
  assert.equal(repeated.progress.rage, 80);
});

test('Fury boosts only manual taps for fifteen seconds', () => {
  const original = atBoss({ dungeonIndex: 5, familiars: { rat: { level: 1, enhancements: [] } } });
  const p = catchWisp(original, 'fury', 1000);
  for (const action of ['normal', 'ultimate', 'auto', 'crush', { familiarHits: { rat: 1 } }]) {
    const damage = resolveAttack(original, action, 1000, 1000, noCrit).damage;
    const factor = action === 'normal' ? 50n : 1n;
    assert.equal(resolveAttack(p, action, 1000, 15999, noCrit).damage, damage * factor);
    assert.equal(resolveAttack(p, action, 1000, 16000, noCrit).damage, damage);
  }
});

test('attribute catches extend the duration and expire across saved offline combat', () => {
  const first = catchWisp(startCampaign(), 'attributes', 1000);
  const p = catchWisp(first, 'attributes', 2000);
  assert.equal(p.wisps.attributes, 601000);
  const saved = migrateCampaign(JSON.parse(serializeCampaign(p)));
  assert.deepEqual(Object.values(effectiveAttributes(saved, 600999)), Array(6).fill(5));
  assert.deepEqual(effectiveAttributes(saved, 601000), startCampaign().attributes);
  assert.equal(combatInterval(saved, 600999), 1000 / 0.75);
  const boosted = { ...saved, hp: 100000n, rage: 150, weaponUpgrades: 4, familiars: { rat: { level: 1, enhancements: [] } } };
  const result = simulateOffline(boosted, 595000, 607000, noCrit);
  assert.equal(result.progress.rage, 100);
  // 4 boosted autos, 3 normal autos, 2 boosted and 4 normal rat hits.
  assert.equal(result.progress.essence, (4n * 24n + 3n * 16n + 2n * 3n + 4n * 2n));
});

test('wisp probabilities, XP level-up and Aether amounts follow their configured boundaries', async () => {
  const { rollWisp } = await import('../src/dungeon/wisps.ts');
  const { levelProgress, pendingPoints } = await import('../src/dungeon/progression.ts');
  const counts = {};
  for (let i = 0; i < 100; i++) {
    const type = rollWisp(() => (i + 0.5) / 100);
    counts[type] = (counts[type] ?? 0) + 1;
  }
  assert.deepEqual(counts, { essence: 35, scrap: 25, xp: 15, attributes: 12, fury: 8, aether: 5 });
  const p = startCampaign();
  const required = levelProgress(0).required;
  const next = catchWisp({ ...p, xp: required - 1 }, 'xp', 0);
  assert.equal(next.xp, required - 1 + Math.round(required / 10));
  assert.equal(pendingPoints(next), 0);
  assert.equal(next.abilitySlots[0], 'crush');
  for (const [roll, expected] of [[0, 1], [0.5, 2], [0.99, 3]]) {
    assert.equal(catchWisp(p, 'aether', 0, () => roll).aether, expected);
  }
  const legacy = migrateCampaign({ ...p, aether: undefined, wisps: { haste: 12345, rage: 12345, wisdom: 12345 } });
  assert.equal(legacy.aether, 0);
  assert.deepEqual(legacy.wisps, {});
});

test('XP redistribution preserves every floor budget and prestige preserves drops, upgrades and rarity access', () => {
  for (const dungeon of [...dungeons, campaignDungeon(19)]) {
    for (const floor of dungeon.floors) {
      const total = floor.encounters.reduce((sum, enemy) => sum + enemy.xp - enemy.baselineXp, 0);
      assert.equal(total, 0);
      assert.ok(floor.encounters.every(enemy => enemy.xp >= 1));
      assert.ok(floor.encounters.slice(1).every((enemy, index) => enemy.xp >= floor.encounters[index].xp));
      assert.ok(floor.encounters.at(-1).xp > floor.encounters.at(-1).baselineXp);
    }
  }
  const p = equipSet(atBoss({ prestigeBonus: 70, runEssence:100000000n, prestigeUnlocked:true }), 'beastmaster');
  const defeated = strike(p, p.hp, true, 0, () => 0);
  assert.equal(defeated.progress.pendingPrestige, echoesFor(defeated.progress.runEssence));
  assert.equal(defeated.progress.prestigeBonus, 70);
  const ascended = ascend(defeated.progress);
  assert.equal(ascended.prestigeBonus, 70 + defeated.progress.pendingPrestige);
  assert.equal(ascended.pendingPrestige, 0);
  assert.deepEqual(ascended.gear, { ...defeated.progress.gear, prestigeLevel: ascended.gear.prestigeLevel });
  assert.deepEqual(migrateCampaign(JSON.parse(serializeCampaign(ascended))), ascended);
  const legacy = migrateCampaign({ ...startCampaign(), balanceVersion: 11, gear: undefined, dungeonIndex: 19, pendingPrestige: undefined, prestigeUnlocked: undefined });
  assert.equal(legacy.gear.highestDungeon, 20);
  assert.equal(legacy.pendingPrestige, 0);
});

test('offline Beastmaster saves equipment and guardian prestige while advancing across floors', () => {
  const p = equipSet({ ...startCampaign(), encounterId: '10', hp: 20n, weaponUpgrades: 2, manualAt: 1000 }, 'beastmaster');
  const before = resolveAttack(p, 'auto', 0, 30_999, noCrit).damage;
  assert.equal(resolveAttack(p, 'auto', 0, 31_000, noCrit).damage, before * 2n);
  const { progress, summary } = simulateOffline(p, 31_000, 99_000, () => 0);
  assert.ok(summary.equipment >= summary.floors);
  assert.equal(summary.prestige, progress.pendingPrestige);
  assert.equal(summary.floorCleared, true);
  assert.ok(Number(progress.floorId) > 1);
  assert.ok(progress.hp > 0n);
});

function withoutSet(progress) {
  return { ...progress, gear: startGear(), attributes: effectiveAttributes(progress) };
}
const move = (progress, action, roll = noCrit) => resolveAttack(progress, action, 0, 1000, roll);

test('attack sets handle rage, crit multipliers, familiar commands and streak resets', () => {
  for (const id of ['destroyer','warlord','juggernaut','summoner','executioner','archon']) {
    assert.ok(!items.some(item => item.set === id));
  }
  const assassin = equipSet(atBoss(), 'assassin');
  assert.equal(move(assassin, 'normal', crit).damage, 15n * move(assassin, 'normal', noCrit).damage);
  assert.equal(resolveAttack(assassin, 'ultimate', 1000, 1, crit).critical, false);
  assert.ok(move(assassin, 'crush', crit).damage > move(withoutSet(assassin), 'crush', crit).damage);
  const commander = equipSet(atBoss({ commanderTaps: 9, familiars: { rat: { level: 1, enhancements: [] } } }), 'commander');
  assert.equal(move(commander, 'auto').progress.commanderTaps, 9);
  assert.equal(move(commander, 'normal').progress.commanderTaps, 0);
  assert.ok(move(commander, 'normal').damage > move({ ...commander, commanderTaps: 0 }, 'normal').damage);
  const duelist = equipSet(atBoss(), 'duelist');
  let p = duelist;
  for (let streak = 1; streak <= 6; streak++) {
    const hit = move(p, 'auto', crit);
    assert.equal(hit.damage, 160n * 2n ** BigInt(Math.min(5, streak) - 1));
    p = hit.progress;
  }
  assert.equal(move(p, 'normal', noCrit).progress.critStreak, 5);
  assert.equal(move(p, 'auto', noCrit).progress.critStreak, 0);
  const ravager = equipSet(atBoss({ rage: 0 }), 'ravager');
  assert.equal(move(ravager, 'normal', crit).progress.rage, 2);
  const berserker = equipSet(atBoss({ rage: 0 }), 'berserker');
  assert.equal(move(berserker, 'normal').progress.rage, 1.1);
});

test('ability and familiar sets retain distinct triggers and apply each damage multiplier once', () => {
  const archon = changeGear(collect(startGear(1), {id:"ring/archon",scraps:0}), "equip", "ring/archon");
  assert.equal(move(atBoss({gear:archon}), 'crush').damage, 480n);
  const finish = atBoss({gear:archon, hp:1n, abilitySlots:['execute']});
  assert.equal(abilityCost(finish,'execute'),100);
  assert.equal(move(finish,'execute').damage,1600n);
  const chrono = equipSet(atBoss({ cooldowns: { enrage: 5000 } }), 'chronomancer');
  assert.equal(move(chrono, 'auto').progress.cooldowns.enrage, 4500);
  const channeler = equipSet(atBoss({rage:280}), 'channeler');
  assert.equal(move(channeler, 'crush').damage, 1472n);
  assert.equal(move({ ...channeler, rage: 99 }, 'crush').damage, 736n);



  const spellweaver = equipSet(atBoss(), 'spellweaver');
  const rolls = [0, 0.99];
  assert.equal(move(spellweaver, 'crush', () => rolls.shift() ?? 1).damage, 8976n);
  const start = atBoss({ rage: 0, familiars: { rat: { level: 1, enhancements: [] } } });
  const attack = { familiarHits: { rat: 1 } };
  const soulbinder = equipSet(start, 'soulbinder');
  assert.ok(Math.abs(move(soulbinder, attack).progress.rage - 3.9) < 1e-9);


  const wildstalker = equipSet(start, 'wildstalker');
  assert.ok(move(wildstalker, attack, crit).damage > move(wildstalker, attack).damage);
});

test('a version 11 save retains run investment and historic prestige without minting pending points', () => {
  const current = atBoss({ gear: undefined, pendingPrestige: undefined, prestigeUnlocked: undefined, balanceVersion: 11, dungeonIndex: 7,
    essence: '400', prestigeBonus: 80, dungeonsCleared: 7, attributes: { damage: 5, critical: 2, haste: 1, autoRage: 4, maxRage: 3, familiarDamage: 2 } });
  const p = migrateCampaign(current);
  assert.equal(p.essence, 400n);
  assert.equal(p.xp, 14_266_121);
  assert.equal(p.weaponUpgrades, current.weaponUpgrades);
  assert.equal(p.attributes.autoRage, 4);
  assert.ok(!Object.hasOwn(p.attributes,'maxRage'));
  assert.equal(p.attributes.abilityPower, 0);
  assert.equal(p.pendingPrestige, echoesFor(p.runEssence));
  assert.equal(p.prestigeBonus, 80);
  assert.equal(p.prestigeUnlocked, true);
  assert.equal(p.gear.highestDungeon, 8);
});

test('ability tooltips report boosted coefficients and highlight only modified values', () => {
  const progress = startCampaign();
  assert.ok(abilityDescription(progress, 'exploit').includes('\u00d7 tap damage.'));
  const base = abilityDescription(progress, 'exploit').filter(part => typeof part !== 'string');
  assert.deepEqual(base, [{ value: 8, modified: false }]);
  const boosted = { ...progress, attributes: { ...progress.attributes, abilityPower: 3 } };
  const values = abilityDescription(boosted, 'exploit').filter(part => typeof part !== 'string');
  assert.deepEqual(values, [{ value: 8 * 1.3, modified: true }]);
});

test('crafting charges the selected slot and rarity price and applies the slot stat budget', () => {
  for (const [slot,base,common] of [['boots',20,2],['helmet',30,3],['legguards',40,4],['chestguard',50,6]]) {
    for (const [rarity,roll,budget] of [['common',0.1,common],['uncommon',0.7,common*1.8],['rare',0.94,common*3.06],['epic',0.99,common*4.896]]) {
      const target={slot,rarity};
      const cost=base * {common:1,uncommon:3,rare:8,epic:20}[rarity];
      assert.equal(craftCost(target),cost);
      const gear={...startGear(),highestDungeon:20,scraps:cost-1,fragments:{[rarity]:4}};
      assert.equal(craft(gear,target).gear,gear);
      const crafted=craft({...gear,scraps:cost},target,()=>roll);
      const item=items.find(i=>i.id===crafted.id);
      assert.equal(crafted.gear.scraps,0);
      assert.equal(item.slot,slot);
      assert.equal(item.rarity,rarity);
      assert.equal(Object.values(item.stats).reduce((sum,v)=>sum+v,0), Math.round(budget * (rarity === 'epic' ? 1.2 : 1)));
      const variation = crafted.gear.owned[item.id].variation ?? 0;
      for (const [stat, points] of itemStats(item, 0, variation)) {
        const shift = item.set && sets[item.set][0] !== stat ? -variation : variation;
        assert.equal(points, Math.round(item.stats[stat] + shift));
      }
    }
  }
});

test('crafting unlocks exact tiers and ignores obsolete Epic set targeting', () => {
  for (const [rarity, threshold] of [['uncommon',4],['rare',7],['epic',11]]) {
    const gear = {...startGear(),highestDungeon:threshold-1,scraps:1000,fragments:{[rarity]:4}};
    const target = {slot:'chestguard',rarity};
    assert.equal(craft(gear,target).gear, gear);
    assert.equal(canCraft(gear,target), false);
    const unlocked = {...gear,highestDungeon:threshold};
    assert.ok(craft(unlocked,target).id.startsWith(rarity + '/chestguard/'));
    assert.ok(craft(unlocked,{...target,rarity:'common'}).id.startsWith('common/'));
    const specific = craft(unlocked,{...target,set:'assassin'},()=>0);
    assert.equal(specific.id,craft(unlocked,target,()=>0).id);
    assert.notEqual(specific.id,'epic/chestguard/assassin');
  }
});

test('familiar DPS matches combat hits, speed and inherited crits on the current target', () => {
  const now = 5000;
  const base = atBoss({ hp: 1n, prestigeBonus: 10, weaponUpgrades: 8,
    wisps: { fury: 10000, attributes: 10000 }, sunder: { stacks: 1, until: 10000 },
    familiars: { rat: { level: 10, enhancements: [10] }, wisp: { level: 2, enhancements: [] } } });
  const p = equipSet(base, 'wildstalker');
  p.attributes.familiarDamage = 25;
  const ringGear = { ...p.gear, prestigeLevel: 1 };
  p.gear = changeGear(collect(ringGear, { id: 'ring/caller', scraps: 0 }), 'equip', 'ring/caller');
  const stats = familiarCombatStats(p, now);
  let total = 0;
  for (const [index, id, interval] of [[0, 'rat', 2], [1, 'wisp', 3]]) {
    const attack = { familiarHits: { [id]: 1 } };
    const normal = resolveAttack(p, attack, 0, now, noCrit).damage;
    const critical = resolveAttack(p, attack, 0, now, crit).damage;
    const chance = (1 + effectiveAttributes(p, now).critical) / 200;
    const rate = p.familiars[id].level / interval;
    const expected = Number(normal) * rate + Number(critical - normal) * chance * rate;
    assert.ok(Math.abs(stats.rows[index].dps - expected) < 1e-8);
    total += expected;
  }
  assert.ok(Math.abs(stats.total - total) < 1e-8);
  assert.ok(Math.abs(stats.rows.reduce((n, row) => n + 100 * row.dps / stats.total, 0) - 100) < 1e-8);
  assert.equal(familiarCombatStats(startCampaign(), now).total, 0);
});

test('offline passive damage matches full foreground hits for every enemy type and across saves', () => {
  for (const [floorId, encounterId] of [['1','1'], ['1','10'], ['10','10']]) {
    const p = { ...startCampaign(), floorId, encounterId, hp: 5000n,
      familiars: { rat: { level: 1, enhancements: [] } } };
    const hits = resolveAttack(p, 'auto', 0, 2000, noCrit).damage +
      resolveAttack(p, { familiarHits: { rat: 1 } }, 0, 2000, noCrit).damage;
    let next = p;
    for (let i = 1; i <= 10; i++) {
      next = simulateOffline(migrateCampaign(JSON.parse(serializeCampaign(next))), (i-1)*2000, i*2000, noCrit).progress;
      assert.equal(p.hp - next.hp, BigInt(i) * hits);
    }
  }
});

test('one offline dungeon settles all ten elite drops and opens the next dungeon', () => {
  const p = { ...startCampaign(), weaponUpgrades: 30 };
  const { progress, summary } = simulateOffline(p, 0, 200000, () => 0.5);
  assert.equal(summary.enemies, 100);
  assert.equal(summary.floors, 10);
  assert.equal(summary.equipment, 2);
  assert.deepEqual(summary.fragments,{uncommon:0,rare:0,epic:0});
  assert.equal(summary.xp, dungeons[0].floors.flatMap(f => f.encounters).reduce((n,e) => n+e.xp,0));
  assert.equal(progress.dungeonIndex, 1);
  assert.equal(progress.hp, 10240n);
  assert.equal(Object.values(progress.gear.owned).reduce((n,item) => n+(item.copies ?? 1),0),1);
  assert.equal(summary.autoSalvaged,1);
  assert.ok(simulateOffline(progress,200000,202000).summary.essence > 0n);
});

test('every craftable item salvages for less than its slot costs', () => {
  for (const item of items) assert.ok(craftCost({ slot: item.slot, rarity: item.rarity }) - salvageYield(item) >= 5, item.id);
});

test('elite drops follow local dungeon unlocks even after rebirth', () => {
  const gear = { ...startGear(), highestDungeon: 20 };
  for (const [dungeon, highest] of [[1,'common'],[2,'common'],[3,'uncommon'],[5,'uncommon'],[6,'rare'],[9,'rare'],[10,'epic'],[75,'epic']]) {
    for (const kind of ['guardian','boss']) {
      assert.equal(rollLoot(gear,kind,()=>0.499,dungeon).id.split('/')[0],highest);
      assert.equal(rollLoot(gear,kind,()=>0,dungeon).id.split('/')[0],highest);
    }
  }
});

test('armor salvage increases with slot cost and scrap wisps follow the highest unlocked rarity', () => {
  for (const [rarity, highestDungeon, expected, low, high] of [
    ['common', 1, [3, 5, 6, 8], 2, 6],
    ['uncommon', 5, [9, 12, 15, 18], 8, 15],
    ['rare', 10, [23, 30, 38, 45], 18, 36],
    ['epic', 20, [45, 68, 90, 113], 36, 72],
  ]) {
    const yields = ['boots','helmet','legguards','chestguard'].map(slot =>
      salvageYield(items.find(item => item.rarity === rarity && item.slot === slot)));
    assert.deepEqual(yields, expected);
    for (const ring of items.filter(item => item.ring && item.rarity === rarity)) {
      assert.equal(salvageYield(ring), expected[2]);
    }
    const p = { ...startCampaign(), gear: { ...startGear(), scraps: 37, highestDungeon } };
    const rolls = Array.from({ length: high - low + 1 }, (_, i) =>
      catchWisp(p, 'scrap', 0, () => (i + 0.5) / (high - low + 1)).gear.scraps - 37);
    assert.deepEqual(rolls, Array.from({ length: high - low + 1 }, (_, i) => Math.round(1.5*(low+i))));
  }
});

test('specialized Epic gear and a wisp reach 100 Precision and rare item IDs survive the display reorder', () => {
  const p = equipSet(startCampaign(), 'assassin');
  p.attributes.critical = 50;
  const { gear } = p;
  const owned = Object.fromEntries(Object.entries(gear.owned).map(([id, state]) => [id, { ...state, variation: -1 }]));
  const specialized = { ...p, gear: { ...gear, owned } };
  assert.equal(effectiveAttributes(specialized, 0).critical, 95);
  assert.equal(effectiveAttributes(catchWisp(specialized, 'attributes', 0), 1).critical, 100);
  const id = 'rare/helmet/autoRage-familiarDamage';
  const item = items.find(entry => entry.id === id);
  assert.deepEqual(itemStats(item, 0).map(([stat]) => stat), ['familiarDamage', 'autoRage']);
  const legacy = { ...p, gear: changeGear(collect(gear, { id, scraps: 0 }), 'equip', id) };
  const saved = migrateCampaign(JSON.parse(serializeCampaign(legacy)));
  assert.equal(saved.gear.equipped.helmet, id);
  assert.deepEqual(effectiveAttributes(saved), effectiveAttributes(legacy));
});

test('ordinary rolls allow scraps alone, tier-only equipment and auto-salvage on top of scraps', () => {
  const gear = { ...startGear(), highestDungeon: 20 };
  const random = (...values) => () => values.shift();
  for (const [dungeon, rarity, low, high] of [[2,'common',2,3],[5,'uncommon',6,8],[9,'rare',14,18],[20,'epic',27,36]]) {
    for (const [roll, expected] of [[0,low],[0.999,high]]) {
      assert.deepEqual(rollLoot(gear,'ordinary',random(0,roll,0.8),dungeon), { scraps:expected });
      assert.equal(rollLoot(gear,'boss',()=>roll,dungeon).scraps, expected);
      const loot = rollLoot(gear,'ordinary',random(0,roll,0,roll),dungeon);
      assert.ok(loot.id.startsWith(rarity + '/'));
      const duplicate = rollLoot(collect(gear,loot),'ordinary',random(0,roll,0,roll),dungeon);
      assert.deepEqual(duplicate,{scraps:expected + salvageYield(items.find(i=>i.id===loot.id)),duplicate:true,salvaged:loot.id,salvageScraps:salvageYield(items.find(i=>i.id===loot.id)),...(rarity==='common'?{}:{fragments:{[rarity]:1}})});
    }
  }
});

test('matching Rare pairs stack across motifs, survive saves and never grant Epic effects', () => {
  const wear = (gear,id) => changeGear(collect(gear,{id,scraps:0}),'equip',id);
  const ids = ['rare/helmet/damage-autoRage','rare/boots/damage-autoRage','rare/legguards/critical-haste','rare/chestguard/critical-haste'];
  const gear = ids.reduce(wear,startGear());
  const p = migrateCampaign(JSON.parse(serializeCampaign({...startCampaign(),gear})));
  const bonuses = equippedBonuses(p.gear);
  assert.equal(bonuses.active, undefined);
  const base = stat => ids.reduce((sum,id)=>sum + Math.round(items.find(i=>i.id===id).stats[stat] ?? 0),0);
  assert.equal(bonuses.stats.damage,base('damage')+2);
  assert.equal(bonuses.stats.critical,base('critical')+2);
  assert.equal(bonuses.stats.haste,base('haste'));
  const broken = equippedBonuses(changeGear(p.gear,'unequip',ids[0]));
  assert.equal(broken.stats.damage,3);
  const full = equippedBonuses(armorSlots.map(slot=>'rare/'+slot+'/damage').reduce(wear,startGear()));
  assert.equal(full.stats.damage,5+7+10+15);
  assert.equal(full.active,undefined);
});

test('effect-only rings per tier, with working loot, Essence, opening and Bleed effects', () => {
  for (const rarity of ['common','uncommon','rare','epic']) {
    const pool = items.filter(item => item.ring && item.rarity === rarity);
    assert.equal(pool.length,rarity==='epic'?3:2);
    for (const item of pool) assert.deepEqual(item.stats,{});
    assert.equal(canCraft({...startGear(),highestDungeon:20},{slot:'ring',rarity}),false);
  }
  const wear = id => changeGear(collect(startGear(1),{id:'ring/'+id,scraps:0}),'equip','ring/'+id);
  const sample = gear => {
    const rolls = [0.8,0.025,0];
    return rollLoot(gear,'ordinary',()=>rolls.shift(),5);
  };
  assert.equal(sample(startGear(1)).id,undefined);
  assert.ok(sample(wear('fortune')).id);
  const p = {...startCampaign(), hp:1000n, weaponUpgrades:6};
  const gilded = {...p,gear:wear('gleaner')};
  let split = gilded;
  for(let i=0;i<100;i++) split=strike(split,1n).progress;
  assert.equal(split.essence,105n);
  assert.equal(strike(gilded,100n).progress.essence,105n);
  const hit = state => resolveAttack(state,'normal',0,1,noCrit).damage;
  assert.equal(hit({...p,gear:wear('dawn')}),80n);
  assert.equal(hit({...p,hp:1n,gear:wear('dawn')}),64n);
  for (const count of [0,1,2,3,4]) {
    const bleeds = Array(count).fill({remaining:1,damage:1n,nextTick:1000});
    assert.equal(hit({...p,gear:wear('hemorrhage'),bleeds}),BigInt(64 + 16*Math.min(3,count)));
  }
});

test('First Light ends at 80% HP even when offline attacks are batched', () => {
  const id = 'ring/dawn';
  const gear = changeGear(collect(startGear(1),{id,scraps:0}),'equip',id);
  const enemy = campaignDungeon(1).floors[0].encounters[0];
  const initial = {...startCampaign(),gear,dungeonIndex:1,hp:enemy.hp,weaponUpgrades:6};
  // 26 opening swings at 80 damage, then 14 at 64.
  const swings = 40;
  const batch = simulateOffline(initial,0,swings*2000,noCrit).progress;
  let single = initial;
  for (let i=0;i<swings;i++) single = simulateOffline(single,i*2000,(i+1)*2000,noCrit).progress;
  assert.equal(batch.hp,enemy.hp-2976n);
  assert.equal(batch.hp,single.hp);
  assert.equal(batch.essence,single.essence);
});
