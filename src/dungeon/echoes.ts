import { exactEchoes, prestigeBalance } from './balance.ts';
import { dungeons } from './definition.ts';

export const referenceEssence = dungeons.slice(0, 2)
  .flatMap(d => d.floors)
  .flatMap(f => f.encounters)
  .reduce((n, e) => n + e.hp, 0n);

export function echoesFor(earned: bigint) {
  if (earned <= 0n) return 0;
  // Only accept an estimate after checking both bounds exactly.
  const n = earned * BigInt(prestigeBalance.referenceReward) ** 5n / referenceEssence;
  if (!n) return 0;
  const estimate = Number(n) ** (1 / 5);
  if (estimate < Number.MAX_SAFE_INTEGER) {
    const root = BigInt(Math.floor(estimate));
    if (root ** 5n <= n && (root + 1n) ** 5n > n) return Number(root);
  }
  // Integer Newton iteration from an upper bound.
  let root = 1n << BigInt(Math.ceil(n.toString(2).length / 5));
  for (;;) {
    const next = (4n * root + n / root ** 4n) / 5n;
    if (next >= root) return exactEchoes(root);
    root = next;
  }
}

export function runEarnings(progress: { prestigeUnlocked: boolean }, runEssence: bigint) {
  const pendingPrestige = echoesFor(runEssence);
  return { runEssence, pendingPrestige, prestigeUnlocked: progress.prestigeUnlocked || pendingPrestige >= prestigeBalance.rebirthUnlock };
}
