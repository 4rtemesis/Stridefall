import { enchantingLevel, scrapIncome } from './equipment.ts';
import { runEarnings } from './echoes.ts';
import { accessLevel, scrapReward } from './balance.ts';
import type { FamiliarId } from './familiars.ts';
import type { Progress } from './progression.ts';
import { colors, type Color } from './runes.ts';

export const expeditionLevel = 3;
export const expeditionsUnlocked = (gear?: Progress['gear']) => !!gear?.retainedExpeditions || accessLevel(gear)>=expeditionLevel;
const rewardAvailable = (p:Progress,kind:Reward['kind']) =>
  (kind !== 'dust' && kind !== 'shards') || accessLevel(p.gear)>=enchantingLevel;
export const traits = ['Strength', 'Agility', 'Intellect', 'Stealth', 'Presence'] as const;
export type Trait = (typeof traits)[number];
type Attributes = Partial<Record<Trait, number>>;
export const natural: Record<FamiliarId, [number, number, number, number, number]> = {
  rat: [2, 9, 3, 10, 1],
  wisp: [1, 7, 9, 6, 2],
  golem: [10, 2, 5, 1, 7],
  treant: [8, 1, 6, 2, 8],
  skeleton: [7, 5, 4, 6, 3],
  fae: [5, 6, 8, 2, 4],
  demon: [5, 4, 4, 3, 9],
  dragon: [8, 4, 5, 1, 7],
};
export const expeditionRules = {
  pointRanks: 10,
  cap: 10,
  damagePercent: 5,
  failureShare: 0.25,
  xpBase: 120,
  xpLinear: 60,
  xpQuadratic: 24,
  teamLimit: 3,
  slots: 5,
  refillMinutes: 15,
  deadlines: [60, 90, 120, 180],
  durations: [10, 30, 60, 120, 240, 480, 720, 1440],
  multipliers: [1, 2.5, 4.5, 8, 15, 28, 40, 75],
  difficulty: ['Easy', 'Standard', 'Hard'],
  requirements: [5, 9, 15],
  baseXP: 48,
  hardDungeon: 12,
  hardRank: 5,
  buffDifficulty: 0.2,
  buffScaleMinutes: 1440,
  shardMinMinutes: 480,
  extraXP: 0.5,
  dustScale: 2,
  essencePercent: 1,
  aetherScale: 0.25,
  scrapScale: 3,
};
const rules = expeditionRules;
export const minute = 60000;
export const buffs = {
  enlightenment: ['Enlightenment', 5, 5, 'all attributes'],
  wisdom: ['Wisdom', 50, 10, 'character XP'],
  prosperity: ['Prosperity', 50, 10, 'Essence gain'],
  fury: ['Fury', 100, 5, 'manual tap damage'],
  companionship: ['Companionship', 50, 10, 'familiar damage'],
  empowerment: ['Empowerment', 50, 5, 'ability damage'],
  wanderer: ['Wanderer’s Strength', 50, 5, 'ultimate damage'],
} as const;
export type Buff = keyof typeof buffs;
export type BuffTimers = Partial<Record<Buff, number>>;
export function buffValue(p: Progress, key: Buff, now: number) {
  return (p.expeditionBuffs?.[key] ?? 0) > now ? buffs[key][1] : 0;
}
export const buffDescription = (key: Buff) =>
  '+' + buffs[key][1] + (key === 'enlightenment' ? ' ' : '% ') + buffs[key][3];
export type Training = { rank: number; xp: number; points: Attributes };
export type Roster = Partial<Record<FamiliarId, Training>>;
export const xpNeeded = (rank: number) =>
  rules.xpBase + rules.xpLinear * rank + rules.xpQuadratic * rank * rank;
export const unspent = (t?: Training) =>
  t ? Math.min(t.rank, rules.pointRanks) - Object.values(t.points).reduce((a, b) => a + b, 0) : 0;
export function teamStats(roster: Roster, team: FamiliarId[]) {
  return Object.fromEntries(
    traits.map((key, i) => [
      key,
      team.reduce((n, id) => n + natural[id][i] + (roster[id]?.points[key] ?? 0), 0),
    ]),
  ) as Record<Trait, number>;
}
export type Reward =
  | { kind: 'scraps' | 'aether' | 'shards' | 'essence' | 'xp'; amount: number }
  | { kind: 'dust'; color: Color; amount: number }
  | { kind: 'buff'; buff: Buff; amount: number };
