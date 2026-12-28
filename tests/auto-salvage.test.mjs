import test from 'node:test';
import assert from 'node:assert/strict';
import {
  catalogItem, changeGear, collect, craft, craftCost, equippedBonuses, items,
  ownedItemStats, rollLoot, salvageYield, startGear,
} from '../src/dungeon/equipment.ts';
import { ascend, migrateCampaign, serializeCampaign, startCampaign } from '../src/dungeon/progression.ts';

const reload = p => migrateCampaign(JSON.parse(serializeCampaign(p)));
const commonBoss = gear => rollLoot(gear, 'boss', () => 0, 1);

test('first discovery survives a rarity filter and subsequent loot returns normal salvage materials', () => {
  const settings = { duplicates: false, rarities: ['common'] };
  const base = { ...startGear(), autoSalvage: settings };
  const first = commonBoss(base);
  assert.ok(first.id);
  const gathered = collect(base, first);
  const manual = changeGear(gathered, 'salvage', first.id);
  const drop = commonBoss(manual);
  assert.equal(drop.salvaged, first.id);
  assert.equal(drop.salvageScraps, manual.scraps - gathered.scraps);
  assert.equal(collect(manual, drop).owned[first.id], undefined);
  const reborn = reload(ascend({ ...startCampaign(), gear: manual, prestigeUnlocked: true, runEssence: 500272775n }));
  assert.deepEqual(reborn.gear.autoSalvage, settings);
  assert.equal(commonBoss(reborn.gear).salvaged, first.id);
});

test('strictly inferior loot leaves the equipped, protected and enchanted original intact', () => {
  const fresh = startGear();
  const { id } = commonBoss(fresh);
  const original = { rank: 10, locked: true, isNew: true, recipe: 'harmony', enchantment: { stat: 'damage', level: 3 } };
  const gear = { ...fresh, owned: { [id]: original }, equipped: { helmet: id } };
  const rolled = commonBoss(gear);
  assert.equal(rolled.salvaged, id);
  const result = collect(gear, rolled);
  assert.deepEqual(result.owned, gear.owned);
  assert.deepEqual(result.equipped, gear.equipped);
  const disabled = { ...gear, autoSalvage: { duplicates: false, rarities: [] } };
  const kept = commonBoss(disabled);
  assert.notEqual(kept.id, id);
  const inventory = collect(disabled, kept).owned;
  assert.equal(inventory[kept.id].rank, 0);
  assert.deepEqual(inventory[id], original);
});

test('crafting retains different distributions, ignores rarity filters, and refunds exact duplicate rolls', () => {
  const target = { rarity: 'epic', slot: 'helmet' };
  const pool = items.filter(item => item.slot === target.slot && item.rarity === target.rarity);
  const index = pool.findIndex(item => item.set === 'assassin');
  const original = pool[index];
  const gear = { ...startGear(), highestDungeon: 11, scraps: 5000, fragments: { uncommon: 0, rare: 0, epic: 30 },
    owned: Object.fromEntries(pool.map(item => [item.id, { rank: 0 }])),
    autoSalvage: { duplicates: true, rarities: ['epic'] } };
  function make(g, variation) {
    const rolls = [(index + 0.5) / pool.length, (variation + 1.5) / 3];
    return craft(g, target, () => rolls.shift());
  }
  const rolled = make(gear, 1);
  assert.ok(rolled.id && rolled.id !== original.id);
  assert.deepEqual(rolled.gear.owned[original.id], gear.owned[original.id]);
  const worn = changeGear(rolled.gear, 'equip', rolled.id);
  const reloaded = reload({ ...startCampaign(), gear: worn }).gear;
  for (const [stat, n] of ownedItemStats(original, reloaded.owned[rolled.id]))
    assert.equal(equippedBonuses(reloaded).stats[stat], n);
  assert.equal(catalogItem(rolled.id).set, original.set);
  const exact = make(reloaded, 1);
  assert.equal(exact.salvaged, original.id);
  assert.equal(exact.gear.scraps, reloaded.scraps - craftCost(target) + salvageYield(original));
  assert.equal(exact.gear.fragments.epic, reloaded.fragments.epic - 4 + 1);
  assert.deepEqual(exact.gear.owned, reloaded.owned);
  const disabled = { ...reloaded, autoSalvage: { duplicates: false, rarities: ['epic'] } };
  assert.ok(make(disabled, 1).id);
});
