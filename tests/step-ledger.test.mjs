import assert from 'node:assert/strict';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createLedger, readCharge, recordSpending, upsertCredit } from '../src/steps/ledgerSql.ts';
import { createMockStepProvider } from '../src/steps/mock.ts';
import { creditWindows } from '../src/steps/windows.ts';

test('credit survives a restart and day rollover without re-crediting repeated or reduced totals', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'stridefall-ledger-'));
  const filename = join(directory, 'steps.db');
  let db;
  t.after(() => {
    db?.close();
    unlinkSync(filename);
    rmdirSync(directory);
  });
  db = new DatabaseSync(filename);
  db.exec(createLedger);
  db.prepare(upsertCredit).run('health-connect', 10, 320);
  db.close();
  db = undefined;

  db = new DatabaseSync(filename);
  const write = db.prepare(upsertCredit);
  const total = db.prepare(readCharge);
  for (const observed of [320, 240, 300, 320]) {
    write.run('health-connect', 10, observed);
    assert.equal(total.get('health-connect').charge, 320);
  }
  write.run('health-connect', 10, 340);
  write.run('health-connect', 20, 100);
  write.run('mock', 20, 900);
  assert.equal(total.get('health-connect').charge, 440);
  assert.equal(total.get('mock').charge, 900);
});

test('credit windows are contiguous and preserve the initial partial day', () => {
  const start = Date.parse('2026-10-24T22:00:00Z');
  const midnight = Date.parse('2026-10-25T00:00:00Z');
  const now = Date.parse('2026-10-25T12:00:00Z');
  assert.deepEqual(creditWindows(start, now), [
    { start, end: midnight },
    { start: midnight, end: now },
  ]);
  assert.deepEqual(creditWindows(start, start - 1), []);
});

test('mock counts each entry in exactly one adjacent window', async () => {
  const { provider, addSteps } = createMockStepProvider();
  addSteps(120, 10);
  addSteps(60, 20);
  assert.equal(await provider.countSteps(10, 20), 120);
  assert.equal(await provider.countSteps(20, 30), 60);
});

test('ultimate spending leaves credited step totals intact', () => {
  using db = new DatabaseSync(':memory:');
  db.exec(createLedger);
  const credit = db.prepare(upsertCredit);
  const spend = db.prepare(recordSpending);
  const balance = db.prepare(readCharge);
  credit.run('health-connect', 10, 1200);
  spend.run('health-connect', 1000);
  credit.run('health-connect', 10, 1200);
  assert.equal(balance.get('health-connect').charge, 200);
  credit.run('health-connect', 10, 1250);
  assert.equal(balance.get('health-connect').charge, 250);
  assert.equal(balance.get('mock').charge, 0);
});
