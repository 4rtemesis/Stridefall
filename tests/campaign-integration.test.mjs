import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { readDps } from '../src/dungeon/damageWindow.ts';

const database = new DatabaseSync(':memory:');
const adapter = {
  async execAsync(sql) { database.exec(sql); },
  async runAsync(sql, ...params) { return database.prepare(sql).run(...params); },
  async getFirstAsync(sql, ...params) { return database.prepare(sql).get(...params); },
  async withExclusiveTransactionAsync(work) {
    database.exec('BEGIN');
    try {
      await work(adapter);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  },
};

globalThis.stridefallTestDatabase = adapter;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo-sqlite') {
      return nextResolve('data:text/javascript,export const openDatabaseAsync = async () => globalThis.stridefallTestDatabase;', context);
    }
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(specifier + '.ts', context);
    return nextResolve(specifier, context);
  },
});

const { selectPortrait, convertEquipmentFragments, acknowledgeEquipment, attack, craftEquipment, loadDungeon, pauseDungeon, prestigeDungeon, purchaseUpgrade, replayDungeon, resetDungeon, setAutoCast, setFamiliarQuantity } = await import('../src/dungeon/save.ts');
const { echoesFor, levelProgress, migrateCampaign, serializeCampaign, startCampaign } = await import('../src/dungeon/progression.ts');
const { creditSteps, getLifetimeSteps, getTrackingWindow } = await import('../src/steps/ledger.ts');
const { createMockStepProvider } = await import('../src/steps/mock.ts');
const { syncSteps } = await import('../src/steps/sync.ts');

function legacyXp(xp) {
  return migrateCampaign({ ...startCampaign(), balanceVersion: 10, xp }).xp;
}

function withoutClock({ combatSavedAt, offlineSince, ...progress }) {
  return progress;
}

function seedProgress(provider, progress) {
  database.prepare('INSERT OR REPLACE INTO campaign_progress (provider, state) VALUES (?, ?)').run(provider, serializeCampaign(progress));
}

test('concurrent ultimates spend one charge each and retain partial steps', async () => {
  const provider = 'ultimate';
  await loadDungeon(provider);
  const { startedAt } = await getTrackingWindow(provider, 100);
  await creditSteps(provider, startedAt, 200, [{ start: startedAt, steps: 2500 }]);
  const boss = { ...startCampaign(), floorId: '10', encounterId: '10', hp: 100_000, weaponUpgrades: 2 };
  seedProgress(provider, boss);

  const results = await Promise.all(Array.from({ length: 3 }, () => attack(provider, boss, 'ultimate')));
  assert.deepEqual(results.map(result => result.charge), [1500, 500, 500]);
  assert.deepEqual(results.map(result => result.damage), [40000n, 40000n, 0n]);
  assert.equal((await loadDungeon(provider)).progress.hp, 20000n);
  const samples = results.slice(0, 2).map((result, index) => ({ time: 1000 + index, damage: result.damageDealt }));
  assert.equal(readDps(samples, 10_999).dps, 8000);
  assert.equal(readDps(samples, 11_000).dps, 4000);
  assert.equal(readDps(samples, 11_001).dps, 0);
});

test('taps, character auto-attacks, and a familiar batch resolve independently', async (t) => {
  t.mock.method(Math, 'random', () => 1);
  const provider = 'combat';
  await loadDungeon(provider);
  const boss = {
    ...startCampaign(), floorId: '10', encounterId: '10', hp: 10_000, weaponUpgrades: 2,
    familiars: { rat: { level: 1, enhancements: [] }, wisp: { level: 1, enhancements: [] } },
    attributes: { damage: 0, critical: 0, haste: 10, autoRage: 3 },
  };
  seedProgress(provider, boss);

  const results = await Promise.all([
    attack(provider, boss, 'normal'),
    attack(provider, boss, 'auto'),
    attack(provider, boss, { familiarHits: { rat: 1, wisp: 1 } }),
  ]);
  assert.deepEqual(results.map(result => result.damage), [4n, 4n, 122n]);
  assert.deepEqual(results.map(result => result.progress.rage), [1, 5, 5]);
  assert.equal((await loadDungeon(provider)).progress.hp, 9870n);
});

test('Auto-Cast and manual Crush share rage and pause while inactive', async (t) => {
  t.mock.method(Math, 'random', () => 1);
  const provider = 'auto-cast';
  await loadDungeon(provider);
  const boss = { ...startCampaign(), floorId: '10', encounterId: '10', hp: 10_000, xp: 10_000, rage: 70, dungeonsCleared: 2,
    abilitySlots: ['crush', 'enrage', 'rupture', null, null],
  };
  seedProgress(provider, boss);
  await Promise.all([
    setAutoCast(provider, boss, 0, 'available'),
    setAutoCast(provider, boss, 1, 'available'),
    setAutoCast(provider, boss, 2, 'fullRage'),
  ]);
  const configured = (await loadDungeon(provider)).progress;
  assert.deepEqual(configured.autoCastBySlot, { 0: 'available' });

  const inactive = await attack(provider, configured, 'autoCast', () => false);
  assert.deepEqual(inactive.progress, configured);
  const results = await Promise.all([
    attack(provider, configured, 'autoCast'),
    attack(provider, configured, 'crush'),
    attack(provider, configured, 'autoCast'),
  ]);
  assert.deepEqual(results.map(result => result.progress.rage), [50, 50, 50]);
  assert.deepEqual(results.map(result => result.damageDealt), [10n, 0n, 0n]);
  assert.deepEqual((await loadDungeon(provider)).progress.autoCastBySlot, { 0: 'available' });
});

