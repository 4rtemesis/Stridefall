import { enemyHealthBalance } from './balance.ts';

export type Encounter = {
  id: string;
  name: string;
  kind: 'ordinary' | 'guardian' | 'boss';
  hp: bigint;
  previousHp: bigint;
  version15Hp: bigint;
  version16Hp: bigint;
  xp: number;
  baselineXp: number;
};

export type Dungeon = {
  id: string;
  name: string;
  floors: readonly { id: string; encounters: readonly Encounter[] }[];
};

const regions = [
  ['forest-path', 'Forest Path', ['Rat', 'Beetle', 'Snake', 'Wolf', 'Bear'], 'Giant Rat'],
  ['forgotten-shrine', 'Forgotten Shrine', ['Shrine Shade', 'Fallen Acolyte', 'Cursed Hound'], 'The Oathbreaker'],
  ['abandoned-mines', 'Abandoned Mines', ['Stone Sentinel', 'Kobold', 'Tunnel Vermin'], 'Granite Colossus'],
  ['deepwood', 'The Deepwood', ['Wolf', 'Boar', 'Briar Stalker'], 'Great Dire Bear'],
  ['forgotten-graveyard-5', 'Forgotten Graveyard', ['Skeleton', 'Restless Spirit', 'Ghoul'], 'Skeleton King'],
  ['arcane-sanctum', 'Arcane Sanctum', ['Rune Sentinel', 'Mirror Moth', 'Wayward Mage'], 'Prism Warden'],
  ['hollow-keep', 'Hollow Keep', ['Hellbound Soldier', 'Infernal Guard'], 'The Hollow Knight'],
  ['ember-rift-8', 'Ember Rift', ['Ash Lizard', 'Cinder Bat', 'Magma Giant'], 'Heart of Flame'],
  ['forgotten-graveyard', 'Forgotten Graveyard', ['Skeleton', 'Restless Spirit', 'Ghoul'], 'Gravekeeper'],
  ['fallen-keep', 'Hellfire Keep', ['Hellbound Soldier', 'Infernal Guard'], 'The Hollow Knight'],
  ['saltglass-coast', 'Saltglass Coast', ['Tide Crab', 'Reef Stalker', 'Brine Witch'], 'The Pearl Widow'],
  ['sunken-archive', 'Sunken Archive', ['Drowned Scribe', 'Ink Eel', 'Rune Sentinel'], 'Keeper of Tides'],
  ['thunder-pass', 'Thunder Pass', ['Cliff Ram', 'Storm Hawk', 'Cloud Giant'], 'Thunder King'],
  ['frostbound-halls', 'Frostbound Halls', ['Ice Wraith', 'Frost Hound', 'Glacier Troll'], 'The White Regent'],
  ['ember-rift', 'Ember Rift', ['Ash Lizard', 'Cinder Bat', 'Magma Giant'], 'Heart of Flame'],
  ['obsidian-city', 'Obsidian City', ['Glass Spider', 'Onyx Guard', 'Blacksmith'], 'The Molten Prince'],
  ['whispering-dunes', 'Whispering Dunes', ['Sand Snake', 'Dust Devil', 'Scorpion'], 'The Buried Sun'],
  ['mirage-palace', 'Mirage Palace', ['Mirror Shade', 'Glass Cobra', 'Dune Knight'], 'The False Sultan'],
  ['starfall-crater', 'Starfall Crater', ['Void Mite', 'Star Serpent', 'Moon Golem'], 'The Fallen Star'],
  ['eclipse-citadel', 'Eclipse Citadel', ['Night Guard', 'Shadow Drake', 'Veiled Oracle'], 'Lord of the Eclipse'],
  ['twilight-canopy', 'Twilight Canopy', ['Sporeling', 'Gloom Moth', 'Vine Drake'], 'The Briar Queen'],
  ['crystal-labyrinth', 'Crystal Labyrinth', ['Prism Wasp', 'Shard Hound', 'Opal Giant'], 'The Fractured One'],
  ['clockwork-vault', 'Clockwork Vault', ['Brass Beetle', 'Spring Knight', 'Gear Titan'], 'The Timekeeper'],
  ['floating-isles', 'Floating Isles', ['Sky Ray', 'Wind Rider', 'Storm Drake'], 'The Skybreaker'],
  ['hollow-depths', 'Hollow Depths', ['Blind Hunter', 'Echo Bat', 'Abyss Worm'], 'The Deep Maw'],
  ['ashen-throne', 'Ashen Throne', ['Bone Knight', 'Ash Priest', 'Ember Wyrm'], 'The Last Emperor'],
  ['astral-bridge', 'Astral Bridge', ['Star Moth', 'Void Rider', 'Comet Drake'], 'The Gatekeeper'],
  ['dream-citadel', 'Dream Citadel', ['Lost Dream', 'Illusionist', 'Nightmare'], 'The Dream Eater'],
  ['edge-of-eternity', 'Edge of Eternity', ['Rift Walker', 'Time Wraith', 'Void Hydra'], 'The Endless Watcher'],
  ['crown-of-dawn', 'Crown of Dawn', ['Sun Knight', 'Radiant Phoenix', 'Solar Titan'], 'The First Light'],
] as const;