const templates: [string, string, Trait[], Reward['kind']][] = [
  [
    'Stranded caravan',
    'Lift a fallen wagon and lead the merchant to safety.',
    ['Strength', 'Agility'],
    'essence',
  ],
  ['Smuggler’s cove', 'Slip past the watch and race the rising tide.', ['Stealth', 'Agility'], 'scraps'],
  ['Forgotten script', 'Translate the runes on a sealed vault.', ['Intellect'], 'dust'],
  [
    'A fragile truce',
    'Decode a disputed treaty and persuade both chiefs.',
    ['Presence', 'Intellect'],
    'aether',
  ],
  ['Tracks in the snow', 'Outrun and subdue a mountain predator.', ['Agility', 'Strength'], 'xp'],
  ['Sunken ruins', 'Solve the mosaic without waking its guardians.', ['Intellect', 'Stealth'], 'dust'],
  ['The old battlefield', 'Drag useful metal from the wreckage.', ['Strength'], 'scraps'],
  ['Road beyond the map', 'Scout the pass and mark a hidden trail.', ['Agility', 'Stealth'], 'shards'],
  ['Shrine of echoes', 'Guide the pilgrims through an ancient rite.', ['Presence'], 'buff'],
  ['Moonlit vigil', 'Observe the sleeping oracle unseen.', ['Stealth'], 'buff'],
  ['Storm beacon', 'Climb the tower and repair its lens.', ['Agility', 'Intellect'], 'buff'],
  ['Lost patrol', 'Rally the scattered guard and break the siege.', ['Presence', 'Strength'], 'essence'],
];
export type Mission = {
  id: number;
  slot: number;
  name: string;
  description: string;
  needs: Attributes;
  difficulty: number;
  deadline: number;
  minutes: number;
  xp: number;
  reward: Reward;
};
export type Dispatch = Mission & {
  team: FamiliarId[];
  start: number;
  end: number;
  chance: number;
  success: boolean;
};
export type Board = { serial: number; offers: Mission[]; refill: number[]; jobs: Dispatch[]; roster: Roster };
export const newBoard = (): Board => ({ serial: 0, offers: [], refill: [], jobs: [], roster: {} });
const pick = <T>(list: readonly T[], random: () => number) =>
  list[Math.min(list.length - 1, Math.floor(random() * list.length))];
export function generate(
  p: Progress,
  board: Board,
  slot: number,
  now: number,
  random: () => number,
): Mission {
  const pool = templates.filter(([name,,,kind]) => rewardAvailable(p,kind) && !board.offers.some((m) => m.name === name));
  const [name, description, keys, kind] = pick(pool, random);
  const hard =
    p.gear.highestDungeon >= rules.hardDungeon ||
    Object.values(board.roster).some((t) => t.rank >= rules.hardRank);
  const difficulty =
    slot === 0 ? 0 : slot === 1 ? 1 : hard && slot === 2 ? 2 : pick(hard ? [0, 1, 2] : [0, 1], random);
  const needs: Attributes = {};
  for (const key of keys) needs[key] = rules.requirements[difficulty] + pick([-1, 0, 1], random);
  const minutes = pick(rules.durations, random);
  const scale = rules.multipliers[rules.durations.indexOf(minutes)] * (difficulty + 1);
  const xp = rules.baseXP * scale;
  let reward: Reward;
  switch (kind) {
    case 'buff': {
      const buff = pick(Object.keys(buffs) as Buff[], random);
      reward = {
        kind,
        buff,
        amount: Math.round(
          buffs[buff][2] *
            (1 + rules.buffDifficulty * difficulty + Math.sqrt(minutes / rules.buffScaleMinutes)),
        ),
      };
      break;
    }
    case 'shards':
      reward =
        minutes >= rules.shardMinMinutes ? { kind, amount: 1 } : { kind: 'xp', amount: xp * rules.extraXP };
      break;
    case 'xp':
      reward = { kind, amount: xp * rules.extraXP };
      break;
    case 'dust':
      reward = { kind, color: pick(colors, random), amount: Math.ceil(Math.sqrt(scale) * rules.dustScale) };
      break;
    case 'essence':
      reward = { kind, amount: Math.ceil(Math.sqrt(scale) * rules.essencePercent) };
      break;
    case 'aether':
      reward = { kind, amount: Math.ceil(Math.sqrt(scale) * rules.aetherScale) };
      break;
    case 'scraps':
      reward = { kind, amount: Math.round(rules.scrapScale * Math.sqrt(scale)) };
      break;
  }
  return {
    id: board.serial + 1,
    slot,
    name,
    description,
    difficulty,
    needs,
    xp,
    reward,
    minutes,
    deadline: now + pick(rules.deadlines, random) * minute,
  };
}
export function refresh(p: Progress, now: number, random = Math.random): Progress {
  if (!expeditionsUnlocked(p.gear)) return p;
  const old = p.expeditions ?? newBoard();
  const board = { ...old, offers: old.offers.filter((m) => m.deadline > now && rewardAvailable(p,m.reward.kind)) };
  for (let slot = 0; slot < rules.slots; slot++) {
    if ((board.refill[slot] ?? 0) > now || board.offers.some((m) => m.slot === slot)) continue;
    board.offers.push(generate(p, board, slot, now, random));
    board.serial++;
  }
  return board.serial === old.serial && board.offers.length === old.offers.length
    ? p
    : { ...p, expeditions: board };
}
export function successChance(m: Mission, roster: Roster, team: FamiliarId[]) {
  const total = teamStats(roster, team);
  return Math.floor(100 * traits.reduce((v, key) => v * Math.min(1, total[key] / (m.needs[key] || 1)), 1));
}
export const away = (board: Board, id: FamiliarId, now: number) =>
  board.jobs.find((j) => j.end > now && j.team.includes(id));