test('Sunder increases actual damage from taps, autos, familiars, spells, bleeds, and walking charges', async (t) => {
  t.mock.method(Math, 'random', () => 1);
  const now = 10_000;
  t.mock.method(Date, 'now', () => now);
  const provider = 'sunder';
  await loadDungeon(provider);
  const { startedAt } = await getTrackingWindow(provider, 100);
  await creditSteps(provider, startedAt, 200, [{ start: startedAt, steps: 1000 }]);
  const boss = {
    ...startCampaign(), floorId: '10', encounterId: '10', hp: 200_000, xp: legacyXp(1000), rage: 40,
    weaponUpgrades: 2, familiars: { rat: { level: 1, enhancements: [] } }, abilitySlots: ['crush', null, null, null, null],
    sunder: { stacks: 2, until: now + 5000 }, bleeds: [{ damage: 5, remaining: 1, nextTick: now }],
  };
  seedProgress(provider, boss);
  const results = await Promise.all(['normal', 'auto', { familiarHits: { rat: 1 } }, 'crush', 'bleed', 'ultimate']
    .map(action => attack(provider, boss, action)));
  assert.deepEqual(results.map(result => result.damageDealt), [5n, 5n, 2n, 48n, 6n, 48000n]);
  assert.equal(results.at(-1).progress.essence, 48066n);
  assert.equal((await loadDungeon(provider)).progress.hp, 151_934n);
});

test('prestige atomically resets progression and the step wallet, including an in-flight old sync', async () => {
  const provider = 'prestige';
  await loadDungeon(provider);
  const { startedAt } = await getTrackingWindow(provider, 100);
  await creditSteps(provider, startedAt, 200, [{ start: startedAt, steps: 1500 }]);
  const cleared = {
    ...startCampaign(1, 20), floorId: '10', encounterId: '10', hp: 0,
    dungeonsCleared: 1, prestigeUnlocked: true, runEssence: 100000000n, essence: 50, xp: legacyXp(1000), familiars: { rat: { level: 25, enhancements: [10, 25] } }, abilitySlots: ['enrage', null, null, null, null], autoCast: { enrage: 'fullRage' },
  };
  seedProgress(provider, cleared);

  assert.equal((await prestigeDungeon(provider, cleared, 1000)).ascended, false);
  const resumed = await loadDungeon(provider);
  assert.equal(resumed.charge, 1500);
  assert.equal(resumed.progress.dungeonIndex, 1);
  assert.equal(resumed.progress.dungeonsCleared, 1);
  const result = await prestigeDungeon(provider, resumed.progress, 1500);
  assert.equal(result.ascended, true);
  assert.equal(result.charge, 0);
  assert.deepEqual(result.progress, { ...startCampaign(3, 20 + echoesFor(100000000n)), discoveredFamiliars:['rat','wisp'], classLoadouts:{warrior:resumed.progress.rememberedSlots ?? resumed.progress.abilitySlots}, rememberedSlots: resumed.progress.rememberedSlots ?? resumed.progress.abilitySlots, autoCastBySlot: {}, prestigeUnlocked: true, gear: { ...resumed.progress.gear, prestigeLevel: result.progress.gear.prestigeLevel }, lifetime: { kills: 0, damage: 0n, taps: 0, prestiges: 1 } });
  assert.equal((await prestigeDungeon(provider, resumed.progress, 1500)).ascended, false);

  const stale = await creditSteps(provider, startedAt, 250, [{ start: startedAt, steps: 7000 }]);
  assert.equal(stale.charge, 0);
  const fresh = await getTrackingWindow(provider, 100);
  assert.ok(fresh.startedAt > startedAt);
  await creditSteps(provider, fresh.startedAt, fresh.startedAt + 100, [{ start: fresh.startedAt, steps: 1200 }]);
  const saved = await loadDungeon(provider);
  assert.deepEqual(withoutClock(saved.progress), result.progress);
  assert.equal(saved.charge, 1200);
  assert.equal(await getLifetimeSteps(provider), 2700);
});

test('restarting from scratch clears the Ascension bonus and preserves the step balance', async () => {
  const provider = 'restart';
  await loadDungeon(provider);
  const { startedAt } = await getTrackingWindow(provider, 100);
  await creditSteps(provider, startedAt, 200, [{ start: startedAt, steps: 1500 }]);
  seedProgress(provider, { ...startCampaign(2, 40), xp: 200, essence: 123 });

  assert.deepEqual(await resetDungeon(provider), startCampaign(3));
  const saved = await loadDungeon(provider);
  assert.deepEqual(withoutClock(saved.progress), startCampaign(3));
  assert.equal(saved.charge, 1500);
});

