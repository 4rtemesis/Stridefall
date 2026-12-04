import { creditSteps, getCharge, trackingStart } from './ledger';
import type { Connection, StepProvider } from './provider';
import { creditWindows, localDayStart } from './windows';

export type StepSnapshot = {
  connection: Connection;
  today: number | null;
  newlyCredited: number;
  charge: number;
};

async function count(provider: StepProvider, start: number, end: number) {
  if (end <= start) return 0;
  const steps = await provider.countSteps(start, end);
  if (!Number.isSafeInteger(steps) || steps < 0) throw new Error('Invalid step count');
  return steps;
}

export async function syncSteps(provider: StepProvider, requestAccess: boolean): Promise<StepSnapshot> {
  const connection = await provider.connect(requestAccess);
  if (connection !== 'connected') {
    return { connection, today: null, newlyCredited: 0, charge: await getCharge(provider.id) };
  }

  const now = Date.now();
  const todayStart = localDayStart(now);
  const startedAt = await trackingStart(provider.id, todayStart);
  const today = await count(provider, todayStart, now);
  const observations = [];
  for (const { start, end } of creditWindows(startedAt, now)) {
    const steps = start === todayStart && end === now ? today : await count(provider, start, end);
    observations.push({ start, steps });
  }
  const result = await creditSteps(provider.id, observations);
  return { connection, today, ...result };
}