const oldForestHealth = [[10, 25], [32, 80], [120, 250], [500, 1000]];
const oldLaterFloorMultipliers = [[1, 1.15], [1.27, 1.5], [1.8, 2.25], [3.15, 4]];
const forestGuardianMultipliers = [1.25, 1.5, 2, 10];
const laterGuardianMultipliers = [1.1, 1.2, 1.4, 10];

function startingHp(dungeonIndex: number) {
  return 2000 * 2 ** (dungeonIndex - 1);
}

export function previousEncounterHp(dungeonIndex: number, floorIndex: number, encounterIndex: number, version?: 2 | 3 | 4 | 5 | 6 | 7 | 8) {
  if (version === 7 || version === 8) {
    let firstHp = dungeon1Health.at(-1)![8];
    for (let index = 1; index <= dungeonIndex; index++) {
      firstHp = Math.round(firstHp * (index === 4 ? 1.15 : 1.05));
      if (index < dungeonIndex) firstHp = Math.round(firstHp * scaledTemplate.at(-1)![8]);
    }
    const health = dungeonIndex === 0 ? dungeon1Health : extrapolateHealth(firstHp);
    const floor = health[floorIndex];
    const hp = floor[encounterIndex];
    return version === 8 && encounterIndex === floor.length - 1 ? hp * enemyHealthBalance.eliteMultiplier : hp;
  }
  if ((version === 5 || version === 6) && dungeonIndex === 0) return previousForestHealth[floorIndex][encounterIndex];
  if (version === 6) {
    let firstHp = 2100;
    for (let index = 1; index < dungeonIndex; index++) {
      firstHp = Math.round(Math.round(firstHp * 1.015 ** 89) * 1.05);
    }
    const hp = Math.round(firstHp * 1.015 ** (floorIndex * 9 + Math.min(encounterIndex, 8)));
    return encounterIndex < 9 ? hp : hp * (floorIndex === 9 ? 5 : 2);
  }
  if (version === 4 || version === 5) {
    const endpoints = dungeonIndex === 0 ? healthCurveEndpoints : healthCurveEndpoints.map(range =>
      range.map(hp => Math.round(startingHp(dungeonIndex) * (1 + 7 * (hp - 10) / 1990))),
    );
    return healthFromEndpoints(endpoints)[floorIndex][encounterIndex];
  }
  const wave = Math.min(encounterIndex, 8);
  if (version === 3) {
    const [firstHp, lastHp] = dungeonIndex === 0
      ? oldForestHealth[floorIndex]
      : oldLaterFloorMultipliers[floorIndex].map(factor => startingHp(dungeonIndex) * factor);
    const fraction = wave / 8;
    const hp = Math.round(firstHp + (lastHp - firstHp) * (fraction + fraction ** 2) / 2);
    const multipliers = dungeonIndex === 0 ? forestGuardianMultipliers : laterGuardianMultipliers;
    return encounterIndex < 9 ? hp : Math.round(hp * multipliers[floorIndex]);
  }
  const multiplier = encounterIndex < 9 ? 1 : floorIndex === 3 ? 10 : 2;
  if (version === undefined) return (3 + floorIndex * 12 + wave) * 2 ** dungeonIndex * multiplier;

  // Version 2 interpolated linearly between these floor endpoints.
  const forest = [[10, 50], [65, 190], [230, 480], [550, 1000]];
  const later = [[1, 1.5], [1.6, 2.2], [2.4, 3.1], [3.4, 4]];
  const [firstHp, lastHp] = dungeonIndex === 0
    ? forest[floorIndex]
    : later[floorIndex].map(factor => startingHp(dungeonIndex) * factor);
  return Math.floor(firstHp + (lastHp - firstHp) * wave / 8) * multiplier;
}

