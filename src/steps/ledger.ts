import { msPerRuneUnit } from '../dungeon/runes';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { advanceSyncCursor, clearRunSteps, createLedger, readCharge, readLifetimeSteps, readTracking, recordSpending, setTrackingStart, upsertCredit } from './ledgerSql';

let database: Promise<SQLiteDatabase> | undefined;
let writes: Promise<unknown> = Promise.resolve();

function openLedger() {
  database ??= (async () => {
    const db = await openDatabaseAsync('stridefall-steps.db');
    try {
      await db.execAsync(createLedger);
      return db;
    } catch (error) {
      await db.closeAsync();
      throw error;
    }
  })().catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

export function withLedgerTransaction<T>(work: (transaction: SQLiteDatabase) => Promise<T>) {
  const operation = writes.then(async () => {
    const db = await openLedger();
    let result!: T;
    await db.withExclusiveTransactionAsync(async (transaction) => {
      result = await work(transaction);
    });
    return result;
  });
  writes = operation.catch(() => undefined);
  return operation;
}

export const runeWallet = (provider: string) => provider + '/rune-attempts';
// Walking windows have nonnegative timestamps. Reserve one entry in the rune
// wallet for its elapsed-time high-water mark so repeated reads cannot mint charges.
export async function settleRuneCharge(db: SQLiteDatabase, provider: string, now: number) {
  const wallet = runeWallet(provider);
  const tracking = await db.getFirstAsync<{ startedAt: number }>(readTracking, wallet);
  if (!tracking) return 0;
  const units = Math.floor(Math.max(0, now - tracking.startedAt) / msPerRuneUnit);
  if (units) await db.runAsync(upsertCredit, wallet, -1, units);
  return readAvailableCharge(db, wallet);
}

// Settle the retired Rhythm credits once, in the transaction that upgrades the save.
export async function settleLegacyRhythm(db: SQLiteDatabase, provider:string, starts:number[], now:number) {
  const wallet=runeWallet(provider);
  if (!await db.getFirstAsync(readTracking,wallet)) return;
  for (const [i,start] of starts.entries()) {
    const units=Math.floor(Math.max(0,now-start)/(10*msPerRuneUnit));
    if (units>0) await db.runAsync(upsertCredit,wallet,-3-i,units);
  }
}
export function getRuneCharge(provider: string) {
  return withLedgerTransaction(db => settleRuneCharge(db, provider, Date.now()));
}

export async function existingRuneWindow(provider: string) {
  const db = await openLedger();
  return db.getFirstAsync<{ startedAt: number; syncedThrough: number }>(readTracking, runeWallet(provider));
}

export function getTrackingWindow(provider: string, initialStart: number) {
  return withLedgerTransaction(async (db) => {
    await db.runAsync(
      'INSERT OR IGNORE INTO step_tracking (provider, started_at) VALUES (?, ?)',
      provider,
      initialStart,
    );
    const start = await db.getFirstAsync<{ startedAt: number; syncedThrough: number }>(readTracking, provider);
    if (!start) throw new Error('Tracking start was not saved');
    return start;
  });
}

export async function readAvailableCharge(db: SQLiteDatabase, provider: string) {
  const total = await db.getFirstAsync<{ charge: number }>(readCharge, provider);
  if (!total) throw new Error('Charge total is unavailable');
  return total.charge;
}

export async function getCharge(provider: string) {
  return readAvailableCharge(await openLedger(), provider);
}

export async function getLifetimeSteps(provider: string) {
  const db = await openLedger();
  return (await db.getFirstAsync<{ total: number }>(readLifetimeSteps, provider))?.total ?? 0;
}

export async function spendCharge(transaction: SQLiteDatabase, provider: string, amount: number) {
  const available = await readAvailableCharge(transaction, provider);
  if (available < amount) return false;
  await transaction.runAsync(recordSpending, provider, amount);
  return true;
}

export async function resetRunSteps(db: SQLiteDatabase, provider: string, cutoff: number) {
  await db.runAsync(setTrackingStart, provider, cutoff);
  for (const statement of clearRunSteps) await db.runAsync(statement, provider);
}

export function creditSteps(provider: string, startedAt: number, syncedThrough: number, observations: { start: number; steps: number }[]) {
  return withLedgerTransaction(async (transaction) => {
    const previousCharge = await readAvailableCharge(transaction, provider);
    const tracking = await transaction.getFirstAsync<{ startedAt: number }>(readTracking, provider);
    // A prestige may have occurred while the provider was collecting these observations.
    if (tracking?.startedAt !== startedAt) return { charge: previousCharge, newlyCredited: 0 };
    for (const { start, steps } of observations) {
      await transaction.runAsync(upsertCredit, provider, start, steps);
    }
    await transaction.runAsync(advanceSyncCursor, provider, syncedThrough);
    const charge = await readAvailableCharge(transaction, provider);
    return { charge, newlyCredited: charge - previousCharge };
  });
}