test('step sync backfills a gap longer than a week and never credits the same steps twice', async (t) => {
  const day = 86_400_000;
  const first = Date.UTC(2026, 10, 10, 12);
  let now = first;
  t.mock.method(Date, 'now', () => now);
  const { provider, addSteps } = createMockStepProvider();
  await syncSteps(provider, false);
  addSteps(500, first + day);
  addSteps(1000, first + 10 * day);
  addSteps(1000, first + 19 * day);
  now += 20 * day;
  assert.equal((await syncSteps(provider, false)).charge, 2500);
  assert.equal((await syncSteps(provider, false)).newlyCredited, 0);
  addSteps(100, now - 1000);
  assert.equal((await syncSteps(provider, false)).charge, 2600);
});

test('crafted items stay new across reload until their equipment visit is acknowledged', async () => {
  const provider = 'inventory-visit';
  await loadDungeon(provider);
  const state = startCampaign();
  seedProgress(provider, { ...state, gear: { ...state.gear, scraps: 1000 } });
  const first = await craftEquipment(provider,{slot:'helmet',rarity:'common'},0);
  const second = await craftEquipment(provider,{slot:'helmet',rarity:'common'},first.progress.gear.forgeRevision);
  assert.equal(first.progress.gear.owned[first.id].isNew, true);
  await acknowledgeEquipment(provider, [first.id]);
  const { progress } = await loadDungeon(provider);
  assert.equal(progress.gear.owned[first.id].isNew, undefined);
  assert.equal(progress.gear.owned[second.id].isNew, true);
});

test('concurrent purchases persist familiar levels, enhancements, and exact essence', async (t) => {
  t.mock.method(Date,'now',()=>5000);
  const provider = 'familiar-shop';
  await loadDungeon(provider);
  const state = { ...startCampaign(), essence: 10n ** 72n };
  seedProgress(provider, state);
  const offer = { familiar: 'rat', quantity: 100 };
  await Promise.all([purchaseUpgrade(provider, state, offer), purchaseUpgrade(provider, state, offer)]);
  const unlocked = (await loadDungeon(provider)).progress;
  assert.equal(unlocked.familiars.rat.level, 100);
  assert.ok(unlocked.essence < state.essence);
  assert.equal(typeof unlocked.essence, 'bigint');
  const purchase = { familiar: 'rat', enhancement: 25 };
  const [enhanced] = await Promise.all([purchaseUpgrade(provider, unlocked, purchase), purchaseUpgrade(provider, unlocked, purchase)]);
  assert.deepEqual(enhanced.familiars.rat.enhancements, [25]);
  assert.deepEqual(withoutClock((await loadDungeon(provider)).progress), withoutClock(enhanced));
});

test('familiar overkill and stale attack batches cannot damage a fresh encounter', async () => {
  const provider = 'familiar-overkill';
  await loadDungeon(provider);
  const state = { ...startCampaign(), familiars: { dragon: { level: 1000, enhancements: [10] } } };
  seedProgress(provider, state);
  const action = { familiarHits: { dragon: 10 } };
  const [first, stale] = await Promise.all([attack(provider, state, action), attack(provider, state, action)]);
  assert.equal(first.damageDealt, 10n);
  assert.equal(first.progress.encounterId, '2');
  assert.equal(first.progress.essence, 10n);
  assert.equal(first.progress.hp, 11n);
  assert.equal(stale.damageDealt, 0n);
  assert.equal(stale.progress.hp, 11n);
});

test('boss kills advance atomically beyond the authored dungeons', async () => {
  const provider = 'boss-advance';
  await loadDungeon(provider);
  const boss = { ...startCampaign(), floorId: '10', encounterId: '10', hp: 1, rage: 30 };
  seedProgress(provider, boss);
  const [victory, stale] = await Promise.all([attack(provider, boss, 'normal'), attack(provider, boss, 'normal')]);
  assert.equal(victory.defeated.kind, 'boss');
  assert.equal(victory.progress.dungeonIndex, 1);
  assert.equal(victory.progress.floorId, '1');
  assert.equal(victory.progress.encounterId, '1');
  assert.equal(victory.progress.hp, 10240n);
  assert.equal(victory.progress.essence, 1n);
  assert.equal(victory.progress.rage, 0);
  assert.equal(victory.progress.dungeonsCleared, 1);
  assert.equal(stale.damageDealt, 0n);
  assert.deepEqual(withoutClock((await loadDungeon(provider)).progress), withoutClock(victory.progress));

  const lastBoss = { ...boss, dungeonIndex: 9, dungeonsCleared: 9 };
  seedProgress(provider, lastBoss);
  const lastVictory = await attack(provider, lastBoss, 'normal');
  assert.equal(lastVictory.progress.dungeonIndex, 10);
  assert.equal(lastVictory.progress.dungeonsCleared, 10);
  assert.ok(lastVictory.progress.hp > 0n);
  assert.deepEqual(withoutClock((await loadDungeon(provider)).progress), withoutClock(lastVictory.progress));
});

test('the attack hint is dismissed by a manual attack and stays dismissed after loading', async (t) => {
  t.mock.method(Math, 'random', () => 1);
  const provider = 'tap-hint';
  const { progress } = await loadDungeon(provider);
  const auto = await attack(provider, progress, 'auto');
  assert.equal(auto.progress.hasTappedToAttack, false);
  const tap = await attack(provider, auto.progress, 'normal');
  assert.equal(tap.progress.hasTappedToAttack, true);
  assert.equal((await loadDungeon(provider)).progress.hasTappedToAttack, true);
  assert.equal((await resetDungeon(provider)).hasTappedToAttack, true);
});