export function dispatch(
  p: Progress,
  id: number,
  team: FamiliarId[],
  now: number,
  random = Math.random,
): Progress {
  const b = p.expeditions;
  const m = b?.offers.find((m) => m.id === id);
  if (
    !b ||
    !m || !rewardAvailable(p,m.reward.kind) ||
    !expeditionsUnlocked(p.gear) ||
    now >= m.deadline ||
    !team.length ||
    team.length > rules.teamLimit ||
    new Set(team).size !== team.length ||
    team.some((f) => !p.familiars[f]?.level || away(b, f, now))
  )
    return p;
  const chance = successChance(m, b.roster, team);
  const job = {
    ...m,
    team: [...team],
    start: now,
    end: now + m.minutes * minute,
    chance,
    success: chance === 100 || random() * 100 < chance,
  };
  const refill = b.refill.slice();
  refill[m.slot] = now + rules.refillMinutes * minute;
  return {
    ...p,
    expeditions: { ...b, offers: b.offers.filter((o) => o.id !== id), refill, jobs: [...b.jobs, job] },
  };
}
export function award(t: Training | undefined, xp: number): Training {
  let rank = t?.rank ?? 0;
  xp += t?.xp ?? 0;
  while (xp >= xpNeeded(rank)) {
    xp -= xpNeeded(rank);
    rank++;
  }
  return { rank, xp, points: t?.points ?? {} };
}
export function share(m: Mission, size: number, success: boolean) {
  return (success ? m.xp + (m.reward.kind === 'xp' ? m.reward.amount : 0) : m.xp * rules.failureShare) / size;
}
export function allocate(p: Progress, id: FamiliarId, key: Trait): Progress {
  const b = p.expeditions,
    t = b?.roster[id];
  if (
    !b ||
    !t ||
    !expeditionsUnlocked(p.gear) ||
    !traits.includes(key) ||
    unspent(t) <= 0 ||
    teamStats(b.roster, [id])[key] >= rules.cap
  )
    return p;
  const points = { ...t.points, [key]: (t.points[key] ?? 0) + 1 };
  return { ...p, expeditions: { ...b, roster: { ...b.roster, [id]: { ...t, points } } } };
}
export function claim(p: Progress, id: number, now: number, infusionPrice: bigint): Progress {
  const b = p.expeditions,
    job = b?.jobs.find((j) => j.id === id);
  if (!b || !job || job.end > now || !expeditionsUnlocked(p.gear)) return p;
  const roster = { ...b.roster };
  for (const f of job.team) roster[f] = award(roster[f], share(job, job.team.length, job.success));
  const next = { ...p, expeditions: { ...b, roster, jobs: b.jobs.filter((j) => j.id !== id) } };
  if (!job.success) return next;
  const r = job.reward,
    g = p.gear;
  switch (r.kind) {
    case 'dust':
      next.gear = { ...g, runes: { ...g.runes, [r.color]: g.runes[r.color] + r.amount } };
      break;
    case 'scraps':
      next.gear = { ...g, ...scrapIncome(g,scrapReward(r.amount)) };
      break;
    case 'aether':
      next.aether += r.amount;
      break;
    case 'essence': {
      const earned =
        (infusionPrice * BigInt(r.amount) * BigInt(100 + buffValue(p, 'prosperity', now))) / 10000n;
      next.essence += earned;
      Object.assign(next, runEarnings(next, next.runEssence + earned));
      break;
    }
    case 'buff':
      next.expeditionBuffStarts = {...p.expeditionBuffStarts,[r.buff]:now};
      next.expeditionBuffs = {
        ...p.expeditionBuffs,
        [r.buff]: Math.max(now, p.expeditionBuffs?.[r.buff] ?? 0) + r.amount * minute,
      };
      break;
    // Shards are credited in the same SQLite transaction as job removal.
  }
  return next;
}
