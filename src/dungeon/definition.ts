export type Encounter = {
  id: string;
  name: string;
  kind: 'ordinary' | 'guardian' | 'boss';
  hp: number;
  xp: number;
  gold: number;
};

export type Dungeon = {
  id: string;
  name: string;
  floors: readonly { id: string; encounters: readonly [Encounter, ...Encounter[]] }[];
};

type OrdinaryEnemy = [id: string, name: string, hp: number, gold: number];

function floor(
  id: string,
  xp: number,
  enemies: OrdinaryEnemy[],
  guardian: Omit<Encounter, 'kind'>,
  kind: 'guardian' | 'boss' = 'guardian',
): Dungeon['floors'][number] {
  const encounters: [Encounter, ...Encounter[]] = [{ ...guardian, kind }];
  encounters.unshift(...enemies.map(([id, name, hp, gold]): Encounter => ({ id, name, hp, xp, gold, kind: 'ordinary' })));
  return { id, encounters };
}

export const hollowStair: Dungeon = {
  id: 'hollow-stair',
  name: 'The Hollow Stair',
  floors: [
    floor('threshold', 10, [
      ['crawler', 'Ash Crawler', 12, 4],
      ['moth', 'Lantern Moth', 16, 5],
      ['drifter', 'Dust Drifter', 21, 6],
      ['sentry', 'Slate Sentry', 27, 7],
      ['husk', 'Hollow Husk', 34, 8],
    ], { id: 'keeper', name: 'The Gatekeeper', hp: 60, xp: 25, gold: 18 }),
    floor('roots', 15, [
      ['thornling', 'Thornling', 70, 10],
      ['mire', 'Mire Wisp', 88, 12],
      ['stalker', 'Root Stalker', 110, 14],
      ['spindle', 'Spindle Weaver', 136, 16],
      ['bark', 'Bark Sentinel', 165, 18],
    ], { id: 'warden', name: 'The Root Warden', hp: 240, xp: 40, gold: 35 }),
    floor('vault', 20, [
      ['shard', 'Shard Wisp', 235, 20],
      ['watcher', 'Quartz Watcher', 280, 23],
      ['echo', 'Iron Echo', 335, 26],
      ['golem', 'Basalt Golem', 390, 29],
      ['knight', 'Vault Knight', 465, 32],
    ], { id: 'custodian', name: 'The Vault Custodian', hp: 650, xp: 60, gold: 65 }),
    floor('deep', 25, [
      ['veil', 'Veil Stalker', 650, 36],
      ['phantom', 'Cinder Phantom', 770, 42],
      ['mimic', 'Obsidian Mimic', 910, 48],
      ['shade', 'Crown Shade', 1070, 54],
      ['champion', 'Stair Champion', 1250, 60],
    ], { id: 'regent', name: 'The Hollow Regent', hp: 2200, xp: 100, gold: 150 }, 'boss'),
  ],
};