test('offline rewards settle once atomically and advance past the guardian', async (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const provider = 'offline-guardian';
  await loadDungeon(provider, 1000);
  const { startedAt } = await getTrackingWindow(provider, 100);
  await creditSteps(provider, startedAt, 200, [{ start: startedAt, steps: 2500 }]);
  const starting = { ...startCampaign(), encounterId: '10', hp: 15n, weaponUpgrades: 8 };
  seedProgress(provider, starting);
  await pauseDungeon(provider, 1000);
  const [first, repeat] = await Promise.all([loadDungeon(provider, 100_000), loadDungeon(provider, 100_000)]);
  assert.ok(first.summary.floors > 1);
  assert.equal(first.summary.essence, first.progress.essence);
  assert.equal(first.summary.xp, first.progress.xp);
  assert.equal(first.summary.enemies, first.progress.lifetime.kills);
  assert.deepEqual(first.summary.fragments,{uncommon:0,rare:0,epic:0});
  assert.ok(Number(first.progress.floorId) > 1);
  assert.equal(first.progress.hasTappedToAttack, false);
  assert.equal(first.charge, 2500);
  assert.equal(repeat.summary, null);
  assert.equal(repeat.progress.essence, first.progress.essence);
});

test('offline boss kills continue into the next dungeon', async () => {
  const provider = 'offline-boss';
  await loadDungeon(provider, 1000);
  seedProgress(provider, { ...startCampaign(), floorId: '10', encounterId: '10', hp: 1n, offlineSince: 1000 });
  const result = await loadDungeon(provider, 100_000);
  assert.equal(result.summary.elite, 'boss');
  assert.equal(result.summary.xp, 200);
  assert.equal(result.progress.dungeonIndex, 1);
  assert.equal(result.progress.dungeonsCleared, 1);
  assert.ok((await loadDungeon(provider, 200_000)).progress.hp < result.progress.hp);
  assert.equal((await replayDungeon(provider)).dungeonIndex, 1);
});

test('offline combat uses passive damage and never starts an autocast', async (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const provider = 'offline-abilities';
  await loadDungeon(provider, 1000);
  const xp = 100_000;
  assert.ok(levelProgress(xp).level >= 13);
  const starting = { ...startCampaign(), floorId: '10', encounterId: '10', hp: 100_000n, xp,
    dungeonsCleared: 2, weaponUpgrades: 2, abilitySlots: ['rageSurge', 'crush', null, null, null],
    autoCastBySlot: { 0: 'available', 1: 'available', 2: 'fullRage' }, familiars: { rat: { level: 2, enhancements: [10] } },
  };
  seedProgress(provider, starting);
  await pauseDungeon(provider, 1000);
  const result = await loadDungeon(provider, 4100);
  assert.equal(result.summary.essence, 16n);
  assert.equal(result.summary.xp, 0);
  assert.equal(result.progress.rage, 1);
  assert.equal(result.progress.hp, 99_984n);
  assert.equal(result.progress.weaponUpgrades, 2);
});

test('offline walking summary counts only steps recorded during the absence', async (t) => {
  const base = Date.UTC(2026, 11, 11, 12);
  t.mock.method(Date, 'now', () => base + 3000);
  const { provider, addSteps } = createMockStepProvider();
  const isolated = { ...provider, id: 'offline-summary-steps' };
  addSteps(120, base - 100);
  addSteps(1451, base + 1000);
  addSteps(200, base + 2500);
  const result = await syncSteps(isolated, false, { from: base, to: base + 2000 });
  assert.equal(result.awaySteps, 1451);
  assert.equal(result.newlyCredited, 1771);
  const repeat = await syncSteps(isolated, false);
  assert.equal(repeat.newlyCredited, 0);
});