const healthCurveEndpoints = [
  [10, 25], [32, 65], [82, 110], [143, 180], [234, 300],
  [390, 450], [585, 650], [845, 950], [1235, 1400], [1820, 2000],
];
type HealthDistribution = readonly (readonly number[])[];

const previousForestHealth = [
    [10, 11, 13, 14, 15, 17, 19, 20, 22, 44],
    [24, 26, 28, 30, 32, 35, 37, 40, 43, 86],
    [46, 49, 52, 55, 59, 63, 67, 71, 75, 150],
    [80, 84, 89, 95, 100, 106, 112, 119, 125, 250],
    [133, 140, 148, 156, 165, 174, 183, 193, 204, 408],
    [215, 227, 239, 252, 265, 279, 294, 310, 326, 652],
    [344, 362, 381, 401, 422, 444, 467, 491, 517, 1034],
    [544, 572, 602, 633, 666, 700, 736, 774, 814, 1628],
    [856, 900, 947, 995, 1046, 1100, 1156, 1215, 1278, 2556],
    [1343, 1412, 1484, 1560, 1639, 1723, 1811, 1903, 2000, 10000],
];

const dungeon1Health = [
  [10, 11, 12, 13, 14, 15, 16, 17, 18, 90],
  [21, 22, 23, 24, 25, 26, 27, 28, 29, 145],
  [33, 35, 36, 38, 39, 41, 42, 44, 45, 225],
  [52, 54, 57, 59, 61, 63, 66, 68, 70, 350],
  [81, 85, 88, 92, 96, 99, 103, 106, 110, 550],
  [127, 133, 139, 145, 151, 157, 163, 169, 175, 875],
  [201, 210, 218, 227, 236, 244, 253, 261, 270, 1350],
  [311, 325, 338, 352, 366, 379, 393, 406, 420, 2100],
  [483, 504, 525, 546, 567, 587, 608, 629, 650, 3250],
  [748, 780, 811, 843, 874, 906, 937, 969, 1000, 10000],
];

const healthOverrides: Partial<Record<string, HealthDistribution>> = {
  'forest-path': dungeon1Health,
};

function healthFromEndpoints(endpoints: HealthDistribution): HealthDistribution {
  return endpoints.map(([firstHp, lastHp], floorIndex) => {
    const regular = Array.from({ length: 9 }, (_, waveIndex) => {
      const wave = waveIndex / 8;
      const growth = (wave + wave ** 2) / 2;
      return Math.round(firstHp + (lastHp - firstHp) * growth);
    });
    const nextFloor = endpoints[floorIndex + 1];
    const guardian = nextFloor ? Math.round(lastHp + (nextFloor[0] - lastHp) * 0.75) : lastHp * 5;
    return [...regular, guardian];
  });
}

// Keep the template's spacing within each floor while tuning its growth separately.
const scaledTemplate = dungeon1Health.map((floor, floorIndex) => {
  const first = floor[0];
  const last = floor[8];
  const floorStart = (enemyHealthBalance.regularFloorGrowth * enemyHealthBalance.floorTransition) ** floorIndex;
  return floor.slice(0, 9).map(hp =>
    floorStart * (1 + (hp - first) / (last - first) * (enemyHealthBalance.regularFloorGrowth - 1)),
  );
});

function extrapolateHealth(firstHp: number): HealthDistribution {
  return scaledTemplate.map((floor, floorIndex) => {
    const regular = floor.map(multiplier => Math.round(firstHp * multiplier));
    const multiplier = floorIndex === scaledTemplate.length - 1 ? enemyHealthBalance.bossMultiplier : enemyHealthBalance.guardianMultiplier;
    return [...regular, regular[8] * multiplier];
  });
}

