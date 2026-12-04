import type { SQLiteDatabase } from 'expo-sqlite';
import { readAvailableCharge, spendCharge, withLedgerTransaction } from '../steps/ledger';
import type { Dungeon } from './definition';
import { beginNextRun, buyUpgrade, migrateHollowStairProgress, resolveAttack, restartFromScratch, startDungeon, strike, weaponUpgradeBonus, type Attack, type Progress, type Upgrade } from './progression';

type SavedProgress = Omit<Progress, 'gold' | 'cooldowns' | 'weaponBonus'> & {
  gold: number | null;
  cooldowns: string;
  weaponBonus: number | null;
};

export function loadDungeon(dungeon: Dungeon, provider: string) {
  return withLedgerTransaction(async (db) => {
    await db.execAsync(`
    CREATE TABLE IF NOT EXISTS dungeon_progress (
      dungeon TEXT NOT NULL,
      provider TEXT NOT NULL,
      floorId TEXT NOT NULL,
      encounterId TEXT NOT NULL,
      hp INTEGER NOT NULL,
      xp INTEGER NOT NULL,
      gold INTEGER NOT NULL,
      weaponUpgrades INTEGER NOT NULL,
      weaponBonus INTEGER NOT NULL DEFAULT 0,
      ultimateUpgrades INTEGER NOT NULL DEFAULT 0,
      runNumber INTEGER NOT NULL DEFAULT 1,
      rage INTEGER NOT NULL DEFAULT 0,
      cooldowns TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (dungeon, provider)
    )
    `);
    const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(dungeon_progress)');
    if (!columns.some(({ name }) => name === 'gold')) {
      await db.execAsync(`
        ALTER TABLE dungeon_progress ADD COLUMN gold INTEGER;
        ALTER TABLE dungeon_progress ADD COLUMN weaponUpgrades INTEGER NOT NULL DEFAULT 0;
      `);
    }
    if (!columns.some(({ name }) => name === 'ultimateUpgrades')) {
      await db.execAsync('ALTER TABLE dungeon_progress ADD COLUMN ultimateUpgrades INTEGER NOT NULL DEFAULT 0');
    }
    if (!columns.some(({ name }) => name === 'runNumber')) {
      await db.execAsync('ALTER TABLE dungeon_progress ADD COLUMN runNumber INTEGER NOT NULL DEFAULT 1');
    }
    if (!columns.some(({ name }) => name === 'rage')) {
      await db.execAsync('ALTER TABLE dungeon_progress ADD COLUMN rage INTEGER NOT NULL DEFAULT 0');
    }
    if (!columns.some(({ name }) => name === 'cooldowns')) {
      await db.execAsync("ALTER TABLE dungeon_progress ADD COLUMN cooldowns TEXT NOT NULL DEFAULT '{}'");
    }
    if (!columns.some(({ name }) => name === 'weaponBonus')) {
      await db.execAsync('ALTER TABLE dungeon_progress ADD COLUMN weaponBonus INTEGER');
    }
    const saved = await read(db, dungeon, provider);
    let progress = saved ? decode(saved) : startDungeon(dungeon);
    if (saved?.gold === null) {
      if (dungeon.id === 'hollow-stair') progress = migrateHollowStairProgress(dungeon, progress);
    }
    if (saved && (saved.gold === null || saved.weaponBonus === null)) {
      await save(db, dungeon, provider, progress);
    }
    return { progress, charge: await readAvailableCharge(db, provider) };
  });
}

function read(db: SQLiteDatabase, dungeon: Dungeon, provider: string) {
  return db.getFirstAsync<SavedProgress>(
    'SELECT floorId, encounterId, hp, xp, gold, weaponUpgrades, weaponBonus, ultimateUpgrades, runNumber, rage, cooldowns FROM dungeon_progress WHERE dungeon = ? AND provider = ?',
    dungeon.id,
    provider,
  );
}

function decode(saved: SavedProgress): Progress {
  return {
    ...saved,
    gold: saved.gold ?? 0,
    cooldowns: JSON.parse(saved.cooldowns),
    weaponBonus: saved.weaponBonus ?? weaponUpgradeBonus(saved.xp) * saved.weaponUpgrades,
  };
}

async function load(db: SQLiteDatabase, dungeon: Dungeon, provider: string): Promise<Progress> {
  const saved = await read(db, dungeon, provider);
  return saved ? decode(saved) : startDungeon(dungeon);
}

function save(db: SQLiteDatabase, dungeon: Dungeon, provider: string, progress: Progress) {
  const { floorId, encounterId, hp, xp, gold, weaponUpgrades, weaponBonus, ultimateUpgrades, runNumber, rage } = progress;
  return db.runAsync(`
    INSERT INTO dungeon_progress (dungeon, provider, floorId, encounterId, hp, xp, gold, weaponUpgrades, weaponBonus, ultimateUpgrades, runNumber, rage, cooldowns)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (dungeon, provider) DO UPDATE SET
      floorId = excluded.floorId, encounterId = excluded.encounterId, hp = excluded.hp,
      xp = excluded.xp, gold = excluded.gold, weaponUpgrades = excluded.weaponUpgrades, weaponBonus = excluded.weaponBonus,
      ultimateUpgrades = excluded.ultimateUpgrades, runNumber = excluded.runNumber, rage = excluded.rage,
      cooldowns = excluded.cooldowns
  `, dungeon.id, provider, floorId, encounterId, hp, xp, gold, weaponUpgrades, weaponBonus, ultimateUpgrades, runNumber, rage, JSON.stringify(progress.cooldowns));
}

export function purchaseUpgrade(dungeon: Dungeon, provider: string, upgrade: Upgrade, expectedCount: number) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, dungeon, provider);
    if (current[upgrade] !== expectedCount) return current;
    const upgraded = buyUpgrade(current, upgrade);
    if (upgraded !== current) await save(db, dungeon, provider, upgraded);
    return upgraded;
  });
}

export function replayDungeon(dungeon: Dungeon, provider: string) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, dungeon, provider);
    const nextRun = beginNextRun(dungeon, current);
    if (nextRun !== current) await save(db, dungeon, provider, nextRun);
    return nextRun;
  });
}

export function resetDungeon(dungeon: Dungeon, provider: string) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, dungeon, provider);
    const reset = restartFromScratch(dungeon, current);
    await save(db, dungeon, provider, reset);
    return reset;
  });
}

export function attack(dungeon: Dungeon, provider: string, expected: Progress, action: Attack) {
  return withLedgerTransaction(async (db) => {
    const current = await load(db, dungeon, provider);
    const charge = await readAvailableCharge(db, provider);
    if (current.hp === 0 || current.runNumber !== expected.runNumber || current.floorId !== expected.floorId ||
        current.encounterId !== expected.encounterId) {
      return { progress: current, charge, defeated: null, damage: 0, critical: false };
    }
    const move = resolveAttack(current, action, charge);
    if (!move || (move.spend > 0 && !(await spendCharge(db, provider, move.spend)))) {
      return { progress: current, charge, defeated: null, damage: 0, critical: false };
    }
    const result = strike(dungeon, { ...current, rage: move.rage, cooldowns: move.cooldowns ?? current.cooldowns }, move.damage);
    await save(db, dungeon, provider, result.progress);
    return { ...result, charge: charge - move.spend, damage: move.damage, critical: move.critical ?? false };
  });
}