test('walking after the Legacy unlock funds one persistent puzzle and banks its dust only once', async (t) => {
  t.mock.method(Date,'now',()=>2000);
  const { startPuzzle, moveRune, transmute } = await import('../src/dungeon/save.ts');
  const { runeWallet, existingRuneWindow } = await import('../src/steps/ledger.ts');
  const { swapRunes, colors } = await import('../src/dungeon/runes.ts');
  const provider = 'puzzle-wallet';
  await loadDungeon(provider,100);
  assert.equal(await existingRuneWindow(provider),undefined);
  await getTrackingWindow(provider,100);
  await creditSteps(provider,100,200,[{start:100,steps:8000}]);
  seedProgress(provider,startCampaign(1,100000000));
  assert.equal((await loadDungeon(provider,1000)).runeChargeUnits,0);
  await creditSteps(runeWallet(provider),1000,2000,[{start:1000,steps:6000}]);
  await Promise.all([startPuzzle(provider,0),startPuzzle(provider,0)]);
  const restored=await loadDungeon(provider,2000);
  assert.equal(restored.runeChargeUnits,4000);
  assert.equal(restored.charge,8000);
  let p=restored.progress;
  assert.equal(p.gear.puzzle.moves,15);
  assert.deepEqual((await moveRune(provider,1,15,0,35)).gear.puzzle,p.gear.puzzle);
  for(let moves=15;moves>0;moves--) {
    const board=p.gear.puzzle.board;
    let pair;
    for(let i=0;i<36&&!pair;i++) for(const j of [i+1,i+6]) if(swapRunes(board,i,j)){pair=[i,j];break;}
    assert.ok(pair);
    const [left,right]=await Promise.all([moveRune(provider,1,moves,...pair),moveRune(provider,1,moves,...pair)]);
    assert.deepEqual(left.gear,right.gear);
    p=right;
  }
  assert.equal(p.gear.puzzle,undefined);
  const total=Object.values(p.gear.runes).reduce((a,b)=>a+b);
  assert.ok(total>=45);
  const from=colors.find(c=>p.gear.runes[c]>=4);
  const to=colors.find(c=>c!==from);
  const changed=await transmute(provider,from,to);
  assert.equal(changed.gear.runes[from],p.gear.runes[from]-4);
  assert.equal(changed.gear.runes[to],p.gear.runes[to]+1);
  seedProgress(provider,{...changed,prestigeUnlocked:true,runEssence:100000000n});
  const before=(await loadDungeon(provider,2000)).progress;
  const result=await prestigeDungeon(provider,before,8000);
  assert.equal(result.ascended,true);
  assert.deepEqual(result.progress.gear.runes,changed.gear.runes);
  assert.equal((await loadDungeon(provider)).runeChargeUnits,4000);
  assert.equal((await loadDungeon(provider)).charge,0);
  await resetDungeon(provider);
  assert.equal((await loadDungeon(provider)).runeChargeUnits,0);
  assert.equal(await existingRuneWindow(provider),undefined);
});

test('v14 gold, armor, rings, enchantment access and HP migrate idempotently', async () => {
  const { currentEncounter } = await import('../src/dungeon/progression.ts');
  const { catalogItem, changeGear } = await import('../src/dungeon/equipment.ts');
  const state=startCampaign();
  const oldId='common/ring/damage';
  const legs='common/legguards/damage';
  const old={...state,balanceVersion:14,essence:undefined,gold:'617',runEssence:undefined,hp:'180',encounterId:'10',
    gear:{...state.gear,dust:27,prestigeLevel:5,owned:{[oldId]:{rank:0},[legs]:{rank:0,locked:true}},equipped:{ring:oldId,legguards:legs}},prestigeBonus:150};
  const p=migrateCampaign(old);
  assert.equal(p.essence,617n);
  assert.equal(p.hp,currentEncounter(p).enemy.hp/2n);
  assert.equal(p.gear.prestigeLevel,1);
  assert.equal(p.gear.retainedLevel,6);
  assert.equal(p.prestigeBonus,150);
  assert.equal(p.gear.equipped.legguards,legs);
  assert.equal(p.gear.equipped.ring,undefined);
  assert.ok(catalogItem(oldId).retired);
  assert.equal(changeGear(p.gear,'salvage',oldId).scraps,p.gear.scraps+5);
  assert.deepEqual(p.gear.runes,{crimson:6,azure:6,violet:5,verdant:5,golden:5});
  assert.deepEqual(migrateCampaign(JSON.parse(serializeCampaign(p))),p);
});

test('offline time and walking add to the same rune attempt without crediting the ultimate wallet', async t => {
  const { startPuzzle } = await import('../src/dungeon/save.ts');
  const { runeWallet } = await import('../src/steps/ledger.ts');
  const provider = 'passive-rune-wallet';
  const hour = 3_600_000;
  let now = 100;
  t.mock.method(Date, 'now', () => now);
  await loadDungeon(provider);
  now += 8 * hour;
  assert.equal((await loadDungeon(provider)).runeChargeUnits, 0);
  seedProgress(provider, startCampaign(1,100000000));
  assert.equal((await loadDungeon(provider)).runeChargeUnits, 0);
  const unlocked = now;
  await pauseDungeon(provider);
  now += 6 * hour;
  const saved = await loadDungeon(provider);
  assert.equal(saved.runeChargeUnits, 3000);
  assert.equal(saved.charge, 0);
  assert.equal((await loadDungeon(provider)).runeChargeUnits, 3000);
  await creditSteps(runeWallet(provider), unlocked, now, [{start: unlocked, steps: 1000}]);
  assert.equal((await loadDungeon(provider)).runeChargeUnits, 4000);
  const [first, retry] = await Promise.all([startPuzzle(provider, 0), startPuzzle(provider, 0)]);
  assert.deepEqual(first.gear.puzzle, retry.gear.puzzle);
  assert.equal((await loadDungeon(provider)).runeChargeUnits, 2000);
  now -= hour;
  assert.equal((await loadDungeon(provider)).runeChargeUnits, 2000);
});

