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
  CREATE TABLE IF NOT EXISTS lifetime_step_archive (
    provider TEXT PRIMARY KEY NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0)
  );
  CREATE TABLE IF NOT EXISTS spent_charge (
    provider TEXT PRIMARY KEY NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0)
  );
  CREATE TABLE IF NOT EXISTS step_sync_cursor (
    provider TEXT PRIMARY KEY NOT NULL,
    synced_through INTEGER NOT NULL
  );
`;

export const readTracking = `
  SELECT started_at AS startedAt, COALESCE(synced_through, started_at) AS syncedThrough
  FROM step_tracking LEFT JOIN step_sync_cursor USING (provider) WHERE provider = ?
`;

export const setTrackingStart = `
  INSERT INTO step_tracking (provider, started_at) VALUES (?, ?)
  ON CONFLICT (provider) DO UPDATE SET started_at = excluded.started_at
`;

export const advanceSyncCursor = `
  INSERT INTO step_sync_cursor (provider, synced_through) VALUES (?, ?)
  ON CONFLICT (provider) DO UPDATE SET synced_through = MAX(step_sync_cursor.synced_through, excluded.synced_through)
`;

export const clearRunSteps = [
  `INSERT INTO lifetime_step_archive (provider, total)
    SELECT provider, SUM(high_water) FROM credited_steps WHERE provider = ? GROUP BY provider
    ON CONFLICT (provider) DO UPDATE SET total = lifetime_step_archive.total + excluded.total`,
  'DELETE FROM credited_steps WHERE provider = ?',
  'DELETE FROM spent_charge WHERE provider = ?',
  'DELETE FROM step_sync_cursor WHERE provider = ?',
];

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

export const readLifetimeSteps = `
  WITH wallet(provider) AS (VALUES (?))
  SELECT COALESCE((SELECT SUM(high_water) FROM credited_steps JOIN wallet USING (provider)), 0) +
    COALESCE((SELECT total FROM lifetime_step_archive JOIN wallet USING (provider)), 0) AS total
`;

export const recordSpending = `
  INSERT INTO spent_charge (provider, total) VALUES (?, ?)
  ON CONFLICT (provider) DO UPDATE SET total = spent_charge.total + excluded.total
`;