function campaignHealth(firstHp: bigint) {
  // Retain the authored campaign's original rounding. For much larger campaigns
  // use the exact percentage ratios so health never passes through a double.
  if (firstHp <= 1_000_000_000_000_000n) return extrapolateHealth(Number(firstHp)).map(floor => floor.map(BigInt));

  const percent = 100n;
  const floorGrowth = BigInt(Math.round(100 * enemyHealthBalance.regularFloorGrowth));
  const transition = BigInt(Math.round(100 * enemyHealthBalance.floorTransition));
  return dungeon1Health.map((floor, index) => {
    const power = BigInt(index);
    const span = BigInt(floor[8] - floor[0]);
    const denominator = (percent * percent) ** power * span * percent;
    const floorHp = firstHp * (floorGrowth * transition) ** power;
    const regular = floor.slice(0, 9).map(hp => {
      const weight = span * percent + BigInt(hp - floor[0]) * (floorGrowth - percent);
      return (floorHp * weight + denominator / 2n) / denominator;
    });
    const elite = BigInt(index === dungeon1Health.length - 1 ? enemyHealthBalance.bossMultiplier : enemyHealthBalance.guardianMultiplier);
    return [...regular, regular[8] * elite];
  });
}

const legacyFloorXp = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4];
const normalXp = [2, 3, 4, 5, 6, 8, 10, 13, 17, 23];
const eliteXp = [10, 14, 18, 23, 29, 36, 45, 55, 70, 100];

export function legacyEncounterXp(dungeon: number, floor: number, kind: Encounter['kind']) {
  const xp = legacyFloorXp[floor] + Math.floor(dungeon * 1.6) + Number(floor >= 10 - dungeon * 16 % 10);
  const base = xp * (dungeon === 0 ? 1 : 2);
  return kind === 'boss' ? Math.round(base * 6 * 1.1) : kind === 'guardian' ? base * 6 : base;
}

export function difficultyFactor(index: number, kind: Encounter['kind']) {
  if (index < 2) return index === 1 && kind === 'boss' ? 2n : 1n;
  const depth = BigInt(index - 1);
  const elite = kind === 'boss' ? 4n : kind === 'guardian' ? 2n : 1n;
  const lateWall = kind === 'ordinary' ? 1n : BigInt(1 + Math.max(0, index - 5));
  return (1n + depth * elite) * lateWall;
}

function healthPercent(dungeon: number, floor: number, kind: Encounter['kind']) {
  if (dungeon === 0) {
    if (kind === 'boss') return 25;
    return floor === 0 && kind === 'ordinary' ? 100 : 35;
  }
  if (dungeon === 1) {
    if (floor < 3) return 100;
    if (floor < 6) return 220;
    return kind === 'boss' ? 550 : 500;
  }
  return 1000 * 2 ** Math.min(6, dungeon - 2);
}

// Spread the old late-game Essence budget across sixteen dungeons. Keep integer HP
// even when the campaign continues beyond the named regions.
function version16Health(index: number, floor: number, wave: number) {
  const depth = BigInt(index - 4);
  const base = 120_000_000n * 356n ** depth / 100n ** depth;
  const elite = wave === 9 ? floor === 9 ? 200n : 36n : 1n;
  return base * 111n ** BigInt(floor) * BigInt(100 + Math.min(8, wave)) * elite / 100n ** BigInt(floor + 1);
}

export function historicalXp(index:number, floor:number, wave:number) {
  const guardian=wave===9;
  const xp=guardian?eliteXp[floor]:normalXp[floor]+(floor>0?Math.floor(wave*normalXp[floor]/30):0);
  const scale=1.55**index;
  const raw=xp*scale+50*(scale-1)*(guardian?2:1);
  return raw>=100?Math.round(raw/5)*5:Math.round(raw);
}

// Zero-based indices. Each value is the exact HP on the first floor, before floor and dungeon scaling.
const waveHealth = [10n, 11n, 12n, 13n, 15n, 18n, 23n, 31n, 44n, 200n];
export function version21Health(dungeon: number, floor: number, wave: number) {
  const base = floor === 9 && wave === 9 ? 400n : waveHealth[wave];
  return base << BigInt(10 * dungeon + floor);
}

export const encounterHealth = version21Health;

// Migration denominator for saves using the softened curve.
export function version23Health(dungeon: number, floor: number, wave: number) {
  const base = floor === 9 && wave === 9 ? 400n : waveHealth[wave];
  const denominator = 5n ** BigInt(floor);
  return (base * 357n ** BigInt(dungeon) * 9n ** BigInt(floor) + denominator / 2n) / denominator;
}