test('an Essence wisp pays five minutes of passive damage once and credits run earnings', async t => {
  const { collectWisp } = await import('../src/dungeon/save.ts');
  const { catchWisp, essenceWispReward, echoesFor } = await import('../src/dungeon/progression.ts');
  t.mock.method(Date, 'now', () => 1000);
  const provider = 'essence-wisp';
  await loadDungeon(provider);
  const p = {...startCampaign(), dungeonIndex: 1, essence: 12n, runEssence: 3000n};
  seedProgress(provider,p);
  const fresh = startCampaign();
  // 150 autos with 1% crit, rounded once at settlement.
  assert.equal(catchWisp(fresh, 'essence', 1000).essence, 164n);
  const pets = { ...fresh, familiars: { rat: { level: 2, enhancements: [10] } } };
  assert.equal(essenceWispReward(pets, 1000), 1364n);
  const boosted = { ...pets, enrageUntil: 5000, keenEdgeUntil: 5000, sunder: { stacks: 3, until: 5000 },
    wisps: { attributes: 5000, fury: 5000 } };
  assert.equal(essenceWispReward(boosted, 1000), 1364n);
  const collect = () => collectWisp(provider,p.runNumber,'essence',1200,()=>true);
  const [first,repeat] = await Promise.all([collect(),collect()]);
  assert.equal(first.earned, essenceWispReward(p, 1000));
  assert.equal(repeat.earned,0n);
  assert.equal(repeat.progress.essence,12n+first.earned);
  assert.equal(repeat.progress.runEssence,3000n+first.earned);
  assert.equal(repeat.progress.pendingPrestige,echoesFor(repeat.progress.runEssence));
  assert.equal(repeat.progress.lifetime.damage,p.lifetime.damage);
  assert.equal(repeat.progress.hp,p.hp);
});

test('familiar purchase quantity survives a fresh database load and rebirth', async () => {
  const provider = 'familiar-quantity';
  const { progress } = await loadDungeon(provider, 1000);
  assert.equal(progress.familiarQuantity, 1);
  await setFamiliarQuantity(provider, 'max');
  const saved = (await loadDungeon(provider, 1000)).progress;
  assert.equal(saved.familiarQuantity, 'max');
  seedProgress(provider, { ...saved, prestigeUnlocked: true, runEssence: 1000000000n });
  const ready = (await loadDungeon(provider, 1000)).progress;
  assert.equal((await prestigeDungeon(provider, ready, 0)).progress.familiarQuantity, 'max');
});

test('a scrap wisp settles once even when two catches arrive together', async t => {
  const { collectWisp } = await import('../src/dungeon/save.ts');
  t.mock.method(Date, 'now', () => 1000);
  const provider = 'scrap-wisp';
  const { progress } = await loadDungeon(provider);
  const catchOnce = () => collectWisp(provider, progress.runNumber, 'scrap', 2000, () => true);
  const results = await Promise.all([catchOnce(), catchOnce()]);
  const awards = results.filter(claim => claim.scraps > 0);
  assert.equal(awards.length, 1);
  assert.ok(awards[0].scraps >= 3 && awards[0].scraps <= 9);
  const saved = (await loadDungeon(provider)).progress;
  assert.equal(saved.gear.scraps, awards[0].scraps);
  assert.equal(saved.essence, progress.essence);
});

test('Aether claims and mid-run respecs settle once and persist through reload', async t => {
  const { collectWisp, resetAttributes } = await import('../src/dungeon/save.ts');
  const { pendingPoints, ascend } = await import('../src/dungeon/progression.ts');
  t.mock.method(Date, 'now', () => 1000);
  t.mock.method(Math, 'random', () => 0.99);
  const provider = 'aether-respec';
  const { progress } = await loadDungeon(provider);
  const before = { ...progress, xp: 5000, aether: 20, rage: 130, attributes: { ...progress.attributes, damage: 1, maxRage: 3 } };
  seedProgress(provider, before);
  const collect = () => collectWisp(provider, before.runNumber, 'aether', 5000, () => true);
  const [claim, repeat] = await Promise.all([collect(), collect()]);
  assert.equal(claim.aether, 3);
  assert.equal(repeat.aether, 0);
  const reset = () => resetAttributes(provider, claim.progress);
  await Promise.all([reset(), reset()]);
  const saved = (await loadDungeon(provider)).progress;
  assert.equal(saved.aether, 13);
  assert.equal(saved.rage, 100);
  assert.equal(pendingPoints(saved), pendingPoints(before) + 4);
  assert.deepEqual(saved.attributes, progress.attributes);
  assert.equal((await resetAttributes(provider, saved)).aether, 13);
  assert.equal(ascend({ ...saved, prestigeUnlocked: true, runEssence: 100000000n }).aether, 13);
  seedProgress(provider, { ...before, aether: 9 });
  const poor = (await loadDungeon(provider)).progress;
  assert.deepEqual(await resetAttributes(provider, poor), poor);
});

