import { roundRatio } from './balance.ts';

export type DamageSample = { time: number; damage: bigint };
export const dpsWindowSeconds = 10;

export function readDps(samples: DamageSample[], now: number) {
  const cutoff = now - dpsWindowSeconds * 1000;
  const recent = samples.filter(sample => sample.time > cutoff);
  const damage = recent.reduce((sum, sample) => sum + sample.damage, 0n);
  const dps = roundRatio(damage, BigInt(dpsWindowSeconds));
  return { recent, dps: dps <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(dps) : dps };
}