export function buildCampaign(definitions: readonly (readonly [string, string, readonly string[], string])[]): Dungeon[] {
  // Historical tables supply migration denominators only.
  let previousRegularHp: bigint | undefined;
  return definitions.map(([id, name, enemies, boss], dungeonIndex) => {
    const firstHp = previousRegularHp === undefined ? 10n : previousRegularHp * BigInt(enemyHealthBalance.dungeonTransition);
    const override = healthOverrides[id];
    const health = override ? override.map(floor => floor.map(BigInt)) : campaignHealth(firstHp);
    const lastFloor = health.at(-1)!;
    previousRegularHp = lastFloor[lastFloor.length - 2];
    const depth = dungeonIndex <= 3 ? dungeonIndex : 3 + (dungeonIndex - 3) * 0.4;
    const xpScale = depth < 10 ? 1.55 ** depth : 1.55 ** 9 * (1 + 0.55 * (depth - 9));
    // Start later dungeons near the previous dungeon's late-floor normal rewards.
    const xpOffset = 50 * (xpScale - 1);
    const dungeon = {
      id,
      name,
      floors: Array.from({length: 10}, (_, floorIndex) => {
        const finalFloor = floorIndex === 9;
        const encounters = waveHealth.map((_, waveIndex): Encounter => {
          const hp = health[floorIndex][waveIndex];
          const guardian = waveIndex === 9;
          const finalBoss = guardian && finalFloor;
          const baseXp = guardian ? eliteXp[floorIndex]
            : normalXp[floorIndex] + (floorIndex > 0 ? Math.floor(waveIndex * normalXp[floorIndex] / 30) : 0);
          const scaledXp = baseXp * xpScale + xpOffset * (guardian ? 2 : 1);
          const rounding = scaledXp >= 100 ? 5 : 1;
          const xpReward = Math.round(scaledXp / rounding) * rounding;
          const kind = finalBoss ? 'boss' : guardian ? 'guardian' : 'ordinary';
          const previousHp = difficultyFactor(dungeonIndex, kind) * hp * BigInt(guardian ? enemyHealthBalance.eliteMultiplier * (finalBoss ? enemyHealthBalance.bossHpAdjustment : enemyHealthBalance.guardianHpAdjustment) : 1);
          const scale = healthPercent(dungeonIndex, floorIndex, kind);
          const version15Hp = (previousHp * BigInt(scale) + 50n) / 100n;
          const version16Hp = dungeonIndex < 4 ? version15Hp : version16Health(dungeonIndex, floorIndex, waveIndex);
          return {
            id: String(waveIndex + 1),
            name: guardian
              ? finalFloor ? boss : `Alpha ${enemies[(floorIndex * 2) % enemies.length]}`
              : enemies[(floorIndex * 2 + waveIndex) % enemies.length],
            kind, previousHp, version15Hp, version16Hp, hp: encounterHealth(dungeonIndex, floorIndex, waveIndex),
            xp: xpReward,
            baselineXp: xpReward,
          };
        });
        const elite = encounters.at(-1)!;
        const normals = encounters.slice(0, -1);
        const reducible = normals.reduce((total, enemy) => total + enemy.xp - 1, 0);
        const transfer = Math.min(reducible, elite.xp);
        if (transfer) {
          const remaining = reducible - transfer;
          const shares = normals.map((enemy, index) => {
            const portion = (enemy.xp - 1) * remaining;
            enemy.xp = 1 + Math.floor(portion / reducible);
            return { enemy, index, remainder: portion % reducible };
          });
          const left = remaining - normals.reduce((sum, enemy) => sum + enemy.xp - 1, 0);
          shares.sort((a, b) => b.remainder - a.remainder || b.index - a.index);
          for (const { enemy } of shares.slice(0, left)) enemy.xp++;
          elite.xp += transfer;
        }
        if (dungeonIndex === 0 && floorIndex === 0) {
          // The eighth kill reaches 11 XP. Keep the original floor budget.
          for (const enemy of normals.slice(5)) { enemy.xp++; elite.xp--; }
        }
        return { id: String(floorIndex + 1), encounters };
      }),
    };
    return dungeon;
  });
}

export const dungeons: readonly Dungeon[] = buildCampaign(regions);

let extended: readonly Dungeon[] = dungeons;
export function campaignDungeon(index: number): Dungeon {
  if (index >= extended.length) {
    const definitions = Array.from({ length: index + 10 }, (_, stage) => {
      const region = regions[stage % regions.length];
      return stage < regions.length ? region : [region[0] + '-' + (stage + 1), region[1] + ' ' + (stage + 1), region[2], region[3]] as const;
    });
    extended = buildCampaign(definitions);
  }
  return extended[index];
}