test('bulk salvage respects both filters, protects gear and leaves new drops untouched on disk', async () => {
  const { inventoryItems, salvagePreview, collect, changeGear } = await import('../src/dungeon/equipment.ts');
  const { salvageEquipment } = await import('../src/dungeon/save.ts');
  const provider = 'salvage-all';
  const { progress } = await loadDungeon(provider);
  const spare = 'rare/boots/damage';
  const extra = 'rare/boots/haste';
  const worn = 'rare/boots/critical';
  const favorite = 'rare/boots/abilityPower';
  const otherSlot = 'rare/helmet/damage';
  const otherRarity = 'common/boots/haste';
  const lateLock = 'rare/boots/maxRage';
  let gear = [spare, spare, extra, worn, favorite, otherSlot, otherRarity, lateLock]
    .reduce((g,id) => collect(g,{id,scraps:0}),progress.gear);
  gear = changeGear(changeGear(gear,'equip',worn),'lock',favorite);
  const visible = inventoryItems(gear,'boots','rare');
  const preview = salvagePreview(gear,visible);
  assert.equal(preview.count,4);
  assert.equal(preview.scraps,92);
  assert.deepEqual(preview.selection,{[spare]:2,[extra]:1,[lateLock]:1});
  gear = collect(changeGear(gear,'lock',lateLock),{id:spare,scraps:0});
  gear = collect(gear,{id:'rare/boots/autoRage',scraps:0});
  seedProgress(provider,{...progress,gear});
  await salvageEquipment(provider,preview.selection);
  const saved = (await loadDungeon(provider)).progress.gear;
  assert.equal(saved.scraps,69);
  assert.equal(saved.fragments.rare,3);
  assert.equal(saved.owned[spare].copies,1);
  assert.equal(saved.owned[extra],undefined);
  for (const id of [worn,favorite,otherSlot,otherRarity,lateLock,'rare/boots/autoRage']) assert.ok(saved.owned[id]);
  assert.deepEqual(saved.equipped,gear.equipped);
  const all = salvagePreview(saved,inventoryItems(saved));
  assert.equal(all.count,4);
  const next = (await salvageEquipment(provider,all.selection)).gear;
  assert.equal(next.scraps,69 + all.scraps);
  assert.deepEqual(Object.keys(next.owned).sort(),[worn, favorite, lateLock].sort());
});

test('a persisted expedition survives rebirth and two claim attempts credit one shard and one XP share',async t=>{
  let now=5000;
  t.mock.method(Date,'now',()=>now);
  const {expeditionAction}=await import('../src/dungeon/save.ts');
  const provider='expedition-ledger';
  await loadDungeon(provider);
  seedProgress(provider,{...startCampaign(1,100000000),prestigeUnlocked:true,runEssence:20000000n,familiars:{rat:{level:1,enhancements:[]}}});
  const initial=(await loadDungeon(provider)).progress;
  const offer=initial.expeditions.offers[0];
  Object.assign(offer,{minutes:10,needs:{Perception:4},xp:120,reward:{kind:'shards',amount:1}});
  seedProgress(provider,initial);
  const action={type:'dispatch',team:['rat'],id:offer.id};
  const [,again]=await Promise.all([expeditionAction(provider,action),expeditionAction(provider,action)]);
  assert.equal(again.progress.expeditions.jobs.length,1);
  assert.equal(again.progress.expeditions.jobs[0].success,true);
  const result=await prestigeDungeon(provider,again.progress,0);
  assert.equal(result.ascended,true);
  assert.deepEqual(result.progress.familiars,{});
  assert.equal(result.progress.expeditions.jobs[0].id,offer.id);
  await pauseDungeon(provider);
  now+=600000;
  const back=await loadDungeon(provider);
  assert.equal(back.progress.expeditions.jobs[0].end,now);
  const collect=()=>expeditionAction(provider,{type:'claim',id:offer.id});
  await Promise.all([collect(),collect()]);
  const final=await loadDungeon(provider);
  assert.equal(final.runeChargeUnits,back.runeChargeUnits+2000);
  assert.equal(final.progress.expeditions.jobs.length,0);
  assert.deepEqual(final.progress.expeditions.roster.rat,{rank:1,xp:0,points:{}});
  assert.equal(final.charge,0);
});

test('retired talents disappear on load and grant neither ultimate damage nor overflow',async t=>{
  t.mock.method(Date,'now',()=>5000);
  const provider='retired-talents';
  await loadDungeon(provider);
  seedProgress(provider,{...startCampaign(),balanceVersion:28,talents:{impact:3,overflow:1,beacon:2,fortune:3},aether:17});
  const {progress:p}=await loadDungeon(provider);
  assert.equal(p.talents,undefined);
  assert.equal(p.aether,17);
  const {startedAt}=await getTrackingWindow(provider,0);
  await creditSteps(provider,startedAt,1000,[{start:0,steps:1000}]);
  const hit=await attack(provider,p,'ultimate');
  assert.equal(hit.damage,10000n);
  assert.equal(hit.progress.lifetime.kills,1);
});

test('Legacy 3 begins shard accrual at the base rate',async t=>{
  let now=5000;
  t.mock.method(Date,'now',()=>now);
  const provider='talent-shards';
  await loadDungeon(provider);
  seedProgress(provider,startCampaign(1,10000));
  assert.equal((await loadDungeon(provider)).runeChargeUnits,0);
  now+=14400000;
  assert.equal((await loadDungeon(provider)).runeChargeUnits,2000);
  seedProgress(provider,startCampaign(1,10000));
  now+=14400000;
  assert.equal((await loadDungeon(provider)).runeChargeUnits,4000);
  assert.equal((await loadDungeon(provider)).runeChargeUnits,4000);
});

