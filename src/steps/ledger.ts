import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { createLedger, readCharge, recordSpending, upsertCredit } from './ledgerSql';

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

export function trackingStart(provider: string, initialStart: number) {
  return withLedgerTransaction(async (db) => {
    await db.runAsync(
      'INSERT OR IGNORE INTO step_tracking (provider, started_at) VALUES (?, ?)',
      provider,
      initialStart,
    );
    const start = await db.getFirstAsync<{ started_at: number }>(
      'SELECT started_at FROM step_tracking WHERE provider = ?',
      provider,
    );
    if (!start) throw new Error('Tracking start was not saved');
    return start.started_at;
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

export async function spendCharge(transaction: SQLiteDatabase, provider: string, amount: number) {
  const available = await readAvailableCharge(transaction, provider);
  if (available < amount) return false;
  await transaction.runAsync(recordSpending, provider, amount);
  return true;
}

export function creditSteps(provider: string, observations: { start: number; steps: number }[]) {
  return withLedgerTransaction(async (transaction) => {
    const previousCharge = await readAvailableCharge(transaction, provider);
    for (const { start, steps } of observations) {
      await transaction.runAsync(upsertCredit, provider, start, steps);
    }
    const charge = await readAvailableCharge(transaction, provider);
    return { charge, newlyCredited: charge - previousCharge };
  });
}
