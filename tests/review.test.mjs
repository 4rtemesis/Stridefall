import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeGear, collect, equippedBonuses, inventoryItems, salvagePreview, startGear } from '../src/dungeon/equipment.ts';
import { simulateOffline } from '../src/dungeon/offline.ts';
import { manualResourceChange, resourceCapacity, resourceTick, migrateCampaign, pendingPoints, resolveAttack, serializeCampaign, startCampaign, strike } from '../src/dungeon/progression.ts';

const reload = p => migrateCampaign(JSON.parse(serializeCampaign(p)));
const hit = (p, action, now) => resolveAttack(p, action, 0, now, () => 0.99);

test('v21 refunds allocation, preserves HP fraction and protects retired gear exactly once', () => {
  const p = { ...startCampaign(), balanceVersion: 21, xp: 5000, rage: 130, essence: 987n, hp: 5120n, dungeonIndex: 1 };
  const available = pendingPoints(p);
  p.attributes.maxRage = 3;
  p.gear.owned = {
    'epic/helmet/archon': { rank: 2, copies: 3, recipe: 'harmony' },
    'rare/boots/maxRage-abilityPower': { rank: 0, locked: true },
    'rare/legguards/haste-maxRage': { rank: 0 },
    'rare/chestguard/damage-critical': { rank: 0, enchantment: { stat: 'maxRage', level: 3 } },
  };
  p.gear.equipped = { helmet: 'epic/helmet/archon', chestguard: 'rare/chestguard/damage-critical' };
  const next = reload(p);
  assert.equal(next.hp, 5120n);
  assert.equal(next.essence, 987n);
  assert.equal(next.rage, 115);
  assert.equal(pendingPoints(next), available);
  assert.equal(next.gear.equipped.helmet, undefined);
  assert.deepEqual(next.gear.owned['epic/helmet/archon'], { rank: 2, copies: 3, recipe: 'harmony', locked: true, invested: {crimson:10,azure:10,violet:10,verdant:10,golden:10} });
  const inventory = inventoryItems(next.gear);
  assert.equal(inventory.length, 3);
  assert.deepEqual(salvagePreview(next.gear, inventory).selection, { 'rare/legguards/haste-maxRage': 1 });
  assert.deepEqual(reload(next), next);
});

test('v22 Rare set names migrate back to the original pair IDs without losing upgrades', () => {
  const p = { ...startCampaign(), balanceVersion: 22 };
  const item = { rank: 2, recipe: 'harvest', locked: true };
  p.gear.owned['rare/boots/soulbinder'] = item;
  p.gear.equipped.boots = 'rare/boots/soulbinder';
  const next = reload(p);
  assert.equal(next.gear.equipped.boots, 'rare/boots/autoRage-familiarDamage');
  assert.deepEqual(next.gear.owned[next.gear.equipped.boots], {rank:2,locked:true});
  assert.equal(next.gear.runes.golden,15);
  assert.deepEqual(reload(next), next);
});

const id = 'common/boots/autoRage';
function enchanted(recipe, ranks) {
  let gear = collect(startGear(5), { id, scraps: 0 });
  gear = changeGear(gear,'equip',id);
  for (const color in gear.runes) gear.runes[color] = 500;
  for (let i = 0; i < ranks; i++)
    gear = changeGear(gear, { recipe, previous: gear.owned[id].recipe }, id);
  return gear;
}

test('ranks charge once each, cap at ten and refund half on disenchant', () => {
  const gear = enchanted('harmony', 10);
  assert.equal(gear.owned[id].recipeRank, 10);
  assert.deepEqual(equippedBonuses(gear).stats, { damage:10, critical:10, haste:10, familiarDamage:10, abilityPower:10, autoRage:12 });
  assert.equal(changeGear(gear, { recipe:'harmony', previous:'harmony' }, id), gear);
  const clean = changeGear(gear, 'disenchant', id);
  assert.equal(clean.owned[id].recipeRank, undefined);
  for (const color in gear.runes) assert.equal(clean.runes[color], (500 + gear.runes[color]) / 2);
});

test('Flurry carries over kills, caps at 30 and expires after exactly a second', () => {
  let p = { ...startCampaign(), gear: enchanted('flurry', 2), weaponUpgrades: 10, rage: 100 };
  const tap = hit(p, 'normal', 0);
  p = strike(tap.progress, tap.damage).progress;
  assert.equal(hit(p, 'normal', 100).damage, 1065n);
  for (let i=1; i<=35; i++) p = hit(p, 'normal', i*100).progress;
  assert.equal(p.flurryStacks, 30);
  assert.equal(hit(p, 'normal', 4499).damage, 1638n);
  assert.equal(hit(p, 'auto', 4499).damage, 1024n);
  assert.equal(hit(p, 'crush', 4499).damage, 10240n);
  assert.equal(hit(p, 'normal', 4500).damage, tap.damage);
});

test('Stillness gives identical rewards in a passive batch and individual attacks', () => {
  const p = { ...startCampaign(), gear: enchanted('stillness', 3), weaponUpgrades: 5, hp: 10000n };
  const offline = simulateOffline(p, 30000, 50000, () => 0.99).progress;
  let online = p;
  for (let i=1; i<=10; i++) online = strike(online, hit(online, 'auto', 30000+i*2000).damage).progress;
  assert.equal(offline.runEssence, 340n);
  assert.equal(offline.essence, online.essence);
});

test('Spirit changes tick amount for mana and frequency for energy', () => {
  assert.equal(resourceCapacity('warrior', 5), 125);
  assert.equal(resourceCapacity('wizard', 5), 300);
  assert.equal(resourceCapacity('rogue', 5), 110);
  assert.equal(resourceTick('warrior', 10), null);
  assert.deepEqual(resourceTick('wizard', 10), { intervalMs: 2000, amount: 50 });
  assert.deepEqual(resourceTick('rogue', 10), { intervalMs: 1000, amount: 20 });
  assert.equal(manualResourceChange('rogue', 100).delta, 0);
  assert.equal(manualResourceChange('wizard', 100).delta,0);
  assert.equal(manualResourceChange('wizard', 0).delta, 0);
});