test('Blood Frenzy and a queued tick settle the same enemy once, even across a reload', async t => {
  t.mock.method(Date, 'now', () => 4000);
  const provider = 'frenzy-queue';
  await loadDungeon(provider,4000);
  const state = {...startCampaign(), rage:20, xp:10000000, hp:7n,
    abilitySlots:['bloodFrenzy',null,null,null,null], autoCastBySlot:{0:'available'},
    bleeds:[{remaining:10,nextTick:4000,damage:2n}]};
  seedProgress(provider,state);
  const results = await Promise.all(['autoCast','bleed','bloodFrenzy'].map(id=>attack(provider,state,id)));
  assert.deepEqual(results.map(r=>r.damageDealt),[7n,0n,0n]);
  const {progress:p}=await loadDungeon(provider,4000);
  assert.equal(p.rage,20);
  assert.equal(p.essence,7n);
  assert.equal(p.lifetime.kills,1);
  assert.equal(p.cooldowns.bloodFrenzy,24000);
  assert.deepEqual(p.bleeds,[]);
});

test('queued forge taps spend once, preserve unrelated balances and keep the cosmetic portrait through rebirth',async()=>{
  const {ascend}=await import('../src/dungeon/progression.ts');
  const provider='forge-double';
  await loadDungeon(provider);
  const p=startCampaign();
  seedProgress(provider,{...p,aether:77,gear:{...p.gear,scraps:200,highestDungeon:11}});
  await Promise.all([1,2].map(()=>convertEquipmentFragments(provider,'uncommon',2,0)));
  const results=await Promise.all([1,2].map(()=>craftEquipment(provider,{slot:'boots',rarity:'common'},1)));
  assert.equal(results.filter(r=>r.id).length,1);
  await selectPortrait(provider,'frost');
  const {progress}=await loadDungeon(provider);
  assert.equal(progress.gear.forgeRevision,2);
  assert.equal(progress.gear.fragments.uncommon,2);
  assert.equal(progress.gear.scraps,140);
  assert.equal(progress.aether,77);
  assert.equal(progress.gear.portrait,'frost');
  assert.equal(ascend({...progress,prestigeUnlocked:true,runEssence:1000000000n}).gear.portrait,'frost');
});

test('projected Rogue unlock commits once and persists the chosen class after a reload',async t=>{
  t.mock.method(Date,'now',()=>10000);
  const provider='choose-rogue';
  await loadDungeon(provider);
  const p={...startCampaign(1,9950),runEssence:100000000n,prestigeUnlocked:true};
  seedProgress(provider,p);
  assert.equal((await loadDungeon(provider)).progress.classId,'warrior');
  const results=await Promise.all([prestigeDungeon(provider,p,0,'rogue'),prestigeDungeon(provider,p,0,'wizard')]);
  assert.deepEqual(results.map(r=>r.ascended),[true,false]);
  const restored=(await loadDungeon(provider)).progress;
  assert.equal(restored.classId,'rogue');
  assert.equal(restored.lifetime.prestiges,1);
  assert.equal(restored.prestigeBonus,9950+echoesFor(p.runEssence));
  assert.deepEqual(restored.abilitySlots,[null,null,'sinister',null,null]);
});

test('unsettled legacy Rhythm income transfers once and only base shard income continues',async t=>{
  let now=10000;
  t.mock.method(Date,'now',()=>now);
  const provider='rhythm-migration';
  await loadDungeon(provider);
  const old={...startCampaign(1,100000000),balanceVersion:28,talents:{rhythm:2},rhythmSince:[now,now]};
  seedProgress(provider,old);
  // Start the legacy shard wallet, then restore the pre-upgrade campaign row.
  await loadDungeon(provider);
  seedProgress(provider,old);
  now+=14400000;
  assert.equal((await loadDungeon(provider)).runeChargeUnits,2400);
  assert.equal((await loadDungeon(provider)).runeChargeUnits,2400);
  now+=14400000;
  assert.equal((await loadDungeon(provider)).runeChargeUnits,4400);
});

test('reservation survives a cycle and Swift Passage spends the shared shard ledger once',async t=>{
  let now=5000;
  t.mock.method(Date,'now',()=>now);
  const {expeditionAction}=await import('../src/dungeon/save.ts');
  const provider='expedition-acceleration';
  await loadDungeon(provider);
  seedProgress(provider,{...startCampaign(1,1000000),familiars:{rat:{level:1,enhancements:[]}}});
  const initial=(await loadDungeon(provider)).progress;
  const offer=initial.expeditions.offers.find(o=>o.slot===1);
  Object.assign(offer,{minutes:60,needs:{Perception:1},reward:{kind:'aether',amount:1}});
  seedProgress(provider,initial);
  await expeditionAction(provider,{type:'reserve',id:offer.id});
  now=offer.deadline+1;
  await expeditionAction(provider,{type:'refresh'});
  const sent=await expeditionAction(provider,{type:'dispatch',id:offer.id,team:['rat']});
  assert.equal(sent.progress.expeditions.jobs[0].id,offer.id);
  const wallet=provider+'/rune-attempts';
  const {startedAt}=await getTrackingWindow(wallet,now);
  await creditSteps(wallet,startedAt,now+1,[{start:startedAt,steps:2000}]);
  const before=(await expeditionAction(provider,{type:'refresh'})).units;
  const speed=()=>expeditionAction(provider,{type:'accelerate',id:offer.id});
  const [,last]=await Promise.all([speed(),speed()]);
  assert.equal(last.units,before-2000);
  assert.equal(last.progress.expeditions.jobs[0].end,sent.progress.expeditions.jobs[0].end-1800000);
});
