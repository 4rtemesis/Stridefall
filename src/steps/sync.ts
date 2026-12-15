import { creditSteps, existingRuneWindow, runeWallet, getCharge, getTrackingWindow } from './ledger';
import type { Connection, StepProvider } from './provider';
import { creditWindows, localDayStart } from './windows';

export type StepSnapshot = {
  connection: Connection;
  today: number | null;
  newlyCredited: number;
  charge: number;
  runeChargeUnits?: number;
  awaySteps?: number;
};

async function count(provider: StepProvider, start: number, end: number) {
  if (end <= start) return 0;
  const steps = await provider.countSteps(start, end);
  if (!Number.isSafeInteger(steps) || steps < 0) throw new Error('Invalid step count');
  return steps;
}

export async function syncSteps(provider: StepProvider, requestAccess: boolean, away?: { from: number; to: number }): Promise<StepSnapshot> {
  const connection = await provider.connect(requestAccess);
  if (connection !== 'connected') {
    return { connection, today: null, newlyCredited: 0, charge: await getCharge(provider.id) };
  }

  const now = Date.now();
  const todayStart = localDayStart(now);
  const { startedAt, syncedThrough } = await getTrackingWindow(provider.id, todayStart);
  const today = await count(provider, todayStart, now);
  const observations = [];
  for (const { start, end } of creditWindows(startedAt, now, syncedThrough)) {
    const steps = start === todayStart && end === now ? today : await count(provider, start, end);
    observations.push({ start, steps });
  }
  const result = await creditSteps(provider.id, startedAt, now, observations);
  const awaySteps = away ? await count(provider, Math.max(startedAt, away.from), Math.min(now, away.to)).catch(() => undefined) : undefined;
  const window = await existingRuneWindow(provider.id);
  let runeChargeUnits: number | undefined;
  if (window) {
    const runeObservations = [];
    for (const { start, end } of creditWindows(window.startedAt, now, window.syncedThrough)) {
      const cached = observations.find(o => o.start === start);
      runeObservations.push(cached ?? { start, steps: await count(provider, start, end) });
    }
    runeChargeUnits = (await creditSteps(runeWallet(provider.id), window.startedAt, now, runeObservations)).charge;
  }
  return { connection, today, ...result, runeChargeUnits, ...(awaySteps !== undefined ? { awaySteps } : {}) };

}
