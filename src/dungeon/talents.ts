import { enchantingLevel } from './equipment.ts';
import { accessLevel } from './balance.ts';
import type { Progress } from './progression.ts';
export const talents = {
  impact: ['Impact', 3, '+20% ultimate damage per point.'],
  overflow: [
    'Aftershock',
    1,
    'Carry excess ultimate damage to one more enemy in this dungeon. Requires Impact 3.',
  ],
  fortune: ['Prospector', 3, '+10% relative gear drop chance from ordinary enemies per point.'],
  beacon: ['Beacon', 2, 'Reduce wisp wait times by 5% per point.'],
  rhythm: [
    'Rhythm',
    2,
    '+10% time-based Stride Shard income per point from now on. Requires Beacon 2 and enchanting.',
  ],
} as const;
export type Talent = keyof typeof talents;
export type Talents = Partial<Record<Talent, number>>;
export const talentPoints = (p: Progress) =>
  accessLevel(p.gear) - Object.values(p.talents ?? {}).reduce((a, b) => a + b, 0);
export function canLearn(p: Progress, id: Talent) {
  if (!talents[id] || talentPoints(p) <= 0 || (p.talents?.[id] ?? 0) >= talents[id][1]) return false;
  if (id === 'overflow') return p.talents?.impact === 3;
  if (id === 'rhythm') return p.talents?.beacon === 2 && accessLevel(p.gear) >= enchantingLevel;
  return true;
}
