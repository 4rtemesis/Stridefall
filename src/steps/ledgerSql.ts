export const createLedger = `
  CREATE TABLE IF NOT EXISTS step_tracking (
    provider TEXT PRIMARY KEY NOT NULL,
    started_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS credited_steps (
    provider TEXT NOT NULL,
    window_start INTEGER NOT NULL,
    high_water INTEGER NOT NULL CHECK (high_water >= 0),
    PRIMARY KEY (provider, window_start)
  );
  CREATE TABLE IF NOT EXISTS spent_charge (
    provider TEXT PRIMARY KEY NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0)
  );
`;

export const upsertCredit = `
  INSERT INTO credited_steps (provider, window_start, high_water) VALUES (?, ?, ?)
  ON CONFLICT (provider, window_start) DO UPDATE SET
    high_water = MAX(credited_steps.high_water, excluded.high_water)
`;

export const readCharge = `
  WITH wallet(provider) AS (VALUES (?))
  SELECT
    COALESCE((SELECT SUM(high_water) FROM credited_steps JOIN wallet USING (provider)), 0) -
    COALESCE((SELECT total FROM spent_charge JOIN wallet USING (provider)), 0) AS charge
`;

export const recordSpending = `
  INSERT INTO spent_charge (provider, total) VALUES (?, ?)
  ON CONFLICT (provider) DO UPDATE SET total = spent_charge.total + excluded.total
`;
